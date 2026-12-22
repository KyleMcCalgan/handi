// Handi in a real browser with the network cut: the site's own files, sw.js and sign-in, served from /handi/ like the
// live site, with Firebase pointed at the emulators. See README.md in this folder.
//   BROWSER=msedge|chrome   which installed browser to use (default msedge)
//   SCREEN=phone|desktop    only one of the two, so they can run side by side (each with its own ports)
//   SHOTS=folder            saves screenshots at phone and desktop widths
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import assert from 'node:assert/strict';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, collection } from 'firebase/firestore';
import { chromium } from 'playwright-core';
import { ROOT } from '../bump-version.mjs';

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
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.startsWith('/handi/') ? join(ROOT, path.slice(7) + (path.endsWith('/') ? 'index.html' : '')) : '';
  if (!file || !existsSync(file)) return res.writeHead(404).end();
  let body = readFileSync(file);
  if (/\.(html|js)$/.test(file)) {
    let text = body.toString('utf8').replaceAll(stamp, version);
    if (path.endsWith('/js/firebase-config.js')) text = `export const firebaseConfig = { apiKey: 'fake', authDomain: 'demo-handi.firebaseapp.com', projectId: 'demo-handi', appId: 'x' };`;
    if (path.endsWith('/js/firebase.js')) {
      text += `\nimport { connectAuthEmulator } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
        import { connectFirestoreEmulator } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
        connectAuthEmulator(auth, 'http://${authHost}', { disableWarnings: true });
        connectFirestoreEmulator(db, '${host}', ${port});`;
    }
    body = Buffer.from(text);
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'max-age=600' }).end(body);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const sitePort = server.address().port;

/* ---------------------------------------------------------------- checks */
let passed = 0;
const failures = [];
async function t(name, fn) {
  try {
    const note = await fn();
    passed++;
    console.log('  ok   ' + name + (note ? ` (${note})` : ''));
  } catch (e) {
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

  await t(`${screen}: signing in and saving the site on the device`, async () => {
    await page.goto(url);
    await page.fill('#authEmail', email);
    await page.fill('#authPassword', 'secret1');
    await page.click('#authSubmit');
    await appShown(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.evaluate(() => (location.hash = '#settings'));
    await page.waitForFunction(() => /saved on this device/.test(document.getElementById('offlineStatus').textContent));
    await page.locator('#installPanel').scrollIntoViewIfNeeded();
    await shot(page, screen + '-install');
  });

  await t(`${screen}: a reload with no network opens the app with its rounds`, async () => {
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

  await t(`${screen}: a fresh start with no network opens on a round's own page`, async () => {
    const began = await startAgain('#rounds/r4');
    await page.waitForFunction(() => /Royal Durban/.test(document.getElementById('roundDetailBody').textContent), null, { timeout: 30000 });
    const ms = Date.now() - began;
    await shot(page, screen + '-offline-round');
    assert.ok(ms < 8000, `took ${ms} ms`);
    return ms + ' ms';
  });

  await t(`${screen}: with no network a bar says so`, async () => {
    await page.waitForFunction(() => /You are offline/.test(document.getElementById('offlineBar').textContent) && !document.getElementById('offlineBar').hidden);
  });

  if (options.hasTouch) await t(`${screen}: the course list in Add round moves with a swipe`, async () => {
    await page.evaluate(() => document.getElementById('addFab').click());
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

  await t(`${screen}: a round changed with no network is kept after a restart and sent when it returns`, async () => {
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
  const fits = async (what) => {
    for (const width of screen === 'phone' ? [320, 360, 412] : [1280]) {
      await page.setViewportSize({ width, height: 780 });
      await page.waitForTimeout(60);
      const wide = await page.evaluate(() => {
        const limit = document.documentElement.clientWidth;
        const scrolls = (el) => el.closest('.sc-scroll');
        return [...document.querySelectorAll('.main *')].filter((el) => el.getClientRects().length && !scrolls(el) && el.getBoundingClientRect().right > limit + 0.5).map((el) => el.className || el.tagName).slice(0, 3);
      });
      const inner = await page.evaluate(() => [window.innerWidth, document.documentElement.scrollWidth]);
      assert.deepEqual([wide, Math.max(...inner)], [[], width], `${what} at ${width}`);
    }
    await page.setViewportSize(options.viewport);
  };

  await t(`${screen}: a live round scored with no network survives a restart, and is sent when it returns`, async () => {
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
      await tap('[data-live-add]');
      await page.fill(`[data-live-name="${i}"]`, name);
    }
    await fits('the start page');
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, screen + '-live-start');
    await page.evaluate(() => window.scrollTo(0, 9999));
    await shot(page, screen + '-live-start-2');
    await tap('[data-live-start]');
    for (let i = 0; i < 9; i++) {
      for (let p = 0; p < 4; p++) for (let n = 0; n <= (i + p) % 3; n++) await tap(`[data-live-strokes="${p}"][data-by="1"]`);
      await tap('[data-live-putts="0"][data-by="1"]');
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
      await tap('[data-live-strokes="0"][data-by="1"]');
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

  await t(`${screen}: a second phone carries on, and the first, back from no signal, stops without overwriting`, async () => {
    const start = async (p) => {
      await p.evaluate(() => (location.hash = '#live'));
      await p.click('#livePage [data-pick-mine]');
      await p.waitForSelector('#livePage input[name=lvTee]:checked');
      await p.click('#livePage [data-live-start]');
    };
    const score = async (p, holes) => {
      for (let i = 0; i < holes; i++) {
        await p.click('#livePage [data-live-strokes="0"][data-by="1"]');
        await p.click('#livePage [data-live-step="1"]');
      }
    };
    await startAgain();
    await appShown(page);
    await start(page);
    await score(page, 3);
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
    await score(page, 3);
    await second.click('#liveHome [data-live-continue]');
    await second.click('.dlg [data-dlg=ok]');
    await second.waitForSelector('#livePage .lv-hole');
    await second.click('#livePage [data-live-strokes="0"][data-by="1"]');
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

  await t(`${screen}: the install button shows when the browser offers it, and asks once`, async () => {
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

  await t(`${screen}: the game page opens with no network`, async () => {
    const game = await context.newPage();
    await game.goto(url + 'game/?seed=abc');
    await game.waitForFunction(() => Boolean(window.handiGolf));
    await game.close();
  });

  await t(`${screen}: a deploy never changes the open page, and the next start gets it`, async () => {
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

  // Bars but no data: requests neither answer nor fail (see startAuth in js/firebase.js).
  await t(`${screen}: a start on a signal that never answers still opens`, async () => {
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

  await t(`${screen}: signing out returns to a sign-in screen whose Google button opens its pop-up`, async () => {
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

  await t(`${screen}: no script errors`, async () => assert.deepEqual(errors, []));
  await context.close();
}

await browser.close();
server.close();
await env.cleanup();
console.log(`${passed} checks passed, ${failures.length} failed`);
failures.forEach((f) => console.log('  FAILED ' + f));
process.exit(failures.length ? 1 : 0);
