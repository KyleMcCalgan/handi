// The note `played` on a round: what the badges need to know that a round does not say by itself. Section 3 of
// docs/badges-contract.md says what is in it and when it is written. Pure, no DOM and no Firebase (tests/played.test.js).
//
// It has two parts. The handicap part (mode, best, of, before, after, value) is for qualifying 18-hole rounds. The card
// part (players, scored, handi, game, won, minutes, sections) is for rounds from a scorecard.
//
// Rounds are in the shape of rebuild() in js/app.js, oldest first, with `played` as it is stored (or null).

import { calculate, valueOf } from './handicap.js?v=20270102-1';
import { countedScores } from './hole-limit.js?v=20270102-1';
import { scoreFields, roundMinutes, sectionMinutes, SECTION_MINUTES } from './live.js?v=20270102-1';
import { FORMATS, standing, teamScore } from './formats.js?v=20270102-1';

const HANDICAP_KEYS = ['mode', 'best', 'of', 'before', 'after', 'value'];
const CARD_KEYS = ['players', 'scored', 'handi', 'game', 'won', 'minutes', 'sections'];
const RAISE_DAYS = 14; // friends often join a finished card, so `handi` may still go up for this long

const whole = (v, low, high) => Number.isInteger(v) && v >= low && v <= high;
const oneDecimal = (v) => typeof v === 'number' && Math.abs(v) < 10000 && Math.abs(v * 10 - Math.round(v * 10)) < 1e-6;
/** How long every three holes took, as the note keeps it: '52,41,,45,47,39', with nothing where it is not known. */
export const sectionsText = (list) => list.map((v) => v ?? '').join(',');
/** The numbers of such a text, null where one is not known, or null when it is not one. */
export function readSections(text) {
  if (typeof text !== 'string' || !/^([1-9]\d+)?(,([1-9]\d+)?)*$/.test(text)) return null;
  const list = text.split(',').map((v) => (v ? Number(v) : null));
  const known = list.filter((v) => v !== null);
  return [3, 6].includes(list.length) && known.length && known.every((v) => whole(v, ...SECTION_MINUTES)) ? list : null;
}
const CHECKS = {
  mode: (v) => v === 'differential' || v === 'overPar',
  best: (v) => whole(v, 1, 20),
  of: (v) => whole(v, 1, 20),
  before: oneDecimal,
  after: oneDecimal,
  value: oneDecimal,
  players: (v) => whole(v, 1, 4),
  scored: (v) => whole(v, 0, 3),
  handi: (v) => whole(v, 0, 3),
  game: (v) => v !== 'scramble' && FORMATS.some((f) => f.type === v), // a scramble is nobody's round, so no note can have it
  won: (v) => typeof v === 'boolean',
  minutes: (v) => whole(v, 45, 720),
  sections: (v) => readSections(v) !== null,
};

/** Exactly the table of the contract. firestore.rules (validPlayedNote) says the same. */
export function validPlayed(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const keys = Object.keys(v);
  if (!keys.length || !keys.every((k) => Object.hasOwn(CHECKS, k) && CHECKS[k](v[k]))) return false;
  if (!('mode' in v) && HANDICAP_KEYS.some((k) => k in v)) return false;
  if ('best' in v !== 'of' in v) return false;
  return !('won' in v) || 'game' in v;
}

const pick = (from, keys) => Object.fromEntries(keys.filter((k) => from?.[k] !== undefined).map((k) => [k, from[k]]));
/** The card part of a note, or {} when there is none (or the note is not right). */
export const cardKeys = (note) => (validPlayed(note) ? pick(note, CARD_KEYS) : {});
const same = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);
const round1 = (n) => Math.round(n * 10) / 10 + 0; // + 0: never -0
const qualifies = (r) => Boolean(r.qualifying) && r.holes !== 9;
/** May `handi` of this round still go up? */
export const mayRise = (r, now) => Number.isFinite(now) && String(r.date) >= new Date(now - RAISE_DAYS * 864e5).toISOString().slice(0, 10);

/**
 * The card part of player `player`'s round. `claimed` are the places (0 to 3) held by an account, or null when nobody
 * knows, which leaves `handi` out. The owner (place 0) always has one.
 */
export function cardPart(card, player, claimed = null) {
  if (!card?.players?.[player] || teamScore(card)) return {}; // the score of a team is nobody's round
  const players = Math.min(4, card.players.length);
  const fields = (p) => {
    try {
      return scoreFields(card, p);
    } catch {
      return null;
    }
  };
  const part = { players, scored: player === 0 ? card.players.slice(1, 4).filter((_, i) => fields(i + 1)).length : 0 };
  if (players === 1) part.handi = 0;
  else if (claimed) {
    const held = new Set([0, ...claimed.map(Number)]);
    part.handi = card.players.slice(0, 4).filter((_, p) => p !== player && held.has(p)).length;
  }
  const minutes = roundMinutes(card);
  if (minutes && fields(player)?.holes === card.holes) {
    part.minutes = minutes; // not for one nine of a longer round
    const sections = sectionMinutes(card);
    if (sections) part.sections = sectionsText(sections);
  }
  if (card.format) {
    let stands = null;
    try {
      stands = standing({ ...card, status: 'finished' });
    } catch {
      /* a game that cannot be worked out counts as none */
    }
    if (stands?.done) {
      const leading = stands.rows.filter((x) => x.lead);
      part.game = stands.type;
      part.won = stands.rows.length > 1 && leading.length === 1 && leading[0].players.includes(player);
    }
  }
  return part;
}

/** A card was saved or corrected: `note` with its card part replaced by `part`. `handi` never goes down. Null when empty. */
export function withCardPart(note, part) {
  const old = validPlayed(note) ? note : {};
  if (!Object.keys(part).length) return validPlayed(note) ? note : null;
  const out = { ...pick(old, HANDICAP_KEYS), ...part };
  if (old.handi !== undefined) out.handi = Math.max(old.handi, out.handi ?? 0);
  return Object.keys(out).length ? out : null;
}

/* ------------------------------------------------------- the handicap part */

const ownOf = (settings) => ({
  mode: settings.useCourseRatings ? 'differential' : 'overPar',
  ...(settings.useCustomSelection ? { best: settings.customBestCount, of: settings.customWindowCount } : {}),
});
const settingsOf = ({ mode, best, of }) => ({
  useCourseRatings: mode === 'differential',
  useCustomSelection: best !== undefined,
  customBestCount: best,
  customWindowCount: of,
});

/** The handicap part of the rounds in `wanted` (id -> { mode, best?, of? }) that qualify. */
function partsOf(rounds, wanted, strokeIndexOf) {
  const out = new Map();
  const groups = new Map(); // one walk through the rounds for each way of calculating
  for (const r of rounds) {
    const own = qualifies(r) && wanted.get(r.id);
    if (!own) continue;
    const key = `${own.mode} ${own.best} ${own.of}`;
    if (!groups.has(key)) groups.set(key, { own, ids: new Set() });
    groups.get(key).ids.add(r.id);
  }
  for (const { own, ids } of groups.values()) {
    const settings = settingsOf(own);
    const counted = countedScores(rounds, settings, strokeIndexOf);
    const before = [];
    let left = ids.size;
    for (const r of rounds) {
      if (!left) break;
      if (!qualifies(r)) continue;
      const x = { ...r, counted: counted.get(r.id) };
      if (!ids.has(r.id)) {
        before.push(x);
        continue;
      }
      left--;
      const part = pick(own, ['mode', 'best', 'of']);
      const going = calculate(before, settings).handicap;
      before.push(x);
      const after = calculate(before, settings).handicap;
      const value = valueOf(x, settings);
      if (Number.isFinite(going)) part.before = round1(going);
      if (Number.isFinite(after)) part.after = round1(after);
      if (Number.isFinite(value)) part.value = round1(value);
      // a number no note can hold is left out
      for (const key of ['before', 'after', 'value']) if (key in part && !oneDecimal(part[key])) delete part[key];
      out.set(r.id, part);
    }
  }
  return out;
}

/** Map id -> handicap part, for every qualifying 18-hole round. `own` (id -> { mode, best?, of? }) is used instead of `settings`. */
export function handicapParts(rounds, settings, strokeIndexOf, own = null) {
  const today = ownOf(settings);
  return partsOf(rounds, new Map(rounds.map((r) => [r.id, own?.get(r.id) || today])), strokeIndexOf);
}

/* ------------------------------------------------------------- filling in */

/** Does the card part of this round's note still lack something? */
export const lacksCard = (r, note, now) =>
  Boolean(r.scorecardId) && (note.players === undefined || note.scored === undefined || note.handi === undefined || (note.handi < note.players - 1 && mayRise(r, now)));

/** `note` with what the card, or else `kept`, can add to it. What is there stays, except that `handi` may go up. */
function addCard(r, note, cardOf, kept, now) {
  const found = cardOf?.(r);
  const fromCard = found ? cardPart(found.card, found.player, found.claimed) : {};
  const held = cardKeys(kept?.[r.id]);
  const source = Object.keys(fromCard).length ? fromCard : held;
  if (source.handi === undefined && held.handi !== undefined) source.handi = held.handi;
  const out = { ...note };
  for (const key of ['players', 'scored', 'handi', 'game', 'minutes', 'sections']) if (out[key] === undefined && source[key] !== undefined) out[key] = source[key];
  if (out.won === undefined && source.won !== undefined && out.game === source.game) out.won = source.won;
  if (source.handi > out.handi && mayRise(r, now)) out.handi = source.handi;
  return out;
}

/**
 * Map id -> the whole note of every round that has one, stored or not. `cardOf(round)` gives { card, player, claimed } or
 * null. With `now`, `handi` of a recent round may go up. Stored values win, and no handicap is worked out when every
 * stored note is complete.
 */
export function completeNotes(rounds, { settings, strokeIndexOf, cardOf, kept, now }) {
  const out = new Map();
  const lacking = new Map(); // id -> how to work its handicap part out
  let today = null;
  for (const r of rounds) {
    let note = validPlayed(r.played) ? { ...r.played } : {};
    if (lacksCard(r, note, now)) note = addCard(r, note, cardOf, kept, now);
    if (qualifies(r) && !note.mode) lacking.set(r.id, (today ||= ownOf(settings)));
    out.set(r.id, note);
  }
  if (lacking.size) for (const [id, part] of partsOf(rounds, lacking, strokeIndexOf)) out.set(id, { ...part, ...out.get(id) });
  for (const [id, note] of out) if (!Object.keys(note).length) out.delete(id);
  return out;
}

/** The rounds whose stored note lacks something: [{ id, played }] with the whole note to store. */
export function missingNotes(rounds, sources, { now } = {}) {
  const notes = completeNotes(rounds, { ...sources, now });
  const list = [];
  for (const r of rounds) {
    const note = notes.get(r.id);
    // a stored note this version cannot read (a newer app wrote it) is left alone
    if (!note || (r.played && !validPlayed(r.played)) || !validPlayed(note)) continue;
    if (Object.keys(note).some((k) => r.played?.[k] !== note[k])) list.push({ id: r.id, played: note });
  }
  return list;
}

/* -------------------------------------------------- following a correction */

// what the handicap is worked out from: a change to anything else moves nothing
const facts = (r) => JSON.stringify([r.date, r.courseId, r.holes, r.score, r.par, r.rating, r.slope, r.qualifying, r.holeScores]);
const earlier = (a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id));

/**
 * After a round was added, edited, deleted or restored: the handicap part of that round and every later one again, each
 * with its own stored settings. [{ id, played }] for those that differ; `played` null takes an empty note away.
 */
export function followingNotes(before, after, { strokeIndexOf }) {
  const old = new Map(before.map((r) => [r.id, r]));
  const now = new Set(after.map((r) => r.id));
  const changed = before.filter((r) => !now.has(r.id));
  for (const r of after) {
    const was = old.get(r.id);
    if (!was) changed.push(r);
    else if (facts(was) !== facts(r)) changed.push(was, r);
  }
  if (!changed.length) return [];
  const from = changed.sort(earlier)[0];
  const stored = after.filter((r) => earlier(r, from) >= 0 && validPlayed(r.played) && r.played.mode);
  const parts = partsOf(after, new Map(stored.map((r) => [r.id, pick(r.played, ['mode', 'best', 'of'])])), strokeIndexOf);
  const list = [];
  for (const r of stored) {
    const note = { ...parts.get(r.id), ...pick(r.played, CARD_KEYS) };
    if (!same(note, r.played)) list.push({ id: r.id, played: Object.keys(note).length ? note : null });
  }
  return list;
}

/* ------------------------------------------------------------------- kept */

/** The card parts that `kept` (round id -> card part) lacks or has wrong. */
export function toKeep(rounds, kept) {
  const out = {};
  for (const r of rounds) {
    if (!r.scorecardId) continue;
    const part = cardKeys(r.played);
    if (!Object.keys(part).length) continue;
    const old = cardKeys(kept?.[r.id]);
    // a whole card part replaces what was kept; a partial one only adds to it
    const next = part.players === undefined ? { ...old, ...part } : part;
    if (next.handi === undefined && old.handi !== undefined) next.handi = old.handi;
    if (!same(next, old)) out[r.id] = next;
  }
  return out;
}
