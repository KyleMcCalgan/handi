// Firestore adapters for the shared course library (the data model is in js/courses.js and firestore.rules).
//
//   roles/{uid}                                   'admin' | 'adder'
//   courses/{venueId}                             venues
//   courses/{venueId}/tees/{teeId}                tee sets with men / women ratings
//   courses/{venueId}/tees/{teeId}/history/{id}   values an official user replaced
//   courseChecks/{venueId__teeId__set__uid}       confirm / flag
//   users/{uid}/myCourses/{venueId}               starred venues
//   users/{uid}/myRatings/{venue__tee__set}       personal overrides
//
// Venues and tees are read on demand and cached here, because the library can be large: nothing downloads
// the whole collection. Writes are batches, so a round and the course it needs are saved together or not at all.
// Like every Firestore write, a batch resolves only when the server confirms it, so screens should not wait
// on it; the `cache*` helpers below put the result in the cache straight away.

import { getDb } from './firebase.js?v=20261225-18';
import {
  doc,
  collection,
  getDoc,
  getDocFromCache,
  getDocFromServer,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where,
  limit,
  orderBy,
  startAfter,
  writeBatch,
  serverTimestamp,
  deleteField,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { validHoleScores } from './prince.js?v=20261225-18';
import { askAgain } from './connection.js?v=20261225-18';
import { validPutts, validFairways } from './hole-stats.js?v=20261225-18';
import { lostFields } from './lost-balls.js?v=20261225-18';
import { validPlayed } from './played.js?v=20261225-18';
import { cleanName, docId, nameTokens, checkId, myRatingKey, effectiveRating, RATING_SETS, prepareVenue, searchPrepared } from './courses.js?v=20261225-18';

const db = () => getDb();

/* ------------------------------------------------------------------ cache */

const venues = new Map(); // id -> venue | null (null: looked up, does not exist)
const teeLists = new Map(); // venueId -> [tee]
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());

/** Calls `fn` whenever a venue or tee list in the cache changes. Returns an unsubscribe function. */
export function onCoursesChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function resetCourseCache() {
  venues.clear();
  teeLists.clear();
  notify();
}

const byName = (a, b) => String(a.name).localeCompare(String(b.name));
const withId = (d) => ({ id: d.id, ...d.data() });

/** A cached venue, following "merged into" pointers; undefined if it has not been loaded yet. */
export function getVenue(id) {
  let v = venues.get(id);
  for (let hops = 0; v && v.mergedInto && hops < 3; hops++) v = venues.get(v.mergedInto);
  return v || undefined;
}

/** Has this course been looked up (found, or not there)? For a merged one, the course it went into as well. */
export function venueKnown(id) {
  let v = venues.get(id);
  for (let hops = 0; v && v.mergedInto && hops < 3; hops++) v = venues.get(v.mergedInto);
  return v !== undefined;
}

export const getTees = (venueId) => teeLists.get(getVenue(venueId)?.id) || [];
export const getTee = (venueId, teeId) => getTees(venueId).find((t) => t.id === teeId) || null;

/** What a round on these tees is scored with: { set, rating, slope, source } from the player's own table and values, or null. */
export function ratingOn(courseId, teeId, { ratingSet, myRatings }) {
  const tee = getTee(courseId, teeId);
  if (!ratingSet || !tee || tee.holes === 9) return null;
  const venueId = getVenue(courseId)?.id || courseId;
  const found = effectiveRating(tee, ratingSet, myRatings.get(myRatingKey(venueId, teeId, ratingSet)));
  return found && { set: ratingSet, rating: found.rating, slope: found.slope, source: found.source };
}

async function fetchVenue(id) {
  if (venues.has(id)) return venues.get(id);
  const snap = await askAgain(() => getDoc(doc(db(), 'courses', id)));
  const v = snap.exists() ? withId(snap) : null;
  venues.set(id, v);
  return v;
}

/** Loads one venue (following merges). Resolves null if it does not exist. */
export async function loadVenue(id) {
  let v = await fetchVenue(id);
  for (let hops = 0; v && v.mergedInto && hops < 3; hops++) v = await fetchVenue(v.mergedInto);
  return v;
}

export async function loadVenues(ids) {
  await Promise.all([...new Set(ids)].map((id) => loadVenue(id).catch((e) => console.warn('could not load venue', id, e))));
  notify();
}

/** The tee sets of a venue, loaded once and cached. */
export async function loadTees(venueId, { force = false } = {}) {
  const v = await loadVenue(venueId);
  if (!v) return [];
  if (!force && teeLists.has(v.id)) return teeLists.get(v.id);
  const snap = await askAgain(() => getDocs(collection(db(), 'courses', v.id, 'tees')));
  const list = snap.docs.map((d) => ({ ...withId(d), venueId: v.id })).sort(byName);
  teeLists.set(v.id, list);
  notify();
  return list;
}

/* ----------------------------------------------------------------- search */
// The library is searched here in the browser, not by Firestore (which can only match whole-word prefixes).
// One list of every course (name, town, tag) is read once, kept in this tab and in localStorage, and refreshed
// when it is older than INDEX_TTL_MS, so a visit costs one read per course at most twice a day, and usually none.
// When the library grows past a couple of thousand courses, switch this to an incremental refresh
// (courses carrying an `updatedAt`, asking only for what changed) instead of re-reading the lot.

const INDEX_KEY = 'handi.venueIndex.v1';
const INDEX_TTL_MS = 12 * 60 * 60 * 1000;
let indexRows = null; // [{ id, name, town, country, source, createdBy, mergedInto }]
let indexAt = 0;
let indexPrepared = null;
let indexLoading = null;

const indexRow = (v) => ({
  id: v.id,
  name: v.name,
  nameLower: v.nameLower,
  town: v.town || '',
  country: v.country || '',
  source: v.source || 'community',
  createdBy: v.createdBy || '',
  ...(v.mergedInto ? { mergedInto: v.mergedInto } : {}),
});

function readStoredIndex() {
  try {
    const raw = JSON.parse(localStorage.getItem(INDEX_KEY) || 'null');
    if (raw && Array.isArray(raw.rows) && Number.isFinite(raw.at)) return raw;
  } catch {
    /* no storage, or damaged: fetch it again */
  }
  return null;
}

function storeIndex() {
  try {
    localStorage.setItem(INDEX_KEY, JSON.stringify({ at: indexAt, rows: indexRows }));
  } catch {
    /* storage full or blocked: the in-memory copy still works */
  }
}

async function fetchIndex() {
  const snap = await getDocs(collection(db(), 'courses'));
  indexRows = snap.docs.map((d) => indexRow(withId(d)));
  indexAt = Date.now();
  indexPrepared = null;
  storeIndex();
}

/** Makes sure the course list is loaded (from this tab, then storage, then Firestore). `force` re-reads it. */
export async function loadVenueIndex({ force = false } = {}) {
  if (!indexRows) {
    const stored = readStoredIndex();
    if (stored) {
      indexRows = stored.rows;
      indexAt = stored.at;
      indexPrepared = null;
    }
  }
  const stale = !indexRows || force || Date.now() - indexAt > INDEX_TTL_MS;
  if (!stale) return indexRows;
  if (!indexLoading) {
    indexLoading = fetchIndex().finally(() => {
      indexLoading = null;
    });
  }
  try {
    await indexLoading;
  } catch (error) {
    if (!indexRows) throw error; // nothing cached to fall back on
    console.warn('could not refresh the course list, using the saved one', error);
  }
  return indexRows;
}

/** Courses are kept in the list as they are added, renamed, retagged or merged, so it never lags behind you. */
function patchIndex(v) {
  if (!indexRows || !v || !v.id) return;
  const row = indexRow({ ...(indexRows.find((r) => r.id === v.id) || {}), ...v });
  indexRows = [...indexRows.filter((r) => r.id !== v.id), row];
  indexPrepared = null;
  storeIndex();
}

/**
 * Finds courses by what was typed (see searchPrepared in js/courses.js): anywhere in a word, in the town, with
 * a slip or two, or by a short form. Resolves best first; `mine` is a Set of venue ids to put forward.
 */
export async function searchVenues(text, { mine = new Set(), uid = '', limit = 40 } = {}) {
  const rows = await loadVenueIndex();
  if (!indexPrepared) indexPrepared = rows.map(prepareVenue);
  return searchPrepared(indexPrepared, text, { mine, uid, limit });
}

/** Every course in the list, A to Z, with merged duplicates left out (for browsing and filters). */
export async function allVenues() {
  const rows = await loadVenueIndex();
  return rows.filter((r) => !r.mergedInto).sort(byName);
}

/* --------------------------------------------------------- cache updating */

export function cacheVenue(v) {
  venues.set(v.id, v);
  patchIndex(v);
  notify();
}

export function cacheTee(venueId, tee) {
  const list = teeLists.get(venueId) || [];
  teeLists.set(venueId, [...list.filter((t) => t.id !== tee.id), { ...tee, venueId }].sort(byName));
  notify();
}

/** Puts a freshly written rating into the cached tee, with a local timestamp (the server's arrives later). */
export function cacheBlock(venueId, teeId, set, block) {
  const tee = getTee(venueId, teeId);
  if (tee) cacheTee(venueId, { ...tee, [set]: { ...block, addedAt: Date.now() } });
}

/* ------------------------------------------------------------ documents */

const venueRef = (id) => doc(db(), 'courses', id);
const teeRef = (venueId, teeId) => doc(db(), 'courses', venueId, 'tees', teeId);
const roundRef = (uid, id) => doc(db(), 'users', uid, 'rounds', id);
const starRef = (uid, venueId) => doc(db(), 'users', uid, 'myCourses', venueId);
const myRatingRef = (uid, key) => doc(db(), 'users', uid, 'myRatings', key);

const num = (v) => Number(v);

/** The fields of a new venue document. `source` must be one the writer's role allows (the rules check). */
export function venueData({ name, town = '', country = '', source = 'community' }, uid) {
  const clean = cleanName(name).slice(0, 80);
  const d = {
    name: clean,
    nameLower: clean.toLowerCase(),
    nameTokens: nameTokens(clean),
    source,
    createdBy: uid,
    createdAt: serverTimestamp(),
  };
  if (cleanName(town)) d.town = cleanName(town).slice(0, 60);
  if (cleanName(country)) d.country = cleanName(country).slice(0, 40);
  return d;
}

/** One shared rating, stamped with who wrote it and when. */
export function blockData({ par, rating, slope }, { source, uid, name, sourceUrl = '' }) {
  const b = {
    par: num(par),
    rating: num(rating),
    slope: num(slope),
    source,
    addedBy: uid,
    addedByName: String(name || '').slice(0, 40),
    addedAt: serverTimestamp(),
  };
  if (sourceUrl) b.sourceUrl = String(sourceUrl).slice(0, 300);
  return b;
}

export function teeData({ name, holes = 18, source = 'community', blocks = {} }, uid, who) {
  const d = {
    name: cleanName(name).slice(0, 30),
    holes: Number(holes) === 9 ? 9 : 18,
    source,
    createdBy: uid,
    createdAt: serverTimestamp(),
  };
  for (const set of RATING_SETS) if (blocks[set]) d[set] = blockData(blocks[set], { source, uid, name: who, sourceUrl: blocks[set].sourceUrl });
  return d;
}

/** The previous value of a rating, saved before an official user replaces it. */
function historyData(set, previous, uid, who) {
  const h = {
    set,
    par: previous.par ?? 0,
    rating: previous.rating,
    slope: previous.slope,
    source: previous.source,
    addedBy: previous.addedBy || '',
    addedByName: previous.addedByName || '',
    replacedBy: uid,
    replacedByName: String(who || '').slice(0, 40),
    replacedAt: serverTimestamp(),
  };
  if (previous.addedAt && typeof previous.addedAt.toMillis === 'function') h.addedAt = previous.addedAt; // a local, not yet confirmed, value has no server time
  if (previous.sourceUrl) h.sourceUrl = previous.sourceUrl;
  if (!h.par) delete h.par;
  return h;
}

/** The document of one round. */
export const roundData = (r) => {
  const d = {
    date: r.date,
    courseId: r.courseId,
    teeId: r.teeId,
    courseName: String(r.courseName).slice(0, 80),
    teeName: String(r.teeName).slice(0, 30),
    holes: r.holes === 9 ? 9 : 18,
    ratingSet: r.ratingSet,
    score: r.score,
    par: r.par,
    qualifying: r.qualifying,
    notes: r.notes,
  };
  if (d.holes === 18 && validHoleScores(r.holeScores)) d.holeScores = r.holeScores;
  if (d.holes === 18 && validPutts(r.putts)) d.putts = r.putts;
  if (d.holes === 18 && validFairways(r.fairways)) d.fairways = r.fairways;
  Object.assign(d, lostFields({ holes: d.holes, lost: r.lost, lostTotal: r.lostTotal }));
  if (Number.isFinite(r.rating) && Number.isFinite(r.slope) && r.ratingSource) {
    d.rating = r.rating;
    d.slope = r.slope;
    d.ratingSource = r.ratingSource;
  }
  if (r.scorecardId) d.scorecardId = r.scorecardId;
  if (validPlayed(r.played)) d.played = r.played; // what the badges need (js/played.js)
  return d;
};

/* -------------------------------------------------------------- the round */

/**
 * Saves a round together with everything it needs, in one batch:
 *   round     the round document fields (see roundData)
 *   newVenue  { id, name, town?, country?, source }                      create this venue
 *   newTee    { venueId, id, name, holes, source, blocks: { men?, women? } }   create this tee set
 *   share     { venueId, teeId, set, values, source, previous?, sourceUrl? }   fill (or, if official, replace) a shared rating
 *   mine      { venueId, teeId, set, rating, slope }                    keep a personal rating for yourself
 * Cancelling the round sheet never reaches this function, so nothing is written for a round that is not saved.
 */
export function saveRoundBundle(uid, who, bundle) {
  const batch = writeBatch(db());
  if (bundle.newVenue) batch.set(venueRef(bundle.newVenue.id), venueData(bundle.newVenue, uid));
  if (bundle.newTee) {
    const t = bundle.newTee;
    batch.set(teeRef(t.venueId, t.id), teeData(t, uid, who));
  }
  if (bundle.share) {
    const s = bundle.share;
    batch.update(teeRef(s.venueId, s.teeId), { [s.set]: blockData(s.values, { source: s.source, uid, name: who, sourceUrl: s.sourceUrl }) });
    if (s.previous) batch.set(doc(collection(teeRef(s.venueId, s.teeId), 'history')), historyData(s.set, s.previous, uid, who));
  }
  if (bundle.mine) {
    const m = bundle.mine;
    batch.set(myRatingRef(uid, myRatingKey(m.venueId, m.teeId, m.set)), { rating: num(m.rating), slope: num(m.slope) });
  }
  batch.set(roundRef(uid, bundle.round.id), roundData(bundle.round));
  return batch.commit();
}

/** Adds a brand-new venue, with its first tee set, in one batch (from the library). */
export function createVenue(uid, who, { venue, tee }) {
  const batch = writeBatch(db());
  batch.set(venueRef(venue.id), venueData(venue, uid));
  if (tee) batch.set(teeRef(venue.id, tee.id), teeData(tee, uid, who));
  return batch.commit();
}

/** Adds a tee set to an existing venue (from the library). */
export function addTee(uid, who, venueId, tee) {
  const batch = writeBatch(db());
  batch.set(teeRef(venueId, tee.id), teeData(tee, uid, who));
  return batch.commit();
}

/** Fills or replaces a shared rating; an official replacement keeps the old value in history. */
export function setSharedRating(uid, who, { venueId, teeId, set, values, source, previous, sourceUrl }) {
  const batch = writeBatch(db());
  batch.update(teeRef(venueId, teeId), { [set]: blockData(values, { source, uid, name: who, sourceUrl }) });
  if (previous) batch.set(doc(collection(teeRef(venueId, teeId), 'history')), historyData(set, previous, uid, who));
  return batch.commit();
}

export const saveMyRating = (uid, venueId, teeId, set, { rating, slope }) =>
  setDoc(myRatingRef(uid, myRatingKey(venueId, teeId, set)), { rating: num(rating), slope: num(slope) });

export const clearMyRating = (uid, venueId, teeId, set) => deleteDoc(myRatingRef(uid, myRatingKey(venueId, teeId, set)));

export const setStar = (uid, venueId, on) => (on ? setDoc(starRef(uid, venueId), { starred: true }, { merge: true }) : deleteDoc(starRef(uid, venueId)));

/** Updates the snapshot on some of the player's own rounds (used after changing a rating). */
export async function updateRoundSnapshots(uid, updates) {
  for (let i = 0; i < updates.length; i += 400) {
    const batch = writeBatch(db());
    updates.slice(i, i + 400).forEach((u) =>
      batch.update(roundRef(uid, u.id), {
        rating: u.rating,
        slope: u.slope,
        ratingSource: u.ratingSource,
        ...(u.ratingSet ? { ratingSet: u.ratingSet } : {}),
      }),
    );
    await batch.commit();
  }
}

/* --------------------------------------------------------- checks, history */

export function submitCheck(uid, { venueId, teeId, set, kind, rating, slope, note = '' }) {
  const d = { venueId, teeId, set, uid, kind, rating: num(rating), slope: num(slope), at: serverTimestamp() };
  if (note) d.note = String(note).slice(0, 200);
  return setDoc(doc(db(), 'courseChecks', checkId(venueId, teeId, set, uid)), d);
}

export const removeCheck = (uid, venueId, teeId, set) => deleteDoc(doc(db(), 'courseChecks', checkId(venueId, teeId, set, uid)));

export async function loadChecks(venueId, teeId) {
  const snap = await getDocs(query(collection(db(), 'courseChecks'), where('venueId', '==', venueId), where('teeId', '==', teeId)));
  return snap.docs.map(withId);
}

export async function loadHistory(venueId, teeId) {
  const snap = await getDocs(collection(teeRef(venueId, teeId), 'history'));
  return snap.docs
    .map(withId)
    .sort((a, b) => (b.replacedAt?.toMillis?.() || 0) - (a.replacedAt?.toMillis?.() || 0));
}

/**
 * Writes a backup import (see buildImportPlan in js/app.js): venues and tee sets that are missing, ratings that
 * the library does not have yet (tagged Community), the player's own ratings and their rounds. Batches are kept
 * small and venue-by-venue, because the rules look up a few documents for each venue written.
 */
export async function writeImport(uid, who, plan) {
  let batch = writeBatch(db());
  let ops = 0;
  let venuesInBatch = 0;
  const flush = async () => {
    if (ops) await batch.commit();
    batch = writeBatch(db());
    ops = 0;
    venuesInBatch = 0;
  };
  for (const g of plan.groups) {
    const need = (g.newVenue ? 1 : 0) + g.newTees.size + g.fills.size;
    if (ops + need > 400 || venuesInBatch >= 8) await flush();
    venuesInBatch++;
    if (g.newVenue) {
      batch.set(venueRef(g.venueId), venueData({ name: g.name, source: 'community' }, uid));
      ops++;
    }
    for (const t of g.newTees.values()) {
      batch.set(teeRef(g.venueId, t.id), teeData({ name: t.name, holes: t.holes, source: 'community', blocks: t.blocks }, uid, who));
      ops++;
    }
    for (const f of g.fills.values()) {
      batch.update(teeRef(g.venueId, f.teeId), { [f.set]: blockData(f.values, { source: 'community', uid, name: who }) });
      ops++;
    }
    for (const [key, v] of g.myRatings) {
      batch.set(myRatingRef(uid, key), { rating: num(v.rating), slope: num(v.slope) });
      ops++;
    }
    for (const r of g.rounds) {
      if (ops >= 450) await flush();
      batch.set(roundRef(uid, r.id), roundData(r));
      ops++;
    }
  }
  await flush();
}

/* --------------------------------------------------------------- scorecard */

/** Writes a venue's par and stroke index per hole (see canEditCard for who may), and caches it straight away. */
export function saveCard(uid, who, venueId, { pars, strokeIndex }) {
  const card = { pars, ...(strokeIndex ? { strokeIndex } : {}), addedBy: uid, addedByName: String(who || '').slice(0, 40), addedAt: serverTimestamp() };
  const batch = writeBatch(db());
  batch.update(venueRef(venueId), { card });
  const done = batch.commit();
  return done.then(() => {
    const v = venues.get(venueId);
    if (v) cacheVenue({ ...v, card: { ...card, addedAt: Date.now() } });
  });
}

/**
 * Applies a scorecard file (see js/scorecard-import.js): hole scores on your own rounds first, then the card of
 * each course that has none. Returns the names of courses whose card could not be saved.
 */
export async function writeScorecards(uid, who, { updates, cards }) {
  for (let i = 0; i < updates.length; i += 400) {
    const batch = writeBatch(db());
    updates.slice(i, i + 400).forEach((u) => batch.update(roundRef(uid, u.id), { holeScores: u.holeScores, par: u.par }));
    await batch.commit();
  }
  const failed = [];
  for (const c of cards) {
    try {
      venues.delete(c.courseId);
      const v = await loadVenue(c.courseId);
      if (!v) continue;
      const have = v.card;
      if (have && (have.strokeIndex || !c.strokeIndex)) continue; // already there
      await saveCard(uid, who, v.id, { pars: have ? have.pars : c.pars, strokeIndex: c.strokeIndex });
    } catch (e) {
      console.warn('could not save the scorecard of', c.course, e);
      failed.push(c.course);
    }
  }
  notify();
  return failed;
}

/* ------------------------------------------------------------------ roles */

/** 'admin', 'adder' or 'none' for this user. A failed read means 'none': the rules decide what is allowed anyway. */
const roleIn = (snap) => {
  const role = snap.exists() ? snap.data().role : null;
  return role === 'admin' || role === 'adder' ? role : 'none';
};

/**
 * Calls `found` with the role saved on this device, if there is one, then with the server's answer. Opening the app
 * waits for a role, and with a weak signal the server can take many seconds to answer or give up.
 * `wanted`: whether this player is still signed in.
 */
export async function watchMyRole(uid, found, wanted) {
  const ref = doc(db(), 'roles', uid);
  let known = false;
  try {
    found(roleIn(await getDocFromCache(ref)));
    known = true;
  } catch {
    /* never read on this device: wait for the server */
  }
  try {
    found(roleIn(await askAgain(() => getDocFromServer(ref), wanted)));
  } catch (e) {
    console.warn('could not check your course role', e);
    if (!known) found('none');
  }
}

export async function listAdders() {
  const snap = await getDocs(collection(db(), 'roles'));
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() })).filter((r) => r.role === 'adder').sort(byName);
}

export const grantAdder = (adminUid, { uid, name }) =>
  setDoc(doc(db(), 'roles', uid), { role: 'adder', name: String(name || '').slice(0, 40), grantedBy: adminUid, grantedAt: serverTimestamp() });

export const revokeAdder = (uid) => deleteDoc(doc(db(), 'roles', uid));

/* ------------------------------------------------------------------ admin */

/** Renames a venue (its id, and so every round that points at it, stays the same). */
export function renameVenue(id, name) {
  const clean = cleanName(name).slice(0, 80);
  const batch = writeBatch(db());
  batch.update(venueRef(id), { name: clean, nameLower: clean.toLowerCase(), nameTokens: nameTokens(clean) });
  return batch.commit();
}

export const setVenueSource = (id, source) => writeBatch(db()).update(venueRef(id), { source }).commit();

/** Admin: changes a course's name, town, country and tag in one write. Its id, and every round pointing at it, stays. */
export function updateVenue(id, { name, town = '', country = '', source }) {
  const clean = cleanName(name).slice(0, 80);
  const fields = { name: clean, nameLower: clean.toLowerCase(), nameTokens: nameTokens(clean), source };
  fields.town = cleanName(town) ? cleanName(town).slice(0, 60) : deleteField();
  fields.country = cleanName(country) ? cleanName(country).slice(0, 40) : deleteField();
  return writeBatch(db()).update(venueRef(id), fields).commit();
}

/** Admin: changes a tee set's name, tag and whether it is a 9 or an 18 hole set (its id stays the same). */
export function updateTee(venueId, teeId, { name, holes, source }) {
  return writeBatch(db())
    .update(teeRef(venueId, teeId), { name: cleanName(name).slice(0, 30), holes: Number(holes) === 9 ? 9 : 18, source })
    .commit();
}

/**
 * Merges a duplicate venue into another: its tee sets and ratings are copied across (anything the surviving
 * venue already has wins), and the duplicate is marked `mergedInto` so every round pointing at it still resolves.
 */
export async function mergeVenue(fromId, intoId) {
  if (fromId === intoId) throw new Error('Choose two different courses.');
  const [from, into] = await Promise.all([fetchVenue(fromId), fetchVenue(intoId)]);
  if (!from || !into) throw new Error('One of those courses no longer exists.');
  if (into.mergedInto) throw new Error('The course you are merging into has itself been merged. Choose the surviving one.');
  const fromTees = (await getDocs(collection(db(), 'courses', fromId, 'tees'))).docs.map(withId);
  const intoTees = new Map((await getDocs(collection(db(), 'courses', intoId, 'tees'))).docs.map((d) => [d.id, withId(d)]));
  const batch = writeBatch(db());
  for (const tee of fromTees) {
    const have = intoTees.get(tee.id);
    if (!have) {
      const { id, ...rest } = tee;
      batch.set(teeRef(intoId, id), rest);
    } else {
      const fill = {};
      for (const set of RATING_SETS) if (tee[set] && !have[set]) fill[set] = tee[set];
      if (Object.keys(fill).length) batch.update(teeRef(intoId, tee.id), fill);
    }
  }
  batch.update(venueRef(fromId), { mergedInto: intoId });
  if (from.card && !into.card) batch.update(venueRef(intoId), { card: from.card });
  await batch.commit();
  venues.delete(fromId);
  patchIndex({ ...(from || {}), id: fromId, mergedInto: intoId });
  teeLists.delete(fromId);
  teeLists.delete(intoId);
  venues.delete(intoId);
  await loadVenue(intoId);
  notify();
}

/**
 * One page of the whole library in A-Z order, optionally narrowed by source ('official' | 'community' | 'ai') or to
 * the player's own additions ('me'). Pass the `last` of the previous page as `after` to get the next one.
 * (The narrowed lists need the indexes in firestore.indexes.json.)
 * Returns { items, hasNext, last }.
 */
export async function browseVenues({ filter = 'all', uid = '', after = null, size = 20 } = {}) {
  const parts = [];
  if (filter === 'official' || filter === 'community' || filter === 'ai') parts.push(where('source', '==', filter));
  else if (filter === 'me') parts.push(where('createdBy', '==', uid));
  parts.push(orderBy('nameLower'));
  if (after) parts.push(startAfter(after));
  parts.push(limit(size + 1));
  const snap = await getDocs(query(collection(db(), 'courses'), ...parts));
  const shown = snap.docs.slice(0, size);
  const items = shown.map(withId);
  items.forEach((v) => venues.set(v.id, v));
  return { items: items.filter((v) => !v.mergedInto), hasNext: snap.docs.length > size, last: shown[shown.length - 1] || null };
}

/**
 * Approves every AI-found rating on a course as official: each value is rewritten (same numbers) with the
 * 'official' tag and the approver's name, and the AI-found version is kept in the history. An admin also
 * retags the course itself. Returns how many ratings were approved.
 */
export async function approveVenue(uid, who, venueId, { retagVenue = false } = {}) {
  const tees = await loadTees(venueId, { force: true });
  const v = await loadVenue(venueId);
  const batch = writeBatch(db());
  let approved = 0;
  for (const tee of tees) {
    for (const set of RATING_SETS) {
      const b = tee[set];
      if (!b || b.source !== 'ai') continue;
      batch.update(teeRef(v.id, tee.id), { [set]: blockData(b, { source: 'official', uid, name: who, sourceUrl: b.sourceUrl }) });
      batch.set(doc(collection(teeRef(v.id, tee.id), 'history')), historyData(set, b, uid, who));
      approved++;
    }
  }
  if (retagVenue && v.source === 'ai') batch.update(venueRef(v.id), { source: 'official' });
  if (approved || (retagVenue && v.source === 'ai')) await batch.commit();
  await loadTees(venueId, { force: true });
  if (retagVenue && v.source === 'ai') cacheVenue({ ...v, source: 'official' });
  return approved;
}

export async function listFlags() {
  const snap = await getDocs(query(collection(db(), 'courseChecks'), where('kind', '==', 'flag'), limit(50)));
  return snap.docs.map(withId);
}

export const dismissCheck = (id) => deleteDoc(doc(db(), 'courseChecks', id));

/**
 * Plans an import from rows like
 *   { name, town?, country?, tees: [{ name, holes?, men?: {par, rating, slope, sourceUrl?}, women?: {...} }] }
 * by looking at what already exists, so the preview can say what will and will not be written.
 * Existing venues, tee sets and ratings are never overwritten; the import only adds what is missing.
 */
export async function planLibraryImport(rows, source = 'official') {
  const plan = { source, venues: [], newVenues: 0, newTees: 0, newRatings: 0, skippedRatings: 0 };
  for (const row of rows) {
    const id = row.id || docId(row.name);
    const existing = await loadVenue(id);
    const teesHave = existing ? new Map((await loadTees(existing.id, { force: true })).map((t) => [t.id, t])) : new Map();
    const entry = { id: existing ? existing.id : id, row, venueExists: Boolean(existing), tees: [] };
    if (!existing) plan.newVenues++;
    for (const t of row.tees || []) {
      const tid = docId(t.name);
      const have = teesHave.get(tid);
      const item = { id: tid, tee: t, teeExists: Boolean(have), sets: [] };
      if (!have) plan.newTees++;
      for (const set of RATING_SETS) {
        if (!t[set]) continue;
        if (have && have[set]) plan.skippedRatings++;
        else {
          item.sets.push(set);
          plan.newRatings++;
        }
      }
      if (!have || item.sets.length) entry.tees.push(item);
    }
    if (!existing || entry.tees.length) plan.venues.push(entry);
  }
  return plan;
}

/** Writes an import plan as official data. Small batches, because the rules look up a few documents per write. */
export async function runLibraryImport(uid, who, plan) {
  const GROUP = 8;
  for (let i = 0; i < plan.venues.length; i += GROUP) {
    const batch = writeBatch(db());
    for (const entry of plan.venues.slice(i, i + GROUP)) {
      if (!entry.venueExists) {
        batch.set(venueRef(entry.id), venueData({ name: entry.row.name, town: entry.row.town, country: entry.row.country, source: plan.source }, uid));
      }
      for (const item of entry.tees) {
        if (!item.teeExists) {
          const blocks = {};
          for (const set of item.sets) blocks[set] = item.tee[set];
          batch.set(teeRef(entry.id, item.id), teeData({ name: item.tee.name, holes: item.tee.holes || 18, source: plan.source, blocks }, uid, who));
        } else {
          const fill = {};
          for (const set of item.sets) fill[set] = blockData(item.tee[set], { source: plan.source, uid, name: who, sourceUrl: item.tee[set].sourceUrl });
          batch.update(teeRef(entry.id, item.id), fill);
        }
      }
    }
    await batch.commit();
  }
  resetCourseCache();
  indexAt = 0; // the course list is out of date now; read it again at the next search
}
