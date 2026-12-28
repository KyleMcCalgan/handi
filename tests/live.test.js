import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as lv from '../js/live.js';

const PARS = [4, 5, 3, 4, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 4, 5]; // 72
const INDEX = [7, 3, 17, 1, 11, 9, 15, 5, 13, 8, 2, 18, 6, 12, 4, 16, 10, 14];
const card = (extra = {}) =>
  lv.newCard({
    ownerUid: 'u1', course: { id: 'c', name: 'Course' }, libraryCard: { pars: PARS, strokeIndex: INDEX }, date: '2026-12-22', startedAt: 1, device: 'd',
    players: [{ name: 'Una', teeId: 'white', teeName: 'White' }, { name: 'Dave', teeId: 'red', teeName: 'Red' }], ...extra,
  });
/** Scores holes from..to-1 for a player at `over` par. */
const score = (c, p, from, to, over = 1) => {
  for (let i = from; i < to; i++) c = lv.setStrokes(c, p, i, (c.pars[i] ?? 4) + over);
  return c;
};

test('a new card takes the holes being played from the course', () => {
  assert.equal(card().typed, '');
  assert.deepEqual(card().pars, PARS);
  const back = card({ holes: 9, first: 10 });
  assert.deepEqual(back.pars, PARS.slice(9));
  assert.deepEqual(back.strokeIndex, INDEX.slice(9));
  assert.equal(lv.holeNumber(back, 0), 10);
  const twice = card({ libraryCard: { pars: PARS.slice(0, 9), strokeIndex: null } });
  assert.deepEqual(twice.pars, [...PARS.slice(0, 9), ...PARS.slice(0, 9)]);
  assert.equal(card({ libraryCard: { pars: PARS, strokeIndex: null } }).typed, 'stroke');
  assert.equal(card({ libraryCard: null }).typed, 'card');
  assert.equal(card({ players: Array(6).fill({ name: 'X', teeId: 'w', teeName: 'W' }) }).players.length, 4);
  assert.ok(!JSON.stringify(card()).includes('undefined') && !('uid' in card().players[1]));
});

test('a score is set in one tap, and putts stay within the strokes', () => {
  let c = lv.setStrokes(card(), 0, 0, 4);
  assert.equal(c.players[0].strokes[0], 4);
  assert.equal(c.players[1].strokes[0], null);
  c = lv.tapPutts(c, 0, 0, 2);
  assert.equal(c.players[0].putts[0], 2);
  assert.equal(lv.tapPutts(c, 0, 0, 2).players[0].putts[0], null, 'a second tap takes it off');
  assert.equal(lv.tapPutts(c, 0, 0, 9).players[0].putts[0], 4, 'no more putts than strokes');
  c = lv.setStrokes(c, 0, 0, 1);
  assert.deepEqual([c.players[0].strokes[0], c.players[0].putts[0]], [1, 1]);
  assert.equal(lv.setStrokes(c, 0, 0, 0).players[0].strokes[0], 1);
  c = lv.setStrokes(c, 0, 0, 99);
  assert.equal(c.players[0].strokes[0], lv.MOST_STROKES);
  assert.equal(lv.tapPutts(c, 0, 0, 10).players[0].putts[0], 10);
  c = lv.tapFairway(c, 0, 0, 'left');
  assert.equal(c.players[0].fairways[0], 'left');
  assert.equal(lv.tapFairway(c, 0, 0, 'left').players[0].fairways[0], null);
  c = lv.clearHole(c, 0, 0);
  assert.deepEqual([c.players[0].strokes[0], c.players[0].putts[0], c.players[0].fairways[0]], [null, null, null]);
});

test('a score on a hole has its name', () => {
  assert.deepEqual([[3, 4], [4, 4], [6, 4], [8, 4], [1, 3], [3, 5], [null, 4], [4, null]].map(([s, p]) => lv.resultName(s, p)), ['Birdie', 'Par', 'Double bogey', '4 over', 'Hole in one', 'Eagle', '', '']);
});

test('totals, missing holes and when to send a copy', () => {
  let c = score(card(), 0, 0, 3);
  assert.deepEqual(lv.totals(c, 0), { holes: 3, strokes: 15, toPar: 3, putts: 0, fairways: 0, lost: null });
  assert.equal(lv.totals(c, 1).toPar, null);
  assert.equal(lv.missingHoles(c, 0).length, 15);
  assert.equal(lv.copyDue(c, 0), true);
  assert.equal(lv.copyDue(c, 1), false);
  assert.equal(lv.lastHolePlayed(c), 3);
});

test('a full card becomes a round against par, with putts and fairways', () => {
  let c = score(card(), 0, 0, 18);
  c = lv.tapFairway(lv.tapFairway(lv.tapPutts(c, 0, 0, 2), 0, 0, 'centre'), 0, 2, 'left');
  const round = lv.playerRound('abc', c, 0, { ratingSet: 'men', rating: { rating: 71.2, slope: 128, source: 'official' } });
  assert.equal(round.id, 'sc-abc');
  assert.equal(round.scorecardId, 'abc');
  assert.deepEqual([round.holes, round.score, round.par, round.qualifying, round.rating], [18, 90, 72, true, 71.2]);
  assert.deepEqual(round.holeScores, Array(18).fill(1));
  assert.equal(round.putts[0], 2);
  assert.equal(round.fairways[0], 'centre');
  assert.equal(round.fairways[2], null, 'a par 3 has no fairway');
});

test('a card with holes missing saves a finished nine, or no round', () => {
  const nine = score(card(), 0, 0, 9);
  assert.deepEqual(lv.saveChoices(nine, 0), ['front', 'none']);
  const round = lv.playerRound('a', nine, 0, { ratingSet: 'men', rating: { rating: 71, slope: 120, source: 'mine' } });
  assert.deepEqual([round.holes, round.score, round.par, round.qualifying], [9, 45, 36, false]);
  assert.ok(!('rating' in round) && !('holeScores' in round));
  assert.equal(lv.playerRound('a', lv.setSave(nine, 0, 'none'), 0, { ratingSet: 'men' }), null);
  assert.deepEqual(lv.saveChoices(score(card(), 0, 9, 18), 0), ['back', 'none']);
  assert.deepEqual(lv.saveChoices(score(card(), 0, 0, 12), 0), ['front', 'none']);
  assert.deepEqual(lv.saveChoices(score(card(), 0, 1, 8), 0), ['none']);
  const chosen = lv.setSave(nine, 0, 'front');
  assert.equal(lv.saveKind(score(chosen, 0, 9, 18), 0), 'full', 'an old choice gives way once every hole is in');
});

test('a round waits for the pars it needs', () => {
  let c = score(card({ libraryCard: null }), 0, 0, 18, 0);
  assert.equal(lv.parsNeeded(c, 0).length, 18);
  assert.equal(lv.scoreFields(c, 0), null);
  PARS.forEach((par, i) => (c = lv.setPar(c, i, par)));
  assert.deepEqual(lv.parsNeeded(c, 0), []);
  assert.equal(lv.scoreFields(c, 0).score, 72);
});

test('a correction changes the score and leaves notes, qualifying and rating', () => {
  const c = score(card(), 0, 0, 18);
  const saved = { ...lv.playerRound('a', c, 0, { ratingSet: 'men', rating: { rating: 71, slope: 120, source: 'mine' } }), notes: 'Windy', qualifying: false };
  const round = lv.correctedRound(saved, lv.setStrokes(c, 0, 4, PARS[4] + 2));
  assert.deepEqual([round.score, round.notes, round.qualifying, round.rating, round.scorecardId], [91, 'Windy', false, 71, 'a']);
  assert.equal(round.holeScores[4], 2);
  assert.equal(lv.correctedRound(saved, lv.clearHole(c, 0, 17)).holes, 9);
});

test('a card typed on the way round goes to the library, with or without stroke indexes', () => {
  let c = card({ libraryCard: null });
  PARS.slice(0, 17).forEach((par, i) => (c = lv.setPar(c, i, par)));
  assert.equal(lv.cardForLibrary(c), null, 'one par is missing');
  c = lv.setPar(c, 17, 5);
  assert.deepEqual(lv.cardForLibrary(c), { pars: PARS });
  c = lv.setStrokeIndex(c, 0, 7);
  assert.deepEqual(lv.cardForLibrary(c), { pars: PARS }, 'some indexes are not enough to share');
  assert.equal(lv.strokeIndexClash(c, 3, 7), 1);
  assert.equal(lv.strokeIndexClash(c, 0, 7), 0);
  INDEX.forEach((v, i) => (c = lv.setStrokeIndex(c, i, v)));
  assert.deepEqual(lv.cardForLibrary(c), { pars: PARS, strokeIndex: INDEX });
  assert.equal(lv.cardForLibrary(card()), null, 'nothing was typed');
  assert.equal(lv.cardForLibrary({ ...c, holes: 9 }), null, 'half a course');
  assert.equal(lv.cardForLibrary(card({ libraryCard: { pars: PARS, strokeIndex: null } })), null);
});

test('a card comes back from the database as it was sent', () => {
  let c = lv.setSave(lv.tapFairway(lv.tapPutts(score(card(), 1, 2, 5), 1, 3, 2), 0, 0, 'left'), 1, 'none');
  const sent = lv.toDocument(c);
  assert.equal(sent.strokes.length, 36);
  assert.deepEqual(Object.keys(sent.players[1]), ['name', 'teeId', 'teeName', 'save']);
  assert.deepEqual(lv.readCard(sent), c);
});

test('a damaged card is refused or filled in', () => {
  assert.equal(lv.readCard(null), null);
  assert.equal(lv.readCard({ holes: 18, players: [] }), null);
  const c = lv.readCard({ ...card(), pars: [4], hole: 99, players: [{ name: 'Una' }] });
  assert.equal(c.pars.length, 18);
  assert.equal(c.hole, 17);
  assert.equal(c.players[0].strokes.length, 18);
});

test('a card held on this phone drops the name of a player who deleted their account, and nothing else', () => {
  const card = { hole: 3, players: [{ name: 'Ann', strokes: [4] }, { name: 'Guy', strokes: [5] }] };
  const theirs = { hole: 2, players: [{ name: 'Ann', strokes: [null] }, { name: lv.GONE, strokes: [null] }] };
  assert.deepEqual(lv.withoutGone(card, theirs), { hole: 3, players: [{ name: 'Ann', strokes: [4] }, { name: lv.GONE, strokes: [5] }] });
  assert.equal(lv.withoutGone(card, { players: [{ name: 'Ann' }, { name: 'Gus' }] }), card);
  const done = lv.withoutGone(card, theirs);
  assert.equal(lv.withoutGone(done, theirs), done);
});

test('a game is put on a card, changed and taken off, and the scores stay', () => {
  const plain = score(card(), 0, 0, 3);
  const bingo = { type: 'bingo', marks: Array(18).fill('') };
  const c = lv.setFormat(plain, bingo);
  assert.deepEqual(c, { ...plain, format: bingo });
  const marked = lv.setMark(c, 2, '01-');
  assert.deepEqual([marked.format.marks[2], c.format.marks[2]], ['01-', '']);
  assert.deepEqual(lv.setFormat(marked, { type: 'match' }).format, { type: 'match' });
  assert.deepEqual(lv.setFormat(marked, null), plain);
  assert.ok(!('format' in lv.setFormat(marked, null)));
  assert.equal(lv.setMark(plain, 2, '1'), plain, 'nothing to mark');
  const match = lv.setFormat(plain, { type: 'match' });
  assert.equal(lv.setMark(match, 2, '1'), match);
  assert.deepEqual(lv.playerRound('a', lv.setFormat(score(card(), 0, 0, 18), bingo), 0, { ratingSet: 'men' }), lv.playerRound('a', score(card(), 0, 0, 18), 0, { ratingSet: 'men' }));
});

test('a game comes back from the database, and a bad one is left out', () => {
  const c = lv.setFormat(score(card(), 0, 0, 3), { type: 'match', shots: [0, 12] });
  assert.deepEqual(lv.readCard(lv.toDocument(c)), c);
  const read = (format) => lv.readCard({ ...lv.toDocument(card()), format });
  for (const format of [null, undefined, 'match', {}, { type: 'nines' }, { type: 'match', shots: [0] }, { type: 'wolf', marks: [] }]) assert.deepEqual(read(format), card());
  assert.deepEqual(read({ type: 'match', extra: 1 }).format, { type: 'match' });
});

test('balls lost: counted once one is tapped, kept only then, and part of the round', () => {
  let c = score(card(), 0, 0, 18);
  assert.ok(!('lost' in lv.toDocument(c)), 'an older app or rule never sees an empty list');
  assert.ok(!('lost' in lv.scoreFields(c, 0)), 'not counted is not the same as none');
  c = lv.setLost(c, 0, 2, 2);
  assert.equal(lv.totals(c, 0).lost, 2);
  assert.equal(lv.totals(c, 1).lost, null);
  assert.deepEqual(lv.scoreFields(c, 0).lost, [0, 0, 2, ...Array(15).fill(0)]);
  const doc = lv.toDocument(c);
  assert.equal(doc.lost.length, 36);
  assert.ok(!('lost' in doc.players[0]));
  const back = lv.readCard(JSON.parse(JSON.stringify(doc)));
  assert.equal(lv.totals(back, 0).lost, 2);
  assert.equal(lv.totals(back, 1).lost, null);
  assert.ok(!('lost' in back));
  assert.equal(lv.totals(lv.clearHole(c, 0, 2), 0).lost, null);
  c = lv.setLost(c, 0, 0, 12);
  assert.equal(c.players[0].lost[0], 9);
});

test('a clean round is said at the end, and nine holes keep the total', () => {
  let c = lv.setNoneLost(score(card(), 0, 0, 18), 0, true);
  assert.deepEqual(lv.scoreFields(c, 0).lost, Array(18).fill(0));
  assert.ok(!('lost' in lv.scoreFields(lv.setNoneLost(c, 0, false), 0)));
  c = lv.setLost(lv.setLost(score(card(), 0, 0, 9), 0, 1, 1), 0, 12, 1);
  assert.equal(lv.scoreFields(c, 0).lostTotal, 1, 'only the nine that is saved');
});

test('correcting a card keeps balls lost that were typed on the round, unless the card has them', () => {
  const c = score(card(), 0, 0, 18);
  const saved = { holes: 18, notes: 'x', lostTotal: 3 };
  assert.equal(lv.correctedRound(saved, c).lostTotal, 3);
  const counted = lv.correctedRound(saved, lv.setLost(c, 0, 0, 1));
  assert.equal(counted.lost[0], 1);
  assert.ok(!('lostTotal' in counted));
});

test('the time of the round is noted with the last open hole, once', () => {
  const MIN = 60000;
  const tap = (c, change, now) => lv.timed(c, change(c), now);
  let c = score(card({ startedAt: 0 }), 0, 0, 17);
  assert.equal(tap(c, (x) => x, 5).endedAt, undefined);
  c = tap(c, (x) => lv.setStrokes(x, 0, 17, 5), 233 * MIN + 59000);
  assert.equal(lv.roundMinutes(c), 233, 'somebody has a score on every hole');
  assert.equal(lv.durationText(233), '3 h 53 min');
  assert.deepEqual([lv.durationText(240), lv.durationText(50)], ['4 h', '50 min']);
  c = tap(c, (x) => lv.tapPutts(x, 0, 17, 2), 300 * MIN);
  assert.equal(lv.roundMinutes(c), 233, 'a putt later does not move it');
  assert.equal(lv.readCard(JSON.parse(JSON.stringify(lv.toDocument(c)))).endedAt, c.endedAt);
  const cleared = tap(c, (x) => lv.clearHole(x, 0, 17), 301 * MIN);
  assert.ok(!('endedAt' in cleared));
  assert.equal(lv.roundMinutes(tap(cleared, (x) => ({ ...lv.setStrokes(x, 0, 17, 5), endedAt: c.endedAt }), 302 * MIN)), 233, 'undone');
  const { endedAt, ...old } = c;
  assert.ok(!('endedAt' in tap(old, (x) => ({ ...x, hole: 0 }), 999 * MIN)), 'complete before times were kept');
});

test('a time that cannot be right is left out', () => {
  const took = (minutes, holes = 18) => lv.roundMinutes({ startedAt: 0, endedAt: minutes * 60000, holes });
  assert.deepEqual([took(89), took(90), took(720), took(721), took(44, 9), took(45, 9), took(-5)], [null, 90, 720, null, null, 45, null]);
  assert.equal(lv.roundMinutes({ startedAt: 1, holes: 18 }), null);
});

/* ---- the time of every three holes ---- */

const MIN = 60000;
/** Plays holes in this order: [hole number, minute], as taps on the card. */
const play = (list, c = card({ startedAt: 1000 })) =>
  list.reduce((x, [hole, minute]) => lv.timed(x, lv.setStrokes(x, 0, hole - 1, 5), 1000 + minute * MIN), c);
/** 18 holes of 12 minutes, begun on `first`. `late` puts other minutes in: { hole: minute }. */
const steady = (first = 1, late = {}, holes = 18) =>
  Array.from({ length: holes }, (_, i) => [((first - 1 + i) % holes) + 1, (i + 1) * 12]).map(([h, m]) => [h, late[h] ?? m]).sort((a, b) => a[1] - b[1]);

test('every hole keeps the time of its first score, in one short text', () => {
  let c = play([[1, 13], [2, 27]]);
  assert.equal(c.times, '13,27' + ','.repeat(16));
  c = lv.timed(c, lv.setStrokes(c, 1, 0, 6), 1000 + 40 * MIN);
  c = lv.timed(c, lv.setStrokes(c, 0, 0, 6), 1000 + 41 * MIN);
  assert.deepEqual(lv.holeTimes(c).slice(0, 3), [13, 27, null], 'another player and a correction do not move it');
  assert.equal(lv.readCard(JSON.parse(JSON.stringify(lv.toDocument(c)))).times, c.times, 'it goes along to another phone');
  assert.ok(!('times' in play([])) && !('times' in play([[1, -3]])), 'nothing, or a clock that is behind');
  assert.ok(play(steady(1, { 18: 719 })).times.length <= 80, 'as the rules allow');
  for (const times of [undefined, 5, '1,2', 'x' + ','.repeat(17), '1.5' + ','.repeat(17)]) assert.deepEqual(lv.holeTimes({ times, holes: 18 }), Array(18).fill(null));
});

test('clearing a hole takes its time off, and undoing that puts back only that one', () => {
  const c = play([[1, 13], [2, 27], [3, 40]]);
  const cleared = lv.timed(c, lv.clearHole(c, 0, 1), 1000 + 41 * MIN);
  assert.deepEqual(lv.holeTimes(cleared).slice(0, 3), [13, null, 40]);
  const on = play([[4, 52]], cleared);
  const undone = lv.timed(on, lv.withTimeOf(lv.setStrokes(on, 0, 1, 5), c, 1), 1000 + 53 * MIN);
  assert.deepEqual(lv.holeTimes(undone).slice(0, 4), [13, 27, 40, 52]);
  assert.deepEqual(lv.holeTimes(play([[2, 55]], cleared)).slice(0, 3), [13, 55, 40], 'scored again, not undone');
});

test('every three holes: a round in order, and a nine', () => {
  assert.deepEqual(lv.sectionMinutes(play(steady())), [36, 36, 36, 36, 36, 36]);
  const c = play(steady(1, { 1: 20, 2: 33, 3: 43 }));
  assert.deepEqual(lv.sectionMinutes(c), [43, 29, 36, 36, 36, 36]);
  assert.equal(lv.sectionMinutes(c).reduce((s, v) => s + v), lv.roundMinutes(c), 'together they are the round');
  assert.deepEqual(lv.sectionMinutes(play(steady(1, {}, 9), card({ startedAt: 1000, holes: 9, first: 10 }))), [36, 36, 36]);
  assert.equal(lv.sectionMinutes(play(steady().slice(0, 17))), null, 'not over yet');
  assert.equal(lv.sectionMinutes(play(steady().map(([h]) => [h, h]))), null, 'filled in afterwards');
});

test('begun on another hole: the three it began in are left out, and the rest are right', () => {
  assert.deepEqual(lv.sectionMinutes(play(steady(10))), [36, 36, 36, null, 36, 36]);
  assert.deepEqual(lv.sectionMinutes(play(steady(5))), [36, null, 36, 36, 36, 36]);
  assert.deepEqual(lv.sectionMinutes(play(steady(18))), [36, 36, 36, 36, 36, null]);
});

test('a hole filled in later spoils only the parts it ends', () => {
  assert.deepEqual(lv.sectionMinutes(play(steady(1, { 5: 100 }))), Array(6).fill(36), 'in the middle of three');
  assert.deepEqual(lv.sectionMinutes(play(steady(1, { 1: 25 }))), Array(6).fill(36), 'the first hole');
  assert.deepEqual(lv.sectionMinutes(play(steady(1, { 6: 97 }))), [36, null, null, 36, 36, 36], 'the last of three');
  assert.deepEqual(lv.sectionMinutes(play(steady(1, { 6: 217 }))), [36, null, null, 36, 36, 36], 'after the last hole');
  assert.deepEqual(lv.sectionMinutes(play(steady(1, { 5: 84, 6: 84 }))), [36, null, null, 36, 36, 36], 'three holes put in at once');
  assert.deepEqual(lv.sectionMinutes(play(steady(1, { 4: 71, 5: 71 }))), Array(6).fill(36), 'at once, on the hole that ends it');
  assert.deepEqual(lv.sectionMinutes(play(steady(1, { 1: 1, 2: 1 }))), [null, 36, 36, 36, 36, 36], 'the card was made on the third hole');
});

test('an update of the app, or another phone with an older version, on the way round', () => {
  const some = (from) => { let c = card({ startedAt: 1000 }); for (let i = 0; i < from; i++) c = lv.setStrokes(c, 0, i, 5); return c; };
  assert.deepEqual(lv.sectionMinutes(play(steady().slice(7), some(7))), [null, null, null, 36, 36, 36]);
  assert.deepEqual(lv.sectionMinutes(play(steady().slice(6), some(6))), [null, null, null, 36, 36, 36]);
  // the older one scores holes 7 to 9 without times: what came before cannot be checked any more
  let c = play(steady().slice(0, 6));
  for (const i of [6, 7, 8]) c = lv.setStrokes(c, 0, i, 5);
  assert.deepEqual(lv.sectionMinutes(play(steady().slice(9), c)), [null, null, null, null, 36, 36]);
  const { times, ...none } = play(steady());
  assert.equal(lv.sectionMinutes(none), null, 'only the time of the round');
});

test('three holes that took over two hours are not believed', () => {
  const long = steady().map(([h, m]) => [h, h > 9 ? m + 90 : m]);
  assert.deepEqual(lv.sectionMinutes(play(long)), [36, 36, 36, null, 36, 36]);
});

test('whatever is forgotten and filled in on the way round, no part comes out more than a hole wrong', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let known = 0;
  for (let k = 0; k < 3000; k++) {
    const list = [];
    let forgotten = [];
    for (let h = 1; h <= 18; h++) {
      if (random() < 0.2) forgotten.push(h);
      else list.push([h, h * 12]);
      if (h === 18 || random() < 0.4) {
        list.push(...forgotten.map((x) => [x, h * 12 + 1])); // noticed, and all put in at once
        forgotten = [];
      }
    }
    for (const v of lv.sectionMinutes(play(list)) || []) {
      known += v !== null;
      assert.ok(v === null || Math.abs(v - 36) <= 13, `${v} ${JSON.stringify(list)}`);
    }
  }
  assert.ok(known > 9000, `half of them are still known: ${known}`);
});
