// A live round: the sums and the changes to a scorecard. Pure, no DOM and no Firebase (tests/live.test.js).
//
// A scorecard ("card") is what the phone keeps while playing, and one document, scorecards/{id} (see toDocument):
//   ownerUid, courseId, courseName, date, startedAt (ms), status 'playing' | 'finished'
//   holes 18 | 9, first 1 | 10    how many holes, and the number of the first one
//   pars, strokeIndex             one entry per hole, null where nobody has entered it yet
//   typed                         what the owner fills in on the way round because the course has no scorecard:
//                                 'card' (par and stroke index), 'stroke' (stroke index only) or ''
//   extras                        record putts, fairways and balls lost too
//   endedAt (ms)                  when the last hole got its score, see timed(). Not there: still playing, or from before it was kept
//   hole                          the hole on screen, counted from 0
//   turn, device                  who is scoring: carrying on with another phone adds one to `turn` (see firestore.rules)
//   players                       1 to 4, the owner first: { name, uid? (owner), teeId, teeName, strokes, putts,
//                                 fairways, lost?, handicap?, mode?, save? }. `lost` (balls lost) is there once one was
//                                 counted, and from then on a null is a hole without one. `save` is set at the end:
//                                 'full' | 'front' | 'back' | 'none'. `handicap` is what the player had at the start,
//                                 when it is known, and `mode` how it was worked out: 'differential' | 'overPar'
//   format                        the game the group plays, described in formats.js. Not there: just scoring
// Every function returns a new card and leaves the one it was given alone.

import { validHoleScores } from './prince.js?v=20261228-2';
import { MOST_PUTTS, validPutts, validFairways } from './hole-stats.js?v=20261228-2';
import { MOST_LOST, validLost, validLostTotal } from './lost-balls.js?v=20261228-2';
import { validHolePars, validStrokeIndex } from './courses.js?v=20261228-2';
import { readFormat } from './formats.js?v=20261228-2';

export const MAX_PLAYERS = 4;
export const MOST_STROKES = 15;
export const COPY_EVERY = 3; // holes between copies to the database

const empty = (n) => Array(n).fill(null);
const sum = (a) => a.reduce((s, v) => s + (v ?? 0), 0);
const range = (n) => Array.from({ length: n }, (_, i) => i);
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const put = (list, i, value) => list.map((v, at) => (at === i ? value : v));

/** The course's pars and stroke indexes for the holes being played. A nine-hole card is played twice for 18. */
function holesFrom(libraryCard, holes, first) {
  if (!libraryCard) return { pars: empty(holes), strokeIndex: empty(holes), typed: 'card' };
  const { pars, strokeIndex } = libraryCard;
  const twice = holes === 18 && pars.length === 9;
  const from = holes === 9 && first === 10 && pars.length === 18 ? 9 : 0;
  const strokes = strokeIndex && !twice ? strokeIndex.slice(from, from + holes) : empty(holes);
  return { pars: (twice ? [...pars, ...pars] : pars).slice(from, from + holes), strokeIndex: strokes, typed: strokes[0] === null ? 'stroke' : '' };
}

/** A handicap as a card keeps it: { handicap, mode }, or nothing when there is none. */
export const handicapOf = ({ handicap, mode }) =>
  Number.isFinite(handicap) && Math.abs(handicap) < 100 ? { handicap: Math.round(handicap * 10) / 10, mode: mode === 'overPar' ? 'overPar' : 'differential' } : {};

export function newCard({ ownerUid, course, libraryCard = null, date, startedAt, holes = 18, first = 1, extras = true, players, device }) {
  const start = holes === 9 && first === 10 ? 10 : 1;
  return {
    ownerUid, courseId: course.id, courseName: course.name, date, startedAt, status: 'playing',
    holes, first: start, ...holesFrom(libraryCard, holes, start), extras, hole: 0, turn: 1, device,
    players: players.slice(0, MAX_PLAYERS).map((p, i) => ({
      name: p.name, ...(i === 0 ? { uid: ownerUid } : {}), teeId: p.teeId, teeName: p.teeName, ...handicapOf(p),
      strokes: empty(holes), putts: empty(holes), fairways: empty(holes),
    })),
  };
}

export const holeNumber = (card, i) => card.first + i;

/* -------------------------------------------------------------- changes */

/** In place of the name of somebody who deleted their account. firestore.rules has it as well. */
export const GONE = 'Deleted player';

/** A player of a card who has deleted their account: the scores stay, without the name and handicap. */
export const withoutName = ({ handicap, mode, ...x }) => ({ ...x, name: GONE });

/** `card` as this phone has it, without the names of players who have deleted their account since. */
export const withoutGone = (card, theirs) =>
  theirs.players.some((x, i) => x.name === GONE && card.players[i] && card.players[i].name !== GONE)
    ? { ...card, players: card.players.map((x, i) => (theirs.players[i]?.name === GONE ? withoutName(x) : x)) }
    : card;

const withPlayer = (card, p, change) => ({ ...card, players: card.players.map((x, i) => (i === p ? { ...x, ...change(x) } : x)) });

/** The score of a hole. Putts never stay above the strokes. */
export function setStrokes(card, p, i, value) {
  const strokes = clamp(value, 1, MOST_STROKES);
  return withPlayer(card, p, (x) => ({ strokes: put(x.strokes, i, strokes), putts: put(x.putts, i, x.putts[i] === null ? null : Math.min(x.putts[i], strokes)) }));
}

/** The putts of a hole. The number that is there already takes it off again. */
export const tapPutts = (card, p, i, value) =>
  withPlayer(card, p, (x) => ({ putts: put(x.putts, i, x.putts[i] === value ? null : clamp(value, 0, Math.min(MOST_PUTTS, x.strokes[i] ?? MOST_PUTTS))) }));

export const tapFairway = (card, p, i, side) =>
  withPlayer(card, p, (x) => ({ fairways: put(x.fairways, i, x.fairways[i] === side ? null : side) }));

/** Balls lost on a hole. */
export const setLost = (card, p, i, value) => withPlayer(card, p, (x) => ({ lost: put(x.lost || empty(card.holes), i, clamp(value, 0, MOST_LOST)) }));

/** Has this player counted the balls they lost? */
export const countsLost = (x) => Boolean(x.lost?.some((v) => v !== null));

/** A round without a lost ball, which nobody taps in hole by hole: 0 everywhere, or back to not counted. */
export const setNoneLost = (card, p, none) => withPlayer(card, p, () => ({ lost: Array(card.holes).fill(none ? 0 : null) }));

/** Takes one player's hole back to nothing entered. */
export const clearHole = (card, p, i) =>
  withPlayer(card, p, (x) => ({
    strokes: put(x.strokes, i, null), putts: put(x.putts, i, null), fairways: put(x.fairways, i, null), ...(x.lost ? { lost: put(x.lost, i, null) } : {}),
  }));

/** Notes the handicap a player turned out to have, for the shots of a game that is added on the way round. */
export const setHandicap = (card, p, handicap) => withPlayer(card, p, () => handicapOf(handicap));

export const setPar = (card, i, par) => ({ ...card, pars: put(card.pars, i, par) });

/** The number of another hole that already has this stroke index, or 0. */
export function strokeIndexClash(card, i, value) {
  const at = card.strokeIndex.findIndex((v, h) => h !== i && v === value);
  return value !== null && at >= 0 ? holeNumber(card, at) : 0;
}
export const setStrokeIndex = (card, i, value) => ({ ...card, strokeIndex: put(card.strokeIndex, i, value) });

/** Plays `format` (formats.js) on this card from now on, or no game with null. The scores stay. */
export function setFormat(card, format) {
  const { format: _, ...rest } = card;
  return format ? { ...rest, format } : rest;
}
/** What a game needs marked on a hole, such as the wolf's partner. '' takes it off. */
export const setMark = (card, i, mark) =>
  card.format?.marks ? { ...card, format: { ...card.format, marks: put(card.format.marks, i, mark) } } : card;

/* ----------------------------------------------------------------- sums */

/** What a score on a hole is called, or '' while either number is missing. */
export function resultName(strokes, par) {
  if (strokes === null || par === null) return '';
  if (strokes === 1) return 'Hole in one';
  const over = strokes - par;
  return { '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double bogey', 3: 'Triple bogey' }[over] || (over > 0 ? `${over} over` : `${-over} under`);
}

/** One player over some holes: strokes, against par (only holes with both), putts, balls lost (null when not counted), and holes with a score. */
export function totals(card, p, holes = range(card.holes)) {
  const x = card.players[p];
  const scored = holes.filter((i) => x.strokes[i] !== null);
  const rated = scored.filter((i) => card.pars[i] !== null);
  const drives = holes.filter((i) => x.fairways[i] !== null && card.pars[i] !== 3);
  return {
    holes: scored.length,
    strokes: sum(scored.map((i) => x.strokes[i])),
    toPar: rated.length ? sum(rated.map((i) => x.strokes[i] - card.pars[i])) : null,
    putts: sum(holes.map((i) => x.putts[i])),
    fairways: drives.filter((i) => x.fairways[i] === 'centre').length,
    lost: countsLost(x) ? sum(holes.map((i) => x.lost[i])) : null,
  };
}

export const missingHoles = (card, p) => range(card.holes).filter((i) => card.players[p].strokes[i] === null);
export const missingPars = (card) => range(card.holes).filter((i) => card.pars[i] === null);

/** Holes where at least one player has a score: how far the round has got, whatever hole it started on. */
export const holesPlayed = (card) => range(card.holes).filter((i) => card.players.some((x) => x.strokes[i] !== null)).length;
export const lastHolePlayed = (card) => {
  const played = range(card.holes).filter((i) => card.players.some((x) => x.strokes[i] !== null));
  return played.length ? holeNumber(card, played[played.length - 1]) : 0;
};

/**
 * `now` is noted when the last hole that was open gets its first score, whichever hole that is. A putt or a correction after
 * that does not move it; clearing a hole takes it off again. A card that was complete without a time stays without one.
 */
export function timed(before, after, now) {
  const complete = (card) => holesPlayed(card) === card.holes;
  if (complete(after)) return after.endedAt || complete(before) ? after : { ...after, endedAt: now };
  const { endedAt, ...rest } = after;
  return endedAt === undefined ? after : rest;
}

const QUICKEST = 5; // minutes a hole. Quicker than this, the card was filled in afterwards; slower, it was left lying open
const SLOWEST = 40;
/** How long the round took in whole minutes, from making the card to the score on the last hole, or null when that is not known. */
export function roundMinutes({ startedAt, endedAt, holes }) {
  const minutes = Math.floor((endedAt - startedAt) / 60000);
  return minutes >= QUICKEST * holes && minutes <= SLOWEST * holes ? minutes : null;
}
/** 233 -> '3 h 53 min' */
export const durationText = (minutes) => [minutes >= 60 ? `${Math.floor(minutes / 60)} h` : '', minutes % 60 ? `${minutes % 60} min` : ''].filter(Boolean).join(' ');

/** Is it time to send a copy? `copied` is holesPlayed() at the last one. */
export const copyDue = (card, copied) => holesPlayed(card) - copied >= COPY_EVERY;

/* ------------------------------------------------------- into a round */

/** What can be saved for a player, best first: the full card, a finished nine, or no round. */
export function saveChoices(card, p) {
  const missing = missingHoles(card, p);
  if (!missing.length) return ['full'];
  if (card.holes === 9) return ['none'];
  return [...(missing.every((i) => i >= 9) ? ['front'] : []), ...(missing.every((i) => i < 9) ? ['back'] : []), 'none'];
}

/** The choice stands while it is still possible; otherwise the best one. */
export const saveKind = (card, p) => {
  const choices = saveChoices(card, p);
  return choices.includes(card.players[p].save) ? card.players[p].save : choices[0];
};
export const setSave = (card, p, save) => withPlayer(card, p, () => ({ save }));

const holesFor = (card, kind) => (kind === 'front' ? range(9) : kind === 'back' ? range(9).map((i) => i + 9) : kind === 'full' ? range(card.holes) : []);

/** The holes that still need a par before this player's round can be worked out, as indexes. */
export const parsNeeded = (card, p) => holesFor(card, saveKind(card, p)).filter((i) => card.pars[i] === null);

/**
 * The score part of a player's round: { holes, score, par, holeScores?, putts?, fairways?, lost? | lostTotal? }, or null for
 * no round. Nine holes save only the totals. A round keeps each hole against par.
 */
export function scoreFields(card, p) {
  const at = holesFor(card, saveKind(card, p));
  const x = card.players[p];
  if (!at.length || at.some((i) => x.strokes[i] === null || card.pars[i] === null)) return null;
  const fields = { holes: at.length, score: sum(at.map((i) => x.strokes[i])), par: sum(at.map((i) => card.pars[i])) };
  const lost = countsLost(x) ? at.map((i) => x.lost[i] ?? 0) : null;
  if (at.length !== 18) return lost && validLostTotal(sum(lost)) ? { ...fields, lostTotal: sum(lost) } : fields;
  const holeScores = at.map((i) => x.strokes[i] - card.pars[i]);
  if (validHoleScores(holeScores)) fields.holeScores = holeScores;
  const fairways = x.fairways.map((v, i) => (card.pars[i] === 3 ? null : v));
  if (validPutts(x.putts)) fields.putts = x.putts;
  if (validFairways(fairways)) fields.fairways = fairways;
  if (validLost(lost)) fields.lost = lost;
  return fields;
}

export const roundIdFor = (cardId) => 'sc-' + cardId;

/** Player `p`'s round, ready to save, or null. `rating` is { rating, slope, source } or null. */
export function playerRound(cardId, card, p, { ratingSet, rating = null }) {
  const fields = scoreFields(card, p);
  if (!fields) return null;
  const { teeId, teeName } = card.players[p];
  const round = {
    id: roundIdFor(cardId), date: card.date, courseId: card.courseId, courseName: card.courseName, teeId, teeName,
    ratingSet, qualifying: fields.holes === 18, notes: '', scorecardId: cardId, ...fields,
  };
  if (rating && fields.holes === 18) Object.assign(round, { rating: rating.rating, slope: rating.slope, ratingSource: rating.source });
  return round;
}

/** The owner's saved round after the card was corrected: the score changes; notes, the qualifying choice and the rating stay,
 * and so do balls lost that were added to the round itself. */
export function correctedRound(saved, card) {
  const fields = scoreFields(card, 0);
  if (!fields) return null;
  const { holeScores, putts, fairways, lost, lostTotal, ...rest } = saved;
  const onRound = countsLost(card.players[0]) || saved.holes !== fields.holes ? {} : { ...(lost ? { lost } : {}), ...(lostTotal === undefined ? {} : { lostTotal }) };
  const round = { ...rest, ...onRound, ...fields };
  if (fields.holes === 9) {
    round.qualifying = false;
    for (const key of ['rating', 'slope', 'ratingSource']) delete round[key];
  }
  return round;
}

/**
 * What this round can add to the course's shared scorecard: { pars, strokeIndex? }, or null. It must cover the whole
 * course (`courseHoles` is 9 for a nine-hole course), because a half card could not be completed by others.
 */
export function cardForLibrary(card, courseHoles = 18) {
  if (!card.typed || card.holes !== courseHoles || !validHolePars(card.pars)) return null;
  const strokeIndex = validStrokeIndex(card.strokeIndex, card.holes) ? card.strokeIndex : null;
  if (card.typed === 'stroke' && !strokeIndex) return null;
  return { pars: card.pars, ...(strokeIndex ? { strokeIndex } : {}) };
}

/* -------------------------------------------------- from the database */

/**
 * A card as the database keeps it: the strokes, putts and fairways are one list each, player after player, which the
 * security rules can check far more cheaply than a list inside every player (they may only take so many steps).
 * Balls lost are a list like that too, there only when somebody counted them.
 */
export function toDocument(card) {
  const all = (key) => card.players.flatMap((p) => p[key]);
  return {
    ...card,
    players: card.players.map(({ strokes, putts, fairways, lost, ...who }) => who),
    strokes: all('strokes'), putts: all('putts'), fairways: all('fairways'),
    ...(card.players.some(countsLost) ? { lost: card.players.flatMap((p) => p.lost || empty(card.holes)) } : {}),
  };
}

const listOr = (a, n) => (Array.isArray(a) && a.length === n ? a : empty(n));

/** The card in a document, with anything missing filled in, or null when it is not one. A game that is not right is left out. */
export function readCard(d) {
  if (!d || ![9, 18].includes(d.holes) || !Array.isArray(d.players) || !d.players.length) return null;
  const n = d.holes;
  const { strokes, putts, fairways, lost, format: stored, ...rest } = d;
  const format = readFormat(stored, { players: d.players.length, holes: n });
  const part = (list, p) => listOr(Array.isArray(list) ? list.slice(p * n, (p + 1) * n) : null, n);
  return {
    ...rest,
    first: d.first === 10 ? 10 : 1,
    pars: listOr(d.pars, n),
    strokeIndex: listOr(d.strokeIndex, n),
    typed: d.typed || '',
    hole: clamp(Number(d.hole) || 0, 0, n - 1),
    players: d.players.map((x, p) => ({ ...x, strokes: part(strokes, p), putts: part(putts, p), fairways: part(fairways, p), ...(Array.isArray(lost) ? { lost: part(lost, p) } : {}) })),
    ...(format ? { format } : {}),
  };
}
