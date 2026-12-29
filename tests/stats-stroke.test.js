// The stats of strokeplay (js/stats/stroke.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { newFormat } from '../js/formats.js';
import { cardStats } from '../js/game-card-stats.js';
import { cardStatsHTML } from '../js/game-card-stats-view.js';
import { readGames, recordOf } from '../js/games-record.js';
import { gameStatsHTML } from '../js/games-record-view.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const text = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
const BAD = /undefined|NaN|Infinity|\[object|null|>false|<b>x/;
let made = 0;
/** Fours all round. `rest` fills the holes a player's list does not have; null leaves them open. */
function card(strokes, { shots, holes = 18, names = ['Ann', 'Ben', 'Cat', 'Dan'], pars = Array(holes).fill(4), rest = 4 } = {}) {
  made++;
  return {
    id: 'c' + made, status: 'finished', date: '2026-12-01', startedAt: made, courseId: 'links', courseName: 'Links', holes, first: 1, hole: 0, pars,
    strokeIndex: Array.from({ length: holes }, (_, i) => i + 1),
    players: strokes.map((s, p) => ({ name: names[p], strokes: Array.from({ length: holes }, (_, i) => (s[i] === undefined ? rest : s[i])) })),
    format: { ...newFormat('stroke', { players: strokes.length, holes }), ...(shots ? { shots } : {}) },
  };
}
const record = (...cards) => recordOf('stroke', readGames(cards).games);
const tab = (cards, by = '') => gameStatsHTML(readGames(cards), { section: 'stroke', by: { stroke: by }, open: new Set() }, { esc, dateShort: (d) => d });

test('a card: how the lead went and where it was won', () => {
  // Ann against Ben after each hole: 1 up, level, 1 down, level, 3 up, and 3 up to the end
  const c = card([[4, 5, 5, 4, 4], [5, 4, 4, 5, 7]]);
  const s = cardStats(c);
  assert.deepEqual(s.line.slice(0, 6), [1, 0, -1, 0, 3, 3]);
  assert.deepEqual([s.changes, s.level, s.done], [2, 2, true]);
  assert.deepEqual(s.biggest, { n: 3, players: [0], hole: 5 });
  assert.deepEqual(s.turn, { first: 0, second: 1, n: 4, from: 4, to: 5 });
  assert.deepEqual([s.par[0].over, s.par[0].kinds, s.par[1].over, s.par[1].kinds], [2, [0, 16, 2, 0], 5, [0, 15, 2, 1]]);
  assert.equal(s.nine, null, 'both had 36 on the back');
  assert.match(text(cardStatsHTML(c)), /Where it was won A Holes 4 to 5 4 strokes better than Ben/);
});

test('one hole that made the difference is told as one hole, and two of them are not told', () => {
  assert.deepEqual(cardStats(card([[], [4, 4, 4, 4, 7]])).turn, { first: 0, second: 1, n: 3, from: 5, to: 5 });
  assert.equal(cardStats(card([[], [7, 4, 4, 4, 4, 7]])).turn, null);
  assert.equal(cardStats(card([[], [5], [5]])).turn, null, 'nobody is second alone');
});

test('three players: who led alone and who shared it', () => {
  const s = cardStats(card([[3, 5, 4], [4, 4, 3], [5, 5, 4]], { rest: null }));
  assert.deepEqual(s.after, [{ hole: 1, leaders: [0], by: 1 }, { hole: 2, leaders: [0, 1], by: 0 }, { hole: 3, leaders: [1], by: 1 }]);
  assert.deepEqual([s.changes, s.level, s.line, s.done], [1, 1, null, false]);
  assert.deepEqual(s.biggest, { n: 1, players: [0, 1], hole: 1 });
});

test('level everywhere, and shots: the lead is net, everything against par is gross', () => {
  const level = cardStats(card([[], []]));
  assert.deepEqual([level.biggest, level.turn, level.nine, level.changes, level.level], [null, null, null, 0, 18]);
  assert.match(text(cardStatsHTML(card([[], []]))), /Level all the way/);
  const s = cardStats(card([[], [5, 5]], { shots: [0, 3] }));
  assert.deepEqual(s.line.slice(0, 4), [0, 0, -1, -1]);
  assert.equal(s.par[1].over, 2);
  assert.match(text(cardStatsHTML(card([[], [5, 5]], { shots: [0, 3] }))), /Before handicap shots/);
});

test('the best nine is one player’s, before shots', () => {
  assert.deepEqual(cardStats(card([[3], [5, 5]])).nine, { player: 0, back: false, n: 35 });
  assert.equal(cardStats(card([[3], []], { holes: 9 })).nine, null);
});

test('holes without a par still count, and are only left out against par', () => {
  const pars = [null, 3, 4, 5, ...Array(14).fill(4)];
  const c = card([[9, 3, 4, 5], [4, 4, 4, 4]], { pars });
  const s = cardStats(c);
  assert.deepEqual([s.par[0].holes, s.par[0].over, s.par[1].over], [17, 0, 0]);
  assert.match(text(cardStatsHTML(c)), /Without 1 hole that has no par/);
  const none = card([[3], []], { pars: Array(18).fill(null) });
  assert.ok(!BAD.test(cardStatsHTML(none)) && !cardStatsHTML(none).includes('By par'));
  const r = record(c, none);
  assert.deepEqual([r.over, r.versus, r.nines], [null, null, null]);
  for (const id of ['won', 'par', 'pars', 'steady']) assert.ok(!BAD.test(tab([c, none], id)), id);
});

test('the record: margins, rounds to remember, and halfway', () => {
  const nine = (...s) => [...Array(9).fill(4), ...s];
  const s = record(
    card([[3], []]), // won by 1, ahead after nine
    card([[], [8]]), // won by 4, ahead
    card([[5, 5], nine(7)]), // behind by 2 after nine, won by 1
    card([[], [3], [2]]), // lost by 2
    card([[], []]), // tied
    card([[], [3]], { holes: 9 }), // lost by 1 over nine
  );
  assert.deepEqual([s.games, s.won, s.tied, s.lost], [6, 3, 1, 2]);
  assert.deepEqual([s.margins.won, s.margins.lost, s.over], [2, 2, 1 / 5], 'averages are over rounds of 18');
  assert.deepEqual([s.best.by, s.worst.by, Math.abs(s.close.by)], [4, -2, 1]);
  assert.deepEqual([s.turn.ahead.games, s.turn.ahead.won, s.turn.behind.games, s.turn.behind.won], [2, 2, 2, 1]);
  assert.deepEqual(s.nines, { front: 1 / 5, back: 0 });
  assert.equal(s.even.toFixed(4), (5 / 2 + 1 / 3).toFixed(4));
});

test('what the difference is made of: you against the best of the others', () => {
  const pars = [3, 5, ...Array(16).fill(4)];
  // Ben and Cat are level as the best of the others: each is half of it. Ann has a birdie and a double
  const s = record(card([[2, 7], [3, 6], [4, 5], [9, 9]], { pars }));
  assert.deepEqual(s.versus.kinds, [[1, 0], [16, 17], [0, 1], [1, 0]]);
  assert.deepEqual(s.versus.pars, [{ par: 3, n: -1.5 }, { par: 4, n: 0 }, { par: 5, n: 1.5 }]);
});

test('with and without handicap shots', () => {
  const s = record(card([[5, 5], []], { shots: [3, 0] }), card([[], [5]], { shots: [0, 1] }), card([[3], []]));
  assert.deepEqual([s.shots.net.games, s.shots.net.won, s.shots.net.tied, s.shots.gross.won, s.shots.gross.lost], [2, 1, 1, 1, 1]);
  assert.equal(record(card([[3], []])).shots, null);
});

test('a deleted player is nobody, names are escaped, and every board draws', () => {
  const cards = [1, 2, 3].map(() => card([[3], [], [5]], { names: ['Ann', '<b>x</b>', 'Deleted player'] }));
  const s = record(...cards);
  assert.deepEqual(s.people.map((x) => x.key).sort(), ['name:<b>x</b>', 'you']);
  for (const id of ['won', 'par', 'pars', 'steady']) assert.ok(!BAD.test(tab(cards, id)), id);
  assert.match(text(tab(cards, 'par')), /1 You 54 holes −0\.06 a hole/);
  assert.match(text(tab(cards.slice(1, 2))), /You won your one round of strokeplay/);
});

test('every size and every hole of a round draws', () => {
  for (const n of [2, 3, 4]) for (const holes of [9, 18]) for (const shots of [null, [30, -4, 0, 7]]) for (let done = 1; done <= holes; done++) {
    const strokes = Array.from({ length: n }, (_, p) => Array.from({ length: done }, (_, i) => 2 + ((i * 7 + p * 5 + (i % 3) * p) % 6)));
    const c = card(strokes, { holes, rest: null, names: ['<b>x', 'Deleted player', 'Cat', 'Cat'], ...(shots ? { shots: shots.slice(0, n) } : {}) });
    const html = cardStatsHTML({ ...c, status: 'playing', hole: done });
    assert.equal(html === '', done < 3);
    assert.ok(!BAD.test(html), `${n} players, ${done} of ${holes}`);
    if (done === holes) assert.ok(!BAD.test(tab([c])));
  }
});
