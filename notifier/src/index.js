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
const NOTE = 4 + 2 * DEVICES; // the most requests one note takes
export const CLAIM_MS = 2 * 60 * 1000;
export const GIVE_UP_MS = 60 * 60 * 1000;
const HOUR_S = 60 * 60;
const FRIENDS = 100;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The invite a note is about: { title, body, url, tag, ttl }, or null when it no longer matters. */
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

/** A friend is playing. The words are in the note, which this Worker made itself (see tellFriends). */
const playingMessage = (note) => ({ title: note.title, body: note.body, url: `#friends/${encodeURIComponent(note.from)}`, tag: `playing-${note.from}`, ttl: 2 * HOUR_S });

// The kinds of notes for one player, and the switch in Settings that each goes by (a device without it wants them).
const KINDS = {
  invite: { wants: 'invite', message: inviteMessage },
  playing: { wants: 'started', message: playingMessage },
};

/** "Somebody started a round" becomes a note for each friend who is not on the card, for the same run or a later one. */
async function tellFriends(ctx, note) {
  const { store } = ctx;
  const { from, card } = note.data;
  const [playing, name] = await Promise.all([store.get('playing/' + from), store.get('playerDirectory/' + from)]);
  // turned off or finished since, or it waited for signal until long after
  if (!playing || !name || playing.data.asOf < ctx.now() - GIVE_UP_MS) return void (await store.remove(note));
  const [friendships, claimed, people] = await Promise.all([store.having('friendships', 'users', from, FRIENDS), store.all(`scorecards/${card}/claimed`, 10), store.all(`scorecards/${card}/people`, 50)]);
  const onCard = new Set([...claimed.map((d) => d.data.uid), ...people.map((d) => d.name.split('/').pop())]);
  const { played, courseName } = playing.data;
  const words = played
    ? { title: `${name.data.name} is playing a round`, body: `${courseName} · After ${played} ${played === 1 ? 'hole' : 'holes'}` }
    : { title: `${name.data.name} started a round`, body: `${courseName} · Tap to follow` };
  const friends = friendships.filter((d) => d.data.status === 'accepted').map((d) => d.data.users.find((u) => u !== from)).filter((u) => u && !onCard.has(u));
  await store.replace(note, friends.map((to) => ({ path: `outbox/${card}_playing_${to}`, data: { kind: 'playing', from, to, card, ...words, at: new Date(ctx.now()) } })));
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
  if (note.data.kind === 'started' && !old) return void (await tellFriends(ctx, claimed)) || 'spread';
  const kind = KINDS[note.data.kind];
  const message = old || !kind ? null : await kind.message(note.data, store, ctx.now());
  const devices = message ? (await store.newest(`users/${note.data.to}/devices`, 'at', DEVICES)).filter((d) => d.data[kind.wants] !== false) : [];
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
