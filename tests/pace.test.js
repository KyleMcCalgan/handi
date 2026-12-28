import { test } from 'node:test';
import assert from 'node:assert/strict';
import { timedRounds, paceSummary, paceSections, paceByCourse, atCourse, paceByPlayers, paceAndScore, sectionNames } from '../js/pace.js';

let n = 0;
/** A round with a note: how long, the parts, and what else. */
const round = (minutes, sections, more = {}, players = 2) => ({ id: 'r' + ++n, date: '2026-12-01', courseId: 'a', course: 'Alpha', holes: 18, score: 90, par: 72, played: { players, scored: 0, ...(minutes ? { minutes } : {}), ...(sections ? { sections } : {}) }, ...more });
const timed = (...rounds) => timedRounds(rounds, { noteOf: (r) => r.played });

test('only rounds with a time take part, and parts only when there are as many as the holes need', () => {
  assert.deepEqual(timed(round(0), round(240), { ...round(230), played: null }, round(250, '40,40,40')).map((x) => [x.minutes, x.sections]), [[240, null], [250, null]]);
  const [x] = timed(round(120, '40,,40', { holes: 9 }));
  assert.deepEqual([x.holes, x.sections], [9, [40, null, 40]]);
  assert.equal(timedRounds([round(200)], { noteOf: (r) => r.played, venueOf: () => 'merged' })[0].courseId, 'merged');
  assert.deepEqual([sectionNames(18).length, sectionNames(9).length], [6, 3]);
});

test('the average, the quickest, and lately against before only when there are enough of both', () => {
  assert.equal(paceSummary([]), null);
  const one = paceSummary(timed(round(233)));
  assert.deepEqual([one.rounds, one.average, one.quickest.minutes, one.recent], [1, 233, 233, null]);
  assert.equal(paceSummary(timed(...[240, 250, 230, 240, 250, 240].map((m) => round(m)))).recent, null, 'one round before is no comparison');
  const s = paceSummary(timed(...[260, 260, 240, 240, 200, 240, 240].map((m) => round(m))));
  assert.deepEqual([s.rounds, s.quickest.minutes, s.recent.rounds, s.recent.before, s.recent.change], [7, 200, 5, 2, 232 - 260]);
  assert.equal(paceSummary(timed(round(108, null, { holes: 9 }))).perHole, 12);
});

test('every three holes: averages of what is known, and nothing is named after one round', () => {
  assert.equal(paceSections(timed(round(233))), null);
  const one = paceSections(timed(round(240, '50,30,40,,40,40')));
  assert.deepEqual([one.quickest, one.slowest, one.nines, one.rounds], [null, null, null, 1]);
  assert.deepEqual(one.parts.map((x) => x.rounds), [1, 1, 1, 0, 1, 1]);
  assert.equal(one.parts[3].average, null);
  const s = paceSections(timed(round(240, '60,30,40,,40,42'), round(240, '60,34,40,20,40,44'), round(200)));
  assert.deepEqual([s.rounds, s.quickest.name, s.quickest.average, s.quickest.rounds], [2, '4–6', 32, 2], 'holes 10 to 12 were quicker, but only once');
  assert.equal(s.slowest.name, '16–18', 'holes 1 to 3 have the wait on the first tee in them');
  assert.deepEqual([s.nines.rounds, s.nines.front, s.nines.back], [1, 134, 104]);
  const first = paceSections(timed(round(240, '30,40,40,40,40,40'), round(240, '30,40,40,40,40,41')));
  assert.equal(first.quickest.name, '1–3', 'quickest in spite of the wait');
  const level = paceSections(timed(round(240, '40,40,40,40,40,40'), round(240, '40,40,40,40,40,40')));
  assert.deepEqual([level.quickest, level.slowest], [null, null]);
});

test('by course: the most played first, by the course it is now', () => {
  const list = timed(round(240), round(220, null, { courseId: 'b', course: 'Beta' }), round(200), round(230, null, { courseId: '', course: 'Old' }));
  assert.deepEqual(paceByCourse(list).map((c) => [c.id, c.name, c.rounds, c.average, c.quickest]), [['a', 'Alpha', 2, 220, 200], ['b', 'Beta', 1, 220, 220], ['Old', 'Old', 1, 230, 230]]);
  assert.equal(atCourse(list, 'a').length, 2);
  assert.equal(atCourse(list, 'Old').length, 1);
});

test('by group size: each size, and a difference only between sizes seen twice', () => {
  const list = timed(round(180, null, {}, 1), round(200, null, {}, 2), round(210, null, {}, 2), round(250, null, {}, 4));
  assert.deepEqual(paceByPlayers(list).sizes.map((x) => [x.players, x.rounds, x.average]), [[1, 1, 180], [2, 2, 205], [4, 1, 250]]);
  assert.equal(paceByPlayers(list).between, null);
  const { between } = paceByPlayers([...list, ...timed(round(240, null, {}, 4))]);
  assert.deepEqual([between.small.players, between.large.players, between.minutes], [2, 4, 40]);
});

test('pace and score: from six rounds, and only when the halves differ in time', () => {
  const rounds = [200, 260, 210, 250, 220, 240].map((m, i) => round(m, null, { score: i % 2 ? 95 : 85 }));
  assert.equal(paceAndScore(timed(...rounds.slice(1))), null);
  const s = paceAndScore(timed(...rounds));
  assert.deepEqual([s.rounds, s.quick.average, s.quick.over, s.slow.average, s.slow.over], [3, 210, 13, 250, 23]);
  assert.equal(paceAndScore(timed(...rounds.map(() => round(240)))), null);
});
