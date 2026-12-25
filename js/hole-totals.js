// Putts, fairways and greens over many rounds, for the Statistics tab and a course's own page: pure helpers, no DOM
// and no Firebase (tests/hole-totals.test.js). What one round holds, and what counts as a green, is in hole-stats.js.
//
// A hole that was not recorded is left out, never counted as nothing, and every figure comes with how many rounds or
// holes it is based on. `parsOf(round)` gives the 18 pars of the round's course, or null when it has no scorecard.

import { HOLE_COUNT, validHoleScores } from './prince.js?v=20261225-17';
import { validPutts, validFairways, greensHit, hasFairway } from './hole-stats.js?v=20261225-17';
import { lostOf } from './lost-balls.js?v=20261225-17';
import { mean } from './stats.js?v=20261225-17';

export const ENOUGH_ROUNDS = 3; // before calling a course or a hole better or worse than another
export const ENOUGH_MISSES = 3; // on one side, before calling it the usual miss
const PART_OF_ROUND = { fairways: 7, greens: 9 }; // a round needs this many to be a point on the chart

const HOLES = Array.from({ length: HOLE_COUNT }, (_, i) => i);
const add = (a) => a.reduce((s, v) => s + v, 0);
const share = (hit, of) => (of ? hit / of : null);
const knownPars = (pars) => Array.isArray(pars) && pars.length === HOLE_COUNT;

/** The rounds these figures may use: 18 holes, and qualifying unless the player asks for the others too. */
export const usableRounds = (rounds, includeAll = false) => rounds.filter((r) => r.holes !== 9 && (includeAll || r.qualifying));

/** Does the round have putts, fairways or (for a course's holes) scores? */
export const hasShots = (r) => validPutts(r.putts) || validFairways(r.fairways);

/** One round as 18 holes: { score, putts, fairway, green, lost }, each null when not recorded. */
function holesOf(r, pars) {
  const scores = validHoleScores(r.holeScores) ? r.holeScores : null;
  const putts = validPutts(r.putts) ? r.putts : null;
  const fairways = validFairways(r.fairways) ? r.fairways : null;
  const greens = greensHit(scores, putts);
  const lost = lostOf(r)?.holes || null;
  return HOLES.map((i) => ({
    score: scores ? scores[i] : null,
    putts: putts ? putts[i] : null,
    fairway: fairways && hasFairway(pars, i) ? fairways[i] : null,
    green: greens[i],
    lost: lost ? lost[i] : null,
  }));
}

function fairwayTotals(sides) {
  const count = (side) => sides.filter((v) => v === side).length;
  const hit = count('centre');
  return { of: sides.length, hit, left: count('left'), right: count('right'), rate: share(hit, sides.length) };
}

const greenTotals = (greens) => {
  const hit = greens.filter(Boolean).length;
  return { of: greens.length, hit, rate: share(hit, greens.length) };
};

/**
 * Everything over a list of rounds. Each part is null when nothing was recorded for it:
 *   putts     { holes, perHole, rounds, perRound, full, one, two, three }   perRound uses only the `full` rounds, those
 *             with putts on all 18 holes, and is null without one. one: holes with 0 or 1 putts; three: 3 or more.
 *   onGreens  { greens, perHole }                    putts on the greens hit in regulation
 *   fairways  { of, hit, left, right, rate, rounds, noPars }   noPars: rounds at a course with no scorecard
 *   greens    { of, hit, rate, rounds }
 *   after     { hit: { of, hit, rate }, miss: { of, hit, rate } }   greens after hitting and after missing the fairway
 */
export function holeTotals(rounds, parsOf = () => null) {
  const each = rounds.map((r) => ({ pars: parsOf(r), holes: holesOf(r, parsOf(r)) }));
  const all = each.flatMap((x) => x.holes);
  const having = (key) => each.filter((x) => x.holes.some((h) => h[key] !== null)).length;

  const putted = all.filter((h) => h.putts !== null);
  const full = each.filter((x) => x.holes.every((h) => h.putts !== null));
  const driven = all.filter((h) => h.fairway !== null);
  const greens = all.filter((h) => h.green !== null);
  const reached = greens.filter((h) => h.green);
  const both = driven.filter((h) => h.green !== null);
  const after = (hit) => greenTotals(both.filter((h) => (h.fairway === 'centre') === hit).map((h) => h.green));

  return {
    putts: putted.length
      ? {
          holes: putted.length,
          perHole: mean(putted.map((h) => h.putts)),
          rounds: having('putts'),
          full: full.length,
          perRound: mean(full.map((x) => add(x.holes.map((h) => h.putts)))),
          one: putted.filter((h) => h.putts <= 1).length,
          two: putted.filter((h) => h.putts === 2).length,
          three: putted.filter((h) => h.putts >= 3).length,
        }
      : null,
    onGreens: reached.length ? { greens: reached.length, perHole: mean(reached.map((h) => h.putts)) } : null,
    fairways: driven.length
      ? { ...fairwayTotals(driven.map((h) => h.fairway)), rounds: having('fairway'), noPars: each.filter((x) => !knownPars(x.pars) && x.holes.some((h) => h.fairway !== null)).length }
      : null,
    greens: greens.length ? { ...greenTotals(greens.map((h) => h.green)), rounds: having('green') } : null,
    after: both.length ? { hit: after(true), miss: after(false) } : null,
  };
}

/** 'left' or 'right' when one side has enough misses and more than the other, else ''. */
export function usualMiss({ left = 0, right = 0 } = {}) {
  if (Math.max(left, right) < ENOUGH_MISSES || left === right) return '';
  return left > right ? 'left' : 'right';
}

/**
 * One point per round for the chart, in the order given: { id, date, course, value, of }. `kind` is 'putts' (the
 * round's total, only with all 18 holes), 'fairways' or 'greens' (per cent, only with enough holes to mean something).
 */
export function shotTrend(rounds, parsOf, kind) {
  const out = [];
  for (const r of rounds) {
    const t = holeTotals([r], parsOf);
    const x = t[kind];
    if (!x) continue;
    const at = { id: r.id, date: r.date, course: r.course };
    if (kind === 'putts') {
      if (x.full) out.push({ ...at, value: x.perRound, of: HOLE_COUNT });
    } else if (x.of >= PART_OF_ROUND[kind]) out.push({ ...at, value: x.rate * 100, hit: x.hit, of: x.of });
  }
  return out;
}

/**
 * Putts, fairways and greens at one course beside the player's usual figures. `here` and `overall` come from
 * holeTotals, and `overall` includes the rounds here. Returns a row for each part recorded here:
 *   { kind, perHole?, here, usual, rounds, verdict }   verdict: 'better' | 'worse' | 'same', or '' when there are
 *   fewer than three rounds here or three elsewhere. Putts are per round, or per hole when a side has no full round.
 */
export function compareHere(here, overall) {
  const rows = [];
  const row = (kind, a, b, nHere, nAll, step, lowIsGood, extra = {}) => {
    const enough = nHere >= ENOUGH_ROUNDS && nAll - nHere >= ENOUGH_ROUNDS;
    const d = a - b;
    const verdict = !enough ? '' : Math.abs(d) < step ? 'same' : d < 0 === lowIsGood ? 'better' : 'worse';
    rows.push({ kind, here: a, usual: nAll > nHere ? b : null, rounds: nHere, verdict, ...extra });
  };
  if (here.putts) {
    const elsewhereFull = overall.putts.full > here.putts.full;
    if (here.putts.full && (elsewhereFull || overall.putts.rounds === here.putts.rounds)) row('putts', here.putts.perRound, overall.putts.perRound, here.putts.full, overall.putts.full, 0.5, true, { perHole: false });
    else row('putts', here.putts.perHole, overall.putts.perHole, here.putts.rounds, overall.putts.rounds, 0.03, true, { perHole: true });
  }
  for (const kind of ['fairways', 'greens']) {
    if (here[kind]) row(kind, here[kind].rate, overall[kind].rate, here[kind].rounds, overall[kind].rounds, 0.03, false);
  }
  return rows;
}

/** Rounds played at a course (all of them), with the average and best score of the 18-hole rounds that count here. */
export function courseRecord(rounds, includeAll = false) {
  const scored = usableRounds(rounds, includeAll).filter((r) => Number.isFinite(r.score));
  const overs = scored.filter((r) => Number.isFinite(r.par)).map((r) => r.score - r.par);
  return {
    played: rounds.length,
    nine: rounds.filter((r) => r.holes === 9).length,
    counted: scored.length,
    average: mean(scored.map((r) => r.score)),
    averageOver: mean(overs),
    best: scored.length ? Math.min(...scored.map((r) => r.score)) : null,
    last: rounds.reduce((d, r) => (r.date > d ? r.date : d), ''),
  };
}

/**
 * The 18 holes of one course over these rounds:
 *   { hole, par, rounds, average, best, putts: { of, average, three }, fairways: fairwayTotals, greens,
 *     lost: { of, balls } }
 * `rounds` is how many have a score on the hole; average and best are against par, null without one.
 */
export function courseHoles(rounds, pars = null) {
  const each = rounds.map((r) => holesOf(r, pars));
  return HOLES.map((i) => {
    const at = (key) => each.map((holes) => holes[i][key]).filter((v) => v !== null);
    const scores = at('score');
    const putts = at('putts');
    const lost = at('lost');
    return {
      hole: i + 1,
      par: knownPars(pars) ? pars[i] : null,
      rounds: scores.length,
      average: mean(scores),
      best: scores.length ? Math.min(...scores) : null,
      putts: { of: putts.length, average: mean(putts), three: putts.filter((v) => v >= 3).length },
      fairways: fairwayTotals(at('fairway')),
      greens: greenTotals(at('green')),
      lost: { of: lost.length, balls: add(lost) },
    };
  });
}

/** The three hardest and three easiest holes by average against par, or null before there are enough rounds. */
export function holeExtremes(holes, count = 3) {
  const known = holes.filter((h) => h.rounds >= ENOUGH_ROUNDS);
  if (known.length < 2 * count) return null;
  const hardest = [...known].sort((a, b) => b.average - a.average || a.hole - b.hole).slice(0, count);
  const easiest = known
    .filter((h) => !hardest.includes(h))
    .sort((a, b) => a.average - b.average || a.hole - b.hole)
    .slice(0, count);
  return hardest[0].average === easiest[0].average ? null : { hardest, easiest };
}
