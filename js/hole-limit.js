// The limit on one hole's score that the handicap uses: net double bogey, which is par + 2 + the shots you get there.
// Pure, no DOM and no Firebase (tests/hole-limit.test.js).
//
// The shots come from the handicap you had going into the round, so the rounds are worked through in date order, once for
// each way of calculating. Nothing is stored and the score you see never changes: a round only carries `counted`,
// { rating?, overPar? }, each { score, holes }, when the limit lowers what it counts as (valueOf in js/handicap.js).
//
// Without hole scores a round counts in full. Without a stroke index nobody knows which holes the extra shots fall on, so
// every hole gets one: the limit is then never too strict. Before there is a handicap it is par + 5, as in the WHS rules.

import { calculate } from './handicap.js?v=20261225-18';
import { courseHandicap } from './courses.js?v=20261225-18';

const FIRST_LIMIT = 5;
const MODES = [['rating', true], ['overPar', false]];

/** The most that counts on each hole, against par. `shots` for 18 holes, or null before there is a handicap. */
export function holeLimits(shots, strokeIndex = null) {
  if (shots === null) return Array(18).fill(FIRST_LIMIT);
  const each = Math.floor(shots / 18);
  const rest = shots - each * 18;
  const known = strokeIndex?.length === 18;
  return Array.from({ length: 18 }, (_, i) => 2 + each + ((known ? strokeIndex[i] <= rest : rest > 0) ? 1 : 0));
}

/** { score, holes } with the numbers of the holes over the limit, or null when none is. */
export function limitScore(round, limits) {
  const holes = [];
  let score = Number(round.score);
  round.holeScores.forEach((v, i) => {
    if (v <= limits[i]) return;
    holes.push(i + 1);
    score -= v - limits[i];
  });
  return holes.length ? { score, holes } : null;
}

function limitsFor(round, handicap, byRating, strokeIndex) {
  if (byRating && !Number.isFinite(round.rating)) return null; // it has no differential either
  if (handicap === null) return holeLimits(null);
  const shots = byRating ? courseHandicap(handicap, round.rating, round.slope, round.par) : Math.round(handicap);
  return shots === null ? null : holeLimits(shots, strokeIndex);
}

/**
 * round id -> `counted`, for the rounds the limit lowers. `rounds` are oldest first; `strokeIndexOf(round)` gives the
 * course's 18 stroke indexes or null. Rounds that do not qualify get a limit too, but never change the handicap.
 */
export function countedScores(rounds, settings, strokeIndexOf) {
  const out = new Map();
  for (const [mode, useCourseRatings] of MODES) {
    const own = { ...settings, useCourseRatings };
    const before = [];
    for (const r of rounds) {
      if (r.holes === 9) continue;
      const limits = r.holeScores ? limitsFor(r, calculate(before, own).handicap, useCourseRatings, strokeIndexOf(r)) : null;
      const counted = limits && limitScore(r, limits);
      if (counted) out.set(r.id, { ...out.get(r.id), [mode]: counted });
      if (r.qualifying) before.push({ ...r, counted: counted ? { [mode]: counted } : undefined });
    }
  }
  return out;
}

/** "counts as 95" when the limit lowered the score, or ''. */
export function countsAs(value, round, ratingMode) {
  const score = scoreBehind(value, round, ratingMode);
  return score !== null && score < Number(round.score) ? `counts as ${score}` : '';
}

/** The score behind a round's value. A friend's round comes with its value only, so this is worked out backwards. */
export function scoreBehind(value, round, ratingMode) {
  if (!Number.isFinite(value)) return null;
  if (!ratingMode) return Math.round(value + Number(round.par));
  if (!Number.isFinite(round.rating) || !Number.isFinite(round.slope)) return null;
  return Math.round((value * round.slope) / 113 + round.rating);
}
