import test from 'node:test';
import assert from 'node:assert/strict';
import { holeTotals, usableRounds, usualMiss, shotTrend, compareHere, courseRecord, courseHoles, holeExtremes } from '../js/hole-totals.js';

const list = (fill, ...first) => Object.assign(Array(18).fill(fill), first);
const PARS = list(4, 3, 5); // hole 1 a par 3, hole 2 a par 5
const round = (x = {}) => ({ id: 'r', date: '2026-10-01', course: 'A', holes: 18, qualifying: true, score: 90, par: 72, holeScores: null, putts: null, fairways: null, ...x });

test('nothing recorded gives nothing, not zeros', () => {
  assert.deepEqual(holeTotals([round(), round()]), { putts: null, onGreens: null, fairways: null, greens: null, after: null });
  assert.deepEqual(holeTotals([]).putts, null);
});

test('9-hole and non-qualifying rounds stay out unless asked for', () => {
  const rounds = [round(), round({ qualifying: false }), round({ holes: 9 })];
  assert.equal(usableRounds(rounds).length, 1);
  assert.equal(usableRounds(rounds, true).length, 2);
});

test('putts per round use only complete rounds, the rest every hole recorded', () => {
  const { putts } = holeTotals([round({ putts: list(2, 1, 3) }), round({ putts: list(null, 4, 0) }), round()]);
  assert.deepEqual([putts.full, putts.perRound, putts.rounds, putts.holes], [1, 36, 2, 20]);
  assert.deepEqual([putts.one, putts.two, putts.three], [2, 16, 2]);
  assert.equal(putts.perHole, 2);
  const part = holeTotals([round({ putts: list(null, 2) })]).putts;
  assert.equal(part.perRound, null);
  assert.equal(part.perHole, 2);
});

test('fairways leave out par 3s when the pars are known, and say when they are not', () => {
  const r = round({ fairways: list(null, 'left', 'right', 'centre', 'centre') });
  assert.deepEqual(holeTotals([r], () => PARS).fairways, { of: 3, hit: 2, left: 0, right: 1, rate: 2 / 3, rounds: 1, noPars: 0 });
  const f = holeTotals([r]).fairways;
  assert.deepEqual([f.of, f.left, f.noPars], [4, 1, 1]);
});

test('greens need the score and the putts, and split by the tee shot', () => {
  const r = round({ holeScores: list(0), putts: list(2, 2, 1, 2, 1), fairways: list(null, 'left', 'centre', 'centre', 'right') });
  const t = holeTotals([r], () => PARS);
  assert.deepEqual([t.greens.hit, t.greens.of], [16, 18]);
  assert.equal(t.onGreens.perHole, 2);
  assert.deepEqual(t.after, { hit: { of: 2, hit: 1, rate: 0.5 }, miss: { of: 1, hit: 0, rate: 0 } });
  assert.equal(holeTotals([round({ putts: list(2) })]).greens, null);
});

test('a usual miss needs three on one side, and more than on the other', () => {
  assert.equal(usualMiss({ left: 2, right: 0 }), '');
  assert.equal(usualMiss({ left: 3, right: 3 }), '');
  assert.equal(usualMiss({ left: 3, right: 2 }), 'left');
  assert.equal(usualMiss({ left: 0, right: 4 }), 'right');
});

test('the chart leaves out rounds with too little recorded', () => {
  const rounds = [
    round({ id: 'a', putts: list(2), fairways: list(null, null, 'centre') }),
    round({ id: 'b', putts: list(2, null), fairways: list('centre', null, 'left') }),
  ];
  assert.deepEqual(shotTrend(rounds, () => PARS, 'putts').map((p) => [p.id, p.value]), [['a', 36]]);
  const fw = shotTrend(rounds, () => PARS, 'fairways');
  assert.deepEqual(fw.map((p) => [p.id, p.hit, p.of]), [['b', 16, 17]]);
  assert.deepEqual(shotTrend(rounds, () => PARS, 'greens'), []);
});

test('a course is called better or worse only with three rounds there and three elsewhere', () => {
  const at = (n, putts, extra = {}) => Array.from({ length: n }, () => round({ putts: list(putts), ...extra }));
  const row = (here, away) => compareHere(holeTotals(here), holeTotals([...here, ...away]))[0];
  assert.deepEqual([row(at(3, 1), at(3, 2)).verdict, row(at(3, 1), at(3, 2)).here, row(at(3, 1), at(3, 2)).usual], ['better', 18, 27]);
  assert.equal(row(at(3, 3), at(3, 2)).verdict, 'worse');
  assert.equal(row(at(3, 2), at(3, 2)).verdict, 'same');
  assert.equal(row(at(2, 1), at(9, 2)).verdict, '');
  assert.equal(row(at(3, 1), at(2, 2)).verdict, '');
  assert.equal(row(at(3, 1), []).usual, null, 'no usual figure when every round is here');
  const part = row(Array.from({ length: 3 }, () => round({ putts: list(null, 1) })), at(3, 2));
  assert.deepEqual([part.perHole, part.here], [true, 1]);
  assert.deepEqual(compareHere(holeTotals([round()]), holeTotals(at(4, 2))), []);
});

test('fairways: more is better', () => {
  const at = (n, side) => Array.from({ length: n }, () => round({ fairways: list(side, 'left') }));
  const here = at(3, 'centre');
  assert.equal(compareHere(holeTotals(here), holeTotals([...here, ...at(3, 'right')]))[0].verdict, 'better');
});

test('the record counts every round played but averages only full ones', () => {
  const rounds = [round({ score: 90 }), round({ score: 80, date: '2026-11-01' }), round({ score: 45, par: 36, holes: 9 }), round({ score: 60, qualifying: false })];
  const rec = courseRecord(rounds);
  assert.deepEqual([rec.played, rec.nine, rec.counted, rec.average, rec.averageOver, rec.best, rec.last], [4, 1, 2, 85, 13, 80, '2026-11-01']);
  assert.equal(courseRecord(rounds, true).best, 60);
  assert.deepEqual([courseRecord([rounds[2]]).average, courseRecord([rounds[2]]).best], [null, null]);
});

test('hole by hole over the rounds here, with or without a scorecard', () => {
  const rounds = [
    round({ holeScores: list(1, 3, -1), putts: list(2, 3, null), fairways: list(null, 'left', 'left') }),
    round({ holeScores: list(1, 2, 0) }),
    round(),
  ];
  const holes = courseHoles(rounds, PARS);
  assert.deepEqual([holes[0].par, holes[0].rounds, holes[0].average, holes[0].best], [3, 2, 2.5, 2]);
  assert.deepEqual(holes[0].putts, { of: 1, average: 3, three: 1 });
  assert.equal(holes[0].fairways.of, 0, 'a par 3 has no fairway');
  assert.equal(holes[1].fairways.left, 1);
  assert.equal(holes[1].putts.average, null);
  assert.equal(courseHoles(rounds)[0].par, null);
  assert.equal(courseHoles(rounds, PARS.slice(0, 9))[0].par, null, 'a nine-hole card does not fit');
});

test('hardest and easiest wait for three rounds and never overlap', () => {
  const play = (n) => Array.from({ length: n }, () => round({ holeScores: list(1, 3, -1, 2, 0) }));
  assert.equal(holeExtremes(courseHoles(play(2))), null);
  const x = holeExtremes(courseHoles(play(3)));
  assert.deepEqual(x.hardest.map((h) => h.hole), [1, 3, 5]);
  assert.deepEqual(x.easiest.map((h) => h.hole), [2, 4, 6]);
  assert.equal(holeExtremes(courseHoles(Array(3).fill(round({ holeScores: list(1) })))), null, 'nothing to tell apart');
});
