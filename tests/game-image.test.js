// What goes on the picture of a game (js/game-image.js). The drawing itself is checked in a real browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fm from '../js/formats.js';
import { gamePictureOf, linesOf } from '../js/game-image.js';

/** A card of `type` with its first `done` holes scored. */
function card(type, players, done, { holes = 18, first = 1, format = {}, status = 'playing', strokes } = {}) {
  const game = type && { ...fm.newFormat(type, { players, holes }), ...format };
  if (game?.marks && !format.marks && type !== 'scramble') game.marks = game.marks.map((_, i) => (i >= done ? '' : type === 'bingo' ? '010' : i >= holes - 2 ? 'x' : String((i + 1) % players)));
  return {
    status, holes, first, hole: done, courseName: 'Royal Durban', date: '2026-12-29', pars: Array(holes).fill(4), strokeIndex: Array.from({ length: holes }, (_, i) => i + 1),
    players: ['Ann', 'Ben', 'Cat', 'Dan'].slice(0, players).map((name, p) => ({ name, strokes: Array.from({ length: holes }, (_, i) => (i < done ? strokes?.[p]?.[i] ?? 3 + ((i * 7 + p * 5) % 4) : null)) })),
    ...(game && { format: game }),
  };
}
const plain = (rows) => rows.filter((r) => !r.band);
const cells = (row) => row.cells.map((x) => [x.text, x.gain, x.on].filter((v) => v !== undefined));

test('every game has a picture, at every length, and it ends where the game stands', () => {
  for (const { type, players: can, holes: lengths } of fm.FORMATS)
    for (const players of can)
      for (const holes of lengths)
        for (const done of [1, 5, holes]) {
          const c = card(type, players, done, { holes, status: done === holes ? 'finished' : 'playing' });
          const now = fm.standing(c);
          const what = `${type} ${players} ${holes} ${done}`;
          const p = gamePictureOf(c);
          assert.equal(p.said, now.result || now.headline, what);
          assert.equal(plain(p.rows).length, now.holes.filter(Boolean).length, what);
          assert.doesNotMatch(JSON.stringify(p), /undefined|NaN/, what);
          for (const row of plain(p.rows)) assert.equal(row.cells.length, p.columns.length, what);
          const last = plain(p.rows).at(-1);
          if (!['match', 'nassau', 'sixes', 'rabbit', 'stroke', 'scramble'].includes(type)) assert.deepEqual(last.cells.map((x) => x.text), p.totals.map((x) => x.text), what);
        }
});

test('no picture without a game, or before a hole counts', () => {
  assert.equal(gamePictureOf(card('', 2, 5)), null);
  assert.equal(gamePictureOf(card('skins', 2, 0)), null);
});

test('wolf: who was wolf, how, and the points of every hole', () => {
  const c = card('wolf', 4, 3, { format: { marks: ['1', 'x', 'xx', ...Array(15).fill('')] }, strokes: [[4, 5, 4], [4, 4, 4], [3, 5, 5], [5, 5, 4]] });
  const p = gamePictureOf(c);
  assert.deepEqual(p.rows.map((r) => r.lead), [{ players: [0, 1], text: '' }, { players: [1], text: 'Alone' }, { players: [2], text: 'Blind' }]);
  assert.deepEqual(p.rows.map(cells), [
    [['0', '', false], ['0', '', false], ['3', '+3', true], ['3', '+3', true]],
    [['0', '', false], ['4', '+4', true], ['3', '', false], ['3', '', false]],
    [['2', '+2', true], ['6', '+2', true], ['3', '', false], ['5', '+2', true]],
  ]);
  assert.equal(p.state, 'After 3 holes');
});

test('matchplay: who won each hole and how the match stood', () => {
  const c = card('match', 2, 4, { strokes: [[4, 5, 4, 3], [5, 4, 4, 4]] });
  assert.deepEqual(gamePictureOf(c).rows.map(cells), [[['1 up', true], ['', false]], [['', false], ['Level', true]], [['Level', false], ['Level', false]], [['1 up', true], ['', false]]]);
});

test('Nassau and sixes: the match each hole counts for, with a line where one begins', () => {
  const won = Array(18).fill(3);
  const lost = Array(18).fill(4);
  const nassau = gamePictureOf(card('nassau', 2, 18, { strokes: [won, lost], status: 'finished' }));
  assert.deepEqual(nassau.rows.filter((r) => r.band).map((r) => r.band), ['Front nine', 'Back nine']);
  assert.deepEqual(plain(nassau.rows)[4].cells.map((x) => x.text), ['Won 5 & 4', '5 up']);
  const sixes = gamePictureOf(card('sixes', 4, 7, { strokes: [won, won, lost, lost] }));
  assert.deepEqual(sixes.rows.filter((r) => r.band).map((r) => r.band), ['Holes 1 to 6: Ann and Ben v Cat and Dan', 'Holes 7 to 12: Ann and Cat v Ben and Dan']);
});

test('skins carry, and the rabbit pays after nine', () => {
  const skins = gamePictureOf(card('skins', 2, 3, { strokes: [[4, 4, 3], [4, 4, 4]] }));
  assert.deepEqual(skins.rows.map((r) => r.lead.text), ['Carried', 'Carried', 'Takes 3']);
  assert.deepEqual(cells(skins.rows[2]), [['3', '+3', true], ['0', '', false]]);
  const rabbit = gamePictureOf(card('rabbit', 2, 9, { strokes: [[3, ...Array(8).fill(4)], Array(9).fill(4)] }));
  assert.deepEqual([rabbit.rows[0], rabbit.rows[1], rabbit.rows[8]].map((r) => [r.cells[0].text, r.cells[0].gain]), [['Takes it', ''], ['Has it', ''], ['Has it', '+1']]);
});

test('the notes say when there are handicap shots, but never how many', () => {
  const shots = [0, 7, 13, 26];
  const p = gamePictureOf(card('stableford', 4, 5, { format: { shots, points: '9,4,3,2,1,0,0' } }));
  assert.equal(p.notes[1], 'With handicap shots');
  assert.match(p.notes[2], /^Custom points: Albatross or better 9$/);
  assert.doesNotMatch(JSON.stringify(p), /"shots"/);
  const small = (format) => gamePictureOf(card('stroke', 2, 1, { format, strokes: [[4], [5]] })).rows[0].cells.map((x) => x.gain);
  assert.deepEqual([small({}), small({ shots: [0, 18] })], [['4', '5'], ['', '']], 'a score less its shots is not shown');
});

test('the back nine keeps its numbers, and a hole that lacks something is named', () => {
  const c = card('stableford', 2, 9, { holes: 9, first: 10, status: 'finished' });
  assert.deepEqual([gamePictureOf(c).rows[0].hole, gamePictureOf(c).state], [10, '9 holes']);
  c.players[1].strokes[3] = null;
  const p = gamePictureOf(c);
  assert.deepEqual([p.rows.length, p.state, p.notes.at(-1)], [3, 'After 3 holes', 'Hole 13 still needs a score']);
});

test('a long note is cut into lines between words', () => {
  assert.deepEqual(linesOf('one two three four', 9, (v) => v.length), ['one two', 'three', 'four']);
});
