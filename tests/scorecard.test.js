import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validHolePars, validStrokeIndex, cardFor, canEditCard } from '../js/courses.js';
import { planScorecards } from '../js/scorecard-import.js';
import { scorecardTable } from '../js/scorecard.js';

const pars = Array(18).fill(4);
const index = Array.from({ length: 18 }, (_, i) => i + 1);
const file = (scores) => ({ format: 'handi-scorecards', courses: [{ course: 'Royal Durban Golf Club', pars }], rounds: [{ date: '2026-12-01', course: 'Royal Durban Golf Club', scores }] });
const round = (extra = {}) => ({ id: 'r1', date: '2026-12-01', course: 'Royal Durban', courseId: 'royaldurban', holes: 18, score: 90, par: 72, ...extra });

test('hole pars and stroke indexes are checked', () => {
  assert.ok(validHolePars(pars));
  assert.ok(!validHolePars([...pars.slice(1), 7]));
  assert.ok(validStrokeIndex(index, 18));
  assert.ok(!validStrokeIndex([1, ...index.slice(0, 17)], 18), 'each number only once');
  assert.equal(cardFor({ card: { pars: [4] } }), null);
  assert.equal(cardFor({ card: { pars } }).strokeIndex, null);
});

test('anyone may add a missing card or stroke index; only official users replace one', () => {
  assert.ok(canEditCard('none', null));
  assert.ok(canEditCard('none', { pars, strokeIndex: null }));
  assert.ok(!canEditCard('none', { pars, strokeIndex: index }));
  assert.ok(canEditCard('adder', { pars, strokeIndex: index }));
});

test('a scorecard file fills in the matching round as strokes against par', () => {
  const plan = planScorecards(file(Array(18).fill(5)), [round({ par: 71 })]);
  assert.deepEqual(plan.updates[0].holeScores, Array(18).fill(1));
  assert.equal(plan.updates[0].par, 72);
  assert.equal(plan.updates[0].oldPar, 71);
  assert.deepEqual(plan.cards, [{ courseId: 'royaldurban', course: 'Royal Durban', pars }]);
  assert.deepEqual(plan.problems, []);
});

test('a round whose score differs, or that is missing, is left alone', () => {
  for (const rounds of [[round({ score: 91 })], [round({ date: '2026-12-02' })], [round({ holes: 9 })]]) {
    const plan = planScorecards(file(Array(18).fill(5)), rounds);
    assert.equal(plan.updates.length, 0);
    assert.equal(plan.problems.length, 1);
  }
});

test('the table shows strokes only when the card par agrees with the round', () => {
  const card = { pars, strokeIndex: null };
  assert.match(scorecardTable(card, { vsPar: Array(18).fill(1), total: 90 }), />Score</);
  assert.match(scorecardTable(card, { vsPar: Array(18).fill(1), total: 89 }), />To par</);
});
