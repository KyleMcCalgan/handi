import test from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLE, CARDS_EXAMPLE, TOP, ROUND, CLUB, SETTINGS, pretty, aiText, importGuideHTML } from '../js/import-guide.js';
import { validHoleScores, holesMatchScore } from '../js/prince.js';
import { validPutts, validFairways, puttsProblem } from '../js/hole-stats.js';
import { lostFields } from '../js/lost-balls.js';
import { validProfile, validStrokeIndex, validHolePars } from '../js/courses.js';
import { normalizeClub } from '../js/yardage.js';
import { planScorecards } from '../js/scorecard-import.js';

const names = (fields) => fields.flatMap(([name]) => name.split(', ')).sort();
const keys = (...items) => [...new Set(items.flatMap(Object.keys))].sort();

test('the example keeps every rule the page gives', () => {
  const [full, nine] = EXAMPLE.rounds;
  assert.ok(validHoleScores(full.holeScores) && holesMatchScore(full.holeScores, full.score, full.par));
  assert.ok(validPutts(full.putts) && !puttsProblem(full.putts, { score: full.score }));
  assert.ok(validFairways(full.fairways) && validProfile(full.rating, full.slope));
  assert.deepEqual(lostFields(full), { lost: full.lost });
  assert.deepEqual(lostFields(nine), { lostTotal: 2 });
  assert.equal(new Set(EXAMPLE.rounds.map((r) => r.id)).size, 2);
  for (const c of EXAMPLE.clubs) assert.deepEqual(normalizeClub(c), c);
});

test('the fields described are the fields of the example, no more and no fewer', () => {
  assert.deepEqual(names(TOP), keys(EXAMPLE));
  assert.deepEqual(names(ROUND), keys(...EXAMPLE.rounds));
  assert.deepEqual(names(CLUB), keys(...EXAMPLE.clubs));
  assert.deepEqual(names(SETTINGS), keys(EXAMPLE.settings));
  for (const r of EXAMPLE.rounds) for (const [name, must] of ROUND) if (must) assert.ok(name in r, name);
});

test('the scorecard example adds its holes to the round of the other example', () => {
  const [card] = CARDS_EXAMPLE.courses;
  assert.ok(validHolePars(card.pars) && validStrokeIndex(card.strokeIndex, 18));
  const plan = planScorecards(CARDS_EXAMPLE, [{ ...EXAMPLE.rounds[0], courseId: 'examplegolfclub' }]);
  assert.deepEqual(plan.problems, []);
  assert.deepEqual(plan.updates[0].holeScores, EXAMPLE.rounds[0].holeScores);
});

test('the text for an AI has the example as valid JSON and every field', () => {
  assert.deepEqual(JSON.parse(pretty(EXAMPLE)), EXAMPLE);
  assert.ok(aiText().includes(pretty(EXAMPLE)));
  for (const [name] of [...TOP, ...ROUND, ...CLUB, ...SETTINGS]) assert.ok(aiText().includes(`- ${name} (`), name);
  assert.doesNotMatch(aiText() + importGuideHTML(), /undefined|NaN|\[object/);
});
