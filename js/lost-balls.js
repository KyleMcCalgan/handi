// Balls lost: pure helpers, no DOM and no Firebase (tests/lost-balls.test.js).
//
// A round may carry one of these, never both:
//   lost       18 whole numbers, the balls lost on each hole, hole 1 first
//   lostTotal  one number for the whole round, for somebody who only remembers that (and for 9-hole rounds)
// A round with neither was not counted, which is not the same as losing none: that is a 0.

import { HOLE_COUNT, validHoleScores } from './prince.js?v=20261225-10';
import { mean } from './stats.js?v=20261225-10';

export const MOST_LOST = 9; // on one hole
export const MOST_LOST_ROUND = 99;

const isCount = (v, most) => Number.isInteger(v) && v >= 0 && v <= most;
const add = (a) => a.reduce((s, v) => s + v, 0);

export const validLost = (a) => Array.isArray(a) && a.length === HOLE_COUNT && a.every((v) => isCount(v, MOST_LOST));
export const validLostTotal = (v) => isCount(v, MOST_LOST_ROUND);

/** The part of a round to keep: { lost }, { lostTotal } or {}. The holes win over a total. */
export function lostFields(r) {
  if (r.holes !== 9 && validLost(r.lost)) return { lost: r.lost };
  return validLostTotal(r.lostTotal) ? { lostTotal: r.lostTotal } : {};
}

/** { total, holes (18 numbers, or null when only the total is known) }, or null when the round was not counted. */
export function lostOf(r) {
  const { lost = null, lostTotal } = lostFields(r);
  if (lost) return { total: add(lost), holes: lost };
  return lostTotal === undefined ? null : { total: lostTotal, holes: null };
}

export const ballsText = (n) => (n === 0 ? 'no balls lost' : `${n} ${n === 1 ? 'ball' : 'balls'} lost`);

/**
 * Everything over a list of rounds, oldest first, or null when none was counted:
 *   total, rounds         every ball, and how many rounds were counted (9-hole rounds too)
 *   full, average, clean  the 18-hole rounds: how many, balls a round (null without one), and how many lost none
 *   most                  { round, total } the 18-hole round that lost the most (the latest on a tie), null when none was lost
 *   byHole                null without a round counted by hole, else
 *     { rounds, holes (18 totals), run, now, cost }
 *     run, now            the most holes in a row without a lost ball, and how many it is now
 *     cost                { on, off, holes } average against par on the holes with a lost ball and on the rest, or null
 */
export function lostTotals(rounds) {
  const counted = rounds.map((r) => ({ r, ...lostOf(r) })).filter((x) => x.total !== undefined);
  if (!counted.length) return null;
  const full = counted.filter((x) => x.r.holes !== 9);
  const most = full.reduce((m, x) => (x.total && (!m || x.total >= m.total) ? { round: x.r, total: x.total } : m), null);
  return {
    total: add(counted.map((x) => x.total)),
    rounds: counted.length,
    full: full.length,
    average: mean(full.map((x) => x.total)),
    clean: full.filter((x) => !x.total).length,
    most,
    byHole: holesLost(counted.filter((x) => x.holes)),
  };
}

function holesLost(counted) {
  if (!counted.length) return null;
  const holes = Array.from({ length: HOLE_COUNT }, (_, i) => add(counted.map((x) => x.holes[i])));
  let run = 0;
  let now = 0;
  const on = [];
  const off = [];
  for (const { r, holes: lost } of counted) {
    const scores = validHoleScores(r.holeScores) ? r.holeScores : null;
    lost.forEach((n, i) => {
      now = n ? 0 : now + 1;
      run = Math.max(run, now);
      if (scores) (n ? on : off).push(scores[i]);
    });
  }
  return { rounds: counted.length, holes, run, now, cost: on.length && off.length ? { on: mean(on), off: mean(off), holes: on.length } : null };
}

/**
 * The holes that took the most balls: [{ id, course, hole, lost, rounds }], most first. A hole belongs to its course
 * (`venueOf(round)` gives its id), and `rounds` is how many counted rounds were played there.
 */
export function ballEaters(rounds, venueOf = (r) => r.courseId, count = 5) {
  const courses = new Map();
  for (const r of rounds) {
    const x = lostOf(r);
    if (!x?.holes) continue;
    const id = venueOf(r) || r.course;
    const c = courses.get(id) || { id, rounds: 0, lost: Array(HOLE_COUNT).fill(0) };
    c.course = r.course || 'Unknown course';
    c.rounds++;
    x.holes.forEach((n, i) => (c.lost[i] += n));
    courses.set(id, c);
  }
  return [...courses.values()]
    .flatMap((c) => c.lost.map((lost, i) => ({ id: c.id, course: c.course, hole: i + 1, lost, rounds: c.rounds })))
    .filter((h) => h.lost)
    .sort((a, b) => b.lost - a.lost || b.lost / b.rounds - a.lost / a.rounds || a.course.localeCompare(b.course) || a.hole - b.hole)
    .slice(0, count);
}

/** One point per counted 18-hole round, in the order given, for the chart. */
export const lostTrend = (rounds) =>
  rounds.flatMap((r) => {
    const x = r.holes === 9 ? null : lostOf(r);
    return x ? [{ id: r.id, date: r.date, course: r.course, value: x.total }] : [];
  });
