import test from 'node:test';
import assert from 'node:assert/strict';
import { holeForm, holeInsights, holeTone } from '../js/hole-form.js';
import { pickHole } from '../js/holes-view.js';

const list = (fill, ...first) => Object.assign(Array(18).fill(fill), first);
const PARS = list(4, 3, 5);
let n = 0;
const round = (courseId, holeScores, x = {}) => ({ id: 'r' + ++n, date: '2026-10-0' + (n % 9), courseId, course: courseId.toUpperCase(), holes: 18, holeScores, ...x });
const options = { parsOf: (r) => (r.courseId === 'a' ? PARS : null) };

test('each hole has its average, results and the courses the scores came from', () => {
  const rounds = [round('a', list(1, -1)), round('a', list(1, 0)), round('b', list(1, 4), { lost: list(0, 2), putts: list(2, 3) }), round('b', null)];
  const holes = holeForm(rounds, options);
  assert.equal(holes.length, 18);
  const [one] = holes;
  assert.deepEqual([one.average, one.best, one.worst], [1, -1, 4]);
  assert.deepEqual(one.results, { under: 1, par: 1, bogey: 0, double: 1 });
  assert.deepEqual(one.courses.map((c) => [c.course, c.rounds, c.average]), [['B', 1, 4], ['A', 2, -0.5]], 'hardest first');
  assert.deepEqual(one.played.map((x) => [x.round.course, x.score, x.par, x.lost]), [['B', 4, null, 2], ['A', 0, 3, null], ['A', -1, 3, null]], 'newest first');
  assert.deepEqual([one.putts, one.lost], [3, { balls: 2, rounds: 1 }]);
  assert.deepEqual(holeForm([]), []);
});

test('what stands out: nines, pars, the hole after a double, and one hole of one course', () => {
  const rounds = [round('a', list(1, 0, 2, 3)), round('a', list(1, 0, 1, 1)), round('b', list(1, 9))];
  const x = holeInsights(rounds, options);
  assert.equal(x.back, 1);
  assert.equal(x.start, (0 + 2 + 3 + 0 + 1 + 1 + 9 + 1 + 1) / 9);
  assert.deepEqual(x.pars[3], { holes: 2, average: 0 });
  assert.deepEqual(x.pars[5], { holes: 2, average: 1.5 });
  assert.deepEqual(x.afterDouble, { times: 3, average: (3 + 1 + 1) / 3 });
  assert.deepEqual([x.hardest.course, x.hardest.hole, x.hardest.average, x.hardest.rounds], ['A', 3, 2, 2], 'b was played once, so it cannot be');
  assert.deepEqual([x.easiest.hole, x.easiest.par], [1, 3]);
  assert.equal(holeInsights([round('b', list(1))]).hardest, null);
  assert.equal(holeInsights([]), null);
});

test('a hole is coloured against your usual one', () => {
  assert.deepEqual([0, 0.7, 1, 1.3, 2].map((v) => holeTone(v, 1)), [-2, -1, 0, 1, 2]);
});

test('two holes at a time, and never none', () => {
  assert.deepEqual(pickHole([1, 10], 4), [10, 4]);
  assert.deepEqual(pickHole([1, 10], 1), [10]);
  assert.deepEqual(pickHole([10], 10), [10]);
});
