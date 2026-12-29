// All your games added up, and the Games tab of Analysis (js/games-record.js, js/games-record-view.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GONE } from '../js/live.js';
import { newFormat, FORMATS } from '../js/formats.js';
import { YOU, readGames, overall, wolfRecord, skinsRecord, matchRecord, ranked, sole } from '../js/games-record.js';
import { gameStatsHTML, introHTML, chooserHTML } from '../js/games-record-view.js';

const NAMES = ['Kyle', 'Jamie', 'Ann', 'Bob'];
let made = 0;
/** A finished card. `strokes` has the first holes of every player, and the rest are fours. */
function card(type, strokes, { format = {}, names = NAMES, holes = 18, ...more } = {}) {
  made++;
  return {
    id: 'c' + made, status: 'finished', date: '2026-12-01', startedAt: made, courseId: 'links', courseName: 'Links', holes, first: 1, hole: 0,
    pars: Array(holes).fill(4), strokeIndex: Array.from({ length: holes }, (_, i) => i + 1),
    players: strokes.map((s, p) => ({ name: names[p], strokes: Array.from({ length: holes }, (_, i) => (s[i] === undefined ? 4 : s[i])) })),
    format: { ...newFormat(type, { players: strokes.length, holes, lastWolf: false }), ...format }, ...more,
  };
}
const joined = (player, more = {}) => ({ entry: { ownerUid: 'x', player, joined: true, ...more } });
const read = (...cards) => readGames(cards);
const total = (...cards) => overall(read(...cards).games);
const marks = (...list) => [...list, ...Array(18 - list.length).fill('x')];
const find = (list, name) => list.find((x) => x.key === `name:${name}`);

test('what counts: finished cards you played on, with the game played out', () => {
  const win = card('skins', [[3], [4]]);
  const broken = { ...card('skins', [[3], [4]]), players: [{ name: 'Kyle' }, { name: 'Ben' }] };
  const none = { ...card('skins', [[3], [4]]), format: undefined };
  const r = read(win, { ...win, status: 'playing' }, { ...win, ...joined(0) }, { ...win, ...joined(1, { joined: false }) }, none, broken, card('skins', [[3, null], [4]]));
  assert.deepEqual([r.games.length, r.unfinished], [1, 1]);
  assert.deepEqual(readGames([]), { games: [], names: new Map(), unfinished: 0 });
  assert.equal(read(card('skins', [[3], [4]], { names: [GONE, 'Jamie'] })).games.length, 0);
});

test('every game has a result, and one on your own or of one team has no winner', () => {
  for (const { type, players, holes } of FORMATS.filter((f) => f.type !== 'scramble')) {
    const n = Math.max(...players);
    const [first, ...rest] = Array.from({ length: n }, (_, p) => Array(18).fill(p ? 5 + p : 3));
    const x = card(type, [first, ...rest], { holes: Math.max(...holes), format: type === 'bingo' ? { marks: Array(18).fill('000') } : type === 'wolf' ? { marks: Array(18).fill('x') } : {} });
    const s = total(x);
    assert.equal(s.games, 1, type);
    assert.equal(s.won, type === 'wolf' ? s.won : 1, type);
  }
  const solo = total(card('stableford', [[3]]));
  assert.deepEqual([solo.games, solo.alone, solo.types[0].count, solo.people.length], [0, 1, 1, 0]);
  const team = total(card('scramble', [[3], [3], [3]]));
  assert.deepEqual([team.games, team.asTeam, team.won, team.opponents.length], [0, 1, 0, 0]);
  const two = total(card('scramble', [[3], [3], [4], [4]], { format: { sides: [0, 0, 1, 1] } }));
  assert.deepEqual([two.games, two.won, two.partners.map((x) => x.key), two.opponents.length], [1, 1, ['name:jamie'], 2]);
});

test('won is in front alone: a tie, a loss, pairs, and a card somebody else scored', () => {
  const s = total(
    card('skins', [[3], [4]]), card('skins', [[4], [4]]), card('skins', [[4], [3]]), card('skins', [[3, 4], [4, 3], [4, 4]]),
    card('match', [[4], [3], [4], [4]]), // you are with Jamie, who wins it
    card('skins', [[3], [4]], joined(1)),
  );
  assert.deepEqual([s.games, s.won, s.tied, s.lost], [6, 2, 2, 2]);
  assert.equal(s.even.toFixed(4), (5 / 2 + 1 / 3).toFixed(4));
  assert.deepEqual(s.partners.map((x) => [x.key, x.games, x.won]), [['name:jamie', 1, 1]]);
  const jamie = find(s.opponents, 'jamie');
  assert.deepEqual([jamie.games, jamie.won, jamie.theirs], [4, 1, 1], 'a tied game is won by nobody, and the match was played together');
  assert.deepEqual([find(s.opponents, 'kyle').theirs, s.people.find((x) => x.key === YOU).won], [1, 2]);
});

test('a win is a win, also when the group made it worth nothing', () => {
  const four = [[3], [4], [5], [5]];
  const x = card('wolf', four, { format: { marks: marks('1'), points: '0,0,0,0,0,0' } });
  assert.equal(read(x).games.length, 1);
  const s = wolfRecord(read(x).games);
  assert.deepEqual([s.you.as.pair.won, s.you.points, s.usual.own], [1, 0, true]);
});

test('others go by name: spaces and capitals do not matter, the newest spelling shows, and a deleted player is nobody', () => {
  const r = read(
    card('skins', [[3], [4]], { names: ['Kyle', 'jamie  smith'], date: '2026-01-01' }), card('skins', [[3], [4]], { names: ['Kyle', ' Jamie Smith '] }),
    card('skins', [[4], [3], [4]], { names: ['Kyle', GONE, ''] }), card('skins', [[4], [4], [3]], { names: ['Kyle', 'Ann', 'ann'] }),
    card('skins', [[4], [3]], { names: ['Kyle', 'Kyle'] }),
  );
  assert.equal(r.names.get('name:jamie smith'), 'Jamie Smith');
  const s = overall(r.games);
  assert.deepEqual(s.opponents.map((x) => [x.key, x.games, x.theirs]), [['name:jamie smith', 2, 0], ['name:ann', 1, 0], ['name:ann (2)', 1, 1], ['name:kyle', 1, 1]]);
  assert.deepEqual([s.won, s.lost], [2, 3], 'the game against a deleted player still counts');
});

test('runs, form and what is named: newest first, and only after enough games', () => {
  const day = (d, mine, theirs, more) => card('skins', [[mine], [theirs]], { date: `2026-12-${d}`, ...more });
  const s = total(day('01', 3, 4), day('05', 3, 4), day('03', 3, 4), day('04', 4, 3), day('02', 3, 4), day('06', 3, 4));
  assert.deepEqual(s.form, ['won', 'won', 'lost', 'won', 'won', 'won']);
  assert.deepEqual(s.runs, { now: { result: 'won', games: 2 }, best: 3 });
  assert.deepEqual([s.favourite, s.toughest, s.easiest, s.course], [null, null, null, null], 'with one game and one opponent there is nothing to compare');
  const ann = { names: ['Kyle', 'Ann'] };
  const more = total(...[1, 2, 3].map(() => day('01', 3, 4)), ...[1, 2, 3].map(() => day('02', 4, 3, ann)), card('match', [[3], [4]]));
  assert.deepEqual([more.easiest.key, more.toughest.key, more.favourite.type], ['name:jamie', 'name:ann', 'skins']);
  assert.equal(total(day('01', 3, 4), day('01', 3, 4), day('02', 4, 3, ann), day('02', 4, 3, ann)).toughest, null, 'two games each is too few');
});

test('sole leaves out what is shared, and a board gives the same place to the same value', () => {
  assert.equal(sole([{ n: 2 }, { n: 2 }], (x) => x.n), null);
  assert.equal(sole([{ n: 2 }], (x) => x.n), null);
  const rows = ranked([{ key: 'a', n: 1, of: 9 }, { key: 'b', n: 3, of: 9 }, { key: YOU, n: 1, of: 9 }, { key: 'c', n: 9, of: 1 }, { key: 'd', n: 0, of: 0 }], { value: (x) => x.n, sample: (x) => x.of, enough: 3 });
  assert.deepEqual(rows.map((x) => [x.key, x.rank]), [['b', 1], [YOU, 2], ['a', 2], ['c', 0]]);
});

test('wolf: how it went as the wolf, who picked whom, and where the points came from', () => {
  // holes 1 to 5: Kyle with Jamie wins, Jamie with Kyle loses, Ann alone loses, Bob alone ties, Kyle blind wins
  const x = card('wolf', [[3, 5, 4, 4, 3], [4, 5, 4, 4, 4], [4, 4, 5, 4, 4], [5, 4, 4, 4, 4]], { format: { marks: marks('1', '0', 'x', 'x', 'xx') } });
  const s = wolfRecord(read(x).games);
  const { you } = s;
  assert.deepEqual([you.as.pair, you.as.blind].map((a) => [a.games, a.won, a.points]), [[1, 1, 2], [1, 1, 8]]);
  assert.deepEqual([you.wolf, you.as.alone.games, you.as.alone.tied], [5, 3, 3]);
  assert.deepEqual([you.chances, you.picked, you.even], [1, 1, 1 / 3], 'nobody could be picked where the wolf went alone');
  assert.deepEqual(you.from, { pair: 2, alone: 8, partner: 0, against: 1 });
  assert.deepEqual([you.points, you.counted], [11, 18]);
  assert.deepEqual(you.picks.map((p) => [p.key, p.games, p.won]), [['name:jamie', 1, 1]]);
  assert.deepEqual(you.pickers.map((p) => [p.key, p.games, p.lost]), [['name:jamie', 1, 1]]);
  assert.deepEqual([s.youPick, s.mostPicked], [null, null], 'nothing is named after one round');
  assert.equal(wolfRecord([]), null);
});

test('wolf: points are only added up over rounds with the same points, the rest over all', () => {
  const four = [[3], [4], [5], [5]];
  const usual = () => card('wolf', four, { format: { marks: marks('1') } });
  const own = () => card('wolf', four, { format: { marks: marks('1'), points: '9,3,4,1,8,2' } });
  const s = wolfRecord(read(usual(), own(), usual()).games);
  assert.deepEqual([s.usual, s.you.points, s.you.counted, s.you.as.pair.games], [{ rounds: 2, own: false }, 4, 36, 3]);
  const mostly = wolfRecord(read(usual(), own(), own()).games);
  assert.deepEqual([mostly.usual, mostly.you.points], [{ rounds: 2, own: true }, 18]);
  assert.equal(wolfRecord(read(usual(), own()).games).usual.own, false, 'as many of both: the usual ones');
  assert.deepEqual([s.youPick.key, s.mostPicked.key], ['name:jamie', 'name:jamie']);
});

test('wolf: a round turned around on the last two holes', () => {
  // Bob wins alone on hole 4. Kyle is the wolf on hole 17 and wins it blind
  const mine = Array(18).fill(4).map((v, i) => (i === 16 ? 3 : v));
  const x = card('wolf', [mine, [], [], [4, 4, 4, 3]], { format: { marks: marks(...Array(16).fill('x'), 'xx') } });
  const s = wolfRecord(read(x).games);
  assert.deepEqual([s.late, s.you.last], [{ back: 1, slipped: 0 }, { points: 8, holes: 2, wolf: 1 }]);
  const bob = wolfRecord(read({ ...x, ...joined(3) }).games);
  assert.deepEqual(bob.late, { back: 0, slipped: 1 });
});

test('skins: the share, the biggest pot and what the holes were won with', () => {
  const a = card('skins', [[4, 4, 3, 5], [4, 4, 4, 6]]); // a pot of three for a birdie, one for a bogey, 14 left
  const b = card('skins', [[4], [3]]);
  const s = skinsRecord(read(a, b, card('skins', [[4, 4, 3], [4, 4, 4]], { holes: 9 })).games);
  const { you } = s;
  assert.deepEqual([you.skins, you.offer, you.even, you.holes], [7, 8, 4, 3]);
  assert.deepEqual([s.biggest.size, s.biggest.key, s.biggest.hole, s.same], [3, YOU, 3, 1]);
  assert.deepEqual([you.carried, you.scores.birdie, you.scores.bogey], [{ holes: 2, skins: 6 }, 2, 1]);
  assert.deepEqual([you.by, you.best.skins], [{ 18: { rounds: 2, skins: 4 }, 9: { rounds: 1, skins: 3 } }, 4]);
  assert.deepEqual(s.spots.map((x) => [x.hole, x.holes, x.skins]), [[3, 2, 6]]);
  assert.equal(s.left, 14 + 17 + 6);
  const nobody = skinsRecord(read(card('skins', [[4], [4]])).games);
  assert.deepEqual([nobody.biggest, nobody.you.offer, nobody.you.best], [null, 0, null]);
});

test('matchplay: margins, comebacks and the nines, from your side also when that is the second', () => {
  const wins = [4, 4, ...Array(16).fill(3)];
  const back = card('match', [[3, 3], wins]); // Kyle 2 up after two, Jamie wins from there
  const s = matchRecord(read({ ...back, ...joined(1) }).games);
  assert.deepEqual([s.won, s.back.games, s.back.most.low, s.slipped.games], [1, 1, -2, 0]);
  const mine = matchRecord(read(back, card('match', [[3], []])).games);
  assert.deepEqual([mine.won, mine.lost, mine.slipped.most.high, mine.worst.up > mine.worst.left], [1, 1, 2, true]);
  assert.deepEqual([mine.best.up, mine.best.left, mine.margins.won], [1, 0, 1]);
  assert.deepEqual([mine.turn.ahead.won, mine.turn.behind.lost, mine.close.won], [1, 1, 1]);
  const { front, back: rest } = mine.nines;
  assert.equal(front.won + rest.won, mine.holes.won);
  assert.equal(front.won, 3);
  const nine = matchRecord(read(card('match', [[3], []], { holes: 9 })).games);
  assert.deepEqual([nine.nines.rounds, nine.turn.ahead.games], [0, 0]);
});

/* --------------------------------------------------------------- the page */

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const host = { esc, dateShort: (d) => d };
const page = (r, section, more = {}) => gameStatsHTML(r, { section, by: {}, open: new Set(), ...more }, host);
const clean = (html, what) => {
  assert.doesNotMatch(html, /undefined|NaN|null|Infinity|\[object/, what);
  assert.doesNotMatch(html, /<img|<b>x|" onclick/, what);
  const ids = [...html.matchAll(/ id="([^"]*)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, `${what}: an id twice`);
};

test('the page: every part of it, in every state, with names that are HTML', () => {
  const names = ['<img src=x>', '<b>x</b>', '" onclick="x', "O'Neil & co"];
  const more = { names, courseName: '<img src=y>' };
  const wolf = () => card('wolf', [[3, 5, 4, 4, 3], [4, 5, 4, 4, 4], [4, 4, 5], [5, 4, 4]], { ...more, format: { marks: marks('1', '0', 'x', 'x', 'xx') } });
  const sets = {
    wolf: [wolf()], many: [wolf(), wolf(), wolf(), wolf(), card('wolf', [[3], [], []], { ...more, format: { marks: marks('1'), points: '9,3,4,1,8,2' } })],
    skins: [card('skins', [[3, 4], [4, 3]], more)], tied: [card('skins', [[4], [4]], more)], solo: [card('stableford', [[3]], more)],
    match: [card('match', [[3], []], more)], halved: [card('match', [[], []], more)], pairs: [card('match', [[3], [], [], [4, 3, 3]], more), card('match', [[], [], [3], []], more), card('match', [[5], [5], [], []], { ...more, holes: 9 })],
    gone: [card('match', [[4], [3]], { names: ['Kyle', GONE] }), card('skins', [[4], [3]], { names: ['Kyle', GONE] })],
    crowd: Array.from({ length: 9 }, (_, i) => card('skins', [[3], [4]], { names: ['Kyle', 'P' + i] })),
  };
  sets.all = Object.values(sets).flat();
  for (const [name, cards] of Object.entries(sets)) {
    const r = readGames(cards);
    for (const section of ['all', 'wolf', 'skins', 'match']) for (const by of [{}, { wolf: 'picked', skins: 'pot', match: 'holes', all: 'wins' }, { wolf: 'alone', skins: 'carried' }, { wolf: 'wolf', skins: 'won' }]) clean(page(r, section, { by }), `${name}, ${section}`);
  }
  assert.match(page(readGames(sets.skins), 'wolf'), /No wolf yet/);
  assert.match(page(readGames(sets.crowd), 'all'), /Show all 10/);
  assert.match(page(readGames(sets.crowd), 'all', { open: new Set(['board-all']) }), /Show fewer/);
  assert.match(page(readGames(sets.many), 'wolf'), /Points are from the 4 rounds with the usual points/);
});

test('the page says nothing about handicap shots, and the empty page says what is missing', () => {
  const x = card('match', [[3], []], { format: { shots: [0, 13] } });
  assert.doesNotMatch(page(readGames([x]), 'match'), /\b13\b/);
  assert.match(introHTML(0), /No games yet/);
  assert.match(introHTML(2), /2 games have a hole missing/);
});

test('the chooser: what you played, most rounds first, and which other games have stats', () => {
  const r = read(card('match', [[3], [4]]), card('skins', [[3], [4]]), card('match', [[3], [4]]), card('vegas', [[3], [4], [4], [4]]));
  const html = chooserHTML(r, 'match');
  assert.deepEqual([...html.matchAll(/data-gr-section="(\w+)" aria-pressed="(\w+)"/g)].map((m) => m.slice(1)), [['all', 'false'], ['match', 'true'], ['skins', 'false']]);
  assert.match(html, /4 games/);
  assert.match(html, /Matchplay<\/strong><small>Won 2, lost 0<\/small><\/span><b>2 rounds/);
  assert.match(html, /once you play them: Wolf/);
  assert.doesNotMatch(html, /Vegas/, 'there are no stats for it to show');
  assert.match(gameStatsHTML(r, { section: 'match', by: {}, open: new Set() }, { esc: String, dateShort: String }), /id="grPick"[^>]*>.*Matchplay<\/strong><\/span><b>2 rounds/);
});
