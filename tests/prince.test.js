import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validHoleScores, hasHoleScores, usableRounds, roundToPar, holesMatchScore, selectRounds, princeOfWales,
  coursesWithHoles, missingHoleScores,
} from '../js/prince.js';

// The four rounds from the spreadsheet this feature was modelled on (strokes against par, hole 1 first).
const SHEET = [
  { id: 'a', date: '2026-12-01', course: 'Windsor', courseId: 'windsor', teeId: 'w', holes: 18, par: 72, score: 109, holeScores: [1, 1, 2, 4, 3, 2, 2, 0, 2, 4, 2, 1, 2, 3, 2, 1, 2, 3] },
  { id: 'b', date: '2026-12-02', course: 'Windsor', courseId: 'windsor', teeId: 'w', holes: 18, par: 72, score: 105, holeScores: [3, 1, 2, 2, 4, 3, 2, 2, 1, 1, 3, 1, 2, 1, 3, -1, 2, 1] },
  { id: 'c', date: '2026-12-03', course: 'Bluff', courseId: 'bluff', teeId: 'w', holes: 18, par: 72, score: 111, holeScores: [3, 2, 3, 1, 2, 2, 2, 2, 2, 3, 1, 1, 1, 1, 2, 2, 5, 4] },
  { id: 'd', date: '2026-12-04', course: 'Bluff', courseId: 'bluff', teeId: 'w', holes: 18, par: 72, score: 101, holeScores: [3, 2, 1, 0, 0, 4, 0, 1, 2, 1, 2, 2, 2, 2, 3, 2, 1, 1] },
];

test('the spreadsheet example: best of each hole adds up to 86', () => {
  const p = princeOfWales(SHEET);
  assert.deepEqual(p.holes.map((h) => h.best), [1, 1, 1, 0, 0, 2, 0, 0, 1, 1, 1, 1, 1, 1, 2, -1, 1, 1]);
  assert.equal(p.toPar, 14);
  assert.equal(p.par, 72);
  assert.equal(p.score, 86);
  assert.equal(p.count, 4);
  assert.equal(p.mixedPar, false);
});

test('the sheet rounds add up to the totals in the sheet', () => {
  assert.deepEqual(SHEET.map((r) => 72 + roundToPar(r)), [109, 105, 111, 101]);
  SHEET.forEach((r) => assert.ok(holesMatchScore(r.holeScores, r.score, r.par)));
});

test('it compares strokes against par, so different pars and courses mix', () => {
  const par71 = { id: 'e', date: '2026-12-05', course: 'Other', courseId: 'other', teeId: 'x', holes: 18, par: 71, score: 71, holeScores: Array(18).fill(0) };
  const p = princeOfWales([...SHEET, par71]);
  assert.equal(p.mixedPar, true);
  assert.equal(p.par, 71); // the most recent round's par
  assert.equal(p.toPar, SHEET.length ? princeOfWales(SHEET).holes.reduce((s, h) => s + Math.min(h.best, 0), 0) : 0);
  assert.ok(p.holes.every((h) => h.best <= 0));
});

test('it credits the best round and reports how far ahead of it the combined score is', () => {
  const p = princeOfWales(SHEET);
  assert.equal(p.bestRound.round.id, 'd');
  assert.equal(p.bestRound.toPar, 29);
  assert.equal(p.saved, 15);
  const single = princeOfWales([SHEET[3]]);
  assert.equal(single.saved, 0);
  assert.equal(single.toPar, 29);
});

test('on a tie the most recent round gets the credit', () => {
  const a = { ...SHEET[0], id: 'x1', date: '2026-01-01', holeScores: Array(18).fill(1) };
  const b = { ...SHEET[0], id: 'x2', date: '2026-02-01', holeScores: Array(18).fill(1) };
  assert.equal(princeOfWales([a, b]).holes[0].round.id, 'x2');
  assert.equal(princeOfWales([b, a]).holes[0].round.id, 'x2');
});

test('rounds without hole scores, and nine-hole rounds, never take part', () => {
  const none = { id: 'n', date: '2026-12-06', holes: 18, par: 72, score: 90 };
  const nine = { id: 'm', date: '2026-12-07', holes: 9, par: 36, score: 45, holeScores: Array(18).fill(0) };
  const short = { id: 's', date: '2026-12-08', holes: 18, par: 72, score: 90, holeScores: [1, 2, 3] };
  assert.equal(hasHoleScores(none), false);
  assert.equal(hasHoleScores(nine), false);
  assert.equal(hasHoleScores(short), false);
  assert.equal(princeOfWales([none, nine, short]), null);
  assert.deepEqual(usableRounds([none, ...SHEET, nine]).map((r) => r.id), ['a', 'b', 'c', 'd']);
  assert.deepEqual(missingHoleScores([none, nine, short, ...SHEET]).map((r) => r.id), ['s', 'n']);
});

test('hole score validation', () => {
  assert.equal(validHoleScores(Array(18).fill(0)), true);
  assert.equal(validHoleScores(Array(17).fill(0)), false);
  assert.equal(validHoleScores([...Array(17).fill(0), 1.5]), false);
  assert.equal(validHoleScores([...Array(17).fill(0), 13]), false);
  assert.equal(validHoleScores([...Array(17).fill(0), -5]), false);
  assert.equal(validHoleScores([...Array(17).fill(0), -4]), true);
  assert.equal(validHoleScores([...Array(17).fill(0), '1']), false);
  assert.equal(validHoleScores(null), false);
  assert.equal(holesMatchScore(Array(18).fill(1), 90, 72), true);
  assert.equal(holesMatchScore(Array(18).fill(1), 91, 72), false);
});

test('selecting rounds: latest n, latest n at a course, or a hand-picked set', () => {
  assert.deepEqual(selectRounds(SHEET, { mode: 'latest', count: 2 }).map((r) => r.id), ['c', 'd']);
  assert.deepEqual(selectRounds(SHEET, { mode: 'latest', count: 99 }).map((r) => r.id), ['a', 'b', 'c', 'd']);
  assert.deepEqual(selectRounds(SHEET, { mode: 'course', courseId: 'windsor', count: 1 }).map((r) => r.id), ['b']);
  assert.deepEqual(selectRounds(SHEET, { mode: 'course', courseId: 'bluff', count: 5 }).map((r) => r.id), ['c', 'd']);
  assert.deepEqual(selectRounds(SHEET, { mode: 'course', courseId: 'windsor', teeId: 'nope', count: 5 }), []);
  assert.deepEqual(selectRounds(SHEET, { mode: 'pick', ids: ['d', 'a', 'zzz'] }).map((r) => r.id), ['a', 'd']);
  assert.deepEqual(selectRounds(SHEET, undefined).length, 4);
  assert.deepEqual(selectRounds([], { mode: 'latest', count: 4 }), []);
});

test('the course picker lists courses with hole scores, most rounds first', () => {
  const extra = { ...SHEET[0], id: 'z', date: '2026-12-09', course: 'Windsor Park', courseId: 'windsorpark' };
  const list = coursesWithHoles([...SHEET, extra, { id: 'q', date: '2026-12-10', courseId: 'other', course: 'Other', holes: 18, par: 72, score: 90 }]);
  assert.deepEqual(list.map((c) => [c.id, c.rounds]), [['bluff', 2], ['windsor', 2], ['windsorpark', 1]]);
});
