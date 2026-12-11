import test from 'node:test';
import assert from 'node:assert/strict';
import { planSeedImport, SERVER_TIME } from '../tools/seed/seed-plan.mjs';

const rows = [
  { id: 'royaldurbangolfclub', name: 'Royal Durban Golf Club', town: 'Durban', country: 'South Africa', tees: [
    { name: 'White', holes: 18, men: { par: 72, rating: 71.6, slope: 119 }, women: { par: 72, rating: 77.7, slope: 137 } },
    { name: 'Blue', holes: 18, men: { par: 72, rating: 68.7, slope: 116 } },
  ] },
  { id: 'newclub', name: 'New Club', town: 'Pretoria', country: 'South Africa', tees: [{ name: 'Red', holes: 18, women: { par: 72, rating: 70, slope: 120 } }] },
];
const existing = new Map([
  ['royaldurbangolfclub', { venue: { name: 'Royal Durban Golf Club' }, tees: new Map([['white', { men: { par: 72, rating: 71.6, slope: 119, source: 'official' } }]]) }],
]);

test('adds what is missing and tags it with the file\'s source', () => {
  const { ops, report } = planSeedImport({ rows, source: 'ai', adminUid: 'admin1', adminName: 'Kyle', existing });
  assert.deepEqual([report.newVenues, report.existingVenues, report.newTees, report.newRatings, report.skippedRatings], [1, 1, 2, 3, 1]);
  const venue = ops.find((o) => o.path === 'courses/newclub');
  assert.deepEqual([venue.data.source, venue.data.town, venue.data.createdBy, venue.data.createdAt], ['ai', 'Pretoria', 'admin1', SERVER_TIME]);
  const blue = ops.find((o) => o.path === 'courses/royaldurbangolfclub/tees/blue');
  assert.equal(blue.kind, 'set');
  assert.deepEqual([blue.data.men.source, blue.data.men.addedByName, blue.data.men.addedAt], ['ai', 'Kyle', SERVER_TIME]);
});

test('fills an empty rating slot on an existing tee set with an update, and never touches an existing rating', () => {
  const { ops } = planSeedImport({ rows, source: 'ai', adminUid: 'admin1', existing });
  const white = ops.find((o) => o.path === 'courses/royaldurbangolfclub/tees/white');
  assert.equal(white.kind, 'update');
  assert.deepEqual(Object.keys(white.data), ['women']);
  assert.equal(ops.filter((o) => o.path === 'courses/royaldurbangolfclub').length, 0, 'an existing venue is not rewritten');
});

test('reports where an existing value differs from the list, and keeps the existing one', () => {
  const changed = new Map([['royaldurbangolfclub', { venue: { name: 'Royal Durban Golf Club' }, tees: new Map([['white', { men: { par: 72, rating: 71.6, slope: 128, source: 'official' } }]]) }]]);
  const { report, ops } = planSeedImport({ rows, source: 'ai', adminUid: 'admin1', existing: changed });
  assert.equal(report.conflicts.length, 1);
  assert.deepEqual([report.conflicts[0].set, report.conflicts[0].existing.slope, report.conflicts[0].seed.slope], ['men', 128, 119]);
  assert.ok(!ops.some((o) => o.data && o.data.men && o.path.endsWith('/white')), 'the existing rating is not written again');
});

test('running it again adds nothing', () => {
  const first = planSeedImport({ rows, source: 'ai', adminUid: 'admin1', existing });
  const after = new Map(existing);
  after.set('royaldurbangolfclub', { venue: { name: 'x' }, tees: new Map([['white', { men: {}, women: {} }], ['blue', { men: {} }]]) });
  after.set('newclub', { venue: { name: 'New Club' }, tees: new Map([['red', { women: {} }]]) });
  const again = planSeedImport({ rows, source: 'ai', adminUid: 'admin1', existing: after });
  assert.ok(first.ops.length > 0);
  assert.equal(again.ops.length, 0);
});
