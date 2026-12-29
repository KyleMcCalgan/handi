import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fm from '../js/formats.js';
import { joinParts } from '../js/scramble.js';

const INDEX = [7, 3, 17, 1, 11, 9, 15, 5, 13, 8, 2, 18, 6, 12, 4, 16, 10, 14];
const FOURS = Array(18).fill(4);
const NAMES = ['Ann', 'Bob', 'Cat', 'Dan'];
/** '444 5-4' is a score per hole, '-' for none. A list is taken as it is. The rest of the round is empty. */
const holesOf = (s, n) => {
  const list = Array.isArray(s) ? s : [...s.replaceAll(' ', '')].map((c) => (c === '-' ? null : Number(c)));
  return [...list, ...Array(n - list.length).fill(null)];
};
const game = (type, strokes, { holes = 18, names = NAMES, format = {}, ...extra } = {}) => ({
  holes, first: 1, status: 'finished', hole: 0, pars: FOURS.slice(0, holes), strokeIndex: INDEX.slice(0, holes),
  players: strokes.map((s, p) => ({ name: names[p], strokes: holesOf(s, holes) })),
  format: { ...fm.newFormat(type, { players: strokes.length, holes }), ...format }, ...extra,
});
const stands = (...a) => fm.standing(game(...a));
const scoresOf = (s) => s.rows.map((r) => [r.players.join(''), r.score, r.lead]);
const texts = (s) => s.holes.map((h) => h && h.text);
const points = (s, p) => s.holes.filter(Boolean).map((h) => h.points[p]);
const nine = (...a) => a.map((s) => s + ' ' + s); // the same nine twice

/* --------------------------------------------------------------- the list */

test('the games are in order, and say what they need', () => {
  assert.deepEqual(fm.FORMATS.map((f) => f.type), ['match', 'stableford', 'skins', 'stroke', 'nassau', 'bestball', 'scramble', 'sixes', 'highlow', 'vegas', 'wolf', 'nines', 'bingo', 'rabbit', 'par']);
  assert.ok(fm.FORMATS.every((f) => fm.GROUPS.includes(f.group) && f.name && f.line && f.rules && f.needs));
  const fits = (type, players, holes = 18) => fm.fits(type, { players, holes });
  assert.deepEqual([fits('match', 2), fits('match', 3), fits('nines', 4), fits('nassau', 2, 9), fits('wolf', 2), fits('golf', 2)],
    [true, '2 or 4 players', '3 players', '2 or 4 players, 18 holes', '3 or 4 players', 'Not a game']);
  assert.deepEqual([fm.hasShots('bingo'), fm.hasShots('match'), fm.inPairs('match', 4), fm.inPairs('match', 2), fm.inPairs('stableford', 4), fm.mayPair('stableford', 4), fm.mayPair('stableford', 2)],
    [false, true, true, false, false, true, false]);
});

test('sixes asks for nothing on a hole left over when a six is decided', () => {
  // Ann and Bob win three holes, and Dan's shot halves the fourth: 3 & 2, so holes 5 and 6 do not matter
  const strokeIndex = INDEX.map((v, i) => (i === 4 || i === 7 ? null : v));
  const card = game('sixes', ['33334444', '44444444', '44444444', '44444444'], { strokeIndex, format: { shots: [0, 0, 0, 1] } });
  assert.equal(fm.standing(card).parts[0].text, 'Ann and Bob won 3 & 2');
  assert.deepEqual(fm.gaps(card), [{ hole: 7, needs: 'index' }]);
});

test('players whose short names are the same have the same number everywhere', () => {
  const card = (names) => ({ players: names.map((name) => ({ name })) });
  assert.deepEqual(fm.fullNames(card(['Ann', 'Bob', 'Ann'])), ['Ann', 'Bob', 'Ann (2)']);
  const long = card(['Christopher Maximilian A', 'Christopher Maximilian B']);
  assert.deepEqual(fm.gameNames(long), ['Christopher…', 'Christopher… (2)']);
  assert.deepEqual(fm.fullNames(long), ['Christopher Maximilian A', 'Christopher Maximilian B (2)']);
});

test('a card without a game has no standing', () => {
  assert.equal(fm.standing({ ...game('match', ['4', '4']), format: undefined }), null);
  assert.equal(fm.standing(null), null);
  assert.equal(fm.standing({ format: { type: 'golf' } }), null);
});

/* --------------------------------------------------------------- matchplay */

test('matchplay is decided once a side is up by more holes than are left', () => {
  // Ann wins 1, 2 and 3 and Bob nothing until 16: 3 up with 2 left
  const s = stands('match', ['333 444 444 444 444 4 99', '444 444 444 444 444 4 11']);
  assert.deepEqual([s.done, s.headline, s.result, s.counted, s.waiting], [true, 'Ann won 3 & 2', 'Ann won 3 & 2', 16, null]);
  assert.deepEqual(scoresOf(s), [['0', '3 up', true], ['1', '3 down', false]]);
  assert.deepEqual(s.rows.map((r) => r.detail), ['3 holes won', '0 holes won']);
  assert.deepEqual([s.holes[0], s.holes[3], s.holes[16]], [{ winners: [0], text: 'Ann', points: null }, { winners: [], text: 'Halved', points: null }, null]);
  const short = stands('match', ['333 444 444 444 444 4', '444 444 444 444 444 4']);
  assert.deepEqual([short.done, short.waiting], [true, null], 'the holes after it are not asked for');
});

test('matchplay won on the last hole, halved, and level with one to play', () => {
  const level = '444 444 444 444 444 44';
  assert.equal(stands('match', [level + '4', level + '3']).result, 'Bob won 1 up');
  const halved = stands('match', [level + '4', level + '4']);
  assert.deepEqual([halved.result, halved.done], ['Halved', true]);
  assert.deepEqual(scoresOf(halved), [['0', 'Level', true], ['1', 'Level', true]]);
  assert.deepEqual([stands('match', [level, level]).headline, stands('match', [level, level]).result], ['All square, 1 to play', '']);
  assert.equal(stands('match', ['3' + level.slice(1), level]).headline, 'Ann 1 up, 1 to play');
  // 1 up after 17, and the 18th as well
  assert.equal(stands('match', ['3' + level.slice(1) + '3', level + '4']).result, 'Ann won 2 up');
  assert.equal(stands('match', ['33333', '44444'], { holes: 9 }).result, 'Ann won 5 & 4');
  assert.equal(stands('match', ['3', '4'], { holes: 9 }).headline, 'Ann 1 up, 8 to play');
});

test('matchplay in pairs counts the lower score of each side, whoever is on it', () => {
  // sides Ann and Cat, Bob and Dan: 4 v 5, 4 v 3, 5 v 5
  const s = stands('match', ['465', '536', '745', '695'], { format: { sides: [0, 1, 0, 1] } });
  assert.deepEqual(texts(s).slice(0, 3), ['Ann and Cat', 'Bob and Dan', 'Halved']);
  assert.equal(s.headline, 'All square, 15 to play');
  assert.equal(stands('match', ['4', '5', '5', '5'], { holes: 9 }).headline, 'Ann and Bob 1 up, 8 to play');
});

test('shots win holes: the lowest player has none and the other gets the difference', () => {
  // 5 and 8: Bob gets 3, on the holes with index 1, 2 and 3, which are 4, 11 and 2
  const s = stands('match', ['444 444 444 444 444 444', '444 444 444 444 444 444'], { format: { shots: [5, 8] } });
  assert.deepEqual(range(18).filter((i) => s.holes[i]?.winners[0] === 1), [1, 3, 10]);
  assert.equal(s.result, 'Bob won 3 & 2');
});
const range = (n) => Array.from({ length: n }, (_, i) => i);

test('Nassau is three matches, and the back nine counts whatever happened before', () => {
  // front: Ann wins 1 to 5, so 5 & 4. Back: Bob wins 10 and 11, the rest halved. All 18: Ann 5 up to 3 up with 2 left, at 16
  const ann = '33333 4444 55 44444 44';
  const bob = '44444 4444 44 44444 44';
  const s = stands('nassau', [ann, bob]);
  assert.deepEqual(s.parts, [{ name: 'Front nine', text: 'Ann won 5 & 4' }, { name: 'Back nine', text: 'Bob won 2 & 1' }, { name: 'All 18', text: 'Ann won 3 & 2' }]);
  assert.deepEqual([s.done, s.result, s.counted], [true, 'Ann won 2–1', 17]);
  assert.deepEqual(scoresOf(s), [['0', '2', true], ['1', '1', false]]);
  const until = (n) => stands('nassau', [ann, bob].map((x) => x.replaceAll(' ', '').slice(0, n)));
  assert.equal(until(1).headline, 'Ann 1 up on the front nine, 8 to play');
  assert.deepEqual(until(1).parts[1], { name: 'Back nine', text: 'Not started' });
  assert.equal(until(5).headline, 'Ann 5 up overall, 13 to play');
  assert.equal(until(9).headline, 'Ann 5 up overall, 9 to play');
  assert.equal(until(10).headline, 'Bob 1 up on the back nine, Ann 4 up overall');
  assert.equal(until(16).headline, 'Bob 2 up on the back nine, 2 to play', 'all 18 is decided, the back nine is not');
  assert.equal(stands('nassau', [FOURS, FOURS]).result, 'All three matches halved');
  assert.deepEqual(scoresOf(stands('nassau', [FOURS, FOURS])), [['0', '0', true], ['1', '0', true]]);
  // front to Ann by one, back to Bob by one, all 18 halved
  assert.equal(stands('nassau', ['344 444 444 444 444 444', '444 444 444 444 444 443']).result, 'Tied 1–1');
  assert.equal(stands('nassau', ['344 444 444 4', '444 444 444 3']).headline, 'Bob 1 up on the back nine, all square overall');
  // in pairs: only the first hole is won, so the front nine and all 18
  assert.equal(stands('nassau', ['3' + '4'.repeat(17), FOURS, FOURS, FOURS]).result, 'Ann and Bob won 2–0');
  assert.equal(stands('nassau', ['3' + '4'.repeat(9), '4'.repeat(10)]).headline, 'All square on the back nine, Ann 1 up overall');
  assert.equal(stands('nassau', ['3' + '4'.repeat(8) + '3', '4'.repeat(10)]).headline, 'Ann 1 up on the back nine, 2 up overall');
});

test('sixes: a new partner every six holes, a point each for a match and half for a halved one', () => {
  // 1 to 6: Ann and Bob win the first four, 4 & 2, so nobody has to enter 5 and 6. 7 to 12: halved.
  // 13 to 18: Bob wins the last hole for Bob and Cat.
  const cards = ['3333 -- 444444 444444', '4444 -- 444444 444443', '4444 44 444444 444444', '4444 44 444444 444444'];
  const s = stands('sixes', cards);
  assert.deepEqual(s.parts, [{ name: 'Holes 1 to 6', text: 'Ann and Bob won 4 & 2' }, { name: 'Holes 7 to 12', text: 'Halved' }, { name: 'Holes 13 to 18', text: 'Bob and Cat won 1 up' }]);
  assert.deepEqual([s.done, s.waiting, s.counted, s.result], [true, null, 16, 'Bob won with 2½ points']);
  assert.deepEqual(scoresOf(s), [['1', '2½', true], ['0', '1½', false], ['2', '1½', false], ['3', '½', false]]);
  const until = (n) => stands('sixes', cards.map((x) => x.replaceAll(' ', '').slice(0, n)));
  assert.equal(until(0).headline, '');
  assert.equal(until(0).parts[1].text, 'Ann and Cat v Bob and Dan');
  assert.equal(until(2).headline, 'Ann and Bob 2 up, 4 to play');
  assert.equal(until(4).headline, 'Next: Ann and Cat v Bob and Dan');
  assert.equal(until(7).headline, 'Ann and Cat v Bob and Dan, all square, 5 to play');
  assert.equal(stands('sixes', [FOURS, FOURS, FOURS, FOURS]).result, 'Everybody tied with 1½ points');
});

/* ------------------------------------------------------------------ points */

test('Stableford', () => {
  // against par 4: eagle 4, birdie 3, par 2, bogey 1, double 0, worse 0
  const nineHoles = ['234 567 444', '444 444 444'];
  const s = stands('stableford', nineHoles, { holes: 9 });
  assert.deepEqual(points(s, 0), [4, 3, 2, 1, 0, 0, 2, 2, 2]);
  assert.deepEqual([s.result, s.done], ['Bob won with 18 points', true]);
  assert.deepEqual(scoresOf(s), [['1', '18', true], ['0', '16', false]]);
  assert.deepEqual([s.holes[0].winners, s.holes[2].winners, s.holes[3].winners], [[0], [], [1]]);
  assert.equal(stands('stableford', ['3', '4']).headline, 'Ann leads by 1 point');
  assert.equal(stands('stableford', ['4', '4', '5']).headline, 'Ann and Bob level on 2 points');
  assert.equal(stands('stableford', ['4', '4', '4']).headline, 'Everybody level on 2 points');
  const alone = stands('stableford', ['4']);
  assert.deepEqual([alone.headline, alone.holes[0].winners], ['2 points after 1 hole', []]);
  assert.equal(stands('stableford', ['5']).headline, '1 point after 1 hole');
  assert.equal(stands('stableford', [FOURS]).result, '36 points');
  // with 20 shots everybody gets one on every hole, and two on the indexes 1 and 2, holes 4 and 11: 54 + 2
  assert.equal(stands('stableford', [FOURS], { format: { shots: [20] } }).result, '56 points');
});

test('Stableford in pairs takes the better of the two', () => {
  // Ann 2, 1, 3 and Bob 1, 3, 0 make 2, 3, 3. Cat 3, 0, 2 and Dan 0, 2, 2 make 3, 2, 2
  const s = stands('stableford', ['453', '536', '364', '644'], { format: { sides: [0, 0, 1, 1] } });
  assert.deepEqual([points(s, 0), points(s, 1), points(s, 2)], [[2, 3, 3], [2, 3, 3], [3, 2, 2]]);
  assert.equal(s.headline, 'Ann and Bob lead by 1 point');
  assert.deepEqual(scoresOf(s), [['01', '8', true], ['23', '7', false]]);
  assert.equal(stands('stableford', ['4', '5', '4', '9'], { format: { sides: [0, 0, 1, 1] } }).headline, 'Both sides level on 2 points');
  assert.equal(stands('stableford', ['4', '5', '3', '9']).rows.length, 4, 'or everybody alone');
});

test('skins are carried over ties, and left over at the end', () => {
  // ties on 1 and 2, Cat wins three on 3; Ann wins 4; ties from 5 to 9
  const s = stands('skins', ['344 344 444', '345 444 444', '453 444 444'], { holes: 9 });
  assert.deepEqual(texts(s), ['Carried', 'Carried', 'Cat, 3 skins', 'Ann', 'Carried', 'Carried', 'Carried', 'Carried', 'Tied']);
  assert.equal(s.result, 'Cat won with 3 skins, 5 left over');
  assert.deepEqual(scoresOf(s), [['2', '3', true], ['0', '1', false], ['1', '0', false]]);
  assert.equal(stands('skins', ['44', '44']).headline, 'No skins won yet, 2 carried');
  assert.deepEqual(scoresOf(stands('skins', ['44', '44'])), [['0', '0', false], ['1', '0', false]]);
  assert.equal(stands('skins', ['34', '43', '55']).headline, 'Ann and Bob level on 1 skin');
  assert.equal(stands('skins', ['34', '44', '55', '66']).headline, 'Ann leads with 1 skin, 1 carried');
  assert.equal(stands('skins', [FOURS, FOURS]).result, 'Nobody won a skin, 18 left over');
  assert.equal(stands('skins', ['344 444 443', '434 444 444'], { holes: 9 }).result, 'Ann won with 8 skins');
  assert.equal(stands('skins', ['344 444 444', '434 444 444'], { holes: 9 }).result, 'Ann and Bob tied with 1 skin, 7 left over');
});

test('strokeplay adds up, less the shots', () => {
  assert.equal(stands('stroke', ['45', '44']).headline, 'Bob leads by 1 stroke');
  assert.equal(stands('stroke', ['46', '44', '44']).headline, 'Bob and Cat level on 8');
  const s = stands('stroke', [Array(18).fill(5), FOURS], { format: { shots: [20, 0] } }); // 90 less 20 is 70, against 72
  assert.equal(s.result, 'Ann won by 2 strokes');
  assert.deepEqual(s.rows, [{ players: [0], score: '70', detail: '90 strokes', lead: true }, { players: [1], score: '72', detail: '72 strokes', lead: false }]);
  assert.deepEqual([points(s, 0).slice(0, 4), s.holes[3].winners, s.holes[0].winners], [[4, 4, 4, 3], [0], []]);
  assert.equal(stands('stroke', [FOURS, FOURS]).result, 'Ann and Bob tied on 72');
  assert.equal(stands('stroke', [FOURS, Array(18).fill(5), FOURS]).result, 'Ann and Cat tied on 72');
  assert.equal(stands('stroke', ['444444444', '444444444', '444444444', '444444444'], { holes: 9 }).result, 'Everybody tied on 36');
});

test('best ball adds up the lower score of each side', () => {
  // 4+3+4 is 11 against 4+4+4
  const s = stands('bestball', ['465', '534', '446', '754']);
  assert.deepEqual([points(s, 0), points(s, 1), points(s, 3)], [[4, 3, 4], [4, 3, 4], [4, 4, 4]]);
  assert.equal(s.headline, 'Ann and Bob lead by 1 stroke');
  assert.equal(stands('bestball', [...nine('444 444 445', '555 555 555'), FOURS, FOURS]).result, 'Cat and Dan won by 2 strokes');
  assert.equal(stands('bestball', ['444444444', '555555555', '555555555', '444444444'], { holes: 9 }).result, 'Both sides tied on 36');
});

test('high-low: a point for the better and one for the worse score', () => {
  // 1: 4,6 v 5,5 is one each. 2: 4,5 v 4,6 is none and one. 3: 3,4 v 4,5 is both
  const s = stands('highlow', ['443', '654', '544', '565']);
  assert.deepEqual([points(s, 0), points(s, 2)], [[1, 1, 2], [1, 0, 0]]);
  assert.deepEqual([s.headline, s.holes[0].winners, s.holes[1].winners], ['Ann and Bob lead by 3 points', [], [0, 1]]);
  assert.deepEqual(scoresOf(s), [['01', '4', true], ['23', '1', false]]);
  assert.equal(stands('highlow', ['3'.repeat(9), '4'.repeat(9), '4'.repeat(9), '4'.repeat(9)], { holes: 9 }).result, 'Ann and Bob won with 9 points');
});

test('vegas: two scores make a number', () => {
  // 45 v 57 is 12; 4 and 10 is 104 against 55, so 49 the other way; 10 and 11 is 1110 against 44, which is 1066
  const s = stands('vegas', [[4, 4, 10], [5, 10, 11], [5, 5, 4], [7, 5, 4]]);
  assert.deepEqual([points(s, 0), points(s, 2)], [[12, 0, 0], [0, 49, 1066]]);
  assert.deepEqual(texts(s).slice(0, 3), ['45 v 57', '55 v 104', '44 v 1110']);
  assert.equal(s.headline, 'Cat and Dan lead by 1103 points');
  assert.deepEqual([stands('vegas', ['4', '5', '5', '4']).holes[0].winners, stands('vegas', ['4', '5', '5', '4']).headline], [[], 'Both sides level on 0 points']);
  // Ann has 38 shots more than the rest: 2 a hole, and 3 on index 1 and 2. Her 1 on hole 4 is -2, which counts as 1: 14 v 44
  assert.equal(stands('vegas', ['4441', '4444', '4444', '4444'], { format: { shots: [38, 0, 0, 0] } }).holes[3].text, '14 v 44');
  assert.equal(stands('vegas', ['4'.repeat(9), '5'.repeat(9), '4'.repeat(9), '6'.repeat(9)], { holes: 9 }).result, 'Ann and Bob won with 9 points');
});

test('wolf: with a partner, alone, and the wolf changes every hole', () => {
  // 1: Ann picks Bob and they win, 2 each. 2: Bob alone wins, 4. 3: Cat alone loses, 1 each to the others.
  // 4: Dan picks Ann and they lose, 3 each to Bob and Cat. 5: Ann picks Dan, a tie.
  const marks = ['1', 'x', 'x', '0', '3', ...Array(13).fill('')];
  const s = stands('wolf', ['54445', '43545', '54535', '55645'], { format: { marks } });
  assert.deepEqual([0, 1, 2, 3].map((p) => points(s, p)), [[2, 0, 1, 0, 0], [2, 4, 1, 3, 0], [0, 0, 0, 3, 0], [0, 0, 1, 0, 0]]);
  assert.deepEqual(texts(s).slice(0, 5), ['Ann with Bob', 'Bob alone', 'Cat alone', 'Dan with Ann', 'Ann with Dan']);
  assert.deepEqual([s.headline, s.holes[0].winners, s.holes[4].winners], ['Bob leads by 7 points', [0, 1], []]);
  const card = game('wolf', ['4444', '4444', '4444', '4444']);
  assert.deepEqual(range(16).map((i) => fm.wolfOn(card, i)), [0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3]);
  // three players: the wolf and a partner against one
  const three = stands('wolf', ['55', '54', '43'], { holes: 9, format: { marks: ['1', '2', '', '', '', '', '', '', ''] } });
  assert.deepEqual([0, 1, 2].map((p) => points(three, p)), [[0, 0], [0, 2], [3, 2]]);
});

test('the last two holes of wolf have the last player on points as the wolf', () => {
  const four = '4'.repeat(16);
  const x = Array(18).fill('x');
  // Ann wins hole 1 alone (4), Bob hole 2 and Dan hole 4: Cat has nothing
  const rows = (cat = '4', end = ['', '', '', '']) => ['3' + '4'.repeat(15) + end[0], '43' + '4'.repeat(14) + end[1], cat.padEnd(16, '4') + end[2], '4443' + '4'.repeat(12) + end[3]];
  const at = (strokes, format = {}) => game('wolf', strokes, { format: { marks: x, ...format } });
  assert.equal(fm.wolfOn(at(rows()), 16), 2);
  assert.deepEqual([fm.wolfKnown(at(rows()), 16), fm.wolfKnown(at(rows()), 17)], [true, false], 'hole 17 is still to come');
  // Cat wins hole 17 alone: 4 each, all level, so hole 18 goes to the one whose turn it is
  const won = at(rows('4', ['4', '4', '3', '4']));
  assert.deepEqual(fm.playGame(won).totals, [4, 4, 4, 4]);
  assert.equal(fm.wolfOn(won, 17), 1);
  // a tie leaves Cat last for hole 18 as well
  assert.equal(fm.wolfOn(at(rows('4', ['4', '4', '4', '4'])), 17), 2);
  // level in last place: the turn goes 0, 1, 2, 3 from hole 17, and 1, 2, 3, 0 from hole 18
  const level = at([four + '4', four + '4', four + '4', four + '4']);
  assert.deepEqual([fm.wolfOn(level, 16), fm.wolfOn(level, 17)], [0, 1]);
  // nine holes: the eighth and ninth
  const nineHoles = game('wolf', ['3444444', '4344444', '4444444'], { holes: 9, format: { marks: Array(9).fill('x') } });
  assert.deepEqual(range(9).map((i) => fm.wolfOn(nineHoles, i)), [0, 1, 2, 0, 1, 2, 0, 2, 2]);
  // a card from before the rule keeps going round
  const { lastWolf, ...old } = at(rows()).format;
  assert.equal(lastWolf, true);
  assert.deepEqual([16, 17].map((i) => fm.wolfOn({ ...at(rows()), format: old }, i)), [0, 1]);
});

test('a last wolf who had been picked as the partner has to be asked again', () => {
  const at = { players: 4, holes: 18 };
  const marks = [...Array(16).fill('x'), '2', ''];
  const card = game('wolf', ['3' + '4'.repeat(16), '43' + '4'.repeat(15), '4'.repeat(17), '4443' + '4'.repeat(13)], { format: { marks } });
  assert.deepEqual(fm.readFormat(card.format, at), card.format, 'the game is kept');
  assert.equal(fm.markOn(card, 16), '');
  assert.deepEqual(fm.standing(card).waiting, { hole: 16, needs: 'wolf' });
  assert.equal(fm.readFormat({ ...card.format, marks: ['0', ...marks.slice(1)] }, at), null, 'on the other holes it is not a pick');
  for (const lastWolf of [false, 'true', 1, null]) assert.ok(!('lastWolf' in fm.readFormat({ ...card.format, lastWolf, marks: Array(18).fill('') }, at)));
  assert.ok(!('lastWolf' in fm.newFormat('skins', at)) && !('lastWolf' in fm.newFormat('wolf', { ...at, lastWolf: false })));
});

test('a blind wolf plays for double: 8, or 2 to each of the others, and tees off first', () => {
  const marks = ['xx', 'xx', 'xx', ...Array(15).fill('')];
  const s = stands('wolf', ['353', '444', '445', '444'], { format: { marks } });
  assert.deepEqual(s.holes.slice(0, 3).map((h) => h.points), [[8, 0, 0, 0], [0, 0, 0, 0], [2, 2, 0, 2]]);
  assert.deepEqual(texts(s).slice(0, 3), ['Ann blind', 'Bob blind', 'Cat blind']);
  const card = game('wolf', ['4', '4', '4', '4'], { format: { marks: ['', 'xx', 'x', ...Array(15).fill('')] } });
  assert.deepEqual([0, 1, 2].map((i) => fm.wolfOrder(card, i)), [[1, 2, 3, 0], [1, 2, 3, 0], [3, 0, 1, 2]]);
  assert.deepEqual([fm.wolfAlone('x'), fm.wolfAlone(fm.BLIND), fm.wolfAlone('2'), fm.wolfAlone('')], [true, true, false, false]);
  const kept = { type: 'wolf', marks };
  assert.deepEqual(fm.readFormat(kept, { players: 4, holes: 18 }).marks, marks);
  // firestore.rules: every mark together is at most 54 of these letters
  assert.match(Array(18).fill(fm.BLIND).join(''), /^[-x0-3]{0,54}$/);
});

test('wolf stops at a hole whose pick was forgotten, and goes on when it is filled in', () => {
  const marks = ['1', '', 'x', ...Array(15).fill('')];
  const card = game('wolf', ['344', '444', '443', '444'], { format: { marks } });
  assert.deepEqual([fm.standing(card).counted, fm.standing(card).waiting], [1, { hole: 1, needs: 'wolf' }]);
  assert.deepEqual(fm.gaps(card), [{ hole: 1, needs: 'wolf' }]);
  const filled = { ...card, format: { ...card.format, marks: ['1', '0', 'x', ...Array(15).fill('')] } };
  assert.deepEqual([fm.standing(filled).counted, fm.standing(filled).waiting, fm.standing(filled).headline], [3, null, 'Cat leads by 2 points']);
});

test('nines hands out nine points', () => {
  // no ties 5 3 1, two best 4 4 1, two worst 5 2 2, all the same 3 3 3
  const s = stands('nines', ['4 4 5 4', '5 4 4 4', '6 5 5 4']);
  assert.deepEqual([0, 1, 2].map((p) => points(s, p)), [[5, 4, 2, 3], [3, 4, 5, 3], [1, 1, 2, 3]]);
  assert.equal(s.headline, 'Bob leads by 1 point');
  assert.deepEqual([s.holes[1].winners, s.holes[3].winners], [[0, 1], []]);
  assert.equal(stands('nines', ['4'.repeat(9), '4'.repeat(9), '5'.repeat(9)], { holes: 9 }).result, 'Ann and Bob tied with 36 points');
});

test('bingo bango bongo needs all three marks', () => {
  const marks = ['012', '111', '22-', '000', ...Array(14).fill('')];
  const s = stands('bingo', ['9999', '4444', '4444'], { format: { marks } });
  assert.deepEqual([0, 1, 2].map((p) => points(s, p)), [[1, 0], [1, 3], [1, 0]]);
  assert.deepEqual([s.headline, s.counted, s.waiting], ['Bob leads by 3 points', 2, { hole: 2, needs: 'bingo' }]);
  assert.equal(stands('bingo', ['4'.repeat(9), '4'.repeat(9)], { holes: 9, format: { marks: Array(9).fill('001') } }).result, 'Ann won with 18 points');
});

test('the rabbit goes to whoever wins a hole alone, and counts after 9 and after 18', () => {
  // Ann takes it on 2, Bob on 4 and keeps it over 9. Ann takes it on 12 and holds it at the end
  const ann = '434 444 444 443 444 444';
  const bob = '444 344 444 444 444 444';
  const until = (n) => stands('rabbit', [ann, bob].map((x) => x.replaceAll(' ', '').slice(0, n)));
  assert.equal(until(1).headline, 'Nobody has the rabbit yet');
  assert.equal(until(3).headline, 'Ann has the rabbit');
  assert.deepEqual(until(4).rows.map((r) => r.detail), ['', 'Has the rabbit']);
  assert.equal(until(10).headline, 'Bob has the rabbit and 1 point');
  assert.equal(until(12).headline, 'Ann has the rabbit, Bob has 1 point');
  assert.deepEqual(texts(until(5)).slice(0, 5), ['Tied', 'Ann takes it', 'Ann keeps it', 'Bob takes it', 'Bob keeps it']);
  assert.equal(until(18).result, 'Ann and Bob tied with 1 point');
  assert.equal(stands('rabbit', ['3' + '4'.repeat(17), FOURS, FOURS, FOURS]).result, 'Ann won with 2 points', 'it is not let go after nine');
  assert.equal(stands('rabbit', ['3' + '4'.repeat(8), '4'.repeat(9)], { holes: 9 }).result, 'Ann won with 1 point');
  const none = stands('rabbit', [FOURS, FOURS]);
  assert.deepEqual([none.result, none.rows.some((r) => r.lead)], ['Nobody caught the rabbit', false]);
});

test('against par', () => {
  // +1, 0, -1, -1 and 0, 0, 0, +1
  const s = stands('par', ['3459', '4443']);
  assert.deepEqual([points(s, 0), points(s, 1), s.headline], [[1, 0, -1, -1], [0, 0, 0, 1], 'Bob leads by 2']);
  assert.deepEqual(scoresOf(s), [['1', '+1', true], ['0', '−1', false]]);
  assert.equal(stands('par', [FOURS, FOURS]).result, 'Ann and Bob tied on 0');
  assert.equal(stands('par', [Array(9).fill(5), Array(9).fill(5), Array(9).fill(5)], { holes: 9 }).result, 'Everybody tied on −9');
  assert.equal(stands('par', [FOURS, Array(18).fill(3)]).result, 'Bob won, 18 up on par');
  assert.equal(stands('par', ['344']).headline, '1 up on par after 3 holes');
  assert.equal(stands('par', ['4']).headline, 'Level with par after 1 hole');
  assert.equal(stands('par', [Array(18).fill(3)]).result, '18 up on par');
});

/* ------------------------------------------------- holes that are missing */

test('a missing score in the middle stops the game there, but not the hole being played', () => {
  const s = stands('stroke', ['444 444', '444 4-4']);
  assert.deepEqual([s.counted, s.waiting, s.done, s.result], [4, { hole: 4, needs: 'score' }, false, '']);
  const on = (hole, strokes, status = 'playing') => stands('match', strokes, { status, hole }).waiting;
  assert.equal(on(1, ['44', '4']), null, 'half entered on screen');
  assert.deepEqual(on(2, ['44', '4']), { hole: 1, needs: 'score' }, 'half entered and left behind');
  assert.equal(on(2, ['44', '44']), null, 'nobody has reached it');
  assert.deepEqual(on(1, ['44', '4'], 'finished'), { hole: 1, needs: 'score' });
  assert.deepEqual(on(1, ['444', '4-4']), { hole: 1, needs: 'score' }, 'back on a hole that was left out');
  assert.equal(stands('match', ['', '']).headline, '');
  assert.deepEqual(stands('match', ['', '']).rows.map((r) => [r.score, r.lead]), [['–', false], ['–', false]]);
});

test('a missing par or stroke index is asked for only where the game needs it', () => {
  const without = (type, format) => stands(type, ['444', '444'], { pars: [4, null, ...FOURS.slice(2)], strokeIndex: [7, 3, null, ...INDEX.slice(3)], format });
  assert.deepEqual(without('stableford', {}).waiting, { hole: 1, needs: 'par' });
  assert.deepEqual(without('par', {}).waiting, { hole: 1, needs: 'par' });
  assert.deepEqual(without('match', { shots: [0, 5] }).waiting, { hole: 2, needs: 'index' });
  assert.equal(without('match', { shots: [5, 5] }).waiting, null, 'no shots between them');
  assert.equal(without('match', { shots: [2, 20] }).waiting, null, 'one on every hole');
  assert.equal(without('skins', {}).waiting, null);
});

test('correcting an early hole works everything out again', () => {
  const s = (first) => stands('skins', [first + '43', '444']);
  assert.deepEqual(texts(s('4')).slice(0, 3), ['Carried', 'Carried', 'Ann, 3 skins']);
  assert.deepEqual(texts(s('5')).slice(0, 3), ['Bob', 'Carried', 'Ann, 2 skins']);
  // a decided match can open again
  const rest = '444444444444';
  assert.equal(stands('match', ['333' + rest + '4', '444' + rest + '4']).done, true);
  assert.equal(stands('match', ['433' + rest + '4', '444' + rest + '4']).headline, 'Ann 2 up, 2 to play');
});

/* ------------------------------------------------------------------- shots */

test('shots fall on the holes whose stroke index they reach', () => {
  const on = (n, extra = {}, type = 'stableford') => range(extra.holes || 18).map((i) => fm.shotsOn(game(type, [''], { format: { shots: [n] }, ...extra }), 0, i));
  const by = (f) => INDEX.map(f);
  assert.deepEqual(on(0), by(() => 0));
  assert.deepEqual(on(5), by((k) => (k <= 5 ? 1 : 0)));
  assert.deepEqual(on(18), by(() => 1));
  assert.deepEqual(on(23), by((k) => (k <= 5 ? 2 : 1)));
  assert.deepEqual(on(54), by(() => 3));
  assert.deepEqual(on(-2), by((k) => (k >= 17 ? -1 : 0)));
  // the front nine has the indexes 7 3 17 1 11 9 15 5 13: a nine gets its share
  assert.deepEqual(on(5, { holes: 9 }), [0, 1, 0, 1, 0, 0, 0, 1, 0]);
  // a nine-hole course: index k counts as 2k - 1, so 5 shots reach 1, 2 and 3
  const nineHole = { holes: 9, strokeIndex: [1, 2, 3, 4, 5, 6, 7, 8, 9] };
  const nineIndex = (n) => range(9).map((i) => fm.shotsOn(game('stableford', [''], { ...nineHole, format: { shots: [n], nineIndex: true } }), 0, i));
  assert.deepEqual(nineIndex(5), [1, 1, 1, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(nineIndex(-2), [0, 0, 0, 0, 0, 0, 0, 0, -1]);
  const gap = game('stableford', [''], { strokeIndex: [null, ...INDEX.slice(1)], format: { shots: [5] } });
  assert.deepEqual([fm.shotsOn(gap, 0, 0), fm.shotsOn(gap, 0, 1)], [null, 1]);
  assert.equal(fm.shotsOn(game('stableford', ['4']), 0, 0), 0, 'without the switch');
});

test('against each other the lowest player has none, against the course everybody has their own', () => {
  const total = (type, shots) => shots.map((_, p) => range(18).reduce((s, i) => s + fm.shotsOn(game(type, shots.map(() => ''), { format: { shots } }), p, i), 0));
  for (const type of ['match', 'nassau', 'sixes', 'skins', 'highlow', 'vegas', 'wolf', 'rabbit']) assert.deepEqual(total(type, [12, 5, 30, -2]), [14, 7, 32, 0], type);
  assert.deepEqual(total('nines', [12, 5, 30]), [7, 0, 25]);
  for (const type of ['stableford', 'stroke', 'bestball', 'par']) assert.deepEqual(total(type, [12, 5, 30, -2]), [12, 5, 30, -2], type);
});

test('a handicap becomes shots on the tees', () => {
  // 12.4 x 130 / 113 is 14.27, and 71.2 - 72 takes 0.8 off: 13.47. On other tees 12.4 x 113 / 113 + 0 is 12.4
  assert.equal(fm.toShots({ handicap: 12.4, rating: 71.2, slope: 130, par: 72 }), 13);
  assert.equal(fm.toShots({ handicap: 12.4, rating: 72, slope: 113, par: 72 }), 12);
  assert.equal(fm.toShots({ handicap: 12.6 }), 13, 'no rating for the tees');
  assert.equal(fm.toShots({ handicap: 12.6, mode: 'overPar', rating: 60, slope: 150, par: 72 }), 13);
  assert.deepEqual([fm.toShots({ handicap: 80 }), fm.toShots({ handicap: -30 })], [54, -10]);
  assert.ok(Object.is(fm.toShots({ handicap: -0.4 }), 0));
  assert.deepEqual([null, undefined, NaN, '12', Infinity].map((handicap) => fm.toShots({ handicap })), Array(5).fill(null));
});

/* ------------------------------------------------------------------- names */

test('names are told apart, and stay short', () => {
  const headline = (names, type = 'match') => stands(type, ['3', '4'], { names }).headline;
  assert.equal(headline(['Bob', 'Bob']), 'Bob 1 up, 17 to play');
  assert.equal(stands('match', ['4', '3'], { names: ['Bob', 'Bob'] }).headline, 'Bob (2) 1 up, 17 to play');
  assert.equal(stands('stroke', ['4', '4', '5'], { names: ['Deleted player', 'Deleted player', 'Cat'] }).headline, 'Deleted player and Deleted player (2) level on 4');
  assert.equal(headline(['Christopher Montgomery', 'Bob']), 'Christopher 1 up, 17 to play');
  assert.deepEqual(fm.shortNames(['Christopher Montgomery', 'Christopher Smith', 'Bartholomew-James']), ['Christopher…', 'Christopher…', 'Bartholomew…']);
  assert.equal(headline(['Christopher Montgomery', 'Christopher Smith']), 'Christopher… 1 up, 17 to play');
  assert.doesNotThrow(() => stands('match', ['4', '4'], { names: [undefined, ' '] }));
});

/* ----------------------------------------------------------- readFormat */

test('readFormat keeps a good game, without anything else in it', () => {
  const read = (v, players = 4, holes = 18) => fm.readFormat(v, { players, holes });
  for (const { type, players, holes } of fm.FORMATS)
    for (const n of players) for (const h of holes) for (const pairs of [false, true]) {
      const format = fm.newFormat(type, { players: n, holes: h, pairs, nineIndex: h === 9 });
      assert.deepEqual(read(format, n, h), format, type);
      if (fm.hasShots(type)) assert.deepEqual(read({ ...format, shots: Array(n).fill(12), name: 'Ann' }, n, h), { ...format, shots: Array(n).fill(12) });
    }
  assert.ok(!('shots' in read({ ...fm.newFormat('bingo', { players: 4 }), shots: [1, 2, 3, 4] })));
  assert.ok(!('sides' in read({ type: 'skins', sides: [0, 0, 1, 1] })));
});

test('readFormat gives null for rubbish and never throws', () => {
  const wolf = fm.newFormat('wolf', { players: 4 });
  const mark = (type, v) => ({ type, marks: [v, ...Array(17).fill('')] });
  const rubbish = [
    null, undefined, 0, '', 'match', [], {}, true, { type: null }, { type: ['match'] }, { type: 'golf' }, { type: 'constructor' }, { type: 'nines' },
    { type: 'match' }, { type: 'match', sides: 'abcd' }, { type: 'match', sides: [0, 1] }, { type: 'match', sides: [0, 0, 0, 1] }, { type: 'match', sides: [0, 0, 2, 0] }, { type: 'match', sides: [null, null, 1, 1] },
    { type: 'stableford', sides: null }, { type: 'skins', shots: 5 }, { type: 'skins', shots: null }, { type: 'skins', shots: [1, 2, 3] }, { type: 'skins', shots: [1, 2, 3, 55] },
    { type: 'skins', shots: [1, 2, 3, -11] }, { type: 'skins', shots: [1, 2, 3, 1.5] }, { type: 'skins', shots: [1, 2, 3, '4'] }, { type: 'skins', shots: [1, 2, 3, NaN] },
    { type: 'wolf' }, { type: 'wolf', marks: 'x' }, { ...wolf, marks: wolf.marks.slice(1) }, { type: 'wolf', marks: Array(18) },
    ...['0', '4', 'xxx', 'x1', 'b', 1, null, {}].map((v) => mark('wolf', v)), ...['01', '0123', '014', 'x12', 12, null].map((v) => mark('bingo', v)),
  ];
  for (const v of rubbish) assert.equal(fm.readFormat(v, { players: 4, holes: 18 }), null, JSON.stringify(v));
  assert.equal(fm.readFormat(mark('wolf', '3'), { players: 3, holes: 18 }), null, 'a partner who is not there');
  assert.equal(fm.readFormat(mark('bingo', '013'), { players: 3, holes: 18 }), null);
});

/* -------------------------------------------------- every game, many cards */

function randomFrom(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const EVERY = fm.FORMATS.flatMap((f) => f.players.flatMap((players) => f.holes.flatMap((holes) => (fm.mayPair(f.type, players) ? [false, true] : [false]).map((pairs) => ({ type: f.type, players, holes, pairs })))));

function randomCard({ type, players, holes, pairs }, random, { missing = 0 } = {}) {
  const pick = (n) => Math.floor(random() * n);
  const index = range(holes).map((i) => (holes === 9 ? i * 2 + 1 : i + 1)).sort(() => random() - 0.5);
  const maybe = (v, none) => (random() < missing ? none : v);
  const format = fm.newFormat(type, { players, holes, pairs });
  if (format.sides) format.sides = [[0, 0, 1, 1], [0, 1, 0, 1], [1, 0, 0, 1]][pick(3)];
  if (fm.hasShots(type) && random() < 0.7) format.shots = range(players).map(() => pick(65) - 10);
  if (format.marks && type !== 'scramble') format.marks = format.marks.map((_, i) => maybe(type === 'bingo' ? range(3).map(() => pick(players)).join('') : ['x', ...range(players).filter((p) => p !== i % players).map(String)][pick(players)], ''));
  const card = {
    holes, first: 1, status: random() < 0.5 ? 'playing' : 'finished', hole: pick(holes), format,
    pars: range(holes).map(() => maybe(3 + pick(3), null)), strokeIndex: index.map((v) => maybe(v, null)),
    players: range(players).map((p) => ({ name: NAMES[p], strokes: range(holes).map(() => maybe(2 + pick(6), null)) })),
  };
  if (type === 'scramble') {
    // one score for a team, and whose shots on most holes
    const teams = fm.teamsOn(card);
    for (const team of teams) for (const p of team) card.players[p].strokes = card.players[team[0]].strokes;
    format.marks = format.marks.map((_, i) => joinParts(teams.map((team) => range(random() < 0.8 ? fm.teamStrokes(card, team, i) || 0 : 0).map(() => maybe(team[pick(team.length)], '-')).join(''))));
  }
  // who the wolf of the last two holes is follows from the scores: not their own partner
  if (type === 'wolf') for (const i of [holes - 2, holes - 1]) if (!fm.markOn(card, i) && format.marks[i]) format.marks[i] = 'x';
  return card;
}

test('every game with every number of players and holes, on random cards', () => {
  const random = randomFrom(20261223);
  for (const kind of EVERY)
    for (let n = 0; n < 40; n++) {
      const card = randomCard(kind, random, { missing: [0, 0.02, 0.3][n % 3] });
      const what = JSON.stringify(card);
      const before = structuredClone(card);
      assert.ok(fm.readFormat(card.format, kind), what);
      const s = fm.standing(card);
      fm.gaps(card);
      assert.deepEqual(card, before, 'the card is left alone');
      assert.deepEqual(Object.keys(s).sort(), ['counted', 'done', 'headline', 'holes', 'name', 'parts', 'result', 'rows', 'type', 'waiting']);
      assert.equal(s.counted, s.holes.filter(Boolean).length, what);
      assert.equal(s.holes.length, card.holes);
      assert.equal(s.headline === '', s.counted === 0, what);
      assert.equal(s.result, s.done ? s.headline : '', what);
      if (n % 3 === 0) assert.ok(s.done && !s.waiting, what);
      if (s.done) assert.equal(s.waiting, null);
      assert.deepEqual(s.rows.flatMap((r) => r.players).sort(), range(kind.players), what);
      assert.ok(!/undefined|NaN|null|\b1 (points|skins|holes|strokes)\b/.test(JSON.stringify([s.headline, s.rows, s.parts, texts(s).filter((t) => t !== null)])), what);
      for (const h of s.holes) if (h) assert.ok(h.points === null ? h.text : h.points.length === kind.players && h.points.every(Number.isInteger), what);
      const lead = s.rows.filter((r) => r.lead);
      assert.ok(lead.every((r) => r.score === s.rows[0].score) && s.rows.every((r) => r.lead || !lead.length || r.score !== lead[0].score), what);
      if (kind.type === 'nines') for (const h of s.holes) if (h) assert.equal(h.points.reduce((a, b) => a + b), 9);
      if (kind.type === 'bingo') for (const h of s.holes) if (h) assert.equal(h.points.reduce((a, b) => a + b), 3);
      if (kind.type === 'skins') {
        const over = Number(s.headline.match(/(\d+) (carried|left over)/)?.[1] || 0);
        assert.equal(s.rows.reduce((a, r) => a + (Number(r.score) || 0), over), s.counted, what);
      }
      if (kind.type === 'sixes' && s.done) assert.equal(s.rows.reduce((a, r) => a + parseFloat(r.score.replace(/^½/, '0.5').replace('½', '.5')), 0), 6, what);
    }
});

test('the order of the players makes no difference, except to wolf and sixes', () => {
  const random = randomFrom(7);
  for (const kind of EVERY.filter((k) => k.players > 1 && !['wolf', 'sixes'].includes(k.type)))
    for (let n = 0; n < 40; n++) {
      const card = randomCard(kind, random, { missing: n % 2 ? 0.02 : 0 });
      const order = range(kind.players).sort(() => random() - 0.5); // place p now holds the player from order[p]
      const move = (list) => order.map((p) => list[p]);
      const { sides, shots, marks, ...rest } = card.format;
      const other = {
        ...card, players: move(card.players),
        format: { ...rest, ...(sides ? { sides: move(sides) } : {}), ...(shots ? { shots: move(shots) } : {}), ...(marks ? { marks: marks.map((m) => [...m].map((c) => (/\d/.test(c) ? order.indexOf(Number(c)) : c)).join('')) } : {}) },
      };
      const seen = (c, place) => {
        const s = fm.standing(c);
        const who = (list) => list.map(place).sort().join('');
        return {
          done: s.done, counted: s.counted, waiting: s.waiting, rows: s.rows.map((r) => [who(r.players), r.score, r.detail, r.lead].join()).sort(),
          holes: s.holes.map((h) => h && [who(h.winners), h.points && range(kind.players).map((p) => `${place(p)}:${h.points[p]}`).sort().join()].join('|')),
        };
      };
      assert.deepEqual(seen(other, (p) => order[p]), seen(card, (p) => p), JSON.stringify({ card, order }));
    }
});

/* ---------------------------------------------------------- own points */

const usualText = (type) => fm.OUTCOMES[type].map((x) => x.value).join();
/** The first score of the holes: what each player got. */
const paid = (type, strokes, points, extra = {}) => stands(type, strokes, { ...extra, format: { ...extra.format, points } }).holes[0].points;

test('the games of points, and what they usually pay', () => {
  assert.deepEqual(Object.fromEntries(Object.keys(fm.OUTCOMES).map((type) => [type, usualText(type)])), {
    stableford: '5,4,3,2,1,0,0', nassau: '1,1,1', sixes: '1,0.5', highlow: '1,1', wolf: '2,3,4,1,8,2', nines: '5,3,1', bingo: '1,1,1', rabbit: '1,1', par: '1,0,-1',
  });
  assert.deepEqual(fm.FORMATS.filter((f) => !fm.hasPoints(f.type)).map((f) => f.type), ['match', 'skins', 'stroke', 'bestball', 'scramble', 'vegas']);
  assert.ok(![undefined, '', 'constructor', 'golf'].some(fm.hasPoints));
  for (const type of Object.keys(fm.OUTCOMES)) for (const x of fm.OUTCOMES[type]) assert.ok(x.label && x.low <= x.value && x.value <= x.high, type);
});

test('the usual Stableford points have no most, also with many shots, and a group’s own stop at an albatross', () => {
  for (let par = 3; par <= 6; par++) for (let net = -5; net <= 15; net++) {
    assert.equal(fm.stablefordPoints(net, par), Math.max(0, 2 + par - net));
    assert.equal(fm.stablefordPoints(net, par, { type: 'stableford' }), Math.max(0, 2 + par - net));
    assert.equal(fm.stablefordPoints(net, par, { type: 'stableford', points: '5,4,3,2,1,0,0' }), Math.max(0, 2 + par - net), 'the usual ones, written out');
  }
  const own = { type: 'stableford', points: '8,5,2,0,-1,-3,-4' };
  assert.deepEqual([-2, 0, 1, 2, 3, 4, 5, 6, 7, 12].map((net) => fm.stablefordPoints(net, 4, own)), [8, 8, 8, 5, 2, 0, -1, -3, -4, -4]);
});

test('own points: readFormat keeps good ones, and plays for the usual ones when they are not right', () => {
  const read = (type, points, players = 4) => fm.readFormat({ ...fm.newFormat(type, { players }), points }, { players, holes: 18 });
  for (const [type, points, players] of [['wolf', '2,3,6,1,12,2'], ['stableford', '8,5,2,0,-1,-3,-99'], ['sixes', '2,1.5'], ['nines', '6,3,0', 3], ['bingo', '1,2,3'], ['highlow', '2,1'], ['nassau', '1,1,2'], ['rabbit', '0,99'], ['par', '2,0,-2']]) {
    assert.equal(read(type, points, players).points, points, type);
    assert.deepEqual(fm.readFormat(fm.newFormat(type, { players: players || 4, points }), { players: players || 4, holes: 18 }), read(type, points, players), type);
    assert.equal(fm.writePoints(type, Object.values(fm.pointsOf({ type, points }))), points);
  }
  const bad = [undefined, null, 5, {}, [], [2, 3, 4, 1, 8, 2], '', 'x', '2,3,4,1,8', '2,3,6,1,8,2,2', '2,3,-1,1,8,2', '2,3,100,1,8,2', '2,3,4.5,1,8,2', '2,3,04,1,8,2', '2,3, 5,1,8,2', '2,3,1e1,1,8,2', '2,3,,1,8,2', '2,3,NaN,1,8,2', '2,3,-0,1,8,2', '2,3,4,1,8,2'];
  for (const points of bad) {
    assert.deepEqual(read('wolf', points), fm.newFormat('wolf', { players: 4 }), JSON.stringify(points));
    assert.deepEqual(fm.pointsOf({ type: 'wolf', points }), { pair: 2, againstPair: 3, alone: 4, againstAlone: 1, blind: 8, againstBlind: 2 });
  }
  assert.ok(!('points' in read('match', '1,1')) && !('points' in read('vegas', '1')));
  assert.ok(!('points' in fm.newFormat('match', { players: 2, points: '1' })));
});

test('own points: every game pays them', () => {
  const four = ['3', '4', '5', '6'];
  assert.deepEqual(paid('stableford', four, '9,6,4,2,0,-2,-5'), [4, 2, 0, -2]);
  assert.deepEqual(paid('par', ['3', '4', '6'], '3,1,-2'), [3, 1, -2]);
  const wolf = (mark, scores) => paid('wolf', scores, '10,20,30,40,50,60', { format: { marks: [mark, ...Array(17).fill('')] } });
  assert.deepEqual(wolf('1', four), [10, 10, 0, 0]);
  assert.deepEqual(wolf('1', ['5', '5', '4', '6']), [0, 0, 20, 20]);
  assert.deepEqual([wolf('x', four), wolf('x', ['6', '5', '4', '6'])], [[30, 0, 0, 0], [0, 40, 40, 40]]);
  assert.deepEqual([wolf('xx', four), wolf('xx', ['6', '5', '4', '6'])], [[50, 0, 0, 0], [0, 60, 60, 60]]);
  assert.deepEqual(wolf('x', ['4', '4', '5', '5']), [0, 0, 0, 0]);
  assert.deepEqual(paid('highlow', ['4', '6', '5', '5'], '3,2'), [3, 3, 2, 2]);
  assert.deepEqual(paid('bingo', ['4', '4', '4'], '1,2,5', { format: { marks: ['010', ...Array(17).fill('')] } }), [6, 2, 0]);
  assert.deepEqual([['4', '5', '6'], ['4', '4', '6'], ['4', '5', '5'], ['4', '4', '4']].map((s) => paid('nines', s, '6,3,0').map(fm.number)), [['6', '3', '0'], ['4½', '4½', '0'], ['6', '1½', '1½'], ['3', '3', '3']]);
});

test('own points: thirds add up to whole points again', () => {
  const s = stands('nines', ['444 4', '444 5', '444 6'], { format: { points: '5,2,1' } });
  assert.deepEqual(s.holes.slice(0, 4).map((h) => h.points.map(fm.number).join()), ['2⅔,2⅔,2⅔', '2⅔,2⅔,2⅔', '2⅔,2⅔,2⅔', '5,2,1']);
  assert.deepEqual(s.rows.map((r) => r.score), ['13', '10', '9']);
  assert.equal(s.headline, 'Ann leads by 3 points');
  assert.deepEqual([0, 0.5, 1 / 3, 2.5, -1, -0.5, -2.5, 12].map(fm.number), ['0', '½', '⅓', '2½', '−1', '−½', '−2½', '12']);
});

test('own points: matches and the rabbit', () => {
  const nassau = (points) => stands('nassau', ['3' + '4'.repeat(17), '4'.repeat(9) + '33' + '4'.repeat(7)], { format: { points } });
  assert.equal(nassau(undefined).result, 'Bob won 2–1');
  assert.equal(nassau('5,1,2').result, 'Ann won 5–3');
  assert.equal(nassau('3,1,2').result, 'Tied 3–3');
  assert.equal(nassau('0,0,0').result, 'Nobody won a point');

  const sixes = stands('sixes', ['3' + '4'.repeat(17), '4'.repeat(18), '4'.repeat(18), '4'.repeat(18)], { format: { points: '3,1.5' } });
  assert.deepEqual(scoresOf(sixes), [['0', '6', true], ['1', '6', true], ['2', '3', false], ['3', '3', false]]);

  const rabbit = (points, done = 18) => stands('rabbit', [('3' + '4'.repeat(17)).slice(0, done), ('4'.repeat(10) + '3' + '4'.repeat(7)).slice(0, done)], { format: { points } });
  assert.equal(rabbit('2,5').result, 'Bob won with 5 points');
  assert.equal(rabbit('2,5', 10).headline, 'Ann has the rabbit and 2 points');
  assert.equal(rabbit('2,5', 12).headline, 'Bob has the rabbit, Ann has 2 points');
  assert.equal(rabbit('0,5', 12).headline, 'Bob has the rabbit');
  assert.equal(rabbit('0,0').result, 'Nobody won a point');
});

test('own points: a side that wins a hole of wolf for nothing still won it', () => {
  const s = stands('wolf', ['6', '4', '4', '5'], { format: { points: '2,3,4,0,8,2', marks: ['x', ...Array(17).fill('')] } });
  assert.deepEqual(s.holes[0].winners, [1, 2, 3]);
  assert.deepEqual(s.holes[0].points, [0, 0, 0, 0]);
});

test('own points against par are told as points', () => {
  const at = (...a) => stands('par', a, { format: { points: '3,1,-1' } });
  assert.equal(at('34').headline, '4 points after 2 holes');
  assert.equal(at('34', '44').headline, 'Ann leads by 2 points');
  assert.deepEqual(at('34', '55').rows.map((r) => r.score), ['+4', '−2']);
});

test('what a group changed, in words', () => {
  assert.equal(fm.ownPointsLine({ type: 'wolf', points: '3,3,4,1,12,2' }), 'Wolf and partner win 3 each, Blind wolf wins 12');
  assert.equal(fm.ownPointsLine({ type: 'par', points: '1,0,-2' }), 'Over par −2');
  assert.equal(fm.ownPointsLine({ type: 'wolf' }), '');
  assert.equal(fm.ownPointsLine({ type: 'match' }), '');
});
