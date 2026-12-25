// The "Install Handi" panel in Settings: a button where the browser offers one, otherwise short steps for this
// device (js/install.js), and whether Handi is saved here yet, so it is safe to go without signal.

import { installHelp } from './install.js?v=20261225-14';
import { isInstalled, offlineSupported, offlineReady, VERSION } from './offline.js?v=20261225-14';

const $ = (id) => document.getElementById(id);
let prompt = null; // the browser's own install question, kept until the button is pressed
let installed = false;

function render() {
  const help = installHelp({
    installed: installed || isInstalled(),
    canPrompt: Boolean(prompt),
    ua: navigator.userAgent,
    touchPoints: navigator.maxTouchPoints || 0,
  });
  $('installActions').hidden = help.state !== 'button';
  $('installSteps').hidden = !help.steps.length;
  $('installSteps').replaceChildren(
    ...help.steps.map((step) => {
      const li = document.createElement('li');
      li.textContent = step;
      return li;
    }),
  );
  $('installNote').textContent = help.note;
  $('installNote').hidden = !help.note;
}

function status(text) {
  $('offlineStatus').textContent = text + (VERSION ? ` Version ${VERSION}.` : '');
}

async function onInstall() {
  const asked = prompt;
  if (!asked) return;
  prompt = null; // a browser lets each question be used once, and sends another if it is still possible
  asked.prompt();
  const { outcome } = await asked.userChoice;
  if (outcome === 'accepted') installed = true;
  render();
}

export function initInstall() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    prompt = event;
    render();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    prompt = null;
    render();
  });
  $('installBtn').addEventListener('click', onInstall);
  render();
  if (!offlineSupported()) return status('This browser cannot open Handi without signal.');
  status('Saving Handi on this device…');
  offlineReady().then(() => status('Handi is saved on this device and opens without signal.'));
}
