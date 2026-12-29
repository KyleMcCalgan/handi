// The stats of Nassau (js/stats/nassau.js), and the matches it shares with sixes (js/stats/matches.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fm from '../js/formats.js';
import { GONE } from '../js/live.js';
import { gameFacts } from '../js/game-facts.js';
import { cardStats } from '../js/game-card-stats.js';
import { cardStatsHTML } from '../js/game-card-stats-view.js';
import { readGames, recordOf } from '../js/games-record.js';
import { gameStatsHTML } from '../js/games-record-view.js';

let made = 0;
/** One digit for each hole; what is missing at the end was not played. */
function card(strokes, { format = {}, names = ['Kyle', 'Jamie', 'Ann', 'Bob'], ...more } = {}) {
  made++;
  const rows = strokes.map((x) => [...x.replaceAll(' ', '')].map(Number));
  return {
    id: 'n' + made, status: rows[0].length === 18 ? 'finished' : 'playing', date: '2026-12-01', startedAt: made, courseId: 'links', courseName: 'Links', holes: 18, first: 1, hole: rows[0].length + 1,
    pars: Array(18).fill(4), strokeIndex: Array.from({ length: 18 }, (_, i) => i + 1),
    players: rows.map((s, p) => ({ name: names[p], strokes: Array.from({ length: 18 }, (_, i) => s[i] ?? null) })),
    format: { ...fm.newFormat('nassau', { players: strokes.length }), ...format }, ...more,
  };
}
const FOURS = '4'.repeat(18);
const record = (...cards) => recordOf('nassau', readGames(cards).games);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tab = (...cards) => gameStatsHTML(readGames(cards), { section: 'nassau', by: {}, open: new Set() }, { esc, dateShort: String });
const three = (x) => [x.won, x.tied, x.lost];

// Kyle takes 1 to 5 (5 & 4) and halves the rest of the front. Jamie takes 10 to 14 (5 & 4 on the back), and all 18 goes on, level
// after 14, until Jamie wins 18 as well.
const SPLIT = ['33333 4444 44444 4444', '44444 4444 33333 4443'];

test('a match that is decided early keeps only its own holes, and the others go on', () => {
  const { matches, holes, sides } = gameFacts(card(SPLIT)).facts;
  assert.deepEqual(sides, [[0], [1]]);
  assert.deepEqual(matches.map((m) => [m.holes.length, m.won, m.halved, m.best, m.up, m.left, m.end]), [
    [5, [5, 0], 0, 0, 5, 4, 5], [5, [0, 5], 0, 1, 5, 4, 14], [18, [5, 6], 7, 1, 1, 0, 18],
  ]);
  assert.equal(holes.length, 18);
  assert.deepEqual(matches[2].holes.map((h) => h.up), [1, 2, 3, 4, 5, 5, 5, 5, 5, 4, 3, 2, 1, 0, 0, 0, 0, -1]);
});

test('every match agrees with the game itself, on many made-up rounds', () => {
  let s = 5;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 200; n++) {
    const players = n % 2 ? 4 : 2;
    const x = card(Array.from({ length: players }, () => Array.from({ length: 3 + Math.floor(next() * 16) || 18 }, () => 3 + Math.floor(next() * 3)).join('')), { format: n % 3 ? {} : { shots: [0, 5, 9, 14].slice(0, players) } });
    const told = gameFacts(x);
    for (const [k, m] of fm.playGame(x).matches.entries()) {
      const mine = told.facts.matches[k];
      assert.equal(mine.holes.length, m.to - m.from - m.left);
      assert.equal(mine.holes.at(-1)?.up ?? 0, m.won[0] - m.won[1]);
      assert.deepEqual([0, 1].map((g) => mine.holes.filter((h) => h.winner === g).length), m.won);
    }
  }
});

test('one scorecard: the closest match, the biggest lead, and the match that was turned around', () => {
  const s = cardStats(card(SPLIT));
  assert.deepEqual([s.closest, s.shown], [2, [0, 1, 2]]);
  assert.deepEqual(s.lead, { up: 5, k: 2, side: -1, hole: 5 }, 'Kyle on the front and all 18, Jamie on the back: both had one of five');
  assert.deepEqual(s.turned, { k: 2, side: 1, down: 5 });
  assert.equal(s.settled, null, 'the back nine was over before hole 18');
  assert.deepEqual(s.won, { all: [5, 7, 6], nines: [[5, 4, 0], [0, 3, 6]] });
  assert.deepEqual(s.scores, [[5, 0, 0], [6, 0, 0]]);
  const html = cardStatsHTML(card(SPLIT));
  for (const text of ['Closest match', 'All 18', 'Jamie won 1 up', 'Decided on hole 5', 'Decided on hole 14', 'To the last hole', 'from 5 down on all 18', 'Front nine 5–0, back nine 0–6.']) assert.ok(html.includes(text), text);
});

test('a hole that settles two matches, but not one won by somebody who had them already', () => {
  const last = cardStats(card(['4'.repeat(17) + '3', FOURS]));
  assert.deepEqual(last.settled, { hole: 18, side: 0, both: [1, 2] });
  const ahead = cardStats(card(['4'.repeat(16) + '33', FOURS]));
  assert.equal(ahead.settled, null, 'one up already: a half would have done');
});

test('tied everywhere names nothing', () => {
  const s = cardStats(card([FOURS, FOURS]));
  assert.deepEqual([s.closest, s.lead, s.turned, s.settled, s.scores], [-1, null, null, null, null]);
  const html = cardStatsHTML(card([FOURS, FOURS]));
  assert.ok(!html.includes('gt-facts'));
  assert.equal(html.match(/<span>Halved<\/span>/g).length, 3);
});

test('during a round: from three holes, and all 18 only once it differs from the front nine', () => {
  assert.equal(cardStats(card(['33', '44'])), null);
  const early = cardStats(card(['3344', '4444']));
  assert.deepEqual([early.shown, early.closest, early.lead.k], [[0], -1, 0]);
  assert.ok(!cardStatsHTML(card(['3344', '4444'])).includes('All 18'));
  // the front is over after five, so hole 6 counts for all 18 alone
  const over = card(['333333', '444444']);
  assert.deepEqual(cardStats(over).shown, [0, 1, 2]);
  assert.match(cardStatsHTML(over), /Back nine<\/b> <span>Not started/);
});

test('pairs, handicap shots and missing pars', () => {
  // Jamie gets a shot on hole 1 alone, where his 4 becomes a 3
  const x = card([FOURS, FOURS, FOURS, FOURS], { format: { shots: [0, 1, 0, 0] }, pars: Array(18).fill(null) });
  const s = cardStats(x);
  assert.deepEqual([s.won.all, s.carried[0], s.carried[1].same], [[1, 17, 0], { players: [0, 1], n: [0, 1], same: 17 }, 18]);
  assert.equal(s.scores, null);
  assert.match(cardStatsHTML(x), /after handicap shots/);
  assert.equal(cardStats(card(SPLIT, { pars: Array(18).fill(null) })).scores, null);
});

test('many rounds: a tally for each match, sweeps, and what came after losing the front', () => {
  const sweep = card(['3' + '4'.repeat(8) + '3' + '4'.repeat(8), FOURS]); // 1 up, 1 up, 2 & 1
  const swept = card([FOURS, '3' + '4'.repeat(8) + '3' + '4'.repeat(8)]);
  const turned = card(['4'.repeat(9) + '33' + '4'.repeat(7), '3' + '4'.repeat(17)]); // front lost 1 down, back 2 up, all 1 up: won 2–1
  const s = record(sweep, swept, turned);
  assert.deepEqual([s.games, ...three(s)], [3, 2, 0, 1]);
  assert.deepEqual(s.three.map(three), [[1, 0, 2], [2, 0, 1], [2, 0, 1]]);
  assert.deepEqual([s.played.won, s.played.games, s.sweeps.map((x) => x.id), s.swept.map((x) => x.id)], [5, 9, [sweep.id], [swept.id]]);
  assert.deepEqual([three(s.after.lost.back), s.after.lost.still, three(s.after.won.back), s.after.won.still], [[1, 0, 1], 1, [1, 0, 0], 1]);
  // front: 1 won, 2 lost. Back: 3 won, 1 lost
  assert.deepEqual([s.nines[0].won, s.nines[0].lost, s.nines[1].won, s.nines[1].lost, s.better], [1, 2, 3, 1, 1]);
  const jamie = s.people.find((x) => x.key === 'name:jamie');
  assert.deepEqual([jamie.won, jamie.matches.won, jamie.sweeps, jamie.holesWon], [1, 4, 1, 3]);
  const html = tab(sweep, swept, turned);
  assert.match(html, /You won 2 of 3 Nassaus/);
  assert.match(html, /still won the Nassau <strong>once/);
  assert.match(html, /The <strong>back nine<\/strong> is your better one/);
  assert.equal(record(sweep, swept).better, -1, 'too few');
});

test('points of a group decide the Nassau, and never the matches', () => {
  const s = record(card(['3' + '4'.repeat(17), FOURS], { format: { points: '0,0,0' } }));
  assert.deepEqual([three(s), s.played.won, s.after.won.still], [[0, 1, 0], 2, 0]);
  assert.match(tab(card(['3' + '4'.repeat(17), FOURS], { format: { points: '0,0,0' } })), /You tied your one Nassau/);
});

test('names are escaped, and a deleted player is nobody', () => {
  const x = card(SPLIT, { names: ['<b>K', '<b>J'] });
  for (const html of [cardStatsHTML(x), tab(x)]) {
    assert.ok(!/<b>[KJ]/.test(html));
    assert.doesNotMatch(html, /undefined|NaN|null/);
  }
  const gone = card([FOURS, FOURS, FOURS, '3' + '4'.repeat(17)], { names: ['Kyle', GONE, 'Ann', GONE] });
  assert.deepEqual(record(gone).people.map((p) => p.key).sort(), ['name:ann', 'you']);
  assert.match(tab(gone), /v Ann and a deleted player/);
  assert.match(tab(card(SPLIT, { names: ['Kyle', GONE] })), /has deleted their account/);
});
