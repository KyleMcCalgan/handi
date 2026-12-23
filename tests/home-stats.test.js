import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../js/handicap.js';
import { valueToReach, scoreFor, usualCourses, bestValue, recentForm, normalizeGoals, goalProblem, makeGoal, goalProgress, dailyLine } from '../js/home-stats.js';

const rated = { useCourseRatings: true, useCustomSelection: false, customBestCount: 8, customWindowCount: 20 };
const par = { ...rated, useCourseRatings: false };
const tee = { name: 'Here', par: 72, rating: 71.2, slope: 128 };
const list = (scores) => scores.map((score, i) => ({ id: 'r' + i, date: `2026-01-${String(i + 1).padStart(2, '0')}`, holes: 18, score, par: 72, rating: 71.2, slope: 128 }));

const twenty = list([92, 90, 88, 95, 86, 91, 93, 89, 94, 90, 92, 97, 88, 91, 90, 93, 95, 89, 92, 90]);

test('the score needed is the highest that reaches the target, over one round or several', () => {
  for (const settings of [rated, par]) {
    const now = calculate(twenty, settings).handicap;
    for (const count of [1, 3, 5]) {
      const target = Math.round((now - 0.6) * 10) / 10;
      const score = scoreFor(tee, valueToReach(twenty, settings, target, count), settings);
      const after = (s) => Number(calculate([...twenty, ...Array.from({ length: count }, (_, i) => ({ ...tee, id: 'n' + i, date: '2026-02-01', holes: 18, score: s }))], settings).handicap.toFixed(1));
      assert.ok(after(score) <= target, `${score} over ${count} reaches ${target}`);
      assert.ok(after(score + 1) > target, 'one more would not do');
    }
    assert.ok(valueToReach(twenty, settings, now - 1, 5) > valueToReach(twenty, settings, now - 1, 1), 'more rounds ask less of each');
  }
});

test('harder tees allow a higher score for the same value', () => {
  assert.equal(scoreFor(tee, 15, rated), 88); // (88 - 71.2) x 113 / 128 = 14.8
  assert.equal(scoreFor({ par: 72, rating: 68, slope: 113 }, 15, rated), 83);
  assert.equal(scoreFor(tee, 15, par), 87);
  assert.equal(scoreFor({ par: 72 }, 15, rated), null, 'no rating');
  assert.equal(bestValue(twenty, par), 14);
});

test('the usual courses: most played lately, then most recent, on the tees played last', () => {
  const r = (venueId, teeId, day) => ({ venueId, teeId, date: `2026-03-${String(day).padStart(2, '0')}` });
  const rounds = [r('a', 'white', 1), r('a', 'blue', 5), r('b', 'white', 2), r('c', 'white', 9), r('d', 'white', 3)];
  assert.deepEqual(usualCourses(rounds), [{ venueId: 'a', teeId: 'blue' }, { venueId: 'c', teeId: 'white' }, { venueId: 'd', teeId: 'white' }]);
  assert.deepEqual(usualCourses([]), []);
});

test('recent form compares each round with the handicap going into it', () => {
  assert.equal(recentForm([{ id: 'a', value: 20, before: null }]), null);
  const entries = [30, 30, 30, 20, 18, 22, 19, 21].map((value, i) => ({ id: 'r' + i, value, before: i < 3 ? null : 20 }));
  const form = recentForm(entries);
  assert.deepEqual(form.rounds.map((r) => r.diff), [0, -2, 2, -1, 1]);
  assert.equal(form.average, 20);
  assert.equal(form.against.previousN, 3);
  assert.equal(form.against.delta, -10);
});

test('goals: only valid ones are kept, one for each way of calculating', () => {
  assert.deepEqual(normalizeGoals(undefined), {});
  assert.deepEqual(normalizeGoals({ rating: { target: 14, from: 16, x: 1 }, overPar: { target: 'a', from: 20 }, other: {} }), { rating: { target: 14, from: 16 } });
  assert.deepEqual(normalizeGoals({ rating: { target: 16, from: 16 } }), {});
});

test('goals: checking what was typed', () => {
  assert.equal(goalProblem(14, 15.5), '');
  assert.match(goalProblem(NaN, 15.5), /Enter a handicap/);
  assert.match(goalProblem(15.5, 15.52), /lower than your 15\.5/);
  assert.match(goalProblem(-11, 15.5), /-10 or higher/);
});

test('goals: progress, and what changing one keeps', () => {
  const goal = makeGoal(14, 16.04);
  assert.deepEqual(goal, { target: 14, from: 16 });
  assert.deepEqual(goalProgress(goal, 15), { target: 14, left: 1, part: 0.5, reached: false });
  assert.equal(goalProgress(goal, 17).part, 0, 'going up does not go below nothing');
  assert.deepEqual(goalProgress(goal, 13.8), { target: 14, left: 0, part: 1, reached: true });
  assert.equal(goalProgress(goal, 14.04).reached, true, 'it reads 14.0');
  assert.equal(goalProgress(undefined, 15), null);
  assert.deepEqual(makeGoal(13, 15, goal), { target: 13, from: 16 }, 'still under way: the start stays');
  assert.deepEqual(makeGoal(12, 13.8, goal), { target: 12, from: 13.8 }, 'reached: a new start');
});

test('the Daily tile says whether today is played and keeps a streak alive', () => {
  const today = '2026-12-23';
  assert.equal(dailyLine(null, today), 'New today');
  assert.equal(dailyLine({ streak: 1, lastDate: today }, today), 'Played today');
  assert.equal(dailyLine({ streak: 4, lastDate: today }, today), 'Played · 4 day streak');
  assert.equal(dailyLine({ streak: 4, lastDate: '2026-12-22' }, today), 'Keep your 4 day streak');
  assert.equal(dailyLine({ streak: 4, lastDate: '2026-12-20' }, today), 'New today');
});
