import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../js/handicap.js';
import { scoreToBeat, recentForm, normalizeGoals, goalProblem, makeGoal, goalProgress, dailyLine } from '../js/home-stats.js';

const rated = { useCourseRatings: true, useCustomSelection: false, customBestCount: 8, customWindowCount: 20 };
const par = { ...rated, useCourseRatings: false };
const tee = { name: 'Here', par: 72, rating: 71.2, slope: 128 };
const list = (scores) => scores.map((score, i) => ({ id: 'r' + i, date: `2026-01-${String(i + 1).padStart(2, '0')}`, holes: 18, score, par: 72, rating: 71.2, slope: 128 }));

test('the score to beat is the highest that lowers the handicap', () => {
  for (const settings of [rated, par]) {
    const rounds = list([92, 90, 88, 95, 86, 91, 93, 89, 94, 90, 92, 97, 88, 91, 90, 93, 95, 89, 92, 90]);
    const now = calculate(rounds, settings).handicap;
    const r = scoreToBeat(rounds, settings, tee);
    const after = (score) => calculate([...rounds, { ...tee, id: 'n', date: '2026-02-01', holes: 18, score }], settings).handicap;
    assert.equal(r.over, r.score - 72);
    assert.equal(r.after, after(r.score));
    assert.ok(after(r.score) <= now - 0.05);
    assert.ok(after(r.score + 1) > now - 0.05, 'one more would not do');
  }
});

test('no score to beat without a handicap or a rating, and it says when it takes a new best', () => {
  assert.equal(scoreToBeat(list([90, 91]), par, tee), null);
  assert.equal(scoreToBeat(list([90, 91, 92]), rated, null), null);
  assert.equal(scoreToBeat(list([90, 91, 92]), rated, { par: 72 }), null);
  // the one great score is about to drop out, and it carries the average
  const rounds = list([60, ...Array(19).fill(95)]);
  assert.deepEqual(scoreToBeat(rounds, { ...par, useCustomSelection: true, customBestCount: 1 }, tee), { score: 59, over: -13, after: -13, best: true });
  assert.equal(scoreToBeat(list([60, 95, 95, 95, 95, 95, 95, 95, 95]), par, tee).best, false);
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
