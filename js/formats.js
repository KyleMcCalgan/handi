// The games a group can play on a live scorecard: matchplay, Stableford, skins and others. Pure, no DOM and no Firebase
// (tests/formats.test.js). The plan and the rules of every game are in docs/game-formats-plan.md.
//
// A card with a game has one more field, `format`:
//   type        a `type` from FORMATS
//   sides       games in pairs only: 0 or 1 for each player, two of each. A scramble without them is one team
//   shots       with handicap shots only: one whole number per player, for 18 holes
//   nineIndex   true when the course's stroke indexes go from 1 to 9
//   wolfFirst   wolf only: true when the wolf tees off first. Absent, the wolf tees off last
//   lastWolf    wolf only: true when the last two holes have the last player on points as the wolf. Every new game has it;
//               absent on cards from before 29 December 2026, where the wolf keeps going round
//   marks       wolf, bingo and scramble only, one text per hole. Wolf: the partner's place ('0' to '3'), 'x' for alone, 'xx' for
//               blind (alone, chosen before anybody teed off, and worth double), '' for not picked. Bingo: three characters, a place or '-', for first on the green, nearest the pin, first in the hole.
//               Scramble: whose shots the team used, see js/scramble.js
//   points      a group's own points, one text with a number for every outcome in the order of OUTCOMES: '2,3,6,1,12,2' for wolf.
//               Absent when they are the usual ones. pointsOf() reads it
// In a scramble a team has one score. It is on the card as the same strokes for every player of it, and teamOf() says who they are.
// No names, account numbers or handicaps go in it, because everybody on the card can read it. Results are never stored:
// standing() works them out from the card every time. Its texts hold players' names and are NOT escaped.

import { courseHandicap } from './courses.js?v=20261229-6';
import { NOT_TOLD, partsOf, teamShots, validShots } from './scramble.js?v=20261229-6';

export const LEAST_SHOTS = -10;
export const MOST_SHOTS = 54;
export const MOST_POINTS = 99;
export const GROUPS = ['Popular', 'In pairs', 'Something different'];

const range = (n) => Array.from({ length: n }, (_, i) => i);
const sum = (a) => a.reduce((s, v) => s + v, 0);
const whole = (v, low, high) => Number.isInteger(v) && v >= low && v <= high;

/* ---------------------------------------------------------------- games */

// `players` are the numbers it can be played with, `pairs` whether four play as two sides: 'always', 'either' or ''.
// `shots` is how handicap shots are given: 'others' (the lowest player has none, the rest the difference), 'course'
// (everybody their own), 'team' (a team gets a part of its players' shots, see teamShots()) or '' (not used).
export const FORMATS = [
  {
    type: 'match', name: 'Matchplay', group: 'Popular', players: [2, 4], holes: [9, 18], pairs: 'always', shots: 'others',
    line: 'Win the most holes',
    rules: 'The lower score wins the hole, and the same score halves it. The match is over once a side is up by more holes than are left. In pairs, the lower score of the two counts.',
  },
  {
    type: 'stableford', name: 'Stableford', group: 'Popular', players: [1, 2, 3, 4], holes: [9, 18], pairs: 'either', shots: 'course',
    line: 'Points for each hole, most points wins',
    rules: 'A par is 2 points, a birdie 3 and a bogey 1. A double bogey or worse is 0. In pairs, the better score of the two counts.',
  },
  {
    type: 'skins', name: 'Skins', group: 'Popular', players: [2, 3, 4], holes: [9, 18], pairs: '', shots: 'others',
    line: 'Win a hole alone to take its skin',
    rules: 'The lowest score on a hole wins a skin, but only if nobody else has the same score. A tie carries the skin to the next hole. Skins still carried after the last hole go to nobody.',
  },
  {
    type: 'stroke', name: 'Strokeplay', group: 'Popular', players: [2, 3, 4], holes: [9, 18], pairs: '', shots: 'course',
    line: 'Lowest total wins',
    rules: 'Every stroke counts. The lowest total after the last hole wins. With handicap shots, each player’s shots come off their total.',
  },
  {
    type: 'nassau', name: 'Nassau', group: 'Popular', players: [2, 4], holes: [18], pairs: 'always', shots: 'others',
    line: 'Three matches: front nine, back nine and all 18',
    rules: 'Three separate matches, each scored as matchplay: the front nine, the back nine and all 18 holes. Each match won is a point, and a halved one gives none. In pairs, the lower score of the two counts.',
  },
  {
    type: 'bestball', name: 'Best ball', group: 'In pairs', players: [4], holes: [9, 18], pairs: 'always', shots: 'course',
    line: 'The better score of each pair, added up',
    rules: 'On each hole, a side counts the lower score of its two players. The side with the lowest total wins.',
  },
  {
    type: 'scramble', name: 'Scramble', group: 'In pairs', players: [2, 3, 4], holes: [9, 18], pairs: 'either', shots: 'team',
    line: 'One score for the team, always from the best shot',
    rules: 'Everybody hits, the team picks the best shot, and everybody plays the next one from there. The team has one score on each hole. Play as one team against the course, or two against two, where the lowest total wins. You can tap whose shots you used. It is a team score, so it is not added to anybody’s rounds.',
  },
  {
    type: 'sixes', name: 'Sixes', group: 'In pairs', players: [4], holes: [18], pairs: '', shots: 'others',
    line: 'Three matches of six holes, a new partner each time',
    rules: 'Partners change after every six holes, so you play with everybody once. Each six is a match, and the lower score of the two counts. Winning a match is a point for both players, and a halved one half a point.',
  },
  {
    type: 'highlow', name: 'High-low', group: 'In pairs', players: [4], holes: [9, 18], pairs: 'always', shots: 'others',
    line: 'Two points a hole: best score and worst score',
    rules: 'Each hole has two points. One goes to the side with the lower best score, the other to the side with the lower worst score. A tie gives nobody that point.',
  },
  {
    type: 'vegas', name: 'Vegas', group: 'In pairs', players: [4], holes: [9, 18], pairs: 'always', shots: 'others',
    line: 'Two scores make one number, the lower number wins',
    rules: 'A side’s two scores make a number, the lower one first: 4 and 5 is 45. The lower number wins the difference in points, so 45 against 57 is 12 points. With a score of 10 or more, the higher one goes first: 4 and 10 is 104.',
  },
  {
    type: 'wolf', name: 'Wolf', group: 'Something different', players: [3, 4], holes: [9, 18], pairs: '', shots: 'others',
    line: 'The wolf picks a partner, or plays alone',
    rules: 'The wolf changes every hole, in the order of the card, but on the last two holes it is whoever is last on points. After the tee shots the wolf picks a partner or plays alone, and the lower score of each side counts. The wolf and partner win 2 points each, or the others 3 each. Alone, the wolf wins 4, or the others 1 each. Going blind, alone before anyone tees off, doubles that: 8, or 2 each. A tie gives nobody points.',
  },
  {
    type: 'nines', name: 'Nines', group: 'Something different', players: [3], holes: [9, 18], pairs: '', shots: 'others',
    line: 'Nine points shared on every hole',
    rules: 'The best score on a hole gets 5 points, the next 3 and the last 1. Two tied for best get 4 each and the last 1. Two tied for last get 2 each and the best 5. If all three tie, everybody gets 3.',
  },
  {
    type: 'bingo', name: 'Bingo bango bongo', group: 'Something different', players: [2, 3, 4], holes: [9, 18], pairs: '', shots: '',
    line: 'Three points a hole, whatever the score',
    rules: 'Each hole has three points: first on the green, nearest the pin once everybody is on, and first in the hole. Handicap shots have no effect.',
  },
  {
    type: 'rabbit', name: 'Rabbit', group: 'Something different', players: [2, 3, 4], holes: [9, 18], pairs: '', shots: 'others',
    line: 'Hold the rabbit after 9 and after 18',
    rules: 'Win a hole alone and you take the rabbit from whoever has it. A tie changes nothing. Holding it after 9 holes is a point, and again after 18.',
  },
  {
    type: 'par', name: 'Against par', group: 'Something different', players: [1, 2, 3, 4], holes: [9, 18], pairs: '', shots: 'course',
    line: 'Beat par to win the hole',
    rules: 'You play each hole against par: under par is +1, par is 0, and over par is −1. The highest total wins.',
  },
].map((f) => ({ ...f, needs: needsText(f) }));

/** What a game needs, such as '3 players' or '4 players, 18 holes'. */
function needsText({ players, holes }) {
  const who = players.length === 1 ? `${players[0]} players` : players.length === 2 ? `${players[0]} or ${players[1]} players` : `${players[0]} to ${players.at(-1)} players`;
  return holes.length === 1 ? `${who}, ${holes[0]} holes` : who;
}

export const formatOf = (type) => FORMATS.find((f) => f.type === type) || null;

/** True, or a short text saying what the game needs. */
export function fits(type, { players, holes }) {
  const f = formatOf(type);
  if (!f) return 'Not a game';
  return f.players.includes(players) && f.holes.includes(holes) ? true : f.needs;
}

/** Is the handicap switch offered? */
export const hasShots = (type) => Boolean(formatOf(type)?.shots);
/** Does it always have two fixed sides with this many players? */
export const inPairs = (type, players) => players === 4 && formatOf(type)?.pairs === 'always';
/** Can the group choose between two sides and none? (Stableford and scramble with four.) */
export const mayPair = (type, players) => players === 4 && formatOf(type)?.pairs === 'either';
/** Does it need something marked on every hole? */
export const hasMarks = (type) => type === 'wolf' || type === 'bingo' || type === 'scramble';
/** Does a team have one score on this card, which is nobody's own? Then it can never be a round, or count for anybody. */
export const teamScore = (card) => card?.format?.type === 'scramble';

/* --------------------------------------------------------------- points */

const pays = (key, label, value, more = {}) => ({ key, label, value, low: 0, high: MOST_POINTS, step: 1, ...more });
const BELOW = { low: -MOST_POINTS };
const EACH = { each: true };
/**
 * What every outcome of a game is worth, for the games of points: the only place with these numbers. `value` is the usual one, as
 * in js/games-guide.js. `each`: more than one player gets it. `holes`: only in a round of that many. `format.points` has the numbers
 * in this order, so an outcome can only ever be added at the end.
 */
export const OUTCOMES = {
  // by the net score. The usual points go on above 5 for an even better one: see stablefordPoints()
  stableford: [
    pays('albatross', 'Albatross or better', 5, BELOW), pays('eagle', 'Eagle', 4, BELOW), pays('birdie', 'Birdie', 3, BELOW), pays('par', 'Par', 2, BELOW),
    pays('bogey', 'Bogey', 1, BELOW), pays('double', 'Double bogey', 0, BELOW), pays('worse', 'Triple bogey or worse', 0, BELOW),
  ],
  nassau: [pays('front', 'Winning the front nine', 1), pays('back', 'Winning the back nine', 1), pays('all', 'Winning all 18', 1)],
  sixes: [pays('win', 'Winning a six', 1, EACH), pays('half', 'Halving a six', 0.5, { ...EACH, step: 0.5 })],
  highlow: [pays('best', 'Lower best score', 1), pays('worst', 'Lower worst score', 1)],
  wolf: [
    pays('pair', 'Wolf and partner win', 2, EACH), pays('againstPair', 'The others beat the pair', 3, EACH),
    pays('alone', 'Wolf alone wins', 4), pays('againstAlone', 'The others beat a lone wolf', 1, EACH),
    pays('blind', 'Blind wolf wins', 8), pays('againstBlind', 'The others beat a blind wolf', 2, EACH),
  ],
  nines: [pays('first', 'Best score', 5), pays('second', 'Middle score', 3), pays('third', 'Worst score', 1)],
  bingo: [pays('green', 'First on the green', 1), pays('pin', 'Nearest the pin', 1), pays('hole', 'First in the hole', 1)],
  rabbit: [pays('nine', 'Holding it after 9 holes', 1), pays('eighteen', 'Holding it after 18 holes', 1, { holes: 18 })],
  par: [pays('under', 'Under par', 1, BELOW), pays('level', 'Par', 0, BELOW), pays('over', 'Over par', -1, BELOW)],
};
/** Can the group choose what each outcome is worth? */
export const hasPoints = (type) => Object.hasOwn(OUTCOMES, type);

/** The numbers in a text of points, or null when it is not one for this game. */
export function readPoints(type, text) {
  if (!hasPoints(type) || typeof text !== 'string') return null;
  const values = text.split(',').map(Number);
  const right = values.length === OUTCOMES[type].length && values.join() === text
    && OUTCOMES[type].every(({ low, high, step }, k) => values[k] >= low && values[k] <= high && Number.isInteger(values[k] / step));
  return right ? values : null;
}
/** The text of points for a card, or '' for the usual ones, which are not kept. */
export const writePoints = (type, values) => (OUTCOMES[type].every((x, k) => x.value === values[k]) ? '' : values.join());

/** The group's own numbers, or null when it plays for the usual ones. */
function ownPoints({ type, points }) {
  const values = readPoints(type, points);
  return values && writePoints(type, values) ? values : null;
}
export const hasOwnPoints = (format) => ownPoints(format) !== null;
/** What each outcome is worth on this card: { pair: 2, againstPair: 3, … }. {} for a game without points to choose. */
export function pointsOf(format) {
  const own = ownPoints(format);
  return Object.fromEntries((OUTCOMES[format.type] || []).map(({ key, value }, k) => [key, own ? own[k] : value]));
}
/** The points a group changed, in words: 'Wolf alone wins 6, Blind wolf wins 12'. '' for the usual ones. */
export function ownPointsLine(format) {
  const own = ownPoints(format);
  return own ? OUTCOMES[format.type].map((x, k) => (own[k] === x.value ? '' : `${x.label} ${number(own[k])}${x.each ? ' each' : ''}`)).filter(Boolean).join(', ') : '';
}

const PARTS = ['', '⅙', '⅓', '½', '⅔', '⅚'];
/** Points that three players share can have thirds in them. Rounded to a sixth, the same points are the same number however they were added up. */
export const sixths = (n) => Math.round(n * 6) / 6;
/** A number of points as it is written: 3, −1, 2½. */
export function number(n) {
  const six = Math.round(Math.abs(n) * 6);
  const part = PARTS[six % 6];
  return `${n < 0 && six ? '−' : ''}${six >= 6 || !part ? Math.floor(six / 6) : ''}${part}`;
}

/* ------------------------------------------------------------- the field */

/** A game with its default sides and empty marks. `pairs` only matters where mayPair() is true. */
export function newFormat(type, { players, holes = 18, pairs = false, nineIndex = false, wolfFirst = false, lastWolf = true, points = '' }) {
  return {
    type,
    ...(inPairs(type, players) || (pairs && mayPair(type, players)) ? { sides: [0, 0, 1, 1] } : {}),
    ...(nineIndex ? { nineIndex: true } : {}),
    ...(wolfFirst && type === 'wolf' ? { wolfFirst: true } : {}),
    ...(lastWolf && type === 'wolf' ? { lastWolf: true } : {}),
    ...(points && hasPoints(type) ? { points } : {}),
    ...(hasMarks(type) ? { marks: Array(holes).fill('') } : {}),
  };
}

function validMark({ type, sides }, mark, players, wolf) {
  if (mark === '') return true;
  if (typeof mark !== 'string') return false;
  if (type === 'scramble') return validShots(mark, teams({ format: { type, sides }, players: range(players) }));
  if (type === 'wolf') return wolfAlone(mark) || (/^[0-3]$/.test(mark) && Number(mark) < players && Number(mark) !== wolf);
  return /^[-0-3]{3}$/.test(mark) && [...mark].every((c) => c === '-' || Number(c) < players);
}

/** The checked game in a card, with nothing else in it, or null. It can come from somebody else's phone. */
export function readFormat(value, { players, holes }) {
  if (!value || typeof value !== 'object' || typeof value.type !== 'string') return null;
  const { type, sides, shots, nineIndex, wolfFirst, lastWolf, marks } = value;
  if (fits(type, { players, holes }) !== true) return null;
  const format = { type };
  if (inPairs(type, players) || (mayPair(type, players) && sides !== undefined)) {
    if (!Array.isArray(sides) || sides.length !== 4 || !sides.every((v) => v === 0 || v === 1) || sum(sides) !== 2) return null;
    format.sides = [...sides];
  }
  if (hasShots(type) && shots !== undefined) {
    if (!Array.isArray(shots) || shots.length !== players || !shots.every((v) => whole(v, LEAST_SHOTS, MOST_SHOTS))) return null;
    format.shots = [...shots];
  }
  if (nineIndex === true) format.nineIndex = true;
  if (wolfFirst === true && type === 'wolf') format.wolfFirst = true;
  if (lastWolf === true && type === 'wolf') format.lastWolf = true;
  // points that are not right are left out, so the game goes on with the usual ones: its marks and shots are still good
  if (hasOwnPoints(value)) format.points = value.points;
  if (hasMarks(type)) {
    // who the last wolf is depends on the scores, which are not here: markOn() looks at that
    const wolf = (i) => (byPoints({ holes, format }, i) ? -1 : i % players);
    if (!Array.isArray(marks) || marks.length !== holes || !range(holes).every((i) => validMark(format, marks[i], players, wolf(i)))) return null;
    format.marks = [...marks];
  }
  return format;
}

/* ---------------------------------------------------------------- shots */

/** The shots for 18 holes that a handicap gives on some tees (section 3 of the plan), or null without a handicap. */
export function toShots({ handicap, mode = 'differential', rating = null, slope = null, par = null }) {
  if (typeof handicap !== 'number' || !Number.isFinite(handicap)) return null;
  const onTees = mode === 'overPar' ? null : courseHandicap(handicap, rating, slope, par);
  const shots = Math.min(MOST_SHOTS, Math.max(LEAST_SHOTS, onTees ?? Math.round(handicap)));
  return shots === 0 ? 0 : shots; // never "-0"
}

/** The shots each player plays with: their own, the difference with the lowest player, or in a scramble those of the team. */
function playing(card) {
  const { type, shots } = card.format;
  if (!shots) return card.players.map(() => 0);
  if (type === 'scramble') return card.players.map((_, p) => shotsOfTeam(card, teamOf(card, p)));
  const least = formatOf(type).shots === 'others' ? Math.min(...shots) : 0;
  return shots.map((n) => n - least);
}

/** Shots player `p` gets on hole `i`: a whole number (below 0 gives one back), or null while the stroke index is missing. */
export function shotsOn(card, p, i) {
  const n = playing(card)[p];
  const rest = ((n % 18) + 18) % 18;
  const each = Math.floor(n / 18);
  if (!rest) return each;
  const index = card.strokeIndex[i];
  if (index === null) return null;
  // "1 to 9" only holds while no larger one was typed
  const nine = card.format.nineIndex && card.strokeIndex.every((v) => v === null || v <= 9);
  return each + ((nine ? 2 * index - 1 : index) <= rest ? 1 : 0);
}

/* ---------------------------------------------------------------- marks */

/** Does the wolf play without a partner? Blind is alone too. */
export const wolfAlone = (mark) => mark === 'x' || mark === BLIND;
/** The mark of a blind wolf: alone, doubled. firestore.rules lets a mark have only these characters. */
export const BLIND = 'xx';
const LAST_WOLF = 2; // holes at the end where the wolf goes by points
/** Is the wolf of hole `i` the last player on points? */
const byPoints = ({ holes, format }, i) => Boolean(format.lastWolf) && i >= holes - LAST_WOLF;
/** The game of wolf as it stood on the tee of hole `i`. */
const wolfBefore = (card, i) => playPoints({ ...card, players: card.players.map((x) => ({ ...x, strokes: x.strokes.map((v, h) => (h < i ? v : null)) })) }, gameNames(card));
/**
 * The place of the wolf on hole `i`: in turn, and on the last two holes the player with the fewest points. Of players level
 * in last place, it is the one whose turn would come first. While a hole before it is missing something, it goes by the
 * points so far, see wolfKnown().
 */
export function wolfOn(card, i) {
  const n = card.players.length;
  if (!byPoints(card, i)) return i % n;
  const { totals } = wolfBefore(card, i);
  const least = Math.min(...totals);
  return range(n).map((k) => (i + k) % n).find((p) => totals[p] === least);
}
/** Is it certain who the wolf of hole `i` is? On the last two holes only once every hole before it counts. */
export const wolfKnown = (card, i) => !byPoints(card, i) || wolfBefore(card, i).at >= i;
/** The wolf's pick on hole `i`, or ''. A corrected score can make the partner the wolf: then it has to be picked again. */
export const markOn = (card, i) => {
  const mark = card.format.marks[i];
  return mark && !wolfAlone(mark) && Number(mark) === wolfOn(card, i) ? '' : mark;
};
/** The places in the order they tee off on hole `i` of wolf: the others in the order of the card, going round, and the wolf last, or first. A blind wolf is always first. */
export const wolfOrder = (card, i) => range(card.players.length).map((k) => (wolfOn(card, i) + (card.format.wolfFirst || card.format.marks?.[i] === BLIND ? 0 : 1) + k) % card.players.length);

/* ---- scramble: a team has one score, and can say whose shots it used */

/** The teams of a scramble, by place: everybody, or the two sides. */
export const teamsOn = (card) => teams(card);
/** The places that share a score with player `p`: their team in a scramble, otherwise only themselves. */
export const teamOf = (card, p) => (teamScore(card) ? teams(card).find((team) => team.includes(p)) : [p]);
/** The score of a team on hole `i`, or null. It is the same for all of them; if a card says otherwise, the lowest counts. */
export function teamStrokes(card, team, i) {
  const all = team.map((p) => card.players[p].strokes[i]);
  return all.includes(null) ? null : Math.min(...all);
}
/**
 * Whose shots each team used on hole `i`: a list for each with a place for every stroke, -1 where it was not told, or null for a team
 * that told nothing. Shots that do not fit the score are none.
 */
export function shotsUsed(card, i) {
  const groups = teams(card);
  return partsOf(card.format.marks[i], groups.length).map((part, t) => (part && part.length === teamStrokes(card, groups[t], i) ? [...part].map((c) => (c === NOT_TOLD ? -1 : Number(c))) : null));
}
/** The handicap shots of a team for 18 holes, or 0. */
export const shotsOfTeam = ({ format: { shots } }, team) => (shots ? teamShots(team.map((p) => shots[p])) : 0);
/** May the game change to `next` (null for none) now? With a score in, a team's score would become a player's, or the other way round, or that of another team. */
export const mayBecome = (card, next) =>
  card.players.every((x) => x.strokes.every((v) => v === null)) ||
  (teamScore(card) ? next?.type === 'scramble' && String(next.sides) === String(card.format.sides) : next?.type !== 'scramble');

/* ---------------------------------------------------------------- names */

const LONGEST = 12;
const GONE = 'Deleted player'; // as in live.js, which imports this file. Kept whole: "Deleted leads" reads like a mistake
const nameOf = (x) => String(x?.name ?? '').trim();

/** Names of at most 12 letters: the first name alone when that tells the players apart, or cut short. */
export function shortNames(names) {
  return names.map((name, i) => {
    const letters = [...name];
    if (letters.length <= LONGEST || name === GONE) return name;
    const first = name.split(/\s+/)[0];
    const alone = !names.some((x, j) => j !== i && x.split(/\s+/)[0].toLowerCase() === first.toLowerCase());
    return alone && [...first].length <= LONGEST ? first : letters.slice(0, LONGEST - 1).join('').trimEnd() + '…';
  });
}

/** The players' names as the texts below use them: short, and numbered when two are the same. */
export const gameNames = (card) => numbered(card, shortNames(card.players.map(nameOf)));
/** The whole names, with the same numbers. */
export const fullNames = (card) => numbered(card, card.players.map(nameOf));
function numbered(card, names) {
  const short = shortNames(card.players.map(nameOf));
  return names.map((name, i) => {
    const before = short.slice(0, i).filter((x) => x === short[i]).length;
    return before ? `${name} (${before + 1})` : name;
  });
}
export const listed = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/* ------------------------------------------------------------- standing */

/** What hole `i` still lacks before it can count, or ''. */
function lacks(card, i) {
  const { type, shots, marks } = card.format;
  if (card.players.some((x) => x.strokes[i] === null)) return 'score';
  if ((type === 'stableford' || type === 'par') && card.pars[i] === null) return 'par';
  if (shots && card.players.some((_, p) => shotsOn(card, p, i) === null)) return 'index';
  if (type === 'wolf' && !markOn(card, i)) return 'wolf';
  if (type === 'bingo' && (!marks[i] || marks[i].includes('-'))) return 'bingo';
  return '';
}

/**
 * Every hole all players have a score on that lacks something else: [{ hole, needs }]. For a game that was just changed.
 * Holes that no longer matter, such as those left when one of the sixes is decided, are not among them.
 */
export function gaps(card) {
  const from = card.format ? playGame(card).at : card.holes;
  return range(card.holes).filter((hole) => hole >= from).map((hole) => ({ hole, needs: lacks(card, hole) })).filter((x) => x.needs && x.needs !== 'score');
}

/** Is a hole that cannot be worked out one to complain about, or one that has not been (fully) played yet? */
function overdue(card, i) {
  const some = (h) => card.players.some((x) => x.strokes[h] !== null);
  const all = card.players.every((x) => x.strokes[i] !== null);
  const later = range(card.holes).some((h) => h > i && some(h));
  return later || all || (some(i) && !(card.status === 'playing' && card.hole === i));
}

/**
 * How the game stands, or null for a card without one:
 *   type, name
 *   headline   the one line on the hole screen, without the game's name: 'Ann 2 up, 5 to play'. '' before the first hole counts,
 *              and the result once it is done
 *   done       decided, or every hole counted
 *   result     when done: 'Ann won 3 & 2', otherwise ''
 *   counted    how many holes have been worked out. Holes after a match is decided are not
 *   waiting    null, or { hole, needs }: the first hole that cannot be worked out, counted from 0, and what it lacks:
 *              'score' | 'par' | 'index' | 'wolf' | 'bingo'. A hole nobody has reached, or that is being played, is not one:
 *              it is played once everybody has a score.
 *              Pages that check a round at its end pass the card with status 'finished', so the hole on screen counts too
 *   rows       [{ players: [0, 2], score: '12', detail: '', lead: true }], best first. Ties share the lead
 *   parts      Nassau and sixes: [{ name: 'Front nine', text: 'Ann 1 up' }], otherwise []
 *   holes      one per hole: null, or { winners: [0], text: 'Ann, 3 skins', points: [3, 0, 0, 0] | null }. Winners are the
 *              places to highlight, nobody when all are the same. In pairs both players have the number of their side
 */
export function standing(card) {
  const game = formatOf(card?.format?.type);
  if (!game) return null;
  const { at, matches, totals, carried, holder, ...stands } = playGame(card);
  const waiting = at < card.holes && overdue(card, at) ? { hole: at, needs: lacks(card, at) } : null;
  const done = at === card.holes;
  return { type: game.type, name: game.name, done, parts: [], ...stands, result: done ? stands.headline : '', waiting };
}

/**
 * The game as far as it can be worked out: `at` is the hole it stops at, or the number of holes. Besides what standing() gives,
 * for js/game-helper.js: `matches` (matchplay, Nassau, sixes), `totals` for each player (games of points or strokes),
 * `carried` skins, and `holder` of the rabbit, or -1.
 */
export function playGame(card) {
  const { type } = card.format;
  const play = MATCHES[type] ? playMatches : type === 'skins' ? playSkins : type === 'rabbit' ? playRabbit : playPoints;
  return play(card, gameNames(card));
}

/** The score that counts for player `p` on hole `i`. Only for a hole with a score, and with a stroke index where shots need one. */
export const net = (card, p, i) => card.players[p].strokes[i] - (card.format.shots ? shotsOn(card, p, i) : 0);
const count = (n, one) => `${number(n)} ${one}${Math.abs(n) === 1 ? '' : 's'}`;
const signed = (n) => (n > 0 ? `+${n}` : String(n).replace('-', '−'));

/** Who play together: [[0, 1], [2, 3]] in pairs, one team in a scramble without sides, otherwise everybody alone. */
const teams = ({ format, players }) =>
  format.sides ? [0, 1].map((side) => range(players.length).filter((p) => format.sides[p] === side))
    : format.type === 'scramble' ? [range(players.length)] : players.map((_, p) => [p]);

/** How many holes from the first one can be worked out. */
function holesReady(card) {
  let at = 0;
  while (at < card.holes && !lacks(card, at)) at++;
  return at;
}

/** The places with the best value, or none when all have the same. */
function bestOf(values, low = false) {
  const best = low ? Math.min(...values) : Math.max(...values);
  return values.every((v) => v === best) ? [] : range(values.length).filter((p) => values[p] === best);
}

/** The rows, best first, and who leads in words. `needed`: nobody leads with nothing, such as no skins. */
function table(names, groups, totals, { started, low = false, text = String, needed = false, detail = () => '' }) {
  const best = low ? Math.min(...totals) : Math.max(...totals);
  const order = range(totals.length).sort((a, b) => (low ? totals[a] - totals[b] : totals[b] - totals[a]));
  const top = order.filter((g) => totals[g] === best);
  const team = (g) => listed(groups[g].map((p) => names[p]));
  const everybody = top.length === groups.length && groups.length > 1;
  return {
    best,
    by: top.length < order.length ? sixths(Math.abs(totals[order[top.length]] - best)) : 0,
    alone: top.length === 1,
    who: everybody && groups[0].length > 1 ? 'Both sides' : everybody && groups.length > 2 ? 'Everybody' : listed(top.map(team)),
    leads: groups[top[0]].length > 1 ? 'lead' : 'leads',
    rows: order.map((g) => ({ players: groups[g], score: started ? text(totals[g]) : '–', detail: started ? detail(g) : '', lead: started && totals[g] === best && !(needed && !best) })),
  };
}

/* ---- games of matches: holes won against another side, until one is up by more than are left */

const MATCHES = {
  match: (card) => [{ name: '', from: 0, to: card.holes, sides: teams(card) }],
  nassau(card) {
    const sides = teams(card);
    return [['Front nine', 0, 9], ['Back nine', 9, 18], ['All 18', 0, 18]].map(([name, from, to]) => ({ name, from, to, sides }));
  },
  sixes: () => [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]].map((sides, n) => ({ name: `Holes ${n * 6 + 1} to ${n * 6 + 6}`, from: n * 6, to: n * 6 + 6, sides })),
};

function playMatches(card, names) {
  const { type } = card.format;
  const team = (side) => listed(side.map((p) => names[p]));
  const matches = MATCHES[type](card).map((m) => ({ ...m, won: [0, 0], left: m.to - m.from, over: false }));
  const holes = Array(card.holes).fill(null);
  let at = 0;
  // a hole of matches that are all decided is passed over, whatever is missing on it
  for (; at < card.holes; at++) {
    const live = matches.filter((m) => m.from <= at && at < m.to && !m.over);
    if (!live.length) continue;
    if (lacks(card, at)) break;
    for (const m of live) {
      const [a, b] = m.sides.map((side) => Math.min(...side.map((p) => net(card, p, at))));
      if (a !== b) m.won[a < b ? 0 : 1]++;
      m.left--;
      m.over = decided(Math.abs(m.won[0] - m.won[1]), m.left);
      const winners = a === b ? [] : m.sides[a < b ? 0 : 1];
      holes[at] = { winners, text: winners.length ? team(winners) : 'Halved', points: null };
    }
  }
  const counted = holes.filter(Boolean).length;
  for (const m of matches) {
    m.up = Math.abs(m.won[0] - m.won[1]);
    m.best = m.won[0] === m.won[1] ? null : m.sides[m.won[0] > m.won[1] ? 0 : 1];
    m.begun = m.left < m.to - m.from;
    m.score = !m.best ? (m.over ? 'Halved' : 'All square') : `${team(m.best)} ${m.over ? (m.left ? `won ${m.up} & ${m.left}` : `won ${m.up} up`) : `${m.up} up`}`;
  }
  const versus = (m) => m.sides.map(team).join(' v ');
  const parts = matches.length === 1 ? [] : matches.map((m) => ({ name: m.name, text: m.begun ? m.score : type === 'sixes' ? versus(m) : 'Not started' }));
  const started = counted > 0;

  if (type === 'match') {
    const [m] = matches;
    const text = (g) => (m.best ? `${m.up} ${m.sides[g] === m.best ? 'up' : 'down'}` : 'Level');
    const rows = [0, 1].map((g) => ({ players: m.sides[g], score: started ? text(g) : '–', detail: started ? `${count(m.won[g], 'hole')} won` : '', lead: started && (!m.best || m.sides[g] === m.best) }));
    return { at, counted, holes, matches, headline: !started ? '' : m.over ? m.score : `${m.score}, ${m.left} to play`, rows: m.best === m.sides[1] ? rows.reverse() : rows };
  }

  const groups = type === 'sixes' ? card.players.map((_, p) => [p]) : matches[0].sides;
  const pay = pointsOf(card.format);
  const [win, half] = type === 'sixes' ? [() => pay.win, pay.half] : [(m) => [pay.front, pay.back, pay.all][matches.indexOf(m)], 0];
  const points = groups.map(([p]) => sum(matches.filter((m) => m.over).map((m) => (!m.best ? half : m.best.includes(p) ? win(m) : 0))));
  const t = table(names, groups, points, { started, text: number });
  const done = at === card.holes;
  const headline = !started ? '' : type === 'sixes' ? sixesLine(matches, t, done, versus) : nassauLine(matches, t, done, points, team);
  return { at, counted, holes, matches, headline, rows: t.rows, parts };
}

function sixesLine(matches, t, done, versus) {
  if (done) return `${t.who} ${t.alone ? 'won' : 'tied'} with ${count(t.best, 'point')}`;
  const m = matches.find((x) => !x.over);
  return m.begun ? `${m.best ? m.score : `${versus(m)}, all square`}, ${m.left} to play` : `Next: ${versus(m)}`;
}

/** The nine being played and the 18, of which only what is still open. On the front nine they are the same. */
function nassauLine([front, back, all], t, done, points, team) {
  if (done) return t.alone ? `${t.who} won ${t.best}–${Math.min(...points)}` : t.best ? `Tied ${t.best}–${t.best}` : [front, back, all].some((m) => m.best) ? 'Nobody won a point' : 'All three matches halved';
  const stands = (m) => (m.best ? `${team(m.best)} ${m.up} up` : 'All square');
  if (!front.over) return `${stands(front)} on the front nine, ${front.left} to play`;
  if (all.over) return `${stands(back)} on the back nine, ${back.left} to play`;
  if (back.over || !back.begun) return `${stands(all)} overall, ${all.left} to play`;
  const overall = !all.best ? 'all square' : all.best === back.best ? `${all.up} up` : stands(all);
  return `${stands(back)} on the back nine, ${overall} overall`;
}

/* ---- games of points: every hole gives each player a number, and those are added up */

/** Is a match over for a side `up` holes ahead with `left` to play? */
export const decided = (up, left) => !left || up > left;
/** The points of a net score on a hole. The usual ones have no most, which shots can reach: 4 under par is 6. A group's own stop at an albatross. */
export function stablefordPoints(score, par, format = {}) {
  const own = ownPoints(format);
  return own ? own[Math.min(3, Math.max(-3, score - par)) + 3] : Math.max(0, 2 + par - score);
}

/** Two scores as one number: the lower first, or the higher once one of them is 10 or more. */
export function vegasNumber(scores) {
  const [low, high] = scores.map((v) => Math.max(1, v)).sort((a, b) => a - b);
  return Number(high >= 10 ? `${high}${low}` : `${low}${high}`);
}

/** One hole: the number of each player, or { points, text, winners }. `nets` are the scores less the shots, and `pay` is pointsOf(). */
const POINTS = {
  stableford: (nets, { par, groups, format }) => together(nets.map((n) => stablefordPoints(n, par, format)), groups, Math.max),
  stroke: (nets) => nets,
  bestball: (nets, { groups }) => together(nets, groups, Math.min),
  scramble: (nets, { groups }) => together(nets, groups, Math.min), // the same number for all of a team
  par: (nets, { par, pay }) => nets.map((n) => [pay.under, pay.level, pay.over][Math.sign(n - par) + 1]),
  highlow(nets, { groups, pay }) {
    const [a, b] = groups.map((side) => side.map((p) => nets[p]).sort((x, y) => x - y));
    const won = (x, y) => (x[0] < y[0] ? pay.best : 0) + (x[1] < y[1] ? pay.worst : 0);
    return nets.map((_, p) => (groups[0].includes(p) ? won(a, b) : won(b, a)));
  },
  vegas(nets, { groups }) {
    const [a, b] = groups.map((side) => vegasNumber(side.map((p) => nets[p])));
    return { points: nets.map((_, p) => Math.max(0, groups[0].includes(p) ? b - a : a - b)), text: `${Math.min(a, b)} v ${Math.max(a, b)}` };
  },
  wolf(nets, { mark, wolf, names, pay }) {
    const alone = wolfAlone(mark);
    const how = mark === BLIND ? 'blind' : alone ? 'alone' : 'pair';
    const pack = alone ? [wolf] : [wolf, Number(mark)];
    const lowest = (mine) => Math.min(...nets.filter((_, p) => pack.includes(p) === mine));
    const [a, b] = [lowest(true), lowest(false)];
    // named here, because a group can make winning worth nothing
    const winners = a === b ? [] : range(nets.length).filter((p) => pack.includes(p) === (a < b));
    const prize = pay[a < b ? how : `against${how[0].toUpperCase()}${how.slice(1)}`];
    return { winners, points: nets.map((_, p) => (winners.includes(p) ? prize : 0)), text: alone ? `${names[wolf]} ${how}` : `${names[wolf]} with ${names[Number(mark)]}` };
  },
  // players with the same score share what their places are worth
  nines: (nets, { pay }) => nets.map((n) => {
    const places = [pay.first, pay.second, pay.third].slice(nets.filter((v) => v < n).length, nets.filter((v) => v <= n).length);
    return sixths(sum(places) / places.length);
  }),
  bingo: (nets, { mark, pay }) => nets.map((_, p) => sum([pay.green, pay.pin, pay.hole].filter((_, k) => Number(mark[k]) === p))),
};
/** In pairs, both players get the better of their two numbers. */
const together = (values, groups, better) => values.map((_, p) => better(...groups.find((g) => g.includes(p)).map((x) => values[x])));

function playPoints(card, names) {
  const { type, shots, marks } = card.format;
  const groups = teams(card);
  const low = lowWins(type);
  const at = holesReady(card);
  const pay = pointsOf(card.format);
  const holes = range(card.holes).map((i) => {
    if (i >= at) return null;
    const nets = card.players.map((_, p) => net(card, p, i));
    const hole = POINTS[type](nets, { par: card.pars[i], groups, names, pay, format: card.format, mark: marks?.[i], wolf: wolfOn(card, i) });
    const points = hole.points ?? hole;
    return { winners: hole.winners ?? bestOf(points, low), text: hole.text ?? '', points };
  });
  const totals = groups.map(([p]) => sixths(sum(range(at).map((i) => holes[i].points[p]))));
  const gross = (g) => (shots && ['stroke', 'scramble'].includes(type) ? count(sum(range(at).map((i) => teamStrokes(card, groups[g], i))), 'stroke') : '');
  const t = table(names, groups, totals, { started: at > 0, low, text: type === 'par' ? signed : low ? String : number, detail: gross });
  const line = () => (type === 'scramble' && groups.length === 1 ? teamLine(card, totals[0], at) : pointsLine(type === 'par' && hasOwnPoints(card.format) ? 'points' : type, t, at, at === card.holes, groups.length === 1));
  return { at, counted: at, holes, totals: card.players.map((_, p) => totals[groups.findIndex((g) => g.includes(p))]), rows: t.rows, headline: at ? line() : '' };
}

/** Every hole gives strokes here, and the lowest total is the best. */
const lowWins = (type) => ['stroke', 'bestball', 'scramble'].includes(type);

/** One team in a scramble, against the course: '4 under par', or the strokes while a par is missing. */
function teamLine(card, total, at) {
  const pars = card.pars.slice(0, at);
  const over = pars.includes(null) ? null : total - sum(pars);
  const said = over === null ? count(total, 'stroke') : over ? `${Math.abs(over)} ${over > 0 ? 'over' : 'under'} par` : 'level par';
  return `${card.format.shots ? 'Net ' : ''}${card.format.shots ? said : said[0].toUpperCase() + said.slice(1)}${at === card.holes ? '' : ` after ${count(at, 'hole')}`}`;
}

/** Against par with a group's own points they no longer say how many holes somebody is up, so it is told as `points`. */
function pointsLine(type, t, played, done, single) {
  const onPar = t.best ? `${Math.abs(t.best)} ${t.best > 0 ? 'up' : 'down'} on par` : 'level with par';
  if (single) {
    const mine = type === 'par' ? onPar[0].toUpperCase() + onPar.slice(1) : count(t.best, 'point');
    return done ? mine : `${mine} after ${count(played, 'hole')}`;
  }
  const low = lowWins(type);
  if (!done && t.alone) return `${t.who} ${t.leads} by ${type === 'par' ? t.by : count(t.by, low ? 'stroke' : 'point')}`;
  if (done && t.alone && low) return `${t.who} won by ${count(t.by, 'stroke')}`;
  const how = t.alone ? 'won' : done ? 'tied' : 'level';
  if (type === 'par') return t.alone ? `${t.who} ${how}, ${onPar}` : `${t.who} ${how} on ${signed(t.best)}`;
  if (low) return `${t.who} ${how} on ${t.best}`;
  return `${t.who} ${how} ${done ? 'with' : 'on'} ${count(t.best, 'point')}`;
}

/** Who won hole `i` alone by net score, or -1. */
function aloneOn(card, i) {
  const nets = card.players.map((_, p) => net(card, p, i));
  const low = Math.min(...nets);
  return nets.filter((v) => v === low).length === 1 ? nets.indexOf(low) : -1;
}

function playSkins(card, names) {
  const at = holesReady(card);
  const done = at === card.holes;
  const won = card.players.map(() => 0);
  let carried = 0;
  const holes = range(card.holes).map((i) => {
    if (i >= at) return null;
    const p = aloneOn(card, i);
    carried++;
    if (p < 0) return { winners: [], text: i === card.holes - 1 ? 'Tied' : 'Carried', points: null };
    const skins = carried;
    won[p] += skins;
    carried = 0;
    return { winners: [p], text: skins === 1 ? names[p] : `${names[p]}, ${skins} skins`, points: null };
  });
  const t = table(names, card.players.map((_, p) => [p]), won, { started: at > 0, needed: true });
  const how = done ? (t.alone ? 'won with' : 'tied with') : t.alone ? 'leads with' : 'level on';
  const lead = t.best ? `${t.who} ${how} ${count(t.best, 'skin')}` : done ? 'Nobody won a skin' : 'No skins won yet';
  const rest = carried ? `, ${carried} ${done ? 'left over' : 'carried'}` : '';
  return { at, counted: at, holes, carried, rows: t.rows, headline: at ? lead + rest : '' };
}

function playRabbit(card, names) {
  const at = holesReady(card);
  const points = card.players.map(() => 0);
  const pay = pointsOf(card.format);
  let holder = -1;
  const holes = range(card.holes).map((i) => {
    if (i >= at) return null;
    const p = aloneOn(card, i);
    const text = p >= 0 && p !== holder ? `${names[p]} takes it` : holder >= 0 ? `${names[holder]} keeps it` : 'Tied';
    if (p >= 0) holder = p;
    if (holder >= 0 && i % 9 === 8) points[holder] += i < 9 ? pay.nine : pay.eighteen;
    return { winners: p >= 0 ? [p] : [], text, points: null };
  });
  const t = table(names, card.players.map((_, p) => [p]), points, { started: at > 0, needed: true, detail: (g) => (g === holder ? 'Has the rabbit' : '') });
  let headline = '';
  if (at === card.holes) headline = t.best ? `${t.who} ${t.alone ? 'won' : 'tied'} with ${count(t.best, 'point')}` : holder < 0 ? 'Nobody caught the rabbit' : 'Nobody won a point';
  else if (at) {
    const ahead = points.findIndex((n) => n > 0); // only one player can have any before the last hole
    headline = holder < 0 ? 'Nobody has the rabbit yet' : `${names[holder]} has the rabbit${ahead < 0 ? '' : ahead === holder ? ` and ${count(points[ahead], 'point')}` : `, ${names[ahead]} has ${count(points[ahead], 'point')}`}`;
  }
  return { at, counted: at, holes, holder, rows: t.rows, headline };
}
