// The sums behind Home, with no DOM and no Firebase, so tests/home-stats.test.js covers them in Node.
//
// "Value" and `settings` mean the same as in js/handicap.js. Rounds are qualifying 18-hole rounds, oldest first.

import { calculate, valueOf } from './handicap.js?v=20261223-6';
import { mean, recentVsPrevious } from './stats.js?v=20261223-6';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const tenth = (n) => Math.round(n * 10) / 10;

const FORM = 5;

/**
 * The highest score that would bring the handicap down if it were the next round, on `tee` ({ par, rating, slope }).
 *   { score, over, after, best }   that score, against par, the handicap it leads to, and whether it takes a new best
 *   { any: true }                  whatever you shoot, it comes down
 * Null while there is no handicap, or no rating to work with.
 */
export function scoreToBeat(rounds, settings, tee) {
  const before = calculate(rounds, settings).handicap;
  if (before === null || !tee || !isNum(tee.par)) return null;
  const next = (score) => ({ id: 'next', date: '9999-12-31', holes: 18, score, par: tee.par, rating: tee.rating, slope: tee.slope });
  if (!Number.isFinite(valueOf(next(tee.par), settings))) return null;
  const best = Math.min(...rounds.map((r) => valueOf(r, settings)).filter(Number.isFinite));
  const top = tee.par + 60;
  for (let score = top; score > 0; score--) {
    const after = calculate([...rounds, next(score)], settings).handicap;
    // it has to show: less than 0.05 is "no change" everywhere else in the app
    if (after - before <= -0.05 && tenth(after) < tenth(before)) return score === top ? { any: true } : { score, over: score - tee.par, after, best: valueOf(next(score), settings) < best };
  }
  return null;
}

/**
 * The latest rounds against the handicap held going into each.
 * entries: [{ id, value, before }], oldest first. Null until there is a round to compare.
 */
export function recentForm(entries) {
  const known = entries.filter((e) => isNum(e.value) && isNum(e.before));
  if (!known.length) return null;
  const last = known.slice(-FORM).map((e) => ({ id: e.id, value: e.value, diff: e.value - e.before }));
  const values = entries.map((e) => e.value).filter(isNum);
  return { rounds: last, average: mean(values.slice(-FORM)), against: recentVsPrevious(values, FORM) };
}

/* ----------------------------------------------------------------- goals
 * settings.goals holds one goal per way of calculating, because the two numbers cannot be compared:
 *   { rating?: { target, from }, overPar?: { target, from } }     from: the handicap when the goal was set
 */

export const goalMode = (settings) => (settings.useCourseRatings ? 'rating' : 'overPar');

const GOAL_MIN = -10;
const GOAL_MAX = 60;
const inRange = (v) => isNum(v) && v >= GOAL_MIN && v <= GOAL_MAX;

/** Only what is valid, from the account or a backup file. */
export function normalizeGoals(raw) {
  const out = {};
  for (const mode of ['rating', 'overPar']) {
    const g = raw?.[mode];
    if (g && inRange(g.target) && isNum(g.from) && g.from > g.target && g.from <= 100) out[mode] = { target: g.target, from: g.from };
  }
  return out;
}

/** What is wrong with a typed goal, or ''. */
export function goalProblem(target, handicap) {
  if (!isNum(target)) return 'Enter a handicap, such as 14.0.';
  if (target < GOAL_MIN) return `Enter ${GOAL_MIN} or higher.`;
  if (target > GOAL_MAX) return `Enter ${GOAL_MAX} or lower.`;
  if (tenth(target) >= tenth(handicap)) return `Choose a number lower than your ${handicap.toFixed(1)}.`;
  return '';
}

/** A new goal. Changing one you are still working on keeps where you started. */
export const makeGoal = (target, handicap, old = null) => ({
  target: tenth(target),
  from: tenth(old && tenth(handicap) > old.target ? Math.max(old.from, handicap) : handicap),
});

/** How far along: { target, left, part (0 to 1), reached }, or null without a goal or a handicap. */
export function goalProgress(goal, handicap) {
  if (!goal || !isNum(handicap)) return null;
  const left = Math.max(0, tenth(tenth(handicap) - goal.target));
  const part = (goal.from - handicap) / (goal.from - goal.target);
  return { target: goal.target, left, part: left === 0 ? 1 : Math.max(0, Math.min(1, part)), reached: left === 0 };
}

/* ------------------------------------------------------------- the Daily */

/** The line on the Daily tile. daily: { streak, lastDate } as the game keeps it, or null; today: its UTC date. */
export function dailyLine(daily, today) {
  if (!daily?.lastDate) return 'New today';
  const run = daily.streak > 1 ? daily.streak : 0;
  if (daily.lastDate === today) return run ? `Played · ${run} day streak` : 'Played today';
  const yesterday = new Date(Date.parse(today + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
  return daily.lastDate === yesterday && run ? `Keep your ${run} day streak` : 'New today';
}
