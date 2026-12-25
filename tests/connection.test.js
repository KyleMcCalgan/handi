import test from 'node:test';
import assert from 'node:assert/strict';
import { createConnection, createFreshStart, listenAgain, askAgain, barText, savedText, backText, SLOW_MS, REFUSED_MS, NO_SIGNAL_MS } from '../js/connection.js';

function setup() {
  let time = 1000;
  let timers = [];
  const seen = [];
  const c = createConnection({
    onChange: (x) => seen.push(x),
    now: () => time,
    later: (fn, ms) => (timers = [{ fn, at: time + ms }]),
    cancel: () => (timers = []),
  });
  const pass = (ms) => {
    time += ms;
    const due = timers.filter((t) => t.at <= time);
    timers = timers.filter((t) => t.at > time);
    due.forEach((t) => t.fn());
  };
  const db = (fromCache, pending = [], all = ['a', 'b']) => c.rounds({ fromCache, pending, all });
  return { c, seen, pass, db, last: () => seen[seen.length - 1] };
}

test('a normal start and a normal save say nothing', () => {
  const { c, seen, pass, db } = setup();
  db(true);
  pass(800);
  db(false);
  db(false, ['a']);
  assert.equal(c.isWaiting('a'), false);
  pass(300);
  db(false);
  pass(SLOW_MS * 2);
  assert.ok(seen.every((x) => x.status === 'online' && !x.back));
});

test('offline at once when the browser says so, then syncing, then one message', () => {
  const { c, db, last, seen } = setup();
  db(false);
  c.browser(false);
  assert.equal(c.status(), 'offline');
  db(true, ['a']);
  assert.ok(c.isWaiting('a'));
  assert.equal(last().waiting, 1);
  c.browser(true);
  assert.equal(c.status(), 'offline', 'the browser alone does not count as being back');
  db(false, ['a']);
  assert.equal(c.status(), 'syncing');
  db(false);
  assert.deepEqual(last(), { status: 'online', waiting: 0, back: { rounds: 1 } });
  assert.equal(seen.filter((x) => x.back).length, 1);
});

test('a signal that carries nothing is noticed after a few seconds', () => {
  const start = setup();
  start.db(true);
  start.pass(SLOW_MS + 20);
  assert.equal(start.c.status(), 'offline', 'the database never answered');
  const save = setup();
  save.db(false);
  save.db(false, ['a']);
  save.pass(SLOW_MS + 20);
  assert.equal(save.c.status(), 'offline', 'a round is not confirmed');
  save.db(false, ['a', 'b']);
  assert.equal(save.c.status(), 'offline', 'another save does not look like being back');
  save.db(false);
  assert.deepEqual(save.last().back, { rounds: 2 });
});

test('a round the database refused is not counted as synced', () => {
  const { c, db, last } = setup();
  c.browser(false);
  db(true, ['new'], ['a', 'new']);
  c.browser(true);
  db(false, [], ['a']);
  assert.deepEqual(last().back, { rounds: 0 });
});

test('the wording', () => {
  assert.equal(barText({ status: 'online', waiting: 0 }), '');
  assert.match(barText({ status: 'offline', waiting: 2 }), /offline\. 2 rounds will sync/);
  assert.equal(savedText('Round added', 'offline'), 'Round added offline. It will sync when you are connected.');
  assert.equal(savedText('Round added', 'online'), 'Round added');
  assert.equal(backText(1), 'Back online. 1 round synced.');
  assert.equal(backText(0), 'Back online.');
});

/* ------------------------------------------------------- refused just after signing in */

const refusal = Object.assign(new Error('refused'), { code: 'permission-denied' });
const noSignal = Object.assign(new Error('no signal'), { code: 'unavailable' });

/** A clock of its own. `pass` lets answers arrive between two timers. */
function clock() {
  let time = 0;
  let timers = [];
  let ids = 0;
  const tick = () => new Promise((r) => setImmediate(r));
  return {
    now: () => time,
    later: (fn, ms) => (timers.push({ id: ++ids, fn, at: time + ms }), ids),
    cancel: (id) => (timers = timers.filter((t) => t.id !== id)),
    waiting: () => timers.length,
    async pass(ms) {
      for (const end = time + ms; ; ) {
        await tick();
        const next = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) return void (time = end);
        time = next.at;
        timers = timers.filter((t) => t !== next);
        next.fn();
      }
    },
  };
}

/** A database that refuses while `refuses()` is true, 100 ms after it is asked. */
function listening(refuses) {
  const c = clock();
  const seen = { started: 0, stopped: 0, failed: [] };
  const stop = listenAgain(
    (onError) => {
      seen.started++;
      const timer = c.later(() => refuses() && onError(refusal), 100);
      return () => (seen.stopped++, c.cancel(timer));
    },
    (e) => seen.failed.push(e),
    c,
  );
  return { c, seen, stop };
}

test('a refused listener is made again until it is let in, and nobody hears of it', async () => {
  let refused = true;
  const { c, seen } = listening(() => refused);
  await c.pass(3000);
  assert.ok(seen.started > 2);
  refused = false;
  await c.pass(60000);
  const { started } = seen;
  await c.pass(60000);
  assert.deepEqual([seen.started, seen.failed.length, c.waiting()], [started, 0, 0]);
});

test('a refusal that lasts is reported once, after ten seconds', async () => {
  const { c, seen } = listening(() => true);
  await c.pass(REFUSED_MS - 200);
  assert.equal(seen.failed.length, 0);
  await c.pass(60000);
  assert.deepEqual([seen.failed, c.waiting()], [[refusal], 0]);
});

test('refused again much later is a new problem, with its own ten seconds', async () => {
  let refused = false;
  const c = clock();
  const failed = [];
  let refuse;
  listenAgain((onError) => {
    refuse = onError;
    if (refused) c.later(() => onError(refusal), 100);
    return () => {};
  }, (e) => failed.push(e), c);
  refuse(refusal);
  await c.pass(60000);
  refused = true;
  refuse(refusal);
  await c.pass(REFUSED_MS - 200);
  assert.equal(failed.length, 0);
  await c.pass(2000);
  assert.equal(failed.length, 1);
});

test('any other error is reported at once', () => {
  const c = clock();
  const failed = [];
  listenAgain((onError) => (c.later(() => onError(noSignal), 0), () => {}), (e) => failed.push(e), c);
  return c.pass(1).then(() => assert.deepEqual([failed, c.waiting()], [[noSignal], 0]));
});

test('after stopping, no further attempt is made', async () => {
  const { c, seen, stop } = listening(() => true);
  await c.pass(100); // refused, and waiting for the next attempt
  assert.equal(c.waiting(), 1);
  stop();
  await c.pass(60000);
  assert.deepEqual([seen.started, seen.failed.length, c.waiting()], [1, 0, 0]);
});

test('a refused question is asked again, for ten seconds, and only while it is wanted', async () => {
  const c = clock();
  let asked = 0;
  const twice = askAgain(async () => { if (++asked < 3) throw refusal; return 'yes'; }, () => true, c);
  await c.pass(3000);
  assert.equal(await twice, 'yes');

  const never = askAgain(async () => { throw refusal; }, () => true, c).catch((e) => e);
  await c.pass(REFUSED_MS + 2000);
  assert.deepEqual([await never, c.waiting()], [refusal, 0]);

  asked = 0;
  let wanted = true;
  const gone = askAgain(async () => { asked++; throw refusal; }, () => wanted, c).catch((e) => e);
  await c.pass(10);
  wanted = false;
  await c.pass(5000);
  assert.deepEqual([await gone, asked], [refusal, 1]);
});

test('with no signal a question is only asked again when told to keep on', async () => {
  const c = clock();
  await assert.rejects(askAgain(async () => { throw noSignal; }, () => true, c), noSignal);
  let asked = 0;
  const later = askAgain(async () => { if (++asked < 50) throw noSignal; return 'yes'; }, () => true, { ...c, keepOn: () => true });
  await c.pass(NO_SIGNAL_MS * 50);
  assert.deepEqual([await later, asked], ['yes', 50]);
  await assert.rejects(askAgain(async () => { throw new Error('broken'); }, () => true, { ...c, keepOn: () => true }), /broken/);
});

const tabStorage = (kept = new Map()) => ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) });

test('the page starts afresh once for a sign-in problem, and again only after it has loaded', () => {
  const storage = tabStorage();
  let reloads = 0;
  const page = () => createFreshStart({ storage: () => storage, reload: () => reloads++ }); // each reload is a new page
  let p = page();
  assert.deepEqual([p.once('a'), p.once('a')], [true, true], 'several listeners fail together');
  assert.equal(reloads, 1);
  p = page();
  assert.equal(p.once('a'), false);
  p = page();
  assert.equal(p.once('a'), false, 'Try again does not set it off either');
  assert.equal(reloads, 1);
  p.loaded();
  assert.equal(page().once('a'), true);
  assert.equal(reloads, 2);
  assert.equal(page().once('b'), true, 'another player has not had a turn');
});

test('where nothing can be remembered the page never starts afresh', () => {
  const none = [() => { throw new Error('blocked'); }, () => null, () => ({ getItem: () => null, setItem() {}, removeItem() {} }), () => ({ getItem: () => null, setItem() { throw new Error('full'); }, removeItem() {} })];
  for (const storage of none) {
    const p = createFreshStart({ storage, reload: () => assert.fail('it could go on for ever') });
    assert.equal(p.once('a'), false);
    p.loaded();
  }
});

/* ------------------------------------------------------ rounds waiting for a note only */

const memory = () => {
  const kept = new Map();
  return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
};
const docs = (rounds) => new Map(Object.entries(rounds).map(([id, data]) => [id, { data: () => data }]));
const round = (score, played) => ({ date: '2026-01-01', score, ...(played ? { played } : {}) });

function noted(storage = memory()) {
  let time = 1000;
  let timers = [];
  const seen = [];
  const c = createConnection({ onChange: (x) => seen.push(x), now: () => time, later: (fn, ms) => (timers = [{ fn, at: time + ms }]), cancel: () => (timers = []), storage: () => storage });
  const pass = (ms) => {
    time += ms;
    const due = timers.filter((t) => t.at <= time);
    timers = timers.filter((t) => t.at > time);
    due.forEach((t) => t.fn());
  };
  const db = (rounds, pending = [], fromCache = false) => c.rounds({ fromCache, pending, all: Object.keys(rounds), docs: docs(rounds) });
  return { c, seen, pass, db, storage, last: () => seen[seen.length - 1] };
}

test('a note that is slow to send is not waited for: no mark, and not offline', () => {
  const { c, seen, pass, db } = noted();
  db({ a: round(90), b: round(91) });
  db({ a: round(90, { mode: 'overPar' }), b: round(91, { mode: 'overPar' }) }, ['a', 'b']);
  pass(SLOW_MS * 3);
  assert.equal(c.status(), 'online');
  assert.equal(c.isWaiting('a'), false);
  assert.ok(seen.every((x) => x.status === 'online' && !x.back));
});

test('offline, only the rounds the player saved are counted, a note on them or not', () => {
  const { c, db, last } = noted();
  db({ a: round(90), b: round(91), c: round(92) });
  c.browser(false);
  // 'a' is edited, the keeper follows with notes on 'a' and 'b', 'c' has a note only, 'd' is new
  db({ a: round(85), b: round(91), c: round(92) }, ['a']);
  db({ a: round(85, { mode: 'overPar' }), b: round(91, { mode: 'overPar' }), c: round(92, { mode: 'overPar' }), d: round(80) }, ['a', 'b', 'c', 'd']);
  assert.equal(last().waiting, 2);
  assert.deepEqual(['a', 'b', 'c', 'd'].map(c.isWaiting), [true, false, false, true]);
  // a round with only a note that is edited afterwards counts from then on
  db({ a: round(85, { mode: 'overPar' }), b: round(70), c: round(92, { mode: 'overPar' }), d: round(80) }, ['a', 'b', 'c', 'd']);
  assert.equal(last().waiting, 3);
  c.browser(true);
  db({ a: round(85), b: round(70), c: round(92), d: round(80) });
  assert.deepEqual(last().back, { rounds: 3 });
});

test('opened again with a note still unsent, it is still not counted; a round saved then is', () => {
  const storage = memory();
  const first = noted(storage);
  first.db({ a: round(90), b: round(91) });
  first.c.browser(false);
  first.db({ a: round(90, { mode: 'overPar' }), b: round(80) }, ['a', 'b']);
  const again = noted(storage);
  again.c.browser(false);
  again.db({ a: round(90, { mode: 'overPar' }), b: round(80) }, ['a', 'b'], true);
  assert.equal(again.last().waiting, 1);
  assert.deepEqual(['a', 'b'].map(again.c.isWaiting), [false, true]);
});
