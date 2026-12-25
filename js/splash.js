// The screen that shows while Handi opens. It has to be right in the first paint, long before this file has loaded, so it
// is drawn and timed by the small script beside #splash in index.html, which also takes it away when the app never comes.
// This file is the app's side: saying when it is ready, and keeping on the device what the next start needs:
//   handi.splash   { uid, last, lines } the lines to choose from (js/splash-lines.js), and the kind that was shown last
//   handi.live     '1' while a live round is being scored on this phone: then Handi opens without the splash
// The script also reads handi.signedIn (js/firebase.js) and handi.join (js/app.js).

import { splashLines, inTurn } from './splash-lines.js?v=20261225-17';

const LINES = 'handi.splash';
const LIVE = 'handi.live';

/** The app can be used: the splash goes once it has been up for its short time. */
export const splashReady = () => window.handiSplash?.ready();
/** Something else has to be seen: the splash goes now. */
export const splashLeave = () => window.handiSplash?.leave();

function kept(uid) {
  try {
    const value = JSON.parse(localStorage.getItem(LINES));
    return value?.uid === uid ? value : null;
  } catch {
    return null;
  }
}

/** Keeps the lines for the next start. `rounds`, `settings` and `today` as in js/splash-lines.js. */
export function keepSplash(uid, rounds, settings, today) {
  try {
    const last = window.handiSplash?.kind || kept(uid)?.last || '';
    localStorage.setItem(LINES, JSON.stringify({ uid, last, lines: inTurn(splashLines(rounds, settings, today), last) }));
  } catch {
    /* storage full or blocked: only the logo next time */
  }
}

/** Forgets the lines on this device, except those of player `uid`. */
export function forgetSplash(uid = '') {
  try {
    if (!uid || !kept(uid)) localStorage.removeItem(LINES);
  } catch {
    /* storage blocked: nothing was kept */
  }
}

/** Is a live round being scored on this phone? */
export function noteLive(on) {
  if (on) splashLeave(); // it started before the note was kept, by an earlier version
  try {
    if (on) localStorage.setItem(LIVE, '1');
    else localStorage.removeItem(LIVE);
  } catch {
    /* storage blocked: then the splash does not show either */
  }
}
