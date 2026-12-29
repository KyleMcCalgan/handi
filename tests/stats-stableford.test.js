// The stats of Stableford (js/stats/stableford.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { newFormat, FORMATS } from '../js/formats.js';
import { cardStats } from '../js/game-card-stats.js';
import { cardStatsHTML } from '../js/game-card-stats-view.js';
import { readGames, recordOf } from '../js/games-record.js';
import { gameStatsHTML } from '../js/games-record-view.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const text = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
const BAD = /undefined|NaN|Infinity|\[object|null|>false|<b>x/;
let made = 0;
/** Fours all round. `rest` fills the holes a player's list does not have; null leaves them open. */
function card(strokes, { format = {}, holes = 18, pairs = false, names = ['Ann', 'Ben', 'Cat', 'Dan'], pars = Array(holes).fill(4), rest = 4 } = {}) {
  made++;
  return {
    id: 'c' + made, status: 'finished', date: '2026-12-01', startedAt: made, courseId: 'links', courseName: 'Links <b>x', holes, first: 1, hole: 0, pars,
    strokeIndex: Array.from({ length: holes }, (_, i) => i + 1),
    players: strokes.map((s, p) => ({ name: names[p], strokes: Array.from({ length: holes }, (_, i) => (s[i] === undefined ? rest : s[i])) })),
    format: { ...newFormat('stableford', { players: strokes.length, holes, pairs }), ...format },
  };
}
const record = (...cards) => recordOf('stableford', readGames(cards).games);
const tab = (cards, by = {}) => gameStatsHTML(readGames(cards), { section: 'stableford', by: { stableford: by }, open: new Set() }, { esc, dateShort: (d) => d });

test('a card: holes by points, runs, the best three, the thirds and by par', () => {
  const pars = [3, 4, 5, 4, 4, 4, ...Array(12).fill(4)];
  // points: 3 2 1 0 4 2, then nothing yet
  const s = cardStats(card([[2, 4, 6, 6, 2, 4], [3, 6, 5, 4, 4, 4]], { pars, rest: null }));
  assert.deepEqual(s.each.map((x) => [x.total, x.kinds, x.blanks]), [[12, [1, 1, 2, 1, 1], [4]], [10, [1, 0, 5, 0, 0], [2]]]);
  assert.deepEqual(s.run, { players: [1], n: 4, from: 3, to: 6 });
  assert.equal(s.three, null, 'both have a best of six');
  assert.deepEqual(s.parts, [{ from: 1, to: 6, points: [12, 10] }]);
  assert.deepEqual(s.pars.map((x) => [x.par, x.holes, x.points]), [[3, 1, [3, 2]], [4, 4, [2, 1.5]], [5, 1, [1, 2]]]);
  assert.equal(s.counted, null);
});

test('alone: no names to compare, and the holes without points are told', () => {
  const s = cardStats(card([[6, 4, 3, 3, 3, 7]]));
  assert.deepEqual([s.each[0].total, s.each[0].blanks, s.run], [2 + 9 + 24, [1, 6], { players: [0], n: 12, from: 7, to: 18 }]);
  assert.deepEqual([s.three.n, s.three.from, s.three.to, s.three.more], [9, 3, 5, false]);
  const html = text(cardStatsHTML(card([[6, 4, 3, 3, 3, 7]])));
  assert.match(html, /Holes without points 2 holes 1, 6/);
  assert.ok(!html.includes('marked'));
  assert.match(text(cardStatsHTML(card([[]]))), /Holes without points None points on every hole/);
});

test('handicap shots count, and all level names nobody', () => {
  const s = cardStats(card([[], []], { format: { shots: [0, 18] } }));
  assert.deepEqual(s.each.map((x) => x.total), [36, 54]);
  const level = cardStats(card([[], []]));
  assert.deepEqual([level.run, level.three], [null, null]);
});

test('in pairs: whose score counted, with everybody’s own points', () => {
  // points of Ann 3 2 0 1, of Ben 2 2 0 2, and level after that. The sides are Ann and Ben, Cat and Dan
  const c = card([[3, 4, 6, 5], [4, 4, 7, 4], [], [5]], { pairs: true });
  const s = cardStats(c);
  assert.deepEqual(s.counted, [{ players: [0, 1], n: [1, 1], same: 15, neither: 1 }, { players: [2, 3], n: [1, 0], same: 17, neither: 0 }]);
  assert.deepEqual(s.each.map((x) => x.total), [34, 34, 36, 35]);
  assert.match(text(cardStatsHTML(c)), /Whose score counted/);
  const r = record(c);
  assert.deepEqual(r.pairs, { rounds: 1, won: 1, tied: 15, lost: 1 });
  assert.equal(r.average, 34);
});

test('own points can be anything: holes go by score, and below nothing is without points', () => {
  const c = card([[3, 5, 6], []], { format: { points: '99,98,50,-5,-10,-20,-30' } });
  const s = cardStats(c);
  assert.deepEqual([s.own, s.each[0].total, s.each[0].kinds, s.each[0].blanks.length], [true, 50 - 10 - 20 - 75, [1, 1, 15, 1, 0], 17]);
  assert.match(text(cardStatsHTML(c)), /Holes by score/);
  assert.ok(!BAD.test(cardStatsHTML(c)));
  const html = tab([c, card([[3], []], { format: c.format })]);
  assert.ok(!BAD.test(html));
  assert.match(text(html), /points of your own, so there is no usual score/);
});

test('the record: only rounds that are alike are added up, and 18 and 9 are never mixed', () => {
  const shots = { shots: [18, 0] };
  const s = record(
    card([[], []], { format: shots }), card([[4, 7], []], { format: shots }), // 54 and 54 less 3
    card([Array(18).fill(9), []]), card([[], []], { format: { ...shots, points: '9,9,9,9,9,9,9' } }),
    card([[], []], { format: { shots: [9, 0] }, holes: 9 }),
  );
  assert.deepEqual([s.games, s.usual, s.holes, s.average], [5, { rounds: 3, own: false, shots: true }, 18, (54 + 51) / 2]);
  assert.deepEqual([s.best.points, s.low.points, s.total, s.blanks], [54, 51, 45, 1]);
  assert.deepEqual(s.nines, { front: (27 + 24) / 2, back: 27, rounds: 2 });
  assert.equal(s.people.find((x) => x.key === 'name:ben').scored.points, 72);
  assert.deepEqual([s.versus, s.rounds.won, s.rounds.tied], [5, 3, 1]);
});

test('36 is only the handicap with shots and the usual points', () => {
  assert.match(text(tab([card([[]], { format: { shots: [10] } })])), /36 is what playing to your handicap gives\. You were 10 over it/);
  assert.match(text(tab([card([[]])])), /without handicap shots, so 36 would be level par/);
  assert.match(text(tab([card([[]], { holes: 9 })])), /18 points in your one round of 9 .*so 18 would be level par/);
});

test('rounds on your own have no winner, and the tab is still a whole one', () => {
  const alone = [card([[3]]), card([[]]), card([[5]]), card([[]])];
  const s = record(...alone);
  assert.deepEqual([s.versus, s.rounds.games, s.average, s.people.length], [0, 0, 36, 1]);
  const html = text(tab(alone));
  assert.match(html, /You average 36 points a round of 18/);
  assert.ok(!/won against|The whole group/.test(html) && !BAD.test(html));
  const mixed = record(...alone, card([[3], []]));
  assert.deepEqual([mixed.versus, mixed.rounds.won], [1, 1]);
});

test('a deleted player is nobody, a tie is won by nobody, and names are escaped', () => {
  const cards = [card([[], [], [3]], { names: ['Ann', 'Deleted player', '<b>x</b>'] }), card([[], []])];
  const s = record(...cards);
  assert.deepEqual(s.people.map((x) => x.key).sort(), ['name:<b>x</b>', 'name:ben', 'you']);
  assert.deepEqual([s.rounds.lost, s.rounds.tied], [1, 1]);
  for (const id of ['average', 'best', 'scoring', 'won']) assert.ok(!BAD.test(tab(cards, id)), id);
});

test('every size and every hole of a round draws', () => {
  const { players: sizes } = FORMATS.find((f) => f.type === 'stableford');
  for (const n of sizes) for (const holes of [9, 18]) for (const shots of [null, [30, -4, 0, 7]]) for (const pairs of n === 4 ? [false, true] : [false]) for (let done = 1; done <= holes; done++) {
    const strokes = Array.from({ length: n }, (_, p) => Array.from({ length: done }, (_, i) => 2 + ((i * 7 + p * 5 + (i % 3) * p) % 6)));
    const c = card(strokes, { holes, pairs, rest: null, names: ['<b>x', 'Deleted player', 'Cat', 'Cat'], format: shots ? { shots: shots.slice(0, n) } : {} });
    const html = cardStatsHTML({ ...c, status: 'playing', hole: done });
    assert.equal(html === '', done < 3);
    assert.ok(!BAD.test(html), `${n} players, ${done} of ${holes}`);
    if (done === holes) assert.ok(!BAD.test(tab([c])));
  }
  // without a par a hole does not count, nor those after it
  assert.equal(cardStatsHTML(card([[]], { pars: [4, 4, null, ...Array(15).fill(4)] })), '');
});
