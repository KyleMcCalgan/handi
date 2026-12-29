// Scramble: one score for a team, whose shots it used, and that it is never anybody's own round.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fm from '../js/formats.js';
import * as sb from '../js/scramble.js';
import * as lv from '../js/live.js';
import { boardHTML, newUi, showsResult } from '../js/hole-view.js';
import { gameHelp } from '../js/game-helper.js';
import { teamShotsLine } from '../js/format-picker.js';
import { cardPart, validPlayed } from '../js/played.js';
import { summaryOf } from '../js/playing.js';
import { meetingOf } from '../js/versus.js';
import { pictureOf, captionFor } from '../js/scorecard-image.js';
import { gamePictureOf } from '../js/game-image.js';

const PARS = [4, 5, 3, 4, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 4, 5]; // 72
const NAMES = ['Ann', 'Ben', 'Cat', 'Dan'];
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
/** A card before the first score. */
function fresh(players = 4, { holes = 18, sides, shots, names = NAMES, type = 'scramble', pars = PARS } = {}) {
  const c = lv.newCard({
    ownerUid: 'u1', course: { id: 'c', name: 'Links' }, libraryCard: { pars: pars.slice(0, holes), strokeIndex: PARS.slice(0, holes).map((_, i) => i + 1) }, date: '2026-12-29', startedAt: 1, device: 'd', holes,
    players: names.slice(0, players).map((name) => ({ name, teeId: 'w', teeName: 'White' })),
  });
  return lv.setFormat(c, { ...fm.newFormat(type, { players, holes, pairs: Boolean(sides) }), ...(sides && { sides }), ...(shots && { shots }) });
}
/** The strokes of the first player of each team. */
const score = (c, ...teams) => teams.reduce((card, list, t) => list.reduce((x, v, i) => lv.setStrokes(x, fm.teamsOn(c)[t][0], i, v), card), c);
const strokesOn = (c, i) => c.players.map((x) => x.strokes[i]);
const TWO = [0, 1, 0, 1];

test('the shots of a team: a part of everybody’s, the lowest first, a half goes up', () => {
  assert.equal(sb.teamShots([4, 10, 16, 20]), 7); // 1 + 2 + 2.4 + 2
  assert.equal(sb.teamShots([20, 16, 10, 4]), 7, 'in any order');
  assert.equal(sb.teamShots([5, 15, 25]), 7); // 1.5 + 3 + 2.5
  assert.equal(sb.teamShots([20, 5]), 5); // 1.75 + 3
  assert.equal(sb.teamShots([1, 1]), 1); // 0.5
  assert.ok(Object.is(sb.teamShots([-1, -1]), 0), 'no minus nothing');
  assert.equal(sb.teamShots([-4, 0, 0, 0]), -1);
  // the stroke indexes are 1 to 18 here: every player shows the shots of the team, one on each of the first holes
  const given = (c) => c.players.map((_, p) => PARS.map((_, i) => fm.shotsOn(c, p, i)).join(''));
  assert.deepEqual(given(fresh(4, { shots: [4, 10, 16, 20] })), Array(4).fill('1'.repeat(7) + '0'.repeat(11)));
  assert.deepEqual(given(fresh(4, { shots: [5, 10, 20, 30], sides: TWO })), [5, 8, 5, 8].map((n) => '1'.repeat(n) + '0'.repeat(18 - n)), 'each team its own, all of them');
  assert.equal(teamShotsLine([4, 10, 16, 20], null, NAMES), 'The team gets 7 for 18 holes: 25%, 20%, 15% and 10% of your shots, the lowest first.');
  assert.equal(teamShotsLine([5, 10, 20, 10], TWO, NAMES), 'Shots for 18 holes: Ann and Cat 5; Ben and Dan 5. That is 35% and 15% of their shots, the lowest first.');
  assert.equal(teamShotsLine([5, null, 20], null, NAMES), 'The team gets 30%, 20% and 10% of your shots, the lowest first.');
});

test('the mark of a hole: a place or nothing for every stroke, and only players of the team', () => {
  const four = [[0, 1, 2, 3]];
  const two = [[0, 2], [1, 3]];
  for (const [mark, teams] of [['', four], ['2013', four], ['0--', four], ['1', four], ['0'.repeat(15), four], ['0202/1-3', two], ['/13', two], ['02/', two]]) assert.ok(sb.validShots(mark, teams), mark);
  for (const [mark, teams] of [['4', four], ['x', four], ['0'.repeat(16), four], ['01/23', four], ['0202', two], ['01/13', two], ['02/13/', two], [12, four], [null, four], ['3', [[0, 1, 2]]]]) assert.ok(!sb.validShots(mark, teams), String(mark));
  const read = (marks, more = {}) => fm.readFormat({ type: 'scramble', marks: [marks, ...Array(17).fill('')], ...more }, { players: 4, holes: 18 });
  assert.ok(read('2013') && read('02/13', { sides: TWO }));
  assert.ok(!read('02/13') && !read('2013', { sides: TWO }) && !read('4'));
  assert.equal(fm.readFormat({ type: 'scramble', marks: Array(18).fill('') }, { players: 1, holes: 18 }), null, 'nobody is a team alone');
  assert.ok(!read('', { sides: [0, 0, 0, 1] }), 'no three against one');
  assert.ok(!('sides' in fm.readFormat({ type: 'scramble', sides: [0, 0, 1], marks: Array(18).fill('') }, { players: 3, holes: 18 })), 'three are one team');
});

test('the shots follow the score: the first and the last stay', () => {
  assert.equal(sb.fitPart('2013', 5), '201-3');
  assert.equal(sb.fitPart('2013', 3), '203');
  assert.equal(sb.fitPart('2013', 1), '2');
  assert.equal(sb.fitPart('2', 3), '2--');
  assert.equal(sb.fitPart('2013', null), '');
  assert.equal(sb.withShot('', 4, 0, 2), '2---');
  assert.equal(sb.withShot('2---', 4, 3, '-'), '2---');
  assert.deepEqual([sb.nextStep('----'), sb.nextStep('2---', 0), sb.nextStep('2013', 1), sb.nextStep('-013', 1)], [0, 1, -1, -1]);
  assert.deepEqual(sb.stepNames(5, 2), ['Tee shot', 'Shot 2', 'Shot 3', 'Putt', 'Holed']);
  assert.deepEqual(sb.stepNames(1), ['Tee shot']);
  assert.equal(sb.joinParts(['--', '---']), '', 'nothing told is nothing');
  assert.deepEqual(sb.partsOf(sb.joinParts(['--', '1-']), 2), ['', '1-']);
});

test('a score, putts and clearing are for the whole team, and leave the other team alone', () => {
  let c = lv.setStrokes(fresh(4, { sides: TWO }), 2, 0, 5);
  assert.deepEqual(strokesOn(c, 0), [5, null, 5, null]);
  c = lv.tapPutts(c, 0, 0, 2);
  assert.deepEqual(c.players.map((x) => x.putts[0]), [2, null, 2, null]);
  c = lv.tellShot(lv.tellShot(c, 0, 0, 0, 2), 0, 0, 4, 0);
  assert.equal(c.format.marks[0], '2---0/');
  c = lv.tellShot(lv.setStrokes(c, 1, 0, 3), 1, 0, 0, 3);
  assert.equal(c.format.marks[0], '2---0/3--');
  assert.deepEqual(fm.shotsUsed(c, 0), [[2, -1, -1, -1, 0], [3, -1, -1]]);
  c = lv.setStrokes(c, 0, 0, 4);
  assert.equal(c.format.marks[0], '2--0/3--');
  c = lv.clearHole(c, 2, 0);
  assert.deepEqual([strokesOn(c, 0), c.format.marks[0]], [[null, 3, null, 3], '/3--']);
  assert.equal(lv.tellShot(c, 0, 0, 0, 2), c, 'no shots before the score');
  assert.ok(lv.readCard(lv.toDocument(c)), 'and the copy can be read');
});

test('to a scramble and away from it is only for a card without scores', () => {
  const plain = fresh(4, { type: 'stroke' });
  const team = fm.newFormat('scramble', { players: 4, holes: 18 });
  const pairs = { ...fm.newFormat('scramble', { players: 4, holes: 18, pairs: true }) };
  assert.ok(fm.mayBecome(plain, team) && fm.mayBecome(fresh(), null) && fm.mayBecome(fresh(), pairs));
  const scored = lv.setStrokes(plain, 1, 4, 4);
  assert.ok(!fm.mayBecome(scored, team) && fm.mayBecome(scored, null));
  const on = lv.setStrokes(fresh(), 0, 0, 4);
  assert.ok(!fm.mayBecome(on, null) && !fm.mayBecome(on, plain.format) && !fm.mayBecome(on, pairs));
  assert.ok(fm.mayBecome(on, { ...on.format, shots: [1, 2, 3, 4] }), 'only the shots');
  const putts = lv.tapPutts(plain, 1, 0, 2); // tapped for Ben alone, before a score
  assert.deepEqual(lv.setFormat(putts, team).players.map((x) => x.putts[0]), [null, null, null, null]);
});

test('one team stands against par, and nobody wins', () => {
  const at = (...strokes) => fm.standing(score(fresh(), strokes));
  assert.equal(at(4, 4, 3).headline, '1 under par after 3 holes');
  assert.equal(at(4).headline, 'Level par after 1 hole');
  assert.equal(at(5, 5, 4).headline, '2 over par after 3 holes');
  const done = fm.standing(score(fresh(), PARS.map((v, i) => (i < 6 ? v - 1 : v))));
  assert.deepEqual([done.result, done.done, done.rows.length, done.rows[0].players], ['6 under par', true, 1, [0, 1, 2, 3]]);
  // 7 shots, one on each of the stroke indexes 1 to 7
  assert.equal(fm.standing(score(fresh(4, { shots: [4, 10, 16, 20] }), PARS)).result, 'Net 7 under par');
  assert.equal(fm.standing(score(fresh(2, { holes: 9, pars: [4, 5, null, ...PARS.slice(3)] }), PARS.slice(0, 9))).result, '36 strokes', 'without a par');
});

test('two against two: the lowest total wins, or it is a tie', () => {
  const even = score(fresh(4, { sides: TWO }), PARS, PARS);
  assert.match(fm.standing(even).result, /[Tt]ie/);
  const won = fm.standing(lv.setStrokes(even, 3, 17, 4));
  assert.match(won.result, /^Ben and Dan won/);
  assert.deepEqual(won.rows.filter((r) => r.lead).map((r) => r.players), [[1, 3]]);
  const half = fm.standing(score(fresh(4, { sides: TWO }), PARS.slice(0, 5), PARS.slice(0, 3)));
  assert.equal(half.counted, 3, 'a hole counts once both have a score');
});

test('the score of a team is nobody’s round, and says nothing about a player', () => {
  const c = { ...score(fresh(4, { sides: TWO }), PARS, PARS.map((v) => v + 1)), status: 'finished', id: 'x' };
  for (const p of [0, 1, 2, 3]) {
    assert.deepEqual(lv.saveChoices(c, p), ['none']);
    assert.equal(lv.saveKind({ ...c, players: c.players.map((x) => ({ ...x, save: 'full' })) }, p), 'none', 'also when a card says otherwise');
    assert.deepEqual(cardPart(c, p, []), {});
    const now = summaryOf({ ...c, status: 'playing' }, p, 'g');
    assert.deepEqual([now.toPar, now.lastStrokes, now.played], [null, [], 18]);
  }
  assert.ok(!validPlayed({ game: 'scramble', won: true }));
  const m = meetingOf(c, 0, 1);
  assert.deepEqual([m.strokes, m.holes], [null, { won: 0, lost: 0, level: 0 }]);
  assert.ok(m.game, 'who won the game of two against two does count');
  const one = meetingOf({ ...score(fresh(), PARS), status: 'finished', id: 'y' }, 0, 1);
  assert.ok(!one.game, 'together there is nothing to win');
});

test('the hole asks each team for one score, then whose shots, and never waits for them', () => {
  const names = ['Ann <b>', 'Ben', 'Cat', 'Dan'];
  const draw = (c, i, ui, style) => boardHTML(c, i, ui, gameHelp(c, i), style);
  for (const style of ['one', 'all']) {
    const c = fresh(4, { sides: TWO, names });
    const html = draw(c, 0, newUi(), style);
    assert.ok(!/data-live-(score|putts)="[23]:/.test(html) && !/data-live-(fairway|lost)/.test(html), style);
    const one = lv.setStrokes(c, 0, 0, 4);
    const ask = draw(one, 0, { ...newUi(), tell: 0, step: 0 }, style);
    assert.match(text(ask), /Whose tee shot\?/);
    assert.deepEqual([...ask.matchAll(/data-live-by="(.)"/g)].map((x) => x[1]), ['0', '2', '-'], 'only the team');
    assert.ok(ask.includes('data-live-skip') && !ask.includes('Ann <b>'));
  }
  const all = lv.setStrokes(fresh(), 0, 0, 4);
  assert.ok(!showsResult(all, 0, { ...newUi(), tell: 0 }) && showsResult(all, 0, newUi()));
  assert.match(text(draw(all, 0, newUi(), 'one')), /Whose shots did you use\?/);
  const told = draw(['2', '0', '-', '3'].reduce((x, who, k) => lv.tellShot(x, 0, 0, k, who), all), 0, newUi(), 'one');
  assert.deepEqual([...told.matchAll(/data-live-shot[^>]*aria-label="([^"]*)"/g)].map((x) => x[1]), ['Tee shot, Cat', 'Shot 2, Ann', 'Shot 3, not told', 'Holed, Dan']);
});

test('the pictures have one line for a team, and whose shots', () => {
  const c = lv.tellShot(score(fresh(), [4, 4]), 0, 0, 0, 2);
  const card = pictureOf(c);
  assert.deepEqual([card.players.length, card.players[0].total, card.nines[0].rows.length, card.nines[0].rows[0].strokes.slice(0, 3)], [1, '8', 1, [4, 4, null]]);
  assert.deepEqual(card.nines[0].tees.slice(0, 2), [[2], [-1]]);
  const two = pictureOf(score(fresh(4, { sides: TWO }), [4], [5]));
  assert.deepEqual(two.nines[0].rows.map((r) => [r.team, r.strokes[0]]), [[[0, 2], 4], [[1, 3], 5]]);
  assert.ok(!('tees' in two.nines[0]), 'nobody told');
  assert.ok(!captionFor(c, 'https://x').includes('add your score'));
  const game = gamePictureOf(c);
  assert.deepEqual(game.columns.map((x) => x.name), ['Score', 'To par']);
  assert.deepEqual(game.rows.map((r) => [r.lead.players, r.cells.map((x) => x.text)]), [[[2, -1, -1, -1], ['4', 'E']], [[], ['4', '−1']]]);
});
