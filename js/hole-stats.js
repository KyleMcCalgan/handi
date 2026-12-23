// Putts, fairways and greens on a round, hole by hole: pure helpers, no DOM and no Firebase (tests/hole-stats.test.js).
//
// A round may carry `putts` and `fairways`: 18 entries each, hole 1 first, with null for a hole that was not
// recorded. A fairway is where the tee shot finished: 'left', 'centre' (a hit) or 'right'. A par 3 has none.
// Greens in regulation are not stored. The green was reached in par minus two or better when the strokes without
// the putts are at most that, and since hole scores are kept against par, the par itself is not needed.

import { HOLE_COUNT, validHoleScores } from './prince.js?v=20261223-16';

export const MOST_PUTTS = 12;
export const FAIRWAYS = ['left', 'centre', 'right'];

const listOf = (a, ok) => Array.isArray(a) && a.length === HOLE_COUNT && a.every((v) => v === null || ok(v)) && a.some((v) => v !== null);
const validPutt = (v) => Number.isInteger(v) && v >= 0 && v <= MOST_PUTTS;
const total = (a) => a.reduce((s, v) => s + v, 0);

/** 18 entries, each a number of putts or null, with at least one filled in. */
export const validPutts = (a) => listOf(a, validPutt);
export const validFairways = (a) => listOf(a, (v) => FAIRWAYS.includes(v));

/** Does this hole have a fairway to hit? Without a course scorecard every hole is taken to have one. */
export const hasFairway = (pars, i) => !pars || pars.length !== HOLE_COUNT || pars[i] !== 3;

/** 18 holes of true / false, null where the score or the putts are missing. */
export const greensHit = (holeScores, putts) =>
  Array.from({ length: HOLE_COUNT }, (_, i) =>
    validHoleScores(holeScores) && putts && Number.isInteger(putts[i]) ? holeScores[i] - putts[i] <= -2 : null,
  );

/**
 * What is wrong with these putts, as a plain message, or ''. `pars` and `holeScores` may be null; `score` is the
 * round's score. Putts can never be more than the strokes, on a hole or over the round.
 */
export function puttsProblem(putts, { holeScores = null, pars = null, score = null } = {}) {
  const bad = putts.findIndex((v) => v !== null && !validPutt(v));
  if (bad >= 0) return `Putts on hole ${bad + 1} must be a whole number from 0 to ${MOST_PUTTS}.`;
  if (validHoleScores(holeScores) && pars && pars.length === HOLE_COUNT) {
    const i = putts.findIndex((v, h) => v !== null && v > pars[h] + holeScores[h]);
    if (i >= 0) return `Hole ${i + 1} has ${putts[i]} putts but a score of ${pars[i] + holeScores[i]}. Change the putts or the hole's score.`;
  }
  const sum = total(putts.filter((v) => v !== null));
  if (Number.isFinite(score) && sum > score) return `Your putts add up to ${sum}, more than your score of ${score}.`;
  return '';
}

/**
 * The totals for a round, each null when there is nothing to show:
 *   putts     { total, holes }          fairways  { hit, of, left, right }          greens  { hit, of }
 */
export function roundHoleStats({ holeScores = null, putts = null, fairways = null }, pars = null) {
  const counted = validPutts(putts) ? putts.filter((v) => v !== null) : [];
  const drives = validFairways(fairways) ? fairways.filter((v, i) => v !== null && hasFairway(pars, i)) : [];
  const greens = greensHit(holeScores, counted.length ? putts : null).filter((v) => v !== null);
  const count = (side) => drives.filter((v) => v === side).length;
  return {
    putts: counted.length ? { total: total(counted), holes: counted.length } : null,
    fairways: drives.length ? { hit: count('centre'), of: drives.length, left: count('left'), right: count('right') } : null,
    greens: greens.length ? { hit: greens.filter(Boolean).length, of: greens.length } : null,
  };
}
