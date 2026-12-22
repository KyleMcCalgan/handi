// Are we connected, and has everything been sent? Pure: no DOM and no Firebase (tests/connection.test.js).
// js/app.js feeds it and draws the answer.
//
// The browser's own "online" is not enough: a phone says so on a signal that carries nothing. So it also goes by the
// database: whether the rounds on screen are only this device's copy, and which rounds it has not confirmed yet.
//
//   'online'   connected, nothing overdue
//   'offline'  no connection, or the database has not answered for SLOW_MS
//   'syncing'  the connection is back and rounds saved without it are being sent

export const SLOW_MS = 5000;

/** `onChange({ status, waiting, back })`: `back` is null, or { rounds } once when everything has been sent again. */
export function createConnection({ onChange, now = Date.now, later = setTimeout, cancel = clearTimeout }) {
  let online = true;
  let cachedSince = null; // when the database last stopped confirming what is on screen
  let pending = new Map(); // round id -> when it was first seen waiting
  let status = 'online';
  let heard = false; // since going offline, the database has answered again
  let owed = new Set(); // rounds that waited while there was no connection
  let told = '';
  let timer = 0;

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
    /** From the database: is the list only this device's copy, which rounds are not confirmed, and all their ids. */
    rounds({ fromCache, pending: ids, all }) {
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
