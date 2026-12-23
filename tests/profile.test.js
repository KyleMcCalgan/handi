import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShared, buildSharedRounds, fromShared, signature, liveDailyStreak, timeAgo, avatarColors, initial, comparable, shortName, nameSearchKey,
} from '../js/profile.js';

const rounds = [
  { id: 'a', date: '2026-01-01', course: 'Alpha GC', score: 90, par: 72, qualifying: true, notes: 'secret' },
  { id: 'b', date: '2026-02-01', course: 'Beta GC', score: 84, par: 72, qualifying: true, notes: 'secret' },
  { id: 'c', date: '2026-03-01', course: 'Gamma GC', score: 79, par: 72, qualifying: false, notes: 'scramble' },
  { id: 'd', date: '2026-03-05', course: 'Alpha GC', score: 88, par: 72, qualifying: true },
  { id: 'e', date: '2026-03-09', course: 'Beta GC', score: 86, par: 72, qualifying: true },
  { id: 'f', date: '2026-03-12', course: 'Alpha GC', score: 85, par: 72, qualifying: true },
  { id: 'g', date: '2026-03-20', course: 'Delta GC', score: 91, par: 72, qualifying: true },
];
const lifetime = { holes: 20, strokes: 82, par: 80, bestStreak: 4, birdies: 3, eagles: 1, holesInOne: 0, ob: 5, daily: { streak: 3, best: 6, lastDate: '2026-03-20' } };

test('name search uses a consistent case-insensitive, whitespace-normalized prefix', () => {
  assert.equal(nameSearchKey('  SaM   Lee '), 'sam lee');
  assert.ok(nameSearchKey(' Sam Lee ').startsWith(nameSearchKey(' SAM ')));
  assert.equal(nameSearchKey('İ'.repeat(24)).length, 24);
});

test('the summary has every section', () => {
  const doc = buildShared({ name: ' Sam  Lee ', handicap: 14.26, mode: 'overPar', rounds, lifetime });
  assert.equal(doc.name, 'Sam Lee');
  assert.equal(doc.handicap, 14.3);
  assert.equal(doc.mode, 'overPar');
  assert.equal(doc.roundsCount, 7);
  assert.equal(doc.qualifyingCount, 6);
  // Best qualifying round: 84 on par 72 (+12). The better non-qualifying 79 is ignored.
  assert.deepEqual(doc.best, { over: 12, score: 84, par: 72, date: '2026-02-01', course: 'Beta GC' });
  assert.equal(doc.recent.length, 5);
  assert.deepEqual(doc.recent.map((r) => r.date), ['2026-03-20', '2026-03-12', '2026-03-09', '2026-03-05', '2026-03-01']);
  assert.equal(doc.recent[4].q, false);
  assert.deepEqual(doc.game, { holes: 20, avgVsPar: 0.1, bestStreak: 4, birdies: 3, eagles: 1, holesInOne: 0, dailyStreak: 3, dailyBest: 6, dailyLast: '2026-03-20' });
});

test('every round is shared, newest first, without notes', () => {
  const detailed = rounds.map((r, i) => ({ ...r, courseId: r.course.toLowerCase(), tee: 'White', teeId: 'white', holes: 18, rating: 71.2, slope: 128, ratingSet: 'men', value: 10 + i, counts: i % 2 === 0, after: i > 2 ? 12.34 : null }));
  const list = buildSharedRounds(detailed);
  assert.equal(list.length, 7);
  assert.deepEqual(list.map((x) => x.d), ['2026-03-20', '2026-03-12', '2026-03-09', '2026-03-05', '2026-03-01', '2026-02-01', '2026-01-01']);
  assert.ok(!JSON.stringify(list).includes('secret'));
  assert.ok(!JSON.stringify(list).includes('notes'));
  const back = fromShared(list[0]);
  assert.equal(back.course, 'Delta GC');
  assert.equal(back.after, 12.34);
  assert.equal(back.rating, 71.2);
  assert.equal(back.notes, '');
});

test('a rating kept for yourself is left out, and the round still shows its differential', () => {
  const round = { ...rounds[0], holes: 18, rating: 70.1, slope: 121, ratingSet: 'men', value: 18.6 };
  const [mine] = buildSharedRounds([{ ...round, ratingSource: 'mine' }]);
  assert.deepEqual([mine.r, mine.sl, mine.v], [null, null, 18.6]);
  const [official] = buildSharedRounds([{ ...round, ratingSource: 'official' }]);
  assert.deepEqual([official.r, official.sl], [70.1, 121]);
});

test('a choice saved when there were levels holds nothing back', () => {
  for (const level of ['none', 'mixed']) assert.equal(buildShared({ name: 'S', privacy: { level }, handicap: 10, mode: 'overPar', rounds, lifetime }).handicap, 10);
});

test('a very long history is cut to the most recent rounds', () => {
  const many = Array.from({ length: 1200 }, (_, i) => ({ id: 'r' + i, date: `2020-01-${String((i % 28) + 1).padStart(2, '0')}`, course: 'C', score: 80, par: 72, qualifying: true, holes: 18 }));
  assert.equal(buildSharedRounds(many).length, 1000);
});

test('notes and other private fields never reach the summary', () => {
  const text = JSON.stringify(buildShared({ name: 'Sam', handicap: 10, mode: 'overPar', rounds, lifetime }));
  assert.ok(!text.includes('secret'));
  assert.ok(!text.includes('scramble'));
  assert.ok(!text.includes('notes'));
});

test('no handicap yet, no rounds, no game: a bare but valid summary', () => {
  assert.deepEqual(buildShared({ name: '', handicap: null, mode: 'overPar', rounds: [], lifetime: null }), { name: 'Golfer', level: 'full', roundsCount: 0, qualifyingCount: 0 });
  assert.equal('game' in buildShared({ name: 'S', handicap: null, rounds: [], lifetime: { holes: 0 } }), false);
});

test('long course names are clipped and the name is limited', () => {
  const doc = buildShared({ name: 'x'.repeat(60), handicap: 1, rounds: [{ id: 'z', date: '2026-01-01', course: 'c'.repeat(200), score: 80, par: 72, qualifying: true }], lifetime: null });
  assert.equal(doc.name.length, 24);
  assert.equal(doc.best.course.length, 80);
  assert.equal(doc.recent[0].course.length, 80);
  assert.equal(shortName('  a   b  '), 'a b');
});

test('signature only changes when something visible changes', () => {
  const a = buildShared({ name: 'S', handicap: 10, mode: 'overPar', rounds, lifetime });
  const b = buildShared({ name: 'S', handicap: 10, mode: 'overPar', rounds: rounds.map((r) => ({ ...r, notes: 'changed' })), lifetime });
  assert.equal(signature(a), signature(b));
  assert.notEqual(signature(a), signature(buildShared({ name: 'S', handicap: 11, mode: 'overPar', rounds, lifetime })));
});

test('a Daily streak only counts while it is alive', () => {
  const game = { dailyStreak: 5, dailyLast: '2026-03-20' };
  assert.equal(liveDailyStreak(game, '2026-03-20'), 5);
  assert.equal(liveDailyStreak(game, '2026-03-21'), 5);
  assert.equal(liveDailyStreak(game, '2026-03-22'), 0);
  assert.equal(liveDailyStreak(null, '2026-03-22'), 0);
  assert.equal(liveDailyStreak({ dailyStreak: 2 }, '2026-03-22'), 0);
});

test('time ago', () => {
  const now = Date.parse('2026-03-20T12:00:00Z');
  assert.equal(timeAgo(now - 5000, now), 'just now');
  assert.equal(timeAgo(now - 12 * 60000, now), '12 min ago');
  assert.equal(timeAgo(now - 3 * 3600000, now), '3 h ago');
  assert.equal(timeAgo(now - 2 * 86400000, now), '2 days ago');
  assert.equal(timeAgo(now - 40 * 86400000, now), '2026-02-08');
  assert.equal(timeAgo(undefined, now), '');
});

test('avatars are stable and initials are safe', () => {
  assert.deepEqual(avatarColors('abc'), avatarColors('abc'));
  assert.equal(avatarColors('abc').length, 2);
  assert.equal(initial('  zoe'), 'Z');
  assert.equal(initial(''), '?');
  assert.equal(initial('<b>'), '<');
});

test('handicaps are only compared when measured the same way', () => {
  assert.equal(comparable({ handicap: 10, mode: 'overPar' }, { handicap: 12, mode: 'overPar' }), true);
  assert.equal(comparable({ handicap: 10, mode: 'overPar' }, { handicap: 12, mode: 'differential' }), false);
  assert.equal(comparable({ mode: 'overPar' }, { handicap: 12, mode: 'overPar' }), false);
  assert.equal(comparable(null, { handicap: 12, mode: 'overPar' }), false);
});
