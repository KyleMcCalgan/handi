// Firestore for notifications (js/notify-view.js):
//   users/{uid}/devices/{id}   { token, at, invite?, started? }   where a player's notifications go, one for each device, and what it does not want (false)
//   outbox/{cardId_uid}        { kind, from, to, card, at }       a notification to send: an invite
//   outbox/{cardId_started}    { kind, from, card, at }           the same for all friends: a round was started. The Worker in notifier/ takes it out

import { getDb } from './firebase.js?v=20261225-4';
import { doc, setDoc, deleteDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const deviceRef = (uid, id) => doc(getDb(), 'users', uid, 'devices', id);

/** `wants` is { invite, started }. */
export const saveDevice = (uid, id, token, wants) => setDoc(deviceRef(uid, id), { ...wants, token, at: serverTimestamp() });
export const removeDevice = (uid, id) => deleteDoc(deviceRef(uid, id));

/** After the invite itself: the server accepts it only when that is there. */
export const queueInvite = (from, to, card) => setDoc(doc(getDb(), 'outbox', `${card}_${to}`), { kind: 'invite', from, to, card, at: serverTimestamp() });

/** After what friends see of the round (playing/{uid}): the server accepts it only when that is there. */
export const queueStarted = (from, card) => setDoc(doc(getDb(), 'outbox', `${card}_started`), { kind: 'started', from, card, at: serverTimestamp() });

const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging.js';

/**
 * This device's address for notifications. Loaded only here: whoever does not use notifications never fetches it, and
 * getting an address needs signal anyway, so sw.js does not keep it.
 */
export async function deviceToken(vapidKey, serviceWorkerRegistration) {
  const { getMessaging, getToken } = await import(SDK);
  return getToken(getMessaging(getDb().app), { vapidKey, serviceWorkerRegistration });
}
