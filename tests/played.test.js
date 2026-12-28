import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import * as lv from '../js/live.js';
import { calculate } from '../js/handicap.js';
import { countedScores } from '../js/hole-limit.js';
import { validPlayed, cardPart, withCardPart, handicapParts, completeNotes, missingNotes, followingNotes, toKeep } from '../js/played.js';

// The keeper's database is Firebase: in its place, one that each test sets up.
const fake = 'export const watchBadges = (...a) => globalThis.__db.watchBadges(...a); export const saveBadges = (...a) => globalThis.__db.saveBadges(...a); export const writeNotes = (...a) => globalThis.__db.writeNotes(...a); export const claimedOn = (...a) => globalThis.__db.claimedOn(...a);';
const hook = `export async function resolve(s, c, next) { return /played-firebase\\.js/.test(s) ? { url: 'data:text/javascript,' + encodeURIComponent(${JSON.stringify(fake)}), shortCircuit: true } : next(s, c); }`;
register('data:text/javascript,' + encodeURIComponent(hook));
let queue = [];
globalThis.requestIdleCallback = (fn) => queue.push(fn);
const { createKeeper } = await import('../js/played-keeper.js');

const WHS = { useCourseRatings: false, useCustomSelection: false, customBestCount: 8, customWindowCount: 20 };
const day = (n) => new Date(Date.UTC(2025, 0, 1) + n * 864e5).toISOString().slice(0, 10);
const today = new Date().toISOString().slice(0, 10);
const none = () => null;
const round = (i, over = 18, more = {}) => ({
  id: 'r' + String(i).padStart(4, '0'), date: day(i), courseId: 'c', holes: 18, score: 72 + over, par: 72, rating: 71.2, slope: 128,
  qualifying: true, holeScores: null, scorecardId: '', played: null, ...more,
});
const many = (n, more) => Array.from({ length: n }, (_, i) => round(i, 10 + (i % 9), more));
const PARS = Array(18).fill(4);
/** A finished card: `overs` is each player's strokes over par on every hole, null for one who did not finish. */
const card = (overs = [1, 1], extra = {}) => {
  let c = lv.newCard({
    ownerUid: 'u1', course: { id: 'c', name: 'Course' }, libraryCard: { pars: PARS, strokeIndex: null }, date: today, startedAt: 1, device: 'd',
    players: overs.map((_, p) => ({ name: 'P' + p, teeId: 'w', teeName: 'White' })),
  });
  c = { ...c, status: 'finished', players: c.players.map((x, p) => ({ ...x, strokes: overs[p] === null ? x.strokes : Array(18).fill(4 + overs[p]) })) };
  return { ...c, id: 'k1', ...extra };
};

test('a note is exactly what the contract says', () => {
  for (const v of [{ mode: 'overPar' }, { mode: 'differential', best: 8, of: 20, before: -1.2, after: 0, value: 12.3 }, { players: 1, scored: 0, handi: 0 }, { game: 'skins', won: false }, { game: 'par' }, { minutes: 45 }, { minutes: 720 }, { sections: '12,,' }, { sections: '52,41,,45,47,120' }])
    assert.ok(validPlayed(v), JSON.stringify(v));
  for (const v of [null, {}, [], 'x', { mode: 'x' }, { before: 1 }, { value: 2 }, { mode: 'overPar', best: 8 }, { mode: 'overPar', best: 0, of: 20 }, { mode: 'overPar', before: 1.25 }, { mode: 'overPar', after: '1' }, { players: 5 }, { scored: 4 }, { handi: -1 }, { handi: 1.5 }, { game: 'chess' }, { won: true }, { game: 'skins', won: 1 }, { players: 2, more: 1 }, { minutes: 44 }, { minutes: 721 }, { minutes: 90.5 }, ...['', ',,', ',,,,,', '40,40', '40,40,40,40', '11,40,40', '121,40,40', '40,040,40', '4e1,40,40', ' 40,40,40', [40, 40, 40], 40].map((sections) => ({ sections }))])
    assert.ok(!validPlayed(v), JSON.stringify(v));
});

test('the card part: who was on it, whose score was kept and who has Handi', () => {
  const c = card([1, 2, null, 0]);
  assert.deepEqual(cardPart(c, 0, null), { players: 4, scored: 2 });
  assert.deepEqual(cardPart(c, 0, [1, 3]), { players: 4, scored: 2, handi: 2 });
  assert.deepEqual(cardPart(c, 1, [1, 3]), { players: 4, scored: 0, handi: 2 }); // the owner and the other one who joined
  assert.deepEqual(cardPart(c, 1, []), { players: 4, scored: 0, handi: 1 });
  assert.deepEqual(cardPart(card([1]), 0, null), { players: 1, scored: 0, handi: 0 });
  assert.deepEqual(cardPart(c, 7, null), {});
});

test('how long the round took goes with a full round, and is filled in with the rest', () => {
  const c = card([1, null], { startedAt: 0, endedAt: 233 * 60000 });
  assert.equal(cardPart(c, 0, []).minutes, 233);
  assert.ok(!('minutes' in cardPart(c, 1, [])), 'no round');
  assert.ok(!('minutes' in cardPart(card([1]), 0, [])), 'a card from before');
  assert.ok(validPlayed(cardPart(c, 0, [])));
  const front = { ...c, players: [{ ...c.players[0], strokes: c.players[0].strokes.map((v, i) => (i < 9 ? v : null)) }] };
  assert.ok(!('minutes' in cardPart(front, 0, [])), 'one nine of a longer round');
  const r = round(0, 9, { scorecardId: 'k1', qualifying: false });
  assert.equal(completeNotes([r], { settings: WHS, strokeIndexOf: none, cardOf: () => ({ card: c, player: 0, claimed: [] }) }).get(r.id).minutes, 233);
});

test('the time of every three holes goes with the time of the round', () => {
  const times = Array.from({ length: 18 }, (_, i) => (i === 5 ? 210 : (i + 1) * 12)).join(',');
  const c = card([1, 2, null], { startedAt: 0, endedAt: 216 * 60000, times });
  assert.equal(cardPart(c, 0, []).sections, '36,,,36,36,36');
  assert.equal(cardPart(c, 1, []).sections, '36,,,36,36,36', 'also for somebody who joined');
  assert.ok(!('sections' in cardPart(c, 2, [])), 'no round');
  assert.ok(validPlayed(cardPart(c, 0, [])));
  assert.ok(!('sections' in cardPart({ ...c, endedAt: 900 * 60000 }, 0, [])), 'no time, no parts');
  assert.ok(!('sections' in cardPart({ ...c, times: undefined }, 0, [])), 'a card from before');
  const front = { ...c, players: [{ ...c.players[0], strokes: c.players[0].strokes.map((v, i) => (i < 9 ? v : null)) }] };
  assert.ok(!('sections' in cardPart(front, 0, [])), 'one nine of a longer round');
  const r = round(0, 9, { scorecardId: 'k1', qualifying: false });
  const sources = { settings: WHS, strokeIndexOf: none, cardOf: () => ({ card: c, player: 0, claimed: [] }) };
  assert.equal(completeNotes([r], sources).get(r.id).sections, '36,,,36,36,36');
  const part = cardPart(c, 0, []);
  assert.deepEqual(toKeep([{ ...r, played: part }], {}), { [r.id]: part });
  assert.equal(completeNotes([r], { ...sources, cardOf: none, kept: { [r.id]: part } }).get(r.id).sections, '36,,,36,36,36', 'from the copy that is kept');
  assert.equal(withCardPart({ ...part, mode: 'overPar' }, { players: 3, scored: 1 }).sections, undefined, 'a correction replaces it');
});

test('a game is won only by one leading row of several', () => {
  const play = (overs, type = 'stroke', more = {}) => card(overs, { format: { type, ...more } });
  assert.deepEqual(cardPart(play([0, 1]), 0, []), { players: 2, scored: 1, handi: 0, game: 'stroke', won: true });
  assert.equal(cardPart(play([0, 1]), 1, []).won, false);
  assert.equal(cardPart(play([1, 1]), 0, []).won, false); // shared
  assert.equal(cardPart(play([1, 1], 'match'), 0, []).won, false); // halved
  assert.equal(cardPart(play([1], 'stableford'), 0, []).won, false); // alone
  const pairs = play([0, 0, 1, 1], 'bestball', { sides: [0, 0, 1, 1] });
  assert.deepEqual([0, 1, 2].map((p) => cardPart(pairs, p, []).won), [true, true, false]);
  assert.ok(!('game' in cardPart(play([0, null]), 0, []))); // not finished
});

test('correcting a card replaces the card part, keeps the rest, and handi never goes down', () => {
  const note = { mode: 'overPar', value: 3, players: 2, scored: 1, handi: 1, game: 'match', won: true };
  assert.deepEqual(withCardPart(note, { players: 2, scored: 1 }), { mode: 'overPar', value: 3, players: 2, scored: 1, handi: 1 });
  assert.equal(withCardPart(note, { players: 2, scored: 1, handi: 0 }).handi, 1);
  assert.equal(withCardPart(null, {}), null);
  assert.deepEqual(withCardPart(null, { players: 1, scored: 0, handi: 0 }), { players: 1, scored: 0, handi: 0 });
});

test('the handicap part is the handicap going in, just after, and what the round counted as', () => {
  const rounds = many(8);
  const parts = handicapParts(rounds, WHS, none);
  assert.equal(parts.get('r0000').before, undefined);
  assert.equal(parts.get('r0000').after, undefined);
  const r = parts.get('r0007');
  assert.equal(r.before, Math.round(calculate(rounds.slice(0, 7), WHS).handicap * 10) / 10);
  assert.equal(r.after, Math.round(calculate(rounds, WHS).handicap * 10) / 10);
  assert.equal(r.value, 17);
  assert.equal(r.mode, 'overPar');
  assert.ok([...parts.values()].every(validPlayed));
  const custom = handicapParts(rounds, { ...WHS, useCustomSelection: true, customBestCount: 1, customWindowCount: 3 }, none).get('r0007');
  assert.deepEqual([custom.best, custom.of], [1, 3]);
  const skipped = handicapParts([round(0), round(1, 2, { holes: 9 }), round(2, 2, { qualifying: false })], WHS, none);
  assert.deepEqual([...skipped.keys()], ['r0000']);
  assert.equal(handicapParts([round(0, 9, { rating: null })], { ...WHS, useCourseRatings: true }, none).get('r0000').value, undefined);
});

test('very high holes count as the limit, as in the app', () => {
  const holes = [8, ...Array(17).fill(0)];
  const rounds = [round(0, 8, { holeScores: holes })];
  const counted = countedScores(rounds, WHS, none).get('r0000').overPar.score;
  assert.equal(handicapParts(rounds, WHS, none).get('r0000').value, counted - 72);
  assert.ok(counted < 80);
});

test('completeNotes: nothing is worked out when every stored note is complete, and it is quick when none is', () => {
  const done = many(500, { played: { mode: 'overPar' } });
  let asked = 0;
  const strokeIndexOf = () => (asked++, null);
  const holes = done.map((r) => ({ ...r, holeScores: Array(18).fill(1) }));
  assert.equal(completeNotes(holes, { settings: null, strokeIndexOf }).size, 500);
  assert.equal(asked, 0);
  const bare = many(500, { holeScores: Array(18).fill(1) });
  const start = performance.now();
  assert.equal(completeNotes(bare, { settings: WHS, strokeIndexOf: none }).size, 500);
  assert.ok(performance.now() - start < 1000);
});

test('filling in only adds: what is stored stays, handi may rise for two weeks, and a note from a newer app is left alone', () => {
  const k = card([1, 1, 1]);
  const cardOf = () => ({ card: k, player: 0, claimed: [1, 2] });
  const now = Date.now();
  const src = { settings: WHS, strokeIndexOf: none, cardOf };
  const stored = { mode: 'differential', value: 99.9, players: 3, scored: 1, handi: 1 };
  const recent = round(0, 18, { date: today, scorecardId: 'k1', played: stored });
  assert.deepEqual(missingNotes([recent], src, { now }), [{ id: 'r0000', played: { ...stored, handi: 2 } }]);
  assert.deepEqual(missingNotes([{ ...recent, date: day(0) }], src, { now }), []);
  assert.deepEqual(missingNotes([{ ...recent, played: { players: 2, later: 1 } }], src, { now }), []);
  const [only] = missingNotes([{ ...recent, played: { players: 3 } }], src, { now });
  assert.deepEqual([only.played.players, only.played.scored, only.played.handi, only.played.mode], [3, 2, 2, 'overPar']);
  // no card: what was kept
  const kept = { r0000: { players: 2, scored: 1, handi: 1, game: 'match', won: true } };
  assert.deepEqual(completeNotes([{ ...recent, played: null }], { ...src, cardOf: none, kept }).get('r0000').game, 'match');
  // the claims are not known: handi comes from what was kept
  const unknown = completeNotes([{ ...recent, played: null }], { ...src, cardOf: () => ({ card: k, player: 0, claimed: null }), kept });
  assert.equal(unknown.get('r0000').handi, 1);
  assert.ok(!('game' in unknown.get('r0000'))); // the card says there was none
});

test('following a correction: the changed round and later ones, each with its own settings, only where they differ', () => {
  const filled = (rounds, settings = WHS) => rounds.map((r) => ({ ...r, played: handicapParts(rounds, settings, none).get(r.id) || r.played }));
  const rounds = filled(many(10));
  const src = { strokeIndexOf: none };
  assert.deepEqual(followingNotes(rounds, rounds, src), []);
  assert.deepEqual(followingNotes(rounds, rounds.map((r) => ({ ...r, played: null, notes: 'x' })), src), []);
  const edited = rounds.map((r, i) => (i === 5 ? { ...r, score: 72 } : r));
  const out = followingNotes(rounds, edited, src);
  assert.equal(out[0].id, 'r0005');
  assert.ok(out.every((x) => x.id >= 'r0005' && validPlayed(x.played)));
  const applied = edited.map((r) => ({ ...r, played: out.find((x) => x.id === r.id)?.played || r.played }));
  assert.deepEqual(applied.map((r) => r.played), filled(edited).map((r) => r.played));
  assert.deepEqual(followingNotes(edited, applied, src), []);
  // deleted, then an old round added
  assert.ok(followingNotes(rounds, rounds.filter((r) => r.id !== 'r0002'), src).every((x) => x.id > 'r0002'));
  const added = [...rounds.slice(0, 4), round(3, 0, { id: 'new' }), ...rounds.slice(4)];
  assert.ok(followingNotes(rounds, added, src).some((x) => x.id === 'r0004'));
  // a round stored with other settings keeps them
  const own = rounds.map((r, i) => (i === 9 ? { ...r, played: { ...r.played, mode: 'differential' } } : r));
  assert.equal(followingNotes(own, own.map((r, i) => (i === 5 ? { ...r, score: 72 } : r)), src).find((x) => x.id === 'r0009').played.mode, 'differential');
});

test('following: a round that no longer qualifies or became 9 holes loses its handicap part', () => {
  const rounds = many(5).map((r) => ({ ...r, played: { mode: 'overPar', value: 1, players: 2, scored: 1 } }));
  const after = rounds.map((r, i) => (i === 3 ? { ...r, holes: 9 } : i === 4 ? { ...r, qualifying: false, played: { mode: 'overPar' } } : r));
  const out = followingNotes(rounds, after, { strokeIndexOf: none });
  assert.deepEqual(out.find((x) => x.id === 'r0003').played, { players: 2, scored: 1 });
  assert.equal(out.find((x) => x.id === 'r0004').played, null);
});

test('toKeep: the card parts that are not kept yet, without losing a handi', () => {
  const part = { players: 2, scored: 1, handi: 1 };
  const rounds = [round(0, 1, { scorecardId: 'a', played: { mode: 'overPar', ...part } }), round(1, 1, { played: part }), round(2, 1, { scorecardId: 'b' })];
  assert.deepEqual(toKeep(rounds, {}), { r0000: part });
  assert.deepEqual(toKeep(rounds, { r0000: part }), {});
  assert.deepEqual(toKeep([{ ...rounds[0], played: { players: 2, scored: 1 } }], { r0000: part }), {});
});

/* --------------------------------------------------------------- the keeper */

const settle = async () => {
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setImmediate(r));
    const waiting = queue;
    queue = [];
    waiting.forEach((fn) => fn());
  }
};

/** An app with a database: writes come back to the rounds, as Firestore's listeners bring them. */
function world(rounds, { cards = [], joined = [], claimed = {}, badges = {}, refuse = [] } = {}) {
  const w = {
    rounds, cards, joined, ready: true, courses: true, strokeIndexOf: none, settings: WHS, writes: [], saves: [], reads: [], drawn: 0, listening: null,
    badges: { pins: [], seen: false, kept: {}, ...badges },
  };
  globalThis.__db = {
    watchBadges(uid, changed) {
      w.listening = changed;
      setImmediate(() => changed(structuredClone(w.badges)));
      return () => (w.listening = null);
    },
    async saveBadges(uid, patch) {
      w.saves.push(patch);
      w.badges = { ...w.badges, ...patch, kept: { ...w.badges.kept, ...patch.kept } };
      w.listening?.(structuredClone(w.badges));
    },
    async writeNotes(uid, list) {
      w.writes.push(list);
      const taken = list.filter((x) => !refuse.includes(x.id));
      w.rounds = w.rounds.map((r) => {
        const x = taken.find((t) => t.id === r.id);
        return x ? { ...r, played: x.played } : r;
      });
      setImmediate(() => w.keeper.changed());
      return list.filter((x) => refuse.includes(x.id)).map((x) => x.id);
    },
    async claimedOn(id) {
      w.reads.push(id);
      if (claimed[id] instanceof Error) throw claimed[id];
      return claimed[id] || [];
    },
  };
  w.keeper = createKeeper({
    rounds: () => w.rounds,
    settings: () => w.settings,
    strokeIndexOf: (r) => w.strokeIndexOf(r),
    courses: () => w.courses,
    ownCards: () => w.cards,
    joinedCards: () => w.joined,
    ready: () => w.ready,
    changed: () => w.drawn++,
  });
  w.change = async (next) => {
    if (next) w.rounds = next;
    w.keeper.changed();
    await settle();
  };
  return w;
}
const start = async (w) => {
  w.keeper.start('u1');
  await settle();
  return w;
};
const fromCard = (more = {}) => round(400, 18, { id: 'sc-k1', date: today, scorecardId: 'k1', ...more });

test('keeper: fills in once, and doing it again writes nothing', async () => {
  const w = await start(world([...many(6), fromCard()], { cards: [card([1, 1])], claimed: { k1: [1] } }));
  // the round from a card waits until it is known who is on it
  assert.deepEqual(w.writes.map((x) => x.length), [6, 1]);
  assert.equal(w.rounds.at(-1).played.handi, 1);
  assert.deepEqual(w.badges.kept, { 'sc-k1': { players: 2, scored: 1, handi: 1 } });
  await w.change();
  assert.equal(w.writes.length, 2);
  assert.equal(w.saves.length, 1);
  assert.deepEqual(w.reads, ['k1']);
  w.keeper.stop();
});

test('keeper: an edit, a delete, an old round and a restore are followed; changed settings write nothing', async () => {
  const w = await start(world(many(8)));
  const base = w.rounds;
  w.settings = { ...WHS, useCourseRatings: true };
  await w.change();
  assert.equal(w.writes.length, 1);
  await w.change(base.map((r, i) => (i === 4 ? { ...r, score: 72 } : r)));
  assert.equal(w.writes.at(-1)[0].id, 'r0004');
  assert.ok(w.writes.at(-1).every((x) => x.played.mode === 'overPar'));
  let n = w.writes.length;
  const gone = w.rounds[1];
  await w.change(w.rounds.filter((r) => r !== gone));
  w.keeper.forget(gone.id);
  assert.ok(w.writes.length > n && w.writes.at(-1).every((x) => x.id !== gone.id));
  n = w.writes.length;
  await w.change([w.rounds[0], gone, ...w.rounds.slice(1)]);
  assert.ok(w.writes.length > n);
  n = w.writes.length;
  await w.change([round(0, 0, { id: 'old', date: '2024-05-01' }), ...w.rounds]);
  assert.ok(w.writes.length > n);
  assert.ok(w.rounds.every((r) => validPlayed(r.played)));
  assert.equal(w.rounds[0].played.mode, 'differential'); // the new round, with the settings of today
  w.keeper.stop();
});

test('keeper: an old version that drops the note gets the card part back, from the card or from kept', async () => {
  const w = await start(world([fromCard()], { cards: [card([1, 1], { format: { type: 'stroke' } })], claimed: { k1: [1] } }));
  const note = w.rounds[0].played;
  await w.change([{ ...w.rounds[0], played: null }]);
  assert.deepEqual(w.rounds[0].played, note);
  w.cards = []; // the card was deleted
  await w.change([{ ...w.rounds[0], played: null }]);
  assert.deepEqual(w.rounds[0].played, note);
  w.keeper.stop();
});

test('keeper: a joined round, a looker, and no signal for the claims', async () => {
  const theirs = card([1, 1, 1], { entry: { player: 2 } });
  const w = await start(world([fromCard()], { cards: [], joined: [theirs], claimed: { k1: Object.assign(new Error('x'), { code: 'unavailable' }) } }));
  assert.deepEqual([w.rounds[0].played.players, w.rounds[0].played.scored, w.rounds[0].played.handi], [3, 0, undefined]);
  assert.deepEqual(w.reads, ['k1']);
  w.ready = false;
  await w.change();
  w.ready = true;
  globalThis.__db.claimedOn = async () => [2];
  await w.change();
  assert.equal(w.rounds[0].played.handi, 1); // the owner
  w.keeper.stop();
});

test('keeper: nothing is filled in until ready and the cards are there, but a correction is still followed', async () => {
  const w = world(many(5));
  w.ready = false;
  await start(w);
  assert.equal(w.writes.length, 0);
  assert.equal(w.keeper.notes().size, 5);
  w.ready = true;
  w.cards = null;
  await w.change();
  assert.equal(w.writes.length, 0);
  w.cards = [];
  await w.change();
  assert.equal(w.writes.length, 1);
  w.ready = false;
  await w.change(w.rounds.map((r, i) => (i === 1 ? { ...r, score: 72 } : r)));
  assert.equal(w.writes.length, 2);
  w.keeper.stop();
});

test('keeper: without the courses nothing is followed or written, and a correction seen meanwhile is followed later', async () => {
  const w = await start(world(many(5)));
  assert.equal(w.writes.length, 1);
  w.courses = false;
  await w.change(w.rounds.map((r, i) => (i === 1 ? { ...r, score: 72 } : r)));
  await w.change();
  assert.equal(w.writes.length, 1);
  w.courses = true;
  await w.change();
  assert.equal(w.writes.length, 2);
  assert.ok(w.writes[1].some((x) => x.id === 'r0001'));
  w.keeper.stop();
});

test('keeper: an old copy of the rounds, then the server\'s, writes nothing worked out without stroke indexes', async () => {
  const w = world(many(3));
  w.courses = false;
  w.ready = false;
  await start(w);
  w.ready = true;
  await w.change(many(5)); // the server has more than the phone had
  assert.equal(w.writes.length + w.saves.length, 0);
  let asked = 0;
  w.strokeIndexOf = () => (asked++, null);
  w.courses = true;
  await w.change();
  assert.equal(w.writes.length, 1);
  assert.equal(w.writes[0].length, 5);
  w.keeper.stop();
});

test('keeper: nothing is written before the badges document has answered', async () => {
  const w = world(many(3));
  globalThis.__db.watchBadges = () => () => {};
  await start(w);
  assert.equal(w.keeper.loaded(), false);
  assert.equal(w.writes.length + w.saves.length, 0);
  w.keeper.stop();
});

test('keeper: a refused write is not sent again and again', async () => {
  const w = await start(world(many(3), { refuse: ['r0001'] }));
  await w.change();
  await w.change();
  assert.equal(w.writes.length, 1);
  w.keeper.stop();
});

test('keeper: signing out in the middle writes nothing afterwards', async () => {
  let answer;
  const w = world([fromCard()], { cards: [card([1, 1])] });
  globalThis.__db.claimedOn = () => new Promise((resolve) => (answer = resolve));
  await start(w);
  const writes = w.writes.length;
  w.keeper.stop();
  answer([1]);
  await w.change();
  assert.equal(w.writes.length, writes);
  assert.equal(w.listening, null);
  assert.equal(w.keeper.notes().size, 0);
  assert.equal(w.keeper.loaded(), false);
});

test('keeper: pins and the first visit', async () => {
  const w = await start(world([], { badges: { pins: ['ace'] } }));
  assert.deepEqual([w.keeper.pins(), w.keeper.seen(), w.keeper.loaded()], [['ace'], false, true]);
  w.keeper.setPins(['a', 'b', 'c', 'd']);
  w.keeper.markSeen();
  w.keeper.markSeen();
  await settle();
  assert.deepEqual(w.saves, [{ pins: ['a', 'b', 'c'] }, { seen: true }]);
  assert.deepEqual([w.keeper.pins(), w.keeper.seen()], [['a', 'b', 'c'], true]);
  assert.ok(w.drawn > 0);
  w.keeper.stop();
});

test('what friends read carries the badges and the pins only when the rules would take them', async () => {
  const { buildShared } = await import('../js/profile.js');
  const doc = buildShared({ name: 'A', badges: 'greens 24 11 3 0,ace 0 0 0 1', pins: ['ace', 'greens'] });
  assert.equal(doc.badges, 'greens 24 11 3 0,ace 0 0 0 1');
  assert.deepEqual(doc.pins, ['ace', 'greens']);
  const bare = buildShared({ name: 'A', badges: '', pins: [] });
  assert.ok(!('badges' in bare) && !('pins' in bare));
  const bad = buildShared({ name: 'A', badges: 'x'.repeat(2501), pins: ['Ace 1'] });
  assert.ok(!('badges' in bad) && !('pins' in bad));
});

test('keeper: a waiting job runs at once when the app is put away, and only once', async () => {
  const w = await start(world(many(8)));
  const base = w.rounds;
  const n = w.writes.length;
  w.rounds = base.map((r, i) => (i === 4 ? { ...r, score: 72 } : r));
  w.keeper.changed();
  w.keeper.flush(); // before any idle time
  assert.equal(w.writes.length, n + 1);
  w.keeper.flush();
  await settle();
  assert.equal(w.writes.length, n + 1);
  w.keeper.stop();
});

test('keeper: stopped, as while an account is deleted, it writes nothing; started again it carries on', async () => {
  const w = world(many(6));
  w.keeper.start('u1');
  w.keeper.stop();
  await settle();
  w.keeper.changed();
  w.keeper.flush();
  w.keeper.setPins(['ace']);
  await settle();
  assert.deepEqual([w.writes.length, w.saves.length], [0, 0]);
  await start(w);
  assert.equal(w.writes.length, 1);
  w.keeper.stop();
});

test('keeper: notes that cannot be read are empty and marked, not an error', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const w = world(many(6));
  w.courses = false;
  await start(w);
  Object.defineProperty(w, 'settings', { get: () => { throw new Error('no'); } });
  w.keeper.changed();
  const notes = w.keeper.notes();
  assert.deepEqual([notes.size, notes.failed], [0, true]);
  w.keeper.stop();
});
