import test from 'node:test';
import assert from 'node:assert/strict';
import { validLost, lostFields, lostOf, lostTotals, ballEaters, lostTrend } from '../js/lost-balls.js';

const list = (fill, ...first) => Object.assign(Array(18).fill(fill), first);
const round = (x = {}) => ({ id: 'r', date: '2026-10-01', courseId: 'a', course: 'A', holes: 18, holeScores: null, ...x });

test('a round has its holes or its total, and neither means not counted', () => {
  assert.ok(validLost(list(0)));
  for (const bad of [list(null), list(0, 10), list(0, 1.5), list(0, '1'), Array(9).fill(0), null]) assert.equal(validLost(bad), false);
  assert.deepEqual(lostFields({ holes: 18, lost: list(1), lostTotal: 4 }), { lost: list(1) });
  assert.deepEqual(lostFields({ holes: 9, lost: list(1), lostTotal: 4 }), { lostTotal: 4 });
  assert.deepEqual(lostFields({ holes: 18, lostTotal: null }), {});
  assert.equal(lostOf(round()), null);
  assert.deepEqual(lostOf(round({ lostTotal: 0 })), { total: 0, holes: null });
  assert.equal(lostOf(round({ lost: list(0, 2, 1) })).total, 3);
});

test('totals leave out rounds that were not counted, and averages leave out nine holes', () => {
  assert.equal(lostTotals([round()]), null);
  const t = lostTotals([round({ lostTotal: 4 }), round(), round({ lostTotal: 0 }), round({ id: 'late', lostTotal: 4 }), round({ holes: 9, lostTotal: 5 })]);
  assert.deepEqual([t.total, t.rounds, t.full, t.clean], [13, 4, 3, 1]);
  assert.equal(t.average, 8 / 3);
  assert.deepEqual([t.most.round.id, t.most.total], ['late', 4]);
  assert.equal(t.byHole, null);
  const nine = lostTotals([round({ holes: 9, lostTotal: 1 })]);
  assert.deepEqual([nine.average, nine.most], [null, null]);
});

test('the run without a lost ball goes on into the next round, and a lost ball has a cost', () => {
  const lost = list(0);
  lost[3] = 1;
  const { byHole } = lostTotals([round({ lost, holeScores: list(1, 1, 1, 1, 4) }), round({ lost: list(0), holeScores: list(1) })]);
  assert.deepEqual([byHole.run, byHole.now, byHole.holes[3]], [32, 32, 1]);
  assert.deepEqual(byHole.cost, { on: 4, off: 1, holes: 1 });
  assert.equal(lostTotals([round({ lost })]).byHole.cost, null, 'not without scores');
});

test('a hungry hole belongs to its course', () => {
  const at = (id, ...first) => round({ courseId: id, course: id.toUpperCase(), lost: list(0, ...first) });
  const eaters = ballEaters([at('a', 1), at('a', 1), at('b', 2, 1)]);
  assert.deepEqual(eaters.map((h) => [h.course, h.hole, h.lost, h.rounds]), [['B', 1, 2, 1], ['A', 1, 2, 2], ['B', 2, 1, 1]]);
});

test('the chart has counted 18-hole rounds only', () => {
  assert.deepEqual(lostTrend([round({ lostTotal: 2 }), round(), round({ holes: 9, lostTotal: 1 })]).map((p) => p.value), [2]);
});
