// Firestore for friends who are playing now: playing/{uid} and the player's own note, users/{uid}/game/playing. What is
// in them is in js/playing.js. Writes resolve only when the server confirms them, and wait on the phone without signal.

import { getDb } from './firebase.js?v=20261225-18';
import { listenAgain, isRefused, AGAIN_MS } from './connection.js?v=20261225-18';
import { doc, onSnapshot, getDocFromServer, setDoc, deleteDoc, deleteField, writeBatch, serverTimestamp, Timestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const playingRef = (uid) => doc(getDb(), 'playing', uid);
const noteRef = (uid) => doc(getDb(), 'users', uid, 'game', 'playing');

/**
 * Calls `changed` with the note, { on, by?, round?, at? (ms) }, or null when there is none. Not called while only this
 * phone says that there is none: it may not have asked yet.
 */
export const watchNote = (uid, changed, failed) =>
  listenAgain(
    (refused) =>
      onSnapshot(
        noteRef(uid),
        { includeMetadataChanges: true },
        (d) => {
          if (!d.exists()) return void (d.metadata.fromCache || changed(null));
          const { at, ...note } = d.data({ serverTimestamps: 'estimate' });
          changed({ ...note, ...(at ? { at: at.toMillis() } : {}) });
        },
        refused,
      ),
    failed,
  );

/** Saves the player's own answer, as the whole note. With "off", what friends see goes in the same step. */
export function saveAnswer(uid, on) {
  const batch = writeBatch(getDb());
  batch.set(noteRef(uid), { on });
  if (!on) batch.delete(playingRef(uid));
  return batch.commit();
}

/**
 * Saves which scorer may write for this player, { by, round }, or null for nobody. It never touches `on`: this phone may
 * have an old copy of the player's answer, which is saveAnswer's alone. An update, so it is refused when there is no note
 * (any more). With `end`, what friends see goes in the same step.
 */
export function savePermit(uid, permit, { end = false } = {}) {
  const batch = writeBatch(getDb());
  batch.update(noteRef(uid), permit ? { by: permit.by, round: permit.round, at: serverTimestamp() } : { by: deleteField(), round: deleteField(), at: deleteField() });
  if (end) batch.delete(playingRef(uid));
  return batch.commit();
}

/** What friends see of this player from now on. `asOf` is this phone's time: a copy that waited for signal is not new. */
export const sendPlaying = (uid, summary, asOf) => setDoc(playingRef(uid), { ...summary, asOf: Timestamp.fromMillis(asOf) });
export const endPlaying = (uid) => deleteDoc(playingRef(uid));

/**
 * What a player's friends see, as it is stored, or null: nothing there, too old, or no longer a friend. Throws without
 * signal. `mine`: your own is never refused, unless you signed in a moment ago (see js/connection.js), so it is asked again.
 */
export async function fetchPlaying(uid, mine = false) {
  for (let left = mine ? 5 : 0; ; left--) {
    try {
      const found = await getDocFromServer(playingRef(uid));
      return found.exists() ? found.data() : null;
    } catch (e) {
      if (!isRefused(e)) throw e;
      if (!left) return null;
      await new Promise((again) => setTimeout(again, AGAIN_MS));
    }
  }
}
