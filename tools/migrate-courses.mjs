// One-off migration of the existing data to the venue / tee set / rating set model.
// See tools/migration-plan.mjs for exactly what changes. It is safe to run more than once.
//
//   1. Credentials, either:
//        a) a service-account key: Firebase console -> Project settings -> Service accounts -> Generate new
//           private key. Save it OUTSIDE this repository (it grants full access) and delete it afterwards. Use --key.
//        b) Application Default Credentials: set GOOGLE_APPLICATION_CREDENTIALS to a credentials file for an account
//           that can edit the project, and pass --project <projectId> instead of --key.
//   2. npm install --no-save firebase-admin
//   3. Dry run (changes nothing, prints what it would do):
//        node tools/migrate-courses.mjs --key C:\path\to\key.json --admin-uid YOUR_UID --admin-name "Your name"
//        (or, with default credentials: --project YOUR_PROJECT_ID instead of --key)
//   4. Apply:           add --apply
//   5. After publishing the new firestore.rules and deploying the site, tidy up the old fields:
//        node tools/migrate-courses.mjs --key ... --admin-uid ... --apply --cleanup
//
// YOUR_UID is shown in Firebase console -> Authentication -> Users ("User UID").
//
// Order: run the migration (step 4) BEFORE publishing the new rules and deploying, so the new site finds its data.

import { readFileSync } from 'node:fs';
import { planMigration } from './migration-plan.mjs';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

const keyPath = value('--key');
const projectId = value('--project');
const adminUid = value('--admin-uid');
const adminName = value('--admin-name') || 'Admin';
if ((!keyPath && !projectId) || !adminUid) {
  console.error('Usage: node tools/migrate-courses.mjs (--key <service-account.json> | --project <projectId>) --admin-uid <uid> [--admin-name <name>] [--apply] [--cleanup]');
  process.exit(1);
}

let admin;
try {
  admin = (await import('firebase-admin')).default;
} catch {
  console.error('firebase-admin is not installed. Run: npm install --no-save firebase-admin');
  process.exit(1);
}
admin.initializeApp(
  keyPath
    ? { credential: admin.credential.cert(JSON.parse(readFileSync(keyPath, 'utf8'))) }
    : { credential: admin.credential.applicationDefault(), projectId },
);
const db = admin.firestore();
const { FieldValue } = admin.firestore;

const read = async (ref) => (await ref.get()).docs.map((d) => ({ id: d.id, data: d.data() }));

console.log('Reading data…');
const courseDocs = await db.collection('courses').get();
const courses = [];
for (const d of courseDocs.docs) {
  const tee = await d.ref.collection('tees').doc('white').get();
  courses.push({ id: d.id, data: d.data(), hasTee: tee.exists });
}
const users = [];
for (const ref of await db.collection('users').listDocuments()) {
  const settings = await ref.get();
  users.push({
    uid: ref.id,
    settings: settings.exists ? settings.data() : null,
    rounds: await read(ref.collection('rounds')),
    myCourses: await read(ref.collection('myCourses')),
    myRatingIds: (await ref.collection('myRatings').get()).docs.map((d) => d.id),
  });
}

const { ops, report } = planMigration({ adminUid, adminName, courses, users, cleanup: flag('--cleanup') });

console.log(`
Courses to convert:        ${report.venues}
Tee sets to create:        ${report.tees}
Rounds to update:          ${report.rounds}
Personal ratings to move:  ${report.personalRatings}
Settings to update:        ${report.settings}
Old fields to clean up:    ${report.cleaned}
Operations in total:       ${ops.length}`);
if (report.roundsSkipped.length) {
  console.log('\nRounds that could not be migrated:');
  report.roundsSkipped.forEach((line) => console.log('  ' + line));
}

if (!flag('--apply')) {
  console.log('\nDry run only: nothing was changed. Add --apply to write these changes.');
  process.exit(0);
}

let batch = db.batch();
let count = 0;
const flush = async () => {
  if (count) await batch.commit();
  batch = db.batch();
  count = 0;
};
for (const op of ops) {
  const ref = db.doc(op.path);
  if (op.kind === 'delete') batch.delete(ref);
  else if (op.kind === 'set') op.merge ? batch.set(ref, op.data, { merge: true }) : batch.set(ref, op.data);
  else {
    const data = { ...op.data };
    for (const f of op.deleteFields || []) data[f] = FieldValue.delete();
    batch.update(ref, data);
  }
  if (++count >= 400) await flush();
}
await flush();
console.log('\nDone. Existing data is now in the new model.');
