import test from 'node:test';
import assert from 'node:assert/strict';
import { createConnection, barText, savedText, backText, SLOW_MS } from '../js/connection.js';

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
