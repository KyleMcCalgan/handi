// The "Updates" panel in Settings: looks for a new version of Handi, and starts it.

import { findUpdate, offlineSupported, VERSION } from './offline.js?v=20261225-12';

const KEY = 'handi.updating'; // set just before starting the new version, to say so afterwards
const $ = (id) => document.getElementById(id);

function started() {
  try {
    const was = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return Boolean(was) && was !== VERSION;
  } catch {
    return false;
  }
}

async function onCheck() {
  const button = $('updateBtn');
  const say = (text) => ($('updateNote').textContent = text);
  button.disabled = true;
  button.textContent = 'Checking…';
  say('Looking for a new version. This can take a moment.');
  try {
    const found = await findUpdate();
    if (found === 'ready') {
      say('Update found. Opening the new version…');
      try {
        sessionStorage.setItem(KEY, VERSION);
      } catch {
        /* storage blocked: it only does not say so afterwards */
      }
      return window.location.reload();
    }
    say(found === 'later' ? 'A new version is on its way. Try again in a few minutes.' : `You have the latest version (${VERSION}).`);
  } catch (e) {
    console.warn('could not look for an update', e);
    say('Could not check for updates. Check your connection and try again.');
  }
  button.disabled = false;
  button.textContent = 'Check for updates';
}

export function initUpdate() {
  if (!offlineSupported()) return void ($('updatePanel').hidden = true); // every reload gets the newest there
  $('updateBtn').addEventListener('click', onCheck);
  $('updateNote').textContent = started() ? `Handi is updated to version ${VERSION}.` : `Version ${VERSION}.`;
}
