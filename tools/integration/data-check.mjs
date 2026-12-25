import { register } from 'node:module';
register('./loader.mjs', import.meta.url);
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, getDocs, collection, writeBatch, Timestamp } from 'firebase/firestore';
import assert from 'node:assert/strict';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const env = await initializeTestEnvironment({
  projectId: 'demo-handi',
  firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'), host, port: Number(port) },
});
const as = (uid) => {
  globalThis.__db = env.authenticatedContext(uid).firestore();
  return globalThis.__db;
};
const seed = (fn) => env.withSecurityRulesDisabled((c) => fn(c.firestore()));

const cd = await import(new URL('../../js/course-data.js', import.meta.url).href);
const { planLibraryImport, runLibraryImport } = cd;
const myRole = async (uid) => {
  let role = null; // the last answer is the server's
  await cd.watchMyRole(uid, (r) => (role = r));
  return role;
};

let passed = 0;
const failures = [];
async function t(name, fn) {
  try {
    await fn();
    passed++;
  } catch (e) {
    failures.push(`${name}\n      ${String(e.stack || e).split('\n').slice(0, 6).join('\n      ')}`);
  }
}
const rejects = async (p, msg) => {
  let threw = false;
  try {
    await p;
  } catch {
    threw = true;
  }
  assert.ok(threw, msg || 'expected the write to be rejected');
};

await env.clearFirestore();
await seed(async (db) => {
  await setDoc(doc(db, 'roles/admin1'), { role: 'admin' });
  await setDoc(doc(db, 'roles/adder1'), { role: 'adder', name: 'Adder', grantedBy: 'admin1', grantedAt: Timestamp.now() });
});

await t('saveRoundBundle writes a venue, tee set, shared rating and round in one batch (community user)', async () => {
  const db = as('u1');
  await cd.saveRoundBundle('u1', 'Una', {
    newVenue: { id: 'royaldurbangolfclub', name: 'Royal Durban Golf Club', town: 'Durban', country: '', source: 'community' },
    newTee: { venueId: 'royaldurbangolfclub', id: 'white', name: 'White', holes: 18, source: 'community', blocks: { men: { par: 72, rating: 71.2, slope: 128 } } },
    round: { id: 'r1', date: '2026-12-01', courseId: 'royaldurbangolfclub', teeId: 'white', courseName: 'Royal Durban Golf Club', teeName: 'White', holes: 18, ratingSet: 'men', score: 90, par: 72, qualifying: true, notes: '', rating: 71.2, slope: 128, ratingSource: 'community' },
  });
  const v = (await getDoc(doc(db, 'courses/royaldurbangolfclub'))).data();
  assert.equal(v.source, 'community');
  assert.equal(v.createdBy, 'u1');
  assert.ok(v.nameTokens.includes('durban'));
  const tee = (await getDoc(doc(db, 'courses/royaldurbangolfclub/tees/white'))).data();
  assert.equal(tee.men.rating, 71.2);
  assert.equal(tee.men.addedByName, 'Una');
  assert.equal(tee.men.source, 'community');
  const round = (await getDoc(doc(db, 'users/u1/rounds/r1'))).data();
  assert.deepEqual([round.courseName, round.teeName, round.ratingSource, round.holes], ['Royal Durban Golf Club', 'White', 'community', 18]);
});

await t('a failing bundle writes nothing (no half-created course)', async () => {
  const db = as('u1');
  await rejects(
    cd.saveRoundBundle('u1', 'Una', {
      newVenue: { id: 'ghostclub', name: 'Ghost Club', source: 'official' }, // a community user cannot do this
      round: { id: 'r2', date: '2026-12-02', courseId: 'ghostclub', teeId: 'white', courseName: 'Ghost Club', teeName: 'White', holes: 18, ratingSet: 'men', score: 90, par: 72, qualifying: true, notes: '' },
    }),
  );
  assert.equal((await getDoc(doc(db, 'courses/ghostclub'))).exists(), false);
  assert.equal((await getDoc(doc(db, 'users/u1/rounds/r2'))).exists(), false);
});

await t('searchVenues finds a venue by a partial word, and loadTees reads its tee sets', async () => {
  as('u2');
  const found = await cd.searchVenues('royal durb');
  assert.deepEqual(found.map((v) => v.id), ['royaldurbangolfclub']);
  assert.equal((await cd.searchVenues('zzzzzz')).length, 0);
  const tees = await cd.loadTees('royaldurbangolfclub');
  assert.equal(tees.length, 1);
  assert.equal(tees[0].men.par, 72);
  assert.equal(cd.getTee('royaldurbangolfclub', 'white').name, 'White');
});

await t('a bundle can fill an empty rating for an existing tee set, and keep a personal value', async () => {
  const db = as('u2');
  await cd.saveRoundBundle('u2', 'Una Two', {
    share: { venueId: 'royaldurbangolfclub', teeId: 'white', set: 'women', values: { par: 72, rating: 73.1, slope: 130 }, source: 'community' },
    mine: { venueId: 'royaldurbangolfclub', teeId: 'white', set: 'women', rating: 72.9, slope: 129 },
    round: { id: 'rw', date: '2026-12-03', courseId: 'royaldurbangolfclub', teeId: 'white', courseName: 'Royal Durban Golf Club', teeName: 'White', holes: 18, ratingSet: 'women', score: 95, par: 72, qualifying: true, notes: '', rating: 72.9, slope: 129, ratingSource: 'mine' },
  });
  const tee = (await getDoc(doc(db, 'courses/royaldurbangolfclub/tees/white'))).data();
  assert.equal(tee.women.rating, 73.1);
  assert.equal(tee.women.addedBy, 'u2');
  assert.equal((await getDoc(doc(db, 'users/u2/myRatings/royaldurbangolfclub__white__women'))).data().rating, 72.9);
});

await t('a community user cannot replace a shared rating, but an adder can, and the old value goes to history', async () => {
  as('u2');
  await cd.loadTees('royaldurbangolfclub', { force: true });
  const tee = cd.getTee('royaldurbangolfclub', 'white');
  await rejects(cd.setSharedRating('u2', 'Una Two', { venueId: 'royaldurbangolfclub', teeId: 'white', set: 'men', values: { par: 72, rating: 70.0, slope: 120 }, source: 'community', previous: tee.men }));
  const db = as('adder1');
  await cd.loadTees('royaldurbangolfclub', { force: true });
  const t2 = cd.getTee('royaldurbangolfclub', 'white');
  await cd.setSharedRating('adder1', 'Adder', { venueId: 'royaldurbangolfclub', teeId: 'white', set: 'men', values: { par: 72, rating: 71.6, slope: 129 }, source: 'official', previous: t2.men });
  const now = (await getDoc(doc(db, 'courses/royaldurbangolfclub/tees/white'))).data();
  assert.equal(now.men.rating, 71.6);
  assert.equal(now.men.source, 'official');
  assert.equal(now.men.addedByName, 'Adder');
  const hist = await cd.loadHistory('royaldurbangolfclub', 'white');
  assert.equal(hist.length, 1);
  assert.deepEqual([hist[0].set, hist[0].rating, hist[0].slope, hist[0].source, hist[0].addedByName, hist[0].replacedByName], ['men', 71.2, 128, 'community', 'Una', 'Adder']);
  assert.ok(hist[0].addedAt, 'the original date is kept in history');
});

await t('confirming and flagging are counted per person and cleared with the value', async () => {
  as('u3');
  await cd.submitCheck('u3', { venueId: 'royaldurbangolfclub', teeId: 'white', set: 'men', kind: 'confirm', rating: 71.6, slope: 129 });
  as('u4');
  await cd.submitCheck('u4', { venueId: 'royaldurbangolfclub', teeId: 'white', set: 'men', kind: 'flag', rating: 71.6, slope: 129, note: 'seems high' });
  const checks = await cd.loadChecks('royaldurbangolfclub', 'white');
  assert.equal(checks.length, 2);
  as('admin1');
  const flags = await cd.listFlags();
  assert.equal(flags.length, 1);
  assert.equal(flags[0].note, 'seems high');
  await cd.dismissCheck(flags[0].id);
  assert.equal((await cd.listFlags()).length, 0);
  as('u3');
  await cd.removeCheck('u3', 'royaldurbangolfclub', 'white', 'men');
  assert.equal((await cd.loadChecks('royaldurbangolfclub', 'white')).length, 0, 'the flag was dismissed and the confirmation withdrawn');
});

await t('only an admin can grant and revoke the adder role', async () => {
  as('u3');
  await rejects(cd.grantAdder('u3', { uid: 'u3', name: 'Me' }));
  as('admin1');
  await cd.grantAdder('admin1', { uid: 'u5', name: 'Five' });
  assert.deepEqual((await cd.listAdders()).map((a) => a.uid).sort(), ['adder1', 'u5']);
  assert.equal(await myRole('admin1'), 'admin');
  assert.equal(await myRole('u5'), 'adder');
  assert.equal(await myRole('nobody'), 'none');
  await cd.revokeAdder('u5');
  assert.equal(await myRole('u5'), 'none');
});

await t('an adder can add an official tee set to an existing venue', async () => {
  const db = as('adder1');
  await cd.addTee('adder1', 'Adder', 'royaldurbangolfclub', { id: 'blue', name: 'Blue', holes: 18, source: 'official', blocks: { men: { par: 72, rating: 73.4, slope: 135 }, women: { par: 74, rating: 76.0, slope: 139 } } });
  const tee = (await getDoc(doc(db, 'courses/royaldurbangolfclub/tees/blue'))).data();
  assert.equal(tee.source, 'official');
  assert.equal(tee.women.par, 74);
});

await t('createVenue adds a venue with its first tee set', async () => {
  const db = as('u1');
  await cd.createVenue('u1', 'Una', { venue: { id: 'maccauvlei', name: 'Maccauvlei', town: 'Vereeniging', country: '', source: 'community' }, tee: { id: 'white', name: 'White', holes: 18, source: 'community', blocks: {} } });
  assert.equal((await getDoc(doc(db, 'courses/maccauvlei'))).data().town, 'Vereeniging');
  assert.equal((await getDoc(doc(db, 'courses/maccauvlei/tees/white'))).exists(), true);
});

await t('an admin can rename, retag and merge a duplicate; its ratings are copied with their original author', async () => {
  as('u1');
  await cd.createVenue('u1', 'Una', { venue: { id: 'royaldurbangc', name: 'Royal Durban GC', source: 'community' }, tee: { id: 'white', name: 'White', holes: 18, source: 'community', blocks: { women: { par: 72, rating: 72.5, slope: 127 } } } });
  as('u1');
  await cd.addTee('u1', 'Una', 'royaldurbangc', { id: 'green', name: 'Green', holes: 18, source: 'community', blocks: { men: { par: 70, rating: 66.0, slope: 112 } } });
  const db = as('admin1');
  await cd.renameVenue('maccauvlei', 'Maccauvlei Country Club');
  assert.equal((await getDoc(doc(db, 'courses/maccauvlei'))).data().name, 'Maccauvlei Country Club');
  await cd.setVenueSource('maccauvlei', 'official');
  assert.equal((await getDoc(doc(db, 'courses/maccauvlei'))).data().source, 'official');
  await cd.mergeVenue('royaldurbangc', 'royaldurbangolfclub');
  const dup = (await getDoc(doc(db, 'courses/royaldurbangc'))).data();
  assert.equal(dup.mergedInto, 'royaldurbangolfclub');
  const green = (await getDoc(doc(db, 'courses/royaldurbangolfclub/tees/green'))).data();
  assert.equal(green.men.rating, 66);
  assert.equal(green.men.addedBy, 'u1');
  assert.equal(green.men.addedByName, 'Una');
  const white = (await getDoc(doc(db, 'courses/royaldurbangolfclub/tees/white'))).data();
  assert.equal(white.men.rating, 71.6, 'the surviving venue keeps its own values');
  assert.equal(white.women.rating, 73.1, 'and its own women\'s value wins over the duplicate');
  cd.resetCourseCache();
  assert.equal((await cd.loadVenue('royaldurbangc')).id, 'royaldurbangolfclub', 'the merged id resolves to the survivor');
  assert.ok((await cd.loadTees('royaldurbangc')).some((x) => x.id === 'green'));
  await rejects((as('u1'), cd.mergeVenue('maccauvlei', 'royaldurbangolfclub')), 'a plain user cannot merge');
});

await t('an admin import creates official courses in small batches and skips what already exists', async () => {
  as('admin1');
  cd.resetCourseCache();
  const rows = [];
  for (let i = 0; i < 20; i++) {
    rows.push({ name: `Test Club ${String.fromCharCode(65 + i)}`, town: 'Durban', country: '', tees: [{ name: 'White', holes: 18, men: { par: 72, rating: 70 + (i % 5) / 10, slope: 120 + i, sourceUrl: 'https://example.com/c' + i }, women: { par: 73, rating: 75, slope: 130 } }, { name: 'Blue', holes: 18, men: { par: 72, rating: 72.2, slope: 132 } }] });
  }
  rows.push({ name: 'Royal Durban Golf Club', tees: [{ name: 'White', men: { par: 72, rating: 60, slope: 100 } }, { name: 'Gold', men: { par: 72, rating: 74, slope: 138 } }] });
  const plan = await planLibraryImport(rows);
  assert.equal(plan.newVenues, 20);
  assert.equal(plan.newTees, 41, '40 new tees plus the new Gold tee at an existing venue');
  assert.equal(plan.skippedRatings, 1, 'the existing White men\'s rating is left untouched');
  await runLibraryImport('admin1', 'Kyle', plan);
  const db = as('admin1');
  const a = (await getDoc(doc(db, 'courses/testcluba'))).data();
  assert.equal(a.source, 'official');
  const wa = (await getDoc(doc(db, 'courses/testcluba/tees/white'))).data();
  assert.equal(wa.men.source, 'official');
  assert.equal(wa.men.sourceUrl, 'https://example.com/c0');
  assert.equal(wa.women.par, 73);
  assert.equal((await getDoc(doc(db, 'courses/royaldurbangolfclub/tees/gold'))).data().men.rating, 74);
  assert.equal((await getDoc(doc(db, 'courses/royaldurbangolfclub/tees/white'))).data().men.rating, 71.6);
  assert.equal((await planLibraryImport(rows)).venues.length, 0, 'running it again adds nothing');
});

await t('a backup import writes venues, tees, community ratings, own ratings and rounds', async () => {
  const db = as('u6');
  const plan = {
    groups: [
      { venueId: 'newclub', name: 'New Club', newVenue: true, newTees: new Map([['white', { id: 'white', name: 'White', holes: 18, blocks: { men: { par: 72, rating: 70.5, slope: 123 } } }]]), fills: new Map(), myRatings: new Map(), rounds: [{ id: 'i1', date: '2026-01-01', courseId: 'newclub', teeId: 'white', courseName: 'New Club', teeName: 'White', holes: 18, ratingSet: 'men', score: 88, par: 72, qualifying: true, notes: '', rating: 70.5, slope: 123, ratingSource: 'community' }] },
      { venueId: 'royaldurbangolfclub', name: 'Royal Durban Golf Club', newVenue: false, newTees: new Map(), fills: new Map(), myRatings: new Map([['royaldurbangolfclub__white__men', { rating: 70, slope: 120 }]]), rounds: [{ id: 'i2', date: '2026-01-02', courseId: 'royaldurbangolfclub', teeId: 'white', courseName: 'Royal Durban Golf Club', teeName: 'White', holes: 18, ratingSet: 'men', score: 91, par: 72, qualifying: true, notes: '', rating: 70, slope: 120, ratingSource: 'mine' }] },
    ],
  };
  await cd.writeImport('u6', 'Six', plan);
  assert.equal((await getDoc(doc(db, 'courses/newclub'))).data().source, 'community');
  assert.equal((await getDoc(doc(db, 'courses/newclub/tees/white'))).data().men.addedBy, 'u6');
  assert.equal((await getDocs(collection(db, 'users/u6/rounds'))).size, 2);
  assert.equal((await getDoc(doc(db, 'users/u6/myRatings/royaldurbangolfclub__white__men'))).data().slope, 120);
});

await t('an AI found import is tagged AI, listed for review, and approved as official (rating by rating history kept)', async () => {
  as('admin1');
  cd.resetCourseCache();
  const rows = [
    { id: 'aiclub', name: 'AI Club', town: 'Durban', country: 'South Africa', tees: [{ name: 'White', holes: 18, men: { par: 72, rating: 70.1, slope: 125, sourceUrl: 'https://example.com/a' }, women: { par: 72, rating: 76.2, slope: 135 } }, { name: 'Red', holes: 18, women: { par: 72, rating: 72, slope: 128 } }] },
  ];
  const plan = await planLibraryImport(rows, 'ai');
  assert.equal(plan.source, 'ai');
  await runLibraryImport('admin1', 'Kyle', plan);
  const db = as('admin1');
  assert.equal((await getDoc(doc(db, 'courses/aiclub'))).data().source, 'ai');
  const w = (await getDoc(doc(db, 'courses/aiclub/tees/white'))).data();
  assert.deepEqual([w.men.source, w.women.source, w.men.sourceUrl], ['ai', 'ai', 'https://example.com/a']);
  const listed = await cd.browseVenues({ filter: 'ai' });
  assert.ok(listed.items.some((v) => v.id === 'aiclub'));
  // a plain user cannot approve
  as('u2');
  await rejects(cd.approveVenue('u2', 'Una Two', 'aiclub'));
  // an adder approves the ratings (the venue tag is the admin's to change)
  as('adder1');
  const approved = await cd.approveVenue('adder1', 'Adder', 'aiclub');
  await rejects(cd.approveVenue('adder1', 'Adder', 'aiclub', { retagVenue: true }), 'an adder cannot retag the venue');
  assert.equal(approved, 3);
  const after = (await getDoc(doc(db, 'courses/aiclub/tees/white'))).data();
  assert.deepEqual([after.men.source, after.men.rating, after.men.addedByName, after.men.sourceUrl], ['official', 70.1, 'Adder', 'https://example.com/a']);
  assert.equal((await cd.loadHistory('aiclub', 'white')).length, 2, 'the AI found values are kept in history');
  assert.equal((await getDoc(doc(db, 'courses/aiclub'))).data().source, 'ai', 'the venue tag is the admin\'s to change');
});

await t('an admin approving also retags the venue', async () => {
  as('admin1');
  cd.resetCourseCache();
  await cd.approveVenue('admin1', 'Kyle', 'aiclub', { retagVenue: true });
  assert.equal((await getDoc(doc(globalThis.__db, 'courses/aiclub'))).data().source, 'official');
  assert.deepEqual((await cd.browseVenues({ filter: 'ai' })).items.map((v) => v.id), []);
});

await t('browseVenues pages through the library A-Z, narrows by source, and follows its cursor without overlap', async () => {
  as('u2');
  const all = [];
  let after = null;
  let pages = 0;
  for (;;) {
    const page = await cd.browseVenues({ size: 4, after });
    pages++;
    all.push(...page.items.map((v) => v.name));
    if (!page.hasNext) break;
    after = page.last;
  }
  assert.ok(pages > 3, 'several pages');
  assert.equal(new Set(all).size, all.length, 'no course on two pages');
  assert.deepEqual(all, [...all].sort((x, y) => x.toLowerCase().localeCompare(y.toLowerCase())), 'in A-Z order');
  const official = await cd.browseVenues({ filter: 'official', size: 50 });
  assert.ok(official.items.length >= 1 && official.items.every((v) => v.source === 'official') && !official.hasNext);
  as('u1');
  const mine = await cd.browseVenues({ filter: 'me', uid: 'u1', size: 50 });
  assert.ok(mine.items.length >= 1 && mine.items.every((v) => v.createdBy === 'u1'));
});

await t('updateRoundSnapshots can change the rating and the rating set of a round', async () => {
  const db = as('u1');
  await cd.updateRoundSnapshots('u1', [{ id: 'r1', rating: 72, slope: 130, ratingSource: 'official', ratingSet: 'women' }]);
  const r = (await getDoc(doc(db, 'users/u1/rounds/r1'))).data();
  assert.deepEqual([r.rating, r.slope, r.ratingSource, r.ratingSet], [72, 130, 'official', 'women']);
});

/* --------------------------------------------------- deleting an account */

await t('writeNotes changes nothing but the note, and never brings back a deleted round', async () => {
  const { writeNotes } = await import(new URL('../../js/played-firebase.js', import.meta.url).href);
  await env.clearFirestore();
  const db = as('u1');
  const saved = {
    date: '2026-12-01', courseId: 'royaldurban', teeId: 'white', courseName: 'Royal Durban', teeName: 'White', holes: 18,
    ratingSet: 'men', score: 90, par: 72, qualifying: true, notes: 'windy', holeScores: Array(18).fill(1),
  };
  const at = (id) => doc(db, 'users/u1/rounds/' + id);
  const stored = async (id) => (await getDoc(at(id))).data();
  await setDoc(at('a'), saved);
  await setDoc(at('b'), saved);
  const note = { mode: 'overPar', before: 15.2, after: 15, value: 18 };
  // one of the batch is gone and one note is wrong: the others are still written
  const refused = await writeNotes('u1', [{ id: 'a', played: note }, { id: 'deleted', played: note }, { id: 'b', played: { handi: 9 } }]);
  assert.deepEqual(refused.sort(), ['b', 'deleted']);
  assert.deepEqual(await stored('a'), { ...saved, played: note });
  assert.deepEqual(await stored('b'), saved);
  assert.equal(await stored('deleted'), undefined);
  assert.deepEqual(await writeNotes('u1', [{ id: 'a', played: { players: 2, scored: 1 } }]), []);
  assert.deepEqual(await stored('a'), { ...saved, played: { players: 2, scored: 1 } });
  assert.deepEqual(await writeNotes('u1', [{ id: 'a', played: null }]), []);
  assert.deepEqual(await stored('a'), saved);
});

const { deletePlayerData } = await import(new URL('../../js/delete-account.js', import.meta.url).href);

// Two players with something in every place the app keeps anything. `zed` deletes the account; `pal` stays.
const WAITING = { zed: 'WAITAAA2', pal: 'WAITBBB2' }; // the codes of their rounds that have not started
async function twoPlayers() {
  await env.clearFirestore();
  await seed(async (db) => {
    const put = (path, data) => setDoc(doc(db, path), data);
    const now = Timestamp.now();
    const block = (who) => ({ par: 72, rating: 71, slope: 120, source: 'community', addedBy: who, addedByName: who.toUpperCase() + ' NAME', addedAt: now });
    const card = (who) => ({ pars: Array(18).fill(4), addedBy: who, addedByName: who.toUpperCase() + ' NAME', addedAt: now });
    const course = (who) => ({ name: 'Club', nameLower: 'club', nameTokens: ['club'], source: 'community', createdBy: who, createdAt: now });
    for (const who of ['zed', 'pal']) {
      const name = who.toUpperCase() + ' NAME';
      const code = who.toUpperCase() + '23456';
      await put('users/' + who, { useCourseRatings: true, useCustomSelection: false, customBestCount: 8, customWindowCount: 20 });
      await put(`users/${who}/rounds/r1`, { score: 90 });
      await put(`users/${who}/myCourses/a`, { starred: true });
      await put(`users/${who}/myRatings/a__white__men`, { rating: 70, slope: 120 });
      await put(`users/${who}/clubs/driver`, { name: 'Driver', notes: '' });
      for (const id of ['lifetime', 'settings', 'privacy']) await put(`users/${who}/game/${id}`, { a: 1 });
      await put(`users/${who}/game/profile`, { name, code });
      await put('friendCodes/' + code, { uid: who, name });
      await put('playerDirectory/' + who, { name, nameLower: name.toLowerCase() });
      await put('sharedStats/' + who, { name, updatedAt: now });
      await put('sharedRounds/' + who, { rounds: [], updatedAt: now });
      await put('roles/' + who, { role: 'adder', name, grantedBy: 'admin1', grantedAt: now });
      for (const date of ['2026-12-01', '2026-12-02']) await put(`dailyScores/${date}_${who}`, { date, uid: who, name, total: 12 });
      await put('courseChecks/a__white__men__' + who, { venueId: 'a', teeId: 'white', set: 'men', uid: who, kind: 'flag', rating: 71, slope: 120, at: now, note: 'by ' + who });
      await put('courses/by-' + who, { ...course(who), card: card(who) });
      await put(`courses/by-${who}/tees/white`, { name: 'White', holes: 18, source: 'community', createdBy: who, createdAt: now, men: block(who), women: block('pal') });
      await put(`courses/by-${who}/tees/white/history/h`, { set: 'men', ...block(who), replacedBy: 'pal', replacedByName: 'PAL NAME', replacedAt: now });
      await put(`courses/by-${who}/tees/white/history/h2`, { set: 'men', ...block('pal'), replacedBy: who, replacedByName: name, replacedAt: now });
      // a nine-hole round set up by each, with the other in it
      await put('gameRounds/g-' + who, { title: `For ${name}'s birthday`, hostUid: who, genVersion: 1, pars: Array(9).fill(4), createdAt: now });
      for (const p of ['zed', 'pal']) {
        await put(`users/${p}/gameRounds/g-${who}`, { hostUid: who });
        await put(`gameRounds/g-${who}/members/${p}`, { name: p.toUpperCase() + ' NAME' });
        await put(`gameRounds/g-${who}/scores/${p}`, { total: 40 });
        await put(`gameRounds/g-${who}/progress/${p}`, { holes: [] });
      }
      // a scorecard of each: the other is player 2, Third is only a name, and the other joined
      const other = who === 'zed' ? 'pal' : 'zed';
      const otherName = other.toUpperCase() + ' NAME';
      await put('scorecards/c-' + who, { ownerUid: who, players: [{ name, uid: who, teeId: 'w' }, { name: 'Third', teeId: 'w' }, { name: otherName, teeId: 'w', save: 'full', handicap: 12.4, mode: 'overPar' }], strokes: Array(54).fill(4), turn: 1, device: 'd' });
      await put(`scorecardCodes/CARD${who.toUpperCase()}`, { cardId: 'c-' + who, ownerUid: who, ownerName: name, players: [name, 'Third', otherName] });
      // a round of each that has not started, which the other joined
      await put(`lobbies/${WAITING[who]}`, { ownerUid: who, ownerName: name, courseName: 'Club', date: '2026-12-01', players: [name], open: [], room: true });
      await put(`lobbies/${WAITING[who]}/people/${other}`, { name: otherName, as: '', look: false, handicap: 12.4, mode: 'overPar' });
      await put(`users/${other}/game/waiting`, { code: WAITING[who] });
      // friends see that both play. Zed scores it and is not named; what Pal may keep of him is in docs/friends-playing-plan.md, section 6
      await put('playing/' + who, { group: 'abcdefghij0123456789', courseName: 'Club', holes: 18, played: 1, toPar: 0, others: 1, lastHoles: [1], lastPars: [4], lastStrokes: [4], asOf: now });
      await put(`users/${who}/game/playing`, { on: true, by: 'sam', round: 'c-sam', at: now });
      await put(`scorecards/c-${who}/people/${other}`, { name: otherName, player: 2 });
      await put(`scorecards/c-${who}/claimed/2`, { uid: other });
      await put(`users/${other}/scorecards/c-${who}`, { ownerUid: who, ownerName: name, courseName: 'Club', date: '2026-12-01', player: 2, joined: true });
    }
    await put('friendships/pal_zed', { users: ['pal', 'zed'], requestedBy: 'zed', status: 'accepted', names: { zed: 'ZED NAME', pal: 'PAL NAME' } });
    await put('dailyStats/2026-12-01', { n: 2, b12: 2 });
  });
}
/** Every document there is, path -> data, looking through all collections the rules know. */
async function everything() {
  const out = new Map();
  await seed(async (db) => {
    const walk = async (path) => {
      for (const d of (await getDocs(collection(db, path))).docs) out.set(d.ref.path, d.data());
    };
    for (const top of ['users', 'friendCodes', 'playerDirectory', 'sharedStats', 'sharedRounds', 'playing', 'roles', 'dailyScores', 'dailyStats', 'courseChecks', 'courses', 'gameRounds', 'scorecards', 'scorecardCodes', 'lobbies', 'friendships']) await walk(top);
    for (const who of ['zed', 'pal']) {
      for (const sub of ['rounds', 'myCourses', 'myRatings', 'clubs', 'game', 'gameRounds', 'scorecards']) await walk(`users/${who}/${sub}`);
      for (const sub of ['tees', 'tees/white/history']) await walk(`courses/by-${who}/${sub}`);
      for (const sub of ['members', 'scores', 'progress']) await walk(`gameRounds/g-${who}/${sub}`);
      for (const sub of ['people', 'claimed']) await walk(`scorecards/c-${who}/${sub}`);
      await walk(`lobbies/${WAITING[who]}/people`);
    }
  });
  return out;
}
const traces = (all) => [...all].filter(([path, data]) => /zed/i.test(path.replace(/by-zed|g-zed/g, '')) || /zed/i.test(JSON.stringify(data).replace(/by-zed|g-zed/g, ''))).map(([path]) => path);

await t('deleting an account leaves nothing with the player\'s name or account number, and everybody else\'s things as they were', async () => {
  await twoPlayers();
  const before = await everything();
  assert.ok(traces(before).length > 40);
  await deletePlayerData(as('zed'), 'zed');
  const after = await everything();
  assert.deepEqual(traces(after), []);
  assert.ok(after.has('playing/pal') && !after.has('playing/zed'));
  await assert.rejects(setDoc(doc(as('sam'), 'playing/zed'), { ...before.get('playing/pal'), asOf: Timestamp.now() }), { code: 'permission-denied' }, 'the scorer cannot bring it back');
  await setDoc(doc(as('sam'), 'playing/pal'), { ...before.get('playing/pal'), asOf: Timestamp.now() });
  // what others need is still there, with only the name changed
  const c = after.get('courses/by-zed');
  assert.deepEqual([c.name, c.createdBy, c.card.addedBy, c.card.addedByName, c.card.pars.length], ['Club', '', '', 'Deleted player', 18]);
  const tee = after.get('courses/by-zed/tees/white');
  assert.deepEqual([tee.men.rating, tee.men.addedByName, tee.women.addedByName], [71, 'Deleted player', 'PAL NAME']);
  assert.equal(after.get('courses/by-zed/tees/white/history/h2').replacedByName, 'Deleted player');
  assert.equal(after.get('courses/by-zed/tees/white/history/h2').addedByName, 'PAL NAME');
  assert.equal(after.get('gameRounds/g-zed').title, 'Nine-hole round');
  assert.equal(after.get('gameRounds/g-zed/scores/pal').total, 40);
  assert.deepEqual(after.get('scorecards/c-pal').players.map((p) => p.name), ['PAL NAME', 'Third', 'Deleted player']);
  assert.deepEqual(after.get('scorecards/c-pal').strokes, before.get('scorecards/c-pal').strokes);
  assert.deepEqual(after.get('scorecardCodes/CARDPAL').players, ['PAL NAME', 'Third', 'Deleted player']);
  assert.ok(!('handicap' in after.get('scorecards/c-pal').players[2]), 'the handicap goes with the name');
  assert.equal(after.has('scorecards/c-zed'), false);
  assert.ok(after.has('lobbies/WAITBBB2') && !after.has('lobbies/WAITBBB2/people/zed') && !after.has('lobbies/WAITAAA2/people/pal'));
  assert.deepEqual(after.get('dailyStats/2026-12-01'), { n: 2, b12: 2 });
  // nothing of the other player's changed or went, except what the two had together
  const together = new Set(['scorecards/c-pal', 'scorecardCodes/CARDPAL', 'users/pal/gameRounds/g-zed', 'users/pal/scorecards/c-zed', 'friendships/pal_zed', 'gameRounds/g-pal/members/zed', 'lobbies/WAITAAA2/people/pal']);
  for (const [path, data] of before) if (!traces(new Map([[path, data]])).length && !together.has(path)) assert.deepEqual(after.get(path), data, path);
});

await t('deleting an account carries on after it was interrupted, at any point', async () => {
  let interrupted = true;
  let stopAt = 0;
  while (interrupted) {
    stopAt++;
    await twoPlayers();
    const db = as('zed');
    let commits = 0;
    const batches = Object.getPrototypeOf(writeBatch(db));
    const { commit } = batches;
    batches.commit = function () {
      return ++commits === stopAt ? Promise.reject(new Error('no signal')) : commit.call(this);
    };
    interrupted = await deletePlayerData(db, 'zed').then(() => false, () => true).finally(() => (batches.commit = commit));
    await deletePlayerData(as('zed'), 'zed');
    assert.deepEqual(traces(await everything()), [], 'after stopping at ' + stopAt);
  }
  assert.ok(stopAt > 8, 'every step was interrupted once');
});

await t('an account with nothing in it can be deleted', async () => {
  await env.clearFirestore();
  await deletePlayerData(as('nobody'), 'nobody');
});

await env.cleanup();
console.log(`\n${passed} data-layer checks passed, ${failures.length} failed.`);
if (failures.length) {
  console.log('\nFailures:\n  - ' + failures.join('\n  - '));
  process.exit(1);
}
process.exit(0);
