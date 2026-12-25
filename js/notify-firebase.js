// Firestore for notifications (js/notify-view.js):
//   users/{uid}/devices/{id}   { token, at }                      where a player's notifications go, one for each device
//   outbox/{cardId_uid}        { kind, from, to, card, at }       a notification to send. The Worker in notifier/ takes it out

import { getDb } from './firebase.js?v=20261225-3';
import { doc, setDoc, deleteDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const deviceRef = (uid, id) => doc(getDb(), 'users', uid, 'devices', id);

export const saveDevice = (uid, id, token) => setDoc(deviceRef(uid, id), { token, at: serverTimestamp() });
export const removeDevice = (uid, id) => deleteDoc(deviceRef(uid, id));

/** After the invite itself: the server accepts it only when that is there. */
export const queueInvite = (from, to, card) => setDoc(doc(getDb(), 'outbox', `${card}_${to}`), { kind: 'invite', from, to, card, at: serverTimestamp() });

const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging.js';

/**
 * This device's address for notifications. Loaded only here: whoever does not use notifications never fetches it, and
 * getting an address needs signal anyway, so sw.js does not keep it.
 */
export async function deviceToken(vapidKey, serviceWorkerRegistration) {
  const { getMessaging, getToken } = await import(SDK);
  return getToken(getMessaging(getDb().app), { vapidKey, serviceWorkerRegistration });
}
