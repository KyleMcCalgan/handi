import test from 'node:test';
import assert from 'node:assert/strict';
import { planMigration } from '../tools/migration-plan.mjs';

const ts = { seconds: 1 }; // stands in for a Firestore timestamp

const base = () => ({
  adminUid: 'admin1',
  adminName: 'Kyle',
  courses: [
    { id: 'royaldurban', data: { name: 'Royal Durban', createdBy: 'admin1', createdAt: ts, rating: 71.2, slope: 128 }, hasTee: false },
    { id: 'maccauvlei', data: { name: 'Maccauvlei', createdBy: 'admin1', createdAt: ts }, hasTee: false },
  ],
  users: [
    {
      uid: 'admin1',
      settings: { useCourseRatings: true, useCustomSelection: false, customBestCount: 8, customWindowCount: 20 },
      myCourses: [
        { id: 'royaldurban', data: { rating: 70.5, slope: 125 } },
        { id: 'maccauvlei', data: {} },
      ],
      myRatingIds: [],
      rounds: [
        { id: 'r1', data: { date: '2026-01-01', courseId: 'royaldurban', score: 90, par: 72, qualifying: true, notes: '' } },
        { id: 'r2', data: { date: '2026-01-08', courseId: 'maccauvlei', score: 95, par: 71, qualifying: true, notes: '' } },
        { id: 'r3', data: { date: '2026-01-09', courseId: 'maccauvlei', score: 96, par: 71, qualifying: true, notes: '' } },
        { id: 'r4', data: { date: '2026-01-10', courseId: 'gone', score: 96, par: 71, qualifying: true, notes: '' } },
      ],
    },
  ],
});

const find = (ops, path) => ops.find((o) => o.path === path);

test('every venue becomes official with a White tee, and the old rating becomes the men\'s value', () => {
  const { ops, report } = planMigration(base());
  assert.equal(report.venues, 2);
  assert.equal(report.tees, 2);
  const venue = find(ops, 'courses/royaldurban');
  assert.equal(venue.data.source, 'official');
  assert.ok(venue.data.nameTokens.includes('durban'));
  const tee = find(ops, 'courses/royaldurban/tees/white').data;
  assert.equal(tee.name, 'White');
  assert.equal(tee.men.rating, 71.2);
  assert.equal(tee.men.par, 72);
  assert.equal(tee.men.source, 'official');
  assert.equal(tee.men.addedByName, 'Kyle');
  assert.equal(tee.men.addedAt, ts);
  assert.equal(tee.women, undefined);
});

test('a course without a rating gets a tee set with no rating block, and par comes from the rounds', () => {
  const { ops } = planMigration(base());
  const tee = find(ops, 'courses/maccauvlei/tees/white').data;
  assert.equal(tee.men, undefined);
  const rounds = planMigration(base()).ops.filter((o) => o.path.includes('/rounds/'));
  assert.equal(rounds.find((o) => o.path.endsWith('r2')).data.rating, undefined);
});

test('rounds get the tee, names, holes, rating set and a snapshot; personal values win', () => {
  const { ops, report } = planMigration(base());
  const r1 = find(ops, 'users/admin1/rounds/r1').data;
  assert.deepEqual(
    [r1.teeId, r1.courseName, r1.teeName, r1.holes, r1.ratingSet, r1.rating, r1.slope, r1.ratingSource],
    ['white', 'Royal Durban', 'White', 18, 'men', 70.5, 125, 'mine'],
  );
  assert.equal(report.rounds, 3);
  assert.equal(report.roundsSkipped.length, 1);
  assert.match(report.roundsSkipped[0], /gone/);
});

test('a personal value becomes a myRatings document; one equal to the shared value does not', () => {
  const input = base();
  const { ops, report } = planMigration(input);
  assert.deepEqual(find(ops, 'users/admin1/myRatings/royaldurban__white__men').data, { rating: 70.5, slope: 125 });
  assert.equal(report.personalRatings, 1);
  input.users[0].myCourses[0].data = { rating: 71.2, slope: 128 };
  assert.equal(planMigration(input).report.personalRatings, 0);
  const r1 = find(planMigration(input).ops, 'users/admin1/rounds/r1').data;
  assert.equal(r1.ratingSource, 'mine'); // an explicit personal entry is still the player's own value
});

test('the account gets men\'s ratings and the admin role', () => {
  const { ops } = planMigration(base());
  assert.deepEqual(find(ops, 'users/admin1').data, { ratingSet: 'men' });
  assert.deepEqual(find(ops, 'roles/admin1').data, { role: 'admin', name: 'Kyle' });
});

test('running it again changes nothing except the (idempotent) admin role', () => {
  const input = base();
  input.courses.forEach((c) => {
    c.data.source = 'official';
    c.hasTee = true;
  });
  input.users[0].settings.ratingSet = 'men';
  input.users[0].myRatingIds = ['royaldurban__white__men'];
  input.users[0].rounds.forEach((r) => (r.data.teeId = 'white'));
  const { ops, report } = planMigration(input);
  assert.deepEqual(ops.map((o) => o.path), ['roles/admin1']);
  assert.equal(report.rounds + report.venues + report.tees + report.personalRatings, 0);
});

test('cleanup removes the old fields and empty course-list entries only when asked', () => {
  const without = planMigration(base()).ops;
  assert.deepEqual(find(without, 'courses/royaldurban').deleteFields, []);
  assert.equal(find(without, 'users/admin1/myCourses/maccauvlei'), undefined);
  const withCleanup = planMigration({ ...base(), cleanup: true }).ops;
  assert.deepEqual(find(withCleanup, 'courses/royaldurban').deleteFields, ['rating', 'slope']);
  assert.equal(find(withCleanup, 'users/admin1/myCourses/royaldurban').kind, 'delete');
  assert.equal(find(withCleanup, 'users/admin1/myCourses/maccauvlei').kind, 'delete');
  const starred = base();
  starred.users[0].myCourses[1].data = { starred: true, rating: 70, slope: 120 };
  const kept = find(planMigration({ ...starred, cleanup: true }).ops, 'users/admin1/myCourses/maccauvlei');
  assert.equal(kept.kind, 'update');
  assert.deepEqual(kept.deleteFields, ['rating', 'slope']);
});
