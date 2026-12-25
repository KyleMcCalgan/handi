// The signed-in player's social state, shared by the Play, Friends and Account
// views so there is one friends listener, one profile and one publisher.
//
//   - owns the Firestore backend for the signed-in user (js/game-firebase.js)
//   - keeps the friends list live and tells subscribers when it changes
//   - holds the player's profile (name, friend code)
//   - publishes what friends see (sharedStats/{uid} and sharedRounds/{uid}, both built by js/profile.js)
//     a couple of seconds after anything it depends on changes, and only when
//     something a friend could actually see is different
//
// No DOM in here. The views call these functions and render the results.

import { createGameBackend } from './game-firebase.js?v=20261225-18';
import { askAgain, isRefused } from './connection.js?v=20261225-18';
import { buildShared, buildSharedRounds, signature } from './profile.js?v=20261225-18';

const PUBLISH_DELAY_MS = 2000;
const BADGES_WAIT_MS = 15000; // how long the summary waits for the badges, so friends never see too few for a moment
const SHARED_TTL_MS = 60 * 1000;

let backend = null;
let stopFriends = null;
let stopLifetime = null;
let friends = [];
let profile = null; // { name, code }
let lifetime = null;
let input = null; // the latest { rounds, handicap, mode, detailedRounds() } from the app
let ready = { profile: false, lifetime: false };
const sent = {}; // what friends were last sent, as text: { stats, rounds }
let timer = null;
let heldSince = 0; // when the summary was first put off for the badges
let retry = null; // the timer of the profile, when it is asked for again
let paused = false;
const friendListeners = new Set();
const profileListeners = new Set();
const sharedCache = new Map(); // friend uid -> { data, at }
const roundsCache = new Map(); // friend uid -> { data, at }

const notifyFriends = () => friendListeners.forEach((fn) => fn(friends));
const notifyProfile = () => profileListeners.forEach((fn) => fn(profile));

/** Starts (or keeps) the social state for this user. Returns the Firestore backend. */
/** `told(kind, uid)` hears of a friend request that was sent ('request') or accepted ('accepted'). */
export function startSocial(user, told) {
  if (backend && backend.uid === user.uid) return backend;
  stopSocial();
  const mine = createGameBackend(user, () => backend === mine, told);
  backend = mine;

  // Asked again until it loads: what friends see is never published with a stand-in name.
  const askProfile = () =>
    mine.loadProfile().catch((e) => {
      if (backend === mine && !profile && !isRefused(e)) {
        profile = { name: mine.fallbackName, code: null }; // to show meanwhile
        notifyProfile();
      }
      throw e;
    });
  askAgain(askProfile, () => backend === mine, { keepOn: () => true, later: (fn, ms) => (retry = setTimeout(fn, ms)) }).then((p) => {
    if (backend !== mine) return;
    profile = p;
    ready.profile = true;
    if (p.code) mine.publishDirectory(p.name).catch((e) => console.warn('could not publish name for search', e));
    notifyProfile();
    schedulePublish();
  }).catch((e) => console.warn('could not load your profile', e));
  stopLifetime = mine.watchLifetime(
    (l) => {
      lifetime = l;
      ready.lifetime = true;
      schedulePublish();
    },
    (e) => console.warn('could not watch game stats', e),
  );
  stopFriends = mine.watchFriends(
    (list) => {
      friends = list;
      notifyFriends();
    },
    (e) => console.warn('could not load friends', e),
  );
  return mine;
}

/** Drops everything tied to the user (sign-out, account deletion). */
export function stopSocial() {
  if (stopFriends) stopFriends();
  if (stopLifetime) stopLifetime();
  stopFriends = stopLifetime = null;
  clearTimeout(timer);
  timer = null;
  clearTimeout(retry);
  backend = null;
  friends = [];
  profile = null;
  lifetime = null;
  input = null;
  ready = { profile: false, lifetime: false };
  sent.stats = sent.rounds = null;
  heldSince = 0;
  paused = false;
  sharedCache.clear();
  roundsCache.clear();
  notifyFriends();
  notifyProfile();
}

export const getBackend = () => backend;
export const getFriends = () => friends;
export const getProfile = () => profile;

/** Calls `fn(friends)` now and after every change. Returns an unsubscribe function. */
export function subscribeFriends(fn) {
  friendListeners.add(fn);
  fn(friends);
  return () => friendListeners.delete(fn);
}

/** Calls `fn(profile)` now and whenever the profile loads or changes. */
export function subscribeProfile(fn) {
  profileListeners.add(fn);
  fn(profile);
  return () => profileListeners.delete(fn);
}

/* ------------------------------------------------------------- publishing */

/**
 * The app tells us its latest rounds and handicap; this is the only input from outside. `badges(late)`, if given, returns
 * { badges, pins } for buildShared(), and is only called when publishing. It returns null while they are not known yet:
 * the summary then waits, and when it has waited long enough asks with `late`, for the best that is known. False, or an
 * error, means they cannot be worked out: the summary is not sent, so that friends keep what they have.
 */
export function updateRounds(next) {
  input = next;
  schedulePublish();
}

function schedulePublish() {
  if (paused || !backend || !input || !ready.profile || !ready.lifetime) return;
  clearTimeout(timer);
  timer = setTimeout(publish, PUBLISH_DELAY_MS);
}

/** Sends one part of what friends see, unless they have it already. */
async function send(part, data, write) {
  const mine = backend;
  const text = signature(data);
  if (text === sent[part]) return;
  sent[part] = text;
  try {
    await write(data);
  } catch (e) {
    if (backend === mine) sent[part] = null; // try again at the next change
    console.warn(`could not update the ${part} friends see`, e);
  }
}

function publish() {
  timer = null;
  if (paused || !backend || !input || !profile) return;
  // neither waits for the other: without signal a write only finishes once there is some
  send('rounds', buildSharedRounds(input.detailedRounds()), backend.publishSharedRounds);
  const late = heldSince > 0 && Date.now() - heldSince >= BADGES_WAIT_MS;
  let earned = {};
  try {
    if (input.badges) {
      const known = input.badges(late);
      earned = known === false ? false : known || (late ? {} : null);
    }
  } catch (e) {
    console.warn('could not work out your badges', e);
    earned = false;
  }
  if (earned === false) {
    heldSince = 0;
    return;
  }
  if (!earned) {
    heldSince ||= Date.now();
    timer = setTimeout(publish, Math.max(0, heldSince + BADGES_WAIT_MS - Date.now()));
    return;
  }
  heldSince = 0;
  send('stats', buildShared({ name: profile.name, handicap: input.handicap, mode: input.mode, rounds: input.rounds, lifetime, badges: earned.badges, pins: earned.pins }), backend.publishShared);
}

/** Stops publishing, for example while the account is being deleted. */
export function pausePublishing() {
  paused = true;
  clearTimeout(timer);
  timer = null;
}
export function resumePublishing() {
  paused = false;
  schedulePublish();
}

/* -------------------------------------------------------------------- name */

export async function renameSelf(name) {
  if (!backend) throw new Error('You are signed out.');
  const clean = await backend.setName(name);
  if (profile) profile.name = clean;
  notifyProfile();
  schedulePublish();
  return clean;
}

/* ------------------------------------------------------------ friends' data */

/** A friend's shared summary (or null), cached for a minute. */
export async function fetchShared(friendUid, { force = false } = {}) {
  if (!backend) return null;
  const hit = sharedCache.get(friendUid);
  if (hit && !force && Date.now() - hit.at < SHARED_TTL_MS) return hit.data;
  const mine = backend;
  const data = await mine.fetchShared(friendUid);
  if (backend === mine && data !== undefined) sharedCache.set(friendUid, { data, at: Date.now() }); // a failed request is not an answer
  return data ?? null;
}

/** A friend's rounds, cached for a minute. Resolves null when they are not there. */
export async function fetchSharedRounds(friendUid, { force = false } = {}) {
  if (!backend) return null;
  const hit = roundsCache.get(friendUid);
  if (hit && !force && Date.now() - hit.at < SHARED_TTL_MS) return hit.data;
  const mine = backend;
  const data = await mine.fetchSharedRounds(friendUid);
  if (backend === mine) roundsCache.set(friendUid, { data, at: Date.now() });
  return data;
}

/** What is already cached for a friend, without a request: a summary, null (none), or undefined (not fetched). */
export const peekShared = (friendUid) => (sharedCache.has(friendUid) ? sharedCache.get(friendUid).data : undefined);
