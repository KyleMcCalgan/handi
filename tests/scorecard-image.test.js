// What goes on the shared picture (js/scorecard-image.js). The drawing itself is checked in a real browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pictureOf, shortNames, captionFor, pictureName } from '../js/scorecard-image.js';
import { newCard } from '../js/live.js';

const PARS = [4, 5, 3, 4, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 4, 5];
const card = (extra = {}) => {
  const c = newCard({
    ownerUid: 'u1', course: { id: 'c', name: "St. Francis' Links" }, libraryCard: { pars: PARS }, date: '2026-12-22', startedAt: 1, device: 'd',
    players: ['Una', 'Bartholomew-James', 'Sam'].map((name) => ({ name, teeId: 'w', teeName: 'White' })), ...extra,
  });
  c.players[0].strokes = c.pars.map((p) => p + 1);
  c.players[1].strokes = c.pars.map((p, i) => (i < 5 ? p : null));
  return c;
};

test('long names become a first name, or are cut, and stay apart', () => {
  assert.deepEqual(shortNames(['Una', 'Samantha van der Merwe', 'Bartholomew-James']), ['Una', 'Samantha', 'Bartholomew…']);
  assert.deepEqual(shortNames(['Pieter Oosthuizen', 'Pieter Labuschagne']), ['Pieter Oost…', 'Pieter Labu…']);
});

test('the picture has both nines, totals and the code, and nothing else about the players', () => {
  const p = pictureOf(card(), 'ABCD2345');
  assert.deepEqual([p.date, p.code, p.nines.map((n) => [n.end, n.par, n.holes[0]])], ['22 December 2026', 'ABCD 2345', [['Out', 36, 1], ['In', 36, 10]]]);
  assert.deepEqual(p.players, [{ name: 'Una', total: '90', note: '+18' }, { name: 'Bartholomew…', total: '20', note: 'level · 5 holes' }, { name: 'Sam', total: '–', note: '' }]);
  assert.deepEqual(p.nines[1].rows.map((r) => r.sum), [45, null, null]);
});

test('nine holes make one table, with the numbers of the back nine', () => {
  const p = pictureOf(card({ holes: 9, first: 10 }));
  assert.deepEqual([p.nines.length, p.nines[0].end, p.nines[0].holes[0], p.code], [1, 'Total', 10, '']);
});

test('a game adds its name and result, never the shots', () => {
  const c = card();
  c.players[1].strokes = [...c.pars];
  c.players[2].strokes = c.pars.map((p) => p + 2);
  c.format = { type: 'stroke', shots: [0, 18, 36] }; // whole rounds of shots, so no stroke index is needed
  const { game } = pictureOf(c);
  assert.equal(game.name, 'Strokeplay');
  assert.match(game.result, / won by 18 strokes$/);
  assert.doesNotMatch(JSON.stringify(pictureOf(c)), /shots/);
  assert.equal(captionFor(c, ''), `Our round at St. Francis' Links. Strokeplay: ${game.result}.`);
  assert.match(captionFor(c, 'https://x.test/'), /\. Strokeplay: .+\. Join Handi .+ https:\/\/x\.test\/$/);
});

test('an unfinished game says how it stands, and says nothing before a hole counts', () => {
  const c = { ...card(), format: { type: 'stroke' } };
  assert.deepEqual(pictureOf(c).game, { name: '', result: '' }); // Sam has no score
  assert.equal(captionFor(c, ''), "Our round at St. Francis' Links.");
  c.players[2].strokes = c.pars.map((p, i) => (i < 5 ? p + 2 : null));
  assert.deepEqual(pictureOf(c).game, { name: 'Strokeplay', result: 'Bartholomew… leads by 5 strokes' });
});

test('without a game there is nothing to draw', () => {
  assert.deepEqual(pictureOf(card()).game, { name: '', result: '' });
});

test('the caption carries the link only when there is one', () => {
  assert.equal(captionFor(card(), 'https://x.test/#join/ABCD2345'), "Our round at St. Francis' Links. Join Handi to see the full scorecard and add your score to your rounds: https://x.test/#join/ABCD2345");
  assert.equal(captionFor({ ...card(), players: [{}] }, ''), "My round at St. Francis' Links.");
  assert.equal(pictureName(card()), 'st-francis-links-2026-12-22.png');
});
