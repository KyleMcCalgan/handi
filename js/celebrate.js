// When a new round lowers the handicap: whether to celebrate, how much, and how the number counts down.
// Pure, no DOM and no Firebase (tests/celebrate.test.js). The screen is in js/celebrate-view.js, the sounds in js/sound.js.
//
// The round is judged by itself: the handicap with it against the handicap without it, both worked out at the moment it
// appears. Whatever else changed in the same moment (another device's round, the mode, a stroke index) is in both, so
// only the round can make a difference. Everything is compared as it is shown, with one decimal.

import { calculate, handicapSeries, valueOf } from './handicap.js?v=20261225-10';
import { countedScores } from './hole-limit.js?v=20261225-10';

const shown = (n) => Number(n.toFixed(1)); // the same rounding as on the page
const MOST_STEPS = 16;
const LEAD_MS = 350; // before the number starts to move

/**
 * { from, to, by, low } when round `id` lowers the handicap by 0.1 or more, or null. `rounds` are oldest first;
 * `low`: it has never been this low. A first handicap is not a drop.
 */
export function dropFrom(rounds, id, settings, strokeIndexOf) {
  const qualifying = (list) => {
    const counted = countedScores(list, settings, strokeIndexOf);
    return list.filter((r) => r.qualifying && r.holes !== 9).map((r) => ({ ...r, counted: counted.get(r.id) }));
  };
  const after = qualifying(rounds);
  const round = after.find((r) => r.id === id);
  if (!round || !Number.isFinite(valueOf(round, settings))) return null; // it can only push an old round out
  const before = qualifying(rounds.filter((r) => r.id !== id));
  const [a, b] = [before, after].map((list) => calculate(list, settings).handicap);
  if (a === null || b === null) return null;
  const from = shown(a);
  const to = shown(b);
  if (to >= from) return null;
  const lowest = (list) => Math.min(...handicapSeries(list, settings).map((x) => shown(x.val)));
  // an old round can lower today's handicap and still leave a lower one in the past
  return { from, to, by: shown(from - to), low: to < lowest(before) && to <= lowest(after) };
}

/** The numbers shown on the way down, [{ value, at }], slowing towards the end, which is exactly `to` after `ms`. */
export function countDown(from, to, ms) {
  const tenths = Math.round((from - to) * 10);
  const count = Math.min(tenths, MOST_STEPS);
  return Array.from({ length: count }, (_, i) => {
    const part = (i + 1) / count;
    return { value: shown(from - Math.round(tenths * part) / 10), at: Math.round(ms * (1 - Math.sqrt(1 - part))) };
  });
}

/** When everything happens, in ms from the start: { steps, landed, closes }. `still`: the result at once, without motion. */
export function planFor({ from, to, by, low }, { still = false } = {}) {
  const closes = low || still ? 3500 : 3000;
  if (still) return { steps: [], landed: 0, closes };
  const ms = Math.min(1300, 600 + Math.round(by * 10) * 50);
  return { steps: countDown(from, to, ms).map((s) => ({ ...s, at: s.at + LEAD_MS })), landed: LEAD_MS + ms, closes };
}

/** What a screen reader says, once. */
export const spokenResult = ({ from, to, low }) =>
  `Your handicap went down from ${from.toFixed(1)} to ${to.toFixed(1)}.${low ? ' That is your lowest so far.' : ''}`;
