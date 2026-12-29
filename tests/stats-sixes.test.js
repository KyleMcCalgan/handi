// The stats of sixes (js/stats/sixes.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fm from '../js/formats.js';
import { GONE } from '../js/live.js';
import { cardStats } from '../js/game-card-stats.js';
import { cardStatsHTML } from '../js/game-card-stats-view.js';
import { readGames, recordOf } from '../js/games-record.js';
import { gameStatsHTML } from '../js/games-record-view.js';

let made = 0;
/** One digit for each hole; what is missing at the end was not played. */
function card(strokes, { format = {}, names = ['Kyle', 'Jamie', 'Ann', 'Bob'], ...more } = {}) {
  made++;
  const rows = strokes.map((x) => [...x.replaceAll(' ', '')].map(Number));
  return {
    id: 's' + made, status: rows[0].length === 18 ? 'finished' : 'playing', date: '2026-12-01', startedAt: made, courseId: 'links', courseName: 'Links', holes: 18, first: 1, hole: rows[0].length + 1,
    pars: Array(18).fill(null), strokeIndex: Array.from({ length: 18 }, (_, i) => i + 1),
    players: rows.map((s, p) => ({ name: names[p], strokes: Array.from({ length: 18 }, (_, i) => s[i] ?? null) })),
    format: { ...fm.newFormat('sixes', { players: 4 }), ...format }, ...more,
  };
}
const FOURS = '4'.repeat(18);
const record = (...cards) => recordOf('sixes', readGames(cards).games);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tab = (...cards) => gameStatsHTML(readGames(cards), { section: 'sixes', by: {}, open: new Set() }, { esc, dateShort: String });
const three = (x) => [x.won, x.tied, x.lost];
const find = (list, name) => list.find((x) => x.key === `name:${name}`);

// Six 1, Kyle and Jamie: Kyle wins 1 to 4, so it is over 4 & 2 and Bob's threes on 5 and 6 count for nothing.
// Six 2, Kyle and Ann: Ann wins 7, the rest is halved: 1 up. Six 3, Kyle and Bob: halved, with a hole each (Bob 13, Jamie 14).
const ROUND = ['3333 44 444444 444444', '444444 444444 434444', '444444 344444 444444', '4444 33 444444 344444'];

test('one scorecard: holes of a decided six are left out, and who carried', () => {
  const s = cardStats(card(ROUND));
  assert.deepEqual(s.sixes.map((m) => [m.from, m.to, m.holes.length, m.won, m.halved, m.best, m.end]), [[1, 6, 4, [4, 0], 0, 0, 4], [7, 12, 6, [1, 0], 5, 0, 12], [13, 18, 6, [1, 1], 4, -1, 18]]);
  assert.deepEqual(s.points, [[1, 1, 0, 0], [1, 0, 1, 0], [0.5, 0.5, 0.5, 0.5]]);
  assert.deepEqual([s.counted, s.carried, s.most, s.clearest, s.swept], [16, [4, 1, 1, 1], { players: [0], n: 4 }, 0, -1]);
  assert.deepEqual(s.alone[1], [{ mine: 0, theirs: 4, same: 0 }, { mine: 0, theirs: 0, same: 6 }, { mine: 1, theirs: 0, same: 5 }]);
  const html = cardStatsHTML(card(ROUND));
  for (const text of ['4 &amp; 2, holes 1–6', 'alone on 4 of 16 holes', 'Decided on hole 4', 'To the last hole', 'with Ann, won, 1', 'with Bob, halved, ½']) assert.ok(html.includes(text), text);
});

test('the points on the card add up to those of the game, own points and shots too', () => {
  for (const format of [{}, { points: '3,1.5' }, { shots: [0, 4, 9, 15] }, { points: '0,0' }]) {
    const x = card(ROUND, { format });
    const s = cardStats(x);
    for (const { players: [p], score } of fm.standing(x).rows) assert.equal(fm.number(s.points.reduce((n, list) => n + list[p], 0)), score);
  }
});

test('winning with everybody, and a round where all is level', () => {
  const all = cardStats(card(['3'.repeat(18), FOURS, FOURS, FOURS]));
  assert.deepEqual([all.swept, all.clearest], [0, -1], 'three wins of 4 & 2: none is the clearest');
  assert.match(cardStatsHTML(card(['3'.repeat(18), FOURS, FOURS, FOURS])), /Won with everybody/);
  const level = cardStats(card([FOURS, FOURS, FOURS, FOURS]));
  assert.deepEqual([level.swept, level.clearest, level.most], [-1, -1, null]);
  assert.ok(!cardStatsHTML(card([FOURS, FOURS, FOURS, FOURS])).includes('gt-facts'));
});

test('during a round: only what began, and points once a six is over', () => {
  const part = (n) => card(ROUND.map((x) => x.replaceAll(' ', '').slice(0, n)));
  assert.equal(cardStats(part(2)), null);
  const three = cardStatsHTML(part(3));
  assert.ok(three.includes('Holes 1–6') && !three.includes('Holes 7–12') && !three.includes('Points with each partner'));
  const eight = cardStats(part(8));
  assert.deepEqual([eight.points[1], eight.alone[0][2], eight.clearest], [null, null, -1]);
  assert.match(cardStatsHTML(part(8)), /with Ann, not over/);
});

test('many rounds: partners, pairs, thirds and sweeps', () => {
  const sweep = card(['3'.repeat(18), FOURS, FOURS, FOURS]);
  const one = record(card(ROUND));
  assert.deepEqual([one.bestWith, one.worstWith, one.pairs, one.strongest], [null, null, [], -1], 'one round names nobody');
  const s = record(card(ROUND), card(ROUND), sweep);
  assert.deepEqual([s.rounds, s.even, three(s.you.rounds), three(s.you.sixes), s.you.sweeps], [3, 0.75, [3, 0, 0], [7, 2, 0], 1]);
  assert.deepEqual([s.you.points, s.you.counted], [8, 3]);
  assert.deepEqual(['jamie', 'ann', 'bob'].map((n) => three(find(s.partners, n))), [[3, 0, 0], [3, 0, 0], [1, 2, 0]]);
  assert.deepEqual([s.bestWith, s.worstWith.key], [null, 'name:bob'], 'Jamie and Ann are level');
  // counted holes: 4 + 6 + 6 twice, and three times 4 for the sweep
  assert.deepEqual([s.you.holes, s.you.mine, s.you.theirs, s.you.same], [44, 20, 4, 20]);
  assert.equal(s.pairs.length, 6);
  assert.deepEqual(s.pairs.slice(0, 2).map((x) => [x.keys, x.rank, x.value]), [[['you', 'name:ann'], 1, 1], [['you', 'name:jamie'], 1, 1]]);
  assert.deepEqual(s.thirds.map(three), [[3, 0, 0], [3, 0, 0], [1, 2, 0]]);
  assert.match(tab(card(ROUND), card(ROUND), sweep), /same partner in each of these/);
});

test('the six you win most in is only named when partners changed places', () => {
  const swapped = card([ROUND[0], ROUND[2], ROUND[1], ROUND[3]], { names: ['Kyle', 'Ann', 'Jamie', 'Bob'] });
  const s = record(card(ROUND), card(ROUND), swapped);
  assert.equal(s.fixed, false);
  assert.equal(record(card(ROUND), card(ROUND), card(ROUND)).fixed, true);
  // the first six won every time, the middle six twice: with Jamie as the third on the card nobody helps Kyle there
  assert.deepEqual([s.thirds.map((x) => x.won), s.strongest], [[3, 2, 0], 0]);
});

test('own points are not added to the usual ones', () => {
  const own = () => card(ROUND, { format: { points: '3,1.5' } });
  const s = record(card(ROUND), own(), own());
  assert.deepEqual([s.usual, s.you.points, s.you.counted, s.you.sixes.games], [{ rounds: 2, own: true }, 15, 2, 9]);
});

test('names are escaped, and a deleted player is nobody', () => {
  const x = card(ROUND, { names: ['<b>K', '<b>J', '<b>A', '<b>B'] });
  for (const html of [cardStatsHTML(x), tab(x, x, x)]) {
    assert.ok(!/<b>[KJAB]/.test(html));
    assert.doesNotMatch(html, /undefined|NaN|null/);
  }
  const gone = () => card(ROUND, { names: ['Kyle', GONE, 'Ann', GONE] });
  const s = record(gone(), gone(), gone());
  assert.deepEqual([s.partners.map((p) => p.key), s.pairs.map((p) => p.keys)], [['name:ann'], [['you', 'name:ann']]]);
  assert.match(tab(gone()), /with a deleted player/);
  assert.match(tab(card(ROUND, { names: ['Kyle', GONE, GONE, GONE] })), /have deleted their accounts/);
});
