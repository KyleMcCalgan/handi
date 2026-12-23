// Fills in hole scores on rounds you already have, from a "scorecard file" loaded with Import backup. It only ever
// adds hole-by-hole detail: it creates no rounds, and it leaves a round alone if the holes do not add up to its score.
//
//   { "format": "handi-scorecards",
//     "courses": [{ "course": "Name", "pars": [18 numbers], "strokeIndex": [18 numbers, optional] }],
//     "rounds":  [{ "date": "2026-12-21", "course": "Name", "scores": [18 strokes, hole 1 first] }] }
//
// Pure (no DOM, no Firebase); see tests/scorecard.test.js.

import { docId, looseMatch, validHolePars, validStrokeIndex } from './courses.js?v=20261223-15';
import { validHoleScores } from './prince.js?v=20261223-15';

export const isScorecardFile = (data) => Boolean(data) && data.format === 'handi-scorecards';

const sum = (a) => a.reduce((s, v) => s + v, 0);
const sameCourse = (a, b) => docId(a) === docId(b) || looseMatch(a, b) || looseMatch(b, a);

/**
 * rounds: the player's rounds as the app holds them. Returns
 *   updates   [{ id, date, course, courseId, par, oldPar, holeScores }]
 *   cards     [{ courseId, course, pars, strokeIndex? }]  one per course that had a round matched
 *   problems  plain sentences for whatever was left out
 */
export function planScorecards(data, rounds) {
  if (!isScorecardFile(data) || !Array.isArray(data.courses) || !Array.isArray(data.rounds)) throw Error('Unsupported scorecard file');
  const problems = [];
  const updates = [];
  const cards = new Map();
  for (const entry of data.rounds) {
    const label = `${entry.course} on ${entry.date}`;
    const card = data.courses.find((c) => c.course === entry.course);
    if (!card || !validHolePars(card.pars) || card.pars.length !== 18) {
      problems.push(`${label}: the file has no 18-hole par list for this course.`);
      continue;
    }
    const scores = entry.scores;
    if (!Array.isArray(scores) || scores.length !== 18 || !scores.every((v) => Number.isInteger(v) && v > 0)) {
      problems.push(`${label}: needs 18 hole scores.`);
      continue;
    }
    const here = rounds.filter((r) => r.date === entry.date && sameCourse(r.course, entry.course));
    const full = here.filter((r) => r.holes !== 9);
    const matches = full.filter((r) => Number(r.score) === sum(scores));
    if (matches.length !== 1) {
      if (!here.length) problems.push(`${label}: you have no round there on that date.`);
      else if (!full.length) problems.push(`${label}: saved as 9-hole rounds, which cannot hold hole scores.`);
      else if (!matches.length) problems.push(`${label}: your saved score is ${full.map((r) => r.score).join(' and ')}, but these holes add up to ${sum(scores)}.`);
      else problems.push(`${label}: more than one round matches, so none was changed.`);
      continue;
    }
    const r = matches[0];
    const holeScores = scores.map((v, i) => v - card.pars[i]);
    if (!validHoleScores(holeScores)) {
      problems.push(`${label}: a hole score is out of range.`);
      continue;
    }
    updates.push({ id: r.id, date: r.date, course: r.course, courseId: r.courseId, par: sum(card.pars), oldPar: r.par, holeScores });
    if (r.courseId) {
      const c = { courseId: r.courseId, course: r.course, pars: card.pars };
      if (validStrokeIndex(card.strokeIndex, 18)) c.strokeIndex = card.strokeIndex;
      cards.set(r.courseId, c);
    }
  }
  return { updates, cards: [...cards.values()], problems };
}
