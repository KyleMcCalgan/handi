// Sends Handi's notifications: a Cloudflare Worker (see ../README.md).
//
// The app writes a note to outbox/{id} in Firestore, which firestore.rules allows only for something that really happened.
// This reads the notes and sends each through Firebase Cloud Messaging to the devices of the player it is for. It is
// woken by the app, right after a note is saved, and by a timer every minute.
//
// A note is claimed before it is sent, so that two runs at once do not both send it. It goes when it was sent, or when
// there is nothing left to say. When sending failed for a reason that may pass, the claim runs out and a later run tries again.
import { accessToken, readUser } from './google.js';
import { createStore } from './firestore.js';

const LOOK_AT = 20; // notes read at a time
const REQUESTS = 47; // in one run: a free Worker may make 50, and answering the app takes up to two
export const DEVICES = 5; // for each player, the newest first
const NOTE = 5 + 2 * DEVICES; // the most requests one note takes
export const CLAIM_MS = 2 * 60 * 1000;
export const GIVE_UP_MS = 60 * 60 * 1000;
const HOUR_S = 60 * 60;
const FRIENDS = 100;

const DAY_MS = 24 * 60 * 60 * 1000;

/* What a note says to one player: { title, body, url, tag, ttl }, or null when it no longer matters. */

async function inviteMessage(note, store, now) {
  const entry = await store.get(`users/${note.to}/scorecards/${note.card}`);
  if (!entry || entry.data.joined || entry.data.ownerUid !== note.from) return null; // taken back, or answered already
  if (Date.parse(entry.data.date) < now - 2 * DAY_MS) return null; // it waited for signal for days
  return {
    title: `${entry.data.ownerName} invited you to a round`,
    body: `${entry.data.courseName} · Tap to join`,
    url: `#scorecards/${encodeURIComponent(note.card)}`,
    tag: `invite-${note.card}`,
    ttl: 6 * HOUR_S,
  };
}

/** A friend request, or the yes to one: only while the friendship says the same. */
const friendMessage = (status, words) => async (note, store) => {
  const [friendship, name] = await Promise.all([store.get('friendships/' + [note.from, note.to].sort().join('_')), nameOf(store, note.from)]);
  if (!name || friendship?.data.status !== status || friendship.data.requestedBy !== (status === 'pending' ? note.from : note.to)) return null;
  return { ...words(name, encodeURIComponent(note.from)), tag: `friend-${note.from}`, ttl: 24 * HOUR_S };
};

/** In words this Worker wrote itself, for one of many (see SPREAD). */
const sayMessage = ({ title, body, url, tag, hours }) => ({ title, body, url, tag, ttl: Number(hours) * HOUR_S });

// The notes for one player, and the switch in Settings that each goes by (a device without it wants them).
const KINDS = {
  invite: { wants: 'invite', message: inviteMessage },
  request: { wants: 'friend', message: friendMessage('pending', (name) => ({ title: `${name} sent you a friend request`, body: 'Tap to answer', url: '#friends' })) },
  accepted: { wants: 'friend', message: friendMessage('accepted', (name, uid) => ({ title: `${name} accepted your friend request`, body: 'You can now see each other’s rounds', url: '#friends/' + uid })) },
  say: { message: sayMessage },
};

const nameOf = async (store, uid) => (await store.get('playerDirectory/' + uid))?.data.name;

/** The accepted friends of a player who are not on this scorecard themselves: those know already. */
async function friendsOf(store, from, card) {
  const [friendships, owner, claimed, people] = await Promise.all([
    store.having('friendships', 'users', from, FRIENDS),
    ...(card ? [store.get('scorecards/' + card), store.all(`scorecards/${card}/claimed`, 10), store.all(`scorecards/${card}/people`, 50)] : [null, [], []]),
  ]);
  const onCard = new Set([owner?.data.ownerUid, ...claimed.map((d) => d.data.uid), ...people.map((d) => d.name.split('/').pop())]);
  return friendships.filter((d) => d.data.status === 'accepted').map((d) => d.data.users.find((u) => u !== from)).filter((u) => u && !onCard.has(u));
}

const against = (score, par) => (Number.isFinite(par) ? ` (${score === par ? 'level' : score > par ? '+' + (score - par) : '−' + (par - score)})` : '');

// One note about something that several players hear of: who, and the words, or null.
const SPREAD = {
  /** A round was started, and friends can see it. */
  async started({ from, card }, store, now) {
    const [playing, name] = await Promise.all([store.get('playing/' + from), nameOf(store, from)]);
    // turned off or finished since, or it waited for signal until long after
    if (!playing || !name || playing.data.asOf < now - GIVE_UP_MS) return null;
    const { played, courseName } = playing.data;
    const words = played
      ? { title: `${name} is playing a round`, body: `${courseName} · After ${played} ${played === 1 ? 'hole' : 'holes'}` }
      : { title: `${name} started a round`, body: `${courseName} · Tap to follow` };
    return { to: await friendsOf(store, from, card), words: { ...words, wants: 'started', url: `#friends/${encodeURIComponent(from)}`, tag: `playing-${from}`, hours: '2' } };
  },

  /** A round was saved to somebody's own rounds. */
  async round({ from, round }, store) {
    const [saved, name] = await Promise.all([store.get(`users/${from}/rounds/${round}`), nameOf(store, from)]);
    if (!saved || !name) return null; // deleted again
    const { courseName, holes, score, par, scorecardId } = saved.data;
    return {
      to: await friendsOf(store, from, scorecardId),
      words: {
        title: `${name} added a round`,
        body: `${courseName} · ${holes === 9 ? '9 holes · ' : ''}${score}${against(score, par)}`,
        wants: 'round',
        url: `#friends/${encodeURIComponent(from)}/${encodeURIComponent(round)}`,
        tag: `round-${from}-${round}`,
        hours: '24',
      },
    };
  },

  /** A card is finished: each player who joined it, has a score to add (`players`) and has not done so. */
  async ready({ card, players }, store) {
    const [found, claimed] = await Promise.all([store.get('scorecards/' + card), store.all(`scorecards/${card}/claimed`, 10)]);
    if (found?.data.status !== 'finished') return null;
    const places = claimed.filter((d) => players.includes(Number(d.name.split('/').pop()))).slice(0, 3);
    const each = await Promise.all(
      places.map(async ({ data: { uid } }) => {
        const [entry, saved] = await Promise.all([store.get(`users/${uid}/scorecards/${card}`), store.get(`users/${uid}/rounds/sc-${card}`)]);
        return entry?.data.joined && !entry.data.done && !saved ? { uid, entry: entry.data } : null;
      }),
    );
    const ready = each.filter(Boolean);
    if (!ready.length) return null;
    const { courseName, ownerName } = ready[0].entry;
    return {
      to: ready.map((x) => x.uid),
      words: { title: 'Your round is ready to add', body: `${courseName} · Scored by ${ownerName}`, wants: 'scored', url: `#scorecards/${encodeURIComponent(card)}`, tag: `ready-${card}`, hours: '24' },
    };
  },
};

/** Turns it into a note for each of them, for the same run or a later one. */
async function spread(ctx, note) {
  const { store } = ctx;
  const found = await SPREAD[note.data.kind](note.data, store, ctx.now());
  if (!found?.to.length) return void (await store.remove(note));
  const id = note.name.split('/').pop();
  await store.replace(note, found.to.map((to) => ({ path: `outbox/${id}_${to}`, data: { kind: 'say', from: note.data.from, to, ...found.words, at: new Date(ctx.now()) } })));
}

/** Sends to one device: 'sent', 'gone' (it no longer listens) or 'later'. */
async function send(ctx, token, { ttl, ...data }) {
  const response = await ctx.fetch(`https://fcm.googleapis.com/v1/projects/${ctx.project}/messages:send`, {
    method: 'POST',
    headers: { authorization: `Bearer ${await ctx.token()}`, 'content-type': 'application/json' },
    body: JSON.stringify({ message: { token, data, webpush: { headers: { TTL: String(ttl), Urgency: 'high' } } } }),
  });
  if (response.ok) return 'sent';
  const text = await response.text();
  if (/UNREGISTERED|SENDER_ID_MISMATCH/.test(text) || /registration token is not a valid/i.test(text)) return 'gone';
  console.error('could not send', response.status, text.slice(0, 300));
  return 'later';
}

async function handle(ctx, note) {
  const { store } = ctx;
  const claimed = await store.claim(note, ctx.now());
  if (!claimed) return 'taken'; // by another run
  const old = ctx.now() - note.data.at > GIVE_UP_MS;
  if (SPREAD[note.data.kind] && !old) {
    await spread(ctx, claimed);
    return 'spread';
  }
  const kind = KINDS[note.data.kind];
  const message = old || !kind ? null : await kind.message(note.data, store, ctx.now());
  const devices = message ? (await store.newest(`users/${note.data.to}/devices`, 'at', DEVICES)).filter((d) => d.data[kind.wants || note.data.wants] !== false) : [];
  const results = await Promise.all(devices.map((d) => send(ctx, d.data.token, message)));
  await Promise.all(devices.filter((_, i) => results[i] === 'gone').map((d) => store.remove(d)));
  // once anybody has it, a second try would only show it twice
  if (results.includes('later') && !results.includes('sent')) return 'later';
  await store.remove(claimed); // not when the app has written it again since: that is a new one
  return results.includes('sent') ? 'sent' : 'nobody';
}

/** One run: what became of each note. It goes on while there are notes, and requests left for them. */
export async function run(ctx) {
  const results = [];
  const seen = new Set();
  for (;;) {
    const most = Math.floor((REQUESTS - 1 - ctx.used()) / NOTE);
    if (most < 1) return results;
    const notes = await ctx.store.oldest('outbox', 'at', LOOK_AT);
    const free = notes.filter((n) => !(n.data.claimed > ctx.now() - CLAIM_MS) && !seen.has(n.name + n.updateTime)).slice(0, most);
    if (!free.length) return results;
    free.forEach((n) => seen.add(n.name + n.updateTime));
    const done = await Promise.allSettled(free.map((n) => handle(ctx, n)));
    done.filter((x) => x.status === 'rejected').forEach((x) => console.error('could not handle a note', x.reason));
    results.push(...done.map((x) => x.value ?? 'failed'));
  }
}

/** What a run needs. The checks give their own `fetch`, `now` and Firestore address. */
export function contextOf(env, { fetch: get = (...a) => fetch(...a), now = Date.now, firestore, token } = {}) {
  const account = token ? null : JSON.parse(env.SERVICE_ACCOUNT);
  let used = 0;
  const counted = (...a) => (used++, get(...a));
  let signedIn; // once, also when several requests start together
  const bearer = token || (() => (signedIn ||= accessToken(account, counted, now)));
  return { project: env.PROJECT_ID, fetch: counted, now, token: bearer, used: () => used, store: createStore({ project: env.PROJECT_ID, fetch: counted, token: bearer, base: firestore }) };
}

export async function answer(request, env, waitUntil, tools = {}) {
  const headers = { 'access-control-allow-origin': env.SITE, 'access-control-allow-headers': 'authorization', 'access-control-allow-methods': 'POST', 'access-control-max-age': '86400', vary: 'origin' };
  const reply = (status) => new Response(null, { status, headers });
  if (request.method === 'OPTIONS') return reply(204);
  if (request.method !== 'POST') return reply(405);
  // Only somebody signed in to Handi can wake it: every run costs a read of the database.
  const user = await readUser((request.headers.get('authorization') || '').replace(/^Bearer /, ''), env.PROJECT_ID, tools.fetch || ((...a) => fetch(...a)), tools.now || Date.now);
  if (!user) return reply(401);
  waitUntil(run(contextOf(env, tools)));
  return reply(202);
}

export default {
  fetch: (request, env, ctx) => answer(request, env, (work) => ctx.waitUntil(work)),
  scheduled: (event, env, ctx) => ctx.waitUntil(run(contextOf(env))),
};
