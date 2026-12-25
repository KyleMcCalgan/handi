// Firestore for the note `played` on a round (js/played.js):
//   users/{uid}/rounds/{id}.played       only ever written here with updateDoc of that one field
//   users/{uid}/game/badges              { pins, seen, kept: { [roundId]: card part } }, always merged
//   scorecards/{id}/claimed/{n}          read, to know who on a card has their own Handi

import { getDb } from './firebase.js?v=20261225-13';
import { listenAgain } from './connection.js?v=20261225-13';
import { doc, collection, onSnapshot, getDocsFromServer, setDoc, updateDoc, writeBatch, deleteField } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const BATCH = 100;
const badgesRef = (uid) => doc(getDb(), 'users', uid, 'game', 'badges');
const roundRef = (uid, id) => doc(getDb(), 'users', uid, 'rounds', id);

/** Calls `changed` with { pins, seen, kept }, now and after every change. Returns what stops it. */
export const watchBadges = (uid, changed, failed) =>
  listenAgain(
    (refused) =>
      onSnapshot(
        badgesRef(uid),
        (s) => {
          const d = s.data() || {};
          changed({ pins: Array.isArray(d.pins) ? d.pins : [], seen: d.seen === true, kept: d.kept || {} });
        },
        refused,
      ),
    failed,
  );

/** `patch` is any of { pins, seen, kept }. A part of `kept` replaces the one stored for its round. */
export function saveBadges(uid, patch) {
  const data = { ...patch };
  if (data.kept) {
    // merging goes into the maps, so what a part no longer has must be taken away by name
    data.kept = Object.fromEntries(
      Object.entries(data.kept).map(([id, part]) => [id, { handi: deleteField(), game: deleteField(), won: deleteField(), ...part }]),
    );
    if (!Object.keys(data.kept).length) delete data.kept; // an empty map would replace the whole of `kept`
  }
  return setDoc(badgesRef(uid), data, { merge: true });
}

const value = (played) => ({ played: played || deleteField() });

/**
 * Writes [{ id, played }] onto rounds, the field `played` and nothing else (null takes it off). An update never creates a
 * round, so a deleted one stays deleted. When a batch is refused its rounds are tried one by one. Resolves, once the
 * server has answered, with the ids that were refused.
 */
export async function writeNotes(uid, list) {
  const refused = [];
  const sent = [];
  // all batches go at once: without a connection a commit does not resolve, and the rest must not wait for it
  for (let i = 0; i < list.length; i += BATCH) {
    const part = list.slice(i, i + BATCH);
    const batch = writeBatch(getDb());
    part.forEach(({ id, played }) => batch.update(roundRef(uid, id), value(played)));
    sent.push(
      batch.commit().catch(() =>
        Promise.all(
          part.map(({ id, played }) =>
            updateDoc(roundRef(uid, id), value(played)).catch((e) => {
              console.warn('could not write the note of round', id, e);
              refused.push(id);
            }),
          ),
        ),
      ),
    );
  }
  await Promise.all(sent);
  return refused;
}

/** The places (1 to 3) on a card that an account holds. Asked of the server, so it is never half a list. */
export const claimedOn = async (cardId) => (await getDocsFromServer(collection(getDb(), 'scorecards', cardId, 'claimed'))).docs.map((d) => Number(d.id));
