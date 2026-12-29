// Firestore for head to head: which account is which player on a scorecard (scorecards/{id}/claimed/{n}). Only read.

import { getDb } from './firebase.js?v=20261229-4';
import { collection, getDocsFromServer } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

/** { 1: uid, 3: uid } of a card. Asked of the server, so it is never half a list; without signal it is refused. */
export const claimsOn = async (cardId) =>
  Object.fromEntries((await getDocsFromServer(collection(getDb(), 'scorecards', cardId, 'claimed'))).docs.map((d) => [d.id, d.data().uid]));
