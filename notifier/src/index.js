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

const LOOK_AT = 10; // notes read in one run
const MOST = 3; // notes sent in one run: a free Worker may make 50 requests in all
export const DEVICES = 5; // for each player, the newest first
export const CLAIM_MS = 2 * 60 * 1000;
export const GIVE_UP_MS = 60 * 60 * 1000;
const KEEP_S = 6 * 60 * 60; // how long a phone without signal can still get it

const DAY_MS = 24 * 60 * 60 * 1000;

/** What a note says, { title, body, url, tag }, or null when it no longer matters. */
export async function messageFor(note, store, now) {
  if (note.kind !== 'invite') return null;
  const entry = await store.get(`users/${note.to}/scorecards/${note.card}`);
  if (!entry || entry.data.joined || entry.data.ownerUid !== note.from) return null; // taken back, or answered already
  if (Date.parse(entry.data.date) < now - 2 * DAY_MS) return null; // it waited for signal for days
  return {
    title: `${entry.data.ownerName} invited you to a round`,
    body: `${entry.data.courseName} · Tap to join`,
    url: `#scorecards/${encodeURIComponent(note.card)}`,
    tag: `invite-${note.card}`,
  };
}

/** Sends to one device: 'sent', 'gone' (it no longer listens) or 'later'. */
async function send(ctx, token, data) {
  const response = await ctx.fetch(`https://fcm.googleapis.com/v1/projects/${ctx.project}/messages:send`, {
    method: 'POST',
    headers: { authorization: `Bearer ${await ctx.token()}`, 'content-type': 'application/json' },
    body: JSON.stringify({ message: { token, data, webpush: { headers: { TTL: String(KEEP_S), Urgency: 'high' } } } }),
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
  const message = ctx.now() - note.data.at > GIVE_UP_MS ? null : await messageFor(note.data, store, ctx.now());
  const devices = message ? await store.newest(`users/${note.data.to}/devices`, 'at', DEVICES) : [];
  const results = await Promise.all(devices.map((d) => send(ctx, d.data.token, message)));
  await Promise.all(devices.filter((_, i) => results[i] === 'gone').map((d) => store.remove(d)));
  // once anybody has it, a second try would only show it twice
  if (results.includes('later') && !results.includes('sent')) return 'later';
  await store.remove(claimed); // not when the app has written it again since: that is a new one
  return results.includes('sent') ? 'sent' : 'nobody';
}

/** One run: what became of each note. */
export async function run(ctx) {
  const notes = await ctx.store.oldest('outbox', 'at', LOOK_AT);
  const free = notes.filter((n) => !(n.data.claimed > ctx.now() - CLAIM_MS)).slice(0, MOST);
  const done = await Promise.allSettled(free.map((n) => handle(ctx, n)));
  done.filter((x) => x.status === 'rejected').forEach((x) => console.error('could not handle a note', x.reason));
  return done.map((x) => x.value ?? 'failed');
}

/** What a run needs. The checks give their own `fetch`, `now` and Firestore address. */
export function contextOf(env, { fetch: get = (...a) => fetch(...a), now = Date.now, firestore, token } = {}) {
  const account = token ? null : JSON.parse(env.SERVICE_ACCOUNT);
  const bearer = token || (() => accessToken(account, get, now));
  return { project: env.PROJECT_ID, fetch: get, now, token: bearer, store: createStore({ project: env.PROJECT_ID, fetch: get, token: bearer, base: firestore }) };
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
