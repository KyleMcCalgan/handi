// Works out what importing the seed file would write, without touching Firestore. Pure, so tests/seed-plan.test.js
// can check it. tools/seed/import-seed.mjs reads what already exists, calls this, and applies the result.
//
// Rules (the same as the in-app import): existing courses, tee sets and ratings are never overwritten; the import only
// adds what is missing. Where an existing rating differs from the seed, it is reported as a conflict instead.

import { docId, nameTokens } from '../../js/courses.js';

export const SERVER_TIME = '__serverTimestamp__';

/**
 * rows:     validated rows from validateLibraryRows (id, name, town, country, tees)
 * source:   'ai' or 'official'
 * existing: Map of venueId -> { venue, tees: Map of teeId -> teeDoc }   (only for venues that exist)
 * Returns { ops, report }. An op is { kind: 'set' | 'update', path, data }.
 */
export function planSeedImport({ rows, source, adminUid, adminName = 'Admin', existing }) {
  const ops = [];
  const report = { newVenues: 0, existingVenues: 0, newTees: 0, newRatings: 0, skippedRatings: 0, conflicts: [] };
  const stamp = (v) => ({ ...v, source, addedBy: adminUid, addedByName: String(adminName).slice(0, 40), addedAt: SERVER_TIME });

  for (const row of rows) {
    const id = row.id || docId(row.name);
    const have = existing.get(id);
    if (!have) {
      const venue = { name: row.name, nameLower: row.name.toLowerCase(), nameTokens: nameTokens(row.name), source, createdBy: adminUid, createdAt: SERVER_TIME };
      if (row.town) venue.town = row.town;
      if (row.country) venue.country = row.country;
      ops.push({ kind: 'set', path: `courses/${id}`, data: venue });
      report.newVenues++;
    } else report.existingVenues++;

    for (const tee of row.tees) {
      const teeId = docId(tee.name);
      const haveTee = have && have.tees.get(teeId);
      const blocks = {};
      for (const set of ['men', 'women']) {
        if (!tee[set]) continue;
        if (haveTee && haveTee[set]) {
          report.skippedRatings++;
          const e = haveTee[set];
          if (e.rating !== tee[set].rating || e.slope !== tee[set].slope || (tee[set].par && e.par !== tee[set].par)) {
            report.conflicts.push({ course: have.venue.name || row.name, tee: tee.name, set, existing: { par: e.par, rating: e.rating, slope: e.slope, source: e.source }, seed: { par: tee[set].par, rating: tee[set].rating, slope: tee[set].slope } });
          }
        } else {
          blocks[set] = stamp(tee[set]);
          report.newRatings++;
        }
      }
      if (!haveTee) {
        ops.push({ kind: 'set', path: `courses/${id}/tees/${teeId}`, data: { name: tee.name, holes: tee.holes === 9 ? 9 : 18, source, createdBy: adminUid, createdAt: SERVER_TIME, ...blocks } });
        report.newTees++;
      } else if (Object.keys(blocks).length) {
        ops.push({ kind: 'update', path: `courses/${id}/tees/${teeId}`, data: blocks });
      }
    }
  }
  return { ops, report };
}
