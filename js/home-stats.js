// The sums behind Home, with no DOM and no Firebase, so tests/home-stats.test.js covers them in Node.
//
// "Value" and `settings` mean the same as in js/handicap.js. Rounds are qualifying 18-hole rounds, oldest first.

import { calculate, valueOf } from './handicap.js?v=20261223-14';
import { mean, recentVsPrevious } from './stats.js?v=20261223-14';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const tenth = (n) => Math.round(n * 10) / 10;

const FORM = 5;

/** Your lowest value so far, or null. */
export function bestValue(rounds, settings) {
  const values = rounds.map((r) => valueOf(r, settings)).filter(Number.isFinite);
  return values.length ? Math.min(...values) : null;
}

/**
 * The highest value that brings the handicap to `target` when each of the next `count` rounds is that good. It allows for
 * the old scores that drop out on the way. Null when nothing would do.
 */
export function valueToReach(rounds, settings, target, count = 1) {
  const step = settings.useCourseRatings ? 10 : 1; // differentials come in tenths, scores over par in strokes
  // on tees rated 200 with a slope of 113, the differential is the score less 200
  const next = (value) => (i) => ({ id: 'next' + i, date: '9999-12-31', holes: 18, score: 200 + value, par: 200, rating: 200, slope: 113 });
  const reaches = (n) => {
    const { handicap } = calculate([...rounds, ...[...Array(count).keys()].map(next(n / step))], settings);
    return handicap !== null && tenth(handicap) <= tenth(target);
  };
  let low = -60 * step;
  let high = 90 * step;
  if (!reaches(low)) return null;
  if (reaches(high)) return high / step;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (reaches(middle)) low = middle;
    else high = middle;
  }
  return low / step;
}

/** The highest score at `place` ({ par, rating, slope }) that is worth `value` or better, or null. */
export function scoreFor(place, value, settings) {
  for (let score = 200; score > 0; score--) {
    const v = valueOf({ holes: 18, score, par: place.par, rating: place.rating, slope: place.slope }, settings);
    if (Number.isFinite(v) && v <= value) return score;
  }
  return null;
}

/**
 * The courses to show first: most played over your latest 20 rounds, then the most recent. On the tees played last there.
 * rounds: [{ venueId, teeId, date }], only those that can be worked with.
 */
export function usualCourses(rounds, most = 3) {
  const latest = [...rounds].sort((a, b) => b.date.localeCompare(a.date));
  const courses = new Map();
  latest.forEach((r, i) => {
    const c = courses.get(r.venueId) || { venueId: r.venueId, teeId: r.teeId, n: 0, at: i };
    if (i < 20) c.n++;
    courses.set(r.venueId, c);
  });
  return [...courses.values()].sort((a, b) => b.n - a.n || a.at - b.at).slice(0, most).map(({ venueId, teeId }) => ({ venueId, teeId }));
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
