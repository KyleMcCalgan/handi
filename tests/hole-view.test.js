// The hole screen of a live round (js/hole-view.js) and the game on the card (js/format-view.js), as text: every game, in both ways
// to enter scores, with nothing broken in it and every name escaped.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fm from '../js/formats.js';
import { gameHelp } from '../js/game-helper.js';
import { boardHTML, newUi, current, showsResult, sidesOn, partsOf, setEntryStyle, entryStyle } from '../js/hole-view.js';
import { sheetHTML, gameHTML, resultHTML } from '../js/format-view.js';

const NASTY = ['<img src=x onerror=1>', 'Ben "B"', "Cat's", 'Dan & co'];
/** A card of `type` whose first `done` holes are scored, with the names above. */
function card(type, players, done, { names = NASTY, marks } = {}) {
  const format = type ? { ...fm.newFormat(type, { players, holes: 18 }), ...(fm.hasShots(type) ? { shots: [0, 4, 9, 20].slice(0, players) } : {}) } : null;
  if (format?.marks) format.marks = format.marks.map((_, i) => (i > done ? '' : marks?.[i] ?? (type === 'bingo' ? `01${players - 1}` : String((i + 1) % players))));
  return {
    status: 'playing', holes: 18, first: 1, hole: done, extras: true, typed: '', course: { name: 'C' }, pars: Array(18).fill(4), strokeIndex: Array.from({ length: 18 }, (_, i) => i + 1),
    players: Array.from({ length: players }, (_, p) => ({ name: names[p], teeId: 'w', teeName: 'White', strokes: Array.from({ length: 18 }, (_, i) => (i < done ? 3 + ((i * 7 + p * 5) % 4) : null)), putts: Array(18).fill(null), fairways: Array(18).fill(null) })),
    ...(format ? { format } : {}),
  };
}
const sound = (html, what) => {
  assert.ok(html, what);
  assert.ok(!/<img|undefined|NaN|\[object|null/.test(html), `${what}: ${html.match(/.{60}(<img|undefined|NaN|\[object|null).{40}/s)?.[0]}`);
};
const board = (c, i, ui, style) => boardHTML(c, i, ui, gameHelp(c, i), style);

test('every game draws on every hole, in both ways to enter scores, before, during and after', () => {
  for (const type of [null, ...fm.FORMATS.map((f) => f.type)])
    for (const players of [1, 2, 3, 4]) {
      if (type ? fm.fits(type, { players, holes: 18 }) !== true : false) continue;
      for (const done of [0, 7, 17, 18]) {
        const c = card(type, players, done);
        for (const i of [0, Math.min(done, 17)]) for (const style of ['one', 'all']) {
          const what = `${type} ${players} players, ${done} done, hole ${i + 1}, ${style}`;
          for (const ui of [newUi(), { ...newUi(), edit: true }, { ...newUi(), pick: true }, { ...newUi(), later: true, more: 0, morePutts: 0 }]) sound(board(c, i, ui, style), what);
          const most = { ...c, players: c.players.map((x, p) => (p === players - 1 ? x : { ...x, strokes: x.strokes.with(i, 5) })) };
          sound(board(most, i, newUi(), style), `${what}, one to come`);
        }
        for (const edit of [true, false]) if (type) sound(sheetHTML(c, '<p>scores</p>', { edit }), `${type} ${players} sheet ${done}`);
        if (type) sound(resultHTML(c), `${type} result ${done}`);
      }
    }
});

test('the next player without a score is up, and the result comes when everybody has one', () => {
  let c = card('match', 2, 3);
  const at = (scores) => ({ ...c, players: c.players.map((x, p) => ({ ...x, strokes: x.strokes.with(3, scores[p]) })) });
  assert.equal(current(at([null, null]), 3, newUi()), 0);
  assert.equal(current(at([4, null]), 3, newUi()), 1);
  assert.equal(showsResult(at([4, null]), 3, newUi()), false);
  assert.equal(showsResult(at([4, 5]), 3, newUi()), true);
  assert.equal(showsResult(at([4, 5]), 3, { ...newUi(), edit: true }), false);
});

test('the wolf is asked first, and stands alone when alone or blind', () => {
  const html = (mark, ui = newUi()) => board(card('wolf', 4, 0, { names: ['Ann', 'Ben', 'Cat', 'Dan'], marks: [mark] }), 0, ui, 'one');
  const asked = html('');
  assert.match(asked, /Ann is the wolf/);
  assert.deepEqual([...asked.matchAll(/data-live-wolf="(\w+)"/g)].map((m) => m[1]), ['xx', '1', '2', '3', 'x'], 'in the order of the tee');
  assert.ok(!asked.includes('data-live-score'), 'the scores come after the pick');
  assert.ok(html('', { ...newUi(), later: true }).includes('data-live-score'));
  assert.match(html('xx'), /solo[\s\S]*Ann went blind[\s\S]*Win 8 points, or the others get 2 each/);
  assert.match(html('x'), /solo[\s\S]*Ann plays alone[\s\S]*Win 4 points, or the others get 1 each/);
  assert.match(html('2'), /Ann and Cat together/);
  assert.deepEqual(sidesOn(card('wolf', 4, 0, { marks: ['xx'] }), 0), [[0], [1, 2, 3]]);
});

test('without the details there are only scores, and a par 3 has no fairway', () => {
  const c = card(null, 2, 0);
  assert.deepEqual(partsOf(c, 0).map(([k]) => k), ['strokes', 'putts', 'fairways', 'lost']);
  assert.deepEqual(partsOf({ ...c, pars: Array(18).fill(3) }, 0).map(([k]) => k), ['strokes', 'putts', 'lost']);
  assert.deepEqual(partsOf({ ...c, extras: false }, 0).map(([k]) => k), ['strokes']);
  assert.ok(!/data-live-(putts|side|balls)/.test(board({ ...c, extras: false }, 0, newUi(), 'one')));
});

test('a line of the game opens its hole only for whoever scores', () => {
  const c = card('skins', 3, 5);
  assert.ok(gameHTML(c, { edit: true }).includes('data-live-hole'));
  assert.ok(!/data-live-(hole|game|go)/.test(gameHTML(c)));
  assert.equal(gameHTML(card(null, 2, 3)), '');
});

test('the way to enter scores is kept, also where nothing can be stored', () => {
  const kept = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) } });
  assert.equal(entryStyle(), 'one');
  setEntryStyle('all');
  assert.deepEqual([entryStyle(), kept.get('handi-entry')], ['all', 'all']);
  const refuse = () => { throw new Error('blocked'); };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: refuse, setItem: refuse } });
  setEntryStyle('one');
  assert.equal(entryStyle(), 'one');
});
