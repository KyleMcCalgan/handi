/**
 * Firebase data layer: authentication plus the Firestore reads and writes for a player's own data.
 * The shared course library has its own adapter (js/course-data.js); the game and friends have theirs
 * (js/game-firebase.js). Both reach Firestore through getDb() below.
 *
 * Data model
 *   users/{uid}                        one user's settings (including their rating set, men's or women's)
 *   users/{uid}/rounds/{roundId}       one user's rounds: a venue and tee set, plus a snapshot of the
 *                                      rating the round was scored with
 *   users/{uid}/myCourses/{venueId}    venues the user has starred
 *   users/{uid}/myRatings/{id}         the user's own rating/slope for a tee set, overriding the shared one
 *   users/{uid}/clubs/{clubId}         the user's yardage book: one club and its distances, in metres
 *   scorecards/{id}                    scorecards of live rounds: see js/live.js and js/scorecards-firebase.js, which
 *                                      also describes users/{uid}/scorecards and scorecardCodes
 *   courses/...  roles/...             the shared library and roles: see js/course-data.js and js/courses.js
 */
import { firebaseConfig } from './firebase-config.js?v=20261223-10';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  browserPopupRedirectResolver,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  updatePassword,
  deleteUser,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  collection,
  getDoc,
  getDocs,
  query,
  where,
  onSnapshot,
  writeBatch,
  deleteDoc,
  setDoc,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

/* ---------------------------------------------------------------- setup */

const REQUIRED_KEYS = ['apiKey', 'authDomain', 'projectId', 'appId'];

/** False until js/firebase-config.js has been filled in. */
export const configured = REQUIRED_KEYS.every(
  (key) => firebaseConfig[key] && !String(firebaseConfig[key]).startsWith('PASTE_'),
);

// Firebase says who is signed in only after asking the network, and on a phone also after loading the Google pop-up
// helper. With no signal both fail at once, but a weak signal can hold them for minutes. So when somebody was signed
// in here last time, the helper is left until it is needed and the account check gets START_WAIT_MS; if that runs out,
// Firebase carries on with the account saved on this device.
const SIGNED_IN_KEY = 'handi.signedIn';
const START_WAIT_MS = 4000;

function wasSignedIn() {
  try {
    return localStorage.getItem(SIGNED_IN_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberSignedIn(on) {
  try {
    if (on) localStorage.setItem(SIGNED_IN_KEY, '1');
    else localStorage.removeItem(SIGNED_IN_KEY);
  } catch {
    /* no storage: the normal start is used */
  }
}

function startAuth(app) {
  if (!wasSignedIn()) {
    const normal = getAuth(app);
    onAuthStateChanged(normal, (user) => rememberSignedIn(Boolean(user)));
    return normal;
  }
  const quick = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] });
  const realFetch = window.fetch;
  window.fetch = (input, init) =>
    realFetch(input, /identitytoolkit|securetoken/.test(String(input)) ? { ...init, signal: AbortSignal.timeout(START_WAIT_MS) } : init);
  quick.authStateReady().finally(() => (window.fetch = realFetch));
  onAuthStateChanged(quick, (user) => {
    rememberSignedIn(Boolean(user));
    // The sign-in screen needs the helper loaded before Google is tapped, or Safari blocks the pop-up: start afresh.
    if (!user) setTimeout(() => window.location.reload());
  });
  return quick;
}

let auth = null;
let db = null;

if (configured) {
  const app = initializeApp(firebaseConfig);
  auth = startAuth(app);
  try {
    // Keeps data on the device so the app opens instantly and works offline.
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch (error) {
    console.warn('Offline cache unavailable, using in-memory cache', error);
    db = getFirestore(app);
  }
}

/** The Firestore instance, for the game's own data layer (js/game-firebase.js). */
export const getDb = () => db;

/* ----------------------------------------------------------------- auth */

export const onUser = (callback) => onAuthStateChanged(auth, callback);
export const signInWithGoogle = () => signInWithPopup(auth, new GoogleAuthProvider(), browserPopupRedirectResolver);
export const signInWithEmail = (email, password) => signInWithEmailAndPassword(auth, email, password);
export const createAccount = (email, password) => createUserWithEmailAndPassword(auth, email, password);
export const sendReset = (email) => sendPasswordResetEmail(auth, email);
export const logOut = () => signOut(auth);

/* -------------------------------------------------------------- account */

/** Who is signed in and how: { uid, email, hasPassword, hasGoogle }, or null. */
export function accountInfo() {
  const user = auth && auth.currentUser;
  if (!user) return null;
  const ids = (user.providerData || []).map((p) => p.providerId);
  return {
    uid: user.uid,
    email: user.email || '',
    hasPassword: ids.includes('password'),
    hasGoogle: ids.includes('google.com'),
  };
}

/**
 * Proves it is really the account owner (Firebase asks for this before changing a password or
 * deleting an account). Password accounts re-enter the password; Google accounts get the popup.
 */
export async function reauthenticate(password) {
  const user = auth.currentUser;
  if (!user) throw Object.assign(new Error('You are signed out.'), { code: 'auth/no-current-user' });
  const info = accountInfo();
  if (info.hasPassword) {
    if (!password) throw Object.assign(new Error('Enter your password.'), { code: 'auth/missing-password' });
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  } else {
    await reauthenticateWithPopup(user, new GoogleAuthProvider(), browserPopupRedirectResolver);
  }
}

export async function changePassword(currentPassword, newPassword) {
  await reauthenticate(currentPassword);
  await updatePassword(auth.currentUser, newPassword);
}

async function deleteAll(refs) {
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db);
    refs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

/**
 * Deletes everything the signed-in user owns, then the account itself. Call reauthenticate()
 * first so a "needs recent sign-in" failure happens before any data is touched.
 *
 * Left behind on purpose: courses and ratings this user added (other people's rounds point at them), and
 * Daily results, which are create-only. Once the friendships are gone nobody can read those results.
 */
export async function deleteAccount() {
  const user = auth.currentUser;
  if (!user) throw Object.assign(new Error('You are signed out.'), { code: 'auth/no-current-user' });
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You need to be online to delete your account.');
  }
  const uid = user.uid;

  // If this read fails, stop before deleting anything; otherwise a friend code
  // could be left behind pointing at a deleted account.
  const profile = await getDoc(doc(db, 'users', uid, 'game', 'profile'));
  const code = profile.exists() ? profile.data().code || null : null;

  const refs = [];
  for (const name of ['rounds', 'myCourses', 'myRatings', 'clubs', 'game']) {
    const snap = await getDocs(collection(db, 'users', uid, name));
    snap.docs.forEach((d) => refs.push(d.ref));
  }
  const checks = await getDocs(query(collection(db, 'courseChecks'), where('uid', '==', uid)));
  checks.docs.forEach((d) => refs.push(d.ref));
  const scorecards = await getDocs(query(collection(db, 'scorecards'), where('ownerUid', '==', uid)));
  const codes = await getDocs(query(collection(db, 'scorecardCodes'), where('ownerUid', '==', uid)));
  codes.docs.forEach((d) => refs.push(d.ref));
  // Each card goes in a batch of its own with everybody's way in to it, because the rules look at the card for each of
  // those and may only look at so many documents in one batch.
  const cards = [];
  for (const { id, ref } of scorecards.docs) {
    const people = await getDocs(collection(ref, 'people'));
    const claimed = await getDocs(collection(ref, 'claimed'));
    const uids = new Set([...people.docs.map((d) => d.id), ...claimed.docs.map((d) => d.data().uid)]);
    cards.push([...[...uids].map((who) => doc(db, 'users', who, 'scorecards', id)), ...people.docs.map((d) => d.ref), ...claimed.docs.map((d) => d.ref), ref]);
  }
  // Other people's cards keep this player's name and scores as plain text.
  const joined = await getDocs(collection(db, 'users', uid, 'scorecards'));
  for (const { id, ref, data } of joined.docs.map((d) => ({ id: d.id, ref: d.ref, data: d.data() }))) {
    cards.push([ref, doc(db, 'scorecards', id, 'people', uid), ...(data.player ? [doc(db, 'scorecards', id, 'claimed', String(data.player))] : [])]);
  }
  const friendships = await getDocs(query(collection(db, 'friendships'), where('users', 'array-contains', uid)));
  friendships.docs.forEach((d) => refs.push(d.ref));
  // Remove this player's round data before their invitation, which grants
  // access to the private progress and shared score documents.
  const roundInvites = await getDocs(collection(db, 'users', uid, 'gameRounds'));
  for (const invitation of roundInvites.docs) {
    refs.push(doc(db, 'gameRounds', invitation.id, 'progress', uid));
    refs.push(doc(db, 'gameRounds', invitation.id, 'scores', uid));
    refs.push(doc(db, 'gameRounds', invitation.id, 'members', uid));
  }
  roundInvites.docs.forEach((d) => refs.push(d.ref));
  if (code) refs.push(doc(db, 'friendCodes', code));
  refs.push(doc(db, 'playerDirectory', uid), doc(db, 'sharedStats', uid), doc(db, 'sharedRounds', uid), doc(db, 'roles', uid), doc(db, 'users', uid));

  for (const card of cards) await deleteAll(card);
  await deleteAll(refs);
  await deleteUser(user);
}

const ERROR_MESSAGES = {
  'auth/invalid-credential': 'That email and password do not match an account.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/missing-password': 'Enter your password.',
  'auth/email-already-in-use': 'An account with that email already exists. Try signing in instead.',
  'auth/weak-password': 'Choose a password of at least 6 characters.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/too-many-requests': 'Too many attempts. Wait a moment and try again.',
  'auth/popup-closed-by-user': 'Sign-in was cancelled.',
  'auth/cancelled-popup-request': 'Sign-in was cancelled.',
  'auth/popup-blocked': 'Your browser blocked the sign-in popup. Allow popups for this site and try again.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
  'auth/unauthorized-domain':
    'This site address is not authorised in Firebase (Authentication → Settings → Authorized domains).',
  'auth/operation-not-allowed': 'This sign-in method is not enabled in Firebase yet.',
  'auth/wrong-password': 'That password is not correct.',
  'auth/requires-recent-login': 'For your security, please sign in again and then retry.',
  'auth/user-mismatch': 'That does not match the account you are signed in with.',
  'auth/no-current-user': 'You are signed out. Sign in again and retry.',
  'permission-denied':
    'Permission denied. The Firestore security rules may not be published yet (see the README).',
};

/** Turns a Firebase error into a message a person can act on. */
export const describeError = (error) =>
  ERROR_MESSAGES[error?.code] || error?.message || 'Something went wrong. Please try again.';

/* ------------------------------------------------------------ documents */

const roundRef = (uid, id) => doc(db, 'users', uid, 'rounds', id);
const settingsRef = (uid) => doc(db, 'users', uid);

const settingsDoc = (settings) => {
  const d = {
    useCourseRatings: settings.useCourseRatings,
    useCustomSelection: settings.useCustomSelection,
    customBestCount: settings.customBestCount,
    customWindowCount: settings.customWindowCount,
  };
  if (settings.ratingSet === 'men' || settings.ratingSet === 'women') d.ratingSet = settings.ratingSet;
  if (settings.distanceUnit === 'm' || settings.distanceUnit === 'yd') d.distanceUnit = settings.distanceUnit;
  if (settings.goals && Object.keys(settings.goals).length) d.goals = settings.goals;
  return d;
};

/* ---------------------------------------------------------------- reads */

/**
 * Subscribes to a player's own data. Each handler is called with fresh data immediately (from the local
 * cache) and again whenever anything changes. Returns a function that stops all the listeners.
 * The yardage book reports its own failure (`clubsError`), so a problem there never keeps the player out of the app.
 * `connection` hears, whenever it changes, whether the rounds are only this device's copy and which are not yet confirmed
 * by the server: { fromCache, pending: [id], all: [id] } (see js/connection.js).
 * (The shared course library is not subscribed to as a whole: it is read on demand, see js/course-data.js.)
 */
export function watchUserData(uid, { settings, rounds, myCourses, myRatings, clubs, clubsError, connection, error }) {
  const idMap = (snapshot) => new Map(snapshot.docs.map((d) => [d.id, d.data()]));
  let first = true;
  const stops = [
    onSnapshot(settingsRef(uid), (s) => settings(s.exists() ? s.data() : {}), error),
    onSnapshot(
      collection(db, 'users', uid, 'rounds'),
      { includeMetadataChanges: true },
      (s) => {
        // The first answer, or a change to a round; the rest only says how things stand with the server.
        if (first || s.docChanges().length) rounds(s.docs.map((d) => ({ id: d.id, ...d.data() })));
        first = false;
        connection({ fromCache: s.metadata.fromCache, pending: s.docs.filter((d) => d.metadata.hasPendingWrites).map((d) => d.id), all: s.docs.map((d) => d.id) });
      },
      error,
    ),
    onSnapshot(collection(db, 'users', uid, 'myCourses'), (s) => myCourses(idMap(s)), error),
    onSnapshot(collection(db, 'users', uid, 'myRatings'), (s) => myRatings(idMap(s)), error),
    onSnapshot(collection(db, 'users', uid, 'clubs'), (s) => clubs(s.docs.map((d) => ({ id: d.id, ...d.data() }))), clubsError),
  ];
  return () => stops.forEach((stop) => stop());
}

/* --------------------------------------------------------------- writes
 * Writes resolve only once the server confirms them, so callers should not
 * wait on them before updating the screen: the listeners above already
 * reflect a local write instantly, even offline.
 */

export function saveSettings(uid, settings) {
  const batch = writeBatch(db);
  batch.set(settingsRef(uid), settingsDoc(settings));
  return batch.commit();
}

/** Writes the clubs that changed and removes the ones taken out, in one go. Distances are in metres. */
export function saveClubs(uid, { set = [], remove = [] }) {
  const batch = writeBatch(db);
  for (const { id, name, notes, miss, half, threeQuarter, full, total } of set) {
    const data = { name, notes };
    if (miss) data.miss = miss;
    for (const [key, value] of Object.entries({ half, threeQuarter, full, total })) if (value !== null) data[key] = value;
    batch.set(doc(db, 'users', uid, 'clubs', id), data);
  }
  remove.forEach((id) => batch.delete(doc(db, 'users', uid, 'clubs', id)));
  return batch.commit();
}

export const deleteRound = (uid, id) => deleteDoc(roundRef(uid, id));

/** Puts a deleted round back exactly as it was (the Undo after deleting). `saved` is the document with its id. */
export const restoreRound = (uid, saved) => {
  const { id, ...data } = saved;
  return setDoc(roundRef(uid, id), data);
};
