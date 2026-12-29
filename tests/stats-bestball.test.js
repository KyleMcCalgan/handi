// Best ball: the stats on a scorecard and in the Games tab (js/stats/bestball.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { GONE } from '../js/live.js';
import { standing } from '../js/formats.js';
import { gameFacts } from '../js/game-facts.js';
import { cardStats } from '../js/game-card-stats.js';
import { cardStatsHTML } from '../js/game-card-stats-view.js';
import { readGames, recordOf } from '../js/games-record.js';
import { gameStatsHTML } from '../js/games-record-view.js';

const NAMES = ['Kyle', 'Jamie', 'Ann', 'Bob'];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
let made = 0;
/** `strokes` has the first holes of every player. The rest are fours, or empty with `half`. */
function card(strokes, { format = {}, names = NAMES, holes = 18, half = false, ...more } = {}) {
  made++;
  return {
    id: 'b' + made, status: 'finished', date: '2026-12-01', startedAt: made, courseId: 'links', courseName: 'Links', holes, first: 1, hole: 0,
    pars: Array(holes).fill(4), strokeIndex: Array.from({ length: holes }, (_, i) => i + 1),
    players: strokes.map((s, p) => ({ name: names[p], strokes: Array.from({ length: holes }, (_, i) => s[i] ?? (half ? null : 4)) })),
    format: { type: 'bestball', sides: [0, 0, 1, 1], ...format }, ...more,
  };
}
const record = (...cards) => recordOf('bestball', readGames(cards).games);
const tab = (cards) => gameStatsHTML(readGames(cards), { section: 'bestball', by: {}, open: new Set() }, { esc, dateShort: (d) => d });
const find = (list, name) => list.find((x) => x.key === `name:${name}`);
const FOUR = [[3, 6, 5, 4], [5, 4, 5, 4], [4, 4, 7, 4], [4, 5, 4, 5]]; // best balls 3 4 5 4 and 4 4 4 4

test('a round by hand: whose score counted, what was saved, par and the lead', () => {
  const s = cardStats(card(FOUR, { half: true, status: 'playing' }));
  assert.deepEqual(s.carried, [{ players: [0, 1], n: [1, 1], same: 2 }, { players: [2, 3], n: [2, 1], same: 1 }]);
  assert.deepEqual([s.own, s.saved, s.totals], [[18, 18, 19, 18], [2, 2, 2, 3], [16, 16]]);
  for (const [g, [p, q]] of s.sides.entries()) assert.deepEqual([s.own[p] - s.saved[q], s.own[q] - s.saved[p]], [s.totals[g], s.totals[g]]);
  assert.deepEqual(s.par, { holes: 4, by: [[1, 2, 1], [0, 4, 0]], over: [0, 0] });
  assert.deepEqual(s.line.map((x) => x.up), [1, 1, 0, 0]);
  assert.deepEqual([s.leads, s.changes, s.level], [[{ up: 1, hole: 1 }, { up: 0, hole: null }], 0, 2]);
  assert.equal(s.swing, null, 'one stroke is nothing');
  assert.deepEqual(s.save, { p: 3, n: 3, hole: 3 });
});

test('the totals are those of the game, also with sides mixed and handicap shots', () => {
  const x = card([[5, 6, 4, 5], [4, 4, 7, 5], [6, 5, 5, 3], [4, 6, 5, 5]], { format: { sides: [0, 1, 0, 1], shots: [18, 0, 2, 0] } });
  const s = cardStats(x);
  assert.deepEqual(s.sides, [[0, 2], [1, 3]]);
  // hole 1: 4 and 5 against 4 and 4. hole 2: 5 and 4 against 4 and 6. hole 3: 3 and 5 against 7 and 5
  assert.deepEqual(gameFacts(x).facts.holes.slice(0, 3).map((h) => [h.nets, h.best, h.counts]), [[[4, 4, 5, 4], [4, 4], [0, -1]], [[5, 4, 4, 6], [4, 4], [2, 1]], [[3, 7, 5, 5], [3, 5], [0, 3]]]);
  const rows = standing(x).rows;
  for (const g of [0, 1]) assert.equal(String(s.totals[g]), rows.find((r) => r.players[0] === g).score);
  assert.match(cardStatsHTML(x), /after handicap shots/);
});

test('level all the way: nobody is named', () => {
  const x = card([[], [], [], []]);
  const s = cardStats(x);
  assert.deepEqual([s.swing, s.save, s.saved, s.changes, s.level], [null, null, [0, 0, 0, 0], 0, 18]);
  const html = cardStatsHTML(x);
  assert.match(html, /Level all the way/);
  assert.doesNotMatch(html, /Biggest|Best rescue|undefined|NaN/);
});

test('too few holes, a hole without a par, and names that are not to be trusted', () => {
  assert.equal(cardStatsHTML(card([[4, 4], [4, 4], [4, 4], [4, 4]], { half: true, status: 'playing' })), '');
  const pars = [null, ...Array(17).fill(4)];
  const x = card(FOUR, { pars, names: ['<b>x', 'Jamie', 'Ann', 'Bob'] });
  assert.deepEqual([cardStats(x).par.holes, cardStats(x).par.over], [17, [1, 0]]);
  const html = cardStatsHTML(x);
  assert.match(html, /From the 17 holes with a par/);
  assert.doesNotMatch(html, /<b>x/);
  assert.equal(cardStats(card(FOUR, { pars: Array(18).fill(null) })).par, null);
  assert.doesNotMatch(tab([x]), /<b>x|undefined|NaN/);
});

test('the record: results, partners, saving and covering', () => {
  const s = record(card([[3], [], [], []]), card([[], [], [3], []]), card(FOUR));
  assert.deepEqual([s.games, s.won, s.tied, s.lost], [3, 1, 1, 1]);
  assert.deepEqual([s.you.holes, s.you.counted, s.you.same, s.you.saved], [54, 2, 51, 3]);
  assert.deepEqual([s.you.by[18], s.mates], [{ rounds: 3, saved: 3 }, { 18: 2, 9: 0 }]);
  // of FOUR: hole 1 Jamie over, hole 2 Kyle over, hole 3 both
  assert.deepEqual([s.cover.all.won, s.cover.all.lost, s.cover.you, s.cover.them], [2, 1, 1, 1]);
  assert.deepEqual([find(s.partners, 'jamie').games, find(s.opponents, 'ann').theirs, s.opponents.length], [3, 1, 2]);
});

test('totals against par: 18 and 9, with and without shots apart, and only with every par', () => {
  const none = [[], [], []];
  const s = record(
    card([[3, 3], ...none]), card([[3, 3], ...none]), card([[3], ...none]), card([[3], ...none], { holes: 9 }),
    card([[], ...none], { format: { shots: [18, 0, 0, 0] } }), card([[2], ...none], { pars: [null, ...Array(17).fill(4)] }),
  );
  assert.deepEqual(s.totals.map((x) => [x.holes, x.shots, x.rounds, x.low.over, x.same]), [[18, false, 3, -2, 1], [18, true, 1, -18, 0], [9, false, 1, -1, 0]]);
  assert.equal(s.totals[0].average.toFixed(3), '-1.667');
  assert.match(tab([card([[3], ...none], { holes: 9 })]), /strokes saved a round of 9/);
});

test('a deleted partner still saved you strokes, but is nobody in the lists', () => {
  const cards = [1, 2, 3].map(() => card(FOUR, { names: ['Kyle', GONE, 'Ann', GONE] }));
  const s = record(...cards);
  assert.deepEqual([s.mates[18], s.partners, s.cover.with, s.people.length], [6, [], [], 2]);
  const html = tab(cards);
  assert.match(html, /Your partner has deleted their account/);
  assert.doesNotMatch(html, /undefined|NaN|Best partner/);
});

test('seen from the other side, on a card somebody else scored', () => {
  const s = record(card([[3], [], [], []], { entry: { ownerUid: 'x', player: 2, joined: true } }));
  assert.deepEqual([s.lost, s.you.counted, s.totals[0].low.over, s.partners[0].key], [1, 0, 0, 'name:bob']);
});
