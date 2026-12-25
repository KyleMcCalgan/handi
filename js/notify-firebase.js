// Firestore for notifications (js/notify-view.js):
//   users/{uid}/devices/{id}      { token, at, and false for each kind it does not want }: where notifications go
//   outbox/{id}                   { kind, from, at, ... } a notification to send. The Worker in notifier/ takes it out:
//     {card}_{to}                   invite    { to, card }       a friend is invited to a scorecard
//     {card}_started                started   { card }           friends can see a round from now on
//     {from}_{round}_round          round     { round }          a round was saved to the player's rounds
//     {card}_ready                  ready     { card, players }  a card is finished; `players` have a score to add
//     {from}_{to}_request           request   { to }             a friend request
//     {from}_{to}_accepted          accepted  { to }             the yes to one

import { getDb } from './firebase.js?v=20261225-17';
import { doc, setDoc, deleteDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const deviceRef = (uid, id) => doc(getDb(), 'users', uid, 'devices', id);

/** `wants` is { invite, started }. */
export const saveDevice = (uid, id, token, wants) => setDoc(deviceRef(uid, id), { ...wants, token, at: serverTimestamp() });
export const removeDevice = (uid, id) => deleteDoc(deviceRef(uid, id));

/**
 * Asks for a notification: `about` is its kind and the fields below. The Worker looks up the rest and writes the words.
 * To be called after what it is about was written: the server accepts it only when that is there.
 */
export const queueNote = (id, about) => setDoc(doc(getDb(), 'outbox', id), { ...about, at: serverTimestamp() });

const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging.js';

/**
 * This device's address for notifications. Loaded only here: whoever does not use notifications never fetches it, and
 * getting an address needs signal anyway, so sw.js does not keep it.
 */
export async function deviceToken(vapidKey, serviceWorkerRegistration) {
  const { getMessaging, getToken } = await import(SDK);
  return getToken(getMessaging(getDb().app), { vapidKey, serviceWorkerRegistration });
}
