// Imports tools/seed/courses-seed.json into Firestore with admin credentials, tagged as the file says ("ai" =
// "AI found", to review in the app). Safe to run more than once: it only adds what is missing.
//
//   GOOGLE_APPLICATION_CREDENTIALS=<credentials file> \
//   node tools/seed/import-seed.mjs --project <projectId> --admin-uid <uid> [--admin-name <name>] [--file <seed.json>] [--apply]
//
// Without --apply it only prints what it would do. Needs: npm install --no-save firebase-admin
// (See tools/migrate-courses.mjs for the ways to get credentials.)

import { readFileSync } from 'node:fs';
import { validateLibraryRows, docId } from '../../js/courses.js';
import { planSeedImport, SERVER_TIME } from './seed-plan.mjs';

const args = process.argv.slice(2);
const value = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const projectId = value('--project');
const adminUid = value('--admin-uid');
const adminName = value('--admin-name') || 'Admin';
const file = value('--file') || new URL('./courses-seed.json', import.meta.url);
if (!projectId || !adminUid) {
  console.error('Usage: node tools/seed/import-seed.mjs --project <projectId> --admin-uid <uid> [--admin-name <name>] [--file <seed.json>] [--apply]');
  process.exit(1);
}

let admin;
try {
  admin = (await import('firebase-admin')).default;
} catch {
  console.error('firebase-admin is not installed. Run: npm install --no-save firebase-admin');
  process.exit(1);
}
admin.initializeApp({ credential: admin.credential.applicationDefault(), projectId });
const db = admin.firestore();
const { FieldValue } = admin.firestore;

const { rows, problems, source } = validateLibraryRows(JSON.parse(readFileSync(file, 'utf8')));
if (problems.length) {
  console.error('Problems in the seed file:\n  - ' + problems.join('\n  - '));
  process.exit(1);
}

console.log(`Reading what already exists for ${rows.length} courses…`);
const existing = new Map();
for (const row of rows) {
  const id = row.id || docId(row.name);
  const snap = await db.doc(`courses/${id}`).get();
  if (!snap.exists) continue;
  const tees = new Map((await db.collection(`courses/${id}/tees`).get()).docs.map((d) => [d.id, d.data()]));
  existing.set(id, { venue: snap.data(), tees });
}

const { ops, report } = planSeedImport({ rows, source, adminUid, adminName, existing });
console.log(`
Tag:                      ${source === 'ai' ? 'AI found' : 'Handi official'}
New courses:              ${report.newVenues}
Courses already there:    ${report.existingVenues}
New tee sets:             ${report.newTees}
New ratings:              ${report.newRatings}
Ratings already there:    ${report.skippedRatings} (left untouched)
Operations:               ${ops.length}`);
if (report.conflicts.length) {
  console.log(`\nWhere the official list differs from what the library already has (the library value is kept):`);
  for (const c of report.conflicts) {
    console.log(`  ${c.course} / ${c.tee} / ${c.set}: library ${c.existing.rating} / ${c.existing.slope}${c.existing.par ? ' par ' + c.existing.par : ''} (${c.existing.source}), list ${c.seed.rating} / ${c.seed.slope}${c.seed.par ? ' par ' + c.seed.par : ''}`);
  }
}

if (!args.includes('--apply')) {
  console.log('\nDry run only: nothing was written. Add --apply to import.');
  process.exit(0);
}

const convert = (value) => {
  if (value === SERVER_TIME) return FieldValue.serverTimestamp();
  if (Array.isArray(value)) return value.map(convert);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, convert(v)]));
  return value;
};
let batch = db.batch();
let count = 0;
const flush = async () => {
  if (count) await batch.commit();
  batch = db.batch();
  count = 0;
};
for (const op of ops) {
  const ref = db.doc(op.path);
  if (op.kind === 'set') batch.set(ref, convert(op.data));
  else batch.update(ref, convert(op.data));
  if (++count >= 400) await flush();
}
await flush();
console.log('\nDone. The courses are in the library, tagged ' + (source === 'ai' ? 'AI found' : 'Handi official') + '.');
