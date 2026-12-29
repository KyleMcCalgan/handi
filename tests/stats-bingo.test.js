// Bingo bango bongo: the stats on a scorecard and in the Games tab (js/stats/bingo.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { GONE } from '../js/live.js';
import { cardStats } from '../js/game-card-stats.js';
import { cardStatsHTML } from '../js/game-card-stats-view.js';
import { readGames, recordOf } from '../js/games-record.js';
import { gameStatsHTML } from '../js/games-record-view.js';

const NAMES = ['Kyle', 'Jamie', 'Ann', 'Bob'];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
let made = 0;
/** `marks` and `strokes` have the first holes; the rest are `rest` and fours, or empty without `rest`. */
function card(players, marks, { rest = '', strokes = [], format = {}, names = NAMES, holes = 18, ...more } = {}) {
  made++;
  const on = (i) => i < marks.length || rest;
  return {
    id: 'g' + made, status: rest || marks.length === holes ? 'finished' : 'playing', date: '2026-12-01', startedAt: made, courseId: 'links', courseName: 'Links', holes, first: 1, hole: marks.length,
    pars: Array(holes).fill(null), strokeIndex: Array(holes).fill(null),
    players: Array.from({ length: players }, (_, p) => ({ name: names[p], strokes: Array.from({ length: holes }, (_, i) => (on(i) ? strokes[p]?.[i] ?? 4 : null)) })),
    format: { type: 'bingo', marks: Array.from({ length: holes }, (_, i) => marks[i] ?? rest), ...format }, ...more,
  };
}
const record = (...cards) => recordOf('bingo', readGames(cards).games);
const tab = (cards) => gameStatsHTML(readGames(cards), { section: 'bingo', by: {}, open: new Set() }, { esc, dateShort: (d) => d });

test('seven holes by hand: who got which, sweeps, runs, waits and the lead', () => {
  const x = card(3, ['000', '011', '111', '012', '110', '011', '101']);
  const s = cardStats(x);
  assert.deepEqual(s.got, [[4, 2, 2], [3, 5, 4], [0, 0, 1]]);
  assert.deepEqual(s.strip[0].map((h) => h.n), [3, 1, 0, 1, 1, 1, 1]);
  assert.deepEqual(s.sweeps, [[1], [3], []]);
  assert.deepEqual(s.run, { n: 6, runs: [{ p: 1, n: 6, from: 2, to: 7 }] });
  assert.equal(s.wait, null, 'three holes are no wait');
  // after each hole: 3-0, 4-2, 4-5, 5-6, 6-8, 7-10, 8-12
  assert.deepEqual([s.path, s.changes], [[{ hole: 6, points: [7, 10, 1] }, { hole: 7, points: [8, 12, 1] }], 1]);
  const html = cardStatsHTML(x);
  assert.match(html, /Kyle 1 and Jamie 1/);
  assert.equal(html.match(/class="later"/g).length, 33);
});

test('one player with everything, and everybody level', () => {
  const all = cardStats(card(2, [], { rest: '000' }));
  assert.deepEqual([all.run.n, all.wait.players, all.wait.n, all.changes], [18, [1], 18, 0]);
  const level = card(3, [], { rest: '012' });
  const s = cardStats(level);
  assert.deepEqual([s.run, s.wait, s.changes], [null, null, 0]);
  assert.doesNotMatch(cardStatsHTML(level), /, in front|undefined|NaN/, 'nobody was in front');
});

test('nine holes, too few holes, a round from the tenth, and a name with HTML in it', () => {
  assert.deepEqual(cardStats(card(2, [], { rest: '001', holes: 9 })).path.map((x) => x.hole), [3, 6, 9]);
  assert.equal(cardStatsHTML(card(2, ['000', '111'])), '');
  const html = cardStatsHTML(card(2, [], { rest: '001', holes: 9, first: 10, names: ['<b>x', 'Jamie'] }));
  assert.match(html, /hole 18: 2/);
  assert.doesNotMatch(html, /<b>x/);
});

test('own points: counted as often, but worth what the group chose', () => {
  const s = cardStats(card(2, ['011', '011', '011'], { format: { points: '5,1,0' } }));
  assert.deepEqual([s.got, s.path.at(-1).points], [[[3, 0, 0], [0, 3, 3]], [15, 3]]);
  const own = (n) => card(2, [], { rest: '000', format: { points: n } });
  const r = record(card(2, [], { rest: '001' }), card(2, [], { rest: '001' }), own('5,1,0'));
  assert.deepEqual([r.points.rounds, r.points.average, r.points.own, r.points.some], [2, 36, false, true]);
  assert.deepEqual([r.you.got, r.you.sweeps], [[54, 54, 18], 18]);
  assert.match(tab([own('5,1,0')]), /with the same points of your own/);
  assert.doesNotMatch(tab([own('0,0,0')]), /undefined|NaN/);
});

test('the record: 18 and 9 apart, the even share, and the holes with the lowest score', () => {
  const s = record(
    card(2, ['000', '110'], { rest: '111', strokes: [[3, 3, 4], [4, 3, 3]] }),
    card(4, [], { rest: '012', holes: 9 }),
  );
  assert.deepEqual([s.count, s.you.rounds.lost, s.you.rounds.tied], [2, 1, 1]);
  assert.deepEqual([s.points.long, s.points.rounds, s.points.average, s.points.high.n], [18, 1, 4, 4]);
  assert.deepEqual([s.you.got, s.you.even, s.you.sweeps, s.you.blank], [[10, 1, 2], 18 / 2 + 9 / 4, 1, 16]);
  assert.deepEqual(s.low, { with: [1, 3], without: [26, 10] }, 'a hole everybody had the same on is not a low score');
  assert.deepEqual([s.run.n, s.run.from, s.run.to], [9, 1, 9]);
});

test('a deleted player is nobody, and the shares stay right', () => {
  const cards = [1, 2, 3].map(() => card(3, [], { rest: '012', names: ['Kyle', GONE, 'Ann'] }));
  const s = record(...cards);
  assert.deepEqual([s.people.map((x) => x.key), s.you.even], [['you', 'name:ann'], 18]);
  assert.doesNotMatch(tab(cards), /undefined|NaN|<b>x/);
});
