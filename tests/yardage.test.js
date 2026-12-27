import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toMetres, fromMetres, validUnit, normalizeClub, sortClubs, readClubs, clubChanges, fullGaps, playsLike, shotsFor, carryFrom, withCarry,
  CLUB_NAMES, STARTER_SET, RULES_CLUBS, MAX_DISTANCE,
} from '../js/yardage.js';

const club = (id, name, half, threeQuarter, full, notes = '', extra = {}) => ({ id, name, notes, miss: '', loft: null, half, threeQuarter, full, total: null, ...extra });
const BAG = [club('pw', 'Pitching wedge', 60, 85, 110), club('d', 'Driver', null, null, 210), club('7', '7 iron', 80, 115, 140), club('8', '8 iron', null, null, 137)];

test('every whole yard survives being kept in metres', () => {
  for (let n = 1; n <= MAX_DISTANCE; n++) assert.equal(fromMetres(toMetres(n, 'yd'), 'yd'), n);
  assert.equal(toMetres(150, 'm'), 150);
  assert.equal(fromMetres(100, 'yd'), 109);
  assert.deepEqual([validUnit('m'), validUnit('yd'), validUnit('feet'), validUnit(undefined)], ['m', 'yd', null, null]);
});

test('clubs run longest first, and those without distances keep their usual order', () => {
  const blank = [club('x', 'Chipper', null, null, null), club('l', 'Lob wedge', null, null, null), club('3', '3 wood', null, null, null)];
  assert.deepEqual(sortClubs([...blank, ...BAG]).map((c) => c.id), ['d', '7', '8', 'pw', '3', 'l', 'x']);
});

test('the starter set is made of known clubs and leaves room for a putter', () => {
  assert.ok(STARTER_SET.every((n) => CLUB_NAMES.includes(n)));
  assert.equal(STARTER_SET.length, RULES_CLUBS);
});

test('saved clubs are tidied, and anything that is not a club is dropped', () => {
  assert.deepEqual(normalizeClub({ id: 'a/b', name: '  7   iron ', full: 140, half: 'x', threeQuarter: 9999 }), club('a_b', '7 iron', null, null, 140));
  assert.equal(normalizeClub({ id: 'a', name: ' ' }), null);
  assert.equal(normalizeClub(null), null);
});

test('the editor accepts blanks and turns yards into metres', () => {
  const { clubs, error } = readClubs([{ id: 'a', name: ' 7  iron', notes: '', half: '', threeQuarter: '120', full: '150' }], 'yd');
  assert.equal(error, undefined);
  assert.deepEqual(clubs, [club('a', '7 iron', null, 109.73, 137.16)]);
});

test('an untouched distance keeps its saved value in the other unit', () => {
  const saved = [club('a', '7 iron', null, null, 140)];
  assert.equal(readClubs([{ id: 'a', name: '7 iron', full: '153' }], 'yd', saved).clubs[0].full, 140);
  assert.equal(readClubs([{ id: 'a', name: '7 iron', full: '154' }], 'yd', saved).clubs[0].full, 140.82);
});

test('loft is optional, can be fractional, and is saved independently of distance units', () => {
  const row = { id: 'd', name: 'Driver' };
  const { clubs } = readClubs([{ ...row, loft: '10.5' }], 'yd');
  assert.equal(clubs[0].loft, 10.5);
  assert.equal(normalizeClub(clubs[0]).loft, 10.5);
  assert.equal(normalizeClub({ ...row, loft: '10.5' }).loft, null);
  assert.equal(readClubs([{ ...row, loft: '0' }], 'm').clubs[0].loft, 0);
  for (const loft of ['-1', '90.1', 'x']) assert.equal(readClubs([{ ...row, loft }], 'm').field, 'loft');
  const cleared = readClubs([{ ...row, loft: '' }], 'm').clubs;
  assert.equal(cleared[0].loft, null);
  assert.deepEqual(clubChanges(clubs, cleared).set, cleared);
  assert.deepEqual(clubChanges(cleared, clubs).set, clubs);
});

test('the editor names the club that needs fixing', () => {
  const read = (...rows) => readClubs(rows.map((r, i) => ({ id: String(i), name: '7 iron', ...r })), 'm');
  assert.match(read({ name: ' ' }).error, /name/);
  assert.match(read({}, { name: '7 IRON' }).error, /twice/);
  assert.equal(read({}, { name: '7 IRON' }).row, 1);
  for (const full of ['0', '-5', '12.5', 'abc', '401']) assert.match(read({ full }).error, /whole numbers/);
  assert.match(read({ half: '90', full: '80' }).error, /full swing is shorter than the 50% swing/);
  assert.equal(read({ half: '80', threeQuarter: '80' }).error, undefined);
});

test('total distance and usual miss are kept, checked and counted as changes', () => {
  const row = { id: 'd', name: 'Driver', full: '210', total: '230', miss: 'shortRight' };
  const { clubs } = readClubs([row], 'm');
  assert.deepEqual(clubs, [club('d', 'Driver', null, null, 210, '', { total: 230, miss: 'shortRight' })]);
  assert.match(readClubs([{ ...row, total: '200' }], 'm').error, /total distance is shorter/);
  assert.equal(readClubs([{ ...row, miss: 'toString' }], 'm').clubs[0].miss, '');
  assert.equal(normalizeClub({ ...clubs[0], miss: 'constructor' }).miss, '');
  assert.deepEqual(normalizeClub(clubs[0]), clubs[0]);
  assert.equal(clubChanges(clubs, [{ ...clubs[0], miss: '' }]).set.length, 1);
  assert.equal(clubChanges(clubs, [{ ...clubs[0], total: 231 }]).set.length, 1);
});

test('the usual carry is the average, without the mishits', () => {
  assert.equal(carryFrom([140, 138]), null);
  assert.deepEqual(carryFrom([140, 138, 142]), { carry: 140, low: 138, high: 142, used: [true, true, true] });
  assert.deepEqual(carryFrom([140, 138, 60, 142, 140]), { carry: 140, low: 138, high: 142, used: [true, true, false, true, true] });
  assert.ok(carryFrom([140, 60, 141, 142]).used.every(Boolean), 'four shots are too few to call one a mishit');
  assert.ok(carryFrom([50, 80, 110, 150, 200]).used.every(Boolean), 'scattered shots all count');
});

test('a calculated carry must fit with the club\'s other distances', () => {
  const seven = club('7', '7 iron', 80, 115, 140, '', { total: 150 });
  assert.equal(withCarry(seven, 'full', 145).club.full, 145);
  assert.match(withCarry(seven, 'full', 100).error, /7 iron: the full swing is shorter/);
  assert.match(withCarry(seven, 'full', 160).error, /total distance is shorter/);
  assert.match(withCarry(seven, 'half', 120).error, /75% swing is shorter/);
  assert.equal(seven.full, 140);
});

test('only what changed is written', () => {
  const after = [{ ...BAG[0], full: 112 }, BAG[1], club('n', '5 wood', null, null, 190)];
  const { set, remove } = clubChanges(BAG, after);
  assert.deepEqual(set.map((c) => c.id), ['pw', 'n']);
  assert.deepEqual(remove, ['7', '8']);
  assert.deepEqual(clubChanges(BAG, BAG), { set: [], remove: [] });
});

test('gaps are between neighbouring full swings', () => {
  const gaps = fullGaps([...BAG, club('n', 'Chipper', 20, null, null)]);
  assert.deepEqual(gaps.map((g) => [g.from.id, g.to.id, g.gap, g.kind]), [['d', '7', 70, 'big'], ['7', '8', 3, 'small'], ['8', 'pw', 27, 'big']]);
  assert.equal(fullGaps([club('a', 'A', null, null, 120), club('b', 'B', null, null, 100)])[0].kind, 'even');
  assert.deepEqual(fullGaps([BAG[0]]), []);
});

test('wind and height change what a shot plays like', () => {
  assert.equal(playsLike(150), 150);
  assert.equal(Math.round(playsLike(150, { wind: 'into2' })), 168);
  assert.equal(Math.round(playsLike(150, { wind: 'help2' })), 141);
  assert.equal(playsLike(150, { rise: 10 }), 160);
  assert.equal(playsLike(150, { rise: -10 }), 140);
  assert.equal(playsLike(5, { rise: -20 }), 1);
});

test('the closest shot comes first, and a fuller swing wins a tie', () => {
  assert.deepEqual(shotsFor(BAG, 112).slice(0, 3).map((s) => [s.club.id, s.swing.key, s.diff]), [['pw', 'full', -2], ['7', 'threeQuarter', 3], ['8', 'full', 25]]);
  const tie = [club('a', 'A', 100, null, null), club('b', 'B', null, null, 100)];
  assert.equal(shotsFor(tie, 100)[0].club.id, 'b');
  assert.deepEqual(shotsFor([], 100), []);
});
