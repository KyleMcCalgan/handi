// What happened in a game, hole by hole (js/game-facts.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fm from '../js/formats.js';
import { gameFacts, TOLD } from '../js/game-facts.js';

/** A finished or half-played card: `strokes` per player, the rest of the holes empty. */
function card(type, strokes, format = {}, more = {}) {
  const players = strokes.length;
  const holes = more.holes || 18;
  return {
    status: 'playing', holes, first: 1, hole: strokes[0].length, courseName: 'C', date: '2026-12-29', pars: Array(holes).fill(4), strokeIndex: Array.from({ length: holes }, (_, i) => i + 1),
    players: strokes.map((s, p) => ({ name: ['Ann', 'Ben', 'Cat', 'Dan'][p], strokes: Array.from({ length: holes }, (_, i) => s[i] ?? null) })),
    format: { ...fm.newFormat(type, { players, holes }), ...format }, ...more,
  };
}

test('nothing to tell without a game or a hole that counts, and only a result for the other games', () => {
  assert.equal(gameFacts({ ...card('skins', [[4], [5]]), format: undefined }), null);
  assert.equal(gameFacts(card('skins', [[], []])), null);
  for (const { type, players, holes } of fm.FORMATS) {
    const n = Math.max(...players);
    const marks = type === 'wolf' ? Array(18).fill('x') : type === 'bingo' ? Array(18).fill('000') : undefined;
    const x = gameFacts(card(type, Array.from({ length: n }, (_, p) => Array(18).fill(4 + p)), marks && { marks }, { holes: Math.max(...holes) }));
    assert.equal(x.done, true, type);
    assert.equal(Boolean(x.facts), TOLD.includes(type), type);
    assert.ok(x.leaders.includes(0), type);
  }
});

test('wolf: who had whom, and who won what', () => {
  const x = gameFacts(card('wolf', [[4, 5, 4, 4], [4, 4, 4, 4], [3, 5, 5, 4], [5, 5, 4, 4]], { marks: ['1', 'x', 'xx', '0', ...Array(14).fill('')] }));
  assert.deepEqual(x.facts.holes.map((h) => [h.wolf, h.how, h.partner, h.won, h.winners, h.points]), [
    [0, 'pair', 1, false, [2, 3], [0, 0, 3, 3]], [1, 'alone', -1, true, [1], [0, 4, 0, 0]],
    [2, 'blind', -1, false, [0, 1, 3], [2, 2, 0, 2]], [3, 'pair', 0, null, [], [0, 0, 0, 0]],
  ]);
  assert.deepEqual([x.done, x.counted, x.leaders, x.alone], [false, 4, [1], true]);
});

test('skins: what each hole was played for, and what is left', () => {
  const x = gameFacts(card('skins', [[4, 4, 3, 4], [4, 4, 4, 4]]));
  assert.deepEqual(x.facts.holes.map((h) => [h.winner, h.size, h.at]), [[-1, 0, 1], [-1, 0, 2], [0, 3, 3], [-1, 0, 1]]);
  assert.equal(x.facts.left, 1);
});

test('matchplay: how the match stood, seen from the first side, until it was over', () => {
  const x = gameFacts(card('match', [[4, 5, 4, ...Array(15).fill(3)], [5, 4, 4, ...Array(15).fill(4)]]));
  assert.deepEqual(x.facts.holes.slice(0, 4).map((h) => [h.winner, h.up]), [[0, 1], [1, 0], [-1, 0], [0, 1]]);
  const { best, up, left, over, won, halved } = x.facts;
  assert.deepEqual([best, over, up > left, won[0] - won[1], halved, x.facts.holes.length], [0, true, true, up, 1, 18 - left]);
  assert.equal(x.done, true);
});
