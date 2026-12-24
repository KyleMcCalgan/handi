import test from 'node:test';
import assert from 'node:assert/strict';
import * as pn from '../js/playing.js';
import { newCard } from '../js/live.js';

const NOW = Date.UTC(2026, 11, 24, 12);
const MIN = 60000;
const HOUR = 60 * MIN;
const GROUP = 'abcdefghij0123456789';
const PARS = [4, 5, 3, 4, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 4, 5];

const cardOf = (extra = {}, names = ['Kyle Scorer', 'Ann', 'Typed Name']) =>
  ({ ...newCard({ ownerUid: 'owner-uid', course: { id: 'royaldurban', name: 'Royal Durban' }, libraryCard: { pars: PARS, strokeIndex: null }, date: '2026-12-24', startedAt: NOW - HOUR, players: names.map((name) => ({ name, teeId: 'white', teeName: 'White', handicap: 12.4 })), device: 'phone-1' }), ...extra });
/** Player `p` with these strokes: { hole index: strokes }. */
const scored = (card, p, at) => ({ ...card, players: card.players.map((x, i) => (i === p ? { ...x, strokes: x.strokes.map((v, h) => at[h] ?? v) } : x)) });
const strokes = (n, played) => Array.from({ length: n }, (_, i) => (played.includes(i) ? 4 : null));
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);

test('a summary has exactly its fields, for the player asked about', () => {
  const card = scored(scored(cardOf(), 0, { 0: 9 }), 1, { 0: 5, 1: 5, 2: 5, 3: 3 });
  assert.deepEqual(pn.summaryOf(card, 1, GROUP), { group: GROUP, courseName: 'Royal Durban', holes: 18, played: 4, toPar: 2, others: 2, lastHoles: [2, 3, 4], lastPars: [5, 3, 4], lastStrokes: [5, 5, 3] });
  assert.deepEqual(pn.summaryOf(cardOf(), 0, GROUP), { group: GROUP, courseName: 'Royal Durban', holes: 18, played: 0, toPar: null, others: 2, lastHoles: [], lastPars: [], lastStrokes: [] });
});

test('a summary without pars, and nine holes from the tenth', () => {
  const bare = scored(cardOf({ pars: Array(18).fill(null) }, ['Kyle']), 0, { 0: 5 });
  assert.deepEqual(pn.summaryOf(bare, 0, GROUP), { group: GROUP, courseName: 'Royal Durban', holes: 18, played: 1, toPar: null, others: 0, lastHoles: [1], lastPars: [null], lastStrokes: [5] });
  const nine = scored(newCard({ ownerUid: 'o', course: { id: 'a', name: 'Club' }, libraryCard: { pars: PARS, strokeIndex: null }, date: 'x', startedAt: NOW, holes: 9, first: 10, players: [{ name: 'K' }], device: 'd' }), 0, { 0: 4, 1: 4 });
  assert.deepEqual(pn.summaryOf(nine, 0, GROUP).lastHoles, [10, 11]);
});

test('no name, account or card id is in a summary', () => {
  const text = JSON.stringify(pn.summaryOf(scored(cardOf({ id: 'card-id' }), 1, { 0: 5 }), 1, GROUP));
  for (const secret of ['Kyle', 'Ann', 'Typed', 'owner', 'uid', 'card-id', 'royaldurban', 'phone-1', '12.4', '2026']) assert.ok(!text.includes(secret), secret);
});

test('the random group is right for the rules, and new every time', () => {
  assert.match(pn.newGroup(), /^[a-z0-9]{20}$/);
  assert.notEqual(pn.newGroup(), pn.newGroup());
});

test('the last holes: a gap, a start on 10, all and none', () => {
  const last = (played, n = 18) => pn.latestHoles(strokes(n, played));
  assert.deepEqual(last([]), []);
  assert.deepEqual(last([0]), [0]);
  assert.deepEqual(last(range(0, 7)), [4, 5, 6]);
  assert.deepEqual(last([0, 1, 2, 3, 5, 6]), [3, 5, 6], 'a missed hole 5');
  assert.deepEqual(last([9, 10, 11, 12]), [10, 11, 12]);
  assert.deepEqual(last([...range(9, 18), 0, 1]), [17, 0, 1], 'on from 18 to 1');
  assert.deepEqual(last(range(0, 18)), [15, 16, 17]);
  assert.deepEqual(last(range(0, 9), 9), [6, 7, 8]);
  assert.deepEqual(last([0, 9]), [0, 9], 'a tie is the later hole');
});

test('only a round that is being played, and started under ten hours ago, is sent', () => {
  assert.equal(pn.maySend(cardOf(), NOW), true);
  assert.equal(pn.maySend(cardOf({ status: 'finished' }), NOW), false);
  assert.equal(pn.maySend(cardOf({ startedAt: NOW - 10 * HOUR }), NOW), false);
});

const raw = (extra = {}) => ({ group: GROUP, courseName: 'Royal Durban', holes: 18, played: 12, toPar: 5, others: 2, lastHoles: [10, 11, 12], lastPars: [4, 4, 3], lastStrokes: [5, 3, 5], asOf: NOW - 10 * MIN, ...extra });
const row = (uid, extra = {}) => pn.readPlaying(uid, raw(extra), NOW);

test('reading a summary: only a right one, for three hours', () => {
  assert.deepEqual(row('j'), { uid: 'j', ...raw() });
  assert.equal(pn.readPlaying('j', raw({ asOf: { toMillis: () => NOW } }), NOW).asOf, NOW);
  assert.ok(row('j', { asOf: NOW - 179 * MIN }));
  assert.equal(row('j', { asOf: NOW - 181 * MIN }), null);
  assert.equal(row('j', { asOf: NOW + 5 * MIN }).asOf, NOW, 'a clock that is ahead');
  assert.equal(row('j', { uidOfSomebody: 'x' }).uidOfSomebody, undefined);
  for (const bad of [{ group: 5 }, { courseName: null }, { holes: 12 }, { played: 19 }, { toPar: 'x' }, { others: 9 }, { lastHoles: null }, { lastPars: [4] }, { lastStrokes: [5, 3, '<b>'] }, { asOf: null }, { asOf: undefined }]) assert.equal(row('j', bad), null, JSON.stringify(bad));
  assert.equal(pn.readPlaying('j', null, NOW), null);
});

test('who plays with whom: only the viewer and their own friends have a name', () => {
  const names = (uid) => ({ j: 'Josh', a: 'Ann' })[uid];
  const together = [row('j'), row('a'), row('b', { group: 'z'.repeat(20) }), row('c', { courseName: 'Elsewhere' })];
  assert.deepEqual(pn.company(together[0], together, names, 'me'), { you: false, friends: [{ uid: 'a', name: 'Ann' }], rest: 1 });
  assert.deepEqual(pn.company(together[0], [...together, row('me')], names, 'me'), { you: true, friends: [{ uid: 'a', name: 'Ann' }], rest: 0 });
  assert.deepEqual(pn.company(together[2], together, names, 'me'), { you: false, friends: [], rest: 2 }); // Ann with sharing off is one of the others
  assert.equal(pn.company(row('j', { others: 0 }), together, names, 'me').rest, 0);
});

/* the player's note */
const ID = 'card-id-of-20-letter';
const entry = (extra = {}, card = {}) => ({ id: ID, ownerUid: 's1', code: '', player: 1, joined: true, card: cardOf(card), ...extra });
const change = (note, entries = [], own = 0) => pn.noteChange(note, { entries, own, now: NOW });

test('the note: nothing changes before the player agreed, or while it is off', () => {
  for (const note of [null, undefined, {}, { on: false }, { by: 's1' }]) assert.equal(change(note, [entry()]), null);
});

test('the note: a round they joined lets its scorer write, once', () => {
  assert.deepEqual(change({ on: true }, [entry()]), { permit: { by: 's1', round: ID }, end: false });
  assert.equal(change({ on: true, by: 's1', round: ID, at: NOW }, [entry()]), null);
  for (const no of [entry({ joined: false }), entry({ player: 0 }), entry({ card: null }), entry({}, { status: 'finished' }), entry({}, { startedAt: NOW - 11 * HOUR })]) assert.equal(change({ on: true }, [no]), null);
  const later = entry({ id: 'another-card-that-is-new', ownerUid: 's2' }, { startedAt: NOW - MIN });
  assert.equal(change({ on: true, by: 's1', round: ID, at: NOW }, [entry(), later]).permit.by, 's2', 'the round that started last');
});

test('the note: their own round takes the scorer\'s permission away', () => {
  assert.deepEqual(change({ on: true, by: 's1', round: ID, at: NOW }, [entry()], NOW - MIN), { permit: null, end: false });
  assert.equal(change({ on: true }, [entry()], NOW - MIN), null);
  assert.equal(change({ on: true }, [entry()], NOW - 2 * HOUR).permit.by, 's1', 'an own round that was left open this morning');
});

test('the note: while they wait for a round to start, an older one does not get in between', () => {
  const waits = { on: true, by: 's2', round: 'ABCD2345', at: NOW - 5 * MIN };
  assert.equal(change(waits), null);
  assert.equal(change(waits, [entry()]), null);
  assert.equal(change(waits, [], NOW - HOUR), null);
  assert.equal(change(waits, [entry({ id: 'the-card-that-started', ownerUid: 's2', code: 'ABCD2345' }, { startedAt: NOW - 6 * MIN })]).permit.round, 'the-card-that-started', 'also when the scorer\'s clock is behind');
  assert.deepEqual(change(waits, [], NOW), { permit: null, end: false });
  // they put the phone away, and have not opened the invite to the card
  const invited = entry({ joined: false, code: 'ABCD2345' });
  assert.equal(change({ ...waits, at: NOW - 2 * HOUR }, [invited]).permit.round, ID);
  assert.equal(change({ on: true }, [invited]), null, 'an invite is not enough');
  assert.equal(pn.noteChange({ on: true }, { entries: [invited], waited: 'ABCD2345', now: NOW }).permit.round, ID, 'but one to a round they joined is');
});

test('the note: it is cleared after the round, on leaving, and after twelve hours', () => {
  const note = { on: true, by: 's1', round: ID, at: NOW - HOUR };
  const over = { permit: null, end: true };
  assert.deepEqual(change(note, []), over);
  assert.deepEqual(change(note, [entry({}, { status: 'finished' })]), over);
  assert.equal(change(note, [entry({ card: null })]), null, 'its card is still loading');
  assert.deepEqual(change({ ...note, at: NOW - 13 * HOUR }, [entry({}, { startedAt: NOW - 13 * HOUR })]), over);
  assert.deepEqual(change({ on: true, by: 's1', round: 'ABCD2345', at: NOW - 13 * HOUR }), over);
  assert.equal(change({ ...note, round: 'ABCD2345', at: undefined }), null, 'its time is not known yet');
  assert.equal(change({ on: true }), null);
});

test('the note: turned off, only a scorer that another device gave is cleared', () => {
  assert.deepEqual(change({ on: false, by: 's1', round: ID, at: NOW }, [entry()]), { permit: null, end: true });
  assert.equal(change({ on: false }, [entry()]), null);
});

test('the note: the device that waited and another one come to the same answer', () => {
  const entries = [entry({ joined: false, code: 'ABCD2345' }), entry({ id: 'an-older-card-still-open', ownerUid: 's2' }, { startedAt: NOW - 9 * HOUR })];
  let note = { on: true };
  let changes = 0;
  for (let i = 0; i < 10; i++)
    for (const waited of ['ABCD2345', '']) {
      const next = pn.noteChange(note, { entries, waited, now: NOW });
      if (next) (note = { on: true, ...next.permit, at: NOW }), changes++;
    }
  assert.deepEqual([changes, note.round], [1, ID]);
});

test('the words', () => {
  assert.deepEqual([5, -2, 0, null].map(pn.scoreText), ['+5', '−2', 'Level', '–']);
  assert.deepEqual([5, -2, 0, null].map(pn.scoreSpoken), ['5 over par', '2 under par', 'level par', 'no score against par yet']);
  assert.deepEqual([pn.progressText({ played: 12, holes: 18 }), pn.progressText({ played: 0, holes: 9 })], ['After 12 of 18 holes', 'Just started']);
  const ann = { uid: 'a', name: 'Ann' };
  const says = (you, friends, rest) => pn.companyText({ you, friends, rest });
  assert.equal(says(true, [ann], 1), 'Playing with you, Ann and 1 other');
  assert.equal(says(false, [ann], 0), 'Playing with Ann');
  assert.equal(says(false, [], 2), 'Playing with 2 others');
  assert.equal(says(false, [], 0), 'Playing alone');
  assert.deepEqual([0, 0.9, 1, 10, 59, 60, 119, 120].map((m) => pn.updatedText(NOW - m * MIN, NOW)), ['just now', 'just now', '1 minute ago', '10 minutes ago', '59 minutes ago', '1 hour ago', '1 hour ago', '2 hours ago']);
});

test('the pieces: all in the button\'s name, quiet after an hour, and everything escaped', () => {
  const c = { you: false, friends: [{ uid: 'a', name: 'Ann' }], rest: 1 };
  assert.match(pn.rowHTML(row('j'), 'Josh', c, NOW), /aria-label="Josh, Royal Durban, 5 over par after 12 of 18 holes, playing with Ann and 1 other, updated 10 minutes ago"/);
  assert.doesNotMatch(pn.rowHTML(row('j'), 'Josh', c, NOW), /quiet|no signal/);
  assert.match(pn.rowHTML(row('j', { asOf: NOW - 70 * MIN }), 'Josh', c, NOW), /pn-dot quiet.*Updated 1 hour ago\. There may be no signal there\./s);
  const page = pn.friendHTML(row('j', { lastPars: [4, null, 3] }), 'Josh', c, NOW);
  assert.match(page, /Hole 10<\/span><b>5<\/b><span>Bogey.*Hole 11<\/span><b>3<\/b><span>&nbsp;.*Hole 12<\/span><b>5<\/b><span>Double bogey/s);
  assert.match(page, /data-act="open-friend" data-id="a">Ann<\/button> and 1 other.*Only Josh’s own score/s);
  assert.doesNotMatch(pn.friendHTML(row('j', { others: 0 }), 'Josh', { you: false, friends: [], rest: 0 }, NOW), /Only Josh/);
  const evil = '<img src=x onerror="a">';
  const state = { known: true, asked: true, on: true };
  const bad = row('"><i>', { courseName: evil });
  for (const html of [pn.rowHTML(bad, evil, { you: false, friends: [{ uid: evil, name: evil }], rest: 0 }, NOW), pn.friendHTML(bad, evil, { you: false, friends: [{ uid: evil, name: evil }], rest: 0 }, NOW), pn.homeHTML([bad], () => evil, NOW), pn.switchHTML(state, bad)]) assert.doesNotMatch(html, /<img|"><i>/);
});

test('Home: one friend, two and more, and nobody who has not been heard from for an hour', () => {
  const names = (uid) => ({ j: 'Josh', a: 'Ann', b: 'Bob' })[uid];
  const html = (...rows) => pn.homeHTML(rows, names, NOW).replace(/<[^>]+>/g, '');
  assert.equal(html(row('j')), 'Josh is playingRoyal Durban · +5 after 12 of 18 holes›');
  assert.equal(html(row('j', { played: 0, toPar: null })), 'Josh is playingRoyal Durban · just started›');
  assert.equal(html(row('j'), row('a', { asOf: NOW - 20 * MIN })), 'Josh and Ann are playing›');
  assert.equal(html(row('j', { asOf: NOW - 30 * MIN }), row('a'), row('b')), 'Ann and 2 other friends are playing›');
  assert.equal(html(), '');
  assert.equal(html(row('j', { asOf: NOW - 61 * MIN })), '');
});

test('the switch: unknown, not asked yet, on with what friends see, and off', () => {
  assert.match(pn.switchHTML({ known: false, asked: false, on: true }, null), /checked disabled/);
  assert.match(pn.switchHTML({ known: true, asked: false, on: true }, null), / checked>.*Handi asks you before the first time/s);
  assert.match(pn.switchHTML({ known: true, asked: true, on: true }, row('me')), /Friends see now: Royal Durban, \+5 after 12 of 18 holes\./);
  assert.doesNotMatch(pn.switchHTML({ known: true, asked: true, on: false }, null), / checked|asks you|see now/);
});
