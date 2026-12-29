// The stats of the game on a scorecard: the sums (js/game-card-stats.js) and how they are drawn (js/game-card-stats-view.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fm from '../js/formats.js';
import { cardStats } from '../js/game-card-stats.js';
import { cardStatsHTML } from '../js/game-card-stats-view.js';
import { gameHTML } from '../js/format-view.js';

const NAMES = ['Ann', 'Ben', 'Cat', 'Dan'];
/** A card with `strokes` per player, the rest of the holes empty. */
function card(type, strokes, format = {}, { holes = 18, names = NAMES, ...more } = {}) {
  const players = strokes.length;
  const marks = format.marks && { marks: Array.from({ length: holes }, (_, i) => format.marks[i] ?? '') };
  return {
    status: 'playing', holes, first: 1, hole: strokes[0].length, pars: Array(holes).fill(4), strokeIndex: Array.from({ length: holes }, (_, i) => i + 1),
    players: strokes.map((s, p) => ({ name: names[p], strokes: Array.from({ length: holes }, (_, i) => s[i] ?? null) })),
    format: { ...fm.newFormat(type, { players, holes }), ...format, ...marks }, ...more,
  };
}
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

// 1 Ann and Ben win, 2 Ben and Ann win, 3 Cat alone loses, 4 Dan blind wins, 5 Ann and Cat tie, 6 Ben and Cat lose
const WOLF = [[[3, 4, 4, 5, 4, 4], [4, 3, 4, 5, 4, 5], [5, 5, 5, 5, 4, 5], [5, 5, 4, 3, 4, 4]], { marks: ['1', '0', 'x', 'xx', '2', '2'] }];

test('wolf: picks, points by where they came from, and the record', () => {
  const s = cardStats(card('wolf', ...WOLF));
  assert.deepEqual(s.picks, [[0, 1, 1, 0], [1, 0, 1, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  assert.deepEqual([s.picked, s.alone, s.most], [[1, 1, 2, 0], [0, 0, 1, 1], { players: [2], n: 2 }]);
  assert.deepEqual(s.from.map((x) => [x.pair, x.alone, x.partner, x.against, x.total]), [[2, 0, 2, 4, 8], [2, 0, 2, 1, 5], [0, 0, 0, 0, 0], [0, 8, 0, 4, 12]]);
  assert.deepEqual(s.record.map((x) => [x.pair, x.alone, x.blind]), [
    [[1, 0, 1], [0, 0, 0], [0, 0, 0]], [[1, 1, 0], [0, 0, 0], [0, 0, 0]], [[0, 0, 0], [0, 1, 0], [0, 0, 0]], [[0, 0, 0], [0, 0, 0], [1, 0, 0]],
  ]);
  assert.deepEqual(s.pair, { players: [0, 1], won: 2, of: 2 }, 'whoever of the two was the wolf');
  assert.deepEqual(s.biggest, { hole: 4, how: 'blind', wolfWon: true, winners: [3], n: 8 });
  assert.deepEqual([s.wolfWon, s.tied, s.counted], [3, 1, 6]);
  assert.match(text(cardStatsHTML(card('wolf', ...WOLF))), /Picked most C Cat twice.*Best pair A B Ann and Ben won 2 of 2 together.*8 points as a blind wolf, hole 4.*The wolf won 3 of 6 holes, and 1 was tied/);
});

test('wolf: winning can be worth nothing, and is still winning', () => {
  const c = card('wolf', WOLF[0], { ...WOLF[1], points: '0,0,0,0,0,0' });
  const s = cardStats(c);
  assert.deepEqual([s.wolfWon, s.record[3].blind, s.pair.won, s.biggest], [3, [1, 0, 0], 2, null]);
  const html = cardStatsHTML(c);
  assert.match(html, /Record as the wolf/);
  assert.ok(!/Where the points came from|Biggest hole|NaN/.test(html));
});

test('wolf: everybody picked as often as the others is no "most", and two level are both named', () => {
  const flat = Array.from({ length: 3 }, () => Array(6).fill(4));
  assert.equal(cardStats(card('wolf', flat, { marks: ['1', '2', '0', '1', '2', '0'] })).most, null);
  const s = cardStats(card('wolf', flat, { marks: ['1', '0', '1', '1', '0', 'x'] }));
  assert.deepEqual([s.picked, s.most], [[2, 3, 0], { players: [1], n: 3 }]);
  const level = card('wolf', flat, { marks: ['1', '0', '1', 'x', '0', 'x'] });
  assert.deepEqual(cardStats(level).most, { players: [0, 1], n: 2 });
  assert.match(text(cardStatsHTML(level)), /Ann and Ben twice each/);
  assert.equal(cardStats(level).pair, null, 'nobody won');
});

test('skins: pots, waits, ties and what is left', () => {
  // tied, Ann takes 2, Ben 1, tied, tied, tied, Ann takes 4 on hole 7, tied
  const c = card('skins', [[4, 3, 5, 4, 4, 4, 5, 4], [4, 4, 4, 4, 4, 4, 6, 4], [4, 4, 5, 4, 4, 4, 6, 4]]);
  const s = cardStats(c);
  assert.deepEqual(s.pots, [[{ hole: 2, size: 2 }, { hole: 7, size: 4 }], [{ hole: 3, size: 1 }], []]);
  assert.deepEqual([s.skins, s.won, s.tied, s.left], [[6, 1, 0], 3, 5, 1]);
  assert.deepEqual(s.biggest, { size: 4, pots: [{ player: 0, hole: 7 }] });
  assert.equal(s.average, 7 / 3);
  assert.deepEqual(s.drought, { players: [2], n: 8, from: 1, to: 8 });
  assert.deepEqual(s.scores, [[1, 0, 1], [0, 1, 0], [0, 0, 0]]);
  assert.match(text(cardStatsHTML(c)), /Biggest pot A Ann 4 skins on hole 7 .*5 of 8 with an average pot of 2.3 skins.*Cat 8 holes without a skin, 1 to 8.*Ann 6 from 2 holes/);
});

test('skins: scores are told before handicap shots, and only with a par', () => {
  const strokes = [[4, 4, 4], [5, 5, 5]];
  const shots = { shots: [0, 36] };
  assert.deepEqual(cardStats(card('skins', strokes, shots)).scores, [[0, 0, 0], [0, 0, 3]], 'a net 3 that was a 5');
  assert.match(cardStatsHTML(card('skins', strokes, shots)), /Before handicap shots/);
  assert.equal(cardStats(card('skins', strokes, {}, { pars: Array(18).fill(null) })).scores, null);
  const nobody = cardStats(card('skins', [[4, 4, 4], [4, 4, 4]]));
  assert.deepEqual([nobody.biggest, nobody.average, nobody.scores, nobody.left], [null, null, null, 3]);
});

test('matchplay: leads, changes and runs, on a back nine that ends early', () => {
  // Ann 1 up, level, Ben 1, 2, 3 up, then halved, and 4 up with 2 to play
  const c = card('match', [[3, 5, 5, 5, 5, 4, 5, 3, 3], [4, 4, 4, 4, 4, 4, 4, 4, 4]], {}, { holes: 9, first: 10 });
  const s = cardStats(c);
  assert.deepEqual(s.line.map((x) => x.up), [1, 0, -1, -2, -3, -3, -4]);
  assert.deepEqual([s.line[0].hole, s.leads], [10, [{ up: 1, hole: 10 }, { up: 4, hole: 16 }]]);
  assert.deepEqual([s.won, s.halved, s.changes, s.level], [[1, 5], 1, 1, 1]);
  assert.deepEqual(s.runs, [{ side: 1, n: 4, from: 11, to: 14 }]);
  assert.deepEqual([s.scores, s.carried], [[[1, 0, 0], [0, 5, 0]], null]);
  const html = cardStatsHTML(c);
  assert.match(text(html), /Ben 4 up after hole 16.*4 won, holes 11 to 14.*Once level after 1 of 7 holes/);
  assert.match(html, /hole 10, Ann 1 up; hole 11, level; hole 12, Ben 1 up/);
});

test('matchplay in pairs: whose score counted, after the shots', () => {
  // the sides are Ann and Cat, Ben and Dan. Cat has a shot on every hole
  const c = card('match', [[4, 4, 5, 4], [4, 4, 4, 5], [4, 5, 4, 6], [5, 4, 5, 5]], { sides: [0, 1, 0, 1], shots: [0, 0, 18, 0] });
  const s = cardStats(c);
  assert.deepEqual(s.carried, [{ players: [0, 2], n: [1, 2], same: 1 }, { players: [1, 3], n: [2, 0], same: 2 }]);
  assert.deepEqual([s.won, s.halved, s.scores], [[3, 0], 1, null]);
  assert.match(text(cardStatsHTML(c)), /Whose score counted .*after handicap shots/);
});

test('nothing for other games, no game, or before three holes', () => {
  const two = Array.from({ length: 2 }, (_, p) => [3 + p, 4]);
  assert.equal(cardStatsHTML(card('skins', two)), '');
  assert.equal(cardStatsHTML(card('skins', two.map((s) => [...s, 4]))) === '', false);
  assert.equal(cardStatsHTML(card('rabbit', two.map((s) => [...s, 4, 4]))), '');
  assert.equal(cardStatsHTML({ ...card('skins', two), format: undefined }), '');
});

test('the stats draw for every number of players and holes, with any name, and stand under the holes', () => {
  const nasty = ['<img src=x onerror=1>', 'Ben "B"', 'Deleted player', 'Deleted player'];
  const sizes = { wolf: [3, 4], skins: [2, 3, 4], match: [2, 4] };
  for (const [type, all] of Object.entries(sizes)) for (const players of all) for (const holes of [9, 18]) for (let done = 1; done <= holes; done++) for (const pars of [4, null]) {
    const strokes = Array.from({ length: players }, (_, p) => Array.from({ length: done }, (_, i) => 3 + ((i * 7 + p * 5 + (i % 3) * p) % 4)));
    const marks = Array.from({ length: holes }, (_, i) => (i % 5 === 2 ? 'x' : i % 7 === 3 ? 'xx' : String((i + 1) % players)));
    const c = card(type, strokes, { shots: [0, 4, 9, 20].slice(0, players), ...(type === 'wolf' ? { marks, lastWolf: false } : {}) }, { holes, names: nasty, pars: Array(holes).fill(pars) });
    const html = cardStatsHTML(c);
    const what = `${type} ${players} players, ${done} of ${holes}`;
    assert.equal(html === '', !cardStats(c), what);
    assert.ok(!/<img|undefined|NaN|Infinity|\[object|null|>false/.test(html), what);
    for (const edit of [true, false]) assert.ok(gameHTML(c, { edit }).includes(html), what);
    if (!html) continue;
    assert.ok(done >= 3, what);
    for (const tag of ['div', 'span', 'li', 'td', 'table']) assert.equal(html.split(new RegExp(`<${tag}[ >]`)).length, html.split(`</${tag}>`).length, `${what}: ${tag}`);
  }
});
