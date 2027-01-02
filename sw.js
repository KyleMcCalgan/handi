// The service worker: keeps the site's files on the device, so Handi opens with no signal.
//
//  - A version is saved whole or not at all. If any file is missing, or carries another version's ?v= stamp (a
//    deploy caught half way), nothing is kept and the browser tries again later.
//  - An open page is never changed. It loaded all its files at the start, and each of its addresses carries its own
//    ?v= stamp, so it can only ever be given its own version; the previous version is kept for a page still loading.
//  - The page itself has no stamp, so opening or reloading Handi is what moves to the newest saved version.
//  - Only the files listed here are handled. Firebase's sign-in and database traffic goes straight to the network.
//  - A notification from the Worker in notifier/ is shown, and a tap on it opens its page in Handi.
//  - On localhost the network comes first, so an edit shows without a new version. Use another name for this
//    machine, such as http://handi.localhost:8000, to see what players get.
//
// `npm run bump` writes the block below (tools/bump-version.mjs). Without it nobody gets a change to the site.

/* bump:start */
const VERSION = '20270102-1';
const FILES = [
  'css/badges.css',
  'css/games.css',
  'css/styles.css',
  'game/game.css',
  'game/index.html',
  'game/local-adapters.js',
  'icons/apple-touch-icon.png',
  'icons/badge-96.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'index.html',
  'js/account.js',
  'js/admin.js',
  'js/app.js',
  'js/auth-art.js',
  'js/auth-ui.js',
  'js/avatar.js',
  'js/badge-art.js',
  'js/badge-list.js',
  'js/badges-moment.js',
  'js/badges-view.js',
  'js/badges.js',
  'js/celebrate-view.js',
  'js/celebrate.js',
  'js/charts.js',
  'js/club-finder.js',
  'js/codes.js',
  'js/connection.js',
  'js/course-data.js',
  'js/course-forms.js',
  'js/course-library.js',
  'js/course-page.js',
  'js/course-picker.js',
  'js/course-tees.js',
  'js/courses.js',
  'js/delete-account.js',
  'js/dialog.js',
  'js/estimator.js',
  'js/firebase-config.js',
  'js/firebase.js',
  'js/format-picker.js',
  'js/format-view.js',
  'js/formats.js',
  'js/friends-list.js',
  'js/friends.js',
  'js/game-card-stats-view.js',
  'js/game-card-stats.js',
  'js/game-facts.js',
  'js/game-firebase.js',
  'js/game-helper-view.js',
  'js/game-helper.js',
  'js/game-image.js',
  'js/game/bunkers.js',
  'js/game/centerline.js',
  'js/game/constants.js',
  'js/game/corridor.js',
  'js/game/generate.js',
  'js/game/geometry.js',
  'js/game/green.js',
  'js/game/index.js',
  'js/game/math.js',
  'js/game/meter.js',
  'js/game/modes/daily.js',
  'js/game/modes/endless.js',
  'js/game/modes/rounds.js',
  'js/game/physics.js',
  'js/game/render.js',
  'js/game/rng.js',
  'js/game/rounds-model.js',
  'js/game/rules.js',
  'js/game/ui.js',
  'js/game/validate.js',
  'js/game/water.js',
  'js/games-guide.js',
  'js/games-record-view.js',
  'js/games-record.js',
  'js/games-view.js',
  'js/handicap.js',
  'js/help-page.js',
  'js/help.js',
  'js/hole-form.js',
  'js/hole-limit.js',
  'js/hole-stats.js',
  'js/hole-totals.js',
  'js/hole-view.js',
  'js/holes-view.js',
  'js/home-stats.js',
  'js/home-target.js',
  'js/home.js',
  'js/import-guide.js',
  'js/insights.js',
  'js/install-view.js',
  'js/install.js',
  'js/join-view.js',
  'js/joining.js',
  'js/legal-details.js',
  'js/legal-view.js',
  'js/legal.js',
  'js/live-start.js',
  'js/live-store.js',
  'js/live-view.js',
  'js/live.js',
  'js/lobby.js',
  'js/lost-balls.js',
  'js/lost-panel.js',
  'js/marks.js',
  'js/mobile.js',
  'js/mode-switch.js',
  'js/notify-config.js',
  'js/notify-firebase.js',
  'js/notify-view.js',
  'js/notify.js',
  'js/offline.js',
  'js/pace-view.js',
  'js/pace.js',
  'js/picture-draw.js',
  'js/play.js',
  'js/played-firebase.js',
  'js/played-keeper.js',
  'js/played.js',
  'js/player-picker.js',
  'js/playing-firebase.js',
  'js/playing-now.js',
  'js/playing-share.js',
  'js/playing.js',
  'js/popover.js',
  'js/prince-view.js',
  'js/prince.js',
  'js/profile.js',
  'js/round-detail.js',
  'js/round-list.js',
  'js/round-sheet.js',
  'js/rounds-firebase.js',
  'js/scorecard-image.js',
  'js/scorecard-import.js',
  'js/scorecard.js',
  'js/scorecards-firebase.js',
  'js/scorecards-view.js',
  'js/scramble-view.js',
  'js/scramble.js',
  'js/shot-panel.js',
  'js/social.js',
  'js/sound.js',
  'js/splash-lines.js',
  'js/splash.js',
  'js/stats.js',
  'js/stats/bestball.js',
  'js/stats/bingo.js',
  'js/stats/card-html.js',
  'js/stats/index.js',
  'js/stats/matches.js',
  'js/stats/nassau.js',
  'js/stats/record-html.js',
  'js/stats/scramble.js',
  'js/stats/sixes.js',
  'js/stats/stableford.js',
  'js/stats/stroke.js',
  'js/stats/tools.js',
  'js/trail.js',
  'js/update-view.js',
  'js/versus-claims.js',
  'js/versus-firebase.js',
  'js/versus-view.js',
  'js/versus.js',
  'js/yardage-view.js',
  'js/yardage.js',
  'manifest.webmanifest',
];
const LIBRARIES = [
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js',
];
/* bump:end */

const PREFIX = 'handi-';
const CACHE = PREFIX + VERSION;
const BASE = new URL('./', self.location.href);
const LOCAL = ['localhost', '127.0.0.1'].includes(BASE.hostname);

// The address a file is asked for by: scripts and styles carry the stamp, and a page goes by its folder.
const addressOf = (file) =>
  new URL((/\.(js|css)$/.test(file) ? `${file}?v=${VERSION}` : file.replace(/(^|\/)index\.html$/, '$1')) || './', BASE).href;
const ADDRESSES = new Set([...FILES.map(addressOf), ...LIBRARIES]);
const PATHS = new Set(FILES.map((file) => new URL(file, BASE).pathname));

/** The saved address that answers a request, or null when the request is not ours to handle. */
function keyFor({ method, mode, url: href }) {
  if (method !== 'GET') return null;
  const url = new URL(href);
  url.hash = '';
  if (mode === 'navigate') {
    url.search = '';
    url.pathname = url.pathname.replace(/\/index\.html$/, '/');
  }
  if (ADDRESSES.has(url.href)) return url.href;
  const older = url.origin === BASE.origin && PATHS.has(url.pathname) && url.searchParams.has('v');
  return older ? url.href : null;
}

async function download(address) {
  const response = await fetch(address, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${address} answered ${response.status}`);
  if (!LIBRARIES.includes(address)) {
    const type = response.headers.get('content-type') || '';
    if (/html|javascript/.test(type)) {
      const other = [...(await response.clone().text()).matchAll(/\?v=(\d[\d-]*)/g)].find((m) => m[1] !== VERSION);
      if (other) throw new Error(`${address} is from version ${other[1]}, not ${VERSION}`);
    }
  }
  // A browser refuses to open a page from a saved response that was redirected, so keep a plain copy.
  return response.redirected ? new Response(await response.blob(), { headers: response.headers }) : response;
}

async function saveVersion() {
  const files = await Promise.all([...ADDRESSES].map(async (address) => [address, await download(address)]));
  const cache = await caches.open(CACHE);
  await Promise.all(files.map(([address, response]) => cache.put(address, response)));
}

// The cache names of this app, oldest first (other projects can share this web address).
const ourCaches = async () => (await caches.keys()).filter((name) => name.startsWith(PREFIX));

async function removeOldVersions() {
  const others = (await ourCaches()).filter((name) => name !== CACHE);
  await Promise.all(others.slice(0, -1).map((name) => caches.delete(name)));
}

async function saved(key) {
  for (const name of [CACHE, ...(await ourCaches()).reverse()]) {
    const hit = await (await caches.open(name)).match(key);
    if (hit) return hit;
  }
  return null;
}

async function answer(request, key) {
  if (!LOCAL) return (await saved(key)) || fetch(request);
  try {
    return await fetch(request);
  } catch (error) {
    const hit = await saved(key);
    if (hit) return hit;
    throw error;
  }
}

self.addEventListener('install', (event) => event.waitUntil(saveVersion().then(() => self.skipWaiting())));
self.addEventListener('activate', (event) => event.waitUntil(removeOldVersions()));
self.addEventListener('fetch', (event) => {
  const key = keyFor(event.request);
  if (key) event.respondWith(answer(event.request, key));
});

/* -------------------------------------------------------- notifications */

// Always shows something: a browser stops notifications from a site that gets one and stays silent.
async function show(message) {
  let data = {};
  try {
    data = message.json().data || {};
  } catch {
    /* not one of ours */
  }
  await self.registration.showNotification(data.title || 'Handi', {
    body: data.body || 'Something new in Handi.',
    icon: new URL('icons/icon-192.png', BASE).href,
    badge: new URL('icons/badge-96.png', BASE).href, // the small one in Android's status bar
    tag: data.tag || 'handi', // the same news twice shows once
    data: { url: data.url || '' },
  });
}

async function openPage(address) {
  const url = new URL(address, BASE);
  const target = url.href.startsWith(BASE.href) ? url : BASE;
  const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const page = pages.find((c) => new URL(c.url).pathname.replace(/index\.html$/, '') === BASE.pathname);
  if (page) {
    try {
      await page.focus();
      return page.postMessage({ open: target.hash }); // js/notify-view.js
    } catch {
      /* it is closing: open another */
    }
  }
  return self.clients.openWindow(target.href);
}

self.addEventListener('push', (event) => event.waitUntil(show(event.data)));
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(openPage(event.notification.data?.url || ''));
});
