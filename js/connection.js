// Are we connected, and has everything been sent? And, at the end, what to do when the database refuses at first.
// Pure: no DOM and no Firebase (tests/connection.test.js). js/app.js feeds it and draws the answer.
//
// The browser's own "online" is not enough: a phone says so on a signal that carries nothing. So it also goes by the
// database: whether the rounds on screen are only this device's copy, and which rounds it has not confirmed yet.
//
//   'online'   connected, nothing overdue
//   'offline'  no connection, or the database has not answered for SLOW_MS
//   'syncing'  the connection is back and rounds saved without it are being sent

export const SLOW_MS = 5000;

/* A round whose only unsent change is the note `played` (js/played-keeper.js) is nothing the player is waiting for: it is
 * not counted or marked, and however long it takes it does not mean there is no connection. The database does not say
 * which field is unsent, so a waiting round is compared with what was there before. */
const NOTE_ONLY = 'handi.noteOnly'; // those rounds, remembered for when the app is opened again with them still unsent
const ordered = (v) =>
  !v || typeof v !== 'object' ? v : Array.isArray(v) ? v.map(ordered) : Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordered(v[k])]));
const withoutNote = (doc) => {
  const { played, ...rest } = doc.data();
  return JSON.stringify(ordered(rest));
};

/** `onChange({ status, waiting, back })`: `back` is null, or { rounds } once when everything has been sent again. */
export function createConnection({ onChange, now = Date.now, later = setTimeout, cancel = clearTimeout, storage = () => globalThis.localStorage }) {
  let online = true;
  let cachedSince = null; // when the database last stopped confirming what is on screen
  let pending = new Map(); // round id -> when it was first seen waiting
  let status = 'online';
  let heard = false; // since going offline, the database has answered again
  let owed = new Set(); // rounds that waited while there was no connection
  let told = '';
  let timer = 0;
  let last = null; // id -> the round's document in the last snapshot
  let counted = new Set(); // the waiting rounds that the player saved

  function remembered() {
    try {
      return new Set(JSON.parse(storage().getItem(NOTE_ONLY)) || []);
    } catch {
      return new Set();
    }
  }

  /** The ids in `ids` that wait for more than a note. `docs` is id -> { data() }, or nothing: then they all do. */
  function saved(ids, docs) {
    if (!docs) return ids;
    const before = last;
    const old = before ? null : remembered();
    last = docs;
    const note = [];
    const out = ids.filter((id) => {
      const only = before ? !counted.has(id) && before.has(id) && withoutNote(before.get(id)) === withoutNote(docs.get(id)) : old.has(id);
      if (only) note.push(id);
      return !only;
    });
    counted = new Set(out);
    try {
      if (note.length) storage().setItem(NOTE_ONLY, JSON.stringify(note));
      else storage().removeItem(NOTE_ONLY);
    } catch {
      /* no storage: they count again after the app is opened again */
    }
    return out;
  }

  const overdue = (since) => since !== null && now() - since >= SLOW_MS;
  const waitingIds = () => (status === 'online' ? [] : [...pending.keys()]);

  function update(present = null) {
    const late = overdue(cachedSince) || [...pending.values()].some(overdue);
    const before = status;
    if (!online) status = 'offline';
    else if (before === 'online') status = late ? 'offline' : 'online';
    // Once offline, only the database's own answer counts as being back.
    else if (cachedSince !== null || (pending.size && !heard)) status = 'offline';
    else status = pending.size ? 'syncing' : 'online';
    if (status === 'offline' && before !== 'offline') heard = false;

    if (status !== 'online') pending.forEach((_, id) => owed.add(id));
    let back = null;
    if (before !== 'online' && status === 'online') {
      // a round the database refused is no longer in the list, so it is not counted as sent
      back = { rounds: [...owed].filter((id) => !present || present.has(id)).length };
      owed = new Set();
    }

    cancel(timer);
    const next = [cachedSince, ...pending.values()].filter((t) => t !== null && !overdue(t)).map((t) => t + SLOW_MS - now());
    if (status === 'online' && next.length) timer = later(() => update(), Math.min(...next) + 10);

    const key = status + '|' + waitingIds().join();
    if (key !== told || back) {
      told = key;
      onChange({ status, waiting: waitingIds().length, back });
    }
  }

  return {
    /** The browser's online / offline. */
    browser(on) {
      online = on;
      update();
    },
    /**
     * From the database: is the list only this device's copy, which rounds are not confirmed, all their ids, and their
     * documents (id -> { data() }).
     */
    rounds({ fromCache, pending: unsent, all, docs }) {
      const ids = saved(unsent, docs);
      if (cachedSince !== null && !fromCache) heard = true;
      cachedSince = fromCache ? (cachedSince ?? now()) : null;
      pending = new Map(ids.map((id) => [id, pending.get(id) ?? now()]));
      update(new Set(all));
    },
    status: () => status,
    isWaiting: (id) => status !== 'online' && pending.has(id),
    /** Forgets the last player's rounds; whether the browser is online stays. */
    reset() {
      cancel(timer);
      cachedSince = null;
      pending = new Map();
      owed = new Set();
      status = 'online';
      told = '';
      last = null;
      counted = new Set();
    },
  };
}

const rounds = (n) => `${n} ${n === 1 ? 'round' : 'rounds'}`;

/** The bar at the top of the page, or '' when there is nothing to say. */
export function barText({ status, waiting }) {
  if (status === 'syncing') return `Back online. Syncing ${rounds(waiting)}…`;
  if (status !== 'offline') return '';
  return waiting ? `You are offline. ${rounds(waiting)} will sync when you are connected.` : 'You are offline. Changes are kept on this device and sync when you are connected.';
}

/** "Round added", or what to say instead with no connection. */
export const savedText = (text, status) => (status === 'offline' ? `${text} offline. It will sync when you are connected.` : text);

/** The message when the connection returns. */
export const backText = (n) => (n ? `Back online. ${rounds(n)} synced.` : 'Back online.');

/* ------------------------------------------------------- refused just after signing in
 * Every open Handi tab shares one connection to the database, and one of them runs it for all. For a moment after
 * somebody signs in, that can be a tab that has not heard of it yet: it asks as nobody, or as the last player, and
 * everything is refused. The database never answers a listener again once it has refused it, so it has to be made again.
 */

export const REFUSED_MS = 10000; // how long a refusal is tried again before it counts
export const AGAIN_MS = 700;
export const NO_SIGNAL_MS = 5000; // between two questions when there is no signal
const QUIET_MS = 30000; // refused again after this long: something new, with its own REFUSED_MS

export const isRefused = (error) => error?.code === 'permission-denied';

/**
 * Listens to the database. `listen(onError)` starts the listener and returns what stops it, like onSnapshot. When it is
 * refused it is started again, for REFUSED_MS; only then, or for any other error, `failed(error)` is called.
 * Returns what stops it, and any next attempt with it.
 */
export function listenAgain(listen, failed, { now = Date.now, later = setTimeout, cancel = clearTimeout } = {}) {
  let stop = null;
  let timer = 0;
  let since = 0;
  let last = -Infinity;
  let over = false;
  const start = () => {
    stop = listen((error) => {
      if (over) return;
      const at = now();
      if (at - last > QUIET_MS) since = at;
      last = at;
      if (!isRefused(error) || at - since >= REFUSED_MS) failed(error);
      else timer = later(start, AGAIN_MS);
    });
  };
  start();
  return () => {
    over = true;
    cancel(timer);
    stop?.();
  };
}

/**
 * The same for one question: `ask()` again while it is refused, for REFUSED_MS or until `wanted()` is false.
 * With no signal it is asked again as well, for as long as `keepOn()` is true.
 */
export async function askAgain(ask, wanted = () => true, { keepOn = () => false, now = Date.now, later = setTimeout } = {}) {
  let since = null; // when it was first refused
  for (;;) {
    try {
      return await ask();
    } catch (error) {
      const refused = isRefused(error);
      since = refused ? (since ?? now()) : null;
      if (refused ? now() - since >= REFUSED_MS : error?.code !== 'unavailable' || !keepOn()) throw error;
      await new Promise((resolve) => later(resolve, refused ? AGAIN_MS : NO_SIGNAL_MS));
      if (!wanted()) throw error;
    }
  }
}

/**
 * Starting the page afresh when the player's own data stays refused: once, and not again until it has loaded properly.
 * That is remembered in this tab (`storage()` is its sessionStorage). Where nothing can be remembered it never happens,
 * because it could go on for ever.
 */
export function createFreshStart({ storage, reload }) {
  const KEY = 'handi.freshStart';
  let going = false;
  return {
    /** True when the page is starting afresh; false when that has been tried for this player already. */
    once(uid) {
      if (going) return true;
      try {
        if (storage().getItem(KEY) === uid) return false;
        storage().setItem(KEY, uid);
        going = storage().getItem(KEY) === uid;
      } catch {
        /* no storage */
      }
      if (going) reload();
      return going;
    },
    /** Everything has loaded, so a later problem may start afresh again. */
    loaded() {
      try {
        storage().removeItem(KEY);
      } catch {
        /* no storage: nothing was remembered */
      }
    },
  };
}
