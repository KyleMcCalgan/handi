// The handicap estimate, with no DOM and no Firebase, so tests/handicap.test.js covers it in Node.
//
// A "value" is what a round counts as: the score over par, or the course differential in Rating + Slope mode. Very high
// holes are limited first: `counted` on a round has the lower score for each mode (js/hole-limit.js).
// Everything that depends on the player's choices takes their settings:
//   { useCourseRatings, useCustomSelection, customBestCount, customWindowCount }

import { differential } from './courses.js?v=20261225-12';

export const overPar = (r) => Number(r.counted?.overPar?.score ?? r.score) - Number(r.par);

/** 9-hole rounds are recorded but not scored yet. */
export const roundDifferential = (r) =>
  r.holes === 9 || !Number.isFinite(r.rating) ? null : differential(r.counted?.rating?.score ?? r.score, r.rating, r.slope);

export const valueOf = (r, settings) => (settings.useCourseRatings ? roundDifferential(r) : overPar(r));

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

/** How many of the lowest values count, and the early-record adjustment, for `n` usable values (WHS). */
export function officialCountRule(n) {
  if (n < 3) return { count: 0, adjustment: 0 };
  if (n === 3) return { count: 1, adjustment: -2 };
  if (n === 4) return { count: 1, adjustment: -1 };
  if (n === 5) return { count: 1, adjustment: 0 };
  if (n === 6) return { count: 2, adjustment: -1 };
  if (n <= 8) return { count: 2, adjustment: 0 };
  if (n <= 11) return { count: 3, adjustment: 0 };
  if (n <= 14) return { count: 4, adjustment: 0 };
  if (n <= 16) return { count: 5, adjustment: 0 };
  if (n <= 18) return { count: 6, adjustment: 0 };
  if (n === 19) return { count: 7, adjustment: 0 };
  return { count: 8, adjustment: 0 };
}

export const windowSize = (settings) => (settings.useCustomSelection ? settings.customWindowCount : 20);

/** A short name for the score-count rule, for the summary next to the mode switch. */
export const shortRule = (settings) =>
  settings.useCustomSelection ? `Best ${settings.customBestCount} of ${settings.customWindowCount}` : 'WHS schedule';

/** The estimate from qualifying 18-hole rounds, oldest first. */
export function calculate(rounds, settings) {
  const size = windowSize(settings);
  const latest = rounds.slice(-size);
  const value = (r) => valueOf(r, settings);
  const sorted = latest
    .filter((r) => Number.isFinite(value(r)))
    .sort((a, b) => value(a) - value(b) || a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));
  const rule = settings.useCustomSelection
    ? { count: settings.customBestCount, adjustment: 0 }
    : officialCountRule(sorted.length);
  const best = sorted.slice(0, Math.min(rule.count, sorted.length));
  const base = mean(best.map(value));
  const adjustment = settings.useCustomSelection || !settings.useCourseRatings ? 0 : rule.adjustment;
  let handicap = base === null ? null : base + adjustment;
  if (!settings.useCustomSelection && sorted.length < 3) handicap = null;
  return {
    latest,
    best,
    other: sorted.slice(best.length),
    missing: latest.filter((r) => !Number.isFinite(value(r))),
    handicap,
    count: rule.count,
    recordCount: sorted.length,
    window: size,
    adjustment: handicap === null ? 0 : adjustment,
  };
}

/** Each round in the window with its place, and how many more qualifying rounds until it drops out. */
export function windowPositions(rounds, settings) {
  const c = calculate(rounds, settings);
  return c.latest.map((r, i) => ({
    ...r,
    pos: i + 1,
    left: c.window - c.latest.length + i + 1,
    window: c.window,
    inBest: c.best.some((b) => b.id === r.id),
  }));
}

/** The handicap after each qualifying round, for rounds where there was one. */
export function handicapSeries(rounds, settings) {
  return rounds
    .map((r, i) => ({ id: r.id, date: r.date, val: calculate(rounds.slice(0, i + 1), settings).handicap }))
    .filter((x) => Number.isFinite(x.val));
}

/** What changed with the latest qualifying round, and which score leaves the window next. */
export function sinceLastRound(rounds, settings) {
  if (!rounds.length) return null;
  const last = rounds[rounds.length - 1];
  const after = calculate(rounds, settings);
  const before = calculate(rounds.slice(0, -1), settings);
  const value = valueOf(last, settings);
  const earlier = rounds.slice(0, -1).map((r) => valueOf(r, settings)).filter(Number.isFinite);
  const next = windowPositions(rounds, settings)
    .filter((r) => r.inBest)
    .sort((a, b) => a.left - b.left)[0];
  return {
    last,
    value: Number.isFinite(value) ? value : null,
    counted: after.best.some((r) => r.id === last.id),
    handicap: after.handicap,
    delta: before.handicap === null || after.handicap === null ? null : after.handicap - before.handicap,
    newBest: Number.isFinite(value) && earlier.length > 0 && value < Math.min(...earlier),
    nextDrop: next ? { round: next, left: next.left } : null,
  };
}
