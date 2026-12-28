// Which account is which player on your scorecards, for head to head: asked of the server once a card, and kept on this
// device under versus:{uid}, so that it works without signal and is not asked again. No DOM and no Firebase
// (tests/versus.test.js).
//
// `host` is what it needs:
//   ask(cardId)            { 1: uid, 3: uid } from the server (js/versus-firebase.js)
//   load(key), save(key, value)   the device (js/live-store.js)
//   status()               'online' | 'offline' | 'syncing'
//   open()                 is something on screen that needs it? Nothing is asked otherwise
//   changed()              it knows more, or stopped looking

const AT_ONCE = 4;
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/** Is it time to ask about a card? `kept` is { at, places } of the last answer, `card` is what toAsk() gives. */
export function due(kept, card, now) {
  if (!kept) return true;
  const age = now - Date.parse(card.date);
  // the scorer can put right who is who, so a card asked about within two days is asked about once more; then it is final
  if (card.open.every((p) => kept.places[p])) return age > 2 * DAY && kept.at - Date.parse(card.date) <= 2 * DAY;
  // a player can still join a finished card. That is likely on the day, and hardly ever later
  const wait = age < 2 * DAY ? 10 * MINUTE : age < 14 * DAY ? DAY : 30 * DAY;
  return Math.abs(now - kept.at) >= wait;
}

/** What was kept, without anything that is not an answer. */
function clean(value) {
  const out = {};
  for (const [id, x] of Object.entries(value?.cards || {})) {
    if (x && Number.isFinite(x.at) && x.places && typeof x.places === 'object') out[id] = { at: x.at, places: x.places };
  }
  return out;
}

export function createClaims(host, now = Date.now) {
  let uid = '';
  let generation = 0; // goes up at every start and stop, so that late answers are dropped
  let known = null; // card id -> { at, places }, null until the device has answered
  let loading = false;
  let running = 0;
  let queue = [];
  let learned = false;
  const busy = new Set(); // cards in the queue or being asked about
  const later = new Map(); // card id -> when it may be asked about again, after a failure

  function stop() {
    generation++;
    uid = '';
    known = null;
    loading = learned = false;
    running = 0;
    queue = [];
    busy.clear();
    later.clear();
  }

  async function load() {
    loading = true;
    const mine = generation;
    const kept = await host.load('versus:' + uid).catch(() => null);
    if (mine !== generation) return;
    known = clean(kept);
    loading = false;
    host.changed();
  }

  function finish() {
    if (learned) host.save('versus:' + uid, { cards: known }).catch((e) => console.warn('could not keep who was on your scorecards', e));
    learned = false;
    host.changed();
  }

  /** The rest is left for another time. */
  const drop = (until) => {
    queue.forEach((id) => {
      busy.delete(id);
      if (until) later.set(id, until);
    });
    queue = [];
  };

  function next() {
    if (!host.open()) drop();
    while (running < AT_ONCE && queue.length) one(queue.shift());
    if (!running && !queue.length) finish();
  }

  async function one(id) {
    const mine = generation;
    running++;
    try {
      const places = await host.ask(id);
      if (mine !== generation) return;
      known[id] = { at: now(), places };
      learned = true;
    } catch (e) {
      if (mine !== generation) return;
      const refused = e?.code === 'permission-denied';
      if (!refused) console.warn('could not see who was on a scorecard', e);
      later.set(id, refused ? Infinity : now() + MINUTE);
      if (!refused) drop(now() + MINUTE); // no signal: the others would only wait for the same answer
    }
    running--;
    busy.delete(id);
    next();
  }

  /** Asks about the cards in `list` (of toAsk()) that need it. Called at every drawing, so mostly it does nothing. */
  function look(list) {
    if (!uid) return;
    if (!known) return void (loading || load());
    if (host.status() === 'offline') return later.clear(); // to be asked as soon as there is signal
    const more = list.filter((c) => !busy.has(c.id) && !(later.get(c.id) > now()) && due(known[c.id], c, now()));
    if (!more.length) return;
    more.forEach((c) => busy.add(c.id));
    queue.push(...more.map((c) => c.id));
    const mine = generation;
    // after the drawing that led to this
    Promise.resolve().then(() => mine === generation && next());
  }

  return {
    start(user) {
      stop();
      uid = user;
    },
    stop,
    look,
    of: (id) => known?.[id]?.places,
    /** How much of `list` is known: `loading` while it is still being found out, and `unknown` cards it never heard about. */
    state(list) {
      const unknown = list.filter((c) => !known?.[c.id]).length;
      return { loading: Boolean(unknown) && (!known || list.some((c) => busy.has(c.id))), unknown };
    },
  };
}
