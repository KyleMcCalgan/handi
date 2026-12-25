// Shows the privacy notice and the terms: as a page of the app (#privacy, #terms), and on a page of their own while
// signed out, so they can be read before anybody has an account.

import { legalHTML } from './legal.js?v=20261225-15';
import { UPDATED } from './legal-details.js?v=20261225-15';

const $ = (id) => document.getElementById(id);

export function showLegal(page) {
  $('legalBody').innerHTML = legalHTML(page);
}

/** While signed out: `page` in place of the sign-in screen, or '' to go back to it. */
export function showSignedOutLegal(page) {
  $('publicPage').hidden = !page;
  $('authScreen').hidden = Boolean(page);
  $('publicBody').innerHTML = page ? legalHTML(page) : '';
  window.scrollTo(0, 0);
}

/* Accepting the terms. Kept on this device for each account: there is no record of it on the server. Somebody who made an
 * account before there were terms, or with Google from the Sign in tab, is asked on Home. */
const key = (uid) => 'handi.terms.' + uid;
let ticked = false; // the box on Create account, until the new account is known

export const termsTicked = (on) => (ticked = on);

export function acceptTerms(uid) {
  try {
    localStorage.setItem(key(uid), UPDATED);
  } catch { /* storage full or blocked: asked again next time */ }
  $('termsNotice').hidden = true;
}

/** Called when somebody signs in. */
export function askTerms(uid) {
  let accepted = null;
  try {
    accepted = localStorage.getItem(key(uid));
  } catch { /* blocked */ }
  if (ticked) acceptTerms(uid);
  else $('termsNotice').hidden = accepted !== null;
  ticked = false;
}
