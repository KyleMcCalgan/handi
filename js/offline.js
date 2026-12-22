// Opening with no signal: registers the service worker (sw.js, which does the work) and looks for new versions.
// A new version is saved in the background and used the next time Handi is opened or reloaded.

const CHECK_EVERY_MS = 60 * 60 * 1000;

/** The version of the page on screen, from its own address. */
export const VERSION = new URL(import.meta.url).searchParams.get('v') || '';

export const offlineSupported = () => 'serviceWorker' in navigator;

/** Resolves once every file is saved on this device. */
export const offlineReady = () => navigator.serviceWorker.ready;

/** Handi opened from its own icon rather than in a browser tab. */
export const isInstalled = () =>
  window.navigator.standalone === true || Boolean(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);

async function register() {
  try {
    const registration = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    // An installed app can stay open in the background for days, so look again when it comes back.
    let checked = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || Date.now() - checked < CHECK_EVERY_MS) return;
      checked = Date.now();
      registration.update().catch(() => {}); // no signal: next time
    });
  } catch (error) {
    console.warn('Handi will not open without signal on this device', error);
  }
}

export function initOffline() {
  if (!offlineSupported()) return;
  // After the page has loaded, so a first visit on a slow connection is not competing with it.
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
  // Asks the device not to clear Handi's data when space runs low. Only once installed: some browsers show a question.
  if (isInstalled()) navigator.storage?.persist?.().catch(() => {});
}
