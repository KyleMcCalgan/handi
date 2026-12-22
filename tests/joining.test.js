// Joining scorecards (js/joining.js, js/codes.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as jn from '../js/joining.js';
import { newCode } from '../js/codes.js';
import { newCard, playerRound, setSave } from '../js/live.js';

const PARS = [4, 5, 3, 4, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 4, 5];
const card = () => {
  const c = newCard({
    ownerUid: 'u1', course: { id: 'c', name: 'Course' }, libraryCard: { pars: PARS }, date: '2026-12-22', startedAt: 1, device: 'd',
    players: [{ name: 'Una', teeId: 'white', teeName: 'White' }, { name: 'Dave', teeId: 'red', teeName: 'Red', friend: 'u8' }, { name: 'Sam', teeId: 'white', teeName: 'White' }],
  });
  c.players[1].strokes = PARS.map((p) => p + 1);
  c.players[2].strokes = PARS.map((p, i) => (i < 5 ? p : null));
  return c;
};

test('a code is read from what was typed or from a whole link', () => {
  for (const text of ['ABCD2345', ' abcd 2345 ', 'abcd-2345', 'https://x.test/handi/#join/ABCD2345', 'Join: https://x.test/handi/#join/abcd2345 ']) assert.equal(jn.readCode(text), 'ABCD2345', text);
  for (const text of ['', null, 'ABCD234', 'ABCD23456', 'https://x.test/handi/']) assert.equal(jn.readCode(text), '');
  assert.match(newCode(), /^[A-HJ-NP-Z2-9]{8}$/);
  assert.equal(jn.codeText('ABCD2345'), 'ABCD 2345');
  assert.equal(jn.readCode(jn.joinLink({ origin: 'https://x.test', pathname: '/handi/' }, 'ABCD2345')), 'ABCD2345');
});

test('the address on the picture is short enough to type', () => {
  for (const pathname of ['/handi/', '/handi/index.html']) assert.equal(jn.siteText({ host: 'x.github.io', pathname }), 'x.github.io/handi');
});

test('a score is offered once the card is finished, and only when there is a round in it', () => {
  const c = card();
  assert.equal(jn.offerFor(c, 1), 'wait');
  const done = { ...c, status: 'finished' };
  assert.deepEqual([0, 1, 2, 3].map((p) => jn.offerFor(done, p)), ['none', 'add', 'none', 'none']);
  assert.equal(jn.offerFor(setSave(done, 1, 'none'), 1), 'add', 'a full round cannot be left out by the owner');
  assert.equal(jn.offerFor({ ...done, pars: PARS.map((p, i) => (i ? p : null)) }, 1), 'none', 'a par is missing');
});

test('a player\'s round has their own score and tees, and an id that comes from the card', () => {
  const round = playerRound('abc', card(), 1, { ratingSet: 'women', rating: null });
  assert.deepEqual([round.id, round.scorecardId, round.score, round.par, round.teeId, round.ratingSet, round.qualifying], ['sc-abc', 'abc', 90, 72, 'red', 'women', true]);
});

test('the players nobody has claimed can be chosen, never the owner', () => {
  assert.deepEqual(jn.freePlayers(['Una', 'Dave', 'Sam'], [1]), [{ player: 2, name: 'Sam' }]);
  assert.deepEqual(jn.freePlayers(['Una'], []), []);
});

test('the owner sees who joined, who was invited and who only looks', () => {
  const { players, lookers } = jn.whoIsOn(card(), [{ player: 1, uid: 'u8' }, { player: 2, uid: 'u9' }], [{ uid: 'u9', name: 'Samuel', player: 2 }, { uid: 'u5', name: 'Eve', player: 0 }]);
  assert.deepEqual(players.map((x) => [x.name, x.state, x.as]), [['Dave', 'invited', ''], ['Sam', 'joined', 'Samuel']]);
  assert.deepEqual(lookers.map((x) => x.name), ['Eve']);
});

test('friends you played with lately come first, and requests are left out', () => {
  const f = (name, status = 'friend') => ({ uid: name, name, status });
  assert.deepEqual(jn.friendsFirst([f('Zed'), f('Bob'), f('Ann'), f('Kim', 'incoming')], ['zed', 'Dave']).map((x) => x.name), ['Zed', 'Ann', 'Bob']);
});
