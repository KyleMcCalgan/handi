// Pace of play: the sums. Pure, no DOM and no Firebase (tests/pace.test.js). What it shows is in js/pace-view.js.
//
// Everything comes from the note of a round (js/played.js): `minutes` for the whole round, `sections` for every three
// holes and `players` for how many were on the card. A round without `minutes` takes no part. Every answer says how many
// rounds it rests on, and nothing is called a pattern before it has been seen ENOUGH times.

import { readSections } from './played.js?v=20261228-3';

export const ENOUGH = 2; // rounds behind each side of a comparison
const RECENT = 5; // "lately"
const HALVES = 6; // rounds before the quick ones are held against the slow ones

const mean = (list) => (list.length ? list.reduce((s, v) => s + v, 0) / list.length : null);
const minutesOf = (list) => mean(list.map((x) => x.minutes));

/** What three holes are called. A nine can be the front or the back one, which its round does not say. */
export const sectionNames = (holes) => (holes === 9 ? ['First three', 'Middle three', 'Last three'] : ['1–3', '4–6', '7–9', '10–12', '13–15', '16–18']);

/** The rounds with a time, in the order given (oldest first): { round, id, date, holes, minutes, players, sections, courseId, course }. */
export function timedRounds(rounds, { noteOf, venueOf = (r) => r.courseId }) {
  return rounds.flatMap((r) => {
    const note = noteOf(r);
    if (!Number.isInteger(note?.minutes)) return [];
    const holes = r.holes === 9 ? 9 : 18;
    const sections = readSections(note.sections);
    return [{
      round: r, id: r.id, date: r.date, holes, minutes: note.minutes, players: note.players ?? null,
      sections: sections?.length === holes / 3 ? sections : null, courseId: venueOf(r) || '', course: r.course || 'Unknown course',
    }];
  });
}

/** The time of a round: average, a hole, the quickest one, and the last few against those before, once there are enough of both. */
export function paceSummary(list) {
  if (!list.length) return null;
  const average = minutesOf(list);
  const [recent, before] = [list.slice(-RECENT), list.slice(0, -RECENT)];
  return {
    rounds: list.length,
    average,
    perHole: average / list[0].holes,
    quickest: list.reduce((a, b) => (b.minutes <= a.minutes ? b : a)), // the latest of equals
    recent: before.length >= ENOUGH ? { rounds: recent.length, average: minutesOf(recent), before: before.length, change: minutesOf(recent) - minutesOf(before) } : null,
  };
}

/**
 * Every three holes: { parts: [{ name, first, rounds, average }], quickest, slowest, rounds, usual, nines }, or null when no round has
 * them. `quickest` and `slowest` are parts, or null while there is nothing to compare. The first three holes have the wait
 * on the first tee in them, so they are never named the slowest and are left out of `usual`; they can be the quickest in
 * spite of it.
 */
export function paceSections(list) {
  const timed = list.filter((x) => x.sections);
  if (!timed.length) return null;
  const parts = sectionNames(timed[0].holes).map((name, i) => {
    const known = timed.map((x) => x.sections[i]).filter((v) => v !== null);
    return { name, first: i === 0, rounds: known.length, average: mean(known) };
  });
  const enough = parts.filter((x) => x.rounds >= ENOUGH);
  const later = enough.filter((x) => !x.first);
  const pick = (from, better) => (from.length ? from.reduce((a, b) => (better(b.average, a.average) ? b : a)) : null);
  let [quickest, slowest] = enough.length >= 2 && later.length ? [pick(enough, (a, b) => a < b), pick(later, (a, b) => a > b)] : [null, null];
  if (quickest && slowest.average - quickest.average < 1) quickest = slowest = null; // all the same, to the minute
  const whole = timed.filter((x) => x.holes === 18 && x.sections.every((v) => v !== null));
  const nine = (x, from) => x.sections.slice(from, from + 3).reduce((s, v) => s + v, 0);
  return {
    parts, quickest, slowest,
    rounds: timed.length,
    usual: mean(parts.filter((x) => x.rounds && !x.first).map((x) => x.average)),
    nines: whole.length ? { rounds: whole.length, front: mean(whole.map((x) => nine(x, 0))), back: mean(whole.map((x) => nine(x, 3))) } : null,
  };
}

/** Each course: { id, name, rounds, average, quickest }, the most played first. */
export function paceByCourse(list) {
  const by = new Map();
  for (const x of list) {
    const key = x.courseId || x.course;
    if (!by.has(key)) by.set(key, []);
    by.get(key).push(x);
  }
  return [...by].map(([id, own]) => ({ id, name: own.at(-1).course, rounds: own.length, average: minutesOf(own), quickest: Math.min(...own.map((x) => x.minutes)) }))
    .sort((a, b) => b.rounds - a.rounds || a.name.localeCompare(b.name));
}
/** The rounds at one course of paceByCourse(). */
export const atCourse = (list, id) => list.filter((x) => (x.courseId || x.course) === id);

/** By how many were on the card: `sizes` [{ players, rounds, average }], and the smallest and largest group with enough rounds. */
export function paceByPlayers(list) {
  const sizes = [1, 2, 3, 4].flatMap((players) => {
    const own = list.filter((x) => x.players === players);
    return own.length ? [{ players, rounds: own.length, average: minutesOf(own) }] : [];
  });
  const enough = sizes.filter((x) => x.rounds >= ENOUGH);
  return { sizes, between: enough.length >= 2 ? { small: enough[0], large: enough.at(-1), minutes: enough.at(-1).average - enough[0].average } : null };
}

/** How you score in the quicker half of your rounds and in the slower half, against par. The one in the middle is in neither. */
export function paceAndScore(list) {
  const scored = list.filter((x) => Number.isFinite(Number(x.round.score)) && Number(x.round.par) > 0).sort((a, b) => a.minutes - b.minutes);
  const half = Math.floor(scored.length / 2);
  if (scored.length < HALVES) return null;
  const [quick, slow] = [scored.slice(0, half), scored.slice(-half)];
  if (quick.at(-1).minutes === slow[0].minutes) return null; // nothing between them
  const over = (own) => mean(own.map((x) => Number(x.round.score) - Number(x.round.par)));
  return { rounds: half, quick: { average: minutesOf(quick), over: over(quick) }, slow: { average: minutesOf(slow), over: over(slow) } };
}
