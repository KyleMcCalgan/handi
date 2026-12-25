import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// js/firebase.js with Firebase replaced: the listeners are kept, so that a test can answer them.
const firestore = `
  export const initializeFirestore = () => ({}), getFirestore = () => ({}), persistentLocalCache = () => ({}), persistentMultipleTabManager = () => ({});
  export const doc = (db, ...path) => ({ path: path.join('/') }), collection = doc;
  export const onSnapshot = (ref, ...args) => { globalThis.__listeners.set(ref.path, args.find((a) => typeof a === 'function')); return () => {}; };
  export const writeBatch = () => {}, deleteDoc = () => {}, setDoc = () => {};`;
const auth = `
  export const getAuth = () => ({}), initializeAuth = getAuth, onAuthStateChanged = () => {};
  export const indexedDBLocalPersistence = 0, browserLocalPersistence = 0, browserSessionPersistence = 0, browserPopupRedirectResolver = 0;
  export class GoogleAuthProvider {}
  export class EmailAuthProvider {}
  export const signInWithPopup = 0, createUserWithEmailAndPassword = 0, signInWithEmailAndPassword = 0, sendPasswordResetEmail = 0, signOut = 0;
  export const reauthenticateWithCredential = 0, reauthenticateWithPopup = 0, updatePassword = 0, deleteUser = 0;`;
const fakes = { 'firebase-app.js': 'export const initializeApp = () => ({});', 'firebase-auth.js': auth, 'firebase-firestore.js': firestore };
const hook = `const fakes = ${JSON.stringify(fakes)};
export async function resolve(s, c, next) { const f = s.startsWith('./delete-account.js') ? 'export const deletePlayerData = 0;' : s.startsWith('https://') && fakes[s.split('/').pop()]; return f ? { url: 'data:text/javascript,' + encodeURIComponent(f), shortCircuit: true } : next(s, c); }`;
register('data:text/javascript,' + encodeURIComponent(hook));
globalThis.__listeners = new Map();
const { watchUserData } = await import('../js/firebase.js');

test('the settings are confirmed only by the server, once, and not by this device’s own copy', () => {
  let confirmed = 0;
  const stop = watchUserData('u1', { settings() {}, rounds() {}, myCourses() {}, myRatings() {}, clubs() {}, clubsError() {}, connection() {}, settingsConfirmed: () => confirmed++, loaded() {}, error() {} });
  const settings = globalThis.__listeners.get('users/u1');
  const answer = (fromCache) => settings({ exists: () => true, data: () => ({}), metadata: { fromCache } });
  answer(true);
  assert.equal(confirmed, 0);
  answer(false);
  answer(false);
  assert.equal(confirmed, 1);
  stop();
});
