import test from 'node:test';
import assert from 'node:assert/strict';
import { dropFrom, countDown, planFor, spokenResult } from '../js/celebrate.js';

const rated = { useCourseRatings: true, useCustomSelection: false, customBestCount: 8, customWindowCount: 20 };
const plain = { ...rated, useCourseRatings: false };
const none = () => null;
const round = (n, over, extra = {}) => ({ id: 'r' + n, date: `2026-01-${String(n).padStart(2, '0')}`, score: 72 + over, par: 72, rating: 72, slope: 113, holes: 18, qualifying: true, ...extra });
const list = (...overs) => overs.map((over, i) => round(i + 1, over));
const five = list(20, 18, 16, 20, 20); // over par: best 1 of 5 = 16

test('a new round that lowers the handicap is a drop, in the way of calculating in use', () => {
  const six = [...five, round(6, 10)]; // best 2 of 6
  assert.deepEqual(dropFrom(six, 'r6', plain, none), { from: 16, to: 13, by: 3, low: true });
  assert.deepEqual(dropFrom(six, 'r6', rated, none), { from: 16, to: 12, by: 4, low: true }, 'with the early-record adjustment');
});

test('nothing for a rise, no change, a round that does not count, or one that is not there', () => {
  assert.equal(dropFrom([...five, round(6, 30)], 'r6', plain, none), null, 'up: the best 2 of 6');
  const seven = [...five, round(6, 16), round(7, 30)];
  assert.equal(dropFrom(seven, 'r7', plain, none), null, 'the same');
  assert.equal(dropFrom([...five, round(6, 2, { qualifying: false })], 'r6', plain, none), null);
  assert.equal(dropFrom([...five, round(6, -30, { holes: 9 })], 'r6', plain, none), null);
  assert.equal(dropFrom(five, 'r9', plain, none), null);
});

test('a first handicap is not a drop', () => {
  assert.equal(dropFrom(list(20, 18, 10), 'r3', plain, none), null);
  assert.equal(dropFrom([round(1, 5)], 'r1', plain, none), null);
});

test('a round without a rating cannot lower it by pushing an old one out', () => {
  const twenty = Array.from({ length: 20 }, (_, i) => round(i + 1, i === 0 ? 40 : 10 + i));
  const more = [...twenty, round(21, 0, { rating: null, slope: null })]; // best 7 of 19 instead of best 8 of 20
  assert.equal(dropFrom(more, 'r21', rated, none), null);
});

test('it counts from 0.1 as shown, not from less', () => {
  const custom = { ...plain, useCustomSelection: true, customBestCount: 20, customWindowCount: 20 };
  const same = Array.from({ length: 19 }, (_, i) => round(i + 1, 10));
  assert.deepEqual(dropFrom([...same, round(20, 9)], 'r20', custom, none), { from: 10, to: 9.9, by: 0.1, low: true }, '9.95 is shown as 9.9 or 10.0, by the same rounding as the page');
  const slope = { ...custom, useCourseRatings: true };
  assert.equal(dropFrom([...same, round(20, 9.2)], 'r20', slope, none), null, '9.96 is still 10.0');
});

test('an old round counts, but is a personal low only when today is the lowest ever', () => {
  // the lowest was 5, long ago; the window has moved on since
  const window5 = { ...plain, useCustomSelection: true, customBestCount: 1, customWindowCount: 3 };
  const rounds = [round(1, 5), round(5, 20), round(6, 20), round(7, 20), round(9, 20)];
  const added = [...rounds.slice(0, 4), round(8, 12), rounds[4]];
  assert.deepEqual(dropFrom(added, 'r8', window5, none), { from: 20, to: 12, by: 8, low: false });
  // the added round itself makes the past lower than today
  const past = [round(1, 20), round(2, 20), round(3, 3), round(4, 20)].map((r, i) => (i === 2 ? r : { ...r }));
  const avg = { ...plain, useCustomSelection: true, customBestCount: 3, customWindowCount: 3 };
  const drop = dropFrom([past[0], past[1], past[2], round(4, 20)], 'r3', avg, none);
  assert.deepEqual([drop.from, drop.to, drop.low], [20, 14.3, true]);
  const later = dropFrom([past[0], past[2], round(4, 26), round(5, 26)], 'r3', avg, none);
  assert.deepEqual([later.from, later.to, later.low], [24, 18.3, false], 'it was 11.5 after the old round');
});

test('a handicap that goes below zero', () => {
  const drop = dropFrom([...list(1, 1, 1, 1, 1), round(6, -3)], 'r6', plain, none);
  assert.deepEqual([drop.from, drop.to, drop.by], [1, -1, 2]);
  assert.equal(spokenResult(drop), 'Your handicap went down from 1.0 to -1.0. That is your lowest so far.');
});

test('the count-down goes one way, by tenths when it can, and ends on the number', () => {
  assert.deepEqual(countDown(14.6, 14.5, 600), [{ value: 14.5, at: 600 }]);
  assert.deepEqual(countDown(14.6, 14.3, 600).map((s) => s.value), [14.5, 14.4, 14.3]);
  for (const [from, to] of [[21.3, 12.9], [54, 0.1], [0.3, -1.2]]) {
    const steps = countDown(from, to, 1000);
    assert.ok(steps.length <= 16);
    assert.deepEqual([steps.at(-1).value, steps.at(-1).at], [to, 1000]);
    steps.reduce((a, s) => (assert.ok(s.value < a.value && s.at >= a.at), s), { value: from, at: 0 });
  }
});

test('it lasts about three seconds, a personal low a little longer, and stands still when asked to', () => {
  const small = planFor({ from: 14.6, to: 14.5, by: 0.1, low: false });
  const low = planFor({ from: 20, to: 12, by: 8, low: true });
  for (const p of [small, low]) assert.ok(p.closes >= 2500 && p.closes <= 3500 && p.closes - p.landed >= 1500);
  assert.ok(low.closes > small.closes);
  assert.equal(low.steps.at(-1).at, low.landed);
  assert.deepEqual(planFor({ from: 20, to: 12, by: 8, low: true }, { still: true }), { steps: [], landed: 0, closes: 3500 });
});
