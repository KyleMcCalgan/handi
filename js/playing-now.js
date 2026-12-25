// Which friends are playing now: asks for their summaries (js/playing.js) while somebody is looking, and keeps the last
// answers in memory. No listeners: the rules would end one for good when a summary gets too old. Plain functions are passed
// in, so it is tested without a browser (tests/playing-now.test.js).
//
//   friends()          the accounts of your accepted friends
//   me()               your own account
//   fetch(uid, mine)   a summary as it is stored, or null (nothing there, or not allowed). Throws without signal

import { readPlaying } from './playing.js?v=20261225-10';

export const CHECK_MS = 3 * 60 * 1000;
const TICK_MS = 60 * 1000; // the ages on screen
const WAIT_MS = 10 * 1000; // a request on a signal that never answers

export function createPlayingNow({ friends, me, fetch, now = Date.now, later = setTimeout, cancel = clearTimeout }) {
  let found = new Map(); // uid -> the summary as it is stored
  let checked = new Set(); // whose answer is known
  let checkedAt = 0; // the last check without a failure
  let offline = false;
  let running = null;
  let watching = false;
  let timer = 0;
  let turn = 0; // goes up when the player changes: answers for the last one are thrown away
  const listeners = new Set();
  const tell = () => listeners.forEach((fn) => fn());

  const within = (promise) =>
    new Promise((resolve, reject) => {
      const limit = later(() => reject(new Error('no answer')), WAIT_MS);
      promise.then(resolve, reject).finally(() => cancel(limit));
    });

  async function check() {
    const mine = turn;
    let failed = false;
    const ask = async (uid, own) => {
      try {
        const raw = await within(fetch(uid, own));
        if (turn !== mine) return;
        checked.add(uid);
        if (raw) found.set(uid, raw);
        else found.delete(uid);
      } catch {
        failed = true;
      }
    };
    const all = friends();
    // your own first: it is always allowed, so it finds out whether the database knows who is asking
    await ask(me(), true);
    if (turn === mine && !failed) await Promise.all(all.map((uid) => ask(uid, false)));
    if (turn !== mine) return;
    offline = failed;
    if (!failed) checkedAt = now();
    running = null;
    tell();
  }

  function refresh({ maxAge = 0 } = {}) {
    if (running) return running;
    const all = friends();
    if (!all.length) return Promise.resolve();
    if (checkedAt && !offline && now() - checkedAt < maxAge && all.every((uid) => checked.has(uid))) return Promise.resolve();
    running = check();
    tell();
    return running;
  }

  function tick() {
    timer = later(() => {
      tick();
      if (now() - checkedAt >= CHECK_MS - 1000) refresh();
      else tell();
    }, TICK_MS);
  }

  /** `rows`: friends who are playing, heard from last first. `mine`: your own summary. `checkedAt`: 0 until the first answer. */
  function state() {
    const at = now();
    const read = (uid) => readPlaying(uid, found.get(uid), at);
    return { rows: friends().map(read).filter(Boolean).sort((a, b) => b.asOf - a.asOf), mine: me() ? read(me()) : null, checkedAt, loading: Boolean(running), offline, now: at };
  }

  return {
    refresh,
    /** Keeps checking while a page about friends is on screen. */
    watch(on) {
      if (on === watching) return;
      watching = on;
      cancel(timer);
      if (on) tick();
    },
    state,
    of: (uid) => state().rows.find((x) => x.uid === uid) || null,
    /** You turned it off: friends see nothing any more. */
    forgetMine: () => found.delete(me()) && tell(),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    reset() {
      turn++;
      found = new Map();
      checked = new Set();
      checkedAt = 0;
      offline = false;
      running = null;
      tell();
    },
  };
}
