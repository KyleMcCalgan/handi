// How you play each hole number over a set of rounds: pure helpers, no DOM and no Firebase (tests/hole-form.test.js).
//
// Like the Prince of Wales score, hole 1 is compared with hole 1 of every round as strokes against par, so rounds from
// different courses can be mixed. The rounds are the ones selectRounds (js/prince.js) picks: 18 scores each, oldest first.

import { HOLE_COUNT, hasHoleScores } from './prince.js?v=20261225-17';
import { validPutts } from './hole-stats.js?v=20261225-17';
import { lostOf } from './lost-balls.js?v=20261225-17';
import { mean } from './stats.js?v=20261225-17';

export const DEFAULT_ROUNDS = 10;
export const ENOUGH_TIMES = 2; // rounds at a course before one of its holes can be called the hardest or easiest

const HOLES = Array.from({ length: HOLE_COUNT }, (_, i) => i);

/** Under par, par, bogey, and double bogey or worse: how many of each. */
const countResults = (scores) => ({
  under: scores.filter((v) => v < 0).length,
  par: scores.filter((v) => v === 0).length,
  bogey: scores.filter((v) => v === 1).length,
  double: scores.filter((v) => v > 1).length,
});

/** `list` split by course: [{ id, course, items }], in the order they first appear. */
function byCourse(list, roundOf, venueOf) {
  const map = new Map();
  for (const x of list) {
    const r = roundOf(x);
    const id = venueOf(r) || r.course;
    if (!map.has(id)) map.set(id, { id, items: [] });
    const c = map.get(id);
    c.course = r.course || 'Unknown course';
    c.items.push(x);
  }
  return [...map.values()];
}

/**
 * The 18 holes over these rounds:
 *   { hole, average, best, worst, results, played, courses, putts, lost }
 *   played   [{ round, score, par, lost }] one for each round, newest first; par and lost are null when not known
 *   courses  [{ id, course, rounds, average }] where that average comes from, hardest first
 *   putts    the average, or null       lost   { balls, rounds }, or null when no round counted them by hole
 */
export function holeForm(rounds, { parsOf = () => null, venueOf = (r) => r.courseId } = {}) {
  const set = rounds.filter(hasHoleScores);
  if (!set.length) return [];
  const facts = set.map((round) => ({ round, pars: parsOf(round), lost: lostOf(round)?.holes || null }));
  return HOLES.map((i) => {
    const played = facts
      .map(({ round, pars, lost }) => ({ round, score: round.holeScores[i], par: pars?.length === HOLE_COUNT ? pars[i] : null, lost: lost ? lost[i] : null }))
      .reverse();
    const scores = played.map((x) => x.score);
    const putts = set.filter((r) => validPutts(r.putts) && r.putts[i] !== null).map((r) => r.putts[i]);
    const counted = played.filter((x) => x.lost !== null);
    return {
      hole: i + 1,
      average: mean(scores),
      best: Math.min(...scores),
      worst: Math.max(...scores),
      results: countResults(scores),
      played,
      courses: byCourse(played, (x) => x.round, venueOf)
        .map(({ id, course, items }) => ({ id, course, rounds: items.length, average: mean(items.map((x) => x.score)) }))
        .sort((a, b) => b.average - a.average || b.rounds - a.rounds || a.course.localeCompare(b.course)),
      putts: mean(putts),
      lost: counted.length ? { balls: counted.reduce((s, x) => s + x.lost, 0), rounds: counted.length } : null,
    };
  });
}

/**
 * What stands out over the same rounds, each an average against par for one hole:
 *   usual                      every hole
 *   front, back                the two nines             start, middle, finish   holes 1-3, 4-15 and 16-18
 *   pars                       { 3, 4, 5 } each { holes, average }, or null when the course's pars are not known
 *   afterDouble                { times, average } the hole straight after a double bogey or worse, or null
 *   hardest, easiest           { id, course, hole, par, rounds, average } one hole of one course played often enough, or null
 */
export function holeInsights(rounds, { parsOf = () => null, venueOf = (r) => r.courseId } = {}) {
  const set = rounds.filter(hasHoleScores);
  if (!set.length) return null;
  const over = (from, to) => mean(set.flatMap((r) => r.holeScores.slice(from - 1, to)));
  const rated = set.flatMap((r) => {
    const pars = parsOf(r);
    return pars?.length === HOLE_COUNT ? r.holeScores.map((score, i) => ({ score, par: pars[i] })) : [];
  });
  const parOf = (par) => {
    const scores = rated.filter((x) => x.par === par).map((x) => x.score);
    return scores.length ? { holes: scores.length, average: mean(scores) } : null;
  };
  const after = set.flatMap((r) => r.holeScores.slice(1).filter((_, i) => r.holeScores[i] > 1));
  const single = byCourse(set, (r) => r, venueOf)
    .filter((c) => c.items.length >= ENOUGH_TIMES)
    .flatMap((c) => {
      const pars = parsOf(c.items[c.items.length - 1]);
      return HOLES.map((i) => ({ id: c.id, course: c.course, hole: i + 1, par: pars?.length === HOLE_COUNT ? pars[i] : null, rounds: c.items.length, average: mean(c.items.map((r) => r.holeScores[i])) }));
    })
    .sort((a, b) => b.average - a.average || b.rounds - a.rounds || a.hole - b.hole);
  const varied = single.length && single[0].average !== single[single.length - 1].average;
  return {
    usual: over(1, 18),
    front: over(1, 9),
    back: over(10, 18),
    start: over(1, 3),
    middle: over(4, 15),
    finish: over(16, 18),
    pars: { 3: parOf(3), 4: parOf(4), 5: parOf(5) },
    afterDouble: after.length ? { times: after.length, average: mean(after) } : null,
    hardest: varied ? single[0] : null,
    easiest: varied ? single[single.length - 1] : null,
  };
}

/** How a hole compares with your usual one: -2 (much better) to 2 (much worse), for its colour. */
export function holeTone(average, usual) {
  const d = average - usual;
  const size = Math.abs(d) < 0.15 ? 0 : Math.abs(d) < 0.5 ? 1 : 2;
  return size === 0 ? 0 : d < 0 ? -size : size;
}
