import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GONE } from '../js/live.js';
import { newFormat } from '../js/formats.js';
import { accountsOn, toAsk, meetingOf, versusAll, mostOften, standouts } from '../js/versus.js';
import { createClaims, due } from '../js/versus-claims.js';

const NAMES = ['Kyle', 'Jamie', 'Ann', 'Bob'];
/** '444 5-4' is a score per hole, '-' for none; the rest is empty. One text of nine holes is played twice with `twice`. */
const twice = (s) => s + s;
const holesOf = (s, n) => {
  const list = [...s.replaceAll(' ', '')].map((c) => (c === '-' ? null : Number(c)));
  return [...list, ...Array(n - list.length).fill(null)];
};
let made = 0;
const card = (strokes, { holes = 18, type = '', format = {}, ...extra } = {}) => ({
  id: 'c' + ++made, ownerUid: 'kyle', courseName: 'Links', date: '2026-12-20', startedAt: 1, status: 'finished', holes, first: 1, hole: 0,
  pars: Array(holes).fill(4), strokeIndex: Array.from({ length: holes }, (_, i) => i + 1),
  players: strokes.map((s, p) => ({ name: NAMES[p], strokes: holesOf(s, holes) })),
  ...(type ? { format: { ...newFormat(type, { players: strokes.length, holes }), ...format } } : {}), ...extra,
});
const FOURS = twice('444444444');
const FIVES = twice('555555555');
const jamie = { 1: 'jamie' };
const against = (cards, me = 'kyle', claims = () => jamie, them = 'jamie') => versusAll(cards, me, claims).get(them);

/* ---------------------------------------------------------------- one card */

test('a person is the account of a place, never a name', () => {
  const own = card([FOURS, FIVES, FIVES]);
  assert.deepEqual(accountsOn(own, 'kyle', { 1: 'jamie' }), ['kyle', 'jamie', '']);
  assert.deepEqual(accountsOn(own, 'kyle', undefined), ['kyle', '', '']);
  const joined = { ...own, entry: { ownerUid: 'kyle', player: 1, joined: true } };
  assert.deepEqual(accountsOn(joined, 'jamie', undefined), ['kyle', 'jamie', ''], 'the scorer and yourself are known without asking');
  assert.equal(versusAll([own], 'kyle', () => undefined).size, 0, 'Jamie on the card is just a name');
});

test('only a finished card with somebody else on it has to be asked about', () => {
  const joined = (player, strokes = [FOURS, FIVES], more = {}) => ({ ...card(strokes), entry: { ownerUid: 'x', player, joined: true, ...more } });
  assert.deepEqual(toAsk(card([FOURS, FIVES])).open, [1]);
  assert.equal(toAsk(card([FOURS])), null);
  assert.equal(toAsk(card([FOURS, FIVES], { status: 'playing' })), null);
  assert.equal(toAsk(joined(1)), null, 'the two of you are known');
  assert.deepEqual(toAsk(joined(1, [FOURS, FIVES, FIVES])).open, [2]);
  assert.equal(toAsk(joined(0)), null, 'somebody who only looked did not play');
  assert.equal(toAsk(joined(1, [FOURS, FIVES, FIVES], { joined: false })), null, 'an invite that was not opened');
  const gone = card([FOURS, FIVES]);
  gone.players[1].name = GONE;
  assert.equal(toAsk(gone), null);
});

test('as the scorer and as a player who joined, the same round is told from each side', () => {
  const c = card([FOURS, twice('444444455')]);
  const mine = against([c]).record;
  assert.deepEqual([mine.strokes.won, mine.strokes.average.diff, mine.holes], [1, -4, { rounds: 1, won: 4, lost: 0, level: 14 }]);
  const theirs = against([{ ...c, entry: { ownerUid: 'kyle', player: 1, joined: true } }], 'jamie', () => undefined, 'kyle').record;
  assert.deepEqual([theirs.strokes.lost, theirs.strokes.average.diff, theirs.holes], [1, 4, { rounds: 1, won: 0, lost: 4, level: 14 }]);
});

test('nothing from a round in progress, a looker or a deleted player', () => {
  assert.equal(against([card([FOURS, FIVES], { status: 'playing' })]), undefined);
  assert.equal(versusAll([{ ...card([FOURS, FIVES]), entry: { ownerUid: 'kyle', player: 0, joined: true } }], 'me', () => jamie).size, 0);
  const gone = card([FOURS, FIVES]);
  gone.players[1].name = GONE;
  assert.equal(against([gone]), undefined, 'also when the device still knows whose place it was');
  assert.equal(against([card([FOURS, ''])]), undefined, 'somebody without a single score did not play');
});

test('strokes need a full 18, or the same full nine, from both', () => {
  const strokes = (a, b, more) => meetingOf(card([a, b], more), 0, 1).strokes;
  assert.deepEqual(strokes(FOURS, FIVES), { holes: 18, part: '', mine: 72, theirs: 90, diff: -18 });
  assert.deepEqual(strokes(FOURS, '555555555'), { holes: 9, part: 'front', mine: 36, theirs: 45, diff: -9 });
  assert.deepEqual(strokes('---------444444444', FIVES), { holes: 9, part: 'back', mine: 36, theirs: 45, diff: -9 });
  assert.deepEqual(strokes('444444444', '555555555', { holes: 9 }), { holes: 9, part: '', mine: 36, theirs: 45, diff: -9 });
  assert.equal(strokes('444444444', '---------555555555'), null, 'different nines');
  assert.equal(strokes('444444444444', '555-55555555'), null);
  assert.deepEqual(meetingOf(card(['4444', '55-4']), 0, 1).holes, { won: 2, lost: 0, level: 1 }, 'holes count where both have a score');
});

test('net takes off the shots of the game on the card, and only over 18', () => {
  const net = (extra, a = FOURS) => meetingOf(card([a, FIVES], extra), 0, 1).net;
  assert.deepEqual(net({ type: 'match', format: { shots: [2, 20] } }), { diff: 0 });
  assert.deepEqual(net({ type: 'match', format: { shots: [2, 30] } }), { diff: 10 });
  assert.equal(net({ type: 'match' }), null);
  assert.equal(net({ type: 'match', format: { shots: [2, 20] } }, '444444444'), null);
  const c = card([FOURS, FIVES]);
  c.players.forEach((x) => Object.assign(x, { handicap: 10, mode: 'differential' }));
  assert.equal(meetingOf(c, 0, 1).net, null, 'a handicap alone does not say what it is worth on those tees');
});

/* ------------------------------------------------------------------- games */

const game = (type, strokes, p, q, more) => {
  const g = meetingOf(card(strokes, { type, ...more }), p, q).game;
  return g && [g.result, g.together];
};

test('a game between two: won, lost, halved, and nothing until it is decided', () => {
  assert.deepEqual(game('match', [FOURS, FIVES], 0, 1), ['won', false]);
  assert.deepEqual(game('match', [FOURS, FIVES], 1, 0), ['lost', false]);
  assert.deepEqual(game('match', [FOURS, FOURS], 0, 1), ['level', false]);
  assert.equal(game('match', ['444', '555'], 0, 1), null);
  assert.deepEqual(game('match', ['4444444444', '5555555555'], 0, 1), ['won', false], 'decided on the tenth, though nobody finished');
  assert.equal(meetingOf(card([FOURS, FIVES]), 0, 1).game, null);
});

test('in pairs the other side are the opponents, and your partner is not', () => {
  const four = [FOURS, FIVES, FIVES, FIVES];
  assert.deepEqual([1, 2, 3].map((q) => game('match', four, 0, q)), [['won', true], ['won', false], ['won', false]]);
  assert.deepEqual([0, 1, 3].map((q) => game('match', four, 2, q)), [['lost', false], ['lost', false], ['lost', true]]);
  assert.deepEqual(game('match', [FOURS, FOURS, FOURS, FOURS], 0, 1), ['level', true]);
  const { record } = against([card(four, { type: 'bestball' })]);
  assert.deepEqual([record.games.rounds, record.together.won, record.strokes.won], [0, 1, 1], 'strokes still compare partners');
});

test('among three or four, whoever stands higher did better, and equal is halved', () => {
  const three = [twice('444444445'), FOURS, FIVES];
  assert.deepEqual([game('stroke', three, 0, 1), game('stroke', three, 0, 2), game('stroke', three, 2, 0)], [['lost', false], ['won', false], ['lost', false]]);
  assert.deepEqual(game('skins', [FOURS, FIVES, FIVES], 1, 2), ['level', false], 'both without a skin');
  assert.deepEqual(game('sixes', [FOURS, FIVES, FIVES, FIVES], 0, 3), ['won', false], 'partners change, so everybody is alone');
});

test('a game that cannot be worked out is no game', () => {
  assert.equal(game('match', [FOURS, FIVES], 0, 1, { format: { shots: [0, 4] }, strokeIndex: Array(18).fill(null) }), null);
  const broken = card([FOURS, FIVES], { type: 'match' });
  broken.format.type = 'golf';
  assert.equal(meetingOf(broken, 0, 1).game, null);
});

/* ------------------------------------------------------------- all of them */

test('the record: averages of 18 and of nines are never mixed, the run and the biggest win', () => {
  const at = (date, strokes, more) => card(strokes, { date, ...more });
  const { meetings, record } = against([
    at('2026-10-01', [FIVES, FOURS]),
    at('2026-12-01', [FOURS, twice('444444445')]),
    at('2026-11-01', [FOURS, twice('444444455')]),
    at('2026-11-15', ['444444444', '555555555'], { holes: 9 }),
  ]);
  assert.deepEqual(meetings.map((m) => m.date), ['2026-12-01', '2026-11-15', '2026-11-01', '2026-10-01']);
  const { strokes: s } = record;
  assert.deepEqual([record.rounds, record.last, s.won, s.lost, s.level, s.run], [4, '2026-12-01', 3, 1, 0, { result: 'won', rounds: 3 }]);
  assert.deepEqual(s.average, { diff: 4, holes: 18, rounds: 3 }); // 18 worse, 4 and 2 better
  assert.equal(s.best.date, '2026-11-15');
  const nine = against([card(['444444444', '444444446'], { holes: 9 })]).record.strokes;
  assert.deepEqual(nine.average, { diff: -2, holes: 9, rounds: 1 });
  const lost = against([card([FIVES, FOURS])]).record.strokes;
  assert.equal(lost.best, null, 'a lost round is no biggest win');
});

test('games by type, the most played first', () => {
  const { games } = against([card([FOURS, FIVES], { type: 'skins' }), card([FOURS, FIVES], { type: 'match' }), card([FIVES, FOURS], { type: 'match' })]).record;
  assert.deepEqual(games.types.map((t) => [t.name, t.won, t.lost]), [['Matchplay', 1, 1], ['Skins', 1, 0]]);
});

test('what stands out needs two friends and three rounds', () => {
  const friend = (name, won, lost) => ({ name, record: { rounds: won + lost, last: '2026-12-01', strokes: { rounds: won + lost, won, lost, level: 0 } } });
  const names = (list) => Object.values(standouts(list)).map((x) => x?.name ?? null);
  assert.deepEqual(names([friend('A', 5, 0)]), [null, null, null]);
  assert.deepEqual(names([friend('A', 2, 0), friend('B', 0, 2)]), [null, null, null]);
  assert.deepEqual(names([friend('A', 1, 3), friend('B', 3, 0), friend('C', 1, 0)]), ['A', 'A', 'B']);
  assert.deepEqual(names([friend('A', 3, 0), friend('B', 3, 0)]), [null, null, 'A'], 'nobody is tough who never won');
  assert.deepEqual(mostOften([friend('B', 1, 0), friend('A', 1, 0), friend('C', 1, 1)]).map((x) => x.name), ['C', 'A', 'B']);
});

/* ------------------------------------------------------------------ asking */

const DAY = 864e5;
const NOON = Date.parse('2026-12-20T12:00:00Z');
const settle = () => new Promise((r) => setTimeout(r, 0));

function asker({ kept = {}, answer = () => jamie } = {}) {
  const x = { asked: [], stored: { ...kept }, status: 'online', open: true, changes: 0, now: NOON };
  x.claims = createClaims({
    ask: async (id) => (x.asked.push(id), answer(id)),
    load: async (key) => x.stored[key] ?? null,
    save: async (key, value) => void (x.stored[key] = structuredClone(value)),
    status: () => x.status,
    open: () => x.open,
    changed: () => x.changes++,
  }, () => x.now);
  /** Draws, as the page does, until nothing more happens. */
  x.draw = async (list) => {
    for (let i = 0; i < 4; i++) {
      x.claims.look(list);
      await settle();
    }
  };
  x.claims.start('kyle');
  return x;
}
const wanted = (id, open = [1], date = '2026-12-20') => ({ id, date, open });

test('a card is asked about once, and then the device knows', async () => {
  const x = asker();
  await x.draw([wanted('a'), wanted('b')]);
  assert.deepEqual(x.asked, ['a', 'b']);
  assert.deepEqual(x.claims.of('a'), jamie);
  assert.deepEqual(x.claims.state([wanted('a')]), { loading: false, unknown: 0 });
  const again = asker({ kept: x.stored });
  await again.draw([wanted('a'), wanted('b')]);
  assert.deepEqual(again.asked, []);
  assert.deepEqual(again.claims.of('b'), jamie);
  again.claims.start('ann');
  await again.draw([]);
  assert.equal(again.claims.of('a'), undefined, 'what is kept belongs to one account');
});

test('at most four at once, and nothing once the page is closed', async () => {
  const answers = [];
  const x = asker({ answer: () => new Promise((r) => answers.push(r)) });
  const list = Array.from({ length: 9 }, (_, i) => wanted('c' + i));
  await x.draw(list);
  assert.equal(x.asked.length, 4);
  assert.equal(x.claims.state(list).loading, true);
  answers[0](jamie);
  await settle();
  assert.equal(x.asked.length, 5);
  x.open = false;
  answers.forEach((r) => r(jamie));
  await settle();
  assert.equal(x.asked.length, 5);
  assert.equal(Object.keys(x.stored['versus:kyle'].cards).length, 5, 'what was learned is kept');
  assert.equal(x.claims.state(list).loading, false);
});

test('offline it works from what is kept, and asks when there is signal', async () => {
  const x = asker({ kept: { 'versus:kyle': { cards: { a: { at: NOON, places: jamie } } } } });
  x.status = 'offline';
  await x.draw([wanted('a'), wanted('b')]);
  assert.deepEqual([x.asked, x.claims.of('a'), x.claims.state([wanted('a'), wanted('b')])], [[], jamie, { loading: false, unknown: 1 }]);
  x.status = 'online';
  await x.draw([wanted('a'), wanted('b')]);
  assert.deepEqual(x.asked, ['b']);
});

test('without an answer it stops, and tries again a minute later; a refusal is not asked again', async () => {
  let code = 'unavailable';
  const x = asker({ answer: () => Promise.reject(Object.assign(new Error('no'), { code })) });
  const list = Array.from({ length: 9 }, (_, i) => wanted('c' + i));
  await x.draw(list);
  assert.equal(x.asked.length, 4, 'the rest would only wait for the same');
  assert.deepEqual(x.claims.state(list), { loading: false, unknown: 9 });
  assert.equal(x.stored['versus:kyle'], undefined);
  x.now += 61000;
  code = 'permission-denied';
  await x.draw([wanted('c0')]);
  x.now += DAY;
  await x.draw([wanted('c0')]);
  assert.equal(x.asked.length, 5);
});

test('signing out in the middle: the late answer is neither shown nor kept', async () => {
  let answer;
  const x = asker({ answer: () => new Promise((r) => (answer = r)) });
  await x.draw([wanted('a')]);
  x.claims.stop();
  const { changes } = x;
  answer(jamie);
  await settle();
  assert.deepEqual([x.claims.of('a'), x.stored, x.changes], [undefined, {}, changes]);
  x.claims.look([wanted('a')]);
  await settle();
  assert.equal(x.asked.length, 1, 'nobody is signed in');
});

test('a player can still join later: often asked on the day, hardly ever after two weeks, and never once it is final', () => {
  const kept = (after, places = {}) => ({ at: NOON + after, places });
  const c = wanted('a', [1, 2]);
  const both = { 1: 'jamie', 2: 'ann' };
  assert.equal(due(undefined, c, NOON), true);
  assert.deepEqual([due(kept(0), c, NOON + 60000), due(kept(0), c, NOON + 11 * 60000)], [false, true]);
  assert.deepEqual([due(kept(3 * DAY, jamie), c, NOON + 3.5 * DAY), due(kept(3 * DAY, jamie), c, NOON + 4.1 * DAY)], [false, true]);
  assert.deepEqual([due(kept(20 * DAY), c, NOON + 40 * DAY), due(kept(20 * DAY), c, NOON + 51 * DAY)], [false, true]);
  assert.deepEqual([due(kept(0, both), c, NOON + DAY), due(kept(0, both), c, NOON + 5 * DAY), due(kept(5 * DAY, both), c, NOON + 500 * DAY)], [false, true, false]);
});
