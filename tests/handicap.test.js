import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, officialCountRule, sinceLastRound, windowPositions, handicapSeries, shortRule } from '../js/handicap.js';
import { niceTicks, groupByCourse } from '../js/stats.js';

const rated = { useCourseRatings: true, useCustomSelection: false, customBestCount: 8, customWindowCount: 20 };
const plain = { ...rated, useCourseRatings: false };
const round = (n, score, extra = {}) => ({ id: 'r' + n, date: `2026-01-${String(n).padStart(2, '0')}`, score, par: 72, rating: 72, slope: 113, holes: 18, ...extra });

test('the score-count schedule and early-record adjustment', () => {
  assert.deepEqual(officialCountRule(2), { count: 0, adjustment: 0 });
  assert.deepEqual(officialCountRule(3), { count: 1, adjustment: -2 });
  assert.deepEqual(officialCountRule(20), { count: 8, adjustment: 0 });
});

test('three rounds give an estimate with the adjustment reported', () => {
  const rounds = [round(1, 90), round(2, 88), round(3, 87)];
  const c = calculate(rounds, rated);
  assert.equal(c.handicap, 13);
  assert.equal(c.adjustment, -2);
  assert.equal(calculate(rounds, plain).adjustment, 0);
  assert.equal(calculate(rounds.slice(0, 2), rated).handicap, null);
  assert.equal(calculate(rounds.slice(0, 2), rated).adjustment, 0);
});

test('unrated rounds are reported as missing, and 9-hole rounds have no differential', () => {
  const c = calculate([round(1, 90), round(2, 88, { rating: null }), round(3, 45, { holes: 9 })], rated);
  assert.equal(c.missing.length, 2);
  assert.equal(c.recordCount, 1);
});

test('custom selection uses its own window and count', () => {
  const custom = { ...rated, useCustomSelection: true, customBestCount: 1, customWindowCount: 2 };
  const c = calculate([round(1, 80), round(2, 90), round(3, 95)], custom);
  assert.equal(c.handicap, 18);
  assert.equal(shortRule(custom), 'Best 1 of 2');
  assert.equal(shortRule(rated), 'WHS schedule');
});

test('window positions count the rounds left before each score drops out', () => {
  const pos = windowPositions([round(1, 90), round(2, 88)], rated);
  assert.deepEqual(pos.map((p) => p.left), [19, 20]);
});

test('what changed with the last round', () => {
  const rounds = [round(1, 90), round(2, 92), round(3, 91), round(4, 82)];
  const s = sinceLastRound(rounds, rated);
  assert.equal(s.value, 10);
  assert.equal(s.counted, true);
  assert.equal(s.newBest, true);
  assert.equal(s.delta, 9 - 16);
  assert.equal(s.nextDrop.round.id, 'r4');
  assert.equal(sinceLastRound([], rated), null);
  assert.equal(handicapSeries(rounds, rated).length, 2);
});

test('axis ticks never repeat a label', () => {
  for (const [lo, hi] of [[12.2, 14.4], [0, 1], [3, 97], [-2.5, 2.5], [5, 5]]) {
    const { ticks, decimals } = niceTicks(lo, hi);
    const labels = ticks.map((t) => t.toFixed(decimals));
    assert.equal(new Set(labels).size, labels.length, labels.join());
    assert.ok(ticks[0] <= lo && ticks[ticks.length - 1] >= hi, `${ticks.join()} covers ${lo}..${hi}`);
  }
});

test('course results keep tee sets apart and leave 9-hole rounds out of averages', () => {
  const r = (date, teeId, v, extra = {}) => ({ courseId: 'c', course: 'Club', teeId, tee: teeId, date, holes: 18, qualifying: true, v, ...extra });
  const [g] = groupByCourse([r('2026-01-01', 'white', 10), r('2026-01-02', 'blue', 20), r('2026-01-03', 'white', 40, { holes: 9 })], (x) => x.v);
  assert.equal(g.n, 3);
  assert.equal(g.avg, 15);
  assert.deepEqual(g.tees.map((t) => [t.name, t.n, t.avg]), [['white', 2, 10], ['blue', 1, 20]]);
});
