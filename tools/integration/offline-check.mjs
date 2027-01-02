// Handi in a real browser with the network cut: the site's own files, sw.js and sign-in, served from /handi/ like the
// live site, with Firebase pointed at the emulators. See README.md in this folder.
//   BROWSER=msedge|chrome   which installed browser to use (default msedge)
//   SCREEN=phone|desktop    only one of the two, so they can run side by side (each with its own ports)
//   PART=offline|joining|games|stats|home|pages|friends|tabs   only the checks of joining a scorecard, of games on a live round, of putts and fairways, of Home, of Account, Settings, Help and
//                           the legal pages, of friends who are playing now and the Friends page, of signing in again with another tab open, or all the others
//   CASE=text               only the checks with this in their name
//   SIDE=3                  how many runs of a repeated check (PART=tabs) go side by side
//   FULL=1                  every repeat of the checks with several tabs, and the two with a frozen tab
//   SHOTS=folder            saves screenshots at phone and desktop widths
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import assert from 'node:assert/strict';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, deleteDoc, collection } from 'firebase/firestore';
import { chromium } from 'playwright-core';
import { ROOT } from '../bump-version.mjs';
import { newCard, toDocument } from '../../js/live.js';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';

/* ------------------------------------------------------------------ data */
const env = await initializeTestEnvironment({
  projectId: 'demo-handi',
  firestore: { rules: readFileSync(join(ROOT, 'firestore.rules'), 'utf8'), host, port: Number(port) },
});
await env.clearFirestore();
const signUp = async (email) => {
  const r = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'secret1', returnSecureToken: true }),
  });
  return (await r.json()).localId;
};
const email = `offline-${Date.now()}@example.com`;
const uid = await signUp(email);
const PARS = [4, 5, 3, 4, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 4, 5];
await env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore();
  const by = { source: 'official', createdBy: 'admin1', createdAt: new Date() };
  await setDoc(doc(db, 'courses/royaldurban'), {
    name: 'Royal Durban', nameLower: 'royal durban', nameTokens: [], ...by,
    card: { pars: PARS, strokeIndex: PARS.map((_, i) => i + 1), addedBy: 'admin1', addedByName: 'A', addedAt: new Date() },
  });
  const men = { par: 72, rating: 71.2, slope: 128, source: 'official', addedBy: 'admin1', addedByName: 'A', addedAt: new Date() };
  for (const name of ['White', 'Yellow', 'Championship Blue', 'Red']) await setDoc(doc(db, 'courses/royaldurban/tees', name.toLowerCase().replace(' ', '')), { name, holes: 18, men, ...by });
  await setDoc(doc(db, 'users', uid), { useCourseRatings: false, useCustomSelection: false, customBestCount: 8, customWindowCount: 20, ratingSet: 'men' });
  await setDoc(doc(db, 'users', uid, 'game/playing'), { on: true }); // so that the question does not come in between
  for (const [i, score] of [92, 90, 88, 95, 86].entries()) {
    await setDoc(doc(db, 'users', uid, 'rounds', 'r' + i), {
      date: `2026-10-0${i + 1}`, courseId: 'royaldurban', teeId: 'white', courseName: 'Royal Durban', teeName: 'White', holes: 18,
      ratingSet: 'men', score, par: 72, qualifying: true, notes: '',
    });
  }
});

/* ---------------------------------------------------------------- server */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const stamp = readFileSync(join(ROOT, 'sw.js'), 'utf8').match(/VERSION = '([^']+)'/)[1];
let version = stamp; // changing it is a deploy
let noBadgeMoment = false; // while true, a phone that loads the site now gets no badges after a round
const fileFor = (path) => (path.startsWith('/handi/') ? join(ROOT, path.slice(7) + (path.endsWith('/') ? 'index.html' : '')) : '');
/** What the site answers for one of its files. */
function bodyOf(path) {
  const file = fileFor(path);
  let body = readFileSync(file);
  if (/\.(html|js)$/.test(file)) {
    let text = body.toString('utf8').replaceAll(stamp, version);
    if (noBadgeMoment && path.endsWith('/js/badges-moment.js')) text = text.replace('function play(id) {', '$& return;');
    if (path.endsWith('/js/firebase-config.js')) text = `export const firebaseConfig = { apiKey: 'fake', authDomain: 'demo-handi.firebaseapp.com', projectId: 'demo-handi', appId: 'x' };`;
    if (path.endsWith('/js/firebase.js')) {
      text += `\nimport { connectAuthEmulator } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
        import { connectFirestoreEmulator } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
        connectAuthEmulator(auth, 'http://${authHost}', { disableWarnings: true });
        connectFirestoreEmulator(db, '${host}', ${port});`;
    }
    body = Buffer.from(text);
  }
  return body;
}
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = fileFor(path);
  if (!file || !existsSync(file)) return res.writeHead(404).end();
  const body = bodyOf(path);
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'max-age=600' }).end(body);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const sitePort = server.address().port;

/* ---------------------------------------------------------------- checks */
let passed = 0;
const failures = [];
const broken = new Set();
let notRun = 0;
/**
 * Gives player `p` a score on the hole shown, as a hand does: the player if they are not up, then the number. `taps` is 1 for par,
 * 2 for a bogey and so on, or one more than there is for a score that is changed with `more`.
 */
async function score(page, p, taps = 1, more = false) {
  const L = '#livePage ';
  if (await page.$(L + '[data-live-later]')) await page.click(L + '[data-live-later]'); // the wolf is asked first
  const up = L + `:is([data-live-fix="${p}"], [data-live-cur="${p}"][aria-pressed=false])`;
  if (await page.$(up)) await page.click(up);
  const value = await page.evaluate(([taps, more]) => {
    const of = (sel) => Number(document.querySelector('#livePage .hb-sc ' + sel)?.dataset.liveScore?.split(':')[1]);
    return more ? of('[aria-pressed=true]') + taps : (of('.par') || 4) + taps - 1;
  }, [taps, more]);
  await page.click(L + `[data-live-score="${p}:${value}"]`);
}

async function t(name, fn) {
  if (process.env.CASE && !/signing in and saving|no script errors/.test(name) && !name.includes(process.env.CASE)) return;
  const part = name.match(/: (joining|games|stats|home|pages|friends|tabs)/)?.[1] || 'offline';
  const always = /signing in and saving|no script errors/.test(name);
  if (process.env.PART && !always && !process.env.PART.split(',').includes(part)) return;
  // joining, games and friends are each one round from start to finish: after a failure the rest of it can only fail too
  const story = name.split(':')[0] + part;
  if (broken.has(story)) return void notRun++;
  const began = Date.now();
  try {
    const note = await fn();
    passed++;
    console.log(`  ok   ${name}${note ? ` (${note})` : ''} [${((Date.now() - began) / 1000).toFixed(1)} s]`);
  } catch (e) {
    if (!always && (part === 'joining' || part === 'games' || part === 'friends')) broken.add(story);
    failures.push(`${name}\n      ${String(e.stack || e).split('\n').slice(0, 6).join('\n      ')}`);
  }
}
const browser = await chromium.launch({ channel: process.env.BROWSER || 'msedge' });
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const SCREENS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: IPHONE },
  desktop: { viewport: { width: 1280, height: 860 } },
};
const appShown = (page, timeout = 30000) => page.waitForSelector('.shell:not([hidden]) #recentRounds .round-row', { timeout });
const versionOf = (page) => page.evaluate(() => document.querySelector('script[src*="app.js"]').src.split('v=')[1]);
/** What is wider than the page, or cut off, inside `root`. */
const tooWide = (page, root) =>
  page.evaluate((within) => {
    const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const cut = [...document.querySelectorAll(`${within} button:not(.info-trigger), ${within} a, ${within} dd, ${within} summary, ${within} .panel`)].filter((x) => x.offsetParent && getComputedStyle(x).display !== 'inline' && x.scrollWidth > x.clientWidth + 1);
    return [...(wide > 0 ? ['page ' + wide] : []), ...cut.map((x) => `${x.className || x.tagName}: ${x.textContent.trim().slice(0, 40)}`)];
  }, root);
const shot = async (page, name) => {
  if (!process.env.SHOTS) return;
  mkdirSync(process.env.SHOTS, { recursive: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(process.env.SHOTS, name + '.png') });
};

for (const [screen, options] of Object.entries(SCREENS)) {
  if (process.env.SCREEN && process.env.SCREEN !== screen) continue;
  // *.localhost is this machine but is not named "localhost", so sw.js behaves as it does on the live site.
  const url = `http://handi.localhost:${sitePort}/handi/`;
  const context = await browser.newContext(options);
  let page = await context.newPage();
  const errors = [];
  const watch = (p) => p.on('pageerror', (e) => errors.push(String(e)));
  watch(page);
  const startAgain = async (hash = '') => {
    await page.close();
    page = await context.newPage();
    watch(page);
    const began = Date.now();
    await page.goto(url + hash, { waitUntil: 'commit' });
    return began;
  };
  // Each of these starts with the network it needs, whatever the one before it left behind.
  const withNetwork = (on) => (name, fn) => t(name, async () => {
    await context.unrouteAll();
    await context.setOffline(!on);
    return fn();
  });
  const online = withNetwork(true);
  const offline = withNetwork(false);

  await t(`${screen}: signing in and saving the site on the device`, async () => {
    await page.goto(url);
    await page.fill('#authEmail', email);
    await page.fill('#authPassword', 'secret1');
    await page.click('#authSubmit');
    await appShown(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    // the tees are fetched after the rounds show, and the checks without a network need them on the device
    const tees = await page.evaluate(async () => {
      const cd = await import(document.querySelector('script[src*="app.js"]').src.replace('app.js', 'course-data.js'));
      for (let i = 0; i < 100 && !cd.getTees('royaldurban').length; i++) await new Promise((r) => setTimeout(r, 100));
      return cd.getTees('royaldurban').length;
    });
    assert.ok(tees, 'the tees are on the device');
    await page.evaluate(() => (location.hash = '#settings'));
    await page.waitForFunction(() => /saved on this device/.test(document.getElementById('offlineStatus').textContent));
    // the notes the badges need are filled in by now: a write still on its way would count as waiting once the network is cut
    for (let i = 0, done = false; !done; i++) {
      await env.withSecurityRulesDisabled(async (c) => (done = (await getDocs(collection(c.firestore(), 'users', uid, 'rounds'))).docs.every((d) => d.data().played)));
      assert.ok(i < 100, 'the notes of the past rounds');
      if (!done) await page.waitForTimeout(100);
    }
    await page.locator('#installPanel').scrollIntoViewIfNeeded();
    await shot(page, screen + '-install');
  });

  await offline(`${screen}: a reload with no network opens the app with its rounds`, async () => {
    await context.setOffline(true);
    server.closeAllConnections();
    const began = Date.now();
    await page.reload({ waitUntil: 'commit' });
    await page.evaluate(() => (location.hash = '#home'));
    await appShown(page);
    const ms = Date.now() - began;
    await shot(page, screen + '-offline-home');
    assert.ok(ms < 8000, `took ${ms} ms`);
    return ms + ' ms';
  });

  await offline(`${screen}: a fresh start with no network opens on a round's own page`, async () => {
    const began = await startAgain('#rounds/r4');
    await page.waitForFunction(() => /Royal Durban/.test(document.getElementById('roundDetailBody').textContent), null, { timeout: 30000 });
    const ms = Date.now() - began;
    await shot(page, screen + '-offline-round');
    assert.ok(ms < 8000, `took ${ms} ms`);
    return ms + ' ms';
  });

  await offline(`${screen}: badges work with no network, with their pictures and looks`, async () => {
    await startAgain('#badges');
    await page.waitForFunction(() => /Birdie|Explorer/.test(document.querySelector('#badgesPage')?.textContent || '') && document.querySelectorAll('#badgesPage .bp-badge:not(.off)').length, null, { timeout: 30000 });
    assert.equal(await page.$$eval('#badgesPage .bp-badge svg', (x) => x.length), 57);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#badgesPage .bp-grid')).display), 'grid', 'badges.css is on the device');
    assert.deepEqual(await tooWide(page, '.view.active'), []);
    await page.click('#badgesPage .bp-badge:not(.off)');
    await page.waitForSelector('#badgesPage .bd-rounds a');
    await page.click('#badgesPage .bd-rounds a');
    await page.waitForSelector('#roundDetailBody .rb');
    await shot(page, screen + '-offline-badges');
  });

  await offline(`${screen}: with no network a bar says so`, async () => {
    await page.waitForFunction(() => /You are offline/.test(document.getElementById('offlineBar').textContent) && !document.getElementById('offlineBar').hidden);
  });

  if (options.hasTouch) await offline(`${screen}: the course list in Add round moves with a swipe`, async () => {
    await page.evaluate(() => document.getElementById('addMenuRound').click());
    await page.waitForSelector('#rsResults');
    await page.evaluate(() => {
      const row = '<button type="button" class="rs-row"><span><strong>Course</strong></span></button>';
      document.getElementById('rsResults').innerHTML = row.repeat(25);
      window.scrollTo(0, 0);
    });
    const touch = await context.newCDPSession(page);
    const send = (type, y) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 190, y }] : [] });
    await send('touchStart', 600);
    for (let y = 580; y > 250; y -= 20) await send('touchMove', y);
    await send('touchEnd');
    await page.waitForFunction(() => window.scrollY > 100, null, { timeout: 3000 });
  });

  await offline(`${screen}: a round changed with no network is kept after a restart and sent when it returns`, async () => {
    const score = screen === 'phone' ? 84 : 83;
    const saved = async () => {
      let data;
      await env.withSecurityRulesDisabled(async (c) => (data = (await getDoc(doc(c.firestore(), 'users', uid, 'rounds', 'r4'))).data()));
      return data.score;
    };
    await startAgain('#rounds/r4/edit');
    await page.waitForSelector('#rsScore', { timeout: 30000 });
    await page.fill('#rsScore', String(score));
    await page.click('#roundSave');
    await page.waitForFunction((s) => document.querySelector('#roundDetail.active') && document.getElementById('roundDetailBody').textContent.includes(s), String(score));
    assert.match(await page.textContent('#toast'), /Round updated offline\. It will sync when you are connected/);
    assert.match(await page.textContent('#offlineBar'), /1 round will sync/);
    assert.match(await page.textContent('.rd-hero'), /Waiting to sync/);
    await shot(page, screen + '-offline-saved');
    assert.notEqual(await saved(), score);
    await startAgain('#rounds/r4');
    await page.waitForFunction((s) => document.getElementById('roundDetailBody').textContent.includes(s), String(score));
    await context.setOffline(false);
    for (let i = 0; i < 100 && (await saved()) !== score; i++) await page.waitForTimeout(200);
    assert.equal(await saved(), score);
    await page.waitForFunction(() => /Back online\. 1 round synced/.test(document.getElementById('toast').textContent));
    await shot(page, screen + '-back-online');
    assert.equal(await page.isVisible('#offlineBar'), false);
    assert.doesNotMatch(await page.textContent('.rd-hero'), /Waiting to sync/);
    await context.setOffline(true);
  });

  // Nothing may be wider than the screen: a phone then shows the whole page zoomed out, with the sides cut off.
  const fits = async (what, page_ = page) => {
    const page = page_;
    for (const width of screen === 'phone' ? [320, 360, 412] : [1280]) {
      await page.setViewportSize({ width, height: 780 });
      await page.waitForTimeout(60);
      const wide = await page.evaluate(() => {
        const limit = document.documentElement.clientWidth;
        const scrolls = (el) => el.closest('.sc-scroll');
        return [...document.querySelectorAll('.main *, .modal-backdrop.show *')].filter((el) => el.getClientRects().length && !scrolls(el) && el.getBoundingClientRect().right > limit + 0.5).map((el) => el.className || el.tagName).slice(0, 3);
      });
      const inner = await page.evaluate(() => [window.innerWidth, document.documentElement.scrollWidth]);
      assert.deepEqual([wide, Math.max(...inner)], [[], width], `${what} at ${width}`);
    }
    await page.setViewportSize(options.viewport);
  };

  await offline(`${screen}: a live round scored with no network survives a restart, and is sent when it returns`, async () => {
    const cards = async () => {
      let list;
      await env.withSecurityRulesDisabled(async (c) => (list = (await getDocs(collection(c.firestore(), 'scorecards'))).docs.map((d) => ({ id: d.id, ...d.data() }))));
      return list;
    };
    const until = async (fn, what) => {
      for (let i = 0; i < 100; i++, await page.waitForTimeout(200)) if (await fn()) return;
      throw new Error('timed out waiting for ' + what);
    };
    const tap = (sel) => page.click('#livePage ' + sel);
    const had = (await cards()).length;
    await startAgain();
    await appShown(page);
    await page.evaluate(() => (location.hash = '#live'));
    await page.click('#livePage [data-pick-mine]');
    await page.waitForSelector('#livePage input[name=lvTee]:checked');
    for (const [i, name] of ['Josh', 'Dave', 'Samantha-Jane'].entries()) {
      if (!i) await tap('[data-live-add]');
      await page.click('#playerBody [data-pick-tab=other]');
      await page.fill('#pkName', name);
      await page.click('#pkAdd');
    }
    await fits('the window for players');
    await page.click('#playerBody [data-pick-done]');
    await fits('the start page');
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, screen + '-live-start');
    await page.evaluate(() => window.scrollTo(0, 9999));
    await shot(page, screen + '-live-start-2');
    await tap('[data-live-start]');
    for (let i = 0; i < 9; i++) {
      for (let p = 0; p < 4; p++) await score(page, p, ((i + p) % 3) + 1);
      await tap('[data-live-fix="0"]');
      await tap('[data-live-putts="0:2"]');
      if (i !== 2 && i !== 6) await tap('[data-live-side="centre"][data-player="0"]');
      if (i === 5) await shot(page, screen + '-live-hole-par4');
      if (i === 6) {
        await fits('a hole');
        await shot(page, screen + '-live-hole');
      }
      if (i < 8) await tap('[data-live-step="1"]');
    }
    await startAgain();
    await page.waitForFunction(() => /after hole 9/.test(document.getElementById('liveHome').textContent), null, { timeout: 30000 });
    await shot(page, screen + '-live-home');
    await page.click('#liveHome [data-live-continue]');
    await page.waitForFunction(() => /Hole 9/.test(document.querySelector('.lv-hole').textContent));

    if (options.hasTouch) {
      const touch = await context.newCDPSession(page);
      const swipe = async (from, to) => {
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y: 420 }] });
        for (let s = 1; s <= 5; s++) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from + ((to - from) * s) / 5, y: 422 }] });
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      };
      await swipe(320, 80);
      await page.waitForFunction(() => /Hole 10/.test(document.querySelector('.lv-hole').textContent), null, { timeout: 3000 });
      await swipe(80, 320);
      await page.waitForFunction(() => /Hole 9/.test(document.querySelector('.lv-hole').textContent), null, { timeout: 3000 });
      await tap('[data-live-card]');
      await fits('the whole card');
      await shot(page, screen + '-live-card');
      await tap('.card-tall [data-live-hole="8"] button');
      await page.setViewportSize({ width: 844, height: 390 });
      await page.waitForSelector('#livePage .card-wide', { state: 'visible', timeout: 3000 });
      await shot(page, screen + '-live-landscape');
      const wide = await page.evaluate(() => document.querySelector('.card-wide .sc-scroll').scrollWidth - document.querySelector('.card-wide .sc-scroll').clientWidth);
      assert.ok(wide <= 0, 'all 18 holes fit across: ' + wide);
      await page.setViewportSize(options.viewport);
      await page.waitForSelector('#livePage .lv-hole', { timeout: 3000 });
    }
    for (let i = 9; i < 18; i++) {
      await tap('[data-live-step="1"]');
      await score(page, 0);
    }
    await tap('[data-live-finish]');
    await fits('check and finish');
    await shot(page, screen + '-live-finish');
    await tap('[data-live-done]');
    assert.match(await page.textContent('#toast'), /Round finished offline\. It will sync/);
    await page.waitForSelector('#scorecardsBody .pill.wait');
    await fits('a scorecard');
    await shot(page, screen + '-scorecard');
    await page.click('#scorecardsBody [data-round-go]');
    await page.waitForSelector('#roundDetailBody [data-scorecard]');
    await fits('the round');
    assert.equal((await cards()).length, had, 'nothing has been sent');
    await startAgain('#scorecards');
    await page.waitForSelector('#scorecardsBody [data-scorecard] .pill.wait', { timeout: 30000 });
    await fits('the scorecards');
    await shot(page, screen + '-scorecards');
    await context.setOffline(false);
    let card;
    await until(async () => (card = (await cards()).find((c) => c.status === 'finished')), 'the finished card');
    assert.equal(card.players[3].name, 'Samantha-Jane');
    assert.equal((await cards()).length, had + 1);
    await env.withSecurityRulesDisabled(async (c) => {
      const round = (await getDoc(doc(c.firestore(), 'users', uid, 'rounds', 'sc-' + card.id))).data();
      assert.equal(round.score, card.strokes.slice(0, 18).reduce((a, b) => a + b, 0));
      assert.equal(round.par, 72);
    });
    await page.waitForFunction(() => !document.querySelector('#scorecardsBody .pill.wait'));
  });

  await online(`${screen}: a second phone carries on, and the first, back from no signal, stops without overwriting`, async () => {
    const start = async (p) => {
      await p.evaluate(() => (location.hash = '#live'));
      await p.click('#livePage [data-pick-mine]');
      await p.waitForSelector('#livePage input[name=lvTee]:checked');
      await p.click('#livePage [data-live-start]');
    };
    const play = async (p, holes) => {
      for (let i = 0; i < holes; i++) {
        await score(p, 0);
        await p.click('#livePage [data-live-step="1"]');
      }
    };
    await startAgain();
    await appShown(page);
    await start(page);
    await play(page, 3);
    const other = await browser.newContext(options);
    const second = await other.newPage();
    watch(second);
    await second.goto(url);
    await second.fill('#authEmail', email);
    await second.fill('#authPassword', 'secret1');
    await second.click('#authSubmit');
    await appShown(second);
    await second.waitForFunction(() => /up to hole 3/.test(document.getElementById('liveHome').textContent), null, { timeout: 15000 });
    await context.setOffline(true);
    await play(page, 3);
    await second.click('#liveHome [data-live-continue]');
    await second.click('.dlg [data-dlg=ok]');
    await second.waitForSelector('#livePage .lv-hole');
    await score(second, 0);
    await second.click('#livePage [data-live-card]');
    await second.waitForTimeout(1000);
    const finished = screen === 'desktop'; // one screen finishes the round with no signal, the other is still playing
    if (finished) {
      await page.click('#livePage [data-live-card]');
      await page.click('#livePage [data-live-finish]');
      await page.click('#livePage [data-live-done]');
    }
    await context.setOffline(false);
    if (finished) {
      await page.waitForFunction(() => /was not sent/.test(document.querySelector('.dlg')?.textContent), null, { timeout: 60000 });
      await page.click('.dlg [data-dlg=ok]');
      assert.match(await page.textContent('#scorecardsBody'), /In progress/, 'the card of the other phone is shown');
    } else await page.waitForFunction(() => /moved to another phone/.test(document.getElementById('livePage').textContent), null, { timeout: 60000 });
    await shot(page, screen + '-live-moved');
    await env.withSecurityRulesDisabled(async (c) => {
      const playing = (await getDocs(collection(c.firestore(), 'scorecards'))).docs.map((d) => d.data()).filter((d) => d.status === 'playing');
      assert.deepEqual([playing.length, playing[0].turn, playing[0].strokes[5]], [1, 2, null]);
    });
    await second.click('#livePage [data-live-finish]');
    await second.click('#livePage [data-live-discard]');
    await second.click('.dlg [data-dlg=ok]');
    await second.waitForFunction(() => document.querySelector('#scorecards.active'));
    await second.waitForTimeout(800);
    await other.close();
    if (!finished) await page.click('#livePage [data-live-close]');
    await context.setOffline(true);
  });

  await offline(`${screen}: the install button shows when the browser offers it, and asks once`, async () => {
    await startAgain();
    await appShown(page);
    await page.evaluate(() => (location.hash = '#settings'));
    assert.equal(await page.isVisible('#installBtn'), false);
    await page.evaluate(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true });
      event.prompt = () => (window.asked = (window.asked || 0) + 1);
      event.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(event);
    });
    await page.click('#installBtn');
    await page.waitForFunction(() => /using the installed app/.test(document.getElementById('installNote').textContent));
    assert.equal(await page.evaluate(() => window.asked), 1);
    assert.equal(await page.isVisible('#installBtn'), false);
  });

  await offline(`${screen}: the game page opens with no network`, async () => {
    const game = await context.newPage();
    await game.goto(url + 'game/?seed=abc');
    await game.waitForFunction(() => Boolean(window.handiGolf));
    await game.close();
  });

  await online(`${screen}: a deploy never changes the open page, and the next start gets it`, async () => {
    await context.setOffline(false);
    await startAgain();
    await appShown(page);
    const old = version;
    version = screen === 'phone' ? '20990101-1' : '20990101-2';
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      const before = registration.active;
      await registration.update();
      while (registration.active === before || registration.active.state !== 'activated') await new Promise((r) => setTimeout(r, 50));
    });
    assert.equal(await versionOf(page), old);
    // A script the open page asks for again is still its own version, not the new one.
    const text = await page.evaluate(async (v) => (await fetch('js/app.js?v=' + v)).text(), old);
    assert.ok(text.includes('?v=' + old) && !text.includes('?v=' + version));
    await context.setOffline(true);
    await startAgain();
    await appShown(page);
    assert.equal(await versionOf(page), version, 'the new version, with no network');
    const mixed = await page.evaluate((v) => performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.includes('?v=') && !n.endsWith(v)), version);
    assert.deepEqual(mixed, []);
  });

  await online(`${screen}: Check for updates says when there is none, and otherwise starts the new version`, async () => {
    await startAgain('#settings');
    await page.waitForSelector('#updateBtn');
    const note = (re) => page.waitForFunction((s) => new RegExp(s).test(document.getElementById('updateNote').textContent), re, { timeout: 30000 });
    await page.click('#updateBtn');
    await note('You have the latest version');
    assert.deepEqual(await tooWide(page, '#updatePanel'), []);
    await context.setOffline(true);
    await page.click('#updateBtn');
    await note('Could not check');
    await context.setOffline(false);
    version = screen === 'phone' ? '20990102-1' : '20990102-2';
    await page.click('#updateBtn');
    await note('Handi is updated to version ' + version);
    assert.equal(await versionOf(page), version);
    assert.equal(await page.evaluate(() => location.hash), '#settings');
    // one that was saved in the background while the page stayed open
    version = screen === 'phone' ? '20990103-1' : '20990103-2';
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      const before = registration.active;
      await registration.update();
      while (registration.active === before || registration.active.state !== 'activated') await new Promise((r) => setTimeout(r, 50));
    });
    await page.click('#updateBtn');
    await note('Handi is updated to version ' + version);
  });

  // Bars but no data: requests neither answer nor fail (see startAuth in js/firebase.js).
  await online(`${screen}: a start on a signal that never answers still opens`, async () => {
    await context.setOffline(false);
    await context.route((u) => u.host === authHost || u.host === `${host}:${port}` || /apis\.google\.com|googleapis\.com/.test(u.host), () => {});
    const began = await startAgain();
    await appShown(page);
    const ms = Date.now() - began;
    await page.waitForFunction(() => /You are offline/.test(document.getElementById('offlineBar').textContent), null, { timeout: 15000 });
    await context.unrouteAll();
    assert.ok(ms < 8000, `took ${ms} ms`);
    return ms + ' ms';
  });

  await online(`${screen}: signing out returns to a sign-in screen whose Google button opens its pop-up`, async () => {
    await startAgain();
    await appShown(page);
    await page.evaluate(() => document.getElementById('signOutNav').click());
    await page.waitForFunction(() => localStorage.getItem('handi.signedIn') === null);
    await page.waitForTimeout(1500); // the page starts afresh
    await page.waitForSelector('#authForms:not([hidden]) #authGoogle');
    const [popup] = await Promise.all([page.waitForEvent('popup'), page.click('#authGoogle')]);
    await popup.close();
    await page.fill('#authEmail', email);
    await page.fill('#authPassword', 'secret1');
    await page.waitForFunction(() => !document.getElementById('authSubmit').disabled, null, { timeout: 30000 });
    await page.click('#authSubmit');
    await appShown(page);
  });

  /* Joining: the page signed in above scores, Ann is a friend, Guy has never met them. */
  const at = async (path) => {
    let data;
    await env.withSecurityRulesDisabled(async (c) => (data = (await getDoc(doc(c.firestore(), path))).data()));
    return data;
  };
  const list = async (path) => {
    let docs;
    await env.withSecurityRulesDisabled(async (c) => (docs = (await getDocs(collection(c.firestore(), path))).docs.map((d) => ({ id: d.id, ...d.data() }))));
    return docs;
  };
  const wait = async (fn, what) => {
    for (let i = 0; i < 100; i++, await new Promise((r) => setTimeout(r, 200))) {
      const found = await fn();
      if (found) return found;
    }
    throw new Error('timed out waiting for ' + what);
  };
  const text = (p, sel, re, timeout = 20000) => p.waitForFunction(([s, r]) => new RegExp(r).test(document.querySelector(s)?.textContent.replace(/\s+/g, ' ')), [sel, re.source], { timeout }).catch(async (e) => { throw new Error(`${e.message} waiting for ${re}, shown: ${(await p.evaluate((s) => location.hash + ' ' + (document.querySelector('.dlg')?.innerText || '') + ' | ' + (document.querySelector(s)?.innerText || ''), sel)).replace(/\s+/g, ' ').slice(0, 900)}`); });
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  /** Gives one page its own version of a file. The context must not have a service worker, which would answer first. */
  const servedAs = (p, file, change) => p.route((u) => u.pathname === '/handi/js/' + file, (route) => route.fulfill({ contentType: 'text/javascript', body: change(String(bodyOf('/handi/js/' + file))) }));
  const person = async (name, extra = {}) => {
    const mail = `${name.toLowerCase()}-${screen}-${Date.now()}@example.com`;
    const id = await signUp(mail);
    const code = (name + screen + 'ABCDEFGH').toUpperCase().slice(0, 8);
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      await setDoc(doc(db, 'users', id, 'game/profile'), { name, code });
      await setDoc(doc(db, 'friendCodes', code), { uid: id, name });
      await setDoc(doc(db, 'users', id, 'game/playing'), { on: true });
    });
    const mine = await browser.newContext({ ...options, ...extra });
    const p = await mine.newPage();
    watch(p);
    return { id, name, mail, context: mine, page: p, open: async (hash = '') => {
      await p.goto(url + hash);
      await p.fill('#authEmail', mail);
      await p.fill('#authPassword', 'secret1');
      if (!hash) await p.click('#authSubmit');
      if (hash) {
        // a link starts on Create account, and finds out that this person has one
        await p.check('#authTerms');
        await p.click('#authSubmit');
        await text(p, '#authError', /already have an account/);
        await p.click('#authSubmit');
      }
      await p.waitForSelector('.shell:not([hidden])', { timeout: 30000 });
    } };
  };
  let ann, guy, joinedId;

  await t(`${screen}: joining: a friend picked with no signal is invited when it returns, and the code works then`, async () => {
    [ann, guy] = await Promise.all([person('Ann'), person('Guy')]);
    const pair = [uid, ann.id].sort();
    await env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), 'friendships', pair.join('_')), { users: pair, requestedBy: uid, status: 'accepted', names: { [ann.id]: 'Ann', [uid]: 'Kyle' } }));
    await context.setOffline(false);
    const had = new Set((await list('scorecards')).map((c) => c.id));
    await page.evaluate(() => (location.hash = '#live'));
    await page.click('#livePage [data-pick-mine]');
    await page.waitForSelector('#livePage input[name=lvTee]:checked');
    await page.click('#livePage [data-live-add]');
    await page.waitForSelector(`#playerBody [data-pick-friend="${ann.id}"]`);
    await context.setOffline(true);
    await page.click(`#playerBody [data-pick-friend="${ann.id}"]`);
    await fits('the friends tab');
    await shot(page, screen + '-picker-friends');
    await page.click('#playerBody [data-pick-tab=other]');
    await page.fill('#pkName', 'Bartholomew-James');
    await fits('the names tab');
    await shot(page, screen + '-picker-names');
    await page.click('#playerBody [data-pick-done]');
    await fits('choosing friends');
    await page.evaluate(() => window.scrollTo(0, 9999));
    await shot(page, screen + '-join-start');
    await page.click('#livePage [data-live-start]');
    await page.waitForSelector('#livePage .jn-banner');
    await fits('the first hole');
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, screen + '-join-hole');
    await page.click('#livePage [data-live-card]');
    await text(page, '#livePage .jn-ticket', /Works once this phone has signal/);
    await context.setOffline(false);
    joinedId = (await wait(async () => (await list('scorecards')).find((c) => !had.has(c.id)), 'the card')).id;
    await wait(() => at(`users/${ann.id}/scorecards/${joinedId}`), 'the invite');
    await text(page, '#livePage .jn-share', /Join with this code.*Ann ?Invited/);
    await fits('sharing');
    await page.click('#livePage .jn-share [data-join=pick]');
    await fits('inviting');
    await shot(page, screen + '-picker-invite');
    await page.click('#playerBody [data-pick-tab=other]');
    await fits('inviting with the link');
    await shot(page, screen + '-picker-link');
    await page.click('#playerBody [data-pick-done]');
    await page.locator('.jn-share').scrollIntoViewIfNeeded();
    await shot(page, screen + '-join-share');
  });

  await t(`${screen}: joining: a friend joins with no signal, and somebody new joins from the link after signing in`, async () => {
    const code = (await page.textContent('#livePage .jn-ticket b')).replace(' ', '');
    await Promise.all([
      (async () => {
        await ann.open();
        await text(ann.page, '#liveHome', /added you to a scorecard.*you are Ann/);
        await fits('an invite', ann.page);
        await shot(ann.page, screen + '-join-invite');
        // the site has to be saved on her phone first: losing signal halfway stops that until the next visit
        await ann.page.evaluate(async () => { await navigator.serviceWorker.ready; }); // waitForFunction does not wait for an async answer
        await ann.context.setOffline(true);
        await ann.page.click('#liveHome [data-join=accept]');
        await text(ann.page, '#scorecardsBody', /You are Ann/);
        await ann.context.setOffline(false);
        await wait(async () => (await at(`scorecards/${joinedId}/people/${ann.id}`))?.name === 'Ann', 'Ann to join');
      })(),
      (async () => {
        await guy.open('#join/' + code);
        await guy.page.waitForSelector('.jn-tile', { timeout: 30000 });
        assert.deepEqual(await guy.page.$$eval('.jn-tile strong', (x) => x.map((n) => n.textContent)), ['Bartholomew-James', 'I did not play']);
        await guy.page.click('.jn-tile');
        await fits('the Join page', guy.page);
        await shot(guy.page, screen + '-join-page');
        await guy.page.click('#joinPage [data-join=go]');
        await text(guy.page, '#scorecardsBody', /You are Bartholomew-James/);
      })(),
    ]);
    await text(page, '#livePage .jn-share', /2 of 2 joined/);
    await fits('a card that was joined', guy.page);
    await shot(guy.page, screen + '-join-card');
  });

  await t(`${screen}: joining: both follow the round, and are offered their score when it is finished`, async () => {
    const tap = (sel) => page.click('#livePage ' + sel);
    const at_ = await page.evaluate(() => document.querySelector('.card-tall [data-live-hole="0"] button') && getComputedStyle(document.querySelector('.card-tall')).display !== 'none');
    await tap(`${at_ ? '.card-tall' : '.card-wide'} [data-live-hole="0"] button`);
    for (let i = 0; i < 18; i++) {
      for (let p = 0; p < 3; p++) await score(page, p, p === 1 && i < 4 ? 2 : 1);
      if (i === 5) await text(ann.page, '#scorecardsBody', /after hole 3/);
      if (i < 17) await tap('[data-live-step="1"]');
    }
    await context.setOffline(true);
    await tap('[data-live-finish]');
    await tap('[data-live-done]');
    await context.setOffline(false);
    await Promise.all([ann, guy].map((x) => x.page.waitForSelector('#scorecardsBody [data-join=add]', { timeout: 30000 })));
    await fits('the offer on a card', guy.page);
    await shot(guy.page, screen + '-join-table');
    await page.waitForSelector('#scorecardsBody .jn-share .joined');
    await fits('the owner\'s card');
    await page.locator('#scorecardsBody .jn-share').scrollIntoViewIfNeeded();
    await shot(page, screen + '-join-owner');
  });

  await t(`${screen}: joining: a score added twice with no signal, and again after a restart, is one round`, async () => {
    await guy.page.click('[data-join-set][value=men]');
    await guy.page.click('#scorecardsBody [data-join=add]:not([disabled])');
    await wait(() => at(`users/${guy.id}/rounds/sc-${joinedId}`), 'the round of the new player');
    await ann.page.evaluate(() => (location.hash = '#home'));
    await ann.page.waitForSelector('#liveHome [data-join=add]');
    await fits('the offer on Home', ann.page);
    await shot(ann.page, screen + '-join-offer');
    await ann.page.evaluate(() => document.querySelector('.sidebar [data-view=scorecards]').click());
    await fits('the scorecards', ann.page);
    await shot(ann.page, screen + '-join-list');
    await ann.page.click('#scorecardsBody [data-scorecard]');
    await ann.page.click('[data-join-set][value=women]');
    await ann.page.waitForSelector('#scorecardsBody [data-join=add]:not([disabled])');
    await ann.context.setOffline(true);
    await ann.page.evaluate(() => { const b = document.querySelector('#scorecardsBody [data-join=add]'); b.click(); b.click(); });
    await ann.page.waitForSelector('#scorecardsBody [data-round-go]', { timeout: 20000 });
    assert.match(await ann.page.textContent('#toast'), /offline/i);
    await ann.page.reload();
    await text(ann.page, '#scorecardsBody', /Your score is in your rounds/, 15000).catch(async (e) => { throw new Error(e.message + ' shown: ' + (await ann.page.evaluate(() => location.hash + ' ' + document.body.innerText.slice(0, 600))).replace(/\s+/g, ' ')); });
    assert.equal(await ann.page.isVisible('#scorecardsBody [data-join=add]'), false);
    await ann.context.setOffline(false);
    const round = await wait(() => at(`users/${ann.id}/rounds/sc-${joinedId}`), 'the round');
    assert.deepEqual([round.score, round.ratingSet], [76, 'women']);
    assert.equal((await list(`users/${ann.id}/rounds`)).length, 1);
  });

  await t(`${screen}: joining: the finished card becomes a picture to share or download`, async () => {
    if (options.hasTouch) await page.evaluate(() => {
      navigator.canShare = () => true;
      navigator.share = async (x) => (window.shared = { text: x.text, type: x.files[0].type, size: x.files[0].size });
    });
    await page.click('#scorecardsBody [data-join=picture]');
    await page.waitForFunction(() => document.querySelector('#pictureBody img')?.naturalWidth === 1080);
    await fits('the picture');
    await shot(page, screen + '-picture-window');
    const image = await page.evaluate(async () => {
      const bytes = new Uint8Array(await (await fetch(document.querySelector('#pictureBody img').src)).arrayBuffer());
      return btoa(bytes.reduce((s, b) => s + String.fromCharCode(b), ''));
    });
    if (process.env.SHOTS) writeFileSync(join(process.env.SHOTS, screen + '-picture.png'), Buffer.from(image, 'base64'));
    if (options.hasTouch) {
      await page.click('#pictureBody [data-join=picture-share]');
      const sent = await page.waitForFunction(() => window.shared).then((x) => x.jsonValue());
      assert.match(sent.text, /^Our round at Royal Durban\. .*\/handi\/#join\/[A-Z0-9]{8}$/);
      assert.ok(sent.type === 'image/png' && sent.size > 20000 && sent.size < 1e6, JSON.stringify(sent));
    } else {
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('#pictureBody [data-join=picture-save]')]);
      assert.match(download.suggestedFilename(), /^royal-durban-.*\.png$/);
      await page.click('#pictureOverlay [data-close]');
    }
    await page.waitForFunction(() => !document.querySelector('#pictureOverlay.show'));
  });

  await t(`${screen}: joining: head to head shows the round to both, works with no signal, and fits with many rounds and long names`, async () => {
    const pages = async (p, name, root) => {
      if (!process.env.SHOTS) return;
      for (const width of screen === 'phone' ? [320, 360] : [1280]) {
        await p.setViewportSize({ width, height: 860 });
        await p.waitForTimeout(300);
        await p.locator(root).screenshot({ path: join(process.env.SHOTS, `${screen}-${width}-${name}.png`) });
      }
      await p.setViewportSize(options.viewport);
    };
    const tab = (p) => p.evaluate(() => (location.hash = '#analysis/head-to-head'));
    // the owner and Ann, each from their own side: Ann had 76 to 72
    await tab(page);
    await text(page, '#versusBody', /Ann ?1 round together.*Won by 4 on strokes/);
    await fits('head to head after one round');
    await pages(page, 'versus-tab-one', '#versus');
    await tab(ann.page);
    await text(ann.page, '#versusBody', /Kyle ?1 round together.*Lost by 4 on strokes/);
    await ann.page.click('#versusBody [data-vs-friend]');
    await text(ann.page, '#friendsPage .vs-panel', /You and Kyle.*Lost by 4.*76 against 72 over 18 holes/);
    await fits('one round on a friend\'s page', ann.page);
    await pages(ann.page, 'versus-friend-one', '#friendsPage .vs-panel');
    // more rounds, every kind of result, and a second friend with the longest name
    const other = 'versus-' + screen;
    const pair = [uid, other].sort();
    const ids = [];
    const { newFormat } = await import('../../js/formats.js');
    const course = 'Bartholomew Championship Golf Links and Country Club';
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      await setDoc(doc(db, 'friendships', pair.join('_')), { users: pair, requestedBy: uid, status: 'accepted', names: { [other]: 'Maximiliana-Constantinopoulou-Wetherby', [uid]: 'Kyle' } });
      for (let k = 0; k < 9; k++) {
        const id = `versus-${screen}-${k}`;
        ids.push(id);
        const four = k % 3 === 2;
        const count = four ? 4 : 3;
        const strokes = Array.from({ length: count }, (_, p) => PARS.map((par, i) => (k === 4 && i > 8 ? null : par + ((i * 7 + p * 5 + k * 3) % 4) + (p === 2 && i % 3 === 0 ? 1 : 0)))).flat();
        await setDoc(doc(db, 'scorecards', id, 'claimed/1'), { uid: k === 7 ? other : ann.id });
        if (k !== 7) await setDoc(doc(db, 'scorecards', id, 'claimed/2'), { uid: other });
        await setDoc(doc(db, 'scorecards', id), {
          ownerUid: uid, courseId: 'royaldurban', courseName: k % 2 ? course : 'Royal Durban', date: `2026-11-0${k + 1}`, startedAt: k + 1, status: 'finished', holes: 18, first: 1, pars: PARS, strokeIndex: PARS.map((_, i) => i + 1),
          typed: '', extras: true, hole: 17, turn: 1, device: 'x', updatedAt: new Date(),
          format: { ...newFormat(four ? 'match' : k % 2 ? 'skins' : 'stableford', { players: count }), ...(k === 3 ? { shots: [12, 20, 31] } : {}) },
          players: ['Kyle', 'Ann', 'Maximiliana-Constantin', 'Bob'].slice(0, count).map((name, p) => ({ name, teeId: 'white', teeName: 'White', ...(p ? {} : { uid }) })),
          strokes, putts: strokes.map(() => null), fairways: strokes.map(() => null),
        });
      }
    });
    await tab(page);
    await text(page, '#versusBody', /Ann ?9 rounds together/);
    await text(page, '#versusBody', /Maximiliana-Constantinopoulou-Wetherby ?9 rounds together/);
    await fits('head to head');
    await pages(page, 'versus-tab', '#versus');
    // with no signal, after a restart, from what the device keeps
    await context.setOffline(true);
    await page.reload();
    await text(page, '#versusBody', /Ann ?9 rounds together/);
    await page.click(`#versusBody [data-vs-friend="${ann.id}"]`);
    await text(page, '#friendsPage .vs-panel', /You and Ann.*9 rounds together.*With shots.*Holes.*Games.*As partners.*The last 5 rounds/);
    await context.setOffline(false);
    await fits('a friend\'s page with head to head');
    await pages(page, 'versus-friend', '#friendsPage .vs-panel');
    await page.click('#friendsPage .vs-list button');
    await page.waitForFunction(() => /^#scorecards\/./.test(location.hash));
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      await Promise.all(ids.flatMap((id) => [deleteDoc(doc(db, 'scorecards', id)), ...[1, 2].map((n) => deleteDoc(doc(db, 'scorecards', id, 'claimed', String(n))))]));
      await deleteDoc(doc(db, 'friendships', pair.join('_')));
    });
    await page.evaluate((id) => (location.hash = '#scorecards/' + id), joinedId);
    await page.waitForSelector('#scorecardsBody .jn-share');
  });

  await t(`${screen}: joining: somebody with no account goes from the link to having the scorecard`, async () => {
    const code = (await page.textContent('#scorecardsBody .jn-ticket b')).replace(' ', '');
    const mine = await browser.newContext(options);
    let p = await mine.newPage();
    watch(p);
    await p.goto(url + '#join/' + code);
    await p.waitForSelector('#authInvite:not([hidden])', { timeout: 30000 });
    assert.equal(await p.textContent('#authSubmitText'), 'Create account');
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.equal(wide, 0);
    await shot(p, screen + '-link-signup');
    await p.close(); // off to look something up
    p = await mine.newPage();
    watch(p);
    await p.goto(url);
    await p.waitForSelector('#authInvite:not([hidden])', { timeout: 30000 });
    await p.fill('#authEmail', `new-${screen}-${Date.now()}@example.com`);
    await p.fill('#authPassword', 'secret1');
    await p.check('#authTerms');
    await p.click('#authSubmit');
    await p.click('.jn-tile:last-child', { timeout: 30000 }); // everybody who played has joined already
    await p.click('#joinPage [data-join=go]');
    await text(p, '#scorecardsBody', /You joined to look/);
    await mine.close();
  });

  await t(`${screen}: joining: the page says it needs signal, and that a code is wrong`, async () => {
    await guy.context.setOffline(true);
    await guy.page.evaluate(() => (location.hash = '#join/ABCD9999'));
    await text(guy.page, '#joinPage', /Joining needs signal/);
    await guy.context.setOffline(false);
    await wait(async () => { await guy.page.click('[data-join=retry]', { timeout: 500 }).catch(() => {}); return /does not open/.test(await guy.page.textContent('#joinPage')); }, 'the answer');
    await fits('a wrong code', guy.page);
  });

  await t(`${screen}: joining: an account that is deleted leaves the cards it joined, and takes its own cards along`, async () => {
    const wipe = (p) => p.evaluate(async () => (await import(document.querySelector('script[src*="app.js"]').src.replace('app.js', 'firebase.js'))).deleteAccount());
    await wipe(guy.page);
    assert.equal(await at(`scorecards/${joinedId}/people/${guy.id}`), undefined);
    assert.equal(await at(`scorecards/${joinedId}/claimed/2`), undefined);
    assert.equal((await at(`scorecards/${joinedId}`)).players[2].name, 'Deleted player');
    await text(page, '#scorecardsBody', /Deleted player/);
    // Ann scores a card of her own, which Kyle is on
    const codes = (await list('scorecardCodes')).length;
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      await setDoc(doc(db, 'scorecards/hers' + screen), { ...(await at(`scorecards/${joinedId}`)), ownerUid: ann.id });
      await setDoc(doc(db, 'scorecardCodes/HERS' + screen.slice(0, 4).toUpperCase()), { cardId: 'hers' + screen, ownerUid: ann.id });
      await setDoc(doc(db, `users/${uid}/scorecards/hers${screen}`), { ownerUid: ann.id, ownerName: 'Ann', courseName: 'Royal Durban', date: '2026-12-22', player: 1, joined: true });
      await setDoc(doc(db, `scorecards/hers${screen}/people/${uid}`), { name: 'Kyle', player: 1 });
      await setDoc(doc(db, `scorecards/hers${screen}/claimed/1`), { uid });
    });
    await wipe(ann.page);
    for (const path of [`scorecards/hers${screen}`, `users/${uid}/scorecards/hers${screen}`, `scorecards/hers${screen}/people/${uid}`, `scorecards/hers${screen}/claimed/1`, `users/${ann.id}/scorecards/${joinedId}`, `scorecards/${joinedId}/people/${ann.id}`]) assert.equal(await at(path), undefined, path);
    assert.equal((await list('scorecardCodes')).length, codes);
    await Promise.all([ann.context.close(), guy.context.close()]);
  });

  /* A friend's handicap in the window for a game, from what their own phone published. */
  const SCORES = [92, 90, 88, 95, 86];
  const friendOf = async (name, extra) => {
    const p = await person(name, extra);
    await env.withSecurityRulesDisabled(async (c) => {
      const pair = [uid, p.id].sort();
      await setDoc(doc(c.firestore(), 'friendships', pair.join('_')), { users: pair, requestedBy: uid, status: 'accepted', names: { [uid]: 'Kyle', [p.id]: name } });
    });
    return p;
  };
  const giveRounds = (id, scores) => env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'users', id), { useCourseRatings: false, useCustomSelection: false, customBestCount: 8, customWindowCount: 20, ratingSet: 'men' });
    for (const [i, score] of scores.entries()) await setDoc(doc(db, 'users', id, 'rounds', 'r' + i), { date: `2026-10-0${i + 1}`, courseId: 'royaldurban', teeId: 'white', courseName: 'Royal Durban', teeName: 'White', holes: 18, ratingSet: 'men', score, par: 72, qualifying: true, notes: '' });
  });
  const shares = (p) => at('sharedStats/' + p.id);
  const publishes = (p) => wait(async () => typeof (await shares(p))?.handicap === 'number', p.name + '\'s handicap to be published');
  /** Opens the window for a game on the start page; what the friend's handicap says after `ms`, or as soon as it has one. */
  const handicapShown = async (ms = 3000) => {
    await page.click('#livePage [data-live-game]');
    await page.click('#formatBody [data-format=match]');
    if (!(await page.isChecked('#formatBody [data-format-switch]'))) await page.click('#formatBody [data-format-switch]');
    await page.waitForFunction(() => document.getElementById('fpHandicap1').value !== '', null, { timeout: ms }).catch(() => {});
    const shown = await page.inputValue('#fpHandicap1');
    await page.click('#formatOverlay [data-close]');
    return shown;
  };
  const pick = async (p) => {
    await page.evaluate(() => (location.hash = '#live'));
    await page.waitForSelector('#livePage .live-start');
    while (await page.$('#livePage [data-live-drop]')) await page.click('#livePage [data-live-drop]');
    if (await page.$('#livePage [data-live-course]')) await page.click('#livePage [data-live-course]'); // kept from the last time
    await page.click('#livePage [data-pick-mine]');
    await page.waitForSelector('#livePage input[name=lvTee]:checked');
    await page.click('#livePage [data-live-add]');
    await page.click(`#playerBody [data-pick-friend="${p.id}"]`);
    await page.click('#playerBody [data-pick-done]');
  };
  const leaveStart = () => page.click('#livePage [data-live-cancel]');

  await t(`${screen}: joining: a friend's handicap shows as soon as they have published it`, async () => {
    const p = await friendOf('Bob');
    await giveRounds(p.id, SCORES);
    await pick(p);
    assert.equal(await handicapShown(1500), '', 'nothing published yet');
    await p.open();
    await publishes(p);
    assert.match(await handicapShown(), /^[0-9.]+$/);
    await leaveStart();
    await p.context.close();
  });

  await t(`${screen}: joining: a friend picked with no signal gets their handicap when it is back`, async () => {
    const p = await friendOf('Cyd');
    await giveRounds(p.id, SCORES);
    await p.open();
    await publishes(p);
    await page.evaluate(() => (location.hash = '#live'));
    await page.waitForSelector('#livePage .live-start');
    await wait(() => page.evaluate(async (id) => (await import(document.querySelector('script[src*="app.js"]').src.replace('app.js', 'social.js'))).getFriends().some((f) => f.uid === id), p.id), 'the friend');
    await context.setOffline(true);
    await pick(p);
    assert.equal(await handicapShown(1500), '');
    // the same question from Friends, which takes an answer from the last minute
    const asked = () => page.evaluate(async (id) => (await import(document.querySelector('script[src*="app.js"]').src.replace('app.js', 'social.js'))).fetchShared(id), p.id);
    assert.equal(await asked(), null);
    await context.setOffline(false);
    const began = Date.now();
    await wait(asked, 'an answer');
    assert.ok(Date.now() - began < 20000, 'a failed request was kept as an answer');
    assert.match(await handicapShown(), /^[0-9.]+$/);
    await leaveStart();
    await p.context.close();
  });

  // These two mostly wait, each in a browser of its own, so they run together.
  const wait1 = t(`${screen}: joining: a friend who opened Handi with no signal publishes their handicap when it is back`, async () => {
    const p = await friendOf('Eve');
    await giveRounds(p.id, SCORES.slice(0, 1));
    await p.open();
    await wait(() => shares(p), 'publishing');
    await p.page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await p.context.setOffline(true);
    await p.page.reload();
    await p.page.waitForSelector('.shell:not([hidden])', { timeout: 30000 });
    await pause(3000);
    await p.context.setOffline(false);
    await giveRounds(p.id, SCORES);
    await publishes(p);
    await p.context.close();
  });

  const wait2 = t(`${screen}: joining: while the name cannot be read, nothing is published under a stand-in`, async () => {
    const p = await friendOf('Zed', { serviceWorkers: 'block' });
    await giveRounds(p.id, SCORES);
    await p.page.addInitScript(() => (window.unread = true));
    await servedAs(p.page, 'game-firebase.js', (text) => {
      const changed = text.replace("const snap = await getDoc(gameDoc('profile'));", "if (window.unread) throw Object.assign(new Error('no signal'), { code: 'unavailable' });\n$&");
      assert.notEqual(changed, text);
      return changed;
    });
    await p.open();
    await pause(7000); // it is published two seconds after the last thing has loaded
    assert.equal((await shares(p))?.name, undefined);
    assert.equal(await at('playerDirectory/' + p.id), undefined);
    await p.page.evaluate(() => (window.unread = false));
    await publishes(p);
    assert.equal((await shares(p)).name, 'Zed');
    await p.context.close();
  });
  await Promise.all([wait1, wait2]);

  await t(`${screen}: joining: three people join before the start, the scorer starts with no signal, and their cards open when it is back`, async () => {
    const [fay, max, ola] = await Promise.all([friendOf('Fay'), person('Maximiliana-Josephine'), person('Ola')]);
    await giveRounds(fay.id, SCORES);
    await pick(fay);
    await page.click('#livePage [data-live-add]');
    await page.click('#playerBody [data-pick-tab=other]');
    for (const name of ['Max', 'Nobody']) {
      await page.fill('#pkName', name);
      await page.click('#pkAdd');
    }
    await page.click('#playerBody [data-pick-done]');
    await page.click('#livePage [data-live-invite]');
    const code = (await (await page.waitForSelector('#livePage .jn-ticket b', { timeout: 30000 })).textContent()).replace(' ', '');
    const small = async (p, what, name) => {
      await p.setViewportSize({ width: 320, height: 568 });
      await fits(what, p);
      await p.evaluate((x) => document.querySelector(x)?.scrollIntoView({ block: 'center' }), '#livePage .live-start .lv-group, #joinPage .lv-part');
      await shot(p, `${screen}-${name}`);
      await p.setViewportSize(options.viewport);
    };
    const waiting = (p) => text(p, '#joinPage', /Waiting for .* to start/);
    // one after the other: each signs in for the first time
    await fay.open('#join/' + code);
    await text(fay.page, '#joinPage', /Your handicap \([0-9.]+\) goes on the card/, 30000);
    await small(fay.page, 'joining before the start', 'lobby-join');
    await fay.page.click('#joinPage [data-join=wait]');
    await waiting(fay.page);
    await max.open('#join/' + code);
    await max.page.click('#joinPage .jn-tile:has-text("Max")', { timeout: 30000 });
    assert.ok(!/Your handicap/.test(await max.page.textContent('#joinPage')), 'nothing about a handicap without one');
    await max.page.click('#joinPage [data-join=wait]');
    await waiting(max.page);
    await ola.open('#join/' + code);
    await ola.page.click('#joinPage .jn-tile:has(input[value=look])', { timeout: 30000 });
    await ola.page.click('#joinPage [data-join=wait]');
    await text(ola.page, '#joinPage', /You joined to look.*Waiting for/);
    await text(page, '#livePage .lv-group', /Fay ?Joined.*Maximiliana-Josephine ?Joined/);
    await text(ola.page, '#joinPage', /Fay.*Maximiliana-Josephine/); // who waits sees who else is in
    await small(ola.page, 'waiting', 'lobby-wait');
    await small(page, 'the start with people who joined', 'lobby-start');
    // Handi is closed and opened again with no signal: the page is as it was, and starts at once
    const had = new Set((await list('scorecards')).map((c) => c.id));
    await context.setOffline(true);
    await page.reload();
    await text(page, '#livePage .lv-group', /Fay ?Joined.*Maximiliana-Josephine ?Joined/, 30000);
    assert.equal((await page.textContent('#livePage .jn-ticket b')).replace(' ', ''), code);
    assert.equal(await page.inputValue('#livePage [data-live-name]'), 'Nobody');
    await page.click('#livePage [data-live-start]');
    await text(page, '#livePage', /Hole 1/);
    await pause(1500);
    for (const x of [fay, max, ola]) await waiting(x.page);
    await context.setOffline(false);
    await Promise.all([[fay, /You are Fay/], [max, /You are Maximiliana-Josephine/], [ola, /You joined to look/]].map(([x, re]) => text(x.page, '#scorecardsBody', re, 60000)));
    const card = (await list('scorecards')).find((c) => !had.has(c.id));
    assert.deepEqual(card.players.slice(1).map((x) => [x.name, 'handicap' in x]), [['Fay', true], ['Maximiliana-Josephine', false], ['Nobody', false]]);
    assert.equal((await list('lobbies')).length, 0);
    await text(max.page, '#scorecardsBody', /Handicap [0-9.]+/);
    await small(max.page, 'the card with handicaps', 'lobby-card');
    await page.click('#livePage [data-live-card]');
    await text(page, '#livePage .jn-share', /2 of 3 joined.*Nobody ?Not joined.*Ola ?Joined to look/);
    await page.click('#livePage [data-live-finish]');
    await page.click('#livePage [data-live-discard]');
    await page.click('.dlg [data-dlg=ok]');
    await Promise.all([fay, max, ola].map((x) => x.context.close()));
  });

  /* Games on a live round: the page signed in above scores, Cat is a friend. */
  let cat, gameId;
  const gameText = (p, sel) => p.evaluate((x) => document.querySelector(x)?.textContent.replace(/\s+/g, ' ').trim() ?? '', sel);
  /** Do all the score buttons show without scrolling on the smallest phone, above the bar at the bottom? */
  const underBar = [];
  const inReach = async (what) => {
    if (screen !== 'phone') return;
    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(() => window.scrollTo(0, 0));
    const [bottom, foot] = await page.evaluate(() => [Math.max(...[...document.querySelectorAll('.hb-sc .hb-k')].map((x) => x.getBoundingClientRect().bottom)), document.querySelector('#livePage .flow-foot').getBoundingClientRect().top]);
    if (bottom > foot + 1) underBar.push(`${what}: ${Math.round(bottom - foot)} px`);
    if (process.env.SHOTS) await shot(page, `${screen}-reach-${what}`);
    await page.setViewportSize(options.viewport);
  };

  await t(`${screen}: games: wolf with shots and no signal, with a pick that was forgotten, and the friend sees the same`, async () => {
    const tap = (sel) => page.click('#livePage ' + sel);
    cat = await person('Cat');
    const pair = [uid, cat.id].sort();
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      await setDoc(doc(db, 'friendships', pair.join('_')), { users: pair, requestedBy: uid, status: 'accepted', names: { [cat.id]: 'Cat', [uid]: 'Kyle' } });
      await setDoc(doc(db, 'sharedStats', cat.id), { name: 'Cat', level: 'mixed', handicap: 7.4, mode: 'overPar', updatedAt: new Date() });
    });
    const had = new Set((await list('scorecards')).map((c) => c.id));
    await context.setOffline(false);
    await page.evaluate(() => (location.hash = '#live'));
    await page.click('#livePage [data-pick-mine^=royaldurban]');
    await page.waitForSelector('#livePage input[name=lvTee]:checked');
    await tap('[data-live-add]');
    await page.click(`#playerBody [data-pick-friend="${cat.id}"]`);
    await page.click('#playerBody [data-pick-tab=other]');
    await page.fill('#pkName', 'Bartholomew-James');
    await page.click('#playerBody [data-pick-done]');
    await tap('[data-live-game]');
    await page.click('#formatBody [data-format=wolf]');
    // who tees off last or first: it fits the smallest phone
    if (screen === 'phone') {
      await page.setViewportSize({ width: 320, height: 568 });
      await page.locator('#formatBody .fp-tee').scrollIntoViewIfNeeded();
      await fits('the wolf’s place');
      await page.setViewportSize({ width: 320, height: 568 });
      assert.deepEqual(await tooWide(page, '#formatBody .fp-tee'), []);
      await shot(page, 'phone-game-wolf-choice');
      await page.setViewportSize(options.viewport);
    }
    await page.click('#formatBody [data-format-switch]');
    await page.waitForFunction(() => document.getElementById('fpHandicap1').value === '7.4');
    assert.equal(await gameText(page, '[data-format-out="1"]'), '7', 'a handicap over par is strokes already');
    await page.fill('#fpHandicap0', '10');
    await context.setOffline(true);
    await page.fill('#fpHandicap2', '20');
    await fits('the window for games');
    await shot(page, screen + '-game-window');
    await page.click('#formatBody [data-format-done]');
    await fits('the start page with a game');
    await tap('[data-live-start]');
    await page.waitForSelector('#livePage .hb-pick');
    for (let i = 0; i < 18; i++) {
      // on the last two holes the wolf goes by points, so anybody can be it: alone is always there
      if (i !== 4) await tap(`[data-live-wolf="${i % 2 || i > 15 ? 'x' : (i + 1) % 3}"]`);
      for (let p = 0; p < 3; p++) await score(page, p, ((i + p) % 3) + 1);
      if (i === 3) {
        // the scorecard can be sent in the middle of a round, also without signal
        await tap('[data-live-card]');
        await fits('the scorecard with Share');
        await shot(page, screen + '-share-button');
        await page.click('#livePage [data-join=picture]');
        await page.waitForFunction(() => [...document.querySelectorAll('#pictureOverlay.show .share-shots img')].filter((x) => x.naturalWidth === 1080).length === 2);
        if (screen === 'phone') {
          await page.setViewportSize({ width: 320, height: 568 });
          await fits('the Share window on the smallest phone');
          await page.locator('#pictureBody .share-go').scrollIntoViewIfNeeded();
          await shot(page, 'phone-share-small');
          await page.setViewportSize(options.viewport);
        }
        await page.click('#pictureOverlay [data-close]');
        await tap('[data-live-go="4"]');
      }
      if (i === 6) {
        assert.match(await gameText(page, '.gm-wait'), /Wolf needs a pick on hole 5/);
        await fits('a hole of wolf');
        await shot(page, screen + '-game-wolf');
      }
      if (i < 17) await tap('[data-live-step="1"]');
    }
    await tap('[data-live-finish]');
    assert.match(await gameText(page, '.gm-result'), /pick is missing on 5/);
    await fits('finish with something missing');
    await shot(page, screen + '-game-missing');
    await tap('.gm-result [data-live-go="5"]');
    await tap('[data-live-pick]');
    await fits('the wolf asked again');
    await tap('[data-live-wolf="x"]');
    await tap('[data-live-card]');
    await fits('the card with a game');
    await tap('[data-live-finish]');
    await shot(page, screen + '-game-finish');
    await tap('[data-live-done]');
    await page.waitForSelector('#scorecardsBody .gm-panel');
    const said = await gameText(page, '#scorecardsBody .gm-said');
    assert.match(said, /(won|tied) with \d+ points/);
    assert.equal((await list('scorecards')).length, had.size, 'nothing has been sent');
    await startAgain('#scorecards');
    await text(page, '#scorecardsBody', /18 holes · Wolf/, 30000);
    await context.setOffline(false);
    gameId = (await wait(async () => (await list('scorecards')).find((c) => !had.has(c.id) && c.status === 'finished'), 'the card')).id;
    const { format } = await at('scorecards/' + gameId);
    assert.deepEqual([Object.keys(format).sort(), format.shots[1], format.marks[4]], [['lastWolf', 'marks', 'shots', 'type'], 7, 'x']);
    await wait(() => at(`users/${cat.id}/scorecards/${gameId}`), 'the invite');
    await cat.open();
    await cat.page.click('#liveHome [data-join=accept]');
    await cat.page.waitForSelector('#scorecardsBody .gm-panel');
    assert.equal(await gameText(cat.page, '#scorecardsBody .gm-said'), said);
    assert.equal(await gameText(cat.page, '#scorecardsBody .gm-rows'), await (async () => { await page.click('#scorecardsBody [data-scorecard]'); await page.waitForSelector('#scorecardsBody .gm-rows'); return gameText(page, '#scorecardsBody .gm-rows'); })());
    await fits('the friend\'s card', cat.page);
    await cat.page.click('#scorecardsBody [data-card-sheet=scores]');
    await cat.page.waitForSelector('#scorecardsBody .full-card', { state: 'visible' });
    await fits('the friend\'s scores', cat.page);
    await cat.page.click('#scorecardsBody [data-card-sheet=game]');
    await shot(cat.page, screen + '-game-friend');
    await cat.context.close();
  });

  await t(`${screen}: games: the result is on the picture and in the caption, and the shots are not`, async () => {
    await page.evaluate(() => { navigator.canShare = () => true; navigator.share = async (x) => (window.shared = { text: x.text, files: x.files.map((f) => f.name) }); });
    await page.click('#scorecardsBody [data-join=picture]');
    await page.waitForFunction(() => document.querySelector('#pictureBody img')?.naturalWidth === 1080);
    const image = await page.evaluate(async () => {
      const bytes = new Uint8Array(await (await fetch(document.querySelector('#pictureBody img').src)).arrayBuffer());
      return btoa(bytes.reduce((s, b) => s + String.fromCharCode(b), ''));
    });
    if (process.env.SHOTS) writeFileSync(join(process.env.SHOTS, screen + '-game-picture.png'), Buffer.from(image, 'base64'));
    await fits('the Share window');
    await shot(page, screen + '-share-window');
    await page.click('#pictureBody [data-player=game]');
    await page.waitForSelector('#pictureBody.big .share-shots img[alt^="Wolf scorecard"]');
    await fits('a picture larger');
    await shot(page, screen + '-share-larger');
    await page.click('#pictureBody .share-back');
    if (options.hasTouch) {
      await page.click('#pictureBody [data-join=picture-share]');
      const sent = await page.waitForFunction(() => window.shared).then((x) => x.jsonValue());
      assert.match(sent.text, /^Our round at Royal Durban\. Wolf: .+ points\. Join Handi/);
      assert.doesNotMatch(sent.text, /shots/);
      assert.deepEqual([sent.files.length, /-wolf\.png$/.test(sent.files[1])], [2, true], sent.files.join());
    } else await page.click('#pictureOverlay [data-close]');
    await page.waitForFunction(() => !document.querySelector('#pictureOverlay.show'));
  });

  await t(`${screen}: games: every game fits with the longest names, on the finished card and on a hole`, async () => {
    const { FORMATS, newFormat, inPairs } = await import('../../js/formats.js');
    const names = ['Maximiliana-Constantinopoulou-Wetherby', 'Bartholomew Featherstone', 'Wilhelmina McGillicuddy-', 'Christophermaximilianvii'];
    const tee = { teeId: 'championshipblue', teeName: 'Championship Blue' };
    const cards = [];
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      for (const [n, { type, players: can }] of FORMATS.entries()) {
        const count = Math.max(...can);
        const all = (fn) => Array.from({ length: count }, (_, p) => PARS.map((par, i) => fn(par, i, p))).flat();
        const format = newFormat(type, { players: count });
        const team = type === 'scramble'; // one score for all four
        const strokes = (par, i, p) => par + ((i * 7 + (team ? 0 : p * 5)) % 4);
        if (!['bingo'].includes(type)) format.shots = [5, 23, 40, -2].slice(0, count);
        if (team) format.marks = PARS.map((par, i) => Array.from({ length: strokes(par, i, 0) }, (_, k) => (i * 3 + k) % 4).join(''));
        else if (format.marks) format.marks = format.marks.map((_, i) => (type === 'wolf' ? (i % 2 ? 'x' : String((i + 1) % count)) : `${i % count}${(i + 1) % count}${(i + 2) % count}`));
        assert.equal(Boolean(format.sides), Boolean(inPairs(type, count)));
        const id = `fit-${screen}-${type}`;
        cards.push([id, type]);
        await setDoc(doc(db, 'scorecards', id), {
          ownerUid: uid, courseId: 'royaldurban', courseName: 'Royal Durban', date: '2026-12-22', startedAt: n, status: 'finished', holes: 18, first: 1,
          pars: PARS, strokeIndex: PARS.map((_, i) => i + 1), typed: '', extras: true, hole: 17, turn: 1, device: 'x', updatedAt: new Date(), format,
          players: names.slice(0, count).map((name, p) => ({ name, ...tee, ...(p ? {} : { uid }), save: 'full' })),
          strokes: all(strokes), putts: all(() => 2), fairways: all(() => null),
        });
      }
    });
    for (const [id, type] of cards) {
      await page.evaluate((x) => (location.hash = '#scorecards/' + x), id);
      await page.waitForSelector('#scorecardsBody .gm-panel');
      assert.match(await gameText(page, '#scorecardsBody .gm-said'), /\S/, type);
      await fits(type + ' on the card');
      if (process.env.SHOTS) {
        await page.setViewportSize({ width: screen === 'phone' ? 320 : 1280, height: 780 });
        await page.locator('#scorecardsBody .gm-panel').screenshot({ path: join(process.env.SHOTS, `${screen}-game-fit-${type}.png`) });
        await page.setViewportSize(options.viewport);
      }
      await page.click('#scorecardsBody [data-join=picture]');
      await page.waitForFunction(() => [...document.querySelectorAll('#pictureOverlay.show .share-shots img')].filter((x) => x.naturalWidth === 1080).length === 2);
      await fits(type + ' to share');
      if (process.env.SHOTS) {
        const image = await page.evaluate(async () => {
          const bytes = new Uint8Array(await (await fetch(document.querySelector('.share-shots [data-player=game] img').src)).arrayBuffer());
          return btoa(bytes.reduce((s, b) => s + String.fromCharCode(b), ''));
        });
        writeFileSync(join(process.env.SHOTS, `${screen}-game-picture-${type}.png`), Buffer.from(image, 'base64'));
      }
      await page.click('#pictureOverlay [data-close]');
      await page.click('#scorecardsBody [data-live-correct]');
      await page.evaluate(() => (location.hash = '#live/7'));
      await page.waitForSelector('#livePage .hb-res');
      await fits(type + ' on a hole');
      await page.click('#livePage [data-live-fix="0"]');
      await fits(type + ' with its buttons');
      if (type !== 'wolf') await inReach(type);
      if (type === 'bingo' || type === 'nassau') await shot(page, `${screen}-game-hole-${type}`);
      await page.click('#livePage [data-live-close]');
      await page.waitForSelector('#scorecardsBody [data-live-correct]');
    }
    assert.deepEqual(underBar, [], 'score buttons under the bar');
    await env.withSecurityRulesDisabled(async (c) => { const db = c.firestore(); await Promise.all(cards.map(([id]) => deleteDoc(doc(db, 'scorecards', id)))); });
  });

  await t(`${screen}: games: a hole fits every game on every phone, in both ways to enter scores, with every button in reach`, async () => {
    const { FORMATS, newFormat } = await import('../../js/formats.js');
    const names = ['Maximiliana-Constantinopoulou-Wetherby', 'Bartholomew Featherstone', 'Wilhelmina McGillicuddy-', 'Christophermaximilianvii'];
    const tee = { teeId: 'championshipblue', teeName: 'Championship Blue' };
    const phone = screen === 'phone';
    const sizes = phone ? [[320, 568], [360, 640], [412, 915]] : [[1280, 860]];
    const room = {};
    /** From the end of the last score button to the bar at the bottom. */
    const spare = () => page.evaluate(() => {
      window.scrollTo(0, 0);
      return Math.floor(document.querySelector('#livePage .flow-foot').getBoundingClientRect().top - Math.max(...[...document.querySelectorAll('.hb-pad .hb-k')].map((x) => x.getBoundingClientRect().bottom)));
    });
    const helper = async (open) => {
      const button = page.locator('#livePage [data-live-helper]');
      if ((await button.getAttribute('aria-expanded')) !== String(open)) await button.click();
    };
    for (const [n, { type, players: can }] of FORMATS.entries()) {
      const count = Math.min(4, Math.max(...can));
      const all = (fn) => Array.from({ length: count }, (_, p) => PARS.map((par, i) => fn(par, i, p))).flat();
      const team = type === 'scramble'; // two against two: the other team is still to score
      const format = newFormat(type, { players: count, pairs: team });
      if (type !== 'bingo') format.shots = [5, 23, 40, -2].slice(0, count);
      if (format.marks && !team) format.marks = format.marks.map((_, i) => (i > 6 ? '' : type === 'wolf' ? (i % 2 ? 'x' : String((i + 1) % count)) : `${i % count}${(i + 1) % count}${(i + 2) % count}`));
      const id = `part-${screen}-${type}`;
      await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'scorecards', id), {
        ownerUid: uid, courseId: 'royaldurban', courseName: 'Royal Durban', date: '2026-12-22', startedAt: n + 1, status: 'playing', holes: 18, first: 1,
        pars: PARS, strokeIndex: PARS.map((_, i) => i + 1), typed: '', extras: true, hole: 6, turn: 1, device: 'x', updatedAt: new Date(), format,
        players: names.slice(0, count).map((name, p) => ({ name, ...tee, ...(p ? {} : { uid }), save: 'full' })),
        // six holes, and the seventh with everybody but the last player
        strokes: all((par, i, p) => (i < 6 || (i === 6 && p < (team ? 2 : count - 1)) ? par + ((i * 7 + (team ? p >> 1 : p) * 5) % 4) : null)), putts: all(() => null), fairways: all(() => null),
      }));
      await context.setOffline(false);
      await page.evaluate((x) => (location.hash = '#scorecards/' + x), id);
      await page.click(`#scorecardsBody [data-live-continue="${id}"]`);
      await page.click('.dlg [data-dlg=ok]');
      await page.waitForSelector('#livePage .hb-pad');
      await helper(false);
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        const left = (room[`${type} at ${width}`] = await spare());
        // the box of the wolf's side takes two lines more: there the page scrolls a little on the smallest phone
        assert.ok(!phone || left >= (type === 'wolf' ? -60 : -1), `${type} at ${width} by ${height}: the last button ends ${-left} px under the bar`);
      }
      await fits(type);
      await helper(true);
      await fits(`${type}, with the help open`);
      // "Everyone", chosen in Settings, on the same hole
      await page.evaluate(() => localStorage.setItem('handi-entry', 'all'));
      await helper(false);
      await page.waitForSelector('#livePage .hb-all');
      await fits(`${type}, everyone`);
      if (phone) await page.setViewportSize({ width: 320, height: 568 });
      for (const part of ['putts', 'fairways', 'lost']) if (await page.$(`#livePage [data-live-part=${part}]`)) {
        await page.click(`#livePage [data-live-part=${part}]`);
        assert.deepEqual(await tooWide(page, '#livePage'), [], `${type}, everyone, ${part}`);
      }
      await page.evaluate(() => localStorage.setItem('handi-entry', 'one'));
      await helper(true);
      await helper(false);
      await page.waitForSelector('#livePage .hb-one');
      // the last score of the hole brings the result
      await score(page, team ? 2 : count - 1);
      if (team) {
        await fits(`${type}, whose shots`);
        await page.click('#livePage [data-live-skip]');
      }
      await page.waitForSelector('#livePage .gh-result.done');
      await fits(`${type} with the hole explained`);
      await page.setViewportSize(options.viewport);
      await page.click('#livePage [data-live-card]');
      await page.click('#livePage [data-live-finish]');
      await page.click('#livePage [data-live-discard]');
      await page.click('.dlg [data-dlg=ok]');
      await wait(async () => !(await at('scorecards/' + id)), 'the card to go');
    }
    await page.evaluate(() => ['handi-game-help', 'handi-entry'].forEach((k) => localStorage.removeItem(k)));
    if (!phone) return;
    return Object.entries(room).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([k, v]) => `${k}: ${v} px`).join('; ');
  });

  await t(`${screen}: stats: putts and fairways fit in Statistics and on a course's page`, async () => {
    const pages = async (name) => {
      if (!process.env.SHOTS) return;
      mkdirSync(process.env.SHOTS, { recursive: true });
      for (const width of screen === 'phone' ? [320, 412] : [1280]) {
        await page.setViewportSize({ width, height: 860 });
        await page.waitForTimeout(400); // the charts are drawn again after a resize
        await page.screenshot({ path: join(process.env.SHOTS, `${screen}-${width}-${name}.png`), fullPage: true });
      }
      await page.setViewportSize(options.viewport);
    };
    const wave = (i, k) => (Math.sin(i * 12.9 + k * 78.2) * 43758.5) % 1; // the same every run
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      const by = { source: 'community', createdBy: 'u9', createdAt: new Date() };
      const name = 'Bartholomew Championship Golf Links';
      await setDoc(doc(db, 'courses/statslinks'), { name, nameLower: name.toLowerCase(), nameTokens: [], ...by, card: { pars: PARS, addedBy: 'u9', addedByName: 'G', addedAt: new Date() } });
      await setDoc(doc(db, 'courses/statslinks/tees/white'), { name: 'White', holes: 18, ...by });
      await setDoc(doc(db, 'courses/statslinks/tees/championshipblue'), { name: 'Championship Blue', holes: 18, ...by });
      for (let k = 0; k < 12; k++) {
        const here = k % 2 === 0;
        const holeScores = PARS.map((_, i) => Math.max(-1, Math.round(1 + wave(i, k) * 1.4 + (i % 7 === 3 ? 1 : 0))));
        const putts = PARS.map((_, i) => (k === 5 && i > 8 ? null : Math.min(holeScores[i] + 3, 2 + Math.round(wave(i + 30, k)))));
        const fairways = PARS.map((p, i) => (p === 3 ? null : ['left', 'centre', 'centre', 'right', 'right'][Math.floor(Math.abs(wave(i + 60, k)) * 5)]));
        await setDoc(doc(db, 'users', uid, 'rounds', 'st' + k), {
          date: `2026-11-${10 + k}`, courseId: here ? 'statslinks' : 'royaldurban', courseName: here ? name : 'Royal Durban', teeId: here && k % 4 ? 'championshipblue' : 'white', teeName: here && k % 4 ? 'Championship Blue' : 'White',
          holes: 18, ratingSet: 'men', score: 72 + holeScores.reduce((s, v) => s + v, 0), par: 72, qualifying: k !== 4, notes: '', holeScores, putts, fairways, ...(k === 3 ? { lostTotal: 4 } : { lost: PARS.map((_, i) => (Math.abs(wave(i + 90, k)) > 0.85 ? 1 : 0) + (i === 13 && k % 3 === 0 ? 1 : 0)) }),
          played: { players: (k % 4) + 1, scored: 0, handi: 0, minutes: 275 + 3 * k, sections: k === 2 ? '58,,,44,41,47' : `${58 + k},${40 + (k % 5)},45,${49 + (k % 3)},41,47` },
        });
      }
    });
    await page.evaluate(() => (location.hash = '#analysis/statistics'));
    await page.waitForFunction(() => document.querySelector('#spBody .fw-pic'), null, { timeout: 30000 });
    if (options.hasTouch) await page.tap('#shotPanel .fold-toggle');
    await page.waitForSelector('#spChart .dot');
    await fits('Statistics');
    await pages('statistics');
    // a deleted round leaves every count, also while the page is open
    await page.evaluate(() => document.querySelector('#whenTabs [data-when=recent]').click()); // folded away on a phone
    const counted = () => page.evaluate(() => [Number(document.getElementById('xActivity').textContent.match(/(\d+)\s*Last 12 months/)[1]), [...document.querySelectorAll('#xMonthly title')].reduce((s, x) => s + Number(x.textContent.match(/: (\d+)/)[1]), 0)]);
    const counts = async (n, m) => { for (let i = 0; i < 50 && String(await counted()) !== `${n},${m}`; i++) await page.waitForTimeout(100); assert.deepEqual(await counted(), [n, m]); };
    const [year, months] = await counted();
    const extra = { date: new Date().toLocaleDateString('en-CA'), courseId: 'royaldurban', courseName: 'Royal Durban', teeId: 'white', teeName: 'White', holes: 18, ratingSet: 'men', score: 90, par: 72, qualifying: true, notes: '' };
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'users', uid, 'rounds', 'gone'), extra));
    await counts(year + 1, months + 1);
    await page.evaluate(async (id) => (await import(document.querySelector('script[src*="app.js"]').src.replace('app.js', 'firebase.js'))).deleteRound(id, 'gone'), uid);
    await counts(year, months);
    await page.click('[data-shot-kind=greens]');
    await page.click('[data-shot-average="1"]');
    await page.waitForSelector('#spChart .line');
    await fits('the greens chart');
    await pages('greens');
    if (options.hasTouch) await page.tap('#lostPanel .fold-toggle');
    await page.waitForSelector('#lbChart .dot');
    await fits('Balls lost');
    await pages('lost');
    await page.evaluate(() => (location.hash = '#analysis/holes'));
    await page.waitForSelector('.hf-card');
    if (options.hasTouch) await page.tap('#holesFacts .fold-toggle');
    await page.click('.hf-rounds summary');
    await fits('the Holes tab');
    for (const width of options.hasTouch ? [320, 360, 390] : []) {
      await page.setViewportSize({ width, height: 844 });
      const over = await page.$eval('.analysis-tabs', (x) => x.scrollWidth - x.clientWidth);
      assert.ok(over <= 0, `the four tabs fit at ${width}: ${over}`);
    }
    await page.setViewportSize(options.viewport);
    await pages('holes');
    await page.evaluate(() => (location.hash = '#analysis/pace'));
    await page.waitForSelector('#paceChart .dot');
    if (options.hasTouch) for (const id of ['pacePartsPanel', 'paceCoursesPanel', 'paceGroupPanel']) await page.tap(`#${id} .fold-toggle`);
    for (const width of options.hasTouch ? [320, 360, 412] : [760, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(350); // the chart is drawn again after a resize
      await fits(`the Pace tab at ${width}`);
      const cut = await page.$$eval('#pace button:not(.info-trigger):not(.fold-toggle), #pace .pc-parts li, #pace .statbox, #pace .sp-bar', (all) => all.filter((x) => x.offsetParent && x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent.trim().slice(0, 40)));
      assert.deepEqual(cut, [], `cut off at ${width}`);
    }
    await page.setViewportSize(options.viewport);
    await pages('pace');
    await page.click('#paceCourses [data-pc-at=statslinks]');
    await fits('the Pace tab at a course');
    await page.evaluate(() => (location.hash = '#rounds/st0/edit'));
    await page.click('[data-hole-tab=lost]');
    await page.waitForSelector('#rsLost0');
    await fits('balls lost on Edit round');
    await pages('edit-lost');
    await page.click('#flowClose');
    await page.evaluate(() => (location.hash = '#courses'));
    await page.waitForSelector('[data-open-venue=statslinks]');
    await fits('the Courses page');
    await pages('courses');
    await page.click('[data-open-venue=statslinks]');
    await page.waitForSelector('.cp-row[data-cp-hole="4"]');
    await page.click('.cp-row[data-cp-hole="4"]');
    await page.waitForSelector('.cp-detail .fw-pic');
    await fits("a course's page");
    await pages('course');
    await page.click('[data-cp-tab=scorecard]');
    await page.waitForSelector('#courseDetailBody .sc-table');
    await fits("a course's scorecard");
    await page.click('[data-cp-tab=tees]');
    await page.waitForSelector('[data-open-tee=championshipblue]');
    await fits("a course's tees");
    await pages('course-tees');
    await page.click('[data-open-tee=championshipblue]');
    await page.waitForSelector('#edRating');
    await fits("a tee set's page");
    await pages('tee');
    await page.goBack();
    await page.waitForSelector('[data-open-tee]');
    await page.goBack();
    await page.waitForFunction(() => location.hash === '#courses');
    await page.click('#courseLibrary [data-tab=find]');
    await page.waitForSelector('#courseLibrary .cl-row');
    await fits('Find courses');
    await pages('courses-find');
    // Back from a course returns to the same place in the list
    await page.click('#courseLibrary [data-tab=mine]');
    await page.setViewportSize({ width: options.viewport.width, height: 320 });
    await page.evaluate(() => window.scrollTo(0, 140));
    const down = await page.evaluate(() => window.scrollY);
    assert.ok(down > 100, 'the list can be scrolled: ' + down);
    await page.evaluate(() => document.querySelector('[data-open-venue=statslinks]').click());
    await page.waitForSelector('.cp-kpis');
    assert.equal(await page.evaluate(() => window.scrollY), 0, 'a course opens at its top');
    await page.goBack();
    await page.waitForFunction(() => location.hash === '#courses');
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.scrollY), down, 'the list is where it was');
    await page.setViewportSize(options.viewport);
  });

  await t(`${screen}: home: the handicap card, shortcuts and live stats fit, and lead to the right place`, async () => {
    let settings;
    await env.withSecurityRulesDisabled(async (c) => (settings = (await getDoc(doc(c.firestore(), 'users', uid))).data()));
    const put = (path, data) => env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), ...path), data));
    const rated = { rating: 71.2, slope: 128, ratingSource: 'official' };
    const name = 'Bartholomew Championship Golf Links';
    for (const [k, score] of [96, 91, 98, 93, 89, 95, 97, 90, 92, 99, 94, 88, 91, 96, 87, 93, 90, 95, 86, 91].entries())
      await put(['users', uid, 'rounds', 'hm' + k], { date: `2026-12-${String(k + 1).padStart(2, '0')}`, courseId: 'homelinks', courseName: name, teeId: 'championshipblue', teeName: 'Championship Blue', holes: 18, ratingSet: 'men', score, par: 72, qualifying: true, notes: '', ...rated });
    await put(['users', uid], { ...settings, useCourseRatings: true, goals: { rating: { target: 14, from: 19 } } });
    await page.evaluate(() => (location.hash = '#home'));
    await page.waitForSelector('.hm-goal', { timeout: 30000 });
    await page.waitForFunction(() => /Or better|better than/.test(document.getElementById('targetNote').textContent));
    for (const width of screen === 'phone' ? [320, 360, 412] : [760, 1000, 1280]) {
      await page.setViewportSize({ width, height: 860 });
      await page.waitForTimeout(350); // the chart is drawn again after a resize
      const bad = await page.evaluate(() => {
        const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const cut = [...document.querySelectorAll('#dashboard button:not(.info-trigger), #dashboard .card, #dashboard .foot, #dashboard .v')].filter((x) => x.offsetParent && x.scrollWidth > x.clientWidth + 1).map((x) => x.className + ': ' + x.textContent.trim().slice(0, 40));
        const pill = document.querySelector('#recentRounds .rr-tags .pill').getBoundingClientRect();
        const value = document.querySelector('#recentRounds .rr-value').getBoundingClientRect();
        if (pill.right > value.left && pill.bottom > value.top && pill.top < value.bottom) cut.push('the label covers the differential');
        return [...(wide > 0 ? ['page ' + wide] : []), ...cut];
      });
      if (process.env.SHOTS) {
        mkdirSync(process.env.SHOTS, { recursive: true });
        await page.screenshot({ path: join(process.env.SHOTS, `${screen}-${width}-home.png`), fullPage: true });
      }
      assert.deepEqual(bad, [], 'at ' + width);
    }
    await page.setViewportSize(options.viewport);
    // the "i" on a card explains it, and the rest of the card opens the page behind it
    await page.click('#homeStats .hm-stat:nth-child(2) .info-trigger');
    assert.match(await page.textContent('.popover'), /The lowest your estimate has been/);
    assert.equal(await page.evaluate(() => location.hash), '#home');
    await page.keyboard.press('Escape');
    await page.click('#homeStats .hm-stat:nth-child(2)');
    await page.waitForFunction(() => location.hash === '#analysis/statistics');
    const seen = await page.evaluate(() => { const r = document.getElementById('xHandicap').getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.top < innerHeight; });
    assert.ok(seen, 'the handicap history is open and on screen');
    await page.goBack();
    await page.waitForFunction(() => location.hash === '#home');
    await page.click('#targetOther');
    await page.waitForSelector('#tgResults .rs-row');
    await shot(page, screen + '-target-course');
    await page.click('#courseOverlay [data-close]');
    await page.click('.hm-goal');
    await page.waitForTimeout(300);
    await shot(page, screen + '-goal');
    await page.fill('#goalInput', '15.5');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => /Goal 15\.5/.test(document.querySelector('.hm-goal').textContent));
    await page.focus('#kpis [data-mode=overPar]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.hm-set-goal');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.mode), 'overPar', 'the switch keeps the focus');
    await shot(page, screen + '-over-par');
  });

  await online(`${screen}: home: the splash screen shows on a fresh start with a line that is true, and only then`, async () => {
    /** Opens a new tab and notes when the splash was there. */
    const open = async (hash = '', { on = context, before } = {}) => {
      const p = await on.newPage();
      watch(p);
      await p.addInitScript(() => {
        window.splashSeen = null;
        setInterval(() => {
          const el = document.getElementById('splash');
          if (el && !el.hidden && !window.splashSeen) window.splashSeen = { from: performance.now(), line: document.getElementById('splashLine').textContent };
          if (!el && window.splashSeen && !window.splashSeen.to) window.splashSeen.to = performance.now();
        }, 10);
      });
      if (before) await before(p);
      await p.goto(url + hash, { waitUntil: 'commit' });
      return p;
    };
    const seen = (p) => p.evaluate(() => window.splashSeen);
    const shell = (p) => p.waitForSelector('.shell:not([hidden])', { timeout: 30000 });
    const gone = (p, timeout = 10000) => p.waitForFunction(() => window.splashSeen?.to && !document.getElementById('splash'), null, { timeout });
    const none = async (p, what) => {
      await shell(p);
      assert.equal(await seen(p), null, what);
      await p.close();
    };

    const lines = [];
    let took = 0;
    for (let i = 0; i < 2; i++) {
      const p = await open();
      await gone(p);
      const { from, to, line } = await seen(p);
      took = Math.round(to - from);
      assert.ok(took > 1000 && took < 3600, `it was there for ${took} ms`);
      assert.match(line, /^(Handicap -?\d+\.\d(, down \d+\.\d this month)?|Best round (this year|so far): \d+|\d rounds? to go before your \d+ drops out)$/);
      lines.push(line);
      if (!i) {
        await shell(p);
        await p.reload();
        await none(p, 'not on a reload');
      } else await p.close();
    }
    assert.notEqual(lines[0], lines[1], 'another line the next time');

    // a tap ends it, and does not press what is underneath
    const tapped = await open();
    await tapped.waitForFunction(() => window.splashSeen);
    await tapped.mouse.click(options.viewport.width / 2, options.viewport.height - 30);
    await gone(tapped);
    await shell(tapped);
    assert.equal(await tapped.evaluate(() => location.hash), '#home');
    await tapped.close();

    await none(await open('#rounds/r4'), 'not on the way to another page');
    await none(await open('#join/ABCD2345'), 'not on a join link');
    await page.evaluate(() => localStorage.setItem('handi.live', '1'));
    const live = await open();
    await none(live, 'not with a live round');
    await page.waitForTimeout(100);

    // the app never loads: a copy of what this device keeps, without the service worker and without js/app.js
    const state = await context.storageState();
    for (const o of state.origins) o.localStorage = o.localStorage.filter((x) => x.name !== 'handi.live');
    assert.ok(state.origins.some((o) => o.localStorage.some((x) => x.name === 'handi.splash')), 'the lines are kept');
    for (const reducedMotion of ['no-preference', 'reduce']) {
      const on = await browser.newContext({ ...options, storageState: state, serviceWorkers: 'block', reducedMotion });
      const p = await open('', { on, before: (x) => x.route('**/js/app.js*', (r) => r.abort()) });
      await p.waitForFunction(() => window.splashSeen);
      const moving = await p.evaluate(() => document.getElementById('splash').getAnimations({ subtree: true }).length);
      assert.equal(moving > 0, reducedMotion !== 'reduce', `${moving} animations with ${reducedMotion}`);
      if (process.env.SHOTS) {
        mkdirSync(process.env.SHOTS, { recursive: true });
        for (const at of reducedMotion === 'reduce' ? [0] : [250, 560, 1200]) {
          await p.evaluate((ms) => document.getElementById('splash').getAnimations({ subtree: true }).forEach((a) => { a.pause(); a.currentTime = ms; }), at);
          await p.screenshot({ path: join(process.env.SHOTS, `${screen}-splash-${reducedMotion === 'reduce' ? 'still' : at}.png`) });
        }
      }
      await gone(p, 6000);
      await on.close();
    }

    // signed out: the sign-in screen as always, and nothing is left of the lines
    const out = await browser.newContext(options);
    const p = await open('', { on: out });
    await p.waitForSelector('#authForms:not([hidden])', { timeout: 30000 });
    assert.equal(await seen(p), null, 'not signed out');
    await p.fill('#authEmail', email);
    await p.fill('#authPassword', 'secret1');
    await p.click('#authSubmit');
    await shell(p);
    await p.waitForFunction(() => JSON.parse(localStorage.getItem('handi.splash'))?.lines.length);
    await p.evaluate(() => document.getElementById('signOutNav').click());
    await p.waitForFunction(() => !document.getElementById('authForms').hidden && !localStorage.getItem('handi.splash'), null, { timeout: 20000 });
    await out.close();
    return `${took} ms, "${lines.join('", "')}"`;
  });

  await t(`${screen}: home: a new round that lowers the handicap is celebrated, and nothing else is`, async () => {
    const mia = await person('Mia');
    const p = mia.page;
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      await setDoc(doc(db, 'users', mia.id), { useCourseRatings: false, useCustomSelection: false, customBestCount: 8, customWindowCount: 20, ratingSet: 'men' });
      for (let i = 0; i < 20; i++) await setDoc(doc(db, 'users', mia.id, 'rounds', 'c' + String(i).padStart(2, '0')), { date: `2026-10-${String(i + 1).padStart(2, '0')}`, courseId: 'royaldurban', teeId: 'white', courseName: 'Royal Durban', teeName: 'White', holes: 18, ratingSet: 'men', score: i ? 92 : 82, par: 72, qualifying: true, notes: '' });
    });
    await p.addInitScript(() => {
      window.notes = 0;
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (...x) { window.notes++; return start.apply(this, x); };
    });
    // this check is about the handicap's celebration: the badges, which follow it with sounds of their own, stay away
    noBadgeMoment = true;
    await mia.open();
    const layer = '.cel-backdrop:not(.leave)';
    const add = async (score, { counts = true } = {}) => {
      await p.evaluate(() => document.getElementById(document.getElementById('addFab').offsetParent ? 'addMenuRound' : 'addTop').click());
      await p.click('[data-pick-mine]');
      await p.fill('#rsScore', String(score));
      await p.click('#flowNext:not([disabled])');
      await p.waitForSelector('#roundSave:not([hidden])');
      if (!counts) {
        await p.click('.rs-more summary');
        await p.uncheck('#rsQualifying');
      }
      await p.click('#roundSave');
      await p.waitForFunction((s) => document.querySelector('#roundDetail.active') && document.getElementById('roundDetailBody').textContent.includes(s), String(score));
    };
    const quiet = async (what) => {
      await p.waitForTimeout(500);
      assert.equal(await p.locator('.cel-backdrop').count(), 0, what);
      assert.equal(await p.evaluate(() => window.notes), 0, what);
    };
    const inside = async (width, height) => {
      await p.setViewportSize({ width, height });
      const [box, number] = await Promise.all(['.cel', '.cel-number'].map((x) => p.locator(x).boundingBox()));
      assert.ok(box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= height, `inside ${width} x ${height}: ` + JSON.stringify(box));
      assert.ok(number.x >= box.x && number.x + number.width <= box.x + box.width);
    };
    await quiet('opening the app');
    await add(100);
    await quiet('a rise');
    await add(70, { counts: false });
    await quiet('a round that does not count');
    await p.click('#roundDetailBody [data-edit]');
    await p.fill('#rsScore', '69');
    await p.check('#rsQualifying');
    await p.uncheck('#rsQualifying');
    await p.click('#roundSave');
    await p.waitForSelector('#roundDetail.active');
    await quiet('an edit of it');
    await p.evaluate(() => (location.hash = '#rounds/c10/edit'));
    await p.waitForSelector('#rsScore');
    await p.fill('#rsScore', '84');
    await p.click('#roundSave');
    await p.waitForSelector('#roundDetail.active');
    await quiet('an edit that lowers it');

    await add(83); // 19.0 to (11 + 12 + 6 x 20) / 8 = 17.9
    await p.waitForSelector(layer);
    assert.equal(await p.evaluate(() => document.activeElement.className), 'btn cel-done');
    await p.waitForTimeout(700);
    if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, screen + '-cel-rolling.png') });
    await p.waitForSelector(layer + '.landed');
    assert.equal(await p.textContent('.cel-number'), '17.9');
    assert.equal(await p.textContent('.cel [role=status]'), 'Your handicap went down from 19.0 to 17.9.');
    assert.ok((await p.evaluate(() => window.notes)) > 10, 'it can be heard');
    await p.waitForTimeout(250);
    if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, screen + '-cel-drop.png') });
    await p.waitForSelector('.cel-backdrop', { state: 'detached', timeout: 4000 });
    assert.equal(await p.evaluate(() => document.activeElement.id), 'pageTitle', 'the focus is on the new page');

    // with no signal, and the lowest ever
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      for (let i = 0; i < 8; i++) await setDoc(doc(db, 'users', mia.id, 'rounds', 'low' + i), { date: '2026-11-01', courseId: 'royaldurban', teeId: 'white', courseName: 'Royal Durban', teeName: 'White', holes: 18, ratingSet: 'men', score: 79, par: 72, qualifying: true, notes: '' });
    });
    await p.waitForFunction(() => document.querySelectorAll('#historyTable [data-round^=low]').length === 8);
    await p.waitForTimeout(400);
    assert.equal(await p.locator('.cel-backdrop').count(), 0, 'rounds from another device');
    await mia.context.setOffline(true);
    await add(66);
    await p.waitForSelector(layer + '.low.landed');
    assert.match(await p.textContent('.cel'), /New personal low/);
    await p.waitForTimeout(250);
    if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, screen + '-cel-low.png') });
    await p.keyboard.press('Tab');
    assert.equal(await p.evaluate(() => document.activeElement.className), 'btn cel-done', 'Tab stays in it');
    await p.keyboard.press('Escape');
    assert.equal(await p.locator(layer).count(), 0, 'Escape skips it');
    assert.match(await p.textContent('#roundDetailBody'), /Waiting to sync/, 'it did not wait for the server');

    // sound off, less motion, small screens
    await p.evaluate(() => (location.hash = '#settings'));
    await p.locator('#installPanel').scrollIntoViewIfNeeded();
    await p.waitForTimeout(400);
    if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, screen + '-cel-settings.png') });
    await p.uncheck('#soundToggle');
    await p.evaluate(() => (window.notes = 0));
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await add(65);
    await p.waitForSelector(layer + '.still.landed');
    assert.match(await p.textContent('.cel-number'), /^\d+\.\d$/);
    const moving = await p.evaluate(() => document.querySelector('.cel-backdrop').getAnimations({ subtree: true }).length);
    assert.equal(moving, 0, 'nothing moves');
    await inside(320, 568);
    if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, screen + '-cel-320-still.png') });
    await inside(568, 320);
    if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, screen + '-cel-landscape.png') });
    assert.equal(await p.evaluate(() => window.notes), 0, 'sound is off');
    await p.click('.cel-done');
    await p.waitForSelector('.cel-backdrop', { state: 'detached' });
    await p.reload();
    await p.waitForSelector('.shell:not([hidden])', { timeout: 30000 });
    assert.equal(await p.evaluate(() => document.getElementById('soundToggle').checked), false, 'the choice is kept on the device');
    await mia.context.close();
    noBadgeMoment = false;
  });

  await t(`${screen}: pages: Account, Settings, Help and the legal pages fit, and folds open`, async () => {
    if (!(await page.isVisible('.shell'))) await appShown(page);
    for (const width of screen === 'phone' ? [320, 360, 412] : [760, 1000, 1280]) {
      await page.setViewportSize({ width, height: 860 });
      for (const name of ['account', 'settings', 'help', 'help/import', 'privacy', 'terms']) {
        await page.evaluate((h) => (location.hash = '#' + h), name);
        await page.waitForTimeout(150);
        await page.evaluate((h) => { if (h === 'account' || h.startsWith('help')) document.querySelectorAll('.view.active details').forEach((d) => (d.open = true)); }, name);
        assert.deepEqual(await tooWide(page, '.view.active'), [], `${name} at ${width}`);
        if (process.env.SHOTS) {
          await page.waitForTimeout(200);
          await page.screenshot({ path: join(process.env.SHOTS, `${screen}-${width}-${name.replace('/', '-')}.png`), fullPage: true });
        }
        await page.evaluate(() => document.querySelectorAll('.view.active details').forEach((d) => (d.open = false)));
      }
    }
    await page.setViewportSize(options.viewport);
  });

  await t(`${screen}: pages: Account is in the menu, and changes the name and password`, async () => {
    await page.evaluate(() => (location.hash = '#home'));
    await page.click(screen === 'phone' ? '#moreToggle' : '#accountToggle');
    if (screen === 'phone' && !(await page.isVisible('#accountMenu'))) await page.click('#accountToggle');
    await page.waitForTimeout(300);
    await shot(page, screen + '-menu');
    await page.click('#accountMenu [data-view=account]');
    await page.waitForFunction((e) => document.getElementById('accountEmail').textContent === e, email);
    assert.equal(await page.textContent('#accountMethod'), 'Email and password');
    await page.waitForFunction(() => /^[A-Z0-9]{8}$/.test(document.getElementById('setCode').textContent));
    await shot(page, screen + '-account');
    await page.fill('#setName', 'Thandi');
    await page.click('#nameSave');
    await page.waitForFunction(() => /Saved/.test(document.getElementById('nameMsg').textContent));
    for (const next of ['secret2', 'secret1']) {
      if (next === 'secret2') await page.click('#pwFold summary');
      await page.fill('#pwCurrent', next === 'secret2' ? 'secret1' : 'secret2');
      await page.fill('#pwNew', next);
      await page.fill('#pwConfirm', next);
      await page.click('#pwSave');
      await page.waitForFunction(() => /Password updated/.test(document.getElementById('pwMsg').textContent) && !document.getElementById('pwCurrent').value);
    }
    await page.goto(url + '#friends');
    await page.click('#friendsPage [data-go-account]');
    await page.waitForFunction(() => location.hash === '#account');
  });

  await t(`${screen}: pages: accepting a friend shows every round, whatever they had chosen before`, async () => {
    const p = await person('Zoe');
    const admin = (fn) => env.withSecurityRulesDisabled((c) => fn(c.firestore()));
    const pair = [uid, p.id].sort();
    await admin(async (db) => {
      await setDoc(doc(db, 'friendships', pair.join('_')), { users: pair, requestedBy: p.id, status: 'pending', names: { [uid]: 'Kyle', [p.id]: 'Zoe' } });
      await setDoc(doc(db, 'users', p.id), { useCourseRatings: true, useCustomSelection: false, customBestCount: 8, customWindowCount: 20, ratingSet: 'men' });
      await setDoc(doc(db, 'users', p.id, 'game/privacy'), { level: 'none' });
      await setDoc(doc(db, 'sharedStats', p.id), { name: 'Zoe', level: 'none', updatedAt: new Date() });
      await setDoc(doc(db, 'users', p.id, 'game/badges'), { pins: ['explorer'], seen: true });
      for (const [i, score] of [92, 90, 88, 95, 86, 91].entries())
        await setDoc(doc(db, 'users', p.id, 'rounds', 'r' + i), { date: `2026-10-0${i + 1}`, courseId: 'royaldurban', teeId: 'white', courseName: 'Royal Durban', teeName: 'White', holes: 18, ratingSet: 'men', score, par: 72, qualifying: true, notes: 'between us', rating: i ? 71.2 : 70.3, slope: i ? 128 : 119, ratingSource: i ? 'official' : 'mine', ...(i === 5 ? { holeScores: Object.assign(Array(18).fill(0), { 0: 10, 1: 9 }) } : {}) });
    });
    const visit = async (hash) => {
      await page.evaluate(() => (location.hash = '#home'));
      await page.evaluate((h) => (location.hash = h), hash);
    };
    const fits = async (what) => {
      for (const width of screen === 'phone' ? [320, 412] : [760, 1280]) {
        await page.setViewportSize({ width, height: 860 });
        await page.waitForTimeout(200);
        assert.deepEqual(await tooWide(page, '.view.active'), [], `${what} at ${width}`);
      }
      await page.setViewportSize(options.viewport);
      await shot(page, `${screen}-friends-${what}`);
    };
    const box = '#friendsPage';
    await visit('#friends');
    await text(page, box, /If you accept, you see each other’s handicap, every round/);
    assert.equal(await page.$$eval(box + ' input[type=radio]', (x) => x.length), 0, 'nothing to choose');
    await fits('request');
    await page.click(box + ' [data-act=accept]');
    await page.waitForSelector(`${box} [data-open="${p.id}"]`);
    let told; // who asked gets a notification
    for (let i = 0; i < 40 && !told; i++) {
      await page.waitForTimeout(100);
      await admin(async (db) => (told = (await getDoc(doc(db, 'outbox', `${uid}_${p.id}_accepted`))).data()));
    }
    assert.equal(told?.to, p.id);
    await page.click(box + ' [data-help=friends]');
    await text(page, '.popover', /They do not see your notes/);
    await page.keyboard.press('Escape');
    // until their phone has the new version: nothing, or only the headline numbers
    await page.click(`${box} [data-open="${p.id}"]`);
    await text(page, box, /Zoe’s statistics show here the next time they open Handi/);
    await admin((db) => setDoc(doc(db, 'sharedStats', p.id), { name: 'Zoe', level: 'mixed', handicap: 15.1, mode: 'differential', roundsCount: 6, qualifyingCount: 6, recent: [{ date: '2026-10-06', course: 'Royal Durban', score: 91, par: 72, q: true }], updatedAt: new Date() }));
    await visit('#friends/' + p.id);
    await text(page, box, /Latest five rounds.*Every round shows here the next time Zoe opens Handi/);
    await fits('older');
    // opening it sends everything, although None was saved
    await p.open();
    const rounds = await wait(async () => (await at('sharedStats/' + p.id)).level === 'full' && (await at('sharedRounds/' + p.id))?.rounds, 'the rounds');
    assert.equal(rounds.length, 6);
    assert.doesNotMatch(JSON.stringify(rounds), /between us|70\.3|119|example\.com/);
    await visit('#friends/' + p.id);
    await page.waitForSelector(box + ' .round-row[data-round=r0]');
    await text(page, box, /Handicap trend.*6 rounds.*Courses/);
    await fits('profile');
    for (const [id, says] of [['r0', /Rating used ?— ?Their own, kept private/], ['r3', /Rating used ?Men's 71\.2 \/ 128/], ['r5', /91 counts as 78/]]) {
      await visit(`#friends/${p.id}/${id}`);
      await text(page, box, says);
    }
    await fits('round');
    // their badges went with the rounds: all of them with counts, yours beside, and the one they picked beside their name
    const shared = await wait(async () => { const x = await at('sharedStats/' + p.id); return x.badges && x; }, 'their badges');
    assert.match(shared.badges, /(^|,)explorer 1 0 0 0(,|$)/);
    assert.deepEqual(shared.pins, ['explorer']);
    await visit('#friends/' + p.id);
    await page.waitForSelector(box + ' .round-row[data-round=r0]');
    await page.click(box + ' [data-act=more-badges]'); // only a few are shown until asked
    await text(page, box + ' .fb', /Badges.*Explorer.*Common.*You: /);
    assert.equal(await page.$$eval(box + ' .profile-who .pins .bdg', (x) => x.length), 1);
    await fits('badges');
    await visit('#friends');
    await page.waitForSelector(box + ' .friend-card .pins .bdg');
    await fits('list-badges');
    await p.context.close();
  });

  /* Friends who are playing now: the page signed in above looks. Sam scores and is a friend, Ann joined and is a friend,
     Guy joined and has never met them, and Tom is only a name. */
  let sam, sue, gil, other;
  const F = '#friendsPage';
  const visitFriends = async (hash = '#friends') => {
    await page.evaluate(() => (location.hash = '#home'));
    await page.evaluate((h) => (location.hash = h), hash);
  };
  const pageFits = async (what, sel = '.view.active') => {
    for (const width of screen === 'phone' ? [320, 390] : [760, 960, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(150);
      assert.deepEqual(await tooWide(page, sel), [], `${what} at ${width}`);
      if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, `${screen}-playing-${what}-${width}.png`), fullPage: true });
    }
    await page.setViewportSize(options.viewport);
  };
  const checkNow = async () => {
    await page.click(F + ' [data-act=check-playing]');
    await page.waitForSelector(F + ' [data-act=check-playing]:not([aria-disabled])');
  };
  const admin = (fn) => env.withSecurityRulesDisabled((c) => fn(c.firestore()));
  const scorer = (sel) => sam.page.click('#livePage ' + sel);
  const holeOf = async (scores) => {
    for (const [p, taps] of scores.entries()) if (taps) await score(sam.page, p, taps);
    await scorer('.flow-foot [data-live-step="1"]');
  };

  await t(`${screen}: friends: somebody who joined before the start and put the phone away shows once it starts, and the scorer is asked first`, async () => {
    await context.setOffline(false);
    // Sam's page counts what it sends
    sam = await friendOf('Sam', { serviceWorkers: 'block' });
    [sue, gil] = [await friendOf('Ann'), await person('Guy')];
    await admin((db) => deleteDoc(doc(db, 'users', sam.id, 'game/playing')));
    await servedAs(sam.page, 'playing-firebase.js', (text) => {
      const changed = text.replace('export const sendPlaying = (uid, summary, asOf) =>', '$& (window.sent = [...(window.sent || []), uid]) &&');
      assert.notEqual(changed, text);
      return changed;
    });
    await giveRounds(sam.id, SCORES);
    await sam.open();
    await sam.page.waitForSelector('#recentRounds .round-row');
    await sam.page.evaluate(() => (location.hash = '#live'));
    await scorer('[data-pick-mine]');
    await sam.page.waitForSelector('#livePage input[name=lvTee]:checked');
    await scorer('[data-live-invite]');
    const code = (await (await sam.page.waitForSelector('#livePage .jn-ticket b', { timeout: 30000 })).textContent()).replace(' ', '');
    for (const x of [sue, gil]) {
      await x.open('#join/' + code);
      await x.page.click('#joinPage [data-join=wait]', { timeout: 30000 });
      await text(x.page, '#joinPage', /Waiting for .* to start/);
      await wait(async () => (await at(`users/${x.id}/game/playing`)).by === sam.id, x.name + ' lets the scorer show them');
      await x.page.goto('about:blank');
    }
    await text(sam.page, '#livePage .lv-group', /Ann ?Joined.*Guy ?Joined/);
    await scorer('[data-live-add]');
    await sam.page.click('#playerBody [data-pick-tab=other]');
    await sam.page.fill('#pkName', 'Tom');
    await sam.page.click('#playerBody [data-pick-done]');
    await scorer('[data-live-start]');
    await text(sam.page, '.dlg', /Show friends that you are playing\?/);
    await wait(() => at('playing/' + sue.id), 'Ann');
    assert.equal(await at('playing/' + sam.id), undefined, 'nothing about Sam before the answer');
    for (const width of screen === 'phone' ? [320, 390] : [1280]) {
      await sam.page.setViewportSize({ width, height: 640 });
      await shot(sam.page, `${screen}-playing-question-${width}`);
      assert.deepEqual(await tooWide(sam.page, '.dlg'), []);
    }
    await sam.page.setViewportSize(options.viewport);
    await sam.page.click('.dlg [data-dlg=ok]');
    await wait(() => at('playing/' + sam.id), 'Sam');
  });

  await t(`${screen}: friends: the list and a friend's page show who plays with whom, and nobody who is not a friend`, async () => {
    await holeOf([1, 2, 1, 1]);
    await holeOf([2, 1, 3, 1]);
    await holeOf([4, 3, 1, 1]);
    await wait(async () => (await at('playing/' + sam.id)).played === 3, 'three holes');
    await visitFriends();
    await checkNow(); // an answer of the last 30 seconds is used again, and an earlier part may have asked
    await text(page, F + ' .pn-list', /Sam.*After 3 of 18 holes.*Playing with Ann and 2 others.*Updated just now/);
    await text(page, F + ' .pn-list', /Ann.*Playing with Sam and 2 others/);
    assert.match(await page.getAttribute(`${F} .pn-row[data-id="${sam.id}"]`, 'aria-label'), /^Sam, Royal Durban, \d over par after 3 of 18 holes, playing with Ann and 2 others, updated just now$/);
    assert.equal(await page.$$eval(F + ' .friend-card .pn-pill', (x) => x.length), 2);
    const seen = [await at('playing/' + sam.id), await at('playing/' + sue.id)];
    for (const secret of ['Guy', gil.id, 'Tom']) assert.ok(!(JSON.stringify(seen) + (await page.innerHTML(F))).includes(secret), secret);
    for (const x of [sam.id, sue.id, 'Sam', 'Ann']) assert.ok(!JSON.stringify(seen).includes(x), 'no account or name in what a friend can read');
    await pageFits('list');
    await page.click(`${F} .pn-row[data-id="${sam.id}"]`);
    await text(page, F + ' .pn-hero', /Playing now.*Royal Durban.*After 3 of 18 holes.*Hole 1.*Hole 2.*Hole 3.*Playing with Ann and 2 others.*Only Sam’s own score/);
    await pageFits('friend');
    await page.click(F + ' .pn-hero [data-act=open-friend]');
    await page.waitForFunction((id) => location.hash === '#friends/' + id, sue.id);
    await text(page, F + ' .pn-hero', /Playing with Sam and 2 others/);
    await page.goBack();
    await page.waitForFunction((id) => location.hash === '#friends/' + id, sam.id);
    await page.evaluate(() => (location.hash = '#home'));
    await text(page, '#liveHome .pn-home', /(Sam and Ann|Ann and Sam) are playing/);
    await pageFits('home', '#liveHome');
  });

  await t(`${screen}: friends: three holes without signal wait as one summary for each player, and the newest arrives`, async () => {
    const before = await sam.page.evaluate(() => window.sent.length);
    await sam.context.setOffline(true);
    for (let i = 0; i < 3; i++) await holeOf([1, 1, 1, 1]);
    await pause(500);
    const sent = () => sam.page.evaluate((n) => window.sent.slice(n), before);
    assert.deepEqual((await sent()).sort(), [sam.id, sue.id, gil.id].sort());
    assert.equal(await sam.page.$('.dlg'), null);
    await sam.context.setOffline(false);
    await wait(async () => (await at('playing/' + sam.id)).played === 6 && (await at('playing/' + sue.id)).played === 6 && (await at('playing/' + gil.id)).played === 6, 'the newest score');
    assert.equal((await sent()).length, 6, 'the one that waited, and the newest');
  });

  await t(`${screen}: friends: turning it off on the Friends page takes it away, and the scorer cannot bring it back`, async () => {
    await sue.page.goto(url + '#friends');
    await text(sue.page, F, /Friends see now: Royal Durban, .* after 6 of 18 holes/, 30000);
    await sue.page.locator('#pnSwitch').scrollIntoViewIfNeeded();
    await shot(sue.page, screen + '-playing-switch');
    await sue.page.click('#pnSwitch');
    await text(sue.page, '#toast', /Friends no longer see when you play/);
    await wait(async () => !(await at('playing/' + sue.id)), 'it to go');
    assert.doesNotMatch(await sue.page.textContent(F), /Friends see now/);
    await visitFriends();
    await checkNow();
    await text(page, F + ' .pn-list', /Sam.*Playing with 3 others/);
    assert.equal(await page.$$eval(F + ' .pn-row', (x) => x.length), 1);
    await holeOf([1, 1, 1, 1]);
    await wait(async () => (await at('playing/' + sam.id)).played === 7, 'the next hole');
    await pause(500);
    assert.deepEqual([await at('playing/' + sue.id), await at(`users/${sue.id}/game/playing`)], [undefined, { on: false }]);
    assert.equal(await sam.page.$('.dlg'), null, 'the scorer is not told');
    // on again: Sam may write for her once more, from the next hole
    await sue.page.click('#pnSwitch');
    await wait(async () => (await at(`users/${sue.id}/game/playing`)).by === sam.id, 'the permission');
    await holeOf([1, 1, 1, 1]);
    await wait(async () => (await at('playing/' + sue.id))?.played === 8, 'Ann again');
  });

  await t(`${screen}: friends: another phone takes the round over, and the finish takes everybody away`, async () => {
    const { group } = await at('playing/' + sam.id);
    other = await browser.newContext(options);
    const p = await other.newPage();
    watch(p);
    await p.goto(url);
    await p.fill('#authEmail', sam.mail);
    await p.fill('#authPassword', 'secret1');
    await p.click('#authSubmit');
    await p.click('#liveHome [data-live-continue]', { timeout: 30000 });
    await p.click('.dlg [data-dlg=ok]');
    const now = await wait(async () => { const x = await at('playing/' + sam.id); return x && x.group !== group && x; }, 'the new phone');
    await wait(async () => (await at('playing/' + sue.id))?.group === now.group && (await at('playing/' + gil.id))?.group === now.group, 'everybody again');
    await text(sam.page, '#livePage', /moved to another phone/);
    await pause(500);
    assert.ok(await at('playing/' + sam.id), 'the old phone takes nothing away');
    await visitFriends();
    await checkNow();
    await visitFriends('#friends/' + sam.id);
    await text(page, F + ' .pn-hero', /Playing now/);
    await p.click('#livePage [data-live-card]');
    await p.click('#livePage [data-live-finish]');
    await p.click('#livePage [data-live-done]');
    await wait(async () => !(await at('playing/' + sam.id)) && !(await at('playing/' + sue.id)) && !(await at('playing/' + gil.id)), 'all of them to go');
    // the page checks again after three minutes, or when somebody comes back to it after half a minute
    const began = Date.now();
    while (!/Sam is no longer playing\. A finished round shows under Rounds/.test(await page.textContent(F))) {
      assert.ok(Date.now() - began < 45000, 'the page did not notice');
      await pause(1000);
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    }
    await shot(page, screen + '-playing-over');
    await wait(async () => !('by' in (await at(`users/${sue.id}/game/playing`))), 'the note to be cleared');
    await Promise.all([other, sam.context, sue.context, gil.context].map((x) => x.close()));
  });

  await t(`${screen}: friends: not heard from, too old, no signal, a first check, a request, and somebody who is no longer a friend`, async () => {
    const group = 'abcdefghij0123456789';
    const put = (id, minutes, extra = {}) => admin((db) => setDoc(doc(db, 'playing', id), { group, courseName: 'Royal Durban', holes: 18, played: 12, toPar: -2, others: 1, lastHoles: [10, 11, 12], lastPars: [4, null, 3], lastStrokes: [6, 3, 1], asOf: new Date(Date.now() - minutes * 60000), ...extra }));
    const long = await friendOf('Maximiliana-Josephine-X');
    await put(sam.id, 70);
    await put(sue.id, 240);
    await put(long.id, 12, { group: 'z'.repeat(20), courseName: 'The Royal and Ancient Golf Club of Pietermaritzburg and District, North Course', toPar: null, others: 0 });
    await put(uid, 5);
    await visitFriends();
    await checkNow();
    await text(page, F + ' .pn-list', /Maximiliana.*Playing alone.*Updated 12 minutes ago.*Sam.*Playing with you.*Updated 1 hour ago\. There may be no signal there\. ?−2/);
    assert.ok(!(await page.$(`${F} .pn-row[data-id="${sue.id}"]`)), 'four hours is too old');
    await text(page, F, /Friends see now: Royal Durban, −2 after 12 of 18 holes/);
    assert.match(await page.textContent('#pnStatus'), /2 friends are playing/);
    // what is being typed stays while a check draws the list again, and the focus stays on the button that asked
    await page.fill('#playerSearch', 'Zo');
    await admin((db) => deleteDoc(doc(db, 'playing', sam.id)));
    await page.focus(F + ' [data-act=check-playing]');
    await page.keyboard.press('Enter');
    await page.waitForFunction(([f, id]) => !document.querySelector(`${f} .pn-row[data-id="${id}"]`), [F, sam.id]);
    assert.equal(await page.inputValue('#playerSearch'), 'Zo');
    await page.waitForFunction(() => document.activeElement?.dataset.act === 'check-playing');
    await put(sam.id, 70);
    await checkNow();
    await admin((db) => setDoc(doc(db, 'friendships', [uid, 'zz1'].sort().join('_')), { users: [uid, 'zz1'].sort(), requestedBy: 'zz1', status: 'pending', names: { [uid]: 'Kyle', zz1: 'Bartholomew-James-Lee' } }));
    await admin((db) => setDoc(doc(db, 'friendships', [uid, 'zz2'].sort().join('_')), { users: [uid, 'zz2'].sort(), requestedBy: uid, status: 'pending', names: { [uid]: 'Kyle', zz2: 'Nina' } }));
    await text(page, F, /Requests.*Bartholomew-James-Lee.*Sent.*Nina.*Waiting/);
    await pageFits('states');
    if (screen === 'phone') {
      await text(page, F + ' .fr-asked', /1 friend request/);
      await page.click(F + ' [data-act=answer]');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'frRequests');
    } else assert.equal(await page.isVisible(F + ' .fr-asked'), false);
    await visitFriends('#friends/' + sam.id);
    await text(page, F + ' .pn-hero', /Hole 10 ?6 ?Double bogey ?Hole 11 ?3.*Hole 12 ?1 ?Hole in one.*Playing with you.*There may be no signal there/);
    await pageFits('friend-quiet');
    // Home: only who was heard from in the last hour
    await page.evaluate(() => (location.hash = '#home'));
    await text(page, '#liveHome .pn-home', /Maximiliana-Josephine-X is playing ?The Royal and Ancient.*after 12 of 18 holes/);
    await pageFits('home-one', '#liveHome');
    // no signal: the list stays, and says so
    await visitFriends();
    await context.setOffline(true);
    await checkNow();
    await text(page, F, /No connection\. This is what Handi last heard\..*Maximiliana/);
    assert.match(await page.textContent('#pnStatus'), /Could not check\. No connection/);
    await pageFits('offline');
    await page.reload();
    await text(page, F, /Handi needs signal to see who is playing/, 30000);
    await context.setOffline(false);
    // a signal that never answers: it is still checking
    await context.route((u) => u.host === `${host}:${port}`, () => {});
    await page.reload();
    await text(page, F, /Checking who is playing…/, 30000);
    await context.unrouteAll();
    await page.reload();
    await text(page, F + ' .pn-list', /Sam/, 30000);
    await page.evaluate((id) => (location.hash = '#friends/' + id), sam.id);
    await page.click(F + ' .profile-remove');
    await text(page, '.dlg', /stop seeing each other’s stats and rounds in progress/);
    await page.click('.dlg [data-dlg=ok]');
    await page.waitForFunction(([f, id]) => location.hash === '#friends' && document.querySelector(f + ' .friend-card') && !document.querySelector(`${f} [data-id="${id}"]`), [F, sam.id]);
    // nobody plays, and then no friends at all
    await admin((db) => Promise.all([long.id, sue.id, uid].map((id) => deleteDoc(doc(db, 'playing', id)))));
    await checkNow();
    await text(page, F, /None of your friends are playing now/);
    await pageFits('nobody');
    await admin(async (db) => { for (const d of (await getDocs(collection(db, 'friendships'))).docs) if (d.data().users.includes(uid)) await deleteDoc(d.ref); });
    await text(page, F, /No friends yet\. Search for a name or enter a code\. Once/);
    assert.doesNotMatch(await page.textContent(F), /Playing now|Checking/);
    await pageFits('empty');
    await long.context.close();
  });

  await t(`${screen}: pages: the legal pages open before anybody has an account, and lead back to signing in`, async () => {
    const guest = await browser.newContext(options);
    const p = await guest.newPage();
    watch(p);
    await p.goto(url);
    await p.waitForSelector('#authForms:not([hidden])');
    await p.fill('#authEmail', 'new@example.com');
    for (const width of screen === 'phone' ? [320, 360, 412] : [760, 1280]) {
      await p.setViewportSize({ width, height: 860 });
      assert.deepEqual(await tooWide(p, '#authScreen'), [], 'the sign-in page at ' + width);
      await p.waitForTimeout(150);
      if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, `${screen}-${width}-signin.png`), fullPage: true });
      await p.click('#authForms .legal-links a[href="#privacy"]');
      await p.waitForSelector('#publicPage:not([hidden]) h2');
      assert.match(await p.textContent('#publicBody h2'), /Privacy notice/);
      assert.equal(await p.isVisible('#authScreen'), false);
      assert.deepEqual(await tooWide(p, '#publicPage'), [], 'the privacy notice at ' + width);
      if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, `${screen}-${width}-public-privacy.png`), fullPage: true });
      await p.click('#publicBody a[href="#terms"]');
      await p.waitForFunction(() => /Terms of use/.test(document.querySelector('#publicBody h2').textContent));
      await p.click('#publicPage header a');
      await p.waitForSelector('#authForms', { state: 'visible' });
    }
    assert.equal(await p.inputValue('#authEmail'), 'new@example.com', 'what was typed is still there');
    // straight to the address, then an account made from there
    await p.goto('about:blank');
    await p.goto(url + '#terms');
    await p.waitForSelector('#publicPage:not([hidden])');
    await p.reload();
    await p.waitForSelector('#publicPage:not([hidden])');
    await p.click('#publicPage header a');
    await p.click('[data-auth-mode=signup]');
    await p.fill('#authEmail', `pages-${screen}-${Date.now()}@example.com`);
    await p.fill('#authPassword', 'secret1');
    // neither way of making an account works before the terms are accepted
    for (const button of ['#authSubmit', '#authGoogle']) {
      await p.click(button);
      assert.match(await p.textContent('#authTermsError'), /Tick the box/);
      assert.equal(await p.evaluate(() => document.activeElement.id), 'authTerms');
    }
    if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, `${screen}-signup-terms.png`), fullPage: true });
    for (const width of screen === 'phone' ? [320, 412] : [760, 1280]) {
      await p.setViewportSize({ width, height: 860 });
      assert.deepEqual(await tooWide(p, '#authScreen'), [], 'Create account at ' + width);
    }
    await p.click('#authTermsField a[href="#terms"]'); // reading them does not tick the box or lose what was typed
    await p.waitForSelector('#publicPage:not([hidden])');
    await p.click('#publicPage header a');
    await p.waitForSelector('#authForms', { state: 'visible' });
    assert.equal(await p.isChecked('#authTerms'), false);
    await p.check('#authTerms');
    assert.equal(await p.textContent('#authTermsError'), '');
    await p.click('#authSubmit');
    await p.waitForSelector('.shell:not([hidden])', { timeout: 30000 });
    assert.equal(await p.isHidden('#termsNotice'), true, 'accepted already');
    // somebody who has not accepted them on this device is asked once
    await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('handi.terms.')).forEach((k) => localStorage.removeItem(k)));
    await p.goto('about:blank');
    await p.goto(url + '#home');
    await p.waitForSelector('#termsNotice', { state: 'visible', timeout: 30000 });
    assert.deepEqual(await tooWide(p, '#termsNotice'), []);
    if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, `${screen}-terms-notice.png`) });
    await p.click('#termsOk');
    assert.equal(await p.isHidden('#termsNotice'), true);
    await p.reload();
    await p.waitForSelector('.shell:not([hidden])', { timeout: 30000 });
    assert.equal(await p.isHidden('#termsNotice'), true, 'not asked again');
    // and that account can be deleted on the Account page
    const mine = await p.evaluate(async () => (await import(document.querySelector('script[src*="app.js"]').src.replace('app.js', 'firebase.js'))).accountInfo().uid);
    await p.evaluate(() => (location.hash = '#account'));
    await p.waitForFunction(() => /^[A-Z0-9]{8}$/.test(document.getElementById('setCode').textContent));
    const code = await p.textContent('#setCode');
    assert.ok(await at('friendCodes/' + code));
    await p.click('#deleteFold summary');
    assert.ok(await p.isDisabled('#deleteBtn'));
    await p.fill('#deleteConfirm', 'delete');
    await p.fill('#deletePassword', 'wrong-one');
    await p.click('#deleteBtn');
    await p.waitForFunction(() => document.getElementById('deleteMsg').textContent && !document.getElementById('deleteBtn').disabled);
    assert.ok(await at('friendCodes/' + code), 'a wrong password deletes nothing');
    await p.fill('#deletePassword', 'secret1');
    await p.click('#deleteBtn');
    await p.waitForSelector('#authForms', { state: 'visible', timeout: 30000 });
    assert.equal(await at('friendCodes/' + code), undefined);
    assert.equal(await at('playerDirectory/' + mine), undefined);
    assert.equal(await at(`users/${mine}/game/profile`), undefined);
    await guest.close();
  });

  /* Signing in again while another tab of the same browser is open. All tabs share one connection to the database, and one
     of them runs it (see js/firebase.js), so this is a race: every case runs several times, with different pauses. */
  const FULL = Boolean(process.env.FULL);
  const REPEATS = FULL ? 6 : 2;
  /** Runs `one` for 0 to n - 1, a few side by side, and says which went wrong. */
  const repeat = async (one, n = REPEATS) => {
    const wrong = [];
    const took = [];
    let next = 0;
    const worker = async () => {
      while (next < n) {
        const i = next++;
        await one(i).then((ms) => took.push(ms), (e) => wrong.push(`run ${i + 1}: ${String(e.message || e).split('\n')[0]}`));
      }
    };
    await Promise.all(Array.from({ length: Number(process.env.SIDE) || 3 }, worker));
    assert.ok(!wrong.length, `${wrong.length} of ${n} runs went wrong\n      ${wrong.join('\n      ')}`);
    return `${n} of ${n} runs, ${took.map((ms) => (ms / 1000).toFixed(1)).join(', ')} s after signing in`;
  };
  let made = 0;
  /** An account with a name and friend code. */
  const account = async (name) => {
    const n = ++made;
    const mail = `${name.toLowerCase()}-tabs-${screen}-${n}-${Date.now()}@example.com`;
    const id = await signUp(mail);
    const code = `T${screen[0]}${String(n).padStart(6, '2')}`.toUpperCase();
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      await setDoc(doc(db, 'users', id, 'game/profile'), { name, code });
      await setDoc(doc(db, 'friendCodes', code), { uid: id, name });
    });
    return { id, mail, name };
  };
  /** A card of the first player's with somebody called Sam on it, and its code. */
  const sharedCard = async () => {
    const id = `tabs-${screen}-${++made}`;
    const code = `${screen === 'phone' ? 'PH' : 'DE'}${String(made).padStart(6, '2')}`;
    const card = newCard({ ownerUid: uid, course: { id: 'royaldurban', name: 'Royal Durban' }, libraryCard: { pars: PARS, strokeIndex: PARS.map((_, i) => i + 1) }, date: '2026-12-23', startedAt: Date.now(), device: 'd', players: ['Kyle', 'Sam'].map((name) => ({ name, teeId: 'white', teeName: 'White' })) });
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      await setDoc(doc(db, 'scorecards', id), toDocument(card));
      await setDoc(doc(db, 'scorecardCodes', code), { cardId: id, ownerUid: uid, ownerName: 'Kyle', courseName: card.courseName, date: card.date, players: ['Kyle', 'Sam'] });
    });
    return { id, code };
  };
  const signInOn = async (p, mail) => {
    await p.waitForSelector('#authForms:not([hidden])', { timeout: 30000 });
    await p.click('[data-auth-mode=signin]');
    await p.fill('#authEmail', mail);
    await p.fill('#authPassword', 'secret1');
    await p.click('#authSubmit');
  };
  /** Where a page that was opened with a link has got to: '' while it is still on its way. */
  const whereIs = (p) =>
    p.evaluate(() => {
      const shown = (id) => document.getElementById(id)?.getClientRects().length > 0;
      if (shown('authStatus') && document.getElementById('authSpinner').hidden) return 'the error screen: ' + document.getElementById('authMessage').textContent;
      if (shown('joinPage') && document.querySelector('#joinPage [data-join=retry]')) return 'an error on the Join page: ' + document.getElementById('joinPage').textContent;
      if (shown('joinPage') && /Which player are you/.test(document.getElementById('joinPage').textContent)) return 'choose';
      if (shown('scorecardsBody') && /You are Sam/.test(document.getElementById('scorecardsBody').textContent)) return 'card';
      return '';
    }).catch(() => ''); // it is reloading
  const arrives = async (p, wanted, ms = 30000) => {
    for (const end = Date.now() + ms; Date.now() < end; await pause(100)) {
      const at = await whereIs(p);
      if (/error/.test(at)) throw new Error('ended on ' + at);
      if (wanted.includes(at)) return;
    }
    throw new Error('still at: ' + (await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 160)).catch(String)));
  };
  /** The page before signing out makes it start afresh: what an old version of the site does in a tab still open. */
  const withoutReload = (text) => {
    const without = text.replace('if (signedIn && !user) startAfresh();', '');
    assert.notEqual(without, text);
    return without;
  };

  /**
   * Joins from a link, signs out after `leave` and leaves that tab open; then opens the link in a new tab and signs in.
   */
  const again = async (i, { leave = '', other = false, freeze = 0, oldVersion = false, wanted = ['choose'] } = {}) => {
    const [sam, card] = await Promise.all([account('Sam'), sharedCard()]);
    const mine = await browser.newContext({ ...options, serviceWorkers: oldVersion || i % 2 ? 'block' : 'allow' });
    try {
      const old = await mine.newPage();
      watch(old);
      if (oldVersion) await servedAs(old, 'firebase.js', withoutReload);
      await old.goto(url + '#join/' + card.code);
      await signInOn(old, sam.mail);
      await arrives(old, ['choose']);
      await old.click('.jn-tile:first-child');
      await old.click('#joinPage [data-join=go]');
      await arrives(old, ['card']);
      if (leave === 'left') {
        await old.click('#scorecardsBody [data-join=leave]');
        await old.click('.dlg [data-dlg=ok]');
      } else if (leave === 'removed') {
        await env.withSecurityRulesDisabled(async (c) => {
          const db = c.firestore();
          for (const path of [`users/${sam.id}/scorecards/${card.id}`, `scorecards/${card.id}/people/${sam.id}`, `scorecards/${card.id}/claimed/1`]) await deleteDoc(doc(db, path));
        });
        if (i % 3) await pause(300 * (i % 3));
      }
      const next = other ? await account('Olive') : sam;
      await old.evaluate(() => document.getElementById('signOutNav').click());
      await pause([0, 1500, 300, 3000, 800, 150][i % 6]);
      const link = await mine.newPage();
      watch(link);
      await link.goto(url + '#join/' + card.code);
      await link.waitForSelector('#authForms:not([hidden])', { timeout: 30000 });
      let thaw = null;
      if (freeze) {
        const cdp = await mine.newCDPSession(old);
        await cdp.send('Debugger.enable');
        await cdp.send('Debugger.pause'); // stops its scripts and its timers
        old.evaluate(() => 1).catch(() => {}); // which happens at the next script
        thaw = pause(freeze).then(() => cdp.send('Debugger.resume')).then(() => cdp.detach()).catch(() => {});
      }
      const began = Date.now();
      await signInOn(link, next.mail);
      await arrives(link, wanted);
      const took = Date.now() - began;
      await thaw;
      // and it stays there: a refusal may still be on its way
      await pause(1500);
      await arrives(link, wanted, 2000);
      return took;
    } finally {
      await mine.close();
    }
  };

  await t(`${screen}: tabs: signed out only, then the link in a new tab`, () => repeat((i) => again(i, { wanted: ['card'] })));
  await t(`${screen}: tabs: removed the scorecard and signed out at once, then the link in a new tab`, () => repeat((i) => again(i, { leave: 'left', wanted: ['choose', 'card'] })));
  await t(`${screen}: tabs: taken off by the owner and signed out, then the link in a new tab`, () => repeat((i) => again(i, { leave: 'removed' })));
  await t(`${screen}: tabs: another account in the new tab`, () => repeat((i) => again(i, { leave: i % 2 ? 'left' : 'removed', other: true })));
  if (FULL) await t(`${screen}: tabs: the old tab is frozen for five seconds`, () => repeat((i) => again(i, { freeze: 5000, wanted: ['card'] })));
  await t(`${screen}: tabs: the old tab is of a version that stays connected`, () => repeat((i) => again(i, { oldVersion: true, wanted: ['card'] })));
  if (FULL) await t(`${screen}: tabs: the old tab is of that version and frozen, for five or twelve seconds`, () => repeat((i) => again(i, { oldVersion: true, freeze: i % 3 === 2 ? 12000 : 5000, wanted: ['card'] })));

  /** Signs in from a link on a page the database refuses everything for its first `loads` loads, as if it were somebody else's. */
  const refusedFor = async (loads) => {
    const [sam, card] = await Promise.all([account('Sam'), sharedCard()]);
    const mine = await browser.newContext({ ...options, serviceWorkers: 'block' });
    const p = await mine.newPage();
    watch(p);
    await servedAs(p, 'firebase.js', (text) => {
      const wrong = text.replace(/connectFirestoreEmulator\(db, ([^)]*)\);/, `const load = Number(sessionStorage.loads || 0) + 1;
        sessionStorage.loads = load;
        connectFirestoreEmulator(db, $1, load <= ${loads} ? { mockUserToken: { sub: 'somebody-else' } } : {});`);
      assert.notEqual(wrong, text);
      return wrong;
    });
    await p.goto(url + '#join/' + card.code);
    const began = Date.now();
    await signInOn(p, sam.mail);
    const loaded = () => p.evaluate(() => [Number(sessionStorage.loads), sessionStorage.getItem('handi.freshStart')]).catch(() => []);
    return { p, mine, began, loaded };
  };

  // These mostly wait, each in a browser of its own, so they run together.
  const wait3 = t(`${screen}: tabs: refused until the page starts afresh, which it does by itself, once`, async () => {
    const { p, mine, began, loaded } = await refusedFor(1);
    await pause(5000);
    assert.equal(await p.textContent('#authMessage'), 'Loading your rounds…');
    assert.equal(await p.isVisible('#authStatus .btn'), false);
    await arrives(p, ['choose']);
    const ms = Date.now() - began;
    await wait(async () => (await loaded())[1] === null, 'it to be forgotten');
    assert.equal((await loaded())[0], 2);
    await mine.close();
    return (ms / 1000).toFixed(1) + ' s';
  });

  const wait4 = t(`${screen}: tabs: refused for good ends on the error screen, and Try again opens the link`, async () => {
    const { p, mine, began, loaded } = await refusedFor(2);
    await p.waitForSelector('#authRetry', { state: 'visible', timeout: 40000 });
    const ms = Date.now() - began;
    assert.equal(await p.textContent('#authMessage'), 'We could not load your data. Close other Handi tabs and try again.');
    await pause(12000);
    assert.equal((await loaded())[0], 2, 'it started afresh once, and no more');
    for (const width of screen === 'phone' ? [320, 390] : [1280]) {
      await p.setViewportSize({ width, height: 780 });
      assert.deepEqual(await tooWide(p, '#authScreen'), []);
      await shot(p, `${screen}-${width}-refused`);
    }
    await p.click('#authRetry');
    await arrives(p, ['choose']);
    await wait(async () => (await loaded())[1] === null, 'it to be forgotten');
    await mine.close();
    return (ms / 1000).toFixed(1) + ' s';
  });

  const wait5 = t(`${screen}: tabs: a refused code is asked for again, and only no signal is called that`, async () => {
    const [sam, card] = await Promise.all([account('Sam'), sharedCard()]);
    const mine = await browser.newContext({ ...options, serviceWorkers: 'block' });
    const p = await mine.newPage();
    watch(p);
    await servedAs(p, 'scorecards-firebase.js', (text) => {
      const start = 'export async function openCode(code) {';
      assert.ok(text.includes(start));
      return text.replace(start, start + "\n  window.refusals ??= 2;\n  if (window.refusals-- > 0) throw Object.assign(new Error('refused'), { code: 'permission-denied' });");
    });
    await p.goto(url + '#join/' + card.code);
    await signInOn(p, sam.mail);
    await arrives(p, ['choose']);
    assert.ok((await p.evaluate(() => window.refusals)) < 0, 'it was refused twice first');
    const openAgain = async (refusals) => {
      await p.evaluate((n) => { window.refusals = n; location.hash = '#home'; }, refusals);
      await p.waitForFunction(() => document.querySelector('#dashboard.active'));
      await p.evaluate((c) => (location.hash = '#join/' + c), card.code);
    };
    await openAgain(1000);
    await text(p, '#joinPage', /Opening the scorecard/);
    await text(p, '#joinPage', /Could not open the scorecard ?Close other Handi tabs and try again/);
    await fits('a refused code', p);
    await shot(p, screen + '-join-refused');
    await p.evaluate(() => (window.refusals = 0));
    await p.click('#joinPage [data-join=retry]');
    await arrives(p, ['choose']);
    await mine.setOffline(true);
    await openAgain(0);
    await text(p, '#joinPage', /Joining needs signal/);
    await mine.setOffline(false);
    await mine.close();
  });

  const signedOutAfresh = (p) => p.evaluate(() => !window.before && !document.getElementById('authForms').hidden).catch(() => false);

  const wait6 = t(`${screen}: tabs: signing out starts every tab afresh, unconnected, and what was not sent goes up at the next sign-in`, async () => {
    const [sam, card] = await Promise.all([account('Sam'), sharedCard()]);
    await giveRounds(sam.id, [90]);
    const mine = await browser.newContext(options);
    const one = await mine.newPage();
    watch(one);
    await one.goto(url);
    await signInOn(one, sam.mail);
    await appShown(one);
    await one.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    const two = await mine.newPage();
    watch(two);
    await two.goto(url);
    await appShown(two);
    await one.reload(); // now the service worker serves it
    await appShown(one);

    await mine.setOffline(true);
    await one.evaluate(async (id) => {
      const fb = await import(document.querySelector('script[src*="app.js"]').src.replace('app.js', 'firebase.js'));
      fb.saveSettings(id, { useCourseRatings: false, useCustomSelection: false, customBestCount: 8, customWindowCount: 17, ratingSet: 'men' });
    }, sam.id);
    await one.evaluate(() => (location.hash = '#live'));
    await one.click('#livePage [data-pick-mine]');
    await one.waitForSelector('#livePage input[name=lvTee]:checked');
    await one.click('#livePage [data-live-start]');
    await score(one, 0);

    /** What a page has asked the database for since it was loaded. */
    const asked = (p) => p.evaluate((x) => performance.getEntriesByType('resource').map((e) => e.name).filter((name) => new URL(name).port === x), String(port));
    for (const p of [one, two]) await p.evaluate(() => (window.before = true));
    await one.evaluate(() => document.getElementById('signOutNav').click());
    for (const p of [one, two]) await wait(() => signedOutAfresh(p), 'a fresh sign-in screen');
    await mine.setOffline(false);

    // none of these starts the page afresh or connects it: the legal pages, a scorecard link, a wrong password
    for (const name of ['privacy', 'terms']) {
      await two.evaluate((x) => (location.hash = '#' + x), name);
      await two.waitForSelector('#publicPage:not([hidden])');
      await two.reload();
      await two.waitForSelector('#publicPage:not([hidden]) h2');
    }
    await two.evaluate((c) => (location.hash = '#join/' + c), card.code);
    await two.waitForSelector('#authInvite:not([hidden])');
    for (const p of [one, two]) await p.evaluate(() => (window.before = true));
    await one.fill('#authEmail', sam.mail);
    await one.fill('#authPassword', 'not-this');
    await one.click('#authSubmit');
    await one.waitForFunction(() => document.getElementById('authError').textContent, null, { timeout: 20000 });
    await pause(1500);
    for (const p of [one, two]) {
      assert.equal(await p.evaluate(() => window.before), true, 'the page stayed');
      assert.deepEqual(await asked(p), [], 'signed out, nothing is asked of the database');
    }
    assert.equal((await at('users/' + sam.id)).customWindowCount, 20, 'the change has not been sent');

    await signInOn(two, sam.mail);
    await arrives(two, ['choose']);
    await wait(async () => (await at('users/' + sam.id)).customWindowCount === 17, 'the change made with no signal');
    assert.notEqual((await asked(one)).length + (await asked(two)).length, 0, 'signed in, something is');
    await two.evaluate(() => (location.hash = '#home'));
    await text(two, '#liveHome', /Round in progress/);
    await two.click('#liveHome [data-live-continue]');
    await two.waitForSelector('#livePage .lv-hole');
    await two.waitForFunction(() => document.querySelector('#livePage [data-live-fix="0"]'));

    // a tab that hears of signing out late leaves a link opened since then alone
    await one.waitForSelector('.shell:not([hidden])', { timeout: 20000 });
    const cdp = await mine.newCDPSession(one);
    await cdp.send('Debugger.enable');
    await cdp.send('Debugger.pause');
    one.evaluate(() => 1).catch(() => {});
    await two.evaluate(() => { window.before = true; document.getElementById('signOutNav').click(); });
    await wait(() => signedOutAfresh(two), 'signing out');
    await two.evaluate((c) => (location.hash = '#join/' + c), card.code);
    await two.waitForSelector('#authInvite:not([hidden])');
    await cdp.send('Debugger.resume');
    await cdp.detach();
    await wait(() => signedOutAfresh(one), 'the other tab to hear of it');
    await pause(1000);
    assert.equal(await one.evaluate(() => JSON.parse(localStorage.getItem('handi.join'))?.code), card.code);
    await mine.close();
  });

  const wait7 = t(`${screen}: tabs: deleting the account leaves every tab at the sign-in screen`, async () => {
    const sam = await account('Sam');
    const mine = await browser.newContext(options);
    const [one, two] = [await mine.newPage(), await mine.newPage()];
    for (const p of [one, two]) watch(p);
    await one.goto(url);
    await signInOn(one, sam.mail);
    await one.waitForSelector('.shell:not([hidden])', { timeout: 30000 });
    await two.goto(url);
    await two.waitForSelector('.shell:not([hidden])', { timeout: 30000 });
    await wait(() => at('sharedStats/' + sam.id), 'publishing');
    for (const p of [one, two]) await p.evaluate(() => (window.before = true));
    await one.evaluate(() => (location.hash = '#account'));
    await one.click('#deleteFold summary');
    await one.fill('#deleteConfirm', 'delete');
    await one.fill('#deletePassword', 'secret1');
    await one.click('#deleteBtn');
    for (const p of [one, two]) await wait(() => signedOutAfresh(p), 'a fresh sign-in screen');
    await pause(3000); // longer than the wait before publishing
    for (const path of ['users/' + sam.id, `users/${sam.id}/game/profile`, 'playerDirectory/' + sam.id, 'sharedStats/' + sam.id]) assert.equal(await at(path), undefined, path);
    await mine.close();
  });

  await Promise.all([wait3, wait4, wait5, wait6, wait7]);

  await t(`${screen}: no script errors`, async () => assert.deepEqual(errors, []));
  await context.close();
}

await browser.close();
server.close();
await env.cleanup();
console.log(`${passed} checks passed, ${failures.length} failed${notRun ? `, ${notRun} not run because of that` : ''}`);
failures.forEach((f) => console.log('  FAILED ' + f));
process.exit(failures.length ? 1 : 0);
