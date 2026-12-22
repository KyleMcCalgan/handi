import test from 'node:test';
import assert from 'node:assert/strict';
import { validPutts, validFairways, greensHit, puttsProblem, roundHoleStats, hasFairway } from '../js/hole-stats.js';
import { scorecardTable } from '../js/scorecard.js';

const list = (fill, ...first) => Object.assign(Array(18).fill(fill), first);
const PARS = list(4, 3, 5); // hole 1 a par 3, hole 2 a par 5

test('18 entries, gaps allowed, but not all of them', () => {
  assert.ok(validPutts(list(2, null, 0)));
  assert.ok(validFairways(list(null, 'left')));
  for (const bad of [list(null), Array(17).fill(2), list(2, 13), list(2, 1.5), list(2, '2'), null]) assert.equal(validPutts(bad), false);
  assert.equal(validFairways(list('centre', 'middle')), false);
});

test('a green is hit when the strokes before the putts are par minus two or better', () => {
  // par in 2 putts, bogey in 2, birdie in 1, bogey in 3, a hole in one on a par 3
  assert.deepEqual(greensHit(list(0, 0, 1, -1, 1, -2), list(null, 2, 2, 1, 3, 0)).slice(0, 6), [true, false, true, true, true, null]);
  assert.ok(greensHit(null, list(2)).every((v) => v === null), 'not without the scores');
});

test('putts must fit the strokes', () => {
  assert.equal(puttsProblem(list(2), { holeScores: list(0), pars: PARS, score: 72 }), '');
  assert.match(puttsProblem(list(2, 4), { holeScores: list(0), pars: PARS, score: 72 }), /Hole 1 has 4 putts but a score of 3/);
  assert.match(puttsProblem(list(5), { score: 80 }), /add up to 90, more than your score of 80/);
  assert.match(puttsProblem(list(2, 13)), /hole 1 must be a whole number/);
  assert.equal(puttsProblem(list(null), { score: 80 }), '');
});

test('the totals count only what was recorded, and no fairway on a par 3', () => {
  const s = roundHoleStats({ holeScores: list(0), putts: list(null, 2, 1), fairways: list(null, 'centre', 'centre', 'left', 'right') }, PARS);
  assert.deepEqual(s, { putts: { total: 3, holes: 2 }, fairways: { hit: 1, of: 3, left: 1, right: 1 }, greens: { hit: 1, of: 2 } });
  assert.deepEqual(roundHoleStats({ holeScores: list(0) }), { putts: null, fairways: null, greens: null });
  assert.equal(hasFairway(null, 0), true, 'no scorecard: any hole may have one');
});

test('the table gains rows for putts, fairways and greens, with or without a scorecard', () => {
  const full = scorecardTable({ pars: PARS }, { vsPar: list(0), total: 72, putts: list(2), fairways: list('centre', 'centre', 'left') });
  for (const label of ['Score', 'Putts', 'Fairway', 'Green']) assert.ok(full.includes(`>${label}<`), label);
  assert.match(full, /Fairway<\/th><td>–<\/td><td>L/);
  const bare = scorecardTable(null, { putts: list(2) });
  assert.ok(bare.includes('>Putts<') && !bare.includes('>Green<'));
});
