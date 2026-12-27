// Stand-in for js/firebase.js: no real sign-in, and Firestore is whatever the test puts in globalThis.__db
// (an emulator connection authenticated as one test user).
import { doc, collection, onSnapshot, writeBatch, deleteDoc, setDoc } from 'firebase/firestore';

export const configured = true;
export const getDb = () => globalThis.__db;
let userCallback = null;
export const onUser = (cb) => {
  userCallback = cb;
  globalThis.__fireUser = (u) => userCallback(u);
  return () => {};
};
export const logOut = async () => globalThis.__fireUser(null);
export const idToken = async () => '';
export const describeError = (e) => (e && e.message) || 'error';
export const accountInfo = () => ({ uid: globalThis.__uid, email: 'x@example.com', hasPassword: true, hasGoogle: false });

const settingsRef = (uid) => doc(getDb(), 'users', uid);
const settingsDoc = (s) => {
  const d = { useCourseRatings: s.useCourseRatings, useCustomSelection: s.useCustomSelection, customBestCount: s.customBestCount, customWindowCount: s.customWindowCount };
  if (s.ratingSet === 'men' || s.ratingSet === 'women') d.ratingSet = s.ratingSet;
  if (s.distanceUnit === 'm' || s.distanceUnit === 'yd') d.distanceUnit = s.distanceUnit;
  if (s.goals && Object.keys(s.goals).length) d.goals = s.goals;
  return d;
};

export function watchUserData(uid, { settings, rounds, myCourses, myRatings, clubs, clubsError, connection, settingsConfirmed, error }) {
  const db = getDb();
  const idMap = (snap) => new Map(snap.docs.map((d) => [d.id, d.data()]));
  const stops = [
    onSnapshot(settingsRef(uid), (s) => {
      settings(s.exists() ? s.data() : {});
      if (!s.metadata.fromCache) settingsConfirmed?.();
    }, error),
    onSnapshot(collection(db, 'users', uid, 'rounds'), (s) => {
      rounds(s.docs.map((d) => ({ id: d.id, ...d.data() })));
      // only that the server has answered: the checks never say a round is still waiting
      if (!s.metadata.fromCache) connection?.({ fromCache: false, pending: [], all: s.docs.map((d) => d.id) });
    }, error),
    onSnapshot(collection(db, 'users', uid, 'myCourses'), (s) => myCourses(idMap(s)), error),
    onSnapshot(collection(db, 'users', uid, 'myRatings'), (s) => myRatings(idMap(s)), error),
    onSnapshot(collection(db, 'users', uid, 'clubs'), (s) => clubs(s.docs.map((d) => ({ id: d.id, ...d.data() }))), clubsError),
  ];
  return () => stops.forEach((stop) => stop());
}
export function saveSettings(uid, settings) {
  const batch = writeBatch(getDb());
  batch.set(settingsRef(uid), settingsDoc(settings));
  return batch.commit();
}
export function saveClubs(uid, { set = [], remove = [] }) {
  const batch = writeBatch(getDb());
  for (const { id, name, notes, miss, loft, half, threeQuarter, full, total } of set) {
    const data = { name, notes };
    if (miss) data.miss = miss;
    if (loft != null) data.loft = loft;
    for (const [key, value] of Object.entries({ half, threeQuarter, full, total })) if (value !== null) data[key] = value;
    batch.set(doc(getDb(), 'users', uid, 'clubs', id), data);
  }
  remove.forEach((id) => batch.delete(doc(getDb(), 'users', uid, 'clubs', id)));
  return batch.commit();
}
export const deleteRound = (uid, id) => deleteDoc(doc(getDb(), 'users', uid, 'rounds', id));
export const restoreRound = (uid, saved) => {
  const { id, ...data } = saved;
  return setDoc(doc(getDb(), 'users', uid, 'rounds', id), data);
};
