import test from 'node:test';
import assert from 'node:assert/strict';
import { holeLimits, limitScore, countedScores, scoreBehind, countsAs } from '../js/hole-limit.js';
import { calculate, valueOf } from '../js/handicap.js';

const rated = { useCourseRatings: true, useCustomSelection: false, customBestCount: 8, customWindowCount: 20 };
const plain = { ...rated, useCourseRatings: false };
const SI = Array.from({ length: 18 }, (_, i) => i + 1); // hole 1 is the hardest
const holes = (each, set = {}) => Array.from({ length: 18 }, (_, i) => set[i + 1] ?? each);
const round = (n, holeScores, extra = {}) => ({
  id: 'r' + n, date: `2026-01-${String(n).padStart(2, '0')}`, score: 72 + (holeScores || []).reduce((s, v) => s + v, 0),
  par: 72, rating: 72, slope: 113, holes: 18, qualifying: true, holeScores, ...extra,
});
const flat = (n, over) => round(n, null, { score: 72 + over });

test('the limit is par + 2 and the shots on that hole', () => {
  assert.deepEqual(holeLimits(0, SI), holes(2));
  assert.deepEqual(holeLimits(18, SI), holes(3));
  const twenty = holeLimits(20, SI);
  assert.deepEqual([twenty[0], twenty[1], twenty[2]], [4, 4, 3]);
  const plus = holeLimits(-1, SI); // gives a shot back on stroke index 18
  assert.deepEqual([plus[0], plus[16], plus[17]], [2, 2, 1]);
});

test('par + 5 before there is a handicap, and never too strict without a stroke index', () => {
  assert.deepEqual(holeLimits(null, SI), holes(5));
  assert.deepEqual(holeLimits(20, null), holes(4));
  assert.deepEqual(holeLimits(18, null), holes(3));
  assert.deepEqual(holeLimits(20, SI.slice(0, 9)), holes(4), 'a 9-hole card does not say');
});

test('only the strokes over the limit come off', () => {
  assert.deepEqual(limitScore(round(1, holes(1, { 4: 6, 9: 4, 10: 3 })), holes(3)), { score: 72 + 15 + 13 - 4, holes: [4, 9] });
  assert.equal(limitScore(round(1, holes(1)), holes(3)), null);
});

test('each round is limited with the handicap going into it, for both ways of calculating', () => {
  const rounds = [flat(1, 20), flat(2, 20), flat(3, 20), round(4, holes(1, { 1: 8, 18: 8 }))];
  const got = countedScores(rounds, rated, () => SI);
  assert.deepEqual([...got.keys()], ['r4'], 'rounds without hole scores count in full');
  // over par: a handicap of 20, so 4 on hole 1 and 3 on hole 18. Rating: 20 - 2 = 18, so 3 on both.
  assert.deepEqual(got.get('r4'), { rating: { score: 72 + 16 + 6, holes: [1, 18] }, overPar: { score: 72 + 16 + 7, holes: [1, 18] } });
  const r4 = { ...rounds[3], counted: got.get('r4') };
  assert.equal(valueOf(r4, rated), 22);
  assert.equal(valueOf(r4, plain), 23);
  assert.equal(r4.score, 104, 'the score itself stays');
});

test('a limited round changes the handicap that later rounds are limited with', () => {
  const settings = { ...plain, useCustomSelection: true, customBestCount: 1, customWindowCount: 1 };
  const first = round(1, holes(0, { 1: 9 })); // no handicap yet: 9 counts as 5
  const got = countedScores([first, round(2, holes(0, { 1: 9 }))], settings, () => SI);
  assert.equal(got.get('r1').overPar.score, 77);
  assert.equal(got.get('r2').overPar.score, 75, 'going in with 5: one shot on hole 1');
  assert.equal(calculate([{ ...first, counted: got.get('r1') }], settings).handicap, 5);
});

test('rounds that do not qualify are limited but do not move the handicap; 9 holes and unrated tees are left alone', () => {
  const blow = holes(0, { 1: 12 });
  const got = countedScores(
    [round(1, blow, { qualifying: false }), round(2, blow, { holes: 9 }), round(3, blow, { rating: null, slope: null })], rated, () => null);
  assert.equal(got.get('r1').rating.score, 77);
  assert.equal(got.has('r2'), false);
  assert.deepEqual(Object.keys(got.get('r3')), ['overPar']);
});

test('the score behind a value', () => {
  for (const [score, rating, slope] of [[92, 70.3, 155], [89, 71.2, 128], [101, 68.9, 97]]) {
    const r = { score, par: 72, rating, slope, holes: 18 };
    assert.equal(scoreBehind(valueOf(r, rated), r, true), score);
    assert.equal(scoreBehind(valueOf(r, plain), r, false), score);
  }
  const r = { score: 104, par: 72, holes: 18 };
  assert.equal(countsAs(23, r, false), 'counts as 95');
  assert.equal(countsAs(32, r, false), '');
  assert.equal(scoreBehind(null, { par: 72 }, false), null);
  assert.equal(scoreBehind(12, { par: 72, rating: null, slope: null }, true), null);
});
