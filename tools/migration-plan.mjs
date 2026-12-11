// Works out how to move the existing data to the venue / tee set / rating set model.
// Pure: it takes plain objects and returns a list of operations, so tests/migration.test.js can check it
// without Firebase. tools/migrate-courses.mjs reads the data, calls this, and applies the result.
//
// Before: courses/{id} = { name, createdBy, createdAt, rating?, slope? }
//         users/{uid}/rounds/{id} = { date, courseId, score, par, qualifying, notes }
//         users/{uid}/myCourses/{id} = { rating?, slope? }   (your list, plus personal values)
//         (the app now only counts myCourses entries marked starred: true, so old entries are simply ignored)
// After:  courses/{id}                  + nameLower, nameTokens, source
//         courses/{id}/tees/white       { name: 'White', holes: 18, men: { par, rating, slope, ... } }
//         users/{uid}/rounds/{id}       + teeId, courseName, teeName, holes, ratingSet, rating?, slope?, ratingSource?
//         users/{uid}/myRatings/{id}__white__men   a personal value that differs from the shared one
//         users/{uid}                   + ratingSet: 'men'
//         roles/{adminUid}              { role: 'admin' }
//
// All existing ratings are White tees, men's ratings, and everything existing is tagged official because the
// administrator is the only user so far. Running it twice does nothing the second time.

import { nameTokens } from '../js/courses.js';

const TEE_ID = 'white';
const SET = 'men';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const validRating = (v) => num(v) !== null && v >= 50 && v <= 90;
const validSlope = (v) => num(v) !== null && v >= 55 && v <= 155;
const validPair = (d) => d && validRating(d.rating) && validSlope(d.slope);

function commonPar(values) {
  const counts = new Map();
  for (const p of values) if (Number.isInteger(p) && p >= 27 && p <= 80) counts.set(p, (counts.get(p) || 0) + 1);
  let best = 72;
  let top = 0;
  for (const [p, n] of counts) if (n > top || (n === top && p === 72)) [best, top] = [p, n];
  return best;
}

/**
 * input: {
 *   adminUid, adminName,
 *   courses: [{ id, data, hasTee }],
 *   users: [{ uid, settings: object|null, rounds: [{ id, data }], myCourses: [{ id, data }], myRatingIds: [string] }],
 *   cleanup: boolean            also remove the old rating/slope fields and empty course-list entries
 * }
 * returns { ops, report }. An op is { kind: 'set'|'update'|'delete', path, data?, deleteFields?, merge? }.
 */
export function planMigration({ adminUid, adminName = 'Admin', courses, users, cleanup = false }) {
  const ops = [];
  const report = { venues: 0, tees: 0, rounds: 0, roundsSkipped: [], personalRatings: 0, settings: 0, cleaned: 0 };
  const byId = new Map(courses.map((c) => [c.id, c]));

  const pars = new Map();
  for (const u of users) for (const r of u.rounds) (pars.get(r.data.courseId) || pars.set(r.data.courseId, []).get(r.data.courseId)).push(r.data.par);

  ops.push({ kind: 'set', path: `roles/${adminUid}`, data: { role: 'admin', name: String(adminName).slice(0, 40) }, merge: true });

  for (const c of courses) {
    const d = c.data;
    const legacyPair = validPair(d);
    if (!d.source) {
      ops.push({
        kind: 'update',
        path: `courses/${c.id}`,
        data: { nameLower: String(d.name).toLowerCase(), nameTokens: nameTokens(d.name), source: 'official' },
        deleteFields: cleanup ? ['rating', 'slope'] : [],
      });
      report.venues++;
    } else if (cleanup && ('rating' in d || 'slope' in d)) {
      ops.push({ kind: 'update', path: `courses/${c.id}`, data: {}, deleteFields: ['rating', 'slope'] });
      report.cleaned++;
    }
    if (!c.hasTee) {
      const tee = { name: 'White', holes: 18, source: 'official', createdBy: d.createdBy || adminUid, createdAt: d.createdAt };
      if (legacyPair) {
        tee[SET] = {
          par: commonPar(pars.get(c.id) || []),
          rating: d.rating,
          slope: d.slope,
          source: 'official',
          addedBy: d.createdBy || adminUid,
          addedByName: String(adminName).slice(0, 40),
          addedAt: d.createdAt,
        };
      }
      ops.push({ kind: 'set', path: `courses/${c.id}/tees/${TEE_ID}`, data: tee });
      report.tees++;
    }
  }

  for (const u of users) {
    const own = new Map(u.myCourses.map((m) => [m.id, m.data]));
    if (u.settings && u.settings.ratingSet !== 'men' && u.settings.ratingSet !== 'women') {
      ops.push({ kind: 'update', path: `users/${u.uid}`, data: { ratingSet: SET } });
      report.settings++;
    }

    for (const [id, m] of own) {
      const shared = byId.get(id)?.data;
      if (validPair(m) && !(shared && shared.rating === m.rating && shared.slope === m.slope) && !u.myRatingIds.includes(`${id}__${TEE_ID}__${SET}`)) {
        ops.push({ kind: 'set', path: `users/${u.uid}/myRatings/${id}__${TEE_ID}__${SET}`, data: { rating: m.rating, slope: m.slope } });
        report.personalRatings++;
      }
      // The old "my list" entries (which the app now ignores, because only starred ones count) can go.
      if (cleanup && m.starred !== true) {
        ops.push({ kind: 'delete', path: `users/${u.uid}/myCourses/${id}` });
        report.cleaned++;
      } else if (cleanup && ('rating' in m || 'slope' in m)) {
        ops.push({ kind: 'update', path: `users/${u.uid}/myCourses/${id}`, data: {}, deleteFields: ['rating', 'slope'] });
        report.cleaned++;
      }
    }

    for (const r of u.rounds) {
      const d = r.data;
      if (d.teeId) continue; // already migrated
      const venue = byId.get(d.courseId)?.data;
      if (!venue) {
        report.roundsSkipped.push(`${u.uid}/${r.id}: course ${d.courseId} no longer exists`);
        continue;
      }
      const mine = own.get(d.courseId);
      const set = { teeId: TEE_ID, courseName: venue.name, teeName: 'White', holes: 18, ratingSet: SET };
      if (validPair(mine)) Object.assign(set, { rating: mine.rating, slope: mine.slope, ratingSource: 'mine' });
      else if (validPair(venue)) Object.assign(set, { rating: venue.rating, slope: venue.slope, ratingSource: 'official' });
      ops.push({ kind: 'update', path: `users/${u.uid}/rounds/${r.id}`, data: set });
      report.rounds++;
    }
  }
  return { ops, report };
}
