// Notifications: the panel in Settings, this device's address for them, and asking for one to be sent. Showing them is
// up to sw.js, and sending them to the Worker in notifier/.
//
// `host` is what the app provides:
//   idToken()     proves to the Worker who is asking
//   openAt(hash)  goes to a page of the app
//
// Whether they are on is kept on the device, for one player: { uid, id, token, at }. After signing out there is no token,
// and it is asked for again when the same player signs in.

import { notifyHelp, openedBy } from './notify.js?v=20261225-2';
import { VAPID_KEY, NOTIFIER_URL } from './notify-config.js?v=20261225-2';
import { saveDevice, removeDevice, queueInvite, deviceToken } from './notify-firebase.js?v=20261225-2';
import { isInstalled } from './offline.js?v=20261225-2';
import { showToast } from './dialog.js?v=20261225-2';

const KEY = 'handi.notify';
const DAY_MS = 24 * 60 * 60 * 1000; // the address can change, so it is looked at once a day
const WAIT_MS = 20000;
const SIGN_OUT_MS = 2000;
const START_MS = 8000; // not in the way of opening Handi

const $ = (id) => document.getElementById(id);
const quietly = (what) => (e) => console.warn('could not ' + what, e);
const within = (promise, ms) => Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error('timed out')), ms))]);
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const permission = () => (supported() ? window.Notification.permission : 'default');

let host = null;
let uid = '';
let timer = 0;
let busy = false;
let problem = '';

function kept() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || null;
  } catch {
    return null;
  }
}
function keep(value) {
  try {
    if (value) localStorage.setItem(KEY, JSON.stringify(value));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: they cannot be turned on */
  }
}
const mine = () => (kept()?.uid === uid && uid ? kept() : null);

function render() {
  const help = notifyHelp({ supported: supported(), permission: permission(), on: Boolean(mine()), installed: isInstalled(), ua: navigator.userAgent, touchPoints: navigator.maxTouchPoints || 0 });
  const button = $('notifyBtn');
  $('notifyActions').hidden = !['on', 'off'].includes(help.state);
  button.textContent = busy ? 'One moment…' : help.state === 'on' ? 'Turn off notifications' : 'Turn on notifications';
  button.classList.toggle('primary', help.state !== 'on');
  button.disabled = busy;
  $('notifyNote').textContent = problem || help.note;
}

/** Gets this device's address and saves it for the player. */
async function register(player) {
  const token = await within(navigator.serviceWorker.ready.then((ready) => deviceToken(VAPID_KEY, ready)), WAIT_MS);
  if (uid !== player) return; // signed out meanwhile
  const was = mine();
  const id = was?.id || crypto.randomUUID();
  await within(saveDevice(player, id, token), WAIT_MS);
  if (uid === player) keep({ uid: player, id, token, at: Date.now() });
}

/** This device stops listening, also when the server cannot be told. */
const stopListening = async () => (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription())?.unsubscribe();

async function onButton() {
  if (busy) return;
  const off = Boolean(mine()) && permission() === 'granted';
  problem = '';
  busy = true;
  try {
    if (off) {
      const { id } = mine();
      removeDevice(uid, id).catch(quietly('remove this device')); // waits on the phone without signal
      keep(null);
      await stopListening();
    } else {
      const player = uid;
      // first of all, and in the tap itself: an iPhone refuses to ask otherwise
      const answer = await window.Notification.requestPermission();
      if (answer === 'granted') {
        render();
        await register(player);
        if (mine()) showToast('Notifications are on');
      }
    }
  } catch (e) {
    console.warn('notifications', e);
    problem = off ? '' : 'Could not turn on notifications. Check your connection and try again.';
  }
  busy = false;
  render();
}

function refresh() {
  const now = mine();
  if (!now || permission() !== 'granted' || (now.token && Date.now() - now.at < DAY_MS)) return;
  register(uid).then(render, quietly('renew the address for notifications'));
}

export function initNotify(callbacks) {
  host = callbacks;
  $('notifyBtn').addEventListener('click', onButton);
  // a tap on a notification while Handi is open (sw.js)
  navigator.serviceWorker?.addEventListener('message', ({ data }) => {
    const hash = openedBy(data?.open);
    if (hash) host.openAt(hash);
  });
  // allowed or blocked in the phone's settings in the meantime
  document.addEventListener('visibilitychange', () => !document.hidden && !busy && render());
  render();
}

export function startNotify(player) {
  uid = player;
  problem = '';
  clearTimeout(timer);
  timer = setTimeout(refresh, START_MS);
  render();
}

/** Nobody is signed in: nothing for the last player may show here. */
export function stopNotify() {
  clearTimeout(timer);
  uid = '';
  const was = kept();
  if (was?.token) {
    keep({ ...was, token: '' });
    if (supported()) stopListening().catch(quietly('stop notifications'));
  }
  render();
}

/** Before signing out, while the server still knows this player. Never holds it up for long. */
export async function leaveNotify() {
  const now = mine();
  if (now?.token) await within(removeDevice(uid, now.id), SIGN_OUT_MS).catch(quietly('remove this device'));
}

/** Tells a friend about an invite that was just written. The invite never waits for this, or fails with it. */
export async function notifyInvite(friend, card) {
  try {
    await queueInvite(uid, friend, card);
    if (!NOTIFIER_URL || /(^|\.)localhost$|^127\./.test(window.location.hostname)) return; // the checks
    const token = await host.idToken();
    if (token) await fetch(NOTIFIER_URL, { method: 'POST', headers: { authorization: `Bearer ${token}` }, keepalive: true });
  } catch (e) {
    quietly('ask for a notification')(e); // the Worker looks for itself every minute
  }
}
