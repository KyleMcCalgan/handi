// Checks the course-library part of firestore.rules against the Firebase emulator: who can create what,
// who can replace a shared rating, and that nobody can give themselves a role or a source tag they should not have.
//
// Run it with the other emulator checks: see tools/integration/README.md

import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { FORMATS, newFormat } from '../js/formats.js';
import { BADGES, encodeCounts } from '../js/badge-list.js';
import { doc, setDoc, updateDoc, getDoc, getDocs, deleteDoc, collection, collectionGroup, query, where, writeBatch, serverTimestamp, Timestamp, deleteField } from 'firebase/firestore';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const env = await initializeTestEnvironment({
  projectId: 'demo-handi',
  firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host, port: Number(port) },
});

let passed = 0;
const failures = [];
async function check(name, fn) {
  try {
    await fn();
    passed++;
  } catch (e) {
    failures.push(`${name}\n      ${String(e.message || e).split('\n')[0]}`);
  }
}
const ok = (p) => assertSucceeds(p);
const no = (p) => assertFails(p);

const as = (uid) => env.authenticatedContext(uid).firestore();
const seed = (fn) => env.withSecurityRulesDisabled(async (ctx) => fn(ctx.firestore()));

const venue = (uid, source = 'community', extra = {}) => ({
  name: 'Royal Durban', nameLower: 'royal durban', nameTokens: ['roy', 'royal', 'dur', 'durb', 'durban'],
  source, createdBy: uid, createdAt: serverTimestamp(), ...extra,
});
const block = (uid, source = 'community', extra = {}) => ({
  par: 72, rating: 71.2, slope: 128, source, addedBy: uid, addedByName: 'Someone', addedAt: serverTimestamp(), ...extra,
});
const tee = (uid, source = 'community', blocks = {}, extra = {}) => ({
  name: 'White', holes: 18, source, createdBy: uid, createdAt: serverTimestamp(), ...blocks, ...extra,
});
const round = (extra = {}) => ({
  date: '2026-12-01', courseId: 'royaldurban', teeId: 'white', courseName: 'Royal Durban', teeName: 'White', holes: 18,
  ratingSet: 'men', score: 90, par: 72, qualifying: true, notes: '', rating: 71.2, slope: 128, ratingSource: 'community', ...extra,
});

async function reset() {
  await env.clearFirestore();
  await seed(async (db) => {
    await setDoc(doc(db, 'roles/admin1'), { role: 'admin' });
    await setDoc(doc(db, 'roles/adder1'), { role: 'adder', name: 'Adder', grantedBy: 'admin1', grantedAt: Timestamp.now() });
  });
}
async function seedVenue(withBlock = true) {
  await seed(async (db) => {
    const t = Timestamp.now();
    await setDoc(doc(db, 'courses/royaldurban'), { name: 'Royal Durban', nameLower: 'royal durban', nameTokens: ['roy'], source: 'community', createdBy: 'u1', createdAt: t });
    const b = { par: 72, rating: 71.2, slope: 128, source: 'community', addedBy: 'u1', addedByName: 'U1', addedAt: t };
    await setDoc(doc(db, 'courses/royaldurban/tees/white'), { name: 'White', holes: 18, source: 'community', createdBy: 'u1', createdAt: t, ...(withBlock ? { men: b } : {}) });
  });
}

/* ---------------------------------------------------------------- roles */
await reset();
await check('admin can grant the adder role', () => ok(setDoc(doc(as('admin1'), 'roles/u2'), { role: 'adder', name: 'U2', grantedBy: 'admin1', grantedAt: serverTimestamp() })));
await check('an adder cannot grant roles', () => no(setDoc(doc(as('adder1'), 'roles/u3'), { role: 'adder', name: 'U3', grantedBy: 'adder1', grantedAt: serverTimestamp() })));
await check('a plain user cannot give themselves a role', () => no(setDoc(doc(as('u1'), 'roles/u1'), { role: 'adder', name: 'Me', grantedBy: 'u1', grantedAt: serverTimestamp() })));
await check('a plain user cannot make themselves admin', () => no(setDoc(doc(as('u1'), 'roles/u1'), { role: 'admin', name: 'Me', grantedBy: 'u1', grantedAt: serverTimestamp() })));
await check('even an admin cannot create another admin from the app', () => no(setDoc(doc(as('admin1'), 'roles/u4'), { role: 'admin', name: 'U4', grantedBy: 'admin1', grantedAt: serverTimestamp() })));
await check('an admin cannot rewrite their own role', () => no(setDoc(doc(as('admin1'), 'roles/admin1'), { role: 'adder', name: 'A', grantedBy: 'admin1', grantedAt: serverTimestamp() })));
await check('a user can read their own role', () => ok(getDoc(doc(as('adder1'), 'roles/adder1'))));
await check('a user cannot read someone else\'s role', () => no(getDoc(doc(as('u1'), 'roles/adder1'))));
await check('only an admin can list roles', async () => {
  await ok(getDocs(collection(as('admin1'), 'roles')));
  await no(getDocs(collection(as('u1'), 'roles')));
});
await check('an admin can revoke; a user can drop their own role; nobody else can', async () => {
  await no(deleteDoc(doc(as('u1'), 'roles/adder1')));
  await ok(deleteDoc(doc(as('adder1'), 'roles/adder1')));
  await ok(deleteDoc(doc(as('admin1'), 'roles/u2')));
});

/* --------------------------------------------------------------- venues */
await reset();
await check('anyone can add a community venue', () => ok(setDoc(doc(as('u1'), 'courses/royaldurban'), venue('u1'))));
await reset();
await check('a plain user cannot tag a venue official', () => no(setDoc(doc(as('u1'), 'courses/royaldurban'), venue('u1', 'official'))));
await check('an adder can tag a venue official', () => ok(setDoc(doc(as('adder1'), 'courses/royaldurban'), venue('adder1', 'official'))));
await reset();
await check('a venue must name its real creator', () => no(setDoc(doc(as('u1'), 'courses/royaldurban'), venue('someone-else'))));
await check('a venue needs the server time', () => no(setDoc(doc(as('u1'), 'courses/royaldurban'), venue('u1', 'community', { createdAt: Timestamp.fromMillis(1000) }))));
await check('a venue cannot carry unknown fields', () => no(setDoc(doc(as('u1'), 'courses/royaldurban'), venue('u1', 'community', { rating: 70, slope: 120 }))));
await check('signed-out users cannot read the library', () => no(getDoc(doc(env.unauthenticatedContext().firestore(), 'courses/royaldurban'))));
await seedVenue();
await check('a plain user cannot rename or retag a venue', async () => {
  await no(updateDoc(doc(as('u1'), 'courses/royaldurban'), { name: 'Hijacked', nameLower: 'hijacked', nameTokens: ['hij'] }));
  await no(updateDoc(doc(as('u1'), 'courses/royaldurban'), { source: 'official' }));
});
await check('an adder cannot rename a venue (admin only)', () => no(updateDoc(doc(as('adder1'), 'courses/royaldurban'), { name: 'X Y', nameLower: 'x y', nameTokens: ['x'] })));
await check('an admin can rename, retag and merge', async () => {
  await ok(updateDoc(doc(as('admin1'), 'courses/royaldurban'), { name: 'Royal Durban GC', nameLower: 'royal durban gc', nameTokens: ['roy'] }));
  await ok(updateDoc(doc(as('admin1'), 'courses/royaldurban'), { source: 'official' }));
  await ok(updateDoc(doc(as('admin1'), 'courses/royaldurban'), { mergedInto: 'other' }));
});
await check('an admin still cannot change who created a venue', () => no(updateDoc(doc(as('admin1'), 'courses/royaldurban'), { createdBy: 'admin1' })));

/* ----------------------------------------------------------------- tees */
await reset();
await check('a venue, its tee set and a community rating can be created in one batch', async () => {
  const db = as('u1');
  const b = writeBatch(db);
  b.set(doc(db, 'courses/royaldurban'), venue('u1'));
  b.set(doc(db, 'courses/royaldurban/tees/white'), tee('u1', 'community', { men: block('u1') }));
  await ok(b.commit());
});
await reset();
await check('a community user cannot forge an official rating on a new tee', async () => {
  await seed((db) => setDoc(doc(db, 'courses/royaldurban'), { name: 'Royal Durban', nameLower: 'r d', nameTokens: [], source: 'community', createdBy: 'u1', createdAt: Timestamp.now() }));
  await no(setDoc(doc(as('u1'), 'courses/royaldurban/tees/white'), tee('u1', 'community', { men: block('u1', 'official') })));
  await no(setDoc(doc(as('u1'), 'courses/royaldurban/tees/white'), tee('u1', 'official')));
});
await check('a rating must be stamped with the person writing it', () => no(setDoc(doc(as('u1'), 'courses/royaldurban/tees/white'), tee('u1', 'community', { men: block('someone-else') }))));
await check('a rating outside the valid range is rejected', async () => {
  await no(setDoc(doc(as('u1'), 'courses/royaldurban/tees/white'), tee('u1', 'community', { men: block('u1', 'community', { rating: 99 }) })));
  await no(setDoc(doc(as('u1'), 'courses/royaldurban/tees/white'), tee('u1', 'community', { men: block('u1', 'community', { slope: 200 }) })));
});
await check('a tee set cannot be added to a venue that does not exist', () => no(setDoc(doc(as('u1'), 'courses/nowhere/tees/white'), tee('u1'))));

await seedVenue(false);
await check('anyone can fill an empty rating slot', () => ok(updateDoc(doc(as('u2'), 'courses/royaldurban/tees/white'), { women: block('u2') })));
await seedVenue(true);
await check('a community user cannot replace an existing rating', async () => {
  await no(updateDoc(doc(as('u2'), 'courses/royaldurban/tees/white'), { men: block('u2', 'community', { rating: 70 }) }));
  await no(updateDoc(doc(as('u1'), 'courses/royaldurban/tees/white'), { men: block('u1', 'community', { rating: 70 }) })); // not even the person who added it
});
await check('a community user cannot dress a replacement up as official', () => no(updateDoc(doc(as('u2'), 'courses/royaldurban/tees/white'), { men: block('u2', 'official', { rating: 70 }) })));
await check('a community user cannot delete or blank an existing rating', async () => {
  await no(updateDoc(doc(as('u2'), 'courses/royaldurban/tees/white'), { men: null }));
});
await check('a community user cannot rename a tee set or change its tag', async () => {
  await no(updateDoc(doc(as('u2'), 'courses/royaldurban/tees/white'), { name: 'Black' }));
  await no(updateDoc(doc(as('u2'), 'courses/royaldurban/tees/white'), { source: 'official' }));
});
await check('an adder can replace a rating with an official one', () => ok(updateDoc(doc(as('adder1'), 'courses/royaldurban/tees/white'), { men: block('adder1', 'official', { rating: 70.4 }) })));
await seedVenue(true);
await check('an adder cannot replace a rating with a community one', () => no(updateDoc(doc(as('adder1'), 'courses/royaldurban/tees/white'), { men: block('adder1', 'community', { rating: 70.4 }) })));
await check('an adder cannot attribute a rating to someone else', () => no(updateDoc(doc(as('adder1'), 'courses/royaldurban/tees/white'), { men: block('u1', 'official', { rating: 70.4 }) })));
await check('an admin can rename a tee set but an adder cannot', async () => {
  await ok(updateDoc(doc(as('admin1'), 'courses/royaldurban/tees/white'), { name: 'White (men)' }));
  await no(updateDoc(doc(as('adder1'), 'courses/royaldurban/tees/white'), { name: 'Hijack' }));
});
await check('an admin can copy a rating across keeping its original author (used by merge)', async () => {
  await seedVenue(false);
  await ok(updateDoc(doc(as('admin1'), 'courses/royaldurban/tees/white'), { men: block('u1', 'community', { addedAt: Timestamp.fromMillis(5000) }) }));
});

await check('an admin can copy a whole tee set across keeping its original author and date, but nobody else can', async () => {
  await seed((db) => setDoc(doc(db, 'courses/target'), { name: 'Target', nameLower: 'target', nameTokens: [], source: 'official', createdBy: 'admin1', createdAt: Timestamp.now() }));
  const old = Timestamp.fromMillis(5000);
  const copy = { name: 'Green', holes: 18, source: 'community', createdBy: 'u1', createdAt: old, men: block('u1', 'community', { addedAt: old }) };
  await no(setDoc(doc(as('u2'), 'courses/target/tees/green'), copy));
  await no(setDoc(doc(as('adder1'), 'courses/target/tees/green'), copy));
  await ok(setDoc(doc(as('admin1'), 'courses/target/tees/green'), copy));
});

/* ------------------------------------------------------------ AI found */
await reset();
await check('only an admin can create a venue or tee set tagged AI found', async () => {
  await no(setDoc(doc(as('u1'), 'courses/aiclub'), venue('u1', 'ai')));
  await no(setDoc(doc(as('adder1'), 'courses/aiclub'), venue('adder1', 'ai')));
  await ok(setDoc(doc(as('admin1'), 'courses/aiclub'), venue('admin1', 'ai')));
  await no(setDoc(doc(as('adder1'), 'courses/aiclub/tees/white'), tee('adder1', 'ai')));
  await ok(setDoc(doc(as('admin1'), 'courses/aiclub/tees/white'), tee('admin1', 'ai', { men: block('admin1', 'ai') })));
});
await check('an AI found rating can be filled in by the admin only, and approved by any official user', async () => {
  await no(updateDoc(doc(as('adder1'), 'courses/aiclub/tees/white'), { women: block('adder1', 'ai') }));
  await ok(updateDoc(doc(as('admin1'), 'courses/aiclub/tees/white'), { women: block('admin1', 'ai') }));
  await no(updateDoc(doc(as('u1'), 'courses/aiclub/tees/white'), { men: block('u1', 'official') }));
  await no(updateDoc(doc(as('u1'), 'courses/aiclub/tees/white'), { men: block('u1', 'community', { rating: 70 }) }));
  await ok(updateDoc(doc(as('adder1'), 'courses/aiclub/tees/white'), { men: block('adder1', 'official') }));
});
await check('an admin can retag a venue to or from AI found, and a plain user cannot', async () => {
  await ok(updateDoc(doc(as('admin1'), 'courses/aiclub'), { source: 'official' }));
  await ok(updateDoc(doc(as('admin1'), 'courses/aiclub'), { source: 'ai' }));
  await no(updateDoc(doc(as('u1'), 'courses/aiclub'), { source: 'community' }));
});
await check('a round can record that it was scored with an AI found rating', () => ok(setDoc(doc(as('u1'), 'users/u1/rounds/rai'), round({ ratingSource: 'ai' }))));

/* -------------------------------------------------------------- history */
await seedVenue();
const history = (uid, extra = {}) => ({ set: 'men', par: 72, rating: 71.2, slope: 128, source: 'community', addedBy: 'u1', addedByName: 'U1', replacedBy: uid, replacedByName: 'Adder', replacedAt: serverTimestamp(), ...extra });
await check('an official user can record what a rating used to be', () => ok(setDoc(doc(as('adder1'), 'courses/royaldurban/tees/white/history/h1'), history('adder1'))));
await check('a community user cannot write history', () => no(setDoc(doc(as('u2'), 'courses/royaldurban/tees/white/history/h2'), history('u2'))));
await check('history must name the person who replaced the value', () => no(setDoc(doc(as('adder1'), 'courses/royaldurban/tees/white/history/h3'), history('someone-else'))));
await check('anyone signed in can read history', () => ok(getDocs(collection(as('u2'), 'courses/royaldurban/tees/white/history'))));
await check('an official replacement and its history can be one batch', async () => {
  const db = as('adder1');
  const b = writeBatch(db);
  b.update(doc(db, 'courses/royaldurban/tees/white'), { men: block('adder1', 'official', { rating: 70.1 }) });
  b.set(doc(collection(db, 'courses/royaldurban/tees/white/history')), history('adder1'));
  await ok(b.commit());
});

/* --------------------------------------------------------------- checks */
await seedVenue();
const checkDoc = (uid, extra = {}) => ({ venueId: 'royaldurban', teeId: 'white', set: 'men', uid, kind: 'confirm', rating: 71.2, slope: 128, at: serverTimestamp(), ...extra });
await check('a player can confirm a rating with the right document id', () => ok(setDoc(doc(as('u2'), 'courseChecks/royaldurban__white__men__u2'), checkDoc('u2'))));
await check('a check with the wrong id is rejected', () => no(setDoc(doc(as('u2'), 'courseChecks/whatever'), checkDoc('u2'))));
await check('a check cannot be filed as someone else', () => no(setDoc(doc(as('u2'), 'courseChecks/royaldurban__white__men__u3'), checkDoc('u3'))));
await check('a check on a tee set that does not exist is rejected', () => no(setDoc(doc(as('u2'), 'courseChecks/royaldurban__black__men__u2'), checkDoc('u2', { teeId: 'black' }))));
await check('a flag can carry a short note, but not an essay', async () => {
  await ok(setDoc(doc(as('u2'), 'courseChecks/royaldurban__white__men__u2'), checkDoc('u2', { kind: 'flag', note: 'Looks high' })));
  await no(setDoc(doc(as('u2'), 'courseChecks/royaldurban__white__men__u2'), checkDoc('u2', { kind: 'flag', note: 'x'.repeat(201) })));
});
await check('everyone can read checks; only the owner or an admin can delete one', async () => {
  await ok(getDocs(query(collection(as('u9'), 'courseChecks'), where('kind', '==', 'flag'))));
  await no(deleteDoc(doc(as('u9'), 'courseChecks/royaldurban__white__men__u2')));
  await ok(deleteDoc(doc(as('admin1'), 'courseChecks/royaldurban__white__men__u2')));
  await ok(setDoc(doc(as('u2'), 'courseChecks/royaldurban__white__men__u2'), checkDoc('u2')));
  await ok(deleteDoc(doc(as('u2'), 'courseChecks/royaldurban__white__men__u2')));
});

/* --------------------------------------------------------------- rounds */
await reset();
await check('a round in the new shape can be saved', () => ok(setDoc(doc(as('u1'), 'users/u1/rounds/r1'), round())));
await check('a round without a rating can be saved', () => ok(setDoc(doc(as('u1'), 'users/u1/rounds/r2'), (({ rating, slope, ratingSource, ...rest }) => rest)(round()))));
await check('the old round shape is no longer accepted', () => no(setDoc(doc(as('u1'), 'users/u1/rounds/r3'), { date: '2026-12-01', courseId: 'royaldurban', score: 90, par: 72, qualifying: true, notes: '' })));
await check('holes must be 9 or 18', () => no(setDoc(doc(as('u1'), 'users/u1/rounds/r4'), round({ holes: 12 }))));
await check('the rating set must be men or women', () => no(setDoc(doc(as('u1'), 'users/u1/rounds/r5'), round({ ratingSet: 'other' }))));
await check('a rating needs its source, and a bad source is rejected', async () => {
  await no(setDoc(doc(as('u1'), 'users/u1/rounds/r6'), (({ ratingSource, ...rest }) => rest)(round())));
  await no(setDoc(doc(as('u1'), 'users/u1/rounds/r7'), round({ ratingSource: 'wizard' })));
});
await check('a rating outside the valid range is rejected on a round', () => no(setDoc(doc(as('u1'), 'users/u1/rounds/r8'), round({ rating: 120 }))));
await check('nobody can write or read someone else\'s rounds', async () => {
  await no(setDoc(doc(as('u2'), 'users/u1/rounds/r9'), round()));
  await no(getDoc(doc(as('u2'), 'users/u1/rounds/r1')));
});

await check('hole by hole scores are optional and must be 18 whole numbers on an 18-hole round', async () => {
  const holes = (...over) => Object.assign(Array(18).fill(0), ...over.map((v, i) => ({ [i]: v })));
  const rid = (n) => doc(as('u1'), 'users/u1/rounds/h' + n);
  await ok(setDoc(rid(1), round({ holeScores: Array(18).fill(1) })));
  await ok(setDoc(rid(2), round({ holeScores: holes(-4, 12) })));
  await no(setDoc(rid(3), round({ holeScores: Array(17).fill(1) })));
  await no(setDoc(rid(4), round({ holeScores: Array(19).fill(1) })));
  await no(setDoc(rid(5), round({ holeScores: holes(13) })));
  await no(setDoc(rid(6), round({ holeScores: holes(-5) })));
  await no(setDoc(rid(7), round({ holeScores: holes(1.5) })));
  await no(setDoc(rid(8), round({ holeScores: holes('1') })));
  await no(setDoc(rid(9), round({ holeScores: 'x' })));
  await no(setDoc(rid(10), round({ holes: 9, holeScores: Array(18).fill(0) })));
});

await check('putts and fairways are optional, one entry per hole with gaps allowed, and only on an 18-hole round', async () => {
  const list = (fill, ...over) => Object.assign(Array(18).fill(fill), over);
  const rid = (n) => doc(as('u1'), 'users/u1/rounds/p' + n);
  await ok(setDoc(rid(1), round({ putts: list(2), fairways: list('centre', 'left', 'right', null), holeScores: list(1) })));
  await ok(setDoc(rid(2), round({ putts: list(null, 0, 12) })));
  await no(setDoc(rid(3), round({ putts: Array(17).fill(2) })));
  await no(setDoc(rid(4), round({ putts: list(2, 13) })));
  await no(setDoc(rid(5), round({ putts: list(2, -1) })));
  await no(setDoc(rid(6), round({ putts: list(2, 1.5) })));
  await no(setDoc(rid(7), round({ putts: list(2, '2') })));
  await no(setDoc(rid(8), round({ fairways: list('centre', 'middle') })));
  await no(setDoc(rid(9), round({ fairways: Array(19).fill(null) })));
  await no(setDoc(rid(10), round({ holes: 9, putts: list(2) })));
  await no(setDoc(rid(11), round({ holes: 9, fairways: list('left') })));
  await no(setDoc(rid(12), round({ putts: 'x' })));
  await ok(setDoc(rid(13), round({ lost: list(0, 9) })));
  await ok(setDoc(rid(14), round({ lostTotal: 0 })));
  await ok(setDoc(rid(15), round({ holes: 9, lostTotal: 99 })));
  await no(setDoc(rid(16), round({ lost: list(0, 10) })));
  await no(setDoc(rid(17), round({ lost: list(0, null) })));
  await no(setDoc(rid(18), round({ lost: Array(17).fill(0) })));
  await no(setDoc(rid(19), round({ holes: 9, lost: list(0) })));
  await no(setDoc(rid(20), round({ lost: list(0), lostTotal: 0 })));
  await no(setDoc(rid(21), round({ lostTotal: 1.5 })));
  await no(setDoc(rid(22), round({ lostTotal: 100 })));
});

/* ----------------------------------------------- settings, own ratings */
await check('settings accept a rating set, and still accept the old shape', async () => {
  const base = { useCourseRatings: true, useCustomSelection: false, customBestCount: 8, customWindowCount: 20 };
  await ok(setDoc(doc(as('u1'), 'users/u1'), { ...base, ratingSet: 'women' }));
  await ok(setDoc(doc(as('u1'), 'users/u1'), base));
  await no(setDoc(doc(as('u1'), 'users/u1'), { ...base, ratingSet: 'other' }));
});
await check('personal ratings are private and validated', async () => {
  await ok(setDoc(doc(as('u1'), 'users/u1/myRatings/royaldurban__white__men'), { rating: 70.1, slope: 125 }));
  await no(setDoc(doc(as('u1'), 'users/u1/myRatings/x'), { rating: 70.1, slope: 125, extra: 1 }));
  await no(setDoc(doc(as('u1'), 'users/u1/myRatings/y'), { rating: 20, slope: 125 }));
  await no(getDoc(doc(as('u2'), 'users/u1/myRatings/royaldurban__white__men')));
});
await check('a star is a boolean flag, and the old list entries are still readable', async () => {
  await ok(setDoc(doc(as('u1'), 'users/u1/myCourses/royaldurban'), { starred: true }));
  await no(setDoc(doc(as('u1'), 'users/u1/myCourses/royaldurban'), { starred: 'yes' }));
  await ok(setDoc(doc(as('u1'), 'users/u1/myCourses/maccauvlei'), {}));
});


/* -------------------------------------------- what friends can see, admin edits */
await reset();
await seedVenue();
await check('an admin can change a tee set\'s holes, name and tag; others cannot', async () => {
  await ok(updateDoc(doc(as('admin1'), 'courses/royaldurban/tees/white'), { name: 'Whites', holes: 9, source: 'official' }));
  await no(updateDoc(doc(as('u1'), 'courses/royaldurban/tees/white'), { holes: 18 }));
  await no(updateDoc(doc(as('admin1'), 'courses/royaldurban/tees/white'), { holes: 12 }));
});
await check('an admin can replace a rating and keep any tag; an adder can only replace with official', async () => {
  await ok(updateDoc(doc(as('admin1'), 'courses/royaldurban/tees/white'), { men: block('admin1', 'community') }));
  await no(updateDoc(doc(as('adder1'), 'courses/royaldurban/tees/white'), { men: block('adder1', 'community', { rating: 70 }) }));
  await ok(updateDoc(doc(as('adder1'), 'courses/royaldurban/tees/white'), { men: block('adder1', 'official', { rating: 70 }) }));
});

await check('a yardage book club is private and accepts optional distances, loft and miss', async () => {
  const club = { name: '7 iron', notes: '' };
  const ref = (uid) => doc(as(uid), 'users/u1/clubs/c1');
  await ok(setDoc(ref('u1'), club));
  await ok(setDoc(ref('u1'), { ...club, notes: 'Ball back', half: 80, threeQuarter: 109.73, full: 137.16, total: 150, miss: 'shortRight' }));
  for (const loft of [0, 10.5, 90]) await ok(setDoc(ref('u1'), { ...club, loft }));
  for (const loft of [-1, 90.1, '10.5', null]) await no(setDoc(ref('u1'), { ...club, loft }));
  await no(setDoc(ref('u1'), { ...club, miss: 'sideways' }));
  await no(setDoc(ref('u1'), { ...club, total: 401 }));
  await no(setDoc(ref('u1'), { name: '7 iron' }));
  await no(setDoc(ref('u1'), { ...club, name: '' }));
  await no(setDoc(ref('u1'), { ...club, name: 'x'.repeat(25) }));
  await no(setDoc(ref('u1'), { ...club, notes: 'x'.repeat(121) }));
  for (const full of [0, -5, 401, '140', null]) await no(setDoc(ref('u1'), { ...club, full }));
  await no(setDoc(ref('u1'), { ...club, extra: 1 }));
  await no(setDoc(ref('u2'), club));
  await no(getDoc(ref('u2')));
  await no(deleteDoc(ref('u2')));
  await ok(deleteDoc(ref('u1')));
});
await check('settings accept metres or yards, and nothing else', async () => {
  const base = { useCourseRatings: true, useCustomSelection: false, customBestCount: 8, customWindowCount: 20 };
  for (const distanceUnit of ['m', 'yd']) await ok(setDoc(doc(as('u1'), 'users/u1'), { ...base, distanceUnit }));
  await no(setDoc(doc(as('u1'), 'users/u1'), { ...base, distanceUnit: 'feet' }));
  const goal = { target: 14, from: 16.2 };
  for (const goals of [{}, { rating: goal }, { rating: goal, overPar: { target: 18.5, from: 20 } }]) await ok(setDoc(doc(as('u1'), 'users/u1'), { ...base, goals }));
  for (const goals of ['x', { other: goal }, { rating: 14 }, { rating: { target: 14 } }, { rating: { target: 17, from: 16 } }, { rating: { target: -40, from: 16 } }, { rating: { ...goal, x: 1 } }, { rating: { target: '14', from: 16 } }])
    await no(setDoc(doc(as('u1'), 'users/u1'), { ...base, goals }));
});

const summary = (extra = {}) => ({ name: 'Una', level: 'full', roundsCount: 0, qualifyingCount: 0, updatedAt: serverTimestamp(), ...extra });
const sharedRound = { i: 'r1', d: '2026-12-01', c: 'Royal Durban', ci: 'royaldurban', t: 'White', ti: 'white', h: 18, s: 85, p: 72, q: true, v: 12.1, n: true, r: 71.2, sl: 128, rs: 'men', ra: 14.2 };
await check('the sharing level is none, mixed or full, and nothing else', async () => {
  for (const level of ['none', 'mixed', 'full']) await ok(setDoc(doc(as('u1'), 'sharedStats/u1'), summary({ level })));
  await no(setDoc(doc(as('u1'), 'sharedStats/u1'), summary({ level: 'everything' })));
  await ok(setDoc(doc(as('u1'), 'sharedStats/u1'), (({ level, ...rest }) => rest)(summary())));
  await no(setDoc(doc(as('u2'), 'sharedStats/u1'), summary()));
});
await check('every round is written only by its owner, in a list of at most 1000', async () => {
  await ok(setDoc(doc(as('u1'), 'sharedRounds/u1'), { rounds: [sharedRound], updatedAt: serverTimestamp() }));
  await no(setDoc(doc(as('u2'), 'sharedRounds/u1'), { rounds: [sharedRound], updatedAt: serverTimestamp() }));
  await no(setDoc(doc(as('u1'), 'sharedRounds/u1'), { rounds: Array(1001).fill(sharedRound), updatedAt: serverTimestamp() }));
  await no(setDoc(doc(as('u1'), 'sharedRounds/u1'), { rounds: [sharedRound], updatedAt: serverTimestamp(), notes: 'x' }));
});
await check('a friend reads the rounds only while the level is full; a stranger never does', async () => {
  await seed((db) => setDoc(doc(db, 'friendships/u1_u2'), { users: ['u1', 'u2'], requestedBy: 'u1', status: 'accepted', names: { u1: 'Una', u2: 'Two' } }));
  await ok(setDoc(doc(as('u1'), 'sharedStats/u1'), summary({ level: 'full' })));
  await ok(getDoc(doc(as('u2'), 'sharedRounds/u1')));
  await no(getDoc(doc(as('u3'), 'sharedRounds/u1')));
  await ok(setDoc(doc(as('u1'), 'sharedStats/u1'), summary({ level: 'mixed' })));
  await no(getDoc(doc(as('u2'), 'sharedRounds/u1')));
  await ok(getDoc(doc(as('u1'), 'sharedRounds/u1')));
});
await check('the owner can remove the shared rounds', () => ok(deleteDoc(doc(as('u1'), 'sharedRounds/u1'))));

/* ---- scorecards: par and stroke index per hole ---- */
const pars = Array(18).fill(4);
const si = Array.from({ length: 18 }, (_, i) => i + 1);
const card = (uid, extra = {}) => ({ card: { pars, addedBy: uid, addedByName: 'Someone', addedAt: serverTimestamp(), ...extra } });
const venueDoc = 'courses/royaldurban';

await reset();
await seedVenue();
await check('a card cannot carry a bad par, a repeated stroke or a false author', async () => {
  await no(updateDoc(doc(as('u2'), venueDoc), card('u2', { pars: [...pars.slice(1), 9] })));
  await no(updateDoc(doc(as('u2'), venueDoc), card('u2', { pars: [4, 4] })));
  await no(updateDoc(doc(as('u2'), venueDoc), card('u2', { strokeIndex: [1, ...si.slice(0, 17)] })));
  await no(updateDoc(doc(as('u2'), venueDoc), card('someone-else')));
  await no(updateDoc(doc(as('u2'), venueDoc), { ...card('u2'), source: 'official' }));
});
await check('anyone can add a missing card, then the missing stroke, but not change the pars', async () => {
  await ok(updateDoc(doc(as('u2'), venueDoc), card('u2')));
  await no(updateDoc(doc(as('u3'), venueDoc), card('u3', { pars: Array(18).fill(5), strokeIndex: si })));
  await ok(updateDoc(doc(as('u3'), venueDoc), card('u3', { strokeIndex: si })));
  await no(updateDoc(doc(as('u3'), venueDoc), card('u3', { strokeIndex: [...si].reverse() })));
});
await check('an official user can replace a card', () => ok(updateDoc(doc(as('adder1'), venueDoc), card('adder1', { pars: Array(18).fill(5), strokeIndex: si }))));

/* ------------------------------------------------ scorecards of live rounds */
const none = (n = 18) => Array(n).fill(null);
const livePlayer = (name, extra = {}) => ({ name, teeId: 'white', teeName: 'White', ...extra });
const scores = (players, n = 18) => ({ strokes: none(n * players), putts: none(n * players), fairways: none(n * players) });
const live = (uid, extra = {}) => ({
  ownerUid: uid, courseId: 'royaldurban', courseName: 'Royal Durban', date: '2026-12-22', startedAt: 1, status: 'playing', holes: 18, first: 1,
  pars: Array(18).fill(4), strokeIndex: none(), typed: '', extras: true, hole: 0, turn: 1, device: 'phoneA',
  players: [livePlayer('U1', { uid }), livePlayer('Dave')], ...scores(2), updatedAt: serverTimestamp(), ...extra,
});
const liveRef = (uid, id = 's1') => doc(as(uid), 'scorecards', id);
await reset();
await check('a player keeps their own scorecards, and nobody else can see, change or delete them', async () => {
  await ok(setDoc(liveRef('u1'), live('u1')));
  await ok(getDocs(query(collection(as('u1'), 'scorecards'), where('ownerUid', '==', 'u1'))));
  await no(getDocs(query(collection(as('u2'), 'scorecards'), where('ownerUid', '==', 'u1'))));
  await no(getDocs(collection(as('u1'), 'scorecards')));
  await no(getDoc(liveRef('u2')));
  await no(getDoc(doc(env.unauthenticatedContext().firestore(), 'scorecards/s1')));
  await no(setDoc(liveRef('u2'), live('u2', { turn: 2 })));
  await no(setDoc(liveRef('u2', 's2'), live('u1')));
  await no(deleteDoc(liveRef('u2')));
});
await check('a phone that was taken over cannot write to the card again', async () => {
  await ok(setDoc(liveRef('u1'), live('u1', { hole: 3 })));
  await no(setDoc(liveRef('u1'), live('u1', { device: 'phoneB' })));
  await no(setDoc(liveRef('u1'), live('u1', { device: 'phoneB', turn: 3 })));
  await ok(setDoc(liveRef('u1'), live('u1', { device: 'phoneB', turn: 2 })));
  await no(setDoc(liveRef('u1'), live('u1', { status: 'finished' })));
  await no(setDoc(liveRef('u1'), live('u1', { device: 'phoneB', turn: 2, startedAt: 5 })));
  await ok(setDoc(liveRef('u1'), live('u1', { device: 'phoneB', turn: 2, status: 'finished' })));
});
await check('a scorecard holds one to four players with sensible scores and nothing else', async () => {
  const bad = (extra) => no(setDoc(liveRef('u1', 'bad'), live('u1', extra)));
  const me = livePlayer('U1', { uid: 'u1' });
  const scored = (key, v) => ({ [key]: [v, ...none(35)] });
  const full = (players) => ({ lost: Array(18 * players).fill(9), strokes: Array(18 * players).fill(15), putts: Array(18 * players).fill(12), fairways: Array(18 * players).fill('right') });
  // the largest card, sent with the owner's round: it has to stay within the steps the rules may take
  const four = live('u1', { players: [{ ...me, save: 'full' }, ...['B', 'C', 'D'].map((n) => livePlayer(n, { save: 'back' }))], ...full(4), strokeIndex: Array(18).fill(18), typed: 'stroke', endedAt: 1766900000000, times: Array(18).fill('720').join(',') });
  for (const status of ['playing', 'finished']) {
    const batch = writeBatch(as('u1'));
    batch.set(doc(batch._firestore, 'scorecards/four'), { ...four, status });
    batch.set(doc(batch._firestore, 'users/u1/rounds/sc-four'), round({ scorecardId: 'four', holeScores: Array(18).fill(1), putts: Array(18).fill(2), fairways: Array(18).fill('left'), lost: Array(18).fill(9) }));
    await ok(batch.commit());
  }
  // and the same with the longest names and the largest game (no game has every field, so this is more than any card holds)
  const long = (n, extra) => livePlayer(n.repeat(40), { teeId: 't'.repeat(200), teeName: 'T'.repeat(30), save: 'front', handicap: -12.4, mode: 'overPar', ...extra });
  const largest = {
    ...four, courseId: 'c'.repeat(200), courseName: 'C'.repeat(80), device: 'd'.repeat(40),
    players: [long('A', { uid: 'u1' }), long('B'), long('C'), long('D')],
    format: { type: 'bingo', sides: [0, 1, 0, 1], shots: [-10, 54, 54, 54], nineIndex: true, marks: Array(18).fill('333'), points: '-99,-99,-99,-99,-99,-99,-99' },
  };
  // wolf is the only game with `wolfFirst` and `lastWolf`, and scramble has the longest marks, so they have their own. A scramble never
  // comes with a round of its own, so its note has another game: this is more than is ever sent
  const { points: _, ...scramble } = { ...largest.format, type: 'scramble', marks: Array(18).fill(`${'0'.repeat(14)}2/${'1'.repeat(14)}3`) };
  for (const [id, format] of [['largest', largest.format], ['largestwolf', { ...largest.format, type: 'wolf', wolfFirst: true, lastWolf: true }], ['largestscramble', scramble]]) {
    for (const status of ['playing', 'finished']) {
      const batch = writeBatch(as('u1'));
      batch.set(doc(batch._firestore, 'scorecards', id), { ...largest, format, status });
      batch.set(doc(batch._firestore, 'users/u1/rounds', 'sc-' + id), round({ scorecardId: id, holeScores: Array(18).fill(1), putts: Array(18).fill(2), fairways: Array(18).fill('left'), lost: Array(18).fill(9), played: { players: 4, scored: 3, handi: 3, game: format.type === 'scramble' ? 'bingo' : format.type, won: true, minutes: 233, sections: Array(6).fill('120').join(',') } }));
      if (format.type === 'scramble') await ok(setDoc(liveRef('u1', 'onlyscramble'), { ...largest, format, status })); // what is really sent
      await ok(batch.commit());
    }
  }
  await ok(setDoc(liveRef('u1', 'nine'), live('u1', { holes: 9, first: 10, pars: none(9), strokeIndex: none(9), typed: 'card', players: [me], ...scores(1, 9) })));
  await bad({ players: [], ...scores(0) });
  await bad({ players: [me, ...Array(4).fill(livePlayer('X'))], ...scores(5) });
  await bad(scores(1));
  await bad(scores(3));
  await bad({ players: [livePlayer('U1', { uid: 'u2' }), livePlayer('Dave')] });
  await bad({ players: [livePlayer('U1'), livePlayer('Dave')] });
  await bad({ players: [me, livePlayer('Dave', { uid: 'u2' })] });
  await bad({ players: [me, livePlayer('')] });
  await ok(setDoc(liveRef('u1', 'hands'), live('u1', { players: [{ ...me, handicap: 15.2, mode: 'differential' }, livePlayer('Dave')] })));
  for (const x of [{ handicap: 15.2 }, { handicap: '15', mode: 'overPar' }, { handicap: 100, mode: 'overPar' }, { handicap: 5, mode: 'x' }]) await bad({ players: [me, livePlayer('Dave', x)] });
  // they are lists: a text or a map of the right size is not one
  for (const key of ['strokes', 'putts', 'fairways']) for (const value of ['1'.repeat(18), Object.fromEntries(Array.from({ length: 18 }, (_, i) => [String(i), null])), null]) await bad({ [key]: value });
  await bad(scored('strokes', 0));
  await bad(scored('strokes', 16));
  await bad(scored('putts', 13));
  await bad(scored('fairways', 'middle'));
  await ok(setDoc(liveRef('u1', 'lost'), live('u1', scored('lost', 2))));
  await bad(scored('lost', 10));
  await bad(scored('lost', '1'));
  await bad({ lost: none(18) });
  await bad({ pars: Array(18).fill(7) });
  await bad({ strokeIndex: Array(18).fill(19) });
  await bad({ first: 10 });
  await bad({ endedAt: '1' });
  await bad({ endedAt: null });
  await ok(setDoc(liveRef('u1', 'times'), live('u1', { times: '13,27,,' + ','.repeat(14) })));
  for (const times of [null, 5, [13, 27], { a: 1 }, 'Ann', '1.5', '13;27', '1'.repeat(81)]) await bad({ times });
  for (const device of ['', 'x'.repeat(41), 5, null, 'phone A']) await bad({ device });
  for (const players of [{ 0: me }, 'U1', null]) await bad({ players, ...scores(1) });
  await bad({ hole: 18 });
  await bad({ extra: 1 });
  await bad({ updatedAt: Timestamp.fromMillis(1) });
});
await check('a scorecard can have a game, which can be changed and taken off', async () => {
  const save = (extra, id = 'game') => setDoc(liveRef('u1', id), live('u1', extra));
  const format = (type, players = 2, holes = 18, more = {}) => ({ format: { ...newFormat(type, { players, holes }), ...more } });
  const group = (n, holes = 18) => ({ players: [livePlayer('U1', { uid: 'u1' }), ...Array(n - 1).fill(livePlayer('Dave'))], ...scores(n, holes), ...(holes === 9 ? { holes, pars: none(9), strokeIndex: none(9), typed: 'card' } : {}) });
  await ok(save({}));
  for (const { type, players, holes, shots } of FORMATS) {
    const [n, h] = [players.at(-1), holes[0]];
    await ok(save({ ...group(n, h), ...format(type, n, h, { ...(shots ? { shots: [-10, -1, 0, 54].slice(-n) } : {}), nineIndex: true }) }));
  }
  await ok(save(format('match')));
  await ok(save(format('match', 2, 18, { shots: [0, 9] })));
  await ok(save(format('bingo', 2, 18, { marks: ['01-', '---', ...Array(16).fill('')] })));
  await ok(save({ ...group(3), ...format('wolf', 3, 18, { shots: [10, 49, 50], marks: ['1', 'x', ...Array(16).fill('')] }) }));
  await ok(save({ ...group(4), ...format('scramble', 4, 18, { marks: ['0123', '3-2/01', '', '/--1', ...Array(13).fill('0'.repeat(15)), '2'] }) }));
  await ok(save({ ...group(4, 9), ...format('scramble', 4, 9, { sides: [0, 1, 0, 1], shots: [4, 10, 16, 20], marks: [...Array(8).fill(''), '02/1'] }) }));
  await ok(save({ ...group(3), ...format('wolf', 3, 18, { wolfFirst: true }) })); // the wolf tees off first
  for (const points of ['2,3,6,1,12,2', '2,1.5', '-1,0,99']) await ok(save({ ...group(3), ...format('wolf', 3, 18, { points }) })); // the reader checks that they are right
  await ok(save({}));
});
await check('a game on a scorecard holds nothing else', async () => {
  const bad = (format) => no(setDoc(liveRef('u1', 'bad'), live('u1', { format })));
  await ok(setDoc(liveRef('u1', 'bad'), live('u1', { format: { type: 'bingo', marks: Array(18).fill('') } })));
  for (const format of [null, 'match', [], {}, { type: 'golf' }, { type: null }, { type: ['match'] }]) await bad(format);
  await bad({ type: 'match', name: 'Ann' });
  await bad({ type: 'match', nineIndex: false });
  for (const wolfFirst of [false, 'true', 1, null]) await bad({ type: 'wolf', marks: Array(18).fill(''), wolfFirst });
  for (const lastWolf of [false, 'true', 1, null]) await bad({ type: 'wolf', marks: Array(18).fill(''), lastWolf });
  await bad({ type: 'match', wolfFirst: true });
  await bad({ type: 'match', lastWolf: true });
  await bad({ type: 'match', nineIndex: 'Ann' });
  for (const points of [5, null, [1, 2], { a: 1 }, 'Ann', '1;2', '1'.repeat(41)]) await bad({ type: 'nines', points });
  for (const sides of [[], [0], [0, 0, 1, 1], [0, 2], ['0', '1'], ['Ann', 1], 'ab', null]) await bad({ type: 'match', sides });
  for (const shots of [[], [0], [0, 1, 2], [0, 55], [-11, 0], [0, 100], [0, 1.5], [0, null], ['Ann', 0], 'ab', null]) await bad({ type: 'match', shots });
  for (const mark of ['0'.repeat(16), `/${'0'.repeat(16)}`, '0/1/2', 'x', '4', 'Ann', ','.repeat(30), 5]) await bad({ type: 'scramble', marks: [...Array(17).fill(''), mark] });
  for (const type of ['bingo', 'wolf', 'par', 'match']) for (const mark of ['0123', '0/1']) await bad({ type, marks: [mark, ...Array(17).fill('')] });
  for (const marks of [[], Array(17).fill(''), Array(19).fill(''), ['Ann', ...Array(17).fill('')], ['0'.repeat(55), ...Array(17).fill('')], [{ a: 1 }, ...Array(17).fill('')], 'x'.repeat(18), null]) await bad({ type: 'bingo', marks });
});
await check('a round can point at its scorecard', async () => {
  await ok(setDoc(doc(as('u1'), 'users/u1/rounds/sc-s1'), round({ scorecardId: 's1' })));
  await no(setDoc(doc(as('u1'), 'users/u1/rounds/sc-s1'), round({ scorecardId: 5 })));
  await no(setDoc(doc(as('u2'), 'users/u1/rounds/sc-s1'), round({ scorecardId: 's1' })));
});

/* ---- joining a scorecard: u1 owns it, u2 is a friend, u3 a stranger with the code, u4 a stranger without ---- */
const CODE = 'ABCD2345';
const about = { ownerUid: 'u1', ownerName: 'U1', courseName: 'Royal Durban', date: '2026-12-22' };
const entryOf = (db, uid) => doc(db, 'users', uid, 'scorecards', 's1');
const personOf = (db, uid) => doc(db, 'scorecards/s1/people', uid);
const claimOf = (db, player) => doc(db, 'scorecards/s1/claimed', String(player));
const codeOf = (db, code = CODE) => doc(db, 'scorecardCodes', code);
const codeData = { cardId: 's1', ...about, players: ['U1', 'Dave', 'Sam'] };
/** One batch of writes by `uid`; each is [ref(db), data], or [ref(db)] to delete. */
const together = (uid, make) => {
  const db = as(uid);
  const batch = writeBatch(db);
  for (const [ref, data] of make(db)) data ? batch.set(ref, data) : batch.delete(ref);
  return batch.commit();
};
const invite = (by, to, player, extra = {}) =>
  together(by, (db) => [[entryOf(db, to), { ...about, player, joined: false, ...extra }], [claimOf(db, player), { uid: to }]]);
const accept = (uid, player) => {
  const db = as(uid);
  const batch = writeBatch(db);
  batch.update(entryOf(db, uid), { joined: true });
  batch.set(personOf(db, uid), { name: 'Friend', player });
  return batch.commit();
};
const join = (uid, player, { code = CODE, extra = {}, person = { name: 'Guest', player }, claim = { uid } } = {}) =>
  together(uid, (db) => [
    [entryOf(db, uid), { ...about, player, joined: true, code, ...extra }],
    ...(person ? [[personOf(db, uid), person]] : []),
    ...(player && claim ? [[claimOf(db, player), claim]] : []),
  ]);
const leave = (by, uid, player) => together(by, (db) => [[entryOf(db, uid)], [personOf(db, uid)], ...(player ? [[claimOf(db, player)]] : [])]);
const readsCard = (uid) => getDoc(doc(as(uid), 'scorecards/s1'));
const three = { players: [livePlayer('U1', { uid: 'u1' }), livePlayer('Dave'), livePlayer('Sam')], ...scores(3) };

async function joining({ code = true } = {}) {
  await reset();
  await seed(async (db) => {
    const friends = (a, b, status) => setDoc(doc(db, 'friendships', a + '_' + b), { users: [a, b], requestedBy: a, status, names: {} });
    await friends('u1', 'u2', 'accepted');
    await friends('u1', 'u4', 'pending');
  });
  await ok(setDoc(liveRef('u1'), live('u1', three)));
  if (code) await ok(setDoc(codeOf(as('u1')), codeData));
}

await joining({ code: false });
await check('only the owner of a card can give it a code, and nobody can list or change codes', async () => {
  await no(setDoc(codeOf(as('u2')), { ...codeData, ownerUid: 'u2' }));
  await no(setDoc(codeOf(as('u2')), codeData));
  await no(setDoc(codeOf(as('u1'), 'short'), codeData));
  await no(setDoc(codeOf(as('u1')), { ...codeData, cardId: 'missing' }));
  await no(setDoc(codeOf(as('u1')), { ...codeData, players: ['x'.repeat(200)] }));
  await ok(setDoc(codeOf(as('u1')), codeData));
  await no(setDoc(codeOf(as('u1')), codeData));
  await ok(getDoc(codeOf(as('u3'))));
  await no(getDoc(codeOf(env.unauthenticatedContext().firestore())));
  await no(getDocs(collection(as('u3'), 'scorecardCodes')));
  await no(getDocs(query(collection(as('u3'), 'scorecardCodes'), where('ownerUid', '==', 'u1'))));
  await ok(getDocs(query(collection(as('u1'), 'scorecardCodes'), where('ownerUid', '==', 'u1'))));
  await no(deleteDoc(codeOf(as('u3'))));
  await ok(deleteDoc(codeOf(as('u1'))));
});

await joining();
await check('the owner can invite an accepted friend as one player, and nobody else', async () => {
  await no(invite('u1', 'u3', 1));
  await no(invite('u1', 'u4', 1)); // asked to be a friend, not accepted
  await no(invite('u2', 'u1', 1));
  await no(invite('u1', 'u2', 1, { joined: true }));
  await no(invite('u1', 'u2', 1, { extra: 1 }));
  await no(invite('u1', 'u2', 3)); // there is no fourth player on this card
  await no(together('u1', (db) => [[entryOf(db, 'u2'), { ...about, player: 1, joined: false }]])); // without holding the place
  await no(readsCard('u2'));
  await ok(invite('u1', 'u2', 1));
  await ok(readsCard('u2'));
  await ok(getDocs(collection(as('u2'), 'users/u2/scorecards')));
  await no(getDocs(collection(as('u1'), 'users/u2/scorecards')));
});
await check('a friend accepts as the player they were given, and cannot change anything else', async () => {
  const mine = (data) => updateDoc(entryOf(as('u2'), 'u2'), data);
  await no(mine({ joined: true })); // the owner would not see them
  await no(accept('u2', 2));
  await no(accept('u1', 1));
  await ok(accept('u2', 1));
  await no(mine({ player: 2 }));
  await no(mine({ ownerUid: 'u2' }));
  await ok(mine({ done: true }));
  await no(setDoc(liveRef('u2'), live('u1', { ...three, turn: 2 })));
  await no(deleteDoc(liveRef('u2')));
});
await check('a stranger with the code can see which players are free, join as one, and read the card', async () => {
  await no(readsCard('u3'));
  await ok(getDocs(collection(as('u3'), 'scorecards/s1/claimed')));
  await no(join('u3', 2, { person: null }));
  await no(join('u3', 2, { claim: null }));
  await no(join('u3', 2, { person: { name: 'Guest', player: 0 } }));
  await no(join('u3', 2, { code: 'WRONG234' }));
  await no(join('u3', 2, { extra: { ownerUid: 'u4' } }));
  await no(join('u3', 3));
  await no(join('u3', 2, { claim: { uid: 'u4' } }));
  await ok(join('u3', 2));
  await ok(readsCard('u3'));
  await no(getDocs(collection(as('u3'), 'scorecards'))); // still only this one
});
await check('a player can be claimed once only', async () => {
  await no(join('u4', 1));
  await no(join('u4', 2));
  await no(setDoc(claimOf(as('u4'), 1), { uid: 'u4' }));
  await no(setDoc(claimOf(as('u1'), 2), { uid: 'u2' }));
  await no(join('u3', 2)); // joining twice
});
await check('somebody who did not play can look, and takes nobody\'s place', async () => {
  await ok(join('u4', 0));
  await ok(readsCard('u4'));
  await no(setDoc(claimOf(as('u4'), 1), { uid: 'u4' }));
});
await check('only the owner sees who joined, and only the owner removes others', async () => {
  await ok(getDocs(collection(as('u1'), 'scorecards/s1/people')));
  await no(getDocs(collection(as('u3'), 'scorecards/s1/people')));
  await ok(getDoc(personOf(as('u3'), 'u3')));
  await no(leave('u3', 'u2', 1));
  await no(deleteDoc(claimOf(as('u3'), 1)));
  await no(deleteDoc(claimOf(as('u3'), 2))); // still on the card as that player
  await no(deleteDoc(personOf(as('u3'), 'u3')));
});
await check('somebody who was removed cannot read the card, and their player is free again', async () => {
  await ok(leave('u1', 'u3', 2));
  await no(readsCard('u3'));
  await no(setDoc(personOf(as('u3'), 'u3'), { name: 'Guest', player: 2 }));
  await ok(leave('u4', 'u4', 0)); // leaving by yourself
  await no(readsCard('u4'));
  await ok(join('u4', 2));
});
await check('a changed or switched-off code lets nobody new in, and those who joined stay', async () => {
  await ok(together('u1', (db) => [[codeOf(db)], [codeOf(db, 'NEWC2345'), codeData]]));
  await no(join('u3', 0));
  await ok(join('u3', 0, { code: 'NEWC2345' }));
  await ok(leave('u3', 'u3', 0));
  await ok(deleteDoc(codeOf(as('u1'), 'NEWC2345')));
  await no(join('u3', 0, { code: 'NEWC2345' }));
  await ok(readsCard('u4'));
});
await check('a friend who says no thanks frees their place', async () => {
  await joining();
  await ok(invite('u1', 'u2', 1));
  await ok(leave('u2', 'u2', 1));
  await ok(join('u3', 1));
});
await check('deleting a card takes everybody off it in one step, and leaves their rounds', async () => {
  await ok(invite('u1', 'u2', 2));
  await ok(setDoc(doc(as('u3'), 'users/u3/rounds/sc-s1'), round({ scorecardId: 's1' })));
  await ok(together('u1', (db) => [[doc(db, 'scorecards/s1')], [codeOf(db)], ...['u2', 'u3'].flatMap((u) => [[entryOf(db, u)], [personOf(db, u)]]), [claimOf(db, 1)], [claimOf(db, 2)]]));
  await ok(getDoc(doc(as('u3'), 'users/u3/rounds/sc-s1')));
  await no(readsCard('u3'));
  await no(setDoc(codeOf(as('u1')), codeData));
});
await check('an entry left behind by a deleted card can be tidied up by its player', async () => {
  await joining();
  await ok(join('u3', 1));
  await ok(deleteDoc(liveRef('u1')));
  await ok(readsCard('u3')); // there is nothing there, which is how the app finds out
  await ok(leave('u3', 'u3', 1));
});

/* ---- friends who are playing now: p1 plays, s1 scores and is no friend, f1 is a friend, w1 asked, x1 is a stranger ---- */
const ago = (hours) => Timestamp.fromMillis(Date.now() - hours * 3600000);
const playingNow = (extra = {}) => ({
  group: 'abcdefghij0123456789', courseName: 'Royal Durban', holes: 18, played: 12, toPar: 5, others: 3,
  lastHoles: [10, 11, 12], lastPars: [4, null, 3], lastStrokes: [5, 3, 5], asOf: Timestamp.now(), ...extra,
});
const playingOf = (uid, who = 'p1') => doc(as(uid), 'playing', who);
const noteOf = (db, who = 'p1') => doc(db, 'users', who, 'game/playing');
/** Starts afresh with this note of p1 (null for none), and what friends could see so far. */
async function playing(note, there = null) {
  await reset();
  await seed(async (db) => {
    const friends = (a, b, status) => setDoc(doc(db, 'friendships', a + '_' + b), { users: [a, b], requestedBy: a, status, names: {} });
    await friends('f1', 'p1', 'accepted');
    await friends('p1', 'w1', 'pending');
    await setDoc(doc(db, 'scorecards/s1'), live('s1', { players: [livePlayer('S1', { uid: 's1' }), livePlayer('P1')], ...scores(2) }));
    await setDoc(doc(db, 'users/c1/scorecards/s1'), { ...about, ownerUid: 's1', player: 0, joined: true });
    if (note) await setDoc(noteOf(db), note);
    if (there) await setDoc(doc(db, 'playing/p1'), there);
  });
}
const permit = (extra = {}) => ({ on: true, by: 's1', round: 's1', at: Timestamp.now(), ...extra });

await check('playing: nothing is shared before the player agreed or while it is off, by the player or a scorer', async () => {
  for (const note of [null, { on: false }, { by: 's1', at: Timestamp.now() }, permit({ on: false }), permit({ on: 'true' })]) {
    await playing(note);
    await no(setDoc(playingOf('p1'), playingNow()));
    await no(setDoc(playingOf('s1'), playingNow()));
  }
  await playing({ on: true });
  await ok(setDoc(playingOf('p1'), playingNow()));
  await no(setDoc(playingOf('s1'), playingNow())); // owning the card they are on is not enough
});
await check('playing: only the player can read or write their own note', async () => {
  await playing({ on: false });
  for (const uid of ['s1', 'f1', 'x1']) {
    await no(getDoc(noteOf(as(uid))));
    await no(setDoc(noteOf(as(uid)), permit()));
  }
  await ok(getDoc(noteOf(as('p1'))));
  await ok(setDoc(noteOf(as('p1')), { on: true, by: 's1', round: 's1', at: serverTimestamp() }));
  await ok(setDoc(playingOf('s1'), playingNow()));
});
await check('playing: the scorer they joined writes it for 12 hours, and nobody else does', async () => {
  await playing(permit());
  for (const uid of ['f1', 'c1', 'x1']) await no(setDoc(playingOf(uid), playingNow()));
  await no(setDoc(doc(env.unauthenticatedContext().firestore(), 'playing/p1'), playingNow()));
  await ok(setDoc(playingOf('s1'), playingNow()));
  await ok(setDoc(playingOf('s1'), playingNow({ played: 13 })));
  await playing(permit({ at: ago(11.9) }));
  await ok(setDoc(playingOf('s1'), playingNow()));
  await playing(permit({ at: ago(13) }));
  await no(setDoc(playingOf('s1'), playingNow()));
  await playing({ on: true, by: 's1' });
  await no(setDoc(playingOf('s1'), playingNow()));
  await playing(permit({ by: 's2' }));
  await no(setDoc(playingOf('s1'), playingNow()));
});
await check('playing: an old copy that arrives late is refused', async () => {
  await playing(permit(), playingNow({ asOf: ago(1) }));
  await no(setDoc(playingOf('s1'), playingNow({ asOf: ago(1.1) })));
  await ok(setDoc(playingOf('s1'), playingNow({ asOf: ago(0.9) })));
  await playing(permit());
  await no(setDoc(playingOf('s1'), playingNow({ asOf: ago(3.1) })));
  await no(setDoc(playingOf('s1'), playingNow({ asOf: ago(-1) })));
  await ok(setDoc(playingOf('s1'), playingNow({ asOf: ago(2.9) })));
});
await check('playing: each field is checked, and nothing else can be in it', async () => {
  await playing(permit());
  const bad = [
    { group: 'short' }, { group: 'ABCDEFGHIJ0123456789' }, { group: 5 }, { courseName: 'x' }, { courseName: 'x'.repeat(81) }, { courseName: null },
    { holes: 12 }, { played: -1 }, { played: 19 }, { played: 1.5 }, { holes: 9, played: 10 }, { toPar: 221 }, { toPar: -91 }, { toPar: '5' }, { others: 4 }, { others: -1 },
    { lastHoles: [0, 1, 2] }, { lastHoles: [17, 18, 19] }, { lastHoles: [1, 2] }, { lastHoles: [9, 10, 11, 12], lastPars: [4, 4, 4, 4], lastStrokes: [4, 4, 4, 4] }, { lastHoles: 'abc' },
    { lastPars: [4, 4] }, { lastPars: [4, 4, 7] }, { lastPars: ['4', 4, 4] }, { lastStrokes: [4, 4] }, { lastStrokes: [0, 4, 4] }, { lastStrokes: [16, 4, 4] }, { lastStrokes: [null, 4, 4] },
    { asOf: 5 }, { asOf: null }, { uid: 'p1' }, { cardId: 's1' }, { name: 'P1' }, { with: ['S1'] },
  ];
  for (const extra of bad) {
    await no(setDoc(playingOf('s1'), playingNow(extra)));
    await no(setDoc(playingOf('p1'), playingNow(extra)));
  }
  for (const key of Object.keys(playingNow())) {
    const { [key]: _, ...rest } = playingNow();
    await no(setDoc(playingOf('s1'), rest));
  }
  await ok(setDoc(playingOf('s1'), playingNow({ courseName: 'x'.repeat(80), toPar: null, played: 0, others: 0, lastHoles: [], lastPars: [], lastStrokes: [] })));
  await ok(setDoc(playingOf('s1'), playingNow({ courseName: 'x'.repeat(80), lastHoles: [16, 17, 18], lastPars: [6, 6, 6], lastStrokes: [15, 15, 15], played: 18, toPar: 220 })));
});
await check('playing: the player and accepted friends read it, and nobody can search', async () => {
  await playing(permit(), playingNow());
  await ok(getDoc(playingOf('p1')));
  await ok(getDoc(playingOf('f1')));
  for (const uid of ['w1', 'x1', 'c1', 's1']) await no(getDoc(playingOf(uid)));
  await no(getDoc(doc(env.unauthenticatedContext().firestore(), 'playing/p1')));
  for (const uid of ['p1', 'f1', 'x1']) {
    await no(getDocs(collection(as(uid), 'playing')));
    await no(getDocs(query(collection(as(uid), 'playing'), where('group', '==', playingNow().group))));
  }
  await seed((db) => deleteDoc(doc(db, 'friendships/f1_p1')));
  await no(getDoc(playingOf('f1'))); // no longer friends
});
await check('playing: a friend is told when there is nothing, and after three hours sees nothing', async () => {
  await playing({ on: true });
  await ok(getDoc(playingOf('f1')));
  await no(getDoc(playingOf('x1')));
  await playing({ on: true }, playingNow({ asOf: ago(2.9) }));
  await ok(getDoc(playingOf('f1')));
  await playing({ on: true }, playingNow({ asOf: ago(3.1) }));
  await no(getDoc(playingOf('f1')));
  await ok(getDoc(playingOf('p1')));
});
await check('playing: the player and their scorer end it, and nobody else', async () => {
  await playing(permit(), playingNow());
  for (const uid of ['f1', 'c1', 'x1']) await no(deleteDoc(playingOf(uid)));
  await ok(deleteDoc(playingOf('s1')));
  await ok(deleteDoc(playingOf('s1'))); // there is nothing any more
  await playing({ on: true }, playingNow());
  await no(deleteDoc(playingOf('s1')));
  await ok(deleteDoc(playingOf('p1')));
});
await check('playing: turning it off takes it away in one step, and the scorer cannot bring it back', async () => {
  await playing(permit(), playingNow());
  await ok(together('p1', (db) => [[noteOf(db), { on: false }], [doc(db, 'playing/p1')]]));
  await no(setDoc(playingOf('s1'), playingNow()));
  await no(setDoc(playingOf('p1'), playingNow()));
});

/* --------------------------------------------------- deleting an account */

/* ---- before the start: u1 has a lobby, u2 is a friend, u3 a stranger who joins it, u5 a stranger who does not ---- */
const WAIT = 'WXYZ2345';
const lobbyOf = (db, code = WAIT) => doc(db, 'lobbies', code);
const waitOf = (db, uid, code = WAIT) => doc(db, 'lobbies', code, 'people', uid);
const lobby = { ...about, players: ['U1', 'Dave'], open: ['Dave'], room: true };
const guest = { name: 'Guest', as: 'Dave', look: false, handicap: 15.2, mode: 'differential' };
const inviteWaiting = (to, player, code = WAIT, extra = {}) => together('u1', (db) => [[entryOf(db, to), { ...about, player, joined: false, code, ...extra }], [claimOf(db, player), { uid: to }]]);

await joining({ code: false });
await check('a round that has not started belongs to whoever set it up, and is found only with its code', async () => {
  await ok(setDoc(lobbyOf(as('u1')), lobby));
  await ok(setDoc(lobbyOf(as('u1')), { ...lobby, room: false, open: [] }));
  await no(setDoc(lobbyOf(as('u3')), { ...lobby, ownerUid: 'u3' }));
  await no(setDoc(lobbyOf(as('u3'), 'NEWCODE2'), lobby));
  for (const bad of [{ players: [] }, { players: ['x'.repeat(200)] }, { open: ['a', 'b', 'c', 'd'] }, { room: 1 }, { extra: 1 }, { courseName: '' }]) await no(setDoc(lobbyOf(as('u1')), { ...lobby, ...bad }));
  await ok(getDoc(lobbyOf(as('u3'))));
  await no(getDoc(lobbyOf(env.unauthenticatedContext().firestore())));
  await no(getDocs(collection(as('u3'), 'lobbies')));
  await no(getDocs(query(collection(as('u3'), 'lobbies'), where('ownerUid', '==', 'u1'))));
  await ok(getDocs(query(collection(as('u1'), 'lobbies'), where('ownerUid', '==', 'u1'))));
  await no(deleteDoc(lobbyOf(as('u3'))));
});
await check('a handicap is brought only by that player, within range, and read only by them and the scorer', async () => {
  const write = (uid, data, who = uid, code = WAIT) => setDoc(waitOf(as(uid), who, code), data);
  await ok(write('u3', guest));
  await ok(write('u3', { name: 'Guest', as: '', look: true }));
  await ok(write('u3', guest));
  await no(write('u1', guest));
  await no(write('u5', guest, 'u3'));
  await no(write('u1', guest, 'u5'));
  await no(write('u3', guest, 'u3', 'NOLOBBY2')); // no such round, or one that has started
  for (const bad of [{ handicap: 100 }, { handicap: -100 }, { handicap: '15' }, { mode: 'x' }, { look: 1 }, { name: '' }, { extra: 1 }]) await no(write('u3', { ...guest, ...bad }));
  await no(write('u3', { name: 'Guest', as: '', look: false, handicap: 15 }));
  await ok(getDoc(waitOf(as('u3'), 'u3')));
  await ok(getDocs(collection(as('u1'), 'lobbies', WAIT, 'people')));
  await no(getDoc(waitOf(as('u5'), 'u3')));
  await no(getDocs(collection(as('u5'), 'lobbies', WAIT, 'people')));
  await no(deleteDoc(waitOf(as('u5'), 'u3')));
  await ok(setDoc(doc(as('u3'), 'users/u3/game/waiting'), { code: WAIT }));
});
await check('whoever waits gets no way in to a card, until the scorer puts them on it', async () => {
  await no(readsCard('u3'));
  await no(join('u3', 1, { code: WAIT }));
  await no(inviteWaiting('u5', 1)); // did not join
  await no(inviteWaiting('u3', 1, 'NOLOBBY2'));
  await no(inviteWaiting('u3', 1, WAIT, { joined: true }));
  await no(together('u5', (db) => [[entryOf(db, 'u3'), { ...about, ownerUid: 'u5', player: 1, joined: false, code: WAIT }], [claimOf(db, 1), { uid: 'u3' }]]));
  await no(setDoc(codeOf(as('u3'), WAIT), { ...codeData, ownerUid: 'u3' }));
  await ok(inviteWaiting('u3', 1));
  await ok(readsCard('u3'));
  await ok(accept('u3', 1));
});
await check('the code of a round that has not started cannot be taken for a card of somebody else', async () => {
  await ok(setDoc(liveRef('u5', 's5'), live('u5')));
  await no(setDoc(codeOf(as('u5'), WAIT), { ...codeData, cardId: 's5', ownerUid: 'u5' }));
  await ok(setDoc(codeOf(as('u1'), WAIT), codeData));
});
await check('starting ends it for everybody, and those who waited can tidy up', async () => {
  await no(setDoc(waitOf(as('u5'), 'u5'), { ...guest, as: 'x'.repeat(41) }));
  await ok(setDoc(waitOf(as('u5'), 'u5'), guest));
  await ok(together('u1', (db) => [[waitOf(db, 'u3')], [lobbyOf(db)]]));
  await no(setDoc(waitOf(as('u3'), 'u3'), guest));
  await ok(deleteDoc(waitOf(as('u5'), 'u5'))); // it was not known yet when the round started
  await ok(deleteDoc(waitOf(as('u3'), 'u3')));
});

const GONE = 'Deleted player';
const profileOf = (db, uid) => doc(db, 'users', uid, 'game', 'profile');
/** One change, by somebody who has a profile, on its own or together with deleting that profile. */
const change = (uid, path, data, leaving) => {
  const db = as(uid);
  const batch = writeBatch(db);
  if (leaving) batch.delete(profileOf(db, uid));
  if (data) batch.update(doc(db, path), data);
  else batch.delete(doc(db, path));
  return batch.commit();
};
async function seedLeaver() {
  await reset();
  await seedVenue();
  await seed(async (db) => {
    const t = Timestamp.now();
    const nine = { title: 'Birthday', hostUid: 'u1', genVersion: 1, pars: Array(9).fill(4), createdAt: t };
    for (const uid of ['u1', 'u2']) await setDoc(profileOf(db, uid), { name: uid, code: 'ABCDEFGH' });
    await updateDoc(doc(db, 'courses/royaldurban'), { card: { pars: Array(18).fill(4), addedBy: 'u1', addedByName: 'U1', addedAt: t } });
    await setDoc(doc(db, 'courses/royaldurban/tees/white/history/h'), { set: 'men', rating: 70, slope: 120, source: 'community', addedBy: 'u1', addedByName: 'U1', replacedBy: 'u2', replacedByName: 'U2', replacedAt: t });
    await setDoc(doc(db, 'dailyScores/2026-12-01_u1'), { date: '2026-12-01', uid: 'u1', name: 'U1' });
    await setDoc(doc(db, 'gameRounds/g'), nine);
    await setDoc(doc(db, 'users/u2/gameRounds/g'), { hostUid: 'u1' });
    await setDoc(doc(db, 'scorecards/c'), { ownerUid: 'u2', players: [{ name: 'U2', uid: 'u2' }, { name: 'U1' }, { name: 'U3' }] });
    await setDoc(doc(db, 'scorecards/g'), { ownerUid: 'u2', players: [{ name: 'U2', uid: 'u2' }, { name: 'U1' }, { name: 'U3' }], format: GAME });
    await setDoc(doc(db, 'users/u1/scorecards/g'), { ownerUid: 'u2', player: 1, joined: true });
    await setDoc(doc(db, 'users/u4/scorecards/g'), { ownerUid: 'u2', player: 0, joined: true });
    await setDoc(doc(db, 'scorecardCodes/ABCD2345'), { cardId: 'c', ownerUid: 'u2', players: ['U2', 'U1', 'U3'] });
    await setDoc(doc(db, 'users/u1/scorecards/c'), { ownerUid: 'u2', player: 1, joined: true });
    await setDoc(doc(db, 'users/u4/scorecards/c'), { ownerUid: 'u2', player: 0, joined: true });
  });
}
const names = (...x) => ({ players: x.map((name, i) => (i ? { name } : { name, uid: 'u2' })) });
const GAME = { type: 'skins', shots: [0, 5, 9] };
const TAKEN_OUT = [
  ['courses/royaldurban', { createdBy: '', 'card.addedBy': '', 'card.addedByName': GONE }],
  ['courses/royaldurban/tees/white', { createdBy: '', 'men.addedBy': '', 'men.addedByName': GONE }],
  ['courses/royaldurban/tees/white/history/h', { addedBy: '', addedByName: GONE }],
  ['dailyScores/2026-12-01_u1', null],
  ['gameRounds/g', { title: 'Nine-hole round', hostUid: '' }],
  ['users/u2/gameRounds/g', { hostUid: '' }],
  ['scorecards/c', names('U2', GONE, 'U3')],
  ['scorecards/g', names('U2', GONE, 'U3')],
  ['scorecardCodes/ABCD2345', { players: ['U2', GONE, 'U3'] }],
];
for (const [path, data] of TAKEN_OUT) {
  await check('leaving: allowed with the account, ' + path, async () => {
    await seedLeaver();
    await ok(change('u1', path, data, true));
  });
  await check('leaving: refused while the player stays, ' + path, async () => {
    await seedLeaver();
    await no(change('u1', path, data, false));
  });
  await check('leaving: refused to somebody else who is leaving, ' + path, async () => {
    await seedLeaver();
    await no(change('u4', path, data, true));
  });
}
for (const [what, path, data] of [
  ['the rating as well', 'courses/royaldurban/tees/white', { 'men.addedBy': '', 'men.addedByName': GONE, 'men.rating': 60 }],
  ['another name', 'courses/royaldurban/tees/white', { 'men.addedBy': '', 'men.addedByName': 'Somebody' }],
  ['somebody else\'s number', 'courses/royaldurban/tees/white', { 'men.addedBy': 'u2', 'men.addedByName': GONE }],
  ['the pars as well', 'courses/royaldurban', { 'card.addedBy': '', 'card.addedByName': GONE, 'card.pars': Array(18).fill(3) }],
  ['the course\'s name', 'courses/royaldurban', { createdBy: '', name: 'Mine' }],
  ['who replaced it', 'courses/royaldurban/tees/white/history/h', { replacedBy: '', replacedByName: GONE }],
  ['another player\'s name', 'scorecards/c', names('U2', 'U1', GONE)],
  ['two names', 'scorecards/c', names('U2', GONE, GONE)],
  ['a player fewer', 'scorecards/c', names('U2', GONE)],
  ['the scores', 'scorecards/c', { ...names('U2', GONE, 'U3'), strokes: [] }],
  ['the shots of the game', 'scorecards/g', { ...names('U2', GONE, 'U3'), 'format.shots': [0, 5, 10] }],
  ['the game', 'scorecards/g', { ...names('U2', GONE, 'U3'), format: { type: 'nines' } }],
  ['a card without a game', 'scorecards/c', { ...names('U2', GONE, 'U3'), format: GAME }],
  ['another player\'s name in the code', 'scorecardCodes/ABCD2345', { players: ['U2', GONE, GONE] }],
  ['the card of the code', 'scorecardCodes/ABCD2345', { players: ['U2', GONE, 'U3'], cardId: 'x' }],
  ['a title of their own', 'gameRounds/g', { title: 'Something else', hostUid: '' }],
  ['the round\'s new host', 'gameRounds/g', { title: 'Nine-hole round', hostUid: 'u2' }],
])
  await check('leaving: cannot also change ' + what, async () => {
    await seedLeaver();
    await no(change('u1', path, data, true));
  });
await check('leaving: what is a player\'s own can be found, and nobody else\'s', async () => {
  await seedLeaver();
  const find = (uid, name, field, value) => getDocs(query(collection(as(uid), name), where(field, '==', value)));
  await ok(find('u1', 'dailyScores', 'uid', 'u1'));
  await no(find('u2', 'dailyScores', 'uid', 'u1'));
  await ok(find('u1', 'gameRounds', 'hostUid', 'u1'));
  await no(find('u2', 'gameRounds', 'hostUid', 'u1'));
  await ok(find('u1', 'scorecardCodes', 'cardId', 'c'));
  await no(find('u3', 'scorecardCodes', 'cardId', 'c'));
  await no(getDocs(collection(as('u1'), 'scorecardCodes')));
  await ok(getDocs(query(collectionGroup(as('u1'), 'tees'), where('men.addedBy', '==', 'u1'))));
  await ok(getDocs(query(collectionGroup(as('u1'), 'history'), where('addedBy', '==', 'u1'))));
  await no(getDocs(collectionGroup(env.unauthenticatedContext().firestore(), 'tees')));
});

/* ------------------------------------------------------- notifications */
await joining();
const askFor = (by, to = 'u2', data = {}, id = 's1_' + to) => setDoc(doc(as(by), 'outbox', id), { kind: 'invite', from: by, to, card: 's1', at: serverTimestamp(), ...data });
await check('a notification can be asked for only about an open invite of your own to a friend', async () => {
  await no(askFor('u1')); // not invited yet
  await ok(invite('u1', 'u2', 1));
  await ok(askFor('u1'));
  await ok(askFor('u1')); // invited again
  await no(askFor('u3'));
  await no(askFor('u2', 'u1'));
  await no(askFor('u3', 'u2', { from: 'u1' }));
  await no(askFor('u1', 'u4'));
  await no(askFor('u1', 'u2', { text: 'Anything' }));
  await no(askFor('u1', 'u2', { kind: 'other' }));
  await no(askFor('u1', 'u2', { at: Timestamp.fromMillis(0) }));
  await no(askFor('u1', 'u2', {}, 'another'));
  await ok(accept('u2', 1));
  await no(askFor('u1')); // answered
});
await check('nobody reads or removes notifications, and a stranger who joined with the code gets none', async () => {
  for (const uid of ['u1', 'u2']) {
    await no(getDoc(doc(as(uid), 'outbox/s1_u2')));
    await no(getDocs(collection(as(uid), 'outbox')));
    await no(deleteDoc(doc(as(uid), 'outbox/s1_u2')));
  }
  await ok(join('u3', 2));
  await no(askFor('u1', 'u3'));
});
await check('friends can be told only about a round of your own that is being played and that they can see', async () => {
  const tell = (by, data = {}, id = 's1_started') => setDoc(doc(as(by), 'outbox', id), { kind: 'started', from: by, card: 's1', at: serverTimestamp(), ...data });
  await no(tell('u1')); // not shown to friends
  await seed(async (db) => {
    for (const u of ['u1', 'u2']) await setDoc(doc(db, 'playing', u), playingNow());
  });
  await ok(tell('u1'));
  await no(tell('u2')); // somebody else's round
  await no(tell('u1', { from: 'u2' }));
  await no(tell('u1', { title: 'Anything' }));
  await no(tell('u1', { kind: 'playing' }));
  await no(tell('u1', { kind: 'playing', to: 'u2', title: 'Anything', body: 'Anything' }, 's1_playing_u2'));
  await no(tell('u1', {}, 'another'));
  await seed((db) => updateDoc(doc(db, 'scorecards/s1'), { status: 'finished' }));
  await no(tell('u1'));
});
await joining();
await check('friends can be told of a round only when it is in the writer\'s own rounds', async () => {
  const tell = (by, data = {}, id = by + '_r1_round') => setDoc(doc(as(by), 'outbox', id), { kind: 'round', from: by, round: 'r1', at: serverTimestamp(), ...data });
  await no(tell('u1'));
  await seed((db) => setDoc(doc(db, 'users/u1/rounds/r1'), round()));
  await ok(tell('u1'));
  await no(tell('u2'));
  await no(tell('u2', { from: 'u1' }, 'u1_r1_round'));
  await no(tell('u1', { score: 60 }));
  await no(tell('u1', {}, 'another'));
});
await check('players can be told that their score is ready only by the owner of a finished card', async () => {
  const tell = (by, data = {}) => setDoc(doc(as(by), 'outbox/s1_ready'), { kind: 'ready', from: by, card: 's1', players: [1, 2], at: serverTimestamp(), ...data });
  await no(tell('u1')); // still being played
  await seed((db) => updateDoc(doc(db, 'scorecards/s1'), { status: 'finished' }));
  await ok(tell('u1'));
  await no(tell('u2'));
  await no(tell('u1', { players: [0] }));
  await no(tell('u1', { players: 'all' }));
});
await check('a friend request and its answer can be told only by who sent and who accepted it', async () => {
  const tell = (by, to, kind) => setDoc(doc(as(by), 'outbox', `${by}_${to}_${kind}`), { kind, from: by, to, at: serverTimestamp() });
  // u1 asked u4, who has not answered, and u2, who said yes
  await ok(tell('u1', 'u4', 'request'));
  await no(tell('u4', 'u1', 'request'));
  await no(tell('u4', 'u1', 'accepted'));
  await no(tell('u1', 'u3', 'request')); // nothing between them
  await no(tell('u1', 'u2', 'request'));
  await ok(tell('u2', 'u1', 'accepted'));
  await no(tell('u1', 'u2', 'accepted'));
});
await check('where a player gets notifications is theirs alone', async () => {
  const device = (by, uid = by, data = {}) => setDoc(doc(as(by), 'users', uid, 'devices/d1'), { token: 'x'.repeat(150), at: serverTimestamp(), ...data });
  await ok(device('u1'));
  await ok(device('u1'));
  await no(device('u2', 'u1'));
  await no(getDoc(doc(as('u2'), 'users/u1/devices/d1')));
  await no(getDocs(collection(as('u2'), 'users/u1/devices')));
  await no(device('u1', 'u1', { token: 'short' }));
  await no(device('u1', 'u1', { token: 'x'.repeat(5000) }));
  await no(device('u1', 'u1', { more: 1 }));
  await ok(device('u1', 'u1', { invite: false, started: true }));
  await no(device('u1', 'u1', { started: 'no' }));
  await ok(getDocs(collection(as('u1'), 'users/u1/devices')));
  await no(deleteDoc(doc(as('u2'), 'users/u1/devices/d1')));
  await ok(deleteDoc(doc(as('u1'), 'users/u1/devices/d1')));
});

/* ---- badges: the note on a round, what a player keeps about them, and what friends read ---- */

await reset();
const note = { mode: 'differential', best: 8, of: 20, before: 15.2, after: 14.1, value: -0.2, players: 4, scored: 3, handi: 3, game: 'match', won: true, minutes: 233, sections: '120,120,120,120,120,120' };
const mine = (id) => doc(as('u1'), 'users/u1/rounds/' + id);
const everyHole = { holeScores: Array(18).fill(1), putts: Array(18).fill(2), fairways: Array(18).fill('left'), lost: Array(18).fill(9) };
await check('a round can carry a whole note, part of one, or none (an older version)', async () => {
  await ok(setDoc(mine('n1'), round({ ...everyHole, scorecardId: 'x'.repeat(100), notes: 'n'.repeat(500), played: note })));
  await ok(setDoc(mine('n2'), round({ played: { mode: 'overPar' } })));
  await ok(setDoc(mine('n3'), round({ played: { players: 1, scored: 0 } })));
  await ok(setDoc(mine('n4'), round()));
  for (const sections of ['41,,,,,', ',,,,,12', '52,41,38,45,47,109', '40,40,40', '12,,']) await ok(setDoc(mine('s'), round({ played: { minutes: 233, sections } })));
  for (const f of FORMATS) await (f.type === 'scramble' ? no : ok)(setDoc(mine('g'), round({ played: { game: f.type, won: false } }))); // a scramble is nobody's round
});
await check('a note that is not right is refused', async () => {
  const bad = [
    'x', [], {}, { more: 1 }, { mode: 'x' }, { before: 1 }, { after: 1 }, { value: 1 }, { best: 8, of: 20 },
    { mode: 'overPar', best: 8 }, { mode: 'overPar', of: 20 }, { mode: 'overPar', best: 0, of: 20 }, { mode: 'overPar', best: 8, of: 21 }, { mode: 'overPar', best: 1.5, of: 20 },
    { mode: 'overPar', before: '1' }, { mode: 'overPar', after: 10000 }, { mode: 'overPar', value: null },
    { players: 0 }, { players: 5 }, { players: 1.5 }, { scored: 4 }, { scored: -1 }, { handi: 4 }, { handi: '1' },
    { game: 'chess' }, { won: true }, { game: 'skins', won: 1 },
    { minutes: 44 }, { minutes: 721 }, { minutes: 90.5 }, { minutes: '233' },
    ...['', ',,', ',,,,,', '40,40', '40,40,40,40', '11,40,40', '121,40,40', '040,40,40', '40,40,40,40,40,40,40', 'Ann', 40, null, [40, 40, 40]].map((sections) => ({ sections })),
  ];
  for (const played of bad) await no(setDoc(mine('bad'), round({ played })));
});
await check('the note alone can be changed or taken off, and never makes a round', async () => {
  await ok(setDoc(mine('n4'), round(everyHole)));
  await ok(updateDoc(mine('n4'), { played: note }));
  await ok(updateDoc(mine('n4'), { played: { players: 2, scored: 1 } }));
  await no(updateDoc(mine('n4'), { played: { handi: 9 } }));
  await ok(updateDoc(mine('n4'), { played: deleteField() }));
  await no(updateDoc(mine('nothing'), { played: note }));
  await no(updateDoc(doc(as('u2'), 'users/u1/rounds/n4'), { played: note }));
});
await check('an older version still writes the whole round over one with a note', async () => {
  await ok(setDoc(mine('n1'), round(everyHole)));
  await ok(updateDoc(mine('n2'), { rating: 70, slope: 120, ratingSource: 'mine' }));
});

await check('the badges a player keeps are theirs alone', async () => {
  const at = doc(as('u1'), 'users/u1/game/badges');
  const kept = Object.fromEntries(Array.from({ length: 200 }, (_, i) => ['sc-' + i, { players: 4, scored: 3, handi: 3, game: 'match', won: true }]));
  await ok(setDoc(at, { pins: ['ace', 'greens', 'birdie'], seen: true }, { merge: true }));
  await ok(setDoc(at, { kept }, { merge: true }));
  await ok(setDoc(at, { kept: { 'sc-1': { players: 2, scored: 1, game: deleteField(), won: deleteField() } } }, { merge: true }));
  await ok(getDoc(at));
  await no(getDoc(doc(as('u2'), 'users/u1/game/badges')));
  await no(setDoc(doc(as('u2'), 'users/u1/game/badges'), { seen: true }, { merge: true }));
  await no(deleteDoc(doc(as('u2'), 'users/u1/game/badges')));
  await ok(deleteDoc(at));
});

const stats = (extra = {}) => ({
  name: 'N'.repeat(24), level: 'full', handicap: -10.5, mode: 'differential', roundsCount: 99999, qualifyingCount: 99999,
  best: { over: -10, score: 62, par: 72, date: '2026-12-01', course: 'C'.repeat(80) },
  recent: Array(5).fill({ date: '2026-12-01', course: 'C'.repeat(80), score: 90, par: 72, q: true }),
  game: { holes: 99999, avgVsPar: 1.25, bestStreak: 99, birdies: 999, eagles: 99, holesInOne: 9, dailyStreak: 99, dailyBest: 99, dailyLast: '2026-12-01' },
  updatedAt: serverTimestamp(), ...extra,
});
const all = encodeCounts(Object.fromEntries(BADGES.map((b) => [b.id, [99999, 99999, 99999, 99999]])));
const share = (extra) => setDoc(doc(as('u1'), 'sharedStats/u1'), stats(extra));
await check('the largest summary there is, with every badge and three pins, is within the steps the rules may take', async () => {
  await ok(share({ badges: all, pins: ['coursebest', 'threeputt', 'weekender'] }));
});
await check('a summary without the new fields is still accepted (an older version)', () => ok(share()));
await check('badges and pins that are not right are refused', async () => {
  await ok(share({ badges: 'ace 0 0 0 1', pins: ['ace'] }));
  for (const badges of ['', 'ace', 'ace 0 0 0', 'ace 0 0 0 1,', 'Ace 0 0 0 1', 'ace 0 0 0 100000', 'ace 0 0 0 1 2', '<b> 0 0 0 1', 1, ['ace 0 0 0 1'], Array(120).fill('ace 0 0 0 1').join(',') + ','.repeat(1500)])
    await no(share({ badges }));
  for (const pins of [[], ['a'], ['ace', 'birdie', 'eagle', 'greens'], ['Ace'], ['ace '], [1], 'ace', { ace: 1 }]) await no(share({ pins }));
  // one entry that is several ids, or not text, and one that is too long
  for (const pins of [['aa,bb,cc,dd'], ['ace,birdie'], ['ace', 'aa,bb'], [true], ['ace', null], ['ace', 'birdie', 1], ['a'.repeat(13)]]) await no(share({ pins }));
  await ok(share({ pins: ['a'.repeat(12), 'b'.repeat(12), 'c'.repeat(12)] }));
});

await env.cleanup();
console.log(`\n${passed} rules checks passed, ${failures.length} failed.`);
if (failures.length) {
  console.log('\nFailures:\n  - ' + failures.join('\n  - '));
  process.exit(1);
}
