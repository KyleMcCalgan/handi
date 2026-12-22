// Firestore for scorecards of live rounds: scorecards/{id}, one document per round (its shape is in js/live.js).
// Writes resolve only when the server confirms them, and wait on the phone while there is no connection.

import { getDb } from './firebase.js?v=20261222-14';
import { roundData } from './course-data.js?v=20261222-14';
import { doc, collection, query, where, onSnapshot, setDoc, deleteDoc, writeBatch, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { readCard, toDocument } from './live.js?v=20261222-14';

const cardRef = (id) => doc(getDb(), 'scorecards', id);

export const newCardId = () => doc(collection(getDb(), 'scorecards')).id;

/**
 * Calls `changed` with your cards, newest first: [{ id, waiting, ...card }], and { fromCache }.
 * `waiting`: a change to the card is not confirmed by the server. `fromCache`: the list may be out of date. */
export function watchCards(uid, changed, failed) {
  return onSnapshot(
    query(collection(getDb(), 'scorecards'), where('ownerUid', '==', uid)),
    { includeMetadataChanges: true },
    (s) =>
      changed(
        s.docs
          .map((d) => {
            const card = readCard(d.data());
            return card && { ...card, id: d.id, waiting: d.metadata.hasPendingWrites };
          })
          .filter(Boolean)
          .sort((a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt),
        { fromCache: s.metadata.fromCache },
      ),
    failed,
  );
}

/** Sends the whole card. The server refuses it when another phone has taken the round over since. */
export const sendCard = (id, card) => setDoc(cardRef(id), { ...toDocument(card), updatedAt: serverTimestamp() });

/** Sends a finished or corrected card with the owner's round (or null), both or neither. */
export function sendFinished(uid, id, card, round) {
  const batch = writeBatch(getDb());
  batch.set(cardRef(id), { ...toDocument(card), updatedAt: serverTimestamp() });
  if (round) batch.set(doc(getDb(), 'users', uid, 'rounds', round.id), roundData(round));
  return batch.commit();
}

export const deleteCard = (id) => deleteDoc(cardRef(id));
