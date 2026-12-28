import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, evaluateSafely } from '../js/badges.js';
import { BADGES, badgeOf, orderOf, encodeCounts, decodeCounts, topGrade, topCount } from '../js/badge-list.js';
import { ROUNDS, PARS_OF, VENUE_OF } from './badges-sample.js';

/* ---------------------------------------------------------- small builders */

const PARS = [4, 5, 3, 4, 4, 5, 4, 3, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4]; // 72: four par 3s, four par 5s
const PAR3 = [2, 7, 10, 15];
const PAR5 = [1, 5, 11, 16];

/** 18 values: `rest` everywhere, then { index: value }. */
const holes = (rest, set = {}) => Array.from({ length: 18 }, (_, i) => (i in set ? set[i] : rest));
/** `n` of `value` from `from` on, `rest` elsewhere. */
const block = (n, value, rest, from = 0) => holes(rest, Object.fromEntries(Array.from({ length: n }, (_, i) => [from + i, value])));
const at = (list, value, rest) => holes(rest, Object.fromEntries(list.map((i) => [i, value])));

const day = (n, from = '2026-03-02') => new Date(Date.parse(from) + n * 86400000).toISOString().slice(0, 10); // 2026-03-02 is a Monday
let made = 0;
/** A qualifying round of 18. Given hole scores, the score follows them. */
function round(more = {}) {
  made++;
  const h = more.holeScores;
  return {
    id: `r${String(made).padStart(5, '0')}`, date: day(made), course: 'Oak Hill', courseId: 'oak', teeId: 'white', holes: 18, par: 72,
    score: h ? 72 + h.reduce((a, b) => a + b, 0) : 95, qualifying: true, holeScores: null, putts: null, fairways: null, scorecardId: '', played: null, ...more,
  };
}
const many = (n, more = () => ({})) => Array.from({ length: n }, (_, i) => round(more(i)));
const WITH_PARS = { parsOf: () => PARS };
const run = (rounds, more = WITH_PARS) => evaluate(rounds, more);
/** What the last of these rounds earned for a badge: its grades, hardest first. */
const last = (rounds, id, more) => (run(rounds, more).byRound.get(rounds.at(-1)?.id) || []).filter((e) => e.id === id);
const gradeOf = (rounds, id, more) => last(rounds, id, more)[0]?.grade || 0;
/** The grade each round got for a badge, 0 for none. */
const track = (rounds, id, more) => {
  const { byRound } = run(rounds, more);
  return rounds.map((r) => (byRound.get(r.id) || []).find((e) => e.id === id)?.grade || 0);
};

const tested = new Set();
/**
 * Every grade of a badge, exactly at its number and just short of it. `make(number, missBy)` gives the rounds; `miss` moves
 * the number the wrong way (1 by default).
 */
function grades(id, make, { miss = (n) => n - 1, more } = {}) {
  tested.add(id);
  let below = 0;
  badgeOf(id).at.forEach((n, i) => {
    if (n === null) return;
    assert.equal(gradeOf(make(n, i + 1), id, more), i + 1, `${id} at ${n}`);
    assert.equal(run(make(miss(n), i + 1), more).badges.get(id)?.grade || 0, below, `${id} just short of ${n}`);
    below = i + 1;
  });
}
/** A badge with one way of earning it. */
function single(id, yes, no, more) {
  tested.add(id);
  const grade = badgeOf(id).at.indexOf(true) + 1;
  assert.equal(gradeOf(yes, id, more), grade, id);
  for (const rounds of Array.isArray(no[0]) ? no : [no]) assert.equal(gradeOf(rounds, id, more), 0, `${id}: not for this`);
}

/* ---------------------------------------------------------------- scoring */

const played = (note, more = {}) => round({ played: { mode: 'differential', ...note }, ...more });

test('scoring badges', () => {
  grades('barrier', (n) => [round({ score: n - 1 })], { miss: (n) => n + 1 });
  assert.equal(gradeOf([round({ score: 60, par: 67 })], 'barrier'), 0, 'a short course');
  assert.equal(gradeOf([round({ score: 99, par: 68 })], 'barrier'), 1);

  grades('under', (n) => [played({ before: 20, value: Math.round((20 - n) * 10) / 10 })], { miss: (n) => n - 0.1 });
  assert.equal(gradeOf([played({ before: 15.2, value: 14.2 })], 'under'), 1, 'one decimal, not 0.99999');

  grades('club', (n) => [played({ before: 30, after: n })], { miss: (n) => n + 0.1 });
  assert.equal(gradeOf([played({ before: 30, after: 11 })], 'club'), 3, 'the hardest one crossed');
  assert.equal(gradeOf([played({ before: 12, after: 11.9 })], 'club'), 0, 'already there');
  assert.equal(gradeOf([played({ after: 4 })], 'club'), 0, 'a first handicap');
  assert.deepEqual(track([played({ before: 19, after: 18 }), played({ before: 18, after: 19 }), played({ before: 19, after: 17 })], 'club'), [2, 0, 2], 'again after going back up');

  single('newlow', [played({ before: 15, after: 14 }), played({ before: 16, after: 13.9 })], [
    [played({ before: 15, after: 14 }), played({ before: 16, after: 14 })],
    [played({ before: 13, after: 13 })],
    [played({ after: 13 })],
    [played({ before: 12, after: 12.5 }), played({ before: 15, after: 14 })],
  ]);
  assert.equal(gradeOf([played({ before: 12, after: 11 }), round({ played: { mode: 'overPar', before: 15, after: 14 } })], 'newlow'), 2, 'each way of counting has its own');

  const then = (n, lastScore, more = {}) => [...many(n, () => ({ score: 90 })), round({ score: lastScore, ...more })];
  single('best', then(5, 89), [then(4, 80), then(5, 90)]);
  single('coursebest', then(2, 89), [then(1, 80), then(2, 90), then(2, 80, { teeId: 'red' }), then(2, 80, { courseId: 'elm' })]);

  grades('ontheup', (n) => many(n, (i) => ({ score: 100 - i })));
  single('red', [round({ score: 71 })], [round({ score: 72 })]);
});

/* ------------------------------------------------------------------ holes */

const h = (holeScores, more = {}) => [round({ holeScores, ...more })];

test('one hole: birdie, eagle, albatross and ace', () => {
  single('birdie', h(holes(1, { 3: -1 })), h(holes(0)));
  single('eagle', h(holes(1, { 1: -2 })), h(holes(1, { 1: -1 })));
  single('albatross', h(holes(1, { 1: -3 })), h(holes(1, { 1: -2 })));
  single('ace', h(holes(1, { 2: -2 })), h(holes(1, { 2: -1 })));
  const ids = (holeScores, more) => run(h(holeScores), more).byRound.values().next().value.map((e) => e.id);
  for (const [i, v] of [[2, -2], [0, -3], [1, -4]]) {
    const list = ids(holes(1, { [i]: v }), WITH_PARS);
    assert.ok(list.includes('ace'), 'a hole in one');
    assert.ok(!['birdie', 'eagle', 'albatross'].some((id) => list.includes(id)), 'and nothing else for that hole');
  }
  assert.ok(ids(holes(1, { 2: -2 }), {}).includes('eagle'), 'without pars nobody knows it was an ace');
  assert.ok(!ids(holes(1, { 2: -2 }), {}).includes('ace'));

  const out = run(h(holes(0, { 3: -1, 10: -1 })));
  assert.deepEqual(out.byRound.values().next().value.find((e) => e.id === 'birdie'), { id: 'birdie', grade: 1, n: 2, detail: 'holes 4 and 11' });
  assert.equal(out.badges.get('birdie').count, 2);
  assert.deepEqual(out.counts.birdie, [2, 0, 0, 0]);
});

test('birdies and pars in a round', () => {
  grades('haul', (n) => h(block(n, -1, 1)));
  grades('streak', (n) => h(block(n, -1, 1, 4)));
  assert.equal(gradeOf(h(at([0, 2, 4, 6], -1, 1)), 'streak'), 0, 'not in a row');
  single('set', h(at([0, 1, 2], -1, 1)), [h(at([0, 2], -1, 1)), h(at([0, 1], -1, 1))]);
  assert.equal(gradeOf(h(at([0, 1, 2], -1, 1)), 'set', {}), 0, 'needs pars');
  grades('pars', (n) => h(block(n, 0, 1)));
  grades('train', (n) => h(block(n, 0, 1, 2)));
  grades('clean', (n) => h(holes(n)), { miss: (n) => n + 1 });
  grades('start', (n) => h(block(n, 0, 1)));
  assert.equal(gradeOf(h(block(8, 0, 1, 1)), 'start'), 0);
  grades('finish', (n) => h(block(n, 0, 1, 18 - n)));
  grades('wind', (n) => h([...block(n, 1, 0).slice(0, 9), ...holes(0).slice(9)]));
});

test('Bounce Back, in several grades at once', () => {
  tested.add('bounce');
  for (const [bad, grade] of [[1, 1], [2, 2], [3, 3], [5, 3]]) {
    assert.equal(gradeOf(h(holes(0, { 4: bad, 5: -1 })), 'bounce'), grade, `after ${bad}`);
    assert.equal(gradeOf(h(holes(0, { 4: bad, 5: 0 })), 'bounce'), 0, 'a par is not enough');
  }
  assert.equal(gradeOf(h(holes(0, { 4: 0, 5: -1 })), 'bounce'), 0);
  assert.equal(gradeOf(h(holes(0, { 8: 1, 9: -1 })), 'bounce'), 1, 'hole 10 follows hole 9');
  const all = holes(0, { 0: 1, 1: -1, 3: 1, 4: -1, 6: 2, 7: -1, 9: 3, 10: -1 });
  const rounds = h(all);
  assert.deepEqual(last(rounds, 'bounce'), [
    { id: 'bounce', grade: 3, n: 1, detail: 'hole 11' },
    { id: 'bounce', grade: 2, n: 1, detail: 'hole 8' },
    { id: 'bounce', grade: 1, n: 2, detail: 'holes 2 and 5' },
  ]);
  const badge = run(rounds).badges.get('bounce');
  assert.deepEqual(badge.counts, [2, 1, 1, 0]);
  assert.deepEqual(badge.rounds.map((r) => [r.grade, r.n]), [[3, 1], [2, 1], [1, 2]]);
});

test('par 3s and par 5s', () => {
  const short = (n, list = PAR3) => h(at(list.slice(0, n), 0, 1));
  tested.add('short');
  assert.deepEqual([1, 2, 3, 4].map((n) => gradeOf(short(n), 'short')), [0, 1, 2, 3]);
  const three = [4, 5, 3, 4, 4, 5, 4, 3, 4, 4, 3, 5, 4, 4, 4, 4, 5, 4];
  assert.equal(gradeOf(short(3), 'short', { parsOf: () => three }), 2, 'all of three is not enough for Epic');
  const five = PARS.map((p, i) => (i === 3 ? 3 : p));
  assert.equal(gradeOf(short(4), 'short', { parsOf: () => five }), 2, 'four of five');
  assert.equal(gradeOf(h(at([2, 3, 7, 10, 15], 0, 1)), 'short', { parsOf: () => five }), 3, 'all five');
  assert.equal(gradeOf(short(4), 'short', {}), 0, 'needs pars');
  grades('big', (n) => h(at(PAR5.slice(0, n), -1, 1)));
});

/* --------------------------------------------- greens, putts and fairways */

const card = (holeScores, putts, more = {}) => h(holeScores, { putts, ...more });

test('greens, putts and fairways', () => {
  grades('greens', (n) => card(holes(0), block(n, 2, 1))); // a par with two putts is a green
  grades('scrambler', (n) => card(block(n, 0, 1), holes(1)));
  grades('fairway', (n) => h(holes(0), { fairways: holes(null, Object.fromEntries([0, 1, 3, 4, 5, 6, 8, 9, 11, 12, 13, 14].slice(0, n).map((i) => [i, 'centre']))) }));
  assert.equal(gradeOf(h(holes(0), { fairways: at(PAR3, 'centre', 'left') }), 'fairway'), 0, 'a par 3 has no fairway');
  assert.equal(gradeOf(h(holes(0), { fairways: holes('centre') }), 'fairway', {}), 0, 'needs pars');

  grades('putter', (n) => card(holes(1), block(n, 1, 2)));
  assert.equal(gradeOf(card(holes(1), block(3, 0, 2)), 'putter'), 1, 'no putt at all counts too');
  // n putts in the round: two on every hole, then more or fewer
  const total = (n) => holes(2).map((p, i) => p + Math.trunc((n - 36) / 18) + (i < Math.abs((n - 36) % 18) ? Math.sign(n - 36) : 0));
  grades('silky', (n) => card(holes(2), total(n)), { miss: (n) => n + 1 });

  tested.add('nothree');
  const three = (list) => gradeOf(card(holes(1), at(list, 3, 2)), 'nothree');
  assert.deepEqual([three([]), three([0]), three([17]), three([0, 17])], [2, 1, 1, 0]);

  single('chipin', card(holes(0), holes(2, { 4: 0 })), [card(holes(0), holes(2)), card(holes(0, { 2: -2 }), holes(2, { 2: 0 }))]);
  assert.equal(gradeOf(card(holes(0, { 0: -2 }), holes(2, { 0: 0 })), 'chipin', {}), 0, 'without pars it could be an ace');
  assert.equal(gradeOf(card(holes(0, { 0: -1 }), holes(2, { 0: 0 })), 'chipin', {}), 2);
  assert.equal(last(card(holes(0), holes(2, { 4: 0, 6: 0 })), 'chipin')[0].n, 2);

  grades('ball', (n) => many(n, () => ({ lost: holes(0) })));
});

/* -------------------------------------------------------------------- fun */

test('just for fun', () => {
  const eights = (n) => h(at([0, 3, 4].slice(0, n), 4, 0)); // 8s on par 4s
  grades('snowman', eights);
  grades('donor', (n) => [round({ lostTotal: n })]);
  grades('threeputt', (n) => card(holes(1), block(n, 3, 2)));
  grades('bogeys', (n) => h(block(n, 1, 0, 1)));
  assert.equal(gradeOf(h(holes(0, { 0: 1, 1: 1, 2: 2, 3: 1, 4: 1 })), 'bogeys'), 0, 'a double breaks it');
  single('coaster', h(holes(0, { 0: -1, 1: 3 })), [h(holes(0, { 0: -1, 1: 2 })), h(holes(0, { 1: 3 }))]);
  single('mirror', h(holes(1)), h(holes(1, { 0: 2 })));
  assert.equal(gradeOf(h(holes(1)), 'mirror', {}), 0, 'needs pars');
  single('again', [round({ score: 90 }), round({ score: 90 })], [[round({ score: 90 }), round({ score: 91 })], [round({ score: 90 })]]);
});

/* ------------------------------------------------------------------ Handi */

const note = (p, more = {}) => round({ played: p, ...more });
const won = (game = 'match', w = true) => note({ players: 2, game, won: w });
const GAMES = ['match', 'stableford', 'skins', 'stroke', 'nassau', 'bestball', 'sixes', 'highlow', 'vegas', 'wolf', 'nines', 'bingo', 'rabbit', 'par'];
const everything = (more = {}) => ({ putts: holes(2), lost: holes(0), fairways: holes('centre').map((v, i) => (PARS[i] === 3 ? null : v)), ...more });

test('the Handi badges from a card', () => {
  grades('keeper', (n) => [note({ players: 4, scored: n })]);
  grades('company', (n) => [note({ players: 4, handi: n })]);

  single('detail', [round(everything())], [
    [round(everything({ putts: null }))], [round(everything({ putts: holes(2, { 0: null }) }))], [round(everything({ lost: undefined, lostTotal: 0 }))],
    [round(everything({ fairways: at(PAR3, null, 'left').map((v, i) => (i ? v : null)) }))], [round(everything({ holes: 9 }))],
  ]);
  assert.equal(gradeOf([round(everything())], 'detail', {}), 0, 'without pars every hole needs a fairway');
  assert.equal(gradeOf([round(everything({ fairways: holes('left') }))], 'detail', {}), 1);

  single('game', [won('wolf', false)], [note({ players: 2 })]);
  grades('bragging', (n) => Array.from({ length: n }, () => won()));
  tested.add('collector');
  const different = (n) => GAMES.slice(0, n).map((g) => won(g));
  assert.deepEqual([4, 5, 9, 10, 13, 14].map((n) => gradeOf(different(n), 'collector')), [0, 2, 0, 3, 0, 4]);
  assert.equal(gradeOf([...different(5), won('match')], 'collector'), 0, 'only when a new game is added');
  assert.deepEqual(track([...different(14), ...different(5)], 'collector').filter(Boolean), [2, 3, 4, 2], 'again after all 14');

  const full = (p, more) => [note({ players: 4, game: 'match', won: true, ...p }, everything(more))];
  single('full', full(), [full({ players: 3 }), full({ won: false }), full({}, { putts: null }), full({}, { holes: 9 })]);
});

test('a quick round of 18', () => {
  tested.add('pace');
  const took = (minutes, more) => gradeOf([round({ played: { players: 1, scored: 0, handi: 0, minutes }, ...more })], 'pace');
  assert.deepEqual([270, 269, 240, 239, 210, 209, 180, 179].map((m) => took(m)), [0, 1, 1, 2, 2, 3, 3, 4]);
  assert.equal(took(200, { qualifying: false }), 3, 'any round of 18');
  assert.equal(took(100, { holes: 9 }), 0);
  assert.equal(took(undefined), 0);
  assert.equal(last([round({ played: { players: 1, minutes: 233 } })], 'pace')[0].detail, '3 h 53 min');
});

test('courses and numbers of rounds', () => {
  tested.add('explorer').add('home').add('regular');
  const courses = run(many(50, (i) => ({ courseId: `c${i}` })));
  const grade = track(many(50, (i) => ({ courseId: `c${i}` })), 'explorer');
  assert.deepEqual([1, 9, 10, 24, 25, 49, 50].map((n) => grade[n - 1]), [1, 1, 2, 2, 3, 3, 4]);
  assert.deepEqual(courses.counts.explorer, [9, 15, 25, 1]);
  assert.equal(gradeOf(many(2), 'explorer'), 0, 'the same course again');

  const home = track(many(110), 'home');
  assert.deepEqual(home.flatMap((g, i) => (g ? [[i + 1, g]] : [])), [[10, 1], [25, 2], [50, 3], [100, 4]]);
  const both = many(20, (i) => ({ courseId: i % 2 ? 'oak' : 'elm' }));
  assert.deepEqual(track(both, 'home').flatMap((g, i) => (g ? [i + 1] : [])), [19, 20], 'each course by itself');

  const regular = track(many(125), 'regular');
  assert.deepEqual([10, 25, 50, 75, 100, 110, 125].map((n) => regular[n - 1]), [1, 2, 3, 2, 4, 1, 2]);
  assert.equal(regular.filter(Boolean).length, 15);
  assert.equal(regular[8], 0);
});

const dated = (...dates) => dates.map((date) => round({ date }));
const weeks = (...ns) => ns.map((n) => round({ date: day(n * 7) }));

test('the calendar', () => {
  grades('trot', (n) => weeks(...Array.from({ length: n }, (_, i) => i)));
  grades('bug', (n) => Array.from({ length: n }, (_, i) => round({ date: day(i, '2026-05-01') })));
  const month = Array.from({ length: 12 }, (_, i) => round({ date: day(i, '2026-05-01') }));
  assert.deepEqual(track(month, 'bug'), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4], 'one badge a month, which moves up');
  assert.deepEqual(track(month.slice(0, 7), 'bug'), [0, 0, 0, 0, 0, 2, 0]);
  assert.deepEqual(run(month).counts.bug, [0, 0, 0, 1]);
  const two = [...month.slice(0, 6), ...Array.from({ length: 4 }, (_, i) => round({ date: day(i, '2026-06-01') }))];
  assert.deepEqual(run(two).counts.bug, [1, 1, 0, 0]);

  single('weekender', dated('2026-03-07', '2026-03-08'), [dated('2026-03-08', '2026-03-09'), dated('2026-03-06', '2026-03-08'), dated('2026-03-07', '2026-03-07')]);
  assert.deepEqual(track(dated('2026-03-07', '2026-03-07', '2026-03-08', '2026-03-08'), 'weekender'), [0, 0, 1, 0], 'once a weekend');
  single('double', dated('2026-03-07', '2026-03-07'), dated('2026-03-07', '2026-03-08'));
  assert.deepEqual(track(dated('2026-03-07', '2026-03-07', '2026-03-07'), 'double'), [0, 2, 0], 'once a date');
  single('opener', dated('2026-12-30', '2027-01-02'), dated('2027-01-02', '2027-01-03'));
  single('festive', dated('2026-12-24'), [dated('2026-12-23'), dated('2027-01-02')]);
  assert.deepEqual(track(dated('2026-01-01', '2026-12-24', '2027-01-01', '2027-12-31', '2028-01-01'), 'festive'), [2, 2, 0, 2, 0], 'once a winter');
  const year = (n) => Array.from({ length: n }, (_, i) => round({ date: `2026-${String(i + 1).padStart(2, '0')}-10` }));
  single('months', year(12), [year(11), [...year(11), round({ date: '2027-12-10' })]]);
});

test('every one of the 57 badges has been tried', () => {
  assert.equal(BADGES.length, 57);
  assert.deepEqual(BADGES.map((b) => b.id).filter((id) => !tested.has(id)), []);
});

/* ------------------------------------------------------------------- runs */

test('runs carry on, start again after the last grade, break and are passed over', () => {
  assert.deepEqual(track(many(9, (i) => ({ score: 100 - i })), 'ontheup'), [0, 0, 2, 3, 4, 0, 0, 2, 3], 'the round after five is the first again');
  assert.deepEqual(track(many(6, (i) => ({ score: [95, 94, 93, 93, 92, 91][i] })), 'ontheup'), [0, 0, 2, 0, 0, 2]);
  assert.deepEqual(track([...many(5, (i) => ({ score: 100 - i })), round({ score: 120 }), ...many(2, (i) => ({ score: 110 - i }))], 'ontheup').slice(5), [0, 0, 2]);

  const clean = () => ({ lostTotal: 0 });
  assert.deepEqual(track(many(7, clean), 'ball'), [1, 2, 3, 0, 4, 1, 2]);
  const gap = [...many(2, clean), round(), round({ lostTotal: 3, qualifying: false }), ...many(1, clean)];
  assert.equal(gradeOf(gap, 'ball'), 3, 'rounds that were not counted, or are no golf round, are passed over');
  assert.deepEqual(track([...many(2, clean), round({ lostTotal: 1 }), ...many(1, clean)], 'ball'), [1, 2, 0, 1]);

  assert.deepEqual(track(Array.from({ length: 7 }, () => won()), 'bragging'), [2, 0, 3, 0, 4, 2, 0]);
  assert.equal(gradeOf([won(), won(), round(), won()], 'bragging'), 3, 'no game: passed over');
  assert.deepEqual(track([won(), won(), won('skins', false), won()], 'bragging'), [2, 0, 0, 2], 'a game not won breaks it');

  const season = track(weeks(...Array.from({ length: 31 }, (_, i) => i)), 'trot');
  assert.deepEqual(season.flatMap((g, i) => (g ? [[i + 1, g]] : [])), [[4, 1], [8, 2], [12, 3], [26, 4], [30, 1]]);
  assert.equal(gradeOf(weeks(0, 1, 2, 4), 'trot'), 0, 'a week without a round');
  assert.deepEqual(track(weeks(0, 1, 2, 3, 3), 'trot'), [0, 0, 0, 1, 0], 'the first round of the week');
  assert.equal(gradeOf(dated('2026-03-08', '2026-03-09', '2026-03-22', '2026-03-23'), 'trot'), 1, 'weeks start on Monday');
});

/* ---------------------------------------------- what is missing, or wrong */

test('golf badges need a qualifying round of 18; Handi badges do not', () => {
  const good = everything({ holeScores: holes(-1), played: { players: 4, scored: 3, handi: 3, game: 'match', won: true, mode: 'differential', before: 20, after: 4, value: 1 } });
  for (const more of [{ qualifying: false }, { holes: 9 }]) {
    const { byRound } = run([round({ ...good, ...more })]);
    const groups = new Set(byRound.values().next().value.map((e) => badgeOf(e.id).group));
    assert.deepEqual([...groups], ['handi']);
  }
  const ids = run([round({ ...good, qualifying: false })]).byRound.values().next().value.map((e) => e.id);
  for (const id of ['keeper', 'company', 'detail', 'game', 'bragging', 'explorer', 'opener', 'full']) assert.ok(ids.includes(id), id);
});

test('a missing need earns nothing, and is not a miss', () => {
  const all = everything({ holeScores: holes(0, { 0: -1 }), played: { mode: 'differential', before: 20, after: 4, value: 1 } });
  const needing = (letter, rounds, more) => {
    const ids = (run(rounds, more).byRound.get(rounds.at(-1).id) || []).map((e) => e.id);
    assert.deepEqual(ids.filter((id) => badgeOf(id).needs.includes(letter)), [], letter);
  };
  needing('H', [round({ ...all, holeScores: null, score: 71 })]);
  needing('H', [round({ ...all, holeScores: holes(0).slice(0, 17) })]);
  needing('P', [round(all)], {});
  needing('P', [round(all)], { parsOf: () => PARS.slice(0, 7) });
  needing('U', [round({ ...all, putts: null })]);
  needing('U', [round({ ...all, putts: holes(1, { 5: null }) })]);
  needing('F', [round({ ...all, fairways: null })]);
  needing('L', [round({ ...all, lost: null })]);
  // Without the handicap numbers there are no handicap badges.
  const bare = run([round({ ...all, played: null })]).byRound.values().next().value.map((e) => e.id);
  assert.ok(!['under', 'club', 'newlow'].some((id) => bare.includes(id)));
});

test('a nine-hole card is played twice on a round of 18', () => {
  const nine = { parsOf: () => PARS.slice(0, 9) };
  assert.equal(gradeOf(h(holes(1, { 11: -2 })), 'ace', nine), 4, 'hole 12 is hole 3 again');
});

test('notes: from the map first, else from the round', () => {
  const r = note({ players: 2, scored: 1 });
  assert.equal(gradeOf([r], 'keeper', { notes: new Map([[r.id, { scored: 2 }]]) }), 2);
  assert.equal(gradeOf([r], 'keeper', { notes: new Map() }), 1);
});

test('the course: venueOf, else its id, else its name in lower case', () => {
  const named = [round({ courseId: '', course: 'Elm' }), round({ courseId: '', course: 'ELM' })];
  assert.equal(run(named).counts.explorer[0], 1);
  assert.equal(run(named, { venueOf: (r) => r.id }).counts.explorer[0], 2);
});

test('odd data never throws', () => {
  for (const rounds of [null, undefined, [null, 1, 'x'], [{}], [{ id: 'a', date: 'soon', holeScores: 'no', putts: {}, fairways: [1], lost: 7, played: 'x' }],
    [round({ score: null, par: null, holeScores: holes(99), putts: holes(-1), played: { game: 'chess', before: 'a', after: {} } })]]) {
    assert.doesNotThrow(() => evaluate(rounds, { parsOf: () => 'pars', venueOf: () => undefined, notes: new Map() }));
    assert.doesNotThrow(() => evaluate(rounds));
  }
  assert.deepEqual(evaluate([]), { byRound: new Map(), badges: new Map(), counts: {} });
});

/* ---------------------------------------------------------- what comes out */

test('byRound, badges and counts have the right shape and order', () => {
  const out = evaluate(ROUNDS, { parsOf: PARS_OF, venueOf: VENUE_OF });
  assert.deepEqual([...out.byRound.keys()], ROUNDS.map((r) => r.id));
  for (const items of out.byRound.values()) {
    assert.deepEqual(items, [...items].sort((a, b) => b.grade - a.grade || orderOf(a.id) - orderOf(b.id)));
    for (const e of items) assert.deepEqual(Object.keys(e), ['id', 'grade', 'n', 'detail']);
  }
  for (const [id, b] of out.badges) {
    assert.equal(b.counts, out.counts[id]);
    assert.equal(b.grade, topGrade(b.counts));
    assert.equal(b.count, topCount(b.counts));
    assert.deepEqual(b.grades.map((g) => g?.count || 0), b.counts);
    assert.equal(b.rounds.reduce((s, r) => s + r.n, 0), b.counts.reduce((s, n) => s + n, 0));
    assert.deepEqual(b.rounds.map((r) => r.date), b.rounds.map((r) => r.date).sort().reverse(), 'newest first');
    assert.deepEqual(b.last, { id: b.rounds[0].id, date: b.rounds[0].date });
    assert.deepEqual(b.first, { id: b.rounds.at(-1).id, date: b.rounds.at(-1).date });
  }
  const barrier = out.badges.get('barrier');
  assert.deepEqual(barrier.grades[0], { count: 1, first: { id: 'r-1', date: '2026-10-03' }, last: { id: 'r-1', date: '2026-10-03' } });
  assert.equal(barrier.grades[3], null);
  assert.deepEqual(decodeCounts(encodeCounts(out.counts)), out.counts);
});

test('editing or deleting a round corrects the counts, and later runs too', () => {
  const rounds = many(4, () => ({ lostTotal: 0 }));
  assert.deepEqual(run(rounds).counts.ball, [1, 1, 1, 0]);
  const edited = rounds.map((r, i) => (i === 1 ? { ...r, lostTotal: 2 } : r));
  assert.deepEqual(track(edited, 'ball'), [1, 0, 1, 2]);
  assert.deepEqual(run(edited).counts.ball, [2, 1, 0, 0]);
  assert.deepEqual(run(rounds.filter((_, i) => i !== 2)).counts.ball, [1, 1, 1, 0]);
  assert.deepEqual(run(rounds.slice(1, 3)).counts.ball, [1, 1, 0, 0]);
  assert.equal(run([]).counts.ball, undefined);
});

test('500 rounds with everything filled in are quick', () => {
  const rounds = many(500, (i) => everything({
    holeScores: holes(i % 3, { 2: -1, 5: 3 }), courseId: `c${i % 30}`,
    played: { mode: 'differential', before: 20 - (i % 90) / 10, after: 19 - (i % 90) / 10, value: 12, players: 4, scored: 3, handi: 2, game: GAMES[i % 14], won: i % 2 === 0 },
  }));
  run(rounds);
  const from = performance.now();
  for (let i = 0; i < 10; i++) run(rounds);
  const each = (performance.now() - from) / 10;
  assert.ok(each < 150, `${each.toFixed(1)} ms`);
});

test('in the app, a fault in here gives no badges and says so, and never throws', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const rounds = ROUNDS;
  const fine = evaluateSafely(rounds, { parsOf: PARS_OF, venueOf: VENUE_OF, notes: () => new Map() });
  assert.deepEqual([fine.counts, fine.failed], [evaluate(rounds, { parsOf: PARS_OF, venueOf: VENUE_OF, notes: new Map() }).counts, undefined]);
  const broken = evaluateSafely(rounds, { parsOf: () => { throw new Error('no'); }, venueOf: VENUE_OF });
  assert.deepEqual(broken, { byRound: new Map(), badges: new Map(), counts: {}, failed: true });
  assert.equal(warn.mock.callCount(), 1);
  // notes that could not be read
  assert.equal(evaluateSafely(rounds, { parsOf: PARS_OF, venueOf: VENUE_OF, notes: () => Object.assign(new Map(), { failed: true }) }).failed, true);
});
