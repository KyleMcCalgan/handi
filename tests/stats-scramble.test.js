// The stats of a scramble (js/stats/scramble.js). The numbers were worked out by hand from the holes below.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GONE } from '../js/live.js';
import { newFormat, readFormat } from '../js/formats.js';
import { cardStats } from '../js/game-card-stats.js';
import { cardStatsHTML } from '../js/game-card-stats-view.js';
import { readGames, recordOf } from '../js/games-record.js';
import { gameStatsHTML } from '../js/games-record-view.js';

const NAMES = ['Kyle', 'Jamie', 'Ann', 'Bob'];
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
let made = 0;
/** `teams` has the strokes of each team. Holes without a mark were not told. */
function card(teams, marks = [], { players = 4, sides, shots, names = NAMES, pars, holes = teams[0].length, status = 'finished', ...more } = {}) {
  made++;
  const format = { ...newFormat('scramble', { players, holes }), ...(sides && { sides }), ...(shots && { shots }) };
  format.marks = Array.from({ length: holes }, (_, i) => marks[i] ?? '');
  assert.ok(readFormat(format, { players, holes }), 'a card the app can read');
  return {
    id: 's' + made, status, date: '2026-12-01', startedAt: made, courseId: 'links', courseName: 'Links', holes, first: 1, hole: 0,
    pars: pars || Array.from({ length: holes }, (_, i) => [4, 5, 3, 4, 4, 4, 3, 5, 4][i % 9]), strokeIndex: Array.from({ length: holes }, (_, i) => i + 1),
    players: Array.from({ length: players }, (_, p) => ({ name: names[p], strokes: Array.from({ length: holes }, (_, i) => teams[sides?.[p] ?? 0][i] ?? null), putts: Array(holes).fill(null) })),
    format, ...more,
  };
}
const record = (...cards) => recordOf('scramble', readGames(cards).games);

// Nine holes in 34, 2 under. Told on six of them: 18 shots
//           4 par   4 birdie 3 par 3 birdie 5 bogey  4 par 2 birdie 5 par 4 par
const NINE = [4, 4, 3, 3, 5, 4, 2, 5, 4];
const SHOTS = ['2013', '00-1', '', '213', '2---2', '', '13', '', '0333'];

test('one card: whose shots, and the scores by par', () => {
  const s = cardStats(card([NINE], SHOTS));
  const [team] = s.teams;
  assert.deepEqual([s.holes, s.teams.length, team.told, team.shots, team.byPutts], [9, 1, 6, 18, false]);
  assert.deepEqual([...team.from].sort((a, b) => a.p - b.p), [
    { p: 0, tee: 2, between: 2, end: 0, total: 4 }, { p: 1, tee: 1, between: 2, end: 1, total: 4 }, { p: 2, tee: 3, between: 0, end: 1, total: 4 }, { p: 3, tee: 0, between: 2, end: 4, total: 6 },
  ]);
  assert.equal(team.from[0].p, 3, 'most first');
  assert.deepEqual(team.scores, {
    3: { holes: 2, under: 1, level: 1, over: 0, sum: -1 }, 4: { holes: 5, under: 1, level: 3, over: 1, sum: 0 }, 5: { holes: 2, under: 1, level: 1, over: 0, sum: -1 },
    all: { holes: 9, under: 3, level: 5, over: 1, sum: -2 },
  });
  const said = text(cardStatsHTML(card([NINE], SHOTS)));
  assert.match(said, /Most tee shots used .*Ann 3 of 6/);
  assert.match(said, /Holed the most .*Bob 4 of 6/);
  assert.match(said, /Bob 6 33%/);
  assert.match(said, /An even share would be 25% each\. You told whose shots on 6 of 9 holes\./);
  assert.match(said, /8 of 9 holes at par or better/);
});

test('one card with putts: the putts are apart from the other shots', () => {
  const c = card([[4, 3, 4]], ['0123', '013', '2233'], { holes: 9 });
  for (const x of c.players) x.putts = [2, 1, 1, ...Array(6).fill(null)];
  const [team] = cardStats(c).teams;
  assert.equal(team.byPutts, true);
  // the putts: 2 and 3 on the first, 3 on the second, 3 on the third
  assert.deepEqual([...team.from].sort((a, b) => a.p - b.p).map((x) => [x.tee, x.between, x.end]), [[2, 0, 0], [0, 2, 0], [1, 1, 1], [0, 1, 3]]);
});

test('nobody told whose shots: only the scores', () => {
  const html = cardStatsHTML(card([NINE]));
  assert.ok(!/Whose shots|Most tee|NaN|undefined/.test(html));
  assert.match(text(html), /Scramble stats .*under par/);
});

test('two against two, level on every hole, with shots and names that are no HTML', () => {
  const c = card([NINE, NINE], Array(9).fill('').map((_, i) => (i ? '' : '0202/1111')), { sides: [0, 1, 0, 1], shots: [4, 4, 4, 4], names: ['<b>Kyle', 'Jamie', 'Ann', 'Bob'] });
  const s = cardStats(c);
  assert.deepEqual([s.won, s.teams.map((x) => x.places)], [[0, 0], [[0, 2], [1, 3]]]);
  assert.deepEqual(s.teams.map((x) => [...x.from].sort((a, b) => a.p - b.p).map((y) => y.total)), [[2, 2], [4, 0]]);
  const html = cardStatsHTML(c);
  assert.ok(!/<b>Kyle/.test(html) && /&lt;b&gt;Kyle/.test(html));
  assert.match(text(html), /Before handicap shots/);
  assert.match(text(html), /An even share would be 50% each/);
});

test('half a round, missing pars and a score that does not fit the shots', () => {
  const c = card([[4, 4, 3, 3]], ['2013', '001', '021', '3'], { holes: 18, status: 'playing', pars: Array(18).fill(null) });
  const s = cardStats(c);
  assert.equal(s.holes, 4);
  assert.deepEqual([s.teams[0].told, s.teams[0].scores.all.holes], [2, 0], 'three shots for a four, and one for a three, are not used');
  assert.ok(!/NaN|undefined|Against par/.test(cardStatsHTML(c)));
});

test('many rounds: averages stay with rounds alike, and shares are against an even share', () => {
  const eighteen = [...NINE, ...NINE]; // 4 under
  const level = Array.from({ length: 18 }, (_, i) => [4, 5, 3, 4, 4, 4, 3, 5, 4][i % 9]);
  const r = record(card([eighteen], SHOTS), card([level]), card([NINE], SHOTS), card([[3, 5, 3, 4, 4, 4, 3, 5, 4]], ['010'], { players: 2 }));
  assert.deepEqual([r.rounds, r.holes, r.long], [4, 54, 18]);
  assert.deepEqual(r.of.map((x) => [x.holes, x.size, x.rounds, x.sum, x.under]), [[18, 4, 2, -4, 6], [9, 4, 1, -2, 3], [9, 2, 1, -1, 1]]);
  assert.equal(r.best.over, -4);
  assert.deepEqual(r.told, { rounds: 3, holes: 13 });
  assert.deepEqual([r.scores.all.under, r.scores.all.level, r.scores.all.over], [6 + 3 + 1, 54 - 10 - 3, 2 + 1]);
  // you: 4 of 18 twice in a team of four, and 2 of 3 in a team of two
  assert.deepEqual(r.you.all, { n: 10, of: 39, even: 4.5 + 4.5 + 1.5 });
  assert.deepEqual(r.you.tee, { n: 5, of: 13, even: 1.5 + 1.5 + 0.5 });
  assert.deepEqual(r.you.holed, { n: 1, of: 13, even: 3.5 });
  assert.deepEqual(r.mates.map((x) => [x.key, x.all.n, x.all.of]), [['name:bob', 12, 36], ['name:ann', 8, 36], ['name:jamie', 9, 39]], '8 of 9 even ones is more than 9 of 10.5');
  assert.equal(r.versus, null);
});

test('two against two in the record: won, lost and tied, and only your own team is a mate', () => {
  const worse = NINE.map((v) => v + 1);
  const at = { sides: [0, 0, 1, 1] };
  const r = record(card([NINE, worse], ['0011/22222'], at), card([worse, NINE], [], at), card([NINE, NINE], [], at));
  assert.deepEqual([r.versus.games, r.versus.won, r.versus.tied, r.versus.lost], [3, 1, 1, 1]);
  assert.deepEqual(r.versus.partners.map((x) => x.key), ['name:jamie']);
  assert.deepEqual(r.mates.map((x) => x.key), ['name:jamie']);
  assert.deepEqual(r.people.map((x) => x.key).sort(), ['name:ann', 'name:bob', 'name:jamie', 'you']);
  assert.equal(r.scores.all.sum, -2 + 7 - 2, 'your team only');
});

test('handicap shots decide who won, and never the average', () => {
  // the others get 35% and 15% of 18, which is 9: one on each of the stroke indexes 1 to 9
  const r = record(card([NINE, NINE], [], { sides: [0, 0, 1, 1], shots: [0, 0, 18, 18] }));
  assert.deepEqual([r.versus.lost, r.of[0].sum], [1, -2]);
});

test('somebody who deleted their account is nobody, a missing par has no average, and the tab says so', () => {
  const pars = [null, ...Array(8).fill(4)];
  const cards = [card([NINE], SHOTS, { names: ['Kyle', GONE, 'Ann <b>', 'Bob'], pars })];
  const r = record(...cards);
  assert.deepEqual([r.of, r.best, r.people.length], [[], null, 3]);
  const host = { esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), dateShort: (d) => d };
  const html = gameStatsHTML(readGames(cards), { section: 'scramble', by: {}, open: new Set() }, host);
  assert.match(text(html), /You played 1 scramble .*The average against par shows once a round has every par/);
  assert.match(html, /Ann &lt;b>/);
  assert.ok(!/Ann <b>|NaN|undefined|Deleted player/.test(html));
});
