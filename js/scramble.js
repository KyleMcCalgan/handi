// Scramble: whose shots a team used, and the handicap shots of a team. Everybody hits, the team picks the best shot, and everybody
// plays the next one from there, so a hole has one score for the whole team. Pure text and sums (tests/scramble.test.js); the card is
// known to js/formats.js, the changes to it are in js/live.js, and the hole screen in js/scramble-view.js.
//
// The mark of a hole (`format.marks`) has one character for each stroke of the team, the tee shot first and the one that was holed last:
// the place of the player (0 to 3), or '-' where it was not told or nobody hit it, such as a penalty stroke. With two teams there is a
// '/' between them, the team of side 0 first: '012/3-2'. A team that told nothing is empty, and so is the hole when nobody told anything.

export const NOT_TOLD = '-';
const MOST = 15; // strokes on a hole, MOST_STROKES in js/live.js

/** The handicap of a team, in percent of its players' shots from the lowest to the highest: the usual allowances for a scramble. */
export const ALLOWANCE = { 2: [35, 15], 3: [30, 20, 10], 4: [25, 20, 15, 10] };
/** The shots of a team for 18 holes, from those of its players. A half goes up. */
export function teamShots(shots) {
  const percent = ALLOWANCE[shots.length] || [100];
  const total = [...shots].sort((a, b) => a - b).reduce((sum, n, k) => sum + n * percent[k], 0);
  return Math.round(total / 100) || 0; // never "-0"
}

/** The part of a hole's mark that each of `count` teams has: ['012', '3-2']. */
export const partsOf = (mark, count) => Array.from({ length: count }, (_, t) => mark.split('/')[t] || '');
/** And back. Nothing at all is an empty text. */
export function joinParts(parts) {
  const told = parts.map((part) => (/^-*$/.test(part) ? '' : part));
  return told.some(Boolean) ? told.join('/') : '';
}

/** Is this the mark of a hole? `teams` are the places of each: [[0, 1], [2, 3]]. How many strokes there were is not known here. */
export function validShots(mark, teams) {
  if (mark === '') return true;
  if (typeof mark !== 'string') return false;
  const parts = mark.split('/');
  return parts.length === teams.length && parts.every((part, t) => part.length <= MOST && [...part].every((c) => c === NOT_TOLD || (/^[0-3]$/.test(c) && teams[t].includes(Number(c)))));
}

/** The shots of a hole after its score changed: the tee shot and the one that was holed stay, and the ones between go or are not told. */
export function fitPart(part, strokes) {
  if (!part || !strokes) return '';
  if (part.length === strokes) return part;
  if (strokes === 1) return part[0];
  if (part.length === 1) return part.padEnd(strokes, NOT_TOLD);
  return part.slice(0, -1).slice(0, strokes - 1).padEnd(strokes - 1, NOT_TOLD) + part.at(-1);
}

/** The shots with one of them told: `who` is a place, or '-' for nobody. */
export const withShot = (part, strokes, step, who) => {
  const all = [...(fitPart(part, strokes) || NOT_TOLD.repeat(strokes))];
  all[step] = String(who);
  return all.join('');
};

/** The step to ask for after `step`: the next one that is not told, or -1 when there is none. */
export const nextStep = (part, step = -1) => part.indexOf(NOT_TOLD, step + 1);

/** What the strokes of a hole are called, the tee shot first. With the team's putts known, those before the last are called putts. */
export const stepNames = (strokes, putts = null) =>
  Array.from({ length: strokes }, (_, k) => (!k ? 'Tee shot' : k === strokes - 1 ? 'Holed' : putts && k >= strokes - putts ? 'Putt' : `Shot ${k + 1}`));
