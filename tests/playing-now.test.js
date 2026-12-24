import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayingNow, CHECK_MS } from '../js/playing-now.js';

const MIN = 60000;
const summary = (asOf, extra = {}) => ({ group: 'abcdefghij0123456789', courseName: 'Royal Durban', holes: 18, played: 1, toPar: 0, others: 0, lastHoles: [1], lastPars: [4], lastStrokes: [4], asOf, ...extra });

/** A clock and a database of its own. `answer(uid)` gives the summary, or throws. */
function setUp({ friends = ['josh'], answer = () => null } = {}) {
  let time = 1_000_000_000;
  let timers = [];
  const x = { friends, answer, asked: [], told: 0 };
  const later = (fn, ms) => (timers.push({ fn, at: time + ms }), timers[timers.length - 1]);
  const cancel = (t) => (timers = timers.filter((y) => y !== t));
  x.now = () => time;
  x.settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
  x.pass = async (ms) => {
    const until = time + ms;
    for (;;) {
      const next = timers.filter((t) => t.at <= until).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      time = Math.max(time, next.at);
      cancel(next);
      next.fn();
      await x.settle();
    }
    time = until;
  };
  x.now_ = createPlayingNow({ friends: () => x.friends, me: () => 'me', fetch: async (uid) => { x.asked.push(uid); return x.answer(uid); }, now: x.now, later, cancel });
  x.now_.subscribe(() => x.told++);
  return x;
}

test('one check asks for you and every friend, one check at a time', async () => {
  const x = setUp({ friends: ['josh', 'ann'] });
  x.answer = (uid) => (uid === 'ann' ? null : summary(x.now(), { played: uid === 'me' ? 5 : 1 }));
  const first = x.now_.refresh();
  assert.equal(x.now_.state().loading, true);
  assert.equal(x.now_.state().checkedAt, 0);
  assert.equal(x.now_.refresh(), first);
  await first;
  assert.deepEqual(x.asked, ['me', 'josh', 'ann']);
  const state = x.now_.state();
  assert.deepEqual([state.rows.map((r) => r.uid), state.mine.played, state.loading, state.offline], [['josh'], 5, false, false]);
  assert.equal(x.now_.of('josh').uid, 'josh');
  assert.equal(x.now_.of('ann'), null);
});

test('it is not asked again within maxAge, unless there is a new friend', async () => {
  const x = setUp();
  await x.now_.refresh();
  await x.now_.refresh({ maxAge: 30000 });
  assert.equal(x.asked.length, 2);
  x.friends = ['josh', 'ann'];
  await x.now_.refresh({ maxAge: 30000 });
  assert.equal(x.asked.length, 5);
  await x.pass(31000);
  await x.now_.refresh({ maxAge: 30000 });
  assert.equal(x.asked.length, 8);
});

test('without friends nothing is asked', async () => {
  const x = setUp({ friends: [] });
  await x.now_.refresh();
  assert.deepEqual(x.asked, []);
});

test('a refusal means not playing; no signal keeps the last list, which grows old', async () => {
  const x = setUp();
  x.answer = () => summary(x.now());
  await x.now_.refresh();
  x.answer = () => { throw new Error('offline'); };
  await x.now_.refresh();
  assert.deepEqual([x.now_.state().offline, x.now_.state().rows.length], [true, 1]);
  await x.pass(179 * MIN);
  assert.equal(x.now_.state().rows.length, 1);
  await x.pass(2 * MIN);
  assert.equal(x.now_.state().rows.length, 0);
  x.answer = () => summary(x.now());
  await x.now_.refresh({ maxAge: 30000 });
  assert.deepEqual([x.now_.state().offline, x.now_.state().rows.length], [false, 1]);
  x.answer = () => null;
  await x.now_.refresh();
  assert.equal(x.now_.state().rows.length, 0);
});

test('a request that never answers counts as no signal after ten seconds', async () => {
  const x = setUp({ answer: () => new Promise(() => {}) });
  x.now_.refresh();
  await x.settle();
  await x.pass(9000);
  assert.equal(x.now_.state().loading, true);
  await x.pass(2000);
  assert.deepEqual([x.now_.state().loading, x.now_.state().offline], [false, true]);
});

test('while somebody looks, it asks every three minutes and the ages move on every minute', async () => {
  const x = setUp();
  await x.now_.refresh();
  x.now_.watch(true);
  x.now_.watch(true);
  const told = x.told;
  await x.pass(2 * MIN + 1000);
  assert.deepEqual([x.asked.length, x.told - told], [2, 2]);
  await x.pass(CHECK_MS - 2 * MIN);
  assert.equal(x.asked.length, 4);
  x.now_.watch(false);
  await x.pass(30 * MIN);
  assert.equal(x.asked.length, 4);
});

test('answers for somebody who signed out, or is no longer a friend, are thrown away', async () => {
  const x = setUp();
  let give;
  x.answer = (uid) => (uid === 'me' ? null : new Promise((resolve) => (give = resolve)));
  const check = x.now_.refresh();
  await x.settle();
  x.now_.reset();
  give(summary(x.now()));
  await check;
  assert.deepEqual([x.now_.state().rows, x.now_.state().checkedAt, x.now_.state().loading], [[], 0, false]);
  x.answer = () => summary(x.now());
  await x.now_.refresh();
  assert.equal(x.now_.state().rows.length, 1);
  x.friends = ['ann'];
  assert.equal(x.now_.state().rows.length, 0);
});
