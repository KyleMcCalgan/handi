import { register } from 'node:module';
register('./loader.mjs', import.meta.url);
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteField, deleteDoc, getDocs, collection, Timestamp, onSnapshot, disableNetwork, enableNetwork } from 'firebase/firestore';
import assert from 'node:assert/strict';
import { installDom, until, sleep, type, click, choose, select } from './dom.mjs';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const env = await initializeTestEnvironment({
  projectId: 'demo-handi',
  firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'), host, port: Number(port) },
});
const as = (uid) => (globalThis.__db = env.authenticatedContext(uid).firestore());
const seed = (fn) => env.withSecurityRulesDisabled((c) => fn(c.firestore()));
const ts = Timestamp.now();

import { writeFileSync, mkdirSync } from 'node:fs';
// SNAP_DIR=folder saves the page's HTML at key moments, so the screens can be looked at in a real browser.
function snap(name) {
  if (!process.env.SNAP_DIR) return;
  mkdirSync(process.env.SNAP_DIR, { recursive: true });
  const root = document.documentElement.cloneNode(true);
  root.querySelectorAll('script').forEach((n) => n.remove());
  root.querySelector('.shell')?.removeAttribute('hidden');
  root.querySelector('#authScreen')?.setAttribute('hidden', '');
  const base = new URL('../../', import.meta.url).href;
  writeFileSync(process.env.SNAP_DIR + '/' + name + '.html', '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="' + base + '"><link rel="stylesheet" href="css/styles.css"></head>' + root.querySelector('body').outerHTML.replace('<body', '<body') + '</html>');
}

let passed = 0;
const failures = [];
async function t(name, fn) {
  // PART=games runs only the games on a live round, PART=rest everything else, so they can run side by side
  if (process.env.CASE && !name.includes(process.env.CASE)) return;
  if (process.env.PART && (process.env.PART === 'games') !== name.startsWith('games:')) return;
  try {
    await fn();
    await sleep(200);
    const left = document.querySelector('.dlg');
    if (left) {
      const text = left.textContent.replace(/\s+/g, ' ').trim();
      left.closest('.dlg-backdrop').remove();
      throw new Error('left a dialog open: ' + text);
    }
    passed++;
  } catch (e) {
    failures.push(`${name}\n      ${String(e.stack || e).split('\n').slice(0, 5).join('\n      ')}`);
  }
}

/* ------------------------------------------------------------------ data */
await env.clearFirestore();
const block = (rating, slope, par, source = 'official', by = 'admin1', name = 'Kyle') => ({ par, rating, slope, source, addedBy: by, addedByName: name, addedAt: ts });
const base = { useCourseRatings: true, useCustomSelection: false, customBestCount: 8, customWindowCount: 20 };
await seed(async (db) => {
  await setDoc(doc(db, 'roles/admin1'), { role: 'admin' });
  await setDoc(doc(db, 'roles/adder1'), { role: 'adder', name: 'Adder', grantedBy: 'admin1', grantedAt: ts });
  const venue = (name, source, by) => ({ name, nameLower: name.toLowerCase(), nameTokens: [], source, createdBy: by, createdAt: ts });
  await setDoc(doc(db, 'courses/royaldurbangolfclub'), { ...venue('Royal Durban Golf Club', 'official', 'admin1'), town: 'Durban', nameTokens: ['roy', 'roya', 'royal', 'dur', 'durb', 'durba', 'durban'] });
  await setDoc(doc(db, 'courses/royaldurbangolfclub/tees/white'), { name: 'White', holes: 18, source: 'official', createdBy: 'admin1', createdAt: ts, men: block(71.2, 128, 72), women: block(73.1, 130, 72) });
  await setDoc(doc(db, 'courses/royaldurbangolfclub/tees/blue'), { name: 'Blue', holes: 18, source: 'official', createdBy: 'admin1', createdAt: ts, men: block(73.4, 135, 72) });
  await setDoc(doc(db, 'courses/maccauvlei'), { ...venue('Maccauvlei', 'community', 'u9'), nameTokens: ['mac', 'macc', 'macca'] });
  await setDoc(doc(db, 'courses/maccauvlei/tees/white'), { name: 'White', holes: 18, source: 'community', createdBy: 'u9', createdAt: ts });
  await setDoc(doc(db, 'courses/aifoundclub'), { ...venue('AI Found Club', 'ai', 'admin1'), town: 'Pretoria', nameTokens: ['ai', 'fou', 'foun', 'found', 'clu'] });
  await setDoc(doc(db, 'courses/aifoundclub/tees/white'), { name: 'White', holes: 18, source: 'ai', createdBy: 'admin1', createdAt: ts, men: block(70.3, 126, 72, 'ai', 'admin1', 'Kyle') });
  for (let i = 1; i <= 24; i++) {
    const n = 'Zeta Browse ' + String(i).padStart(2, '0');
    await setDoc(doc(db, 'courses/' + n.toLowerCase().replace(/[^a-z0-9]/g, '')), { ...venue(n, 'community', 'u9'), nameTokens: ['zet', 'zeta', 'bro', 'brow', 'brows', 'browse'] });
  }
  await setDoc(doc(db, 'users/u1'), { ...base, ratingSet: 'men' });
  const r = (id, date, course, courseId, tee, teeId, score, par, extra = {}) => ({ date, courseId, teeId, courseName: course, teeName: tee, holes: 18, ratingSet: 'men', score, par, qualifying: true, notes: '', ...extra });
  const rd = { rating: 71.2, slope: 128, ratingSource: 'official' };
  await setDoc(doc(db, 'users/u1/rounds/a1'), r('a1', '2026-10-01', 'Royal Durban Golf Club', 'royaldurbangolfclub', 'White', 'white', 92, 72, rd));
  await setDoc(doc(db, 'users/u1/rounds/a2'), r('a2', '2026-10-08', 'Royal Durban Golf Club', 'royaldurbangolfclub', 'White', 'white', 90, 72, rd));
  await setDoc(doc(db, 'users/u1/rounds/a3'), r('a3', '2026-10-15', 'Royal Durban Golf Club', 'royaldurbangolfclub', 'White', 'white', 88, 72, rd));
  await setDoc(doc(db, 'users/u1/rounds/a4'), r('a4', '2026-10-22', 'Maccauvlei', 'maccauvlei', 'White', 'white', 95, 72)); // no rating yet
  await setDoc(doc(db, 'users/u1/rounds/a5'), r('a5', '2026-10-29', 'Royal Durban Golf Club', 'royaldurbangolfclub', 'White', 'white', 45, 36, { holes: 9, ...rd }));
  await setDoc(doc(db, 'users/u7'), base); // no rating set chosen yet
  await setDoc(doc(db, 'users/admin1'), { ...base, ratingSet: 'men' });
  // they have answered whether friends see when they play, so that question does not come in between
  for (const uid of ['u1', 'u8', 'u9', 'g1', 'g2', 'l1', 'l2', 'l3', 'l4']) await setDoc(doc(db, 'users', uid, 'game/playing'), { on: true });
});

/* ----------------------------------------------------------- start the app */
const dom = installDom();
globalThis.__nativeDialogs = 0;
for (const name of ['confirm', 'alert', 'prompt']) window[name] = globalThis[name] = () => (globalThis.__nativeDialogs++, true);
as('u1');
globalThis.__uid = 'u1';
globalThis.__name = 'Una';
await import(new URL('../../js/app.js', import.meta.url).href);
await until(() => globalThis.__fireUser, 'the app to register for sign-in');
const $ = (id) => document.getElementById(id);
const q = (sel, root = document) => root.querySelector(sel);
const qa = (sel, root = document) => [...root.querySelectorAll(sel)];
const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
async function signIn(uid, name) {
  as(uid);
  globalThis.__uid = uid;
  globalThis.__name = name;
  globalThis.__appShown = false;
  globalThis.__fireUser({ uid, email: uid + '@example.com' });
  await until(() => globalThis.__appShown, 'the app to show');
  await sleep(300);
}
await signIn('u1', 'Una');

await t('the overview loads the player\'s rounds, with courses, tees and a handicap', async () => {
  const history = text($('historyTable'));
  assert.match(history, /Royal Durban Golf Club/);
  assert.match(history, /White/);
  assert.match(history, /Men's 71\.2 \/ 128/);
  assert.ok($('adminNavGroup').hidden, 'the admin menu is hidden for a normal user');
  assert.match(text($('kpis')), /Estimated handicap/);
});

await t('a round with no rating says so, and a 9-hole round is recorded but not counted', async () => {
  const rows = qa('#historyTable .round-row');
  const mac = rows.find((r) => /Maccauvlei/.test(r.textContent));
  assert.match(mac.textContent, /Needs a rating/, 'a round with no rating says so');
  const nine = rows.find((r) => /9 holes/.test(r.textContent));
  assert.ok(nine, 'the 9-hole round is listed');
  assert.match(nine.textContent, /not counted/i);
  assert.ok(qa('#historyTable .rr-group-head').length >= 1, 'rounds are grouped by month');
  const card = qa('#xSummary .statbox').find((c) => /Qualifying rounds/.test(c.textContent));
  assert.equal(text(q('.n', card)), '4', 'the 9-hole round is not counted, the four 18-hole rounds are: ' + text($('xSummary')));
  assert.match(text(card), /3 with a rating/, 'the unrated round is counted as qualifying but not scored');
});

await t('the what-if pickers list the tee sets the player has rated', async () => {
  const opts = qa('#forecastEstimator .est-course option').map((o) => o.textContent);
  assert.ok(opts.includes('Royal Durban Golf Club · White'), opts.join('|'));
  assert.ok(!opts.some((o) => /Maccauvlei/.test(o)), 'unrated tees are not offered');
});

await t('what friends are sent leaves out 9-hole rounds', async () => {
  await until(() => globalThis.__published, 'a publish');
  assert.ok(globalThis.__published.rounds.every((r) => r.holes !== 9));
  assert.equal(globalThis.__published.rounds.length, 4);
});

/* ------------------------------------------------- navigation and pages */
await t('Home answers what my handicap is, what changed and what is next', async () => {
  assert.match(text($('targetRows')), /^Royal Durban Golf ClubWhite ?\d+/, 'only rated tees: ' + text($('targetRows')));
  assert.match(text($('homeStats')), /Your low.*Next to drop off/);
  assert.ok($('calcBar').hidden, 'the switch is in the handicap card, not above it');
  const values = qa('#kpis .seg b').map(text);
  assert.equal(values.length, 2);
  assert.ok(values.every((v) => /^\d+\.\d$/.test(v)), 'both ways of calculating show their handicap: ' + values);
  assert.equal(values[1], text(q('#kpis .hm-now .v')), 'the chosen one is the big number');
  assert.match(text(q('#kpis .card')), /since your last round/);
  assert.ok(qa('#recentRounds .round-row').length >= 4, 'recent rounds are listed');
  assert.match(text(q('#kpis .card')), /includes a −2\.0 early-record adjustment/, text(q('#kpis .card')));
});

await t('the shortcuts and live stats on Home open the page behind them', async () => {
  assert.deepEqual(qa('#homeTools strong').map(text), ['Score it live', 'What do I hit?', 'What if I shoot?', 'Daily hole']);
  for (const [key, hash] of [['low', '#analysis/statistics'], ['drop', '#analysis'], ['daily', '#play']]) {
    click(q(`#dashboard [data-home=${key}]`));
    assert.equal(window.location.hash, hash);
    click(q('.sidebar [data-view=dashboard]'));
  }
});

await t('What do I need to shoot? follows the target, the number of rounds and the courses chosen', async () => {
  const score = () => Number(text(q('#targetRows b')));
  const now = Number(text(q('#kpis .hm-now .v')));
  assert.equal(Number($('targetInput').value), Number((now - 0.5).toFixed(1)), 'it suggests half a stroke');
  click(q('[data-target-count="1"]'));
  const first = score();
  click(q('[data-target-step="-0.1"]'));
  assert.equal(Number($('targetInput').value), Number((now - 0.6).toFixed(1)));
  type($('targetInput'), String(now - 4));
  assert.ok(score() < first, 'a lower handicap asks for a lower score');
  type($('targetInput'), String(now + 1));
  assert.match(text($('targetNote')), /Choose a number lower than/);
  type($('targetInput'), (now - 1).toFixed(1));
  click($('targetOther'));
  type($('tgQuery'), 'ai found');
  click(await until(() => q('#courseBody [data-pick-venue=aifoundclub]'), 'the course'));
  assert.ok(!q('#courseBody [data-new-venue]'), 'nothing to add here');
  click(await until(() => q('[data-target-tee=white]'), 'its tees'));
  assert.ok(!$('courseOverlay').classList.contains('show'));
  assert.match(text($('targetRows')), /AI Found ClubWhite ?\d+/);
  click(q('[data-target-drop]'));
  assert.doesNotMatch(text($('targetRows')), /AI Found/);
});

await t('a goal is checked, saved for the way of calculating in use, and can be removed and put back', async () => {
  const goals = async () => (await getDoc(doc(globalThis.__db, 'users/u1'))).data().goals;
  const now = Number(text(q('#kpis .hm-now .v')));
  click(q('#kpis [data-home=goal]'));
  type($('goalInput'), String(now + 1));
  $('goalForm').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  assert.match(text($('goalError')), /Choose a number lower than/);
  type($('goalInput'), '10');
  $('goalForm').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await until(async () => (await goals())?.rating?.target === 10, 'the goal');
  assert.deepEqual(await goals(), { rating: { target: 10, from: now } });
  assert.match(text(q('.hm-goal')), /Goal 10\.0.*to go/);
  assert.ok(q('#handicapChart .markline'), 'the goal is on the trend');
  click(q('#kpis [data-mode=overPar]'));
  assert.ok(q('.hm-set-goal'), 'the other way of calculating has no goal');
  click(q('#kpis [data-mode=rating]'));
  click(q('#kpis [data-home=goal]'));
  click($('goalRemove'));
  await until(async () => !(await goals()), 'it to go');
  click(q('#toast .toast-action'));
  await until(async () => (await goals())?.rating?.target === 10, 'the undo');
});

await t('a round left out of the estimate is reported once, with a way to fix it', async () => {
  assert.equal($('omittedNotice').hidden, false);
  assert.match(text($('omittedNotice')), /1 round in your current window has no rating/);
  assert.ok(q('[data-rate]', $('omittedNotice')));
});

await t('the mode switch at the top changes the whole app and is saved', async () => {
  click(q('#kpis [data-mode=overPar]'));
  await until(async () => (await getDoc(doc(globalThis.__db, 'users/u1'))).data().useCourseRatings === false, 'the setting');
  assert.equal($('omittedNotice').hidden, true, 'nothing is left out in over par mode');
  assert.equal(q('#kpis .on').dataset.mode, 'overPar');
  assert.equal(q('#settingsSwitch .on').dataset.mode, 'overPar', 'Settings shows the same choice');
  click(q('#settingsSwitch [data-mode=rating]'));
  await until(async () => (await getDoc(doc(globalThis.__db, 'users/u1'))).data().useCourseRatings === true, 'back again');
  assert.equal(q('#kpis .on').dataset.mode, 'rating');
});

await t('every page has its own address, and Back returns to the page before', async () => {
  click(q('.sidebar [data-view=courses]'));
  assert.equal(window.location.hash, '#courses');
  click(q('.sidebar [data-view=analysis]'));
  assert.equal(window.location.hash, '#analysis');
  assert.equal(q('.view.active').id, 'analysis');
  click(q('.analysis-tabs [data-view=insights]'));
  assert.equal(window.location.hash, '#analysis/statistics');
  assert.equal($('forecast').hidden, true);
  window.history.back();
  await until(() => window.location.hash === '#analysis' && $('forecast').hidden === false, 'the Forecast tab again');
  window.history.back();
  await until(() => q('.view.active').id === 'courses', 'Courses again');
});

await t('the link at the top of a page goes back to the page that led there, and so does Back after an edit', async () => {
  const backLink = () => q('.view.active .back-link');
  const on = (hash, what) => until(() => window.location.hash === hash, what + ', not ' + window.location.hash);
  click(q('.sidebar [data-view=rounds]'));
  click(q('#historyTable .round-row[data-round=a2] .rr-main'));
  assert.equal(text(backLink()), '‹ Rounds');
  click(q('.sidebar [data-view=analysis]'));
  click(q('.analysis-tabs [data-view=insights]'));
  // what a tap on a chart shows there: a button for one round
  const id = 'a2';
  const tap = (name) => {
    const button = document.createElement('button');
    button.dataset[name] = id;
    $('insights').append(button);
    click(button);
    button.remove();
  };
  tap('edit');
  await on(`#rounds/${id}/edit`, 'the edit page');
  click($('flowClose'));
  await on('#analysis/statistics', 'Statistics after closing the edit');
  tap('roundGo');
  assert.equal(text(backLink()), '‹ Statistics');
  click(q('#roundDetail [data-round-go]'));
  assert.equal(text(backLink()), '‹ Statistics', 'another round keeps the way back');
  const other = window.location.hash;
  click(q('#roundDetail [data-edit]'));
  await on(other + '/edit', 'the edit page');
  click($('flowClose'));
  await on(other, 'the round');
  assert.equal(text(backLink()), '‹ Statistics');
  click(backLink());
  await on('#analysis/statistics', 'Statistics, past the edit that was closed');
  assert.ok($('insights').hidden === false);
});

await t('the account menu holds Account, Settings, Help and Sign out', async () => {
  assert.equal($('accountMenu').hidden, true);
  click($('accountToggle'));
  assert.equal($('accountMenu').hidden, false);
  assert.ok(q('#accountMenu [data-view=account]') && q('#accountMenu [data-view=settings]') && q('#accountMenu [data-view=guide]') && q('#accountMenu #signOutNav'));
  click(q('#accountMenu [data-view=settings]'));
  assert.equal($('accountMenu').hidden, true);
  assert.equal(q('.view.active').id, 'settings');
  assert.ok($('estimateTop').hidden && $('addTop').hidden, 'no round buttons on Settings');
  click(q('#accountMenu [data-view=account]'));
  assert.equal(window.location.hash, '#account');
  assert.equal(q('.view.active').id, 'account');
  assert.equal(text($('pageTitle')), 'Account');
});

await t('nothing was lost between Settings and Account, and neither repeats the other', async () => {
  const has = (page, ids) => ids.forEach((id) => assert.ok(q('#' + id, $(page)), id + ' is on ' + page));
  has('settings', ['settingsSwitch', 'ratingSetChoices', 'customSelectionToggle', 'saveCustomSelection', 'settingsUnit', 'installPanel', 'offlineStatus']);
  has('account', ['nameForm', 'setCode', 'accountEmail', 'accountMethod', 'pwForm', 'accountSignOut', 'exportBtn', 'importBtn', 'importPreview', 'deleteForm']);
  assert.equal(q('.settings > :nth-last-child(2)', $('account')).contains($('deleteForm')), true, 'deleting the account comes last');
  for (const page of ['account', 'help', 'privacy', 'terms']) assert.ok(q(`a[href="#${page}"]`, $('settings')), 'Settings leads to ' + page);
});

await t('Settings changes the distances of the yardage book, and says which is chosen', async () => {
  const unit = async () => (await getDoc(doc(globalThis.__db, 'users/u1'))).data().distanceUnit;
  click(q('#settingsUnit [data-distance-unit=yd]'));
  await until(async () => (await unit()) === 'yd', 'yards');
  assert.equal(q('#settingsUnit .on').dataset.distanceUnit, 'yd');
  click(q('#settingsUnit [data-distance-unit=m]'));
  await until(async () => (await unit()) === 'm', 'metres');
});

await t('Help finds answers by what somebody would type', async () => {
  click(q('#accountMenu [data-view=guide]'));
  const shown = () => qa('#guide details').filter((x) => !x.hidden && !x.closest('.help-group').hidden);
  const all = shown().length;
  type($('helpSearch'), 'password');
  assert.ok(shown().some((x) => /name or password/.test(text(x))), 'password');
  type($('helpSearch'), 'offline');
  assert.match(text(shown()[0]), /without signal/);
  type($('helpSearch'), 'zzzz');
  assert.equal(shown().length, 0);
  assert.match(text($('helpFound')), /Nothing found/);
  type($('helpSearch'), '');
  assert.equal(shown().length, all);
});

await t('the privacy notice and terms open in the app, from their own addresses', async () => {
  window.location.hash = '#privacy';
  await until(() => q('.view.active').id === 'legal' && /Privacy notice/.test(text(q('#legalBody h2'))), 'the privacy notice');
  window.location.hash = '#terms';
  await until(() => /Terms of use/.test(text(q('#legalBody h2'))), 'the terms');
  assert.equal(window.location.hash, '#terms');
  assert.ok($('publicPage').hidden);
});

await t('one estimator: the Forecast tab and the pop-up give the same answer', async () => {
  click(q('.sidebar [data-view=dashboard]'));
  click(q('#homeTools [data-home=whatIf]'));
  const box = $('modalEstimator');
  type(q('.est-score', box), '85');
  select(q('.est-course', box), 'royaldurbangolfclub__white');
  assert.match(text(q('.est-out', box)), /Handicap after this round/);
  type(q('.est-score', $('forecastEstimator')), '85');
  select(q('.est-course', $('forecastEstimator')), 'royaldurbangolfclub__white');
  assert.equal(text(q('.est-out', $('forecastEstimator'))), text(q('.est-out', box)));
  click(q('#estimateOverlay [data-close=estimateOverlay]'));
});

await t('results by course open into tee sets', async () => {
  click(q('.sidebar [data-view=analysis]'));
  click(q('.analysis-tabs [data-view=insights]'));
  const row = qa('#courseBreakdown .course-row').find((r) => /Royal Durban/.test(r.textContent));
  click(q('[data-course-tees]', row));
  await until(() => q('#courseBreakdown .cr-tee'), 'the tee sets');
  assert.match(text(q('#courseBreakdown .cr-tees')), /White tees/);
  assert.ok(q('#courseBreakdown [data-open-course]'));
  click(q('.sidebar [data-view=dashboard]'));
});

await t('the phone bar: + offers a scorecard or a round, More opens the menu, and a round line opens that round', async () => {
  click($('addFab'));
  assert.ok($('addMenu').classList.contains('open') && !$('addBackdrop').hidden);
  assert.equal($('addFab').getAttribute('aria-expanded'), 'true');
  click($('addFab'));
  assert.ok(!$('addMenu').classList.contains('open') && $('addBackdrop').hidden, '+ again closes it');
  click($('addFab'));
  click($('addBackdrop'));
  assert.ok(!$('addMenu').classList.contains('open'), 'a tap outside closes it');
  click($('addFab'));
  assert.equal(text($('addMenuCardName')), 'New scorecard');
  click($('addMenuCard'));
  await until(() => $('live').classList.contains('active'), 'the new scorecard page');
  assert.ok(!$('addMenu').classList.contains('open'));
  window.history.back();
  await until(() => !$('live').classList.contains('active'), 'to leave the new scorecard page');
  click($('addFab'));
  click($('addMenuRound'));
  await until(() => $('roundFlow').classList.contains('active') && q('#rsQuery'), 'the add round page');
  assert.ok(document.body.classList.contains('on-flow'));
  click($('flowClose'));
  await until(() => !$('roundFlow').classList.contains('active'), 'to leave the add round page');
  click($('moreToggle'));
  assert.ok($('sidebar').classList.contains('menu-open'));
  click(q('.sidebar [data-view=courses]'));
  assert.ok(!$('sidebar').classList.contains('menu-open'), 'choosing a page closes the menu');
  assert.ok($('moreToggle').classList.contains('active'));
  click(q('#bottomNav [data-view=analysis]'));
  assert.equal(q('.view.active').id, 'analysis');
  assert.ok(q('#bottomNav [data-view=analysis]').classList.contains('active') && !$('moreToggle').classList.contains('active'));
  click(q('#bottomNav [data-view=rounds]'));
  assert.equal(q('.view.active').id, 'rounds');
  snap('rounds');
  click(q('#historyTable .round-row[data-round=a2] .rr-main'));
  await until(() => $('roundDetail').classList.contains('active') && /Royal Durban Golf Club/.test(text($('roundDetailBody'))), 'the round page');
  assert.match(window.location.hash, /^#rounds\/a2$/);
  snap('round-detail');
  assert.match(text($('roundDetailBody')), /Counts towards your handicap|Not counted|In your window/);
  click(q('[data-edit=a2]'));
  await until(() => $('rsScore') && $('rsScore').value === '90', 'the round to edit');
  click($('flowClose'));
  await until(() => $('roundDetail').classList.contains('active'), 'back on the round page');
  click(q('#bottomNav [data-view=dashboard]'));
});

await t('Analysis sections fold, with the first of each tab open', async () => {
  const panels = qa('#insights .panel');
  assert.equal(panels.length, 9 + 1); // the nine, and the hidden "no statistics yet"
  panels.shift();
  assert.ok(!panels[0].classList.contains('closed'));
  assert.ok(panels.slice(1).every((p) => p.classList.contains('closed')));
});

/* ---------------------------------------------------------- add a round */
const flowOpen = () => $('roundFlow').classList.contains('active');
const openSheet = async () => {
  click($('addTop'));
  await until(() => flowOpen() && q('#roundSheetBody *'), 'the add round page');
};
const goNext = async (waitFor) => {
  await until(() => !$('flowNext').disabled, 'the Next button (' + $('flowNext').hidden + ' hidden; page: ' + text($('roundSheetBody')).slice(0, 250) + ')');
  click($('flowNext'));
  await until(() => q(waitFor), 'the next step');
};
const dialogOk = async () => {
  const b = await until(() => q('.dlg [data-dlg=ok]'), 'a dialog');
  globalThis.__lastDialog = text(q('.dlg'));
  click(b);
};
const saved = async (id) => (await getDoc(doc(globalThis.__db, 'users/u1/rounds/' + id))).data();
const latestRound = async (exceptIds) => {
  const snap = await getDocs(collection(globalThis.__db, 'users/u1/rounds'));
  return snap.docs.find((d) => !exceptIds.includes(d.id));
};
const known = ['a1', 'a2', 'a3', 'a4', 'a5'];

await t('add a round at one of my courses: pick it, score it, check it, one Save', async () => {
  await openSheet();
  assert.ok(q('#rsQuery'), 'the search box is first');
  assert.equal(qa('#flowDots .dot').length, 3, 'three dots show the steps');
  assert.equal(q('#flowDots .dot.on').getAttribute('aria-label'), 'Step 1 of 3: Course and tees');
  assert.equal(window.location.hash, '#add/course');
  snap('sheet-1-search');
  const rows = qa('[data-pick-mine]');
  assert.ok(rows.length >= 1, 'my courses are listed first: ' + text($('roundSheetBody')).slice(0, 300));
  assert.match(text(rows[0]), /Royal Durban Golf Club|Maccauvlei/);
  assert.match(text(rows.find((r) => /Royal Durban/.test(r.textContent))), /par 72 · 71\.2 \/ 128/, 'a 9-hole round does not set the par shown for the tee');
  click(rows.find((r) => /Royal Durban/.test(r.textContent)));
  await until(() => q('#rsScore'), 'the score step');
  assert.equal(window.location.hash, '#add/score', 'choosing one of my tees goes straight to the score');
  assert.match(text(q('.rv-recap')), /Royal Durban Golf Club/);
  type($('rsScore'), '85');
  await until(() => /Differential/.test(text($('rsPreview'))), 'the preview');
  snap('sheet-2-details');
  await goNext('#roundSave:not([hidden])');
  assert.equal(window.location.hash, '#add/review');
  snap('sheet-5-review');
  assert.equal($('rsPar').value, '72');
  assert.ok($('rsPar').readOnly, 'par comes from the tee');
  assert.match(text($('roundSheetBody')), /Royal Durban Golf Club/);
  assert.match(text($('rsPreview')), /Differential \+?-?\d/);
  assert.match(text($('rsPreview')), /Men's 71\.2 \/ 128 \(Handi official\)/);
  click($('roundSave'));
  const doc1 = await until(async () => latestRound(known), 'the round to be saved');
  const r = doc1.data();
  known.push(doc1.id);
  assert.deepEqual([r.courseId, r.teeId, r.teeName, r.score, r.par, r.holes, r.ratingSet, r.rating, r.slope, r.ratingSource], ['royaldurbangolfclub', 'white', 'White', 85, 72, 18, 'men', 71.2, 128, 'official']);
  await until(() => $('roundDetail').classList.contains('active') && new RegExp('#rounds/' + doc1.id).test(window.location.hash), 'the new round page');
  assert.match(text($('roundDetailBody')), /85/);
});

await t('the dots go back to earlier steps, and Back moves one step', async () => {
  await openSheet();
  click(qa('[data-pick-mine]').find((r) => /Royal Durban/.test(r.textContent)));
  await until(() => q('#rsScore'), 'the score step');
  type($('rsScore'), '80');
  await goNext('#roundSave:not([hidden])');
  click(q('#flowDots .dot[data-dot=course]'));
  await until(() => q('input[name=rsTee]'), 'the first step, with the tees');
  assert.equal(q('input[name=rsTee]:checked').value, 'white');
  click($('flowNext'));
  await until(() => $('rsScore') && $('rsScore').value === '80', 'the score kept');
  click($('flowBack'));
  await until(() => q('input[name=rsTee]'), 'back to the first step');
  click($('flowClose'));
  await until(() => !flowOpen(), 'to leave');
  assert.equal((await getDocs(collection(globalThis.__db, 'users/u1/rounds'))).size, known.length, 'nothing saved');
});

await t('search the shared library, choose another tee set, and the rating shown is for the player\'s table', async () => {
  await openSheet();
  type($('rsQuery'), 'mac');
  await sleep(50);
  assert.ok(qa('[data-pick-mine]').some((r) => /Maccauvlei/.test(r.textContent)));
  type($('rsQuery'), 'royal durb');
  await sleep(500);
  click($('roundSheetBody').querySelector('[data-pick-mine]'));
  await until(() => q('#rsScore'), 'the score step');
  click(q('[data-goto=course]'));
  await until(() => qa('input[name=rsTee]').length >= 2, 'the tee list');
  const labels = qa('.rs-tee').map(text);
  assert.ok(labels.some((l) => /Blue/.test(l) && /73\.4 \/ 135/.test(l)), labels.join('|'));
  assert.ok(labels.some((l) => /White/.test(l) && /71\.2 \/ 128/.test(l)));
  choose(q('input[name=rsTee][value=blue]'));
  snap('sheet-3-tees');
  await goNext('#rsScore');
  type($('rsScore'), '88');
  await goNext('#rsPar');
  await until(() => $('rsPar').value === '72', 'par');
  await until(() => /73\.4 \/ 135/.test(text($('rsPreview'))), 'preview for the Blue tees');
  click($('flowClose'));
  await until(() => !flowOpen(), 'to leave');
});

await t('a fuzzy search finds a word from inside a name, and a slip in spelling', async () => {
  await openSheet();
  type($('rsQuery'), 'ritzburg');
  await sleep(500);
  assert.ok(qa('[data-new-venue]').length >= 1, 'nothing in the library has that word');
  type($('rsQuery'), 'durbn');
  await sleep(500);
  assert.ok(qa('[data-pick-mine]').some((r) => /Royal Durban/.test(r.textContent)), 'a slip still finds Royal Durban');
  click($('flowClose'));
  await until(() => !flowOpen(), 'to leave');
});

await t('cancelling the add round page writes nothing, even after starting a new course', async () => {
  await openSheet();
  type($('rsQuery'), 'Zululand Golf Estate');
  await sleep(500);
  click(q('[data-new-venue]'));
  await until(() => $('rsVenueName'), 'the new course form');
  assert.equal($('rsVenueName').value, 'Zululand Golf Estate');
  await goNext('#rsScore');
  type($('rsScore'), '99');
  click($('flowClose'));
  await sleep(300);
  assert.ok(!flowOpen());
  assert.equal((await getDoc(doc(globalThis.__db, 'courses/zululandgolfestate'))).exists(), false, 'no course was created');
  assert.equal((await getDocs(collection(globalThis.__db, 'users/u1/rounds'))).size, known.length, 'no round either');
});

await t('an add round address with nothing in progress goes back to the rounds', async () => {
  window.location.hash = '#add/review';
  window.dispatchEvent(new window.Event('popstate'));
  await sleep(100);
  assert.ok(!flowOpen(), 'the page needs a round in progress');
});

await t('add a round at a brand-new course with its own tee set and rating: all of it saved in one go', async () => {
  await openSheet();
  type($('rsQuery'), 'Zululand Golf Estate');
  await sleep(500);
  click(q('[data-new-venue]'));
  await until(() => $('rsVenueName'), 'the new course form');
  type($('rsVenueTown'), 'Eshowe');
  select($('rsTeeName'), 'Yellow');
  await goNext('#rsScore');
  type($('rsScore'), '84');
  await goNext('#rsPar');
  type($('rsPar'), '71');
  type($('rsRating'), '70.4');
  type($('rsSlope'), '126');
  await until(() => /Differential/.test(text($('rsPreview'))), 'preview');
  snap('sheet-4-new-course');
  assert.match(text($('rsPreview')), /70\.4 \/ 126 \(Community\)/);
  click($('roundSave'));
  await until(async () => (await getDoc(doc(globalThis.__db, 'courses/zululandgolfestate/tees/yellow'))).exists(), 'the new tee');
  const db = globalThis.__db;
  const v = (await getDoc(doc(db, 'courses/zululandgolfestate'))).data();
  assert.deepEqual([v.name, v.town, v.source, v.createdBy], ['Zululand Golf Estate', 'Eshowe', 'community', 'u1']);
  const tee = (await getDoc(doc(db, 'courses/zululandgolfestate/tees/yellow'))).data();
  assert.deepEqual([tee.men.par, tee.men.rating, tee.men.slope, tee.men.source, tee.men.addedByName], [71, 70.4, 126, 'community', 'Una']);
  const r = await until(async () => latestRound(known), 'the round');
  known.push(r.id);
  assert.deepEqual([r.data().courseName, r.data().teeName, r.data().rating, r.data().ratingSource], ['Zululand Golf Estate', 'Yellow', 70.4, 'community']);
});

await t('keeping a rating for myself saves a personal value, not a shared one', async () => {
  await openSheet();
  click(qa('[data-pick-mine]').find((r) => /Maccauvlei/.test(r.textContent)));
  await until(() => $('rsScore'), 'the score step');
  type($('rsScore'), '93');
  await goNext('#rsRating');
  assert.match(text(q('#rsRating').closest('.rs-box')), /No Men's rating for these tees yet/);
  type($('rsRating'), '69.9');
  type($('rsSlope'), '121');
  choose(q('input[name=rsShare][value=mine]'));
  await sleep(50);
  click($('roundSave'));
  const r = await until(async () => latestRound(known), 'the round');
  known.push(r.id);
  assert.equal(r.data().ratingSource, 'mine');
  const mine = (await getDoc(doc(globalThis.__db, 'users/u1/myRatings/maccauvlei__white__men'))).data();
  assert.deepEqual([mine.rating, mine.slope], [69.9, 121]);
  const shared = (await getDoc(doc(globalThis.__db, 'courses/maccauvlei/tees/white'))).data();
  assert.equal(shared.men, undefined, 'nothing was shared');
});

await t('a 9-hole round is saved without a rating and is not qualifying', async () => {
  await openSheet();
  click(qa('[data-pick-mine]').find((r) => /Royal Durban/.test(r.textContent)));
  await until(() => $('rsScore'), 'the score step');
  click(q('[data-holes="9"]'));
  type($('rsScore'), '44');
  assert.match(text($('rsPreview')), /9-hole rounds do not produce a differential/);
  await goNext('#rsPar');
  assert.equal($('rsPar').value, '36');
  assert.ok($('rsQualifying').disabled);
  click($('roundSave'));
  const r = await until(async () => latestRound(known), 'the round');
  known.push(r.id);
  const d = r.data();
  assert.deepEqual([d.holes, d.qualifying, d.rating], [9, false, undefined]);
});

await t('edit a round from its page: everything is filled in, and the saved rating is kept', async () => {
  click(q('[data-view=rounds]'));
  click(q('#historyTable .round-row[data-round=a1]'));
  await until(() => $('roundDetail').classList.contains('active'), 'the round page');
  click(q('[data-edit="a1"]'));
  await until(() => $('rsScore') && $('rsScore').value === '92', 'the edit page');
  assert.equal($('roundTitle').textContent, 'Edit round');
  assert.equal(window.location.hash, '#rounds/a1/edit');
  assert.ok(!q('#flowDots .dot'), 'editing is one page, so no dots');
  assert.match(text($('roundSheetBody')), /Royal Durban Golf Club/);
  assert.match(text($('rsPreview')), /as saved/);
  type($('rsScore'), '91');
  click($('roundSave'));
  await until(async () => (await saved('a1')).score === 91, 'the edit');
  const r = await saved('a1');
  assert.deepEqual([r.rating, r.slope, r.ratingSource], [71.2, 128, 'official']);
  await until(() => $('roundDetail').classList.contains('active'), 'back on the round page');
});

await t('delete a round: a custom dialog asks first, and Undo puts it back', async () => {
  const id = known[known.length - 1];
  click(q('[data-view=rounds]'));
  click(q(`#historyTable .round-row[data-round="${id}"]`));
  await until(() => $('roundDetail').classList.contains('active'), 'the round page');
  click(q(`[data-delete-round="${id}"]`));
  await until(() => q('.dlg'), 'the confirm dialog');
  assert.match(text(q('.dlg')), /Delete this round\?/);
  assert.equal(globalThis.__nativeDialogs, 0, 'no browser dialog was used');
  click(q('.dlg [data-dlg=cancel]'));
  await sleep(250);
  assert.equal((await getDoc(doc(globalThis.__db, 'users/u1/rounds/' + id))).exists(), true, 'keeping it leaves it alone');
  click(q(`[data-delete-round="${id}"]`));
  await dialogOk();
  await until(async () => !(await getDoc(doc(globalThis.__db, 'users/u1/rounds/' + id))).exists(), 'the delete');
  const undo = await until(() => q('#toast .toast-action'), 'the Undo button');
  assert.match(text($('toast')), /Round deleted/);
  click(undo);
  await until(async () => (await getDoc(doc(globalThis.__db, 'users/u1/rounds/' + id))).exists(), 'the round to come back');
  click(q('[data-view=rounds]'));
  click(q(`#historyTable .round-row[data-round="${id}"]`));
  await until(() => $('roundDetail').classList.contains('active'), 'the round page again');
  click(q(`[data-delete-round="${id}"]`));
  await dialogOk();
  await until(async () => !(await getDoc(doc(globalThis.__db, 'users/u1/rounds/' + id))).exists(), 'the delete');
  await until(() => $('rounds').classList.contains('active'), 'the rounds page after deleting');
});

/* ----------------------------------------------------------- course library */
const rowOf = (id) => q('#courseLibrary [data-open-venue=' + id + ']');
const rowsShown = () => qa('#courseLibrary .cl-row');
const P = $('courseDetailBody');
const onTab = (tab) => q('.co-tabs .active', P)?.dataset.cpTab === tab;
/** Opens a course from the list, then one of its tabs. */
async function openCourse(id, tab) {
  if (window.location.hash !== '#courses') window.location.hash = '#courses';
  await until(() => q('.view.active').id === 'courses' && rowOf(id), 'the course in the list');
  click(rowOf(id)); // looked up again: the list may have been drawn since
  await until(() => window.location.hash === '#courses/' + id && q('.co-tabs', P), 'its page');
  if (tab) {
    click(q('[data-cp-tab=' + tab + ']', P));
    assert.ok(onTab(tab), 'the tab opens');
  }
}
async function openTee(id, tee) {
  await openCourse(id, 'tees');
  click(await until(() => q('[data-open-tee=' + tee + ']', P), 'the tee set'));
  await until(() => q('[data-edit-form]', P), 'its page');
  assert.equal(window.location.hash, '#courses/' + id + '/tees/' + tee);
}

await t('the Courses page lists my courses as plain rows with my record, and no other controls on them', async () => {
  click(q('[data-view=courses]'));
  await until(() => rowsShown().length >= 2, 'the courses');
  assert.match(text(rowOf('royaldurbangolfclub')), /^Royal Durban Golf Club\d+ rounds · avg [\d.]+ · best 85›$/, 'the usual tag is left out');
  assert.match(text(rowOf('maccauvlei')), /Community/, 'an unusual tag is shown');
  assert.equal(qa('#courseLibrary .cl-row button, #courseLibrary [data-add-round], #courseLibrary [data-star]').length, 0);
  snap('library-1-mine');
});

await t('a course opens on my numbers, and its tabs hold the tees and the scorecard; Back returns to the list', async () => {
  await openCourse('royaldurbangolfclub');
  assert.ok(onTab('stats'));
  assert.match(text(q('.co-head', P)), /Royal Durban Golf Club.*Handi official.*Durban/);
  assert.equal(qa('[data-cp-add]', P).length, 1, 'one Add round');
  snap('course-1-stats');
  click(q('[data-cp-tab=tees]', P));
  assert.equal(window.location.hash, '#courses/royaldurbangolfclub/tees');
  assert.equal(document.activeElement.dataset.cpTab, 'tees', 'the focus stays on the tab');
  await until(() => qa('[data-open-tee]', P).length === 2, 'its tee sets');
  assert.match(text(q('[data-open-tee=white]', P)), /White.*Men's.*71\.2 \/ 128 · par 72.*Handi official.*Women's/);
  snap('course-2-tees');
  click(q('[data-cp-tab=scorecard]', P));
  assert.match(text(P), /No scorecard yet/);
  window.history.back();
  await until(() => window.location.hash === '#courses' && q('.view.active').id === 'courses', 'the list, in one step');
});

await t('a tee set has its own page, which goes back to the course and then to the list', async () => {
  await openTee('royaldurbangolfclub', 'white');
  click(q('[data-cp-up]', P));
  await until(() => window.location.hash === '#courses/royaldurbangolfclub/tees' && onTab('tees'), 'the Tees tab');
  window.history.back();
  await until(() => window.location.hash === '#courses', 'the list');
  window.location.hash = '#courses/royaldurbangolfclub/tees/white'; // opened from a link: it goes back to the page with the link
  await until(() => q('[data-edit-form]', P), 'the tee set');
  assert.equal(text(q('[data-cp-up]', P)), '‹ Courses');
  click(q('[data-cp-up]', P));
  await until(() => window.location.hash === '#courses', 'the list again');
  window.location.hash = '#courses/royaldurbangolfclub/tees/nosuchtee';
  await until(() => qa('[data-open-tee]', P).length === 2, 'an unknown tee set shows the tees');
});

await t('a star puts a course first, and the order can be changed and is remembered', async () => {
  const ids = () => rowsShown().map((r) => r.dataset.openVenue);
  await openCourse('royaldurbangolfclub');
  click(q('[data-cp-star]', P));
  await until(() => q('[data-cp-star]', P).getAttribute('aria-pressed') === 'true', 'the star');
  window.history.back();
  await until(() => ids()[0] === 'royaldurbangolfclub', 'the starred course first');
  assert.match(text(rowOf('royaldurbangolfclub')), /^★Starred: /);
  select($('libOrder'), 'az');
  assert.equal(ids()[0], ids().slice().sort()[0], 'A to Z: ' + ids());
  assert.notEqual(ids()[0], 'royaldurbangolfclub');
  assert.equal(localStorage.getItem('handi.library.order'), 'az');
  select($('libOrder'), 'most');
  assert.equal(ids()[0], 'royaldurbangolfclub');
  select($('libOrder'), 'starred');
  await openCourse('royaldurbangolfclub');
  click(q('[data-cp-star]', P));
  await until(() => q('[data-cp-star]', P).getAttribute('aria-pressed') === 'false', 'the star to go');
});

await t('a scramble never becomes a best score, on the tee set or on a round page', async () => {
  // qualifying rounds off White by now: 91 (edited from 92), 90, 88 and the 85 added above; the 9-hole rounds are left out
  const record = ['Your qualifying rounds: 4 · average 88.5 · best 85'];
  await openTee('royaldurbangolfclub', 'white');
  assert.deepEqual(qa('.tee-record', P).map(text), record);
  const ref = doc(globalThis.__db, 'users/u1/rounds/scramble');
  const data = (await getDoc(doc(globalThis.__db, 'users/u1/rounds/a2'))).data();
  await setDoc(ref, { ...data, date: '2026-10-09', score: 67, qualifying: false, notes: 'Scramble' });
  try {
    window.location.hash = '#rounds/scramble';
    await until(() => /At these tees/.test(text($('roundDetailBody'))) && /67/.test(text(q('.rd-score'))), 'the scramble page');
    assert.match(text($('roundDetailBody')), /4 ?times played 88\.5 ?average score 85 ?best score — ?this round/);
    await openTee('royaldurbangolfclub', 'white');
    assert.deepEqual(qa('.tee-record', P).map(text), record);
  } finally {
    await deleteDoc(ref);
    await sleep(300);
  }
});

await t('Add round on a course opens the sheet on that course, on the tees last used, and leaving returns to it', async () => {
  await openCourse('royaldurbangolfclub', 'tees');
  click(q('[data-cp-add]', P));
  await until(() => flowOpen() && q('input[name=rsTee]'), 'the page on its tee sets');
  assert.match(text(q('.rs-card')), /Royal Durban Golf Club/);
  assert.equal(q('input[name=rsTee]:checked').value, 'white', 'the tees last played are selected');
  assert.equal(qa('input[name=rsTee]').length, 2, 'the other tee sets are listed too');
  choose(q('input[name=rsTee][value=blue]'));
  await until(() => /73\.4 \/ 135/.test(text(q('.rs-tees'))), 'the Blue tees');
  click($('flowClose'));
  await until(() => !flowOpen(), 'to leave');
  assert.equal(window.location.hash, '#courses/royaldurbangolfclub/tees');
});

await t('save my own values for a tee, and offer to apply them to earlier rounds', async () => {
  await openTee('royaldurbangolfclub', 'white');
  type($('edRating'), '70.5');
  type($('edSlope'), '125');
  click(q('[data-save-mine]', P));
  await until(async () => (await getDoc(doc(globalThis.__db, 'users/u1/myRatings/royaldurbangolfclub__white__men'))).exists(), 'the personal rating');
  assert.match(text(await until(() => q('.dlg'), 'the question about earlier rounds')), /Apply these values/);
  await dialogOk();
  await until(async () => (await saved('a2')).ratingSource === 'mine', 'earlier rounds updated');
  assert.equal((await saved('a2')).rating, 70.5);
  await until(() => /70\.5 \/ 125.*Your values.*Shared: 71\.2 \/ 128/.test(text(q('.co-head', P))), 'the page to show my values');
});

await t('as a plain user I can confirm a shared value and see who added it, without losing what I am typing', async () => {
  await openTee('royaldurbangolfclub', 'blue');
  await until(() => q('[data-check=confirm]', P), 'the answers');
  assert.match(text(q('.tee-details', P)), /Handi official · added by Kyle/);
  snap('library-3-details');
  type($('edRating'), '74.4');
  click(q('[data-check=confirm]', P));
  await until(async () => (await getDoc(doc(globalThis.__db, 'courseChecks/royaldurbangolfclub__blue__men__u1'))).exists(), 'the confirmation');
  await until(() => /Confirmed by 1 golfer/.test(text(P)), 'the count');
  window.dispatchEvent(new window.Event('focus'));
  await sleep(200);
  assert.equal($('edRating').value, '74.4', 'the typed value is still there');
});

await t('I cannot replace an official value, only keep my own; men\'s and women\'s are a tap apart', async () => {
  await openTee('royaldurbangolfclub', 'white');
  assert.ok(!q('[data-save-shared]', P), 'no replace button for a community user');
  assert.match(text(q('[data-edit-form]', P)), /A shared value already exists/);
  click(q('[data-set=women]', P));
  assert.equal($('edRating').value, '73.1');
  assert.match(text(q('.tee-now', P)), /73\.1 \/ 130/);
  snap('library-2-editor');
});

await t('add a tee set to a course from its page', async () => {
  await openCourse('maccauvlei', 'tees');
  click(q('[data-add-tee]', P));
  await until(() => q('[data-tee-form]', P), 'the tee form');
  select($('ntName'), 'Red');
  type($('ntPar'), '72');
  type($('ntRating'), '68.9');
  type($('ntSlope'), '119');
  q('[data-tee-form]', P).dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await until(async () => (await getDoc(doc(globalThis.__db, 'courses/maccauvlei/tees/red'))).exists(), 'the tee set');
  assert.equal((await getDoc(doc(globalThis.__db, 'courses/maccauvlei/tees/red'))).data().men.rating, 68.9);
  await until(() => q('[data-open-tee=red]', P) && !q('[data-tee-form]', P), 'the new row');
});

await t('"Add a rating" on an unrated round opens the page of that tee', async () => {
  click(q('[data-view=rounds]'));
  click(q('#historyTable .round-row[data-round=a4]'));
  await until(() => $('roundDetail').classList.contains('active'), 'the round page');
  const btn = await until(() => q('[data-rate=a4]'), 'the Add a rating button');
  click(btn);
  await until(() => q('[data-edit-form]', P), 'the editor');
  assert.equal(window.location.hash, '#courses/maccauvlei/tees/white');
});

await t('AI found courses are tagged, can be filtered for review, and a plain user cannot approve them', async () => {
  click(q('[data-view=courses]'));
  await until(() => q('[data-tab=find]'), 'the library');
  click(q('[data-tab=find]'));
  select($('libFilter'), 'ai');
  await until(() => rowOf('aifoundclub') && rowsShown().length === 1, 'only AI found courses');
  assert.match(text(rowOf('aifoundclub')), /AI found.*Pretoria/);
  snap('library-5-ai-found');
  click(rowOf('aifoundclub'));
  await until(() => q('[data-open-tee=white]', P) && onTab('tees'), 'a course never played opens on its tees');
  assert.match(text(P), /70\.3 \/ 126/);
  assert.ok(!q('[data-approve-venue]', P), 'no approve button for a plain user');
  window.history.back();
  await until(() => q('.view.active').id === 'courses' && rowOf('aifoundclub'), 'the same filtered list');
});

await t('Find courses browses everything A-Z a page at a time, without typing, and can be narrowed', async () => {
  const names = () => qa('#courseLibrary .cl-row strong').map(text);
  select($('libFilter'), 'all');
  await until(() => rowsShown().length === 20 && /Showing 1–20/.test(text($('courseLibrary'))), 'the first page');
  const first = names();
  assert.deepEqual(first, [...first].sort((x, y) => x.toLowerCase().localeCompare(y.toLowerCase())), 'alphabetical');
  assert.equal(q('[data-page=prev]').disabled, true);
  assert.equal(q('[data-page=next]').disabled, false);
  snap('library-7-browse');
  click(q('[data-page=next]'));
  await until(() => /Showing 21–/.test(text($('courseLibrary'))), 'the second page');
  assert.ok(rowsShown().length >= 1 && rowsShown().length <= 20);
  assert.equal(q('[data-page=prev]').disabled, false);
  assert.ok(!names().some((n) => first.includes(n)), 'the pages do not overlap');
  click(q('[data-page=prev]'));
  await until(() => /Showing 1–20/.test(text($('courseLibrary'))), 'back to the first page');
  select($('libFilter'), 'official');
  await until(() => rowsShown().length === 1 && !q('.lib-pager'), 'only official courses, on one page');
  assert.match(text(rowsShown()[0]), /Royal Durban Golf Club/);
  select($('libFilter'), 'me');
  await until(() => rowsShown().length >= 1 && rowsShown().every((v) => /Added by you/.test(v.textContent)), 'only my own additions');
  select($('libFilter'), 'all');
  type($('libQuery'), 'zeta browse 05');
  await until(() => rowsShown().length === 1 && /Zeta Browse 05/.test(text(rowsShown()[0])), 'a search narrows the list');
  type($('libQuery'), '');
  await until(() => rowsShown().length === 20, 'clearing the search returns to browsing');
});

await t('a course that is not in the library is added from Find courses and opens on its tees', async () => {
  click(q('#courseLibrary [data-new-venue]'));
  type($('nvName'), 'Quagga Ridge');
  type($('nvTown'), 'Karoo');
  q('[data-venue-form]', $('courseLibrary')).dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await until(() => /Quagga Ridge/.test(text(P)) && onTab('tees'), 'its page');
  await until(async () => (await getDoc(doc(globalThis.__db, 'courses/quaggaridge/tees/white')).catch(() => null))?.exists?.() || (await getDocs(collection(globalThis.__db, 'courses/quaggaridge/tees'))).size === 1, 'the course');
  await seed(async (db) => {
    for (const d of (await getDocs(collection(db, 'courses/quaggaridge/tees'))).docs) await deleteDoc(d.ref);
    await deleteDoc(doc(db, 'courses/quaggaridge'));
  });
  click(q('[data-view=courses]'));
  click(await until(() => q('#courseLibrary [data-tab=mine]'), 'the list'));
});

await t('a round can be scored with an AI found rating, and says so', async () => {
  click($('addTop'));
  await until(() => $('rsQuery'), 'search');
  type($('rsQuery'), 'ai found');
  const row = await until(() => q('[data-pick-venue]'), 'a library result');
  assert.match(text(row), /AI found/);
  click(row);
  await until(() => q('input[name=rsTee]'), 'tees');
  choose(q('input[name=rsTee][value=white]'));
  await goNext('#rsScore');
  type($('rsScore'), '88');
  await goNext('#roundSave:not([hidden])');
  await until(() => /AI found/.test(text($('rsPreview'))), 'the preview naming the source');
  click($('roundSave'));
  const r = await until(async () => latestRound(known), 'the round');
  known.push(r.id);
  assert.equal(r.data().ratingSource, 'ai');
});

/* -------------------------------------------------------------- settings */
await t('changing the rating table re-scores earlier rounds where the course has that table', async () => {
  choose(q('input[name=ratingSet][value=women]'));
  await dialogOk();
  await until(async () => (await getDoc(doc(globalThis.__db, 'users/u1'))).data().ratingSet === 'women', 'the setting');
  await until(async () => (await saved('a3')).ratingSet === 'women', 're-scored round');
  const r = await saved('a3');
  assert.deepEqual([r.rating, r.slope, r.ratingSource], [73.1, 130, 'official']);
  choose(q('input[name=ratingSet][value=men]'));
  await dialogOk();
  await until(async () => (await getDoc(doc(globalThis.__db, 'users/u1'))).data().ratingSet === 'men', 'back to men');
});

/* ------------------------------------------------------------ first run */
await t('a player with no rating table is asked once, in the Add Round sheet', async () => {
  await signIn('u7', 'Seven');
  assert.ok(!$('adminNavGroup') || $('adminNavGroup').hidden);
  click(q('.sidebar [data-view=dashboard]'));
  assert.equal($('kpis').hidden, true, 'a new player is not shown empty cards');
  assert.match(text($('homeWelcome')), /Add your first round/);
  assert.equal($('homeLive').hidden, true);
  assert.equal($('calcBar').hidden, false, 'with no handicap card the switch is above the page');
  assert.equal($('statsEmpty').hidden, false);
  click($('addTop'));
  await until(() => q('input[name=rsSet]'), 'the rating table prompt');
  choose(q('input[name=rsSet][value=women]'));
  await until(async () => (await getDoc(doc(globalThis.__db, 'users/u7'))).data().ratingSet === 'women', 'the setting');
  await until(() => !q('input[name=rsSet]'), 'the prompt to go away');
  click($('flowClose'));
  await until(() => !flowOpen(), 'to leave');
});

await t('a new player can add their first round from the shared library', async () => {
  click($('addTop'));
  await until(() => $('rsQuery'), 'search');
  type($('rsQuery'), 'durban');
  const row = await until(() => q('[data-pick-venue]'), 'a library result');
  assert.match(text(row), /Royal Durban Golf Club/);
  assert.match(text(row), /Handi official/);
  click(row);
  await until(() => qa('input[name=rsTee]').length === 2, 'tees');
  assert.match(qa('.rs-tee').map(text).join('|'), /73\.1 \/ 130/, "women's rating shown for a women's table");
  assert.match(qa('.rs-tee').map(text).join('|'), /Blue.*no Women's rating yet/);
  choose(q('input[name=rsTee][value=white]'));
  await goNext('#rsScore');
  type($('rsScore'), '97');
  await goNext('#roundSave:not([hidden])');
  click($('roundSave'));
  const snap = await until(async () => (await getDocs(collection(globalThis.__db, 'users/u7/rounds'))).docs[0], 'the round');
  const d = snap.data();
  assert.deepEqual([d.ratingSet, d.rating, d.slope, d.ratingSource, d.teeName], ['women', 73.1, 130, 'official', 'White']);
});

/* ----------------------------------------------------------------- admin */
await t('an admin sees the admin page; a plain user is sent back to the overview', async () => {
  click(q('[data-view=admin]'));
  assert.equal(q('.view.active').id, 'dashboard', 'a plain user cannot open the admin page');
  window.location.hash = '#admin';
  window.dispatchEvent(new window.Event('popstate'));
  assert.equal(q('.view.active').id, 'dashboard', 'nor by typing its address');
  await signIn('admin1', 'Kyle');
  assert.ok(!$('adminNavGroup').hidden, 'the admin menu shows for an admin');
  click(q('[data-view=admin]'));
  await until(() => q('#adminPanel .panel'), 'the admin panel');
  assert.match(text($('adminPanel')), /Course adders/);
  await until(() => /Adder/.test(text($('adminPanel'))) && !/Loading/.test(text($('adminPanel'))), 'the adders to load');
  assert.match(text($('adminPanel')), /Nothing has been flagged/);
  snap('admin');
});

await t('the admin can find a player and make them a course adder, then revoke', async () => {
  globalThis.__players = [{ uid: 'u3', name: 'Thandi' }, { uid: 'u4', name: 'Thabo' }];
  type($('adPeople'), 'tha');
  q('[data-people-form]').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  const grant = await until(() => q('[data-grant="u3"]'), 'search results');
  click(grant);
  await until(async () => (await getDoc(doc(globalThis.__db, 'roles/u3'))).exists(), 'the role');
  assert.equal((await getDoc(doc(globalThis.__db, 'roles/u3'))).data().role, 'adder');
  click(q('[data-revoke="u3"]'));
  await dialogOk();
  await until(async () => !(await getDoc(doc(globalThis.__db, 'roles/u3'))).exists(), 'the revoke (dialog was: ' + globalThis.__lastDialog + ')');
});

await t('as an admin, the add-round sheet offers to tag new data official, and the library can replace a rating', async () => {
  click($('addTop'));
  await until(() => $('rsQuery'), 'search');
  type($('rsQuery'), 'Hluhluwe Park Lodge');
  await sleep(500);
  click(q('[data-new-venue]'));
  await until(() => $('rsSource'), 'the source selector');
  assert.equal($('rsSource').value, 'official', 'admins default to official');
  click($('flowClose'));
  await until(() => !flowOpen(), 'to leave');
  click(q('[data-view=courses]'));
  click(await until(() => q('[data-tab=find]'), 'the library'));
  select($('libFilter'), 'all');
  type($('libQuery'), 'royal durban');
  click(await until(() => rowOf('royaldurbangolfclub'), 'search result'));
  click(await until(() => q('[data-cp-tab=tees]', P), 'its page'));
  click(await until(() => q('[data-open-tee=blue]', P), 'the Blue tees'));
  assert.match(text(await until(() => q('[data-save-shared]', P), 'the replace button for an official user')), /Replace shared value/);
  snap('library-4-find-official');
  type($('edRating'), '73.9');
  type($('edSlope'), '136');
  click(q('[data-save-shared]'));
  await dialogOk();
  await until(async () => (await getDoc(doc(globalThis.__db, 'courses/royaldurbangolfclub/tees/blue'))).data().men.rating === 73.9, 'the replacement');
  const hist = await getDocs(collection(globalThis.__db, 'courses/royaldurbangolfclub/tees/blue/history'));
  assert.equal(hist.size, 1);
  assert.equal(hist.docs[0].data().rating, 73.4);
  await until(() => /History73\.4 \/ 135/.test(text(P)), 'the old value on the page');
});

await t('an admin reviews AI found data: approve one rating, or the whole course', async () => {
  click(q('[data-view=courses]'));
  click(await until(() => q('[data-tab=find]'), 'the library'));
  type($('libQuery'), '');
  select($('libFilter'), 'ai');
  click(await until(() => rowOf('aifoundclub'), 'the AI found course'));
  await until(() => q('[data-approve-venue]', P), 'the admin sees an approve button');
  click(q('[data-open-tee=white]', P));
  await until(() => q('[data-approve-block]', P), 'approve as official on the editor');
  assert.match(text(q('[data-edit-form]', P)), /found by an AI and has not been reviewed/);
  click(q('[data-approve-block]'));
  await until(async () => (await getDoc(doc(globalThis.__db, 'courses/aifoundclub/tees/white'))).data().men.source === 'official', 'approval');
  assert.equal((await getDocs(collection(globalThis.__db, 'courses/aifoundclub/tees/white/history'))).size, 1);
  // a second AI rating arrives (a later import), then "Approve all" handles it and retags the course
  await setDoc(doc(globalThis.__db, 'courses/aifoundclub/tees/white'), { women: block(76, 134, 72, 'ai', 'admin1', 'Kyle') }, { merge: true });
  click(q('[data-cp-up]', P));
  click(await until(() => q('[data-approve-venue]', P), 'approve all, while the course is tagged AI found'));
  await dialogOk();
  await until(async () => (await getDoc(doc(globalThis.__db, 'courses/aifoundclub'))).data().source === 'official', 'the course to be retagged');
  const tee = (await getDoc(doc(globalThis.__db, 'courses/aifoundclub/tees/white'))).data();
  assert.deepEqual([tee.men.source, tee.women.source, tee.women.addedByName], ['official', 'official', 'Kyle']);
  assert.equal((await getDocs(collection(globalThis.__db, 'courses/aifoundclub/tees/white/history'))).size, 2, 'both AI found values are in the history');
  click(q('[data-view=courses]'));
  await until(() => /Nothing is waiting for review/.test(text($('courseLibrary'))), 'the approved course to leave the review list');
});

/* ------------------------------------------------------------- backups */
await t('importing an older backup files the rounds under White tees and shares ratings only where none exist', async () => {
  await signIn('u1', 'Una');
  const backup = {
    format: 'handi-backup',
    version: 2,
    rounds: [
      { id: 'old1', date: '2025-01-01', course: 'Zululand Golf Estate', score: 85, par: 71, qualifying: true, notes: '' },
      { id: 'old2', date: '2025-02-01', course: 'Brand New Club', score: 90, par: 72, qualifying: true, notes: 'x', holeScores: Array(18).fill(1), putts: Array(18).fill(2), fairways: ['left', ...Array(17).fill(null)], lost: [2, ...Array(17).fill(0)] },
      { id: 'old3', date: '2025-03-01', course: 'Royal Durban Golf Club', score: 88, par: 72, qualifying: true, notes: '', holeScores: Array(18).fill(0), putts: Array(18).fill(9) },
    ],
    courseRatings: { 'brand new club': { rating: 70.2, slope: 124 }, 'royal durban golf club': { rating: 70, slope: 120 }, 'zululand golf estate': { rating: 69, slope: 118 } },
    settings: base,
  };
  const prepared = await globalThis.__accountHost.prepareImport({ name: 'old.json', text: async () => JSON.stringify(backup) });
  assert.deepEqual([prepared.summary.rounds, prepared.summary.courses, prepared.summary.newCourses], [3, 3, 1]);
  await prepared.commit();
  const db = globalThis.__db;
  const nc = (await getDoc(doc(db, 'courses/brandnewclub'))).data();
  assert.equal(nc.source, 'community');
  const white = (await getDoc(doc(db, 'courses/brandnewclub/tees/white'))).data();
  assert.deepEqual([white.name, white.men.rating, white.men.par, white.men.source], ['White', 70.2, 72, 'community']);
  const o2 = await saved('old2');
  assert.deepEqual([o2.teeName, o2.ratingSet, o2.rating, o2.ratingSource, o2.holes], ['White', 'men', 70.2, 'community', 18]);
  assert.deepEqual(o2.holeScores, Array(18).fill(1), 'hole scores that add up to the score come in with the backup');
  assert.deepEqual([o2.putts, o2.fairways[0], o2.lost[0]], [Array(18).fill(2), 'left', 2], 'and so do putts, fairways and balls lost');
  const o3 = await saved('old3');
  assert.equal(o3.putts, undefined, 'more putts than strokes are left out');
  assert.equal(o3.holeScores, undefined, 'hole scores that do not add up to the score are left out');
  assert.deepEqual([o3.ratingSource, o3.rating], ['mine', 70], 'differs from the official value, so it stays personal');
  assert.equal((await getDoc(doc(db, 'users/u1/myRatings/royaldurbangolfclub__white__men'))).data().rating, 70);
  const zulu = (await getDoc(doc(db, 'courses/zululandgolfestate/tees/yellow'))).exists();
  assert.ok(zulu, 'existing courses are untouched');
  assert.equal((await getDoc(doc(db, 'courses/zululandgolfestate/tees/white'))).exists(), true, 'a White tee set is added alongside');
  assert.equal((await getDoc(doc(db, 'users/u1'))).data().ratingSet, 'men', 'the account keeps its rating table');
});

await t('Help has the import file format, and its example imports with every detail', async () => {
  window.location.hash = '#help/import';
  window.dispatchEvent(new window.Event('hashchange'));
  await until(() => q('.view.active')?.id === 'importGuide', 'the page of the format');
  assert.ok(q('#importGuide a[href="#help"]'));
  const file = JSON.parse(q('#importGuide .ig-code[aria-label="Example of an import file"]').textContent);
  // the settings are the ones the later checks expect, and the clubs stay as they are
  const prepared = await globalThis.__accountHost.prepareImport({ name: 'handi-import.json', text: async () => JSON.stringify({ ...file, settings: base, clubs: [] }) });
  assert.deepEqual([prepared.summary.rounds, prepared.summary.newRounds, prepared.summary.newCourses, prepared.summary.skipped], [2, 2, 1, 0]);
  await prepared.commit();
  const [full, nine] = [await saved(file.rounds[0].id), await saved(file.rounds[1].id)];
  for (const key of ['date', 'score', 'par', 'holes', 'ratingSet', 'qualifying', 'rating', 'slope', 'notes', 'holeScores', 'putts', 'fairways', 'lost']) assert.deepEqual(full[key], file.rounds[0][key], key);
  assert.deepEqual([full.courseName, full.teeName], ['Example Golf Club', 'White']);
  assert.deepEqual([nine.holes, nine.score, nine.par, nine.qualifying, nine.lostTotal], [9, 44, 36, false, 2]);
  for (const r of file.rounds) await deleteDoc(doc(globalThis.__db, 'users/u1/rounds/' + r.id));
  await until(() => !q(`#historyTable .round-row[data-round="${file.rounds[0].id}"]`), 'the example to be gone');
});

/* ---------------------------------------------- hole by hole and Prince of Wales */
await t('hole by hole scores are entered on the score step, fill in the score, and are saved with the round', async () => {
  const before = (await getDocs(collection(globalThis.__db, 'users/u1/rounds'))).docs.map((d) => d.id);
  await openSheet();
  click(qa('[data-pick-mine]').find((r) => /Royal Durban/.test(r.textContent)));
  await until(() => q('#rsScore'), 'the score step');
  const details = q('.rs-holes');
  assert.ok(details, 'the hole by hole section is on the score step');
  assert.equal(qa('.hole-in').length, 18);
  click(q('[data-holes-par]'));
  await until(() => $('rsHole17') && $('rsHole17').value === '0', 'the empty holes filled with par');
  click(q('[data-hole-step="0"][data-by="1"]'));
  click(q('[data-hole-step="0"][data-by="1"]'));
  click(q('[data-hole-step="0"][data-by="1"]'));
  type($('rsHole17'), '-1');
  await until(() => $('rsScore').value === '74', 'the score filled in from the holes (par 72, +3, -1): ' + $('rsScore').value);
  assert.match(text($('rsHoleTotal')), /18 of 18 holes · \+2 · adds up to your score/);
  snap('sheet-holes');
  await goNext('#roundSave:not([hidden])');
  assert.match(text(q('.rv-card')), /Hole by hole\s*Scores/);
  click($('roundSave'));
  const doc1 = await until(async () => latestRound(before), 'the round to be saved');
  const r = doc1.data();
  assert.deepEqual(r.holeScores, [3, ...Array(16).fill(0), -1]);
  assert.equal(r.score, 74);
  assert.equal(r.holes, 18);
  await until(() => $('roundDetail').classList.contains('active'), 'the new round page');
});

await t('holes that do not add up to the score, or are only part filled, stop the save with a plain message', async () => {
  const id = (await getDocs(collection(globalThis.__db, 'users/u1/rounds'))).docs.find((d) => d.data().holeScores && d.data().score === 74)?.id;
  click(q('[data-edit=' + id + ']'));
  await until(() => $('rsScore') && $('rsScore').value === '74', 'the round to edit');
  assert.ok(q('.rs-holes').open, 'a round with holes opens the section');
  assert.equal($('rsHole0').value, '3');
  type($('rsScore'), '80');
  click($('roundSave'));
  await until(() => q('.rs-error'), 'an error');
  assert.match(text(q('.rs-error')), /Your holes add up to \+2 against par \(a score of 74\), but the round score is 80/);
  type($('rsScore'), '74');
  type($('rsHole5'), '');
  click($('roundSave'));
  await until(() => /Fill in all 18 holes, or clear them all/.test(text(q('.rs-error'))), 'the part-filled message');
  click(q('[data-holes-clear]'));
  click($('roundSave'));
  await until(() => $('roundDetail').classList.contains('active'), 'the saved round page');
  assert.equal((await saved(id)).holeScores, undefined, 'clearing the holes removes them');
});

await t('putts and fairways: entered hole by hole, checked against the score, shown with greens, and cleared', async () => {
  await seed((db) => setDoc(doc(db, 'courses/royaldurbangolfclub'), { card: { pars: [3, ...Array(16).fill(4), 5], addedBy: 'admin1', addedByName: 'Kyle', addedAt: ts } }, { merge: true }));
  globalThis.__fireUser(null); // so the course is read again
  await signIn('u1', 'Una');
  await sleep(500);
  const before = (await getDocs(collection(globalThis.__db, 'users/u1/rounds'))).docs.map((d) => d.id);
  await openSheet();
  click(qa('[data-pick-mine]').find((r) => /Royal Durban/.test(r.textContent)));
  await until(() => q('#rsScore'), 'the score step');
  click(q('[data-holes-par]'));
  await until(() => $('rsScore').value === '72', 'the score filled in from the holes');
  click(q('[data-hole-tab="putts"]'));
  click(q('[data-putt-step="0"][data-by="1"]'));
  assert.equal($('rsPutt0').value, '2', 'the first tap fills in 2');
  click(q('[data-holes-par]'));
  type($('rsPutt1'), '5');
  await until(() => /18 of 18 holes · 39 putts/.test(text($('rsHoleTotal'))), 'the putts added up');
  snap('sheet-putts');
  click(q('[data-hole-tab="fairways"]'));
  assert.equal(q('[data-fairway="0"]'), null, 'a par 3 has no fairway');
  click(q('[data-fairway="1"][data-side="centre"]'));
  click(q('[data-fairway="2"][data-side="left"]'));
  click(q('[data-fairway="3"][data-side="right"]'));
  click(q('[data-fairway="3"][data-side="right"]'));
  assert.match(text($('rsHoleTotal')), /1 of 2 fairways hit/, 'a second tap clears');
  snap('sheet-fairways');
  await goNext('#roundSave:not([hidden])');
  assert.match(text(q('.rv-card')), /Hole by hole\s*Scores, putts, fairways/);
  click($('roundSave'));
  await until(() => q('.rs-error'), 'an error');
  assert.match(text(q('.rs-error')), /Hole 2 has 5 putts but a score of 4/);
  click(q('[data-dot="score"]'));
  await until(() => $('rsPutt1'), 'the putts, where the problem is');
  type($('rsPutt1'), '1');
  await goNext('#roundSave:not([hidden])');
  click($('roundSave'));
  const r = (await until(async () => latestRound(before), 'the round to be saved'));
  assert.deepEqual(r.data().putts, [2, 1, ...Array(16).fill(2)]);
  assert.deepEqual(r.data().fairways, [null, 'centre', 'left', ...Array(15).fill(null)]);
  await until(() => $('roundDetail').classList.contains('active') && q('.rd-holes'), 'the round page with its totals');
  assert.match(text(q('.rd-holes')), /35putts.*1 of 2fairways hit · 1 left, 0 right.*17 of 18greens in regulation/);
  assert.match(text(q('.sc-table')), /Putts212.*Fairway–CL.*Green/);
  snap('round-putts');
  click(q('[data-edit=' + r.id + ']'));
  await until(() => q('.rs-holes') && q('.rs-holes').open, 'the round to edit, with its holes open');
  for (const tab of ['putts', 'fairways']) {
    click(q('[data-hole-tab="' + tab + '"]'));
    click(q('[data-holes-clear]'));
  }
  click($('roundSave'));
  await until(async () => (await saved(r.id)).putts === undefined, 'the putts removed');
  assert.equal((await saved(r.id)).fairways, undefined);
  assert.ok((await saved(r.id)).holeScores, 'the scores stay');
  // the course goes back to having no scorecard, which a later check adds
  await seed((db) => updateDoc(doc(db, 'courses/royaldurbangolfclub'), { card: deleteField() }));
  globalThis.__fireUser(null);
  await signIn('u1', 'Una');
});

await t('the Prince of Wales tab: the latest four rounds by default, then a course, then a hand-picked set', async () => {
  const day = (n) => `${new Date().getFullYear() + 1}-01-0${n}`; // after the rounds that other checks add today
  const ph = (...v) => v;
  const sheet = [
    ['p1', 1, 'Royal Durban Golf Club', 'royaldurbangolfclub', 109, ph(1, 1, 2, 4, 3, 2, 2, 0, 2, 4, 2, 1, 2, 3, 2, 1, 2, 3)],
    ['p2', 2, 'Royal Durban Golf Club', 'royaldurbangolfclub', 105, ph(3, 1, 2, 2, 4, 3, 2, 2, 1, 1, 3, 1, 2, 1, 3, -1, 2, 1)],
    ['p3', 3, 'Maccauvlei', 'maccauvlei', 111, ph(3, 2, 3, 1, 2, 2, 2, 2, 2, 3, 1, 1, 1, 1, 2, 2, 5, 4)],
    ['p4', 4, 'Maccauvlei', 'maccauvlei', 101, ph(3, 2, 1, 0, 0, 4, 0, 1, 2, 1, 2, 2, 2, 2, 3, 2, 1, 1)],
  ];
  await seed(async (db) => {
    for (const [id, n, course, courseId, score, holeScores] of sheet) {
      await setDoc(doc(db, 'users/u1/rounds/' + id), {
        date: day(n), courseId, teeId: 'white', courseName: course, teeName: 'White', holes: 18, ratingSet: 'men', score, par: 72,
        qualifying: true, notes: '', holeScores,
      });
    }
  });
  await until(() => qa('#historyTable .round-row[data-round=p4]').length, 'the seeded rounds');
  click(q('.sidebar [data-view=analysis]'));
  click(q('.analysis-tabs [data-view=prince]'));
  assert.equal(window.location.hash, '#analysis/prince');
  assert.equal($('prince').hidden, false);
  assert.equal($('forecast').hidden, true);
  assert.equal(q('.analysis-tabs .active').dataset.view, 'prince');
  assert.equal($('princeCount').value, '4');
  const boxes = () => Object.fromEntries(qa('#princeResult .statbox').map((b) => [text(q('.l', b)), text(q('.n', b)) + ' | ' + text(q('.l.sub', b))]));
  assert.match(boxes()['Prince of Wales score'], /^\+14 \| 86 on a par 72$/);
  assert.match(boxes()['Rounds used'], /^4 \|/);
  assert.match(boxes()['Best single round'], /^\+29 \|/);
  assert.match(boxes()['Ahead of best round'], /^15 strokes/);
  assert.equal(qa('#princeResult .pow-table tbody tr').length, 4);
  assert.deepEqual(qa('#princeResult .pow-table tfoot td').map((td) => td.textContent).slice(0, 18), ['+1', '+1', '+1', '0', '0', '+2', '0', '0', '+1', '+1', '+1', '+1', '+1', '+1', '+2', '−1', '+1', '+1']);
  snap('prince-latest');

  type($('princeCount'), '2');
  assert.match(boxes()['Rounds used'], /^2 \|/);
  type($('princeCount'), '4');

  click(q('[data-prince-mode=course]'));
  await until(() => $('princeCourse'), 'the course picker');
  select($('princeCourse'), 'maccauvlei');
  type($('princeCount'), '1');
  assert.match(boxes()['Rounds used'], /^1 \|/);
  assert.match(boxes()['Prince of Wales score'], /^\+29 \|/);
  assert.match(boxes()['Ahead of best round'], /^0 strokes/);
  type($('princeCount'), '5');
  assert.match(boxes()['Rounds used'], /^2 \|/, 'only two rounds with holes at that course');

  click(q('[data-prince-mode=pick]'));
  await until(() => q('[data-prince-pick]'), 'the round list');
  assert.equal(qa('[data-prince-pick]:checked').length, 2, 'Pick rounds starts from what was on screen');
  click(q('[data-prince-none]'));
  assert.match(text($('princeResult')), /Tick at least one round/);
  const box = (id) => q('[data-prince-pick=' + id + ']');
  for (const id of ['p1', 'p2']) {
    box(id).checked = true;
    box(id).dispatchEvent(new window.Event('input', { bubbles: true }));
  }
  assert.match(boxes()['Rounds used'], /^2 \|/);
  assert.match(boxes()['Prince of Wales score'], /^\+\d+ \|/);
  snap('prince-pick');
});

await t('rounds with no hole scores are listed under the tab, and open for editing with the holes showing', async () => {
  assert.match(text($('princeMissing')), /Rounds without hole scores/);
  assert.ok(qa('[data-prince-add]').length >= 1);
  click(q('[data-prince-add]'));
  await until(() => $('roundFlow').classList.contains('active') && q('.rs-holes'), 'the edit page');
  assert.ok(q('.rs-holes').open, 'the holes are open, ready to fill in');
  click($('flowClose'));
  await until(() => !flowOpen(), 'to leave');
  assert.equal(window.location.hash, '#analysis/prince', 'leaving returns to the Prince of Wales tab');
});

await t('the Holes tab: last rounds or one course, two holes compared, and where the scores came from', async () => {
  click(q('.analysis-tabs [data-view=holes]'));
  assert.equal(window.location.hash, '#analysis/holes');
  assert.equal($('holes').hidden, false);
  const cards = () => qa('.hf-card').map((c) => text(q('h3', c)));
  assert.equal(qa('.hf-tile').length, 18);
  assert.deepEqual(cards(), ['Hole 1', 'Hole 10']);
  click(q('[data-hf-hole="5"]'));
  assert.deepEqual(cards(), ['Hole 10', 'Hole 5']);
  click(q('[data-hf-mode=course]'));
  select($('hfCourse'), 'maccauvlei');
  assert.match(text($('holesResult')), /over 2 rounds/);
  // hole 10 there was 3 and 1 over, hole 5 was 2 over and level
  assert.match(text(q('.hf-line')), /Hole 10 costs you 1\.0 more than hole 5/);
  assert.match(text(q('.hf-card')), /\+2\.0.*Maccauvlei2 rounds\+2\.0/);
  assert.match(text($('holesFactsBody')), /your hardest hole.*Maccauvlei/);
  snap('holes');
  click(q('.hf-rounds [data-round-go=p4]'));
  await until(() => $('roundDetail').classList.contains('active'), 'the round behind a score');
});

await t('balls lost: a total for the round, then hole by hole, shown on the round and in Statistics, and cleared', async () => {
  click(await until(() => q('[data-edit=p4]'), 'Edit round'));
  await until(() => $('rsLostTotal'), 'the field');
  type($('rsLostTotal'), '100');
  click($('roundSave'));
  await until(() => /Balls lost must be/.test(text(q('.rs-error'))), 'the message');
  type($('rsLostTotal'), '4');
  click($('roundSave'));
  await until(async () => (await saved('p4')).lostTotal === 4, 'the total');
  assert.match(text(await until(() => q('.rd-holes'), 'the boxes')), /4balls lost/);
  click(q('[data-edit=p4]'));
  click(await until(() => q('[data-hole-tab=lost]'), 'the tab'));
  click(q('[data-lost-step="2"][data-by="1"]'));
  click(q('[data-lost-step="2"][data-by="1"]'));
  type($('rsLost9'), '1');
  assert.equal($('rsLostTotal').value, '3', 'the holes decide the total');
  assert.ok($('rsLostTotal').readOnly);
  snap('sheet-lost');
  click($('roundSave'));
  await until(async () => (await saved('p4')).lost, 'the holes');
  const r = await saved('p4');
  assert.deepEqual([r.lost, r.lostTotal], [[0, 0, 2, 0, 0, 0, 0, 0, 0, 1, ...Array(8).fill(0)], undefined]);
  assert.match(text(await until(() => q('.sc-table'), 'the card')), /Lost··2/);
  click(q('.sidebar [data-view=analysis]'));
  click(q('.analysis-tabs [data-view=insights]'));
  await until(() => /2\.5balls lost a round/.test(text($('lbBody'))), 'the panel');
  assert.match(text($('lbEaters')), /3Maccauvlei1 round there2 balls/);
  window.location.hash = '#rounds/p4';
  click(await until(() => q('[data-edit=p4]'), 'Edit round'));
  click(await until(() => q('[data-hole-tab=lost]'), 'the tab'));
  click(q('[data-holes-clear]'));
  click($('roundSave'));
  await until(async () => (await saved('p4')).lost === undefined, 'nothing counted');
});

await t('par and stroke are added to a course on the Courses page and shown to everyone', async () => {
  click(q('.sidebar [data-view=courses]'));
  click(await until(() => q('#courseLibrary [data-tab=mine]'), 'the Courses page'));
  await openCourse('royaldurbangolfclub', 'scorecard');
  click(await until(() => q('[data-card-edit]', P), 'the button to add a scorecard'));
  const form = await until(() => q('[data-card-form]'), 'the scorecard form');
  for (let i = 0; i < 18; i++) {
    form.elements['par' + i].value = '4';
    form.elements['si' + i].value = String(i + 1);
  }
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await until(() => q('.sc-table', P), 'the saved scorecard');
  const card = (await getDoc(doc(globalThis.__db, 'courses/royaldurbangolfclub'))).data().card;
  assert.deepEqual([card.pars[0], card.strokeIndex[17], card.addedBy], [4, 18, 'u1']);
});

await t('a scorecard file adds hole scores to a round already there, and the course pars where missing', async () => {
  const file = {
    format: 'handi-scorecards',
    courses: [{ course: 'Maccauvlei', pars: Array(18).fill(4) }],
    rounds: [{ date: '2027-02-01', course: 'Maccauvlei', scores: Array(18).fill(5) }],
  };
  await seed((db) => setDoc(doc(db, 'users/u1/rounds/sc1'), { date: '2027-02-01', courseId: 'maccauvlei', teeId: 'white', courseName: 'Maccauvlei', teeName: 'White', holes: 18, ratingSet: 'men', score: 90, par: 71, qualifying: true, notes: 'keep me' }));
  await until(() => qa('#historyTable .round-row[data-round=sc1]').length, 'the seeded round');
  const prepared = await globalThis.__accountHost.prepareImport({ name: 'cards.json', text: async () => JSON.stringify(file) });
  assert.equal(prepared.summary.kind, 'scorecards');
  assert.match(prepared.summary.lines[0], /par changes from 71 to 72/);
  await prepared.commit();
  assert.equal(prepared.summary.note, '');
  const r = await saved('sc1');
  assert.deepEqual([r.holeScores, r.par, r.score, r.notes], [Array(18).fill(1), 72, 90, 'keep me']);
  const card = (await getDoc(doc(globalThis.__db, 'courses/maccauvlei'))).data().card;
  assert.deepEqual(card.pars, Array(18).fill(4));
  click(q('.sidebar [data-view=rounds]'));
  click(q('#historyTable .round-row[data-round=sc1]'));
  await until(() => q('#roundDetailBody .sc-table'), 'the hole by hole table');
});

/* ------------------------------------------------------- yardage book */
const myClubs = async () => (await getDocs(collection(globalThis.__db, 'users/u1/clubs'))).docs.map((d) => ({ id: d.id, ...d.data() }));
const ybRow = (name) => qa('[data-yb-row]').find((r) => q('[data-yb-field=name]', r).value === name);
const ybFill = (name, values) => Object.entries(values).forEach(([key, v]) => type(q(`[data-yb-field=${key}]`, ybRow(name)), v));
const finder = (sel) => q(sel, $('ybFinderBody'));
const ybSubmit = () => $('ybForm').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));

await t('yardage book: start from a standard set, fill in distances, and save the whole bag at once', async () => {
  click(q('.sidebar [data-view=yardage]'));
  assert.equal(window.location.hash, '#yardage');
  assert.equal(text($('pageTitle')), 'Yardage book');
  assert.match(text($('ybIntro')), /Set up your yardage book/);
  assert.ok($('ybClubs').hidden && $('ybGaps').hidden);
  assert.equal($('ybFinder').hidden, false, 'What do I hit? shows before there are distances');
  assert.match(text(finder('.est-out')), /Add distances to your clubs first/);
  snap('yardage-empty');
  click(q('[data-yb-start=set]'));
  assert.equal(qa('[data-yb-row]').length, 13);
  assert.ok(!q('[data-yb-add="7 iron"]'), 'a club in the list is not offered again');
  click(q('[data-yb-remove]', ybRow('5 wood')));
  assert.ok(q('[data-yb-add="5 wood"]'), 'a removed club can be added back');
  ybFill('Driver', { full: '210', total: '230', miss: 'right', loft: '10.5' });
  ybFill('7 iron', { half: '80', threeQuarter: '115', full: '140', notes: 'Ball <b>back</b>' });
  ybFill('8 iron', { full: '137' });
  ybFill('Pitching wedge', { half: '60', threeQuarter: '85', full: '50' });
  snap('yardage-edit');
  ybSubmit();
  assert.match(text($('ybMsg')), /Pitching wedge: the full swing is shorter/);
  assert.equal((await myClubs()).length, 0, 'nothing is saved while something needs fixing');
  ybFill('Pitching wedge', { full: '110' });
  ybSubmit();
  await until(async () => (await myClubs()).length === 12, 'the clubs to be saved');
  const seven = (await myClubs()).find((c) => c.name === '7 iron');
  assert.equal((await myClubs()).find((c) => c.name === 'Driver').loft, 10.5);
  assert.match(text(q('.yb-table tbody tr')), /10\.5°/);
  assert.deepEqual([seven.half, seven.threeQuarter, seven.full, seven.notes], [80, 115, 140, 'Ball <b>back</b>']);
  assert.deepEqual(qa('.yb-table tbody strong').slice(0, 4).map(text), ['Driver', '7 iron', '8 iron', 'Pitching wedge']);
  assert.ok(!q('.yb-table b'), 'notes are shown as text');
});

await t('yardage book: the closest club for a distance, with wind and height, and the gaps', async () => {
  type(finder('.cf-target'), '112');
  assert.match(text(q('#ybFinderBody .projection')), /Full swing ?Pitching wedge ?110 m · 2 m short/);
  assert.match(text(finder('.est-out')), /7 iron ?75% swing · 3 m past/);
  select(finder('.cf-wind'), 'into2');
  finder('.cf-wind').dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.match(text(q('#ybFinderBody .projection')), /7 iron ?115 m.*Plays like 125 m/);
  type(finder('.cf-target'), '300');
  assert.match(text(finder('.est-out')), /further than your longest shot/);
  assert.match(text($('ybGapsBody')), /Driver to 7 iron.*Big gap ?70 m/);
  assert.match(text($('ybGapsBody')), /7 iron to 8 iron.*Very close ?3 m/);
  finder('.cf-wind').value = 'none';
  type(finder('.cf-target'), '112');
  snap('yardage');
});

await t('What do I hit? opens from Home as a pop-up, with the usual miss and the roll', async () => {
  click(q('.sidebar [data-view=dashboard]'));
  snap('home');
  click(q('#homeTools [data-home=hit]'));
  assert.ok($('hitOverlay').classList.contains('show'));
  type(q('.cf-target', $('modalFinder')), '208');
  assert.match(text($('modalFinder')), /Driver ?210 m · 2 m past ?Runs out to about 230 m\. Your usual miss is right\./);
  snap('hit');
  click(q('#hitOverlay [data-close]'));
  click(q('.sidebar [data-view=yardage]'));
});

await t('Calculate carry averages a few shots, leaves out a mishit, and saves only the answer', async () => {
  click($('ybCalc'));
  assert.ok($('calcOverlay').classList.contains('show'));
  select($('calcClub'), (await myClubs()).find((c) => c.name === '9 iron').id);
  const shot = (n) => {
    type($('calcShot'), n);
    $('calcForm').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  };
  shot('abc');
  assert.match(text($('calcMsg')), /whole number/);
  ['124', '126'].forEach(shot);
  assert.ok($('calcSave').disabled);
  assert.match(text($('calcResult')), /Add 1 more/);
  ['60', '125', '125'].forEach(shot);
  assert.match(text($('calcResult')), /9 iron, full swing ?125 m ?124 m to 126 m.*average of 4 shots\. 1 mishit is left out/);
  snap('calc');
  click($('calcSave'));
  await until(async () => (await myClubs()).find((c) => c.name === '9 iron').full === 125, 'the carry');
  assert.deepEqual(Object.keys((await myClubs()).find((c) => c.name === '9 iron')).sort(), ['full', 'id', 'name', 'notes']);
  assert.ok(!$('calcOverlay').classList.contains('show'));
  click($('ybCalc'));
  assert.equal(text($('calcShots')), '', 'the next calculation starts empty');
  click(q('#calcOverlay [data-close]'));
});

await t('yardage book: yards and metres switch without changing what is saved, and the choice is kept', async () => {
  click(q('[data-yb-unit=yd]'));
  await until(async () => (await getDoc(doc(globalThis.__db, 'users/u1'))).data().distanceUnit === 'yd', 'the unit');
  assert.equal(finder('.cf-target').value, '122', 'the distance being asked about is converted');
  assert.match(text(q('.yb-table tbody')), /230/);
  click($('ybEdit'));
  assert.equal(q('[data-yb-field=full]', ybRow('7 iron')).value, '153');
  ybFill('8 iron', { full: '155' });
  click(q('[data-yb-remove]', ybRow('Lob wedge')));
  ybSubmit();
  await until(async () => (await myClubs()).length === 11, 'the lob wedge to go');
  const by = Object.fromEntries((await myClubs()).map((c) => [c.name, c.full]));
  assert.deepEqual([by['7 iron'], by['8 iron']], [140, 141.73]);
  click(q('#settingsSwitch [data-mode=overPar]'));
  await until(async () => (await getDoc(doc(globalThis.__db, 'users/u1'))).data().useCourseRatings === false, 'the mode');
  assert.equal((await getDoc(doc(globalThis.__db, 'users/u1'))).data().distanceUnit, 'yd', 'other settings keep the unit');
  click(q('#settingsSwitch [data-mode=rating]'));
});

await t('yardage book: data arriving does not disturb the form, and Cancel changes nothing', async () => {
  click($('ybEdit'));
  ybFill('Driver', { full: '250' });
  await seed((db) => setDoc(doc(db, 'users/u1/clubs/other'), { name: 'Chipper', notes: '', full: 30 }));
  await sleep(400);
  assert.equal(q('[data-yb-field=full]', ybRow('Driver')).value, '250');
  click(q('[data-yb-cancel]'));
  assert.match(text(q('.yb-table')), /Chipper/);
  assert.match(text(q('.yb-table tbody tr')), /230/);
});

await t('yardage book: clubs come in with a backup, even one without rounds', async () => {
  const file = { format: 'handi-backup', version: 3, rounds: [], settings: base, clubs: [{ id: 'imp', name: '2 iron', notes: '', half: null, threeQuarter: null, full: 180 }, { name: 'no id' }] };
  const prepared = await globalThis.__accountHost.prepareImport({ name: 'b.json', text: async () => JSON.stringify(file) });
  assert.equal(prepared.summary.clubs, 1);
  await prepared.commit();
  assert.deepEqual((await myClubs()).find((c) => c.id === 'imp'), { id: 'imp', name: '2 iron', notes: '', full: 180 });
  assert.equal((await getDoc(doc(globalThis.__db, 'users/u1'))).data().distanceUnit, 'yd', 'an older backup keeps the unit');
});

await t('yardage book: the next player does not see the last one\'s clubs', async () => {
  await signIn('u7', 'Sev');
  click(q('.sidebar [data-view=yardage]'));
  await until(() => /Set up your yardage book/.test(text($('ybIntro'))), 'an empty book');
  assert.equal(text($('ybClubsBody')), '');
  click(q('.sidebar [data-view=dashboard]'));
  click(q('#homeTools [data-home=hit]'));
  assert.equal(q('.cf-target', $('modalFinder')).value, '');
  click(q('[data-cf-book]'));
  assert.ok(!$('hitOverlay').classList.contains('show'));
  assert.equal(window.location.hash, '#yardage');
});

/* ------------------------------------------------- live rounds, scorecards */
const L = $('livePage');
const cardsOf = async (uid) => {
  let list;
  await seed(async (db) => (list = (await getDocs(collection(db, 'scorecards'))).docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => c.ownerUid === uid)));
  return list;
};
const roundOf = async (cardId) => (await getDoc(doc(globalThis.__db, 'users/u1/rounds/sc-' + cardId))).data();
const tap = (sel) => click(q(sel, L));
/** Adds a player through the window, on its "Someone else" tab. */
const addNamed = (name) => {
  if (!$('playerOverlay').classList.contains('show')) tap('[data-live-add]');
  click(q('#playerBody [data-pick-tab=other]'));
  type($('pkName'), name);
  click($('pkAdd'));
};
const holeTitle = () => text(q('.lv-hole h3', L));
/** Brings a player up on the hole shown: from the result, or by their tab. */
const openPlayer = (p) => {
  if (q('[data-live-later]', L)) tap('[data-live-later]'); // the wolf is asked first
  const el = q(`[data-live-fix="${p}"], [data-live-cur="${p}"]`, L);
  if (el) click(el);
};
/** The score of a player on the hole shown, or '–'. */
const scoreNow = (p) => {
  const row = q(`[data-live-fix="${p}"]`, L);
  if (row) return row.getAttribute('aria-label').match(/\d+$/)[0];
  openPlayer(p);
  const on = q('.hb-sc [aria-pressed=true]', L);
  return on ? on.dataset.liveScore?.split(':')[1] ?? text(on) : '–';
};
const setScore = (p, v) => {
  openPlayer(p);
  if (!q(`[data-live-score="${p}:${v}"]`, L)) tap(`[data-live-more="${p}"]`);
  tap(`[data-live-score="${p}:${v}"]`);
};
/** Par for a player without a score, otherwise one more. An unknown par counts as 4. */
const oneMore = (p) => {
  const now = scoreNow(p);
  if (now !== '–') return setScore(p, Number(now) + 1);
  tap(q('.hb-sc .par', L) ? '.hb-sc .par' : `[data-live-score="${p}:4"]`);
};
let cardId = '';

await t('live: starting a round on a course with no scorecard, with a typed player', async () => {
  globalThis.__fireUser(null);
  await signIn('u1', 'Una');
  click(q('.sidebar [data-view=dashboard]'));
  assert.equal($('liveHome').innerHTML, '');
  click(q('#homeTools [data-home=live]'));
  assert.equal(window.location.hash, '#live');
  type($('lvQuery'), 'ai found');
  click(await until(() => q('[data-pick-mine^=aifoundclub]', L), 'the course'));
  await until(() => q('input[name=lvTee]', L), 'the tees');
  assert.match(text(L), /No scorecard yet/);
  addNamed('Dave <b>');
  click(q('#playerBody [data-pick-done]'));
  assert.equal(q('[data-live-name="0"]', L).value, 'Dave <b>');
  snap('live-start');
  tap('[data-live-start]');
  assert.equal(holeTitle(), 'Hole 1', text(q('.rs-error', L)));
  assert.equal(window.location.hash, '#live/1');
  const [card] = await until(async () => { const c = await cardsOf('u1'); return c.length && c; }, 'the first copy');
  cardId = card.id;
  assert.deepEqual(card.players.map((p) => p.name), ['Una', 'Dave <b>']);
  assert.equal(card.typed, 'card');
  assert.ok(!q('.lv-name b', L), 'names are shown as text');
});

await t('live: par and an optional stroke index are typed, and the first tap on a score is par', async () => {
  tap('[data-live-par="5"]');
  type($('lvIndex'), '19');
  assert.match(text($('lvIndexError')), /1 to 18/);
  type($('lvIndex'), '7');
  assert.ok($('lvIndexError').hidden);
  tap('.hb-sc .par');
  assert.equal(q('[data-live-cur="1"]', L).getAttribute('aria-pressed'), 'true', 'the next player is up');
  assert.equal(scoreNow(0), '5');
  setScore(0, 6);
  openPlayer(0);
  tap('[data-live-putts="0:2"]');
  tap('[data-live-side="left"][data-player="0"]');
  tap('[data-live-balls="0:1"]');
  assert.equal(scoreNow(0), '6');
  assert.equal(q('[data-live-putts="0:2"]', L).getAttribute('aria-pressed'), 'true');
  snap('live-hole');
  tap('[data-live-step="1"]');
  assert.equal(holeTitle(), 'Hole 2');
  assert.match(text(q('.lv-missing', L)), /Score missing on 1/, 'Dave has no score');
  type($('lvIndex'), '7');
  assert.match(text($('lvIndexError')), /Hole 1 already has stroke index 7/);
});

await t('live: a copy is sent after three holes, and signing in again comes back to the same hole', async () => {
  for (const hole of [2, 3, 4]) {
    assert.equal(holeTitle(), 'Hole ' + hole);
    tap('[data-live-par="4"]');
    oneMore(0);
    if (hole < 4) tap('[data-live-step="1"]');
  }
  await until(async () => (await cardsOf('u1'))[0].strokes[2] === 4, 'the copy');
  assert.equal((await cardsOf('u1'))[0].strokes[3], null, 'hole 4 is only on the phone');
  assert.match((await cardsOf('u1'))[0].times, /^\d+,\d+,\d+,{15}$/, 'when each hole was scored');
  globalThis.__fireUser(null);
  await signIn('u1', 'Una');
  click(q('.sidebar [data-view=dashboard]'));
  await until(() => /Round in progress.*after hole 4/.test(text($('liveHome'))), 'the panel on Home');
  snap('live-home');
  click(q('#liveHome [data-live-continue]'));
  assert.equal(holeTitle(), 'Hole 4');
  assert.equal(scoreNow(0), '4');
});

await t('live: the whole card, from which a hole opens, and clearing a hole can be undone', async () => {
  tap('[data-live-card]');
  assert.equal(window.location.hash, '#live/card');
  tap('[data-card-shows=putts]');
  assert.equal(text(qa('.card-tall .sc-score td', L)[0]), '2');
  tap('[data-card-shows=lost]');
  assert.equal(text(qa('.card-tall .sc-score td', L)[0]), '1');
  tap('[data-card-shows=strokes]');
  snap('live-card');
  tap('.card-wide [data-live-hole="1"] button');
  assert.equal(holeTitle(), 'Hole 2');
  tap('[data-live-clear]');
  assert.equal(scoreNow(0), '–');
  click(q('#toast button'));
  assert.equal(scoreNow(0), '4');
});

await t('live: another phone takes the round over, and this one is told and stops', async () => {
  await seed(async (db) => {
    const [card] = await cardsOf('u1');
    const { id, ...data } = card;
    await setDoc(doc(db, 'scorecards', id), { ...data, turn: 2, device: 'other-phone', startedAt: data.startedAt - 233 * 60000, times: '13,27,41' + ','.repeat(15) }); // begun 3 h 53 min ago, for the round time
  });
  await until(() => /moved to another phone/.test(text(L)), 'being told');
  assert.equal(window.location.hash, '#live');
  snap('live-moved');
  tap('[data-live-continue]');
  click(await until(() => q('.dlg [data-dlg=ok]'), 'the question'));
  await until(() => holeTitle(), 'the hole');
  await until(async () => (await cardsOf('u1'))[0].turn === 3, 'taking it back');
});

await t('live: finishing needs every par, then adds the round, the scorecard page and the course\'s scorecard', async () => {
  for (let i = 0; i < 18; i++) {
    tap('[data-live-card]');
    tap(`.card-wide [data-live-hole="${i}"] button`);
    if (i > 0 && i < 17) tap('[data-live-par="4"]');
    for (const p of [0, 1]) if (scoreNow(p) === '–') oneMore(p);
  }
  tap('[data-live-finish]');
  assert.match(text(L), /Par missing on 18/);
  assert.ok(!q('[data-live-library]', L));
  tap('[data-live-done]');
  assert.match(text(q('.rs-error', L)), /missing pars/);
  tap('.lv-check [data-live-go="18"]');
  tap('[data-live-par="4"]');
  tap('[data-live-finish]');
  assert.ok(q('[data-live-library]', L).checked);
  assert.match(text(q('.lv-check', L)), /1 ball lost/);
  assert.match(text(L), /Round time 3 h 5\d min/);
  assert.equal(q('[data-live-none-lost="1"]', L).checked, false);
  snap('live-finish');
  tap('[data-live-done]');
  assert.equal(window.location.hash, '#scorecards/' + cardId);
  const round = await until(() => roundOf(cardId), 'the round');
  assert.deepEqual([round.score, round.par, round.qualifying, round.scorecardId, round.rating, round.ratingSource], [74, 73, true, cardId, 70.3, 'official']);
  assert.equal(round.putts[0], 2);
  assert.deepEqual(round.lost, [1, ...Array(17).fill(0)]);
  assert.ok(round.played.minutes >= 233 && round.played.minutes < 240, 'how long it took');
  assert.equal(round.played.sections, '41,,,,,', 'the holes after the third were all scored in one minute');
  assert.match(text(q('#scorecardsBody .pc-strip')), /1–341 min4–6–7–9–/);
  assert.match(text(q('#scorecardsBody')), /Round time 3 h 5\d min/);
  await until(async () => (await cardsOf('u1'))[0].status === 'finished', 'the finished card');
  await until(async () => (await getDoc(doc(globalThis.__db, 'courses/aifoundclub'))).data().card, 'the scorecard in the library');
  const shared = (await getDoc(doc(globalThis.__db, 'courses/aifoundclub'))).data().card;
  assert.deepEqual([shared.pars[0], shared.pars.length, 'strokeIndex' in shared], [5, 18, false]);
  snap('scorecard');
});

await t('the Pace tab: one round with a time, then averages, every three holes, courses and group sizes', async () => {
  const put = (id, date, players, minutes, sections, more = {}) => setDoc(doc(globalThis.__db, 'users/u1/rounds', id), {
    date, courseId: 'royaldurban', courseName: 'Royal <b>Durban</b>', teeId: 'white', teeName: 'White', holes: 18, ratingSet: 'men', score: 90, par: 72, qualifying: false, notes: '', played: { players, scored: 0, handi: 0, minutes, ...(sections ? { sections } : {}) }, ...more,
  });
  const went = window.location.hash;
  click(q('.analysis-tabs [data-view=pace]'));
  assert.equal(window.location.hash, '#analysis/pace');
  assert.ok($('paceIntro').hidden);
  assert.match(text($('paceResult')), /3 h 5\d min ?your one round with a time/);
  assert.match(text($('paceParts')), /Holes 1–3 ?41 min ?1 round.*From one round/);
  assert.match(text($('paceGroup')), /Two players.*compared once you have two rounds/);
  await put('pc1', '2026-10-01', 4, 280, '60,40,50,40,40,50');
  await put('pc2', '2026-10-02', 4, 300, '62,44,52,40,48,54');
  await put('pc3', '2026-10-03', 2, 233);
  await put('pc4', '2026-10-04', 1, 100, '40,30,30', { holes: 9, score: 45, par: 36 });
  await until(() => /over 4 rounds/.test(text($('paceResult'))), 'the rounds');
  assert.match(text(q('#paceParts .hf-line')), /quickest on holes 10–12 \(40 min over 2 rounds\) and slowest on holes 16–18 \(52 min over 2 rounds\), 12 min apart/);
  assert.match(text($('paceGroup')), /A round with 4 players takes you 5\d min longer than with 2 players/);
  assert.ok(!q('#paceCourses strong b'), 'names are shown as text');
  assert.equal(qa('#paceChart .dot').length, 4);
  snap('pace');
  click(q('[data-pc-at=royaldurban]'));
  assert.equal(document.activeElement, $('pcCourse'));
  assert.match(text($('paceResult')), /over 3 rounds.*Your quickest/);
  assert.ok($('paceCoursesPanel').hidden);
  click(q('[data-pc-holes="9"]'));
  assert.equal(document.activeElement.getAttribute('aria-pressed'), 'true');
  assert.match(text($('paceResult')), /1 h 40 min ?your one round.*11\.1 min/);
  assert.match(text($('paceParts')), /First three ?40 min/);
  click(q('[data-pc-mode=all]'));
  for (const id of ['pc1', 'pc2', 'pc3', 'pc4']) await deleteDoc(doc(globalThis.__db, 'users/u1/rounds', id));
  await until(() => /your one round/.test(text($('paceResult'))) && !q('[data-pc-holes]'), 'them to go');
  window.location.hash = went;
  await until(() => q('#scorecardsBody [data-round-go]'), 'the scorecard');
});

await t('live: the round and the scorecard link to each other, also after the round is edited', async () => {
  click(await until(() => q('#scorecardsBody [data-round-go]'), 'My round'));
  assert.equal(window.location.hash, '#rounds/sc-' + cardId);
  assert.match(text(q('#roundDetailBody .pc-strip')), /1–341 min/);
  click(q('#roundDetailBody [data-edit]'));
  type($('rsNotes'), 'Windy');
  $('roundForm').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await until(async () => (await roundOf(cardId)).notes === 'Windy', 'the edit');
  assert.equal((await roundOf(cardId)).scorecardId, cardId);
  click(q('#roundDetailBody [data-scorecard]'));
  assert.equal(window.location.hash, '#scorecards/' + cardId);
});

await t('live: correcting a card updates the owner\'s round and keeps its notes', async () => {
  click(q('#scorecardsBody [data-live-correct]'));
  tap('.card-wide [data-live-hole="4"] button');
  oneMore(0);
  tap('[data-live-close]');
  click(await until(() => q('.dlg [data-dlg=cancel]'), 'the warning about leaving'));
  tap('[data-live-card]');
  tap('[data-live-finish]');
  assert.match(text(L), /Your round is updated too/);
  tap('[data-live-done]');
  await until(async () => (await roundOf(cardId)).score === 75, 'the correction');
  const round = await roundOf(cardId);
  assert.deepEqual([round.notes, round.rating, round.holeScores[4]], ['Windy', 70.3, 1]);
  assert.equal(round.played.sections, '41,,,,,', 'a correction does not change how long it took');
});

await t('live: a deleted round stays deleted when the card is corrected, and a card can be deleted', async () => {
  await deleteDoc(doc(globalThis.__db, 'users/u1/rounds/sc-' + cardId));
  await until(() => !q('#scorecardsBody [data-round-go]'), 'the link to go');
  click(q('#scorecardsBody [data-live-correct]'));
  tap('[data-live-finish]');
  assert.match(text(L), /stays out of your rounds/);
  tap('[data-live-done]');
  await until(async () => (await cardsOf('u1'))[0].turn === 5, 'the card');
  assert.equal(await roundOf(cardId), undefined);
  click(q('#scorecardsBody [data-card-delete]'));
  click(await until(() => q('.dlg [data-dlg=ok]'), 'the question'));
  await until(async () => (await cardsOf('u1')).length === 0, 'the card to go');
  assert.match(text($('scorecardsBody')), /No scorecards yet/);
});

await t('live: nine holes at a new course adds the course, and a discarded round leaves nothing', async () => {
  click(q('#scorecardsBody [data-live-new]'));
  type($('lvQuery'), 'Brand New Links');
  click(await until(() => q('[data-new-venue]', L), 'adding a course'));
  tap('[data-live-add]');
  assert.ok(!q('[data-pick-name]'), 'nobody was played with before: the card was deleted');
  click(q('#playerOverlay [data-close]'));
  tap('[data-live-first="10"]');
  tap('[data-live-start]');
  assert.equal(holeTitle(), 'Hole 10');
  for (let i = 0; i < 9; i++) {
    tap('[data-live-par="4"]');
    oneMore(0);
    if (i < 8) tap('[data-live-step="1"]');
  }
  tap('[data-live-finish]');
  assert.ok(!q('[data-live-library]', L), 'half a course is not offered to the library');
  tap('[data-live-done]');
  await until(async () => (await getDoc(doc(globalThis.__db, 'courses/brandnewlinks/tees/white'))).exists(), 'the course');
  const [card] = await cardsOf('u1');
  const round = await roundOf(card.id);
  assert.deepEqual([round.holes, round.score, round.qualifying], [9, 36, false]);
  click(q('.sidebar [data-view=rounds]'));
  click($('addTop'));
  assert.equal($('flowLive').hidden, false);
  click($('flowLive'));
  click(await until(() => q('[data-pick-mine]', L), 'a course'));
  await until(() => q('input[name=lvTee]:checked', L), 'its tees');
  tap('[data-live-start]');
  tap('[data-live-card]');
  tap('[data-live-finish]');
  tap('[data-live-discard]');
  click(await until(() => q('.dlg [data-dlg=ok]'), 'the question'));
  await until(async () => (await cardsOf('u1')).length === 1, 'the discarded card to go');
  assert.equal(window.location.hash, '#scorecards');
});

/* ------------------------------------- joining: u1 scores, u8 is a friend, u9 is not */
const J = $('joinPage');
const S = $('scorecardsBody');
const entryOf = async (uid, id = cardId) => { let d; await seed(async (db) => (d = (await getDoc(doc(db, 'users', uid, 'scorecards', id))).data())); return d; };
const roundFor = async (uid) => { let d; await seed(async (db) => (d = (await getDoc(doc(db, 'users', uid, 'rounds', 'sc-' + cardId))).data())); return d; };
const codeNow = async () => { let c; await seed(async (db) => (c = (await getDocs(collection(db, 'scorecardCodes'))).docs.find((d) => d.data().cardId === cardId)?.id)); return c; };
const row = (name) => qa('.jn-share .lv-group li').find((li) => text(li).includes(name));
const goTo = (hash) => { window.location.hash = hash; window.dispatchEvent(new window.PopStateEvent('popstate')); };
const swap = async (uid, name, friends = []) => { globalThis.__fireUser(null); globalThis.__friends = friends; await signIn(uid, name); };
const FRIEND = [{ id: 'u1_u8', uid: 'u8', name: 'Ann', status: 'friend' }];

await t('friends: tapping a friend\'s round opens that round', async () => {
  const before = globalThis.__shared;
  globalThis.__shared = { u8: { name: 'Ann', level: 'full', mode: 'differential', handicap: 10, roundsCount: 2, qualifyingCount: 2 } };
  const shared = (i, d, c) => ({ i, d, c, ci: 'friendlinks', t: 'White', ti: 'white', h: 18, s: 85, p: 72, q: true, v: 12.1, n: true });
  globalThis.__sharedRounds = { u8: { rounds: [shared('f2', '2026-10-12', 'Friend Links'), shared('f1', '2026-10-05', 'Friend Links')] } };
  await swap('u1', 'Una', FRIEND);
  goTo('#friends/u8');
  const card = await until(() => q('#friendsPage .round-row[data-round=f1]'), "the friend's rounds");
  click(card.firstElementChild); // a tap lands on something inside the card
  assert.equal(window.location.hash, '#friends/u8/f1');
  assert.match(text(q('#friendsPage [data-friend-round]')), /Friend Links/);
  click(q('#friendsPage [data-round-go=f2]'));
  assert.equal(window.location.hash, '#friends/u8/f2');
  click(q('#friendsPage [data-round-back]'));
  await until(() => window.location.hash === '#friends/u8', 'the friend, in one step');
  globalThis.__shared = before;
  delete globalThis.__sharedRounds;
  goTo('#dashboard');
  await swap('u1', 'Una');
});

const outboxOf = async (id) => { let d; await seed(async (db) => (d = (await getDoc(doc(db, 'outbox', id))).data())); return d; };
await t('joining: a friend picked at the start is invited, and the code shows on the first hole', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'friendships/u1_u8'), { users: ['u1', 'u8'], requestedBy: 'u1', status: 'accepted', names: {} });
    for (const u of ['u8', 'u9']) await setDoc(doc(db, 'users', u), u === 'u8' ? { ...base, ratingSet: 'women' } : base);
    await setDoc(doc(db, 'users/u8/rounds/x1'), { date: new Date().toLocaleDateString('en-CA'), courseId: 'royaldurbangolfclub', teeId: 'white', courseName: 'Royal Durban Golf Club', teeName: 'White', holes: 18, ratingSet: 'women', score: 99, par: 72, qualifying: true, notes: '' });
  });
  await swap('u1', 'Una', [...FRIEND, { id: 'x', uid: 'u5', name: 'Pending', status: 'outgoing' }]);
  click(q('.sidebar [data-view=rounds]'));
  click($('liveTop'));
  click(await until(() => q('[data-pick-mine^=royaldurban]', L), 'the course'));
  await until(() => q('input[name=lvTee]:checked', L), 'the tees');
  tap('[data-live-add]');
  const ann = () => q('#playerBody [data-pick-friend=u8]');
  assert.equal(qa('#playerBody [data-pick-friend]').length, 1, 'only accepted friends');
  click(ann());
  click(ann());
  assert.equal(qa('.lv-group li', L).length, 2, 'a second tap takes them off again: you, and Add a player');
  click(ann());
  assert.equal(ann().getAttribute('aria-pressed'), 'true');
  snap('picker-friends');
  assert.match(text(q('.lv-group', L)), /Ann.*Invited at the start/);
  addNamed('Dave');
  type($('pkName'), 'Sam');
  click(q('#playerBody [data-pick-done]'));
  assert.deepEqual(qa('[data-live-name]', L).map((x) => x.value), ['Dave', 'Sam'], 'a name typed last counts without tapping Add');
  assert.ok(!q('[data-live-add]', L) && !$('playerOverlay').classList.contains('show'), 'four players is all');
  const had = new Set((await cardsOf('u1')).map((c) => c.id));
  tap('[data-live-start]');
  cardId = (await until(async () => (await cardsOf('u1')).find((c) => !had.has(c.id)), 'the card')).id;
  const code = await until(codeNow, 'the code');
  await until(() => text(q('.jn-banner', L)).includes(code.slice(0, 4) + ' ' + code.slice(4)), 'the code on hole 1');
  assert.ok(!('uid' in (await cardsOf('u1')).find((c) => c.id === cardId).players[1]), 'the card carries no accounts');
  assert.deepEqual([(await until(() => entryOf('u8'), 'the invite')).player, (await entryOf('u8')).joined], [1, false]);
  const note = () => new Promise((done) => seed(async (db) => done((await getDoc(doc(db, 'outbox', cardId + '_u8'))).data())));
  const { at, ...asked } = await until(note, 'the notification to be asked for');
  assert.deepEqual(asked, { kind: 'invite', from: 'u1', to: 'u8', card: cardId });
  snap('join-banner');
  tap('[data-live-card]');
  await until(() => /Ann.*Invited/.test(text(row('Ann'))), 'who is on the card');
  assert.match(text(row('Dave')), /Not joined/);
  click(q('[data-join=pick]', row('Dave')));
  assert.match(text(q('#playerBody [data-pick-friend=u8]')), /Already on the card as Ann/);
  assert.ok(q('#playerBody [data-pick-friend=u8]').disabled);
  click(q('#playerBody [data-pick-tab=other]'));
  assert.ok(text($('pkLink')).includes(code.slice(0, 4) + ' ' + code.slice(4)), 'the other way in is the code');
  click(q('#playerBody [data-pick-done]'));
  snap('join-share');
});

await t('joining: the friend gets a badge and an invite on Home, joins, and sees the round being played', async () => {
  await swap('u8', 'Ann');
  click(q('.sidebar [data-view=dashboard]'));
  await until(() => /Una added you to a scorecard.*you are Ann/.test(text($('liveHome'))), 'the invite');
  assert.deepEqual([text(q('.cards-badge')), text(q('.more-badge')), q('.cards-badge').hidden], ['1', '1', false]);
  snap('join-invite');
  click(q('#liveHome [data-join=accept]'));
  assert.equal(window.location.hash, '#scorecards/' + cardId);
  await until(async () => (await entryOf('u8')).joined, 'joining');
  await until(() => /You are Ann\. Scores arrive/.test(text(S)), 'the card');
  assert.ok(q('.cards-badge').hidden);
  assert.ok(!q('[data-live-continue], [data-live-correct], [data-card-delete], [data-join=remove]', S), 'nothing only the owner may do');
  assert.ok(q('[data-join=picture]', S), 'everybody on the card can share it');
  assert.match(text($('liveHome')), /^$/, 'Home does not offer to continue it');
});

await t('joining: somebody who is not a friend opens the link and picks a player nobody has', async () => {
  const code = await codeNow();
  globalThis.__friends = [];
  globalThis.__fireUser(null);
  goTo('#join/' + code.toLowerCase());
  await signIn('u9', 'Guest <i>');
  await until(() => q('input[name=jnPlayer]', J), 'the players');
  assert.deepEqual(qa('.jn-tile strong', J).map(text), ['Dave', 'Sam', 'I did not play']);
  assert.match(text(J), /people who are not your friends/);
  click(q('[data-join=go]', J));
  assert.match(text(q('.rs-error', J)), /Choose which player/);
  choose(q('input[name=jnPlayer][value="2"]', J));
  snap('join-page');
  click(q('[data-join=go]', J));
  await until(() => window.location.hash === '#scorecards/' + cardId, 'the card');
  await until(() => /You are Dave/.test(text(S)), 'the player');
  click(q('[data-join=friend]', S));
  await until(() => /Friend request sent/.test(text(S)), 'the request');
  assert.deepEqual(globalThis.__asked, { uid: 'u1', name: 'Una' });
  click(q('.sidebar [data-view=scorecards]'));
  assert.match(text(q('.card-list', S)), /scored by Una/);
  snap('join-list');
  type($('jnCode'), 'nope');
  click(q('[data-join=open]', S));
  assert.match(text($('jnCodeError')), /8 letters/);
  type($('jnCode'), 'https://x.test/handi/#join/' + code);
  click(q('[data-join=open]', S));
  await until(() => window.location.hash === '#scorecards/' + cardId, 'the card they are on already');
  goTo('#join/ZZZZ9999');
  await until(() => /does not open a scorecard/.test(text(J)), 'a wrong code');
});

await t('joining: the owner sees who joined, finishes, and each is offered only their own score', async () => {
  await swap('u1', 'Una', FRIEND);
  goTo('#scorecards/' + cardId);
  await until(() => /Dave.*Joined as Guest <i>/.test(text(row('Dave'))), 'who joined');
  assert.match(text(q('.jn-share h3', S)), /2 of 3 joined/);
  snap('join-owner');
  click(q('[data-live-continue]', S));
  const pars = (await cardsOf('u1')).find((c) => c.id === cardId).pars;
  for (let i = 0; i < 18; i++) {
    tap('[data-live-card]');
    tap(`.card-wide [data-live-hole="${i}"] button`);
    if (pars[i] === null) tap('[data-live-par="4"]');
    for (const p of [0, 1, 2]) for (let n = 0; n <= (p < 2 ? p : 0); n++) if (p < 2 || i < 9) oneMore(p);
  }
  tap('[data-live-finish]');
  assert.deepEqual(qa('[data-live-save]', L).map((x) => [x.dataset.liveSave, x.value, x.checked]), [['2', 'front', true], ['2', 'none', false]], 'Sam has no scores and Dave has nine');
  tap('[data-live-done]');
  await until(async () => (await cardsOf('u1')).find((c) => c.id === cardId).status === 'finished', 'the finished card');
  assert.equal(await roundFor('u8'), undefined, 'nothing is put into anybody else\'s rounds');
  const notes = await until(async () => { const x = [await outboxOf(cardId + '_ready'), await outboxOf(`u1_sc-${cardId}_round`)]; return x[0] && x[1] && x; }, 'the notifications');
  assert.deepEqual([notes[0].players, notes[1].round], [[1, 2], 'sc-' + cardId]);
});

await t('joining: Add to my rounds warns about a round that day, uses your own table, and adds once', async () => {
  await swap('u8', 'Ann');
  click(q('.sidebar [data-view=dashboard]'));
  const button = await until(() => q('#liveHome [data-join=add]'), 'the offer');
  snap('join-offer');
  click(button);
  click(button);
  assert.match(text(await until(() => q('.dlg'), 'the warning')), /already have a round here.*99/);
  click(q('.dlg [data-dlg=cancel]'));
  await sleep(100);
  assert.equal(await roundFor('u8'), undefined);
  click(q('#liveHome [data-join=add]'));
  click(await until(() => q('.dlg [data-dlg=ok]'), 'the warning again'));
  const round = await until(() => roundFor('u8'), 'the round');
  assert.deepEqual([round.score, round.par, round.ratingSet, round.rating, round.qualifying, round.notes, round.scorecardId], [90, 72, 'women', 73.1, true, '', cardId]);
  await until(() => !q('#liveHome [data-join=add]'), 'the offer to go');
  assert.equal((await entryOf('u8')).done, true);
  assert.ok(await until(() => outboxOf(`u8_sc-${cardId}_round`), 'the notification of her own round'));
  goTo('#scorecards/' + cardId);
  await until(() => q('[data-round-go]', S), 'My round');
  assert.ok(!q('[data-join=add]', S));
  await deleteDoc(doc(globalThis.__db, 'users/u8/rounds/sc-' + cardId));
  await until(() => q('[data-join=add]', S), 'the button on the card is back after the round is deleted');
  click(q('.sidebar [data-view=dashboard]'));
  assert.ok(!q('#liveHome [data-join=add]'), 'but Home does not ask again');
});

await t('joining: a score added from somebody else\'s card that lowers the handicap is celebrated', async () => {
  const ids = ['h1', 'h2', 'h3'];
  await seed(async (db) => {
    for (const id of ids) await setDoc(doc(db, 'users/u8/rounds/' + id), { date: '2026-09-01', courseId: 'royaldurbangolfclub', courseName: 'Royal Durban Golf Club', teeId: 'white', teeName: 'White', holes: 18, ratingSet: 'women', rating: 73.1, slope: 130, ratingSource: 'official', score: 110, par: 72, qualifying: true, notes: '' });
  });
  await swap('u8', 'Ann');
  goTo('#scorecards/' + cardId);
  click(await until(() => q('[data-join=add]', S), 'the button'));
  click(await until(() => q('.dlg [data-dlg=ok]'), 'the warning'));
  const box = await until(() => q('.cel-backdrop'), 'the celebration');
  assert.match(text(box), /New personal low/);
  click(q('.cel-done', box));
  await until(() => !q('.cel-backdrop'), 'it to go');
  for (const id of [...ids, 'sc-' + cardId]) await deleteDoc(doc(globalThis.__db, 'users/u8/rounds/' + id));
});

await t('joining: a new player chooses a rating table first, and nine holes are added as nine', async () => {
  await swap('u9', 'Guest');
  goTo('#scorecards/' + cardId);
  const button = await until(() => q('[data-join=add]', S), 'the button');
  assert.ok(button.disabled);
  snap('join-table');
  choose(q('[data-join-set][value=men]', S));
  await until(() => q('[data-join=add]', S) && !q('[data-join=add]', S).disabled, 'the button to work');
  click(q('[data-join=add]', S));
  const round = await until(() => roundFor('u9'), 'the round');
  assert.deepEqual([round.holes, round.score, round.qualifying, 'rating' in round], [9, 36, false, false]);
});

await t('joining: the owner shares a picture of the finished card, with the link', async () => {
  await swap('u1', 'Una', FRIEND);
  goTo('#scorecards/' + cardId);
  await sleep(200); // the address change arrives late here, and closes an open window like Back does
  const drawn = [];
  const pen = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'fillText' ? (s) => drawn.push(s) : () => {}), set: (o, k, v) => ((o[k] = v), true) });
  window.HTMLCanvasElement.prototype.getContext = () => pen;
  window.HTMLCanvasElement.prototype.toBlob = (done) => done(new Blob(['x'], { type: 'image/png' }));
  const shared = [];
  const { matchMedia } = window;
  window.matchMedia = () => ({ matches: true });
  URL.createObjectURL = () => 'blob:x';
  URL.revokeObjectURL = () => {};
  const phone = { canShare: () => true, share: async (x) => void shared.push(x) };
  for (const [k, value] of Object.entries(phone)) Object.defineProperty(navigator, k, { value, configurable: true });
  localStorage.removeItem('handi-share-code');
  click(await until(() => q('[data-join=picture]', S), 'Share'));
  await until(() => $('pictureOverlay').classList.contains('show') || q('.dlg'), 'the picture');
  assert.equal(text(q('.dlg')), '');
  const code = await codeNow();
  assert.ok(drawn.includes('Royal Durban Golf Club') && drawn.includes(code.slice(0, 4) + ' ' + code.slice(4)) && drawn.includes('90'), drawn.join('|'));
  // the code can be left off, which is remembered, and then the link is not in the message
  const box = (key) => q(`#pictureBody [data-share=${key}]`);
  const choose = (key, on) => { box(key).checked = on; box(key).dispatchEvent(new window.Event('change', { bubbles: true })); };
  assert.ok(!box('game') && box('code').checked, 'no game on this card, and the code is on');
  choose('card', false);
  assert.ok(q('#pictureBody .share-go').disabled, 'nothing to send');
  choose('card', true);
  choose('code', false);
  click(q('#pictureBody [data-join=picture-share]'));
  await until(() => shared.length === 1, 'the first one');
  assert.equal(shared[0].text, 'Our round at Royal Durban Golf Club.');
  assert.equal(shared.pop().files.length, 1);
  await until(() => !$('pictureOverlay').classList.contains('show'), 'it to close');
  click(q('[data-join=picture]', S));
  await until(() => $('pictureOverlay').classList.contains('show'), 'the pictures again');
  assert.equal(box('code').checked, false, 'the choice is remembered');
  choose('code', true);
  click(q('#pictureBody [data-join=picture-share]'));
  await until(() => !$('pictureOverlay').classList.contains('show'), 'it to close');
  assert.match(shared[0].files[0].name, /^royal-durban-golf-club-.*\.png$/);
  assert.match(shared[0].text, new RegExp('^Our round at Royal Durban Golf Club\\..*#join/' + code + '$'));
  for (const k of Object.keys(phone)) delete navigator[k];
  window.matchMedia = matchMedia;
});

await t('joining: a link opened while signed out is kept for a day, and only for the next sign-in', async () => {
  const code = await codeNow();
  globalThis.__fireUser(null);
  assert.equal(globalThis.__invite, '');
  goTo('#join/' + code);
  assert.equal(globalThis.__invite, code);
  goTo('#home'); // the page was closed, and Handi opened again
  await signIn('u7', 'Sev');
  await until(() => /Which player are you/.test(text(J)), 'the Join page');
  assert.equal(window.location.hash, '#join/' + code);
  globalThis.__fireUser(null);
  assert.equal(globalThis.__invite, '');
  await signIn('u7', 'Sev');
  assert.equal(window.location.hash, '#home');
  globalThis.__fireUser(null);
  localStorage.setItem('handi.join', JSON.stringify({ code, at: Date.now() - 25 * 3600 * 1000 }));
  await signIn('u7', 'Sev');
  assert.equal(window.location.hash, '#home', 'an old link is forgotten');
});

await t('joining: a correction changes the card for everybody and nobody else\'s round', async () => {
  await swap('u1', 'Una', FRIEND);
  goTo('#scorecards/' + cardId);
  click(await until(() => q('[data-live-correct]', S), 'Correct scores'));
  tap('.card-wide [data-live-hole="0"] button');
  oneMore(2);
  tap('[data-live-card]');
  tap('[data-live-finish]');
  tap('[data-live-done]');
  await until(async () => (await cardsOf('u1')).find((c) => c.id === cardId).turn === 2, 'the correction');
  assert.equal((await roundFor('u9')).score, 36);
});

await t('joining: the owner changes the code, removes somebody, and invites a friend for the free player', async () => {
  const old = await codeNow();
  click(await until(() => q('[data-join=code-new]', S), 'the code'));
  click(await until(() => q('.dlg [data-dlg=ok]'), 'the question'));
  await until(async () => (await codeNow()) && (await codeNow()) !== old, 'a new code');
  click(await until(() => q('[data-join=remove]', row('Ann') || S), 'the button'));
  assert.match(text(await until(() => q('.dlg'), 'the question')), /Remove Ann/);
  click(q('.dlg [data-dlg=ok]'));
  await until(async () => !(await entryOf('u8')), 'Ann to be removed');
  click(await until(() => q('[data-join=pick][data-player="3"]', S), 'Invite'));
  snap('join-pick');
  click(q('#playerBody [data-pick-friend=u8]'));
  assert.ok(!$('playerOverlay').classList.contains('show'));
  await until(async () => (await entryOf('u8'))?.player === 3, 'the invite');
  click(await until(() => q('[data-join=code-off]', S), 'Turn off'));
  click(await until(() => q('.dlg [data-dlg=ok]'), 'the question'));
  await until(() => /The link is off/.test(text(S)), 'the link to be off');
  assert.equal(await codeNow(), undefined);
});

await t('joining: No thanks removes the invite, and a deleted card goes from everybody but not their rounds', async () => {
  await swap('u8', 'Ann');
  goTo('#scorecards');
  click(await until(() => q('[data-join=decline]', S), 'the invite'));
  await until(async () => !(await entryOf('u8')), 'the invite to go');
  await swap('u1', 'Una', FRIEND);
  goTo('#analysis/statistics');
  click(q('#whenTabs [data-when=recent]'));
  const recent = () => Number(text($('xActivity')).match(/^(\d+)\s*Last 30 days/)[1]);
  const before = recent();
  goTo('#scorecards/' + cardId);
  click(await until(() => q('[data-card-delete]', S), 'Delete'));
  click(await until(() => q('.dlg [data-dlg=ok]'), 'the question'));
  // the round it made is asked about, or it would go on counting in Statistics
  const own = await roundFor('u1');
  assert.ok(own, 'the round of who scored');
  await until(() => /Delete your round too/.test(text(q('.dlg'))), 'the question about the round');
  click(q('.dlg [data-dlg=ok]'));
  await until(async () => !(await entryOf('u9')) && !(await cardsOf('u1')).some((c) => c.id === cardId), 'the card to go');
  await until(async () => !(await roundFor('u1')), 'the round to go');
  goTo('#analysis/statistics');
  await until(() => recent() === before - 1, 'Statistics to count one round less');
  click(q('#toast .toast-action'));
  await until(() => recent() === before, 'Undo to bring the round back');
  assert.deepEqual(await roundFor('u1'), own);
  await swap('u9', 'Guest');
  assert.equal((await roundFor('u9')).score, 36);
  goTo('#rounds/sc-' + cardId);
  click(await until(() => q('#roundDetailBody [data-scorecard]'), 'View scorecard'));
  await until(() => /no longer available/.test(text(S)), 'the message');
});

/* ---------------------------------------- putts and fairways over many rounds */
await seed(async (db) => {
  const venue = (name, extra = {}) => ({ name, nameLower: name.toLowerCase(), nameTokens: [], source: 'community', createdBy: 'u9', createdAt: ts, ...extra });
  const pars = [3, 5, 4, 4, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 4, 4];
  await setDoc(doc(db, 'courses/statslinks'), venue('Stats Links', { card: { pars, addedBy: 'u9', addedByName: 'G', addedAt: ts } }));
  await setDoc(doc(db, 'courses/statsold'), venue('Stats Old', { mergedInto: 'statslinks' }));
  await setDoc(doc(db, 'courses/statsother'), venue('Stats Other'));
  for (const c of ['statslinks', 'statsother']) await setDoc(doc(db, `courses/${c}/tees/white`), { name: 'White', holes: 18, source: 'community', createdBy: 'u9', createdAt: ts });
  await setDoc(doc(db, 'users/stat1'), { ...base, useCourseRatings: false, ratingSet: 'men' });
  const holes = (v, first = {}) => Object.assign(Array(18).fill(v), first);
  const add = (id, day, course, extra) => setDoc(doc(db, 'users/stat1/rounds/' + id), { date: '2026-11-' + day, courseId: course, courseName: course === 'statsother' ? 'Stats Other' : 'Stats Links', teeId: 'white', teeName: 'White', holes: 18, ratingSet: 'men', score: 90, par: 72, qualifying: true, notes: '', ...extra });
  const full = { holeScores: holes(1, { 0: 3, 1: -1 }), score: 72 + 16 + 2, putts: holes(2, { 0: 3, 1: 1 }), fairways: holes('centre', { 0: null, 2: 'right' }) };
  await add('s1', '01', 'statslinks', full);
  await add('s2', '02', 'statslinks', full);
  await add('s3', '03', 'statsold', full); // the course it was merged from
  for (const [i, d] of ['04', '05', '06'].entries()) await add('o' + i, d, 'statsother', { putts: holes(2, { 0: 4 }) });
  await add('n1', '07', 'statslinks', { holes: 9, score: 45, par: 36, qualifying: false });
  await add('x1', '08', 'statslinks', { qualifying: false, score: 60, putts: holes(1) });
});

await t('stats: very high holes are limited for the handicap, once the stroke index is known', async () => {
  const pars = [3, 5, 4, 4, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 4, 4];
  const strokeIndex = Array.from({ length: 18 }, (_, i) => i + 1);
  await seed(async (db) => {
    await setDoc(doc(db, 'courses/limitlinks'), { name: 'Limit Links', nameLower: 'limit links', nameTokens: [], source: 'community', createdBy: 'u9', createdAt: ts, card: { pars, strokeIndex, addedBy: 'u9', addedByName: 'G', addedAt: ts } });
    await setDoc(doc(db, 'courses/limitlinks/tees/white'), { name: 'White', holes: 18, source: 'community', createdBy: 'u9', createdAt: ts });
    await setDoc(doc(db, 'users/limit1'), { ...base, useCourseRatings: false, ratingSet: 'men' });
    const add = (id, day, score, extra = {}) => setDoc(doc(db, 'users/limit1/rounds/' + id), { date: '2026-11-' + day, courseId: 'limitlinks', courseName: 'Limit Links', teeId: 'white', teeName: 'White', holes: 18, ratingSet: 'men', score, par: 72, qualifying: true, notes: '', ...extra });
    for (const [i, day] of ['01', '02', '03'].entries()) await add('f' + i, day, 92);
    await add('big', '04', 104, { holeScores: Object.assign(Array(18).fill(1), { 0: 8, 17: 8 }) });
  });
  await signIn('limit1', 'Limit');
  window.location.hash = '#rounds/big';
  // 20 shots: hole 1 counts for 4 and hole 18 for 3. Without the stroke index both would be 4, so 96.
  const page = $('roundDetailBody');
  await until(() => /104 counts as 95/.test(text(page)), 'the limited score: ' + text(page));
  assert.match(text(page), /Over par\s*\+23/);
  assert.match(text(page), /Holes 1 and 18 were over net double bogey.*uses 95 instead of 104/);
  assert.match(text(q('.rd-score', page)), /^104/, 'the score itself stays');
  assert.match(text(q('#historyTable .round-row[data-round=big]')), /\+23\s*counts as 95/);
  snap('round-limited');
  window.location.hash = '#rounds/f0';
  await until(() => /92 against par 72/.test(text(page)), 'a round without hole scores counts in full');
  assert.doesNotMatch(text(page), /counts as/);
});

/* ------------------------------------------ a new round that lowers the handicap */
const party = () => q('.cel-backdrop:not(.leave)');
const quiet = async (why) => {
  await sleep(300);
  assert.ok(!party(), why + ': ' + text(party()));
};
// Records what is played: the pitch of every note, and whether the audio was started inside the tap.
const heard = { notes: [], wokenBy: '' };
let tapping = '';
class FakeAudio {
  constructor() { heard.wokenBy = tapping; this.state = 'suspended'; this.currentTime = 0; }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  param() { return { value: 0, setValueAtTime(v) { this.value = v; }, exponentialRampToValueAtTime() {}, setTargetAtTime() {} }; }
  createGain() { return { gain: this.param(), connect: (x) => x }; }
  createOscillator() { const frequency = this.param(); return { frequency, connect: (x) => x, start: () => heard.notes.push(frequency.value), stop() {} }; }
}
const untick = (el) => {
  el.checked = false;
  for (const name of ['input', 'change']) el.dispatchEvent(new window.Event(name, { bubbles: true }));
};
const CEL = 'users/cel1/rounds';
const celRound = (score, extra = {}) => ({ date: '2026-11-01', courseId: 'royaldurbangolfclub', courseName: 'Royal Durban Golf Club', teeId: 'white', teeName: 'White', holes: 18, ratingSet: 'men', score, par: 72, qualifying: true, notes: '', ...extra });
const addOne = async (score, before = () => {}) => {
  const ids = async () => (await getDocs(collection(globalThis.__db, CEL))).docs.map((d) => d.id);
  const had = await ids();
  await openSheet();
  click(await until(() => q('[data-pick-mine]'), 'my course'));
  await until(() => $('rsScore'), 'the score step');
  before('score');
  type($('rsScore'), String(score));
  await goNext('#roundSave:not([hidden])');
  before('review');
  tapping = 'save';
  click($('roundSave'));
  tapping = '';
  return until(async () => (await ids()).find((id) => !had.includes(id)), 'the round');
};

await t('celebration: a new round that lowers the handicap counts it down once, with sound started in the tap', async () => {
  window.AudioContext = FakeAudio;
  await seed(async (db) => {
    await setDoc(doc(db, 'users/cel1'), { ...base, useCourseRatings: false, ratingSet: 'men' });
    // 20 rounds: 10 over once, long ago, and 20 over since. The best 8 make 18.75.
    for (let i = 0; i < 20; i++) await setDoc(doc(db, `${CEL}/c${String(i).padStart(2, '0')}`), celRound(i ? 92 : 82, { date: `2026-10-${String(i + 1).padStart(2, '0')}` }));
  });
  await signIn('cel1', 'Cel');
  await quiet('nothing on opening the app');
  await addOne(100);
  await quiet('it went up: the best round dropped out');
  assert.deepEqual(heard.notes, []);
  await addOne(84); // (12 + 7 x 20) / 8
  const box = await until(party, 'the celebration');
  assert.match(text(box), /Your handicap is down.*1\.0 lower than 20\.0/);
  assert.ok(!box.classList.contains('low'), 'it was 10 once');
  assert.equal(document.activeElement, q('.cel-done'));
  assert.ok($('roundDetail').classList.contains('active'), 'the round page is there behind it');
  const seen = new Set();
  await until(() => (seen.add(text(q('.cel-number', box))), box.classList.contains('landed')), 'the ball in the hole');
  assert.ok(seen.size > 4, 'it counts: ' + [...seen]);
  assert.equal(text(q('.cel-number', box)), '19.0');
  assert.equal(text(q('[role=status]', box)), 'Your handicap went down from 20.0 to 19.0.');
  assert.equal(heard.wokenBy, 'save', 'an iPhone needs this');
  assert.ok(heard.notes.length > 10 && heard.notes.some((n) => Math.round(n) === 1047), 'ticks and a chime');
  await until(() => !q('.cel-backdrop'), 'it to close by itself', 4000);
});

await t('celebration: not for an edit, a round that does not count, nine holes, a delete, an undo, the mode or another device', async () => {
  const id = await addOne(70, (step) => step === 'review' && untick($('rsQualifying')));
  assert.equal((await getDoc(doc(globalThis.__db, `${CEL}/${id}`))).data().qualifying, false);
  await quiet('a round that does not count');
  await addOne(36, (step) => step === 'score' && click(q('[data-holes="9"]')));
  await quiet('nine holes');
  window.location.hash = '#rounds/c10/edit';
  await until(() => $('rsScore') && $('rsScore').value === '92', 'the edit');
  type($('rsScore'), '73');
  click($('roundSave'));
  await until(async () => (await getDoc(doc(globalThis.__db, `${CEL}/c10`))).data().score === 73, 'the edit');
  await quiet('an edit');
  click(await until(() => q('[data-delete-round=c10]'), 'delete'));
  await dialogOk();
  click(await until(() => q('#toast .toast-action'), 'Undo'));
  await until(async () => (await getDoc(doc(globalThis.__db, `${CEL}/c10`))).exists(), 'the round to come back');
  await quiet('a delete that was undone');
  await setDoc(doc(globalThis.__db, `${CEL}/other`), celRound(71));
  await quiet('a round from another device');
  click(q('[data-mode=rating]'));
  await quiet('the mode');
  click(q('[data-mode=overPar]'));
  await quiet('the mode');
});

await t('celebration: a personal low is a bigger one, Escape skips it, and Settings turns the sound off', async () => {
  window.location.hash = '#settings';
  assert.ok($('soundToggle').checked, 'on until somebody turns it off');
  untick($('soundToggle'));
  assert.equal(localStorage.getItem('handi.sound'), 'off');
  heard.notes = [];
  // the best 8 are far lower than anything before them
  for (let i = 0; i < 8; i++) await setDoc(doc(globalThis.__db, `${CEL}/low${i}`), celRound(74));
  await quiet('rounds from another device');
  await addOne(60);
  const box = await until(party, 'the celebration');
  assert.ok(box.classList.contains('low'));
  assert.match(text(box), /New personal low/);
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  assert.ok(!party(), 'skipped');
  assert.deepEqual(heard.notes, []);
  localStorage.removeItem('handi.sound');
  $('soundToggle').checked = true;
  $('soundToggle').dispatchEvent(new window.Event('change', { bubbles: true }));
});

await t('stats: putts, fairways and greens are in Statistics, with what they are based on', async () => {
  await signIn('stat1', 'Stat');
  window.location.hash = '#analysis/statistics';
  await until(() => /putts a round/.test(text($('spBody'))) && !/no scorecard/.test(text($('spBody'))), 'the panel');
  const body = text($('spBody'));
  assert.match(body, /37\.0putts a round6 full rounds/, body); // three of 36 and three of 38
  assert.match(body, /108 holes in 6 rounds/);
  assert.match(body, /You miss right more often: 0 left, 3 right/);
  assert.equal(qa('.analysis-tabs button').length, 7, 'no tab of its own');
  assert.equal(qa('#spChart .dot').length, 6);
  click(q('[data-shot-kind=fairways]'));
  assert.equal(qa('#spChart .dot').length, 3);
  click(q('#spChart .dot'));
  assert.match(text($('spPoint')), /13 of 14 fairways/);
  $('spInclude').checked = true;
  $('spInclude').dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.match(text($('spBody')), /126 holes in 7 rounds/);
});

await t('stats: a merged course is one course, with a page of its own that Back leaves', async () => {
  const rows = qa('#courseBreakdown .course-row');
  assert.equal(rows.length, 2, text($('courseBreakdown')));
  const row = rows.find((r) => /Stats Links/.test(r.textContent));
  assert.match(text(row), /3 rounds/);
  click(q('[data-course-tees]', row));
  click(await until(() => q('[data-course-stats=statslinks]'), 'Your stats here'));
  const page = $('courseDetailBody');
  await until(() => /Stats Links/.test(text(page)) && $('courseDetail').classList.contains('active'), 'the page');
  assert.equal(window.location.hash, '#courses/statslinks/stats');
  assert.match(text(q('.cp-kpis', page)), /90\.0average\+18\.0 to par ?90best ?5rounds/);
  assert.match(text(q('.cp-compare', page)), /36\.0a round here37\.0usually/);
  assert.match(text(q('.cp-compare', page)), /Better here/);
  assert.match(text(q('.cp-ext.hard', page)), /^Hardest1par 3\+3\.0/);
  assert.match(text(q('.cp-ext.easy', page)), /^Easiest2par 5−1\.0/);
  assert.equal(qa('.cp-row[data-cp-hole]', page).length, 18);
  click(q('.cp-row[data-cp-hole="3"]', page));
  assert.match(text(q('.cp-detail', page)), /You miss right more often/);
  q('[data-cp-all]', page).checked = true;
  q('[data-cp-all]', page).dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.match(text(q('.cp-kpis', page)), /60best/);
  window.history.back();
  await until(() => window.location.hash === '#analysis/statistics', 'Statistics again');
});

await t('stats: the row on the Courses page leads there, and a course with no scorecard says what is missing', async () => {
  window.location.hash = '#courses';
  const link = await until(() => q('[data-open-venue=statslinks]'), 'the row');
  assert.match(text(link), /5 rounds · avg 90\.0 · best 90/);
  click(q('[data-open-venue=statsother]'));
  const page = $('courseDetailBody');
  await until(() => /Stats Other/.test(text(page)), 'the page');
  assert.match(text(page), /no scorecard yet/);
  assert.ok(!q('.cp-ext', page));
  click(q('[data-cp-pars]', page));
  await until(() => q('[data-card-form]', page), 'the form for the pars');
  assert.equal(window.location.hash, '#courses/statsother/scorecard');
  window.location.hash = '#courses/nosuchcourse';
  await until(() => /Course not found/.test(text(page)), 'the empty page');
});

/* ---------------------------- games on a live round: g1 scores, g2 is a friend, the others are typed */
const { standing, FORMATS } = await import(new URL('../../js/formats.js', import.meta.url).href);
const lv = await import(new URL('../../js/live.js', import.meta.url).href);
const GPARS = [4, 5, 3, 4, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 4, 5]; // 72
const F = $('formatBody');
const myCard = async (id = cardId) => (await cardsOf('g1')).find((c) => c.id === id);
const flip = (el, on) => { el.checked = on; el.dispatchEvent(new window.Event('change', { bubbles: true })); };
const pickGame = (type) => { tap('[data-live-game]'); click(q(`[data-format="${type}"]`, F)); };
const gameDone = () => { click(q('[data-format-done]', F)); assert.ok(!$('formatOverlay').classList.contains('show'), text($('fpError'))); };
/** Gives every player this score on the hole shown. */
const scoreHole = (scores) => scores.forEach((v, p) => {
  setScore(p, v);
  assert.equal(scoreNow(p), String(v));
});
/** The shots a player gets on the hole shown, as their tab says. */
const shotsHere = (p) => Number(q(`[data-live-cur="${p}"]`, L).getAttribute('aria-label').match(/\+(\d+) shot/)?.[1] || 0);
const board = () => text(q('.hb-game', L));
/** The wolf's pick, also on a hole that is scored already. */
const pickWolf = (value) => {
  if (!q('[data-live-wolf]', L)) tap('[data-live-pick]');
  tap(`[data-live-wolf="${value}"]`);
};
const newCardFrom = async (had) => (await until(async () => (await cardsOf('g1')).find((c) => !had.has(c.id)), 'the card')).id;
const seedRounds = async (uid) => { let ids; await seed(async (db) => (ids = (await getDocs(collection(db, `users/${uid}/rounds`))).docs.map((d) => d.id).sort())); return ids; };
const knownCards = async () => new Set((await cardsOf('g1')).map((c) => c.id));
async function startAt(course) {
  goTo('#live');
  click(await until(() => q(`[data-pick-mine^=${course}]`, L), 'the course'));
  await until(() => q('input[name=lvTee]:checked', L) && q('#lvGame', L), 'the tees');
}

await t('games: a friend\'s handicap is filled in, the shots follow the tees, and only the shots are in the game on the card', async () => {
  await seed(async (db) => {
    const by = { source: 'official', createdBy: 'admin1', createdAt: ts };
    const course = async (id, name, card, tees) => {
      await setDoc(doc(db, 'courses', id), { name, nameLower: name.toLowerCase(), nameTokens: [], ...by, card: { ...card, addedBy: 'admin1', addedByName: 'K', addedAt: ts } });
      for (const [tee, data] of Object.entries(tees)) await setDoc(doc(db, 'courses', id, 'tees', tee), { name: tee[0].toUpperCase() + tee.slice(1), holes: 18, ...by, ...data });
    };
    await course('gamelinks', 'Game Links', { pars: GPARS, strokeIndex: GPARS.map((_, i) => i + 1) }, { white: { men: block(71.2, 128, 72) }, red: { women: block(70, 120, 72) } });
    await course('ninelinks', 'Nine Links', { pars: GPARS.slice(0, 9), strokeIndex: [1, 2, 3, 4, 5, 6, 7, 8, 9] }, { white: { holes: 9, men: block(71, 113, 36) } });
    await setDoc(doc(db, 'users/g1'), { ...base, ratingSet: 'men' });
    await setDoc(doc(db, 'users/g2'), { ...base, ratingSet: 'men' });
    await setDoc(doc(db, 'friendships/g1_g2'), { users: ['g1', 'g2'], requestedBy: 'g1', status: 'accepted', names: {} });
    for (let i = 0; i < 5; i++) await setDoc(doc(db, 'users/g1/rounds/g' + i), { date: `2026-10-0${i + 1}`, courseId: i ? 'gamelinks' : 'ninelinks', teeId: 'white', courseName: i ? 'Game Links' : 'Nine Links', teeName: 'White', holes: 18, ratingSet: 'men', score: 90 + i, par: 72, qualifying: true, notes: '', rating: 71.2, slope: 128, ratingSource: 'official' });
  });
  globalThis.__shared = { g2: { handicap: 12.4, mode: 'differential' } };
  await swap('g1', 'Gus', [{ id: 'g1_g2', uid: 'g2', name: 'Ann', status: 'friend' }]);
  await startAt('gamelinks');
  assert.match(text($('lvGame')), /^Just score$/);
  tap('[data-live-add]');
  click(q('#playerBody [data-pick-friend=g2]'));
  addNamed('Dave <b>');
  addNamed('Sam');
  click(q('#playerBody [data-pick-done]'));
  select(q('[data-live-tee="1"]', L), 'red');
  q('[data-live-tee="1"]', L).dispatchEvent(new window.Event('input', { bubbles: true }));
  pickGame('match');
  assert.equal(qa('[data-format-side]', F).length, 4);
  assert.ok(q('.fp-others [data-format=nines]', F).disabled);
  flip(q('[data-format-switch]', F), true);
  const out = () => qa('[data-format-out]', F).map(text);
  await until(() => $('fpHandicap1').value === '12.4', 'the handicap of the friend');
  assert.ok(Number($('fpHandicap0').value) > 0, 'your own handicap');
  click(q('[data-format-done]', F));
  assert.match(text($('fpError')), /Dave <b> and Sam/);
  type($('fpHandicap2'), '18');
  type($('fpHandicap3'), '+2'); // two below 0, as golfers write it
  const mine = Math.round(Number($('fpHandicap0').value) * 128 / 113 + 71.2 - 72);
  // 12.4 x 128/113 - 0.8 = 13; on the red tees, with only a women's rating, 18 x 120/113 - 2 = 17; -2 gives 3 back
  assert.deepEqual(out(), [String(mine), '13', '17', '-3']);
  gameDone();
  assert.match(text($('lvGame')), /Matchplay.*Gus and Ann v Dave <b> and Sam/);
  assert.ok(!q('#lvGame b', L), 'names are text');
  const had = await knownCards();
  tap('[data-live-start]');
  cardId = await newCardFrom(had);
  const { format } = await myCard();
  assert.deepEqual(format, { type: 'match', sides: [0, 0, 1, 1], shots: [mine, 13, 17, -3] });
  const { players } = await myCard();
  assert.deepEqual(players.slice(1).map((x) => [x.handicap, x.mode]), [[12.4, 'differential'], [18, 'differential'], [-2, 'differential']], 'what everybody had at the start');
  assert.ok(!JSON.stringify(await myCard()).includes('g2'), 'no account of anybody else');
  // against each other: Sam plays with none, Dave gets 20, so two on the first hole
  assert.deepEqual([2, 3].map(shotsHere), [2, 0]);
});

await t('games: the line follows the scores, a missing hole stops it, and an early hole can be corrected', async () => {
  const sides = [[4, 5, 6, 4], [5, 5, 5, 5], [3, 4, 5, 3], [4, 4, 4, 6], [4, 4, 7, 6], [4, 5, 6, 5]];
  const line = board;
  for (const [i, scores] of sides.entries()) {
    if (i !== 2) scoreHole(scores);
    if (i < 5) tap('[data-live-step="1"]');
  }
  assert.match(line(), /16 to play/, 'it stops at the hole without scores');
  click(q('.lv-missing [data-live-go="3"]', L));
  scoreHole(sides[2]);
  assert.match(line(), /12 to play/);
  await until(async () => (await myCard()).strokes[0] !== null, 'the copy');
  tap('[data-live-card]');
  assert.match(text(q('.gs-holes', L)), /1 up|Level/);
  assert.equal(window.location.hash, '#live/card');
  const card = lv.readCard(await myCard());
  assert.equal(card.format.type, 'match');
  tap('.card-wide [data-live-hole="0"] button');
  scoreHole([9, 9, 6, 4]);
  const corrected = line();
  assert.match(corrected, /12 to play/);
  scoreHole([4, 5, 6, 4]);
  assert.notEqual(line(), corrected);
});

await t('games: changing to wolf after six holes asks for the picks, and one that was forgotten is pointed out', async () => {
  tap('[data-live-card]');
  tap('.gm-panel [data-live-game]');
  assert.deepEqual([1, 2, 3].map((p) => $('fpHandicap' + p).value), ['12.4', '18', '-2'], 'the handicaps from the start');
  click(q('[data-format=wolf]', F));
  gameDone();
  assert.match(text(q('.gm-panel', L)), /pick is missing on 1, 2, 3, 4, 5, 6/);
  await until(async () => (await myCard()).format.type === 'wolf', 'the others to see it');
  // Undo of a change does not take a pick made since along
  tap('.gm-panel [data-live-game]');
  click(q('[data-format-shots="1"][data-by="1"]', F));
  gameDone();
  click(q('.gm-panel [data-live-go="1"]', L));
  pickWolf('2');
  click(q('#toast button'));
  assert.match(board(), /Gus and Dave <b> together/, 'the pick stays');
  pickWolf('3');
  tap('[data-live-card]');
  const { shots } = (await myCard()).format;
  assert.equal(shots.length, 4, 'the shots stay');
  assert.match(text(q('.gm-panel', L)), /pick is missing on 2, 3, 4, 5, 6/);
  tap('.gs-line[data-live-hole="0"]');
  tap('[data-live-pick]');
  assert.match(text(q('.hb-pick', L)), /Gus is the wolf/);
  assert.ok(!q('[data-live-wolf="0"]', L), 'the wolf is no partner');
  for (const pick of ['1', 'x', '0']) {
    pickWolf(pick);
    tap('[data-live-step="1"]');
  }
  tap('[data-live-step="1"]'); // hole 4 is forgotten
  pickWolf('xx');
  assert.match(board(), /Gus went blind/);
  assert.match(text(q('.gm-wait', L)), /Wolf needs a pick on hole 4/);
  tap('.gm-wait');
  assert.equal(holeTitle(), 'Hole 4');
  assert.match(text(q('.gh-result', L)), /Mark the wolf’s pick/);
  pickWolf('x');
  assert.match(board(), /Sam plays alone/);
  pickWolf('1');
  assert.match(board(), /Sam and Ann together/);
  tap('[data-live-clear]');
  assert.equal(q('[data-live-wolf="1"]', L).getAttribute('aria-pressed'), 'false', 'the wolf is asked again');
  click(q('#toast button'));
  assert.match(board(), /Sam and Ann together/, 'Undo brings the pick back');
  snap('game-wolf');
  for (let i = 4; i < 18; i++) {
    tap('[data-live-step="1"]');
    pickWolf('x');
    if (i < 6) continue; // scored before
    scoreHole([4, 5, 4, 5]);
  }
});

await t('games: removing it leaves the scores, and Undo brings it back', async () => {
  tap('[data-live-card]');
  const { strokes } = await myCard();
  pickGame('');
  gameDone();
  assert.ok(!q('.gm-panel', L) && q('.gm-add', L));
  await until(async () => !('format' in (await myCard())), 'the card without a game');
  assert.deepEqual((await myCard()).strokes.slice(0, 6), strokes.slice(0, 6));
  click(q('#toast button'));
  assert.match(text(q('.gm-panel', L)), /Wolf/);
  await until(async () => (await myCard()).format?.marks?.[3] === '1', 'the game with its picks');
});

let said = '';
await t('games: another phone carries on with the game', async () => {
  const before = (await myCard()).format;
  await seed(async (db) => { const { id, ...data } = await myCard(); await setDoc(doc(db, 'scorecards', id), { ...data, turn: 2, device: 'other-phone' }); });
  await until(() => /moved to another phone/.test(text(L)), 'being told');
  tap('[data-live-continue]');
  click(await until(() => q('.dlg [data-dlg=ok]'), 'the question'));
  await until(async () => (await myCard()).turn === 3, 'taking it back');
  assert.deepEqual((await myCard()).format, before);
});

await t('games: the finish page has the result, and the round is what it would be without a game', async () => {
  tap('[data-live-card]');
  tap('[data-live-finish]');
  const result = text(q('.gm-result', L));
  assert.match(result, /Wolf.*(won|tied) with \d+ points/);
  tap('[data-live-done]');
  await until(async () => (await myCard()).status === 'finished', 'the finished card');
  const { id, ...data } = await myCard();
  const card = lv.readCard(data);
  const round = await until(async () => (await getDoc(doc(globalThis.__db, 'users/g1/rounds/sc-' + cardId))).data(), 'the round');
  const rating = { rating: 71.2, slope: 128, source: 'official' };
  const plain = (c) => { const { id: _, ...rest } = lv.playerRound(cardId, c, 0, { ratingSet: 'men', rating }); return rest; };
  assert.deepEqual(plain(card), plain(lv.setFormat(card, null)));
  for (const [key, value] of Object.entries(plain(card))) assert.deepEqual(round[key], value, key);
  assert.ok(!('format' in round) && !JSON.stringify(round).includes('shots'));
  const now = standing(card);
  assert.ok(result.includes(now.result) && now.done);
  said = await until(() => q('.gm-panel', S) && text(q('.gm-said', S)), 'the panel');
  assert.equal(said, now.result);
  assert.ok(!q('.gm-panel [data-live-game]', S), 'it is changed while correcting');
  goTo('#scorecards');
  assert.match(text(q('.card-list', S)), /18 holes · Wolf · Gus/);
});

await t('games: the friend sees the same standing, and the handicaps from the start', async () => {
  await swap('g2', 'Ann');
  goTo('#scorecards');
  click(await until(() => q('[data-join=accept]'), 'the invite'));
  await until(() => q('.gm-panel', S), 'the card');
  assert.equal(text(q('.gm-said', S)), said);
  assert.ok(!q('[data-live-game]', S) && !q('.gm-panel b b', S));
  assert.match(text(S), /Ann.*Handicap 12\.4/);
});

await t('games: correcting a score works the game out again, and the game can be changed there', async () => {
  await swap('g1', 'Gus');
  goTo('#scorecards/' + cardId);
  click(await until(() => q('[data-live-correct]', S), 'Correct scores'));
  pickGame('skins');
  gameDone();
  tap('[data-live-close]');
  click(await until(() => q('.dlg [data-dlg=cancel]'), 'the warning about leaving'));
  tap('.card-wide [data-live-hole="17"] button');
  scoreHole([1, 5, 5, 5]);
  tap('[data-live-finish]');
  assert.match(text(q('.gm-result', L)), /Skins/);
  tap('[data-live-done]');
  await until(async () => (await myCard()).format.type === 'skins', 'the correction');
  const { id, ...data } = await myCard();
  assert.equal(text(q('.gm-said', S)), standing(lv.readCard(data)).result);
  assert.ok(!('marks' in data.format));
  assert.equal(data.strokes[17], 1);
});

await t('games: three players at a nine-hole course, whose stroke indexes and ratings are for nine', async () => {
  await startAt('ninelinks');
  addNamed('Bea');
  addNamed('Cat');
  click(q('#playerBody [data-pick-done]'));
  pickGame('nines');
  flip(q('[data-format-switch]', F), true);
  type($('fpHandicap0'), '0');
  type($('fpHandicap1'), '5');
  type($('fpHandicap2'), '19');
  // a rating of 71 against twice par 36 is one less than the handicap on a slope of 113
  assert.deepEqual(qa('[data-format-out]', F).map(text), ['-1', '4', '18']);
  gameDone();
  const had = await knownCards();
  tap('[data-live-start]');
  const id = await newCardFrom(had);
  assert.deepEqual((await myCard(id)).format, { type: 'nines', shots: [-1, 4, 18], nineIndex: true });
  // Bea gets 5: indexes 1, 2 and 3 of nine count as 1, 3 and 5. Cat gets 19: one everywhere, and a second on the first
  const dots = [];
  for (let i = 0; i < 9; i++) {
    dots.push([0, 1, 2].map(shotsHere).join(''));
    scoreHole([4, 5, 6]);
    if (i < 8) tap('[data-live-step="1"]');
  }
  assert.deepEqual(dots, ['012', '011', '011', ...Array(6).fill('001')]);
  // 4 4 4, then 4 4 5 twice, then 4 5 5 six times
  tap('[data-live-finish]');
  assert.match(text(q('.gm-result', L)), /Nines ?Gus won with 41 points/);
  tap('[data-live-card]');
  tap('[data-live-game]');
  assert.ok(q('.fp-others [data-format=nassau]', F).disabled);
  click(q('[data-close=formatOverlay]'));
  tap('[data-live-finish]');
  tap('[data-live-discard]');
  click(await until(() => q('.dlg [data-dlg=ok]'), 'the question'));
  await until(async () => !(await myCard(id)), 'the card to go');
});

await t('games: Help has every game, and opens its full rules', async () => {
  for (const { type } of FORMATS) assert.ok(q(`#helpGames [data-game-rules="${type}"]`), type);
  click(q('#helpGames [data-game-rules="wolf"]'));
  assert.equal(text($('guideTitle')), 'Wolf');
  click(q('[data-close=guideOverlay]'));
  assert.ok(!$('guideOverlay').classList.contains('show'));
});

await t('games: a game that no longer fits goes back to Just score, and a card with a broken one is just a card', async () => {
  await startAt('gamelinks');
  // the rules open over the window to choose a game, and closing them leaves that as it was
  tap('[data-live-game]');
  const info = q('[data-game-rules="skins"]', F);
  info.focus();
  click(info);
  const guide = $('guideOverlay');
  assert.ok(guide.classList.contains('show') && $('formatOverlay').classList.contains('show'));
  assert.equal(text($('guideTitle')), 'Skins');
  assert.ok(q('table', $('guideBody')));
  window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.ok(!guide.classList.contains('show') && $('formatOverlay').classList.contains('show'), 'the window under it stays');
  assert.equal(window.document.body.style.overflow, 'hidden');
  assert.equal(window.document.activeElement, info);
  click(q('[data-close=formatOverlay]'));
  assert.equal(window.document.body.style.overflow, '');
  addNamed('Bea');
  click(q('#playerBody [data-pick-done]'));
  pickGame('nassau');
  gameDone();
  tap('[data-live-first="10"]');
  assert.match(text($('lvGame')), /Just score.*Nassau needs 2 or 4 players, 18 holes/);
  tap('[data-live-holes="18"]');
  pickGame('match');
  gameDone();
  tap('[data-live-drop="0"]');
  assert.match(text($('lvGame')), /Matchplay needs 2 or 4 players/);
  addNamed('Bea');
  click(q('#playerBody [data-pick-done]'));
  assert.equal(text($('lvGame')), 'Just score', 'the reason goes once it is no longer true');
  tap('[data-live-cancel]');
  await seed(async (db) => { const { id, ...data } = await myCard(); await setDoc(doc(db, 'scorecards/broken'), { ...data, format: { type: 'wolf', marks: 'x', shots: ['<img>'] } }); });
  goTo('#scorecards/broken');
  await until(() => q('.full-card', S), 'the card');
  assert.ok(!q('.gm-panel', S));
  assert.equal(FORMATS.length, 15);
});

/* ---- the help for a game on the hole screen (js/game-helper-view.js) */
const folded = () => text($('ghMore'));
const paid = () => text(q('.gh-result', L));
/** The choices of the wolf, in the order they are offered. */
const choices = () => qa('[data-live-wolf]', L).map((x) => x.dataset.liveWolf).join(' ');
const helper = () => q('[data-live-helper]', L);
const gameSaid = () => text($('gameSaid'));
const startWith = async (course, names, game, set = () => {}) => {
  await startAt(course);
  for (const name of names) addNamed(name);
  click(q('#playerBody [data-pick-done]'));
  pickGame(game);
  set();
  gameDone();
};
const started = async () => {
  const had = await knownCards();
  tap('[data-live-start]');
  const id = await newCardFrom(had);
  await until(() => q('.lv-hole', L), 'the first hole');
  return id;
};
const discardRound = async (id) => {
  tap('[data-live-card]');
  tap('[data-live-finish]');
  tap('[data-live-discard]');
  click(await until(() => q('.dlg [data-dlg=ok]'), 'the question'));
  await until(async () => !(await myCard(id)), 'the card to go');
};

let helped = '';
await t('games: the hole says what it is worth, and what it paid once everybody has a score', async () => {
  await swap('g1', 'Gus', [{ id: 'g1_g2', uid: 'g2', name: 'Ann', status: 'friend' }]);
  await startWith('gamelinks', ['Bea', 'Cat'], 'skins');
  helped = await started();
  assert.match(board(), /1 skin on this hole/);
  assert.equal(paid(), '');
  setScore(0, 4);
  setScore(1, 4);
  assert.match(text(q('[data-live-score="2:4"]', L)), /Tie/, 'the buttons of the last player say what a score does');
  setScore(2, 5);
  assert.match(paid(), /Tied, so the next hole is worth 2 skins/);
  assert.ok(!q('.hb-sc', L), 'the result takes the place of the buttons');
  tap('[data-live-fix="2"]');
  assert.ok(q('[data-live-score="2:5"][aria-pressed=true]', L) && !paid(), 'a line opens the player again');
  tap('[data-live-result]');
  assert.match(paid(), /Tied/);
  tap('[data-live-step="1"]');
  assert.match(board(), /2 skins on this hole/);
  assert.match(folded(), /Hole 1: Tied/);
});

await t('games: the help is folded until it is asked for, and stays as it was on the next hole and after opening the round again', async () => {
  assert.equal(helper().getAttribute('aria-expanded'), 'false');
  assert.ok($('ghMore').hidden);
  tap('[data-live-helper]');
  assert.equal(helper().getAttribute('aria-expanded'), 'true');
  assert.ok(!$('ghMore').hidden);
  assert.equal(window.document.activeElement, helper(), 'the focus stays on it');
  tap('[data-live-step="1"]');
  assert.equal(helper().getAttribute('aria-expanded'), 'true');
  tap('[data-live-close]');
  goTo('#live');
  await until(() => helper(), 'the hole again');
  assert.equal(helper().getAttribute('aria-expanded'), 'true');
  tap('[data-live-helper]');
  assert.equal(helper().getAttribute('aria-expanded'), 'false');
});

await t('games: the wolf is asked in the order of the tee, or later, and the hole is explained', async () => {
  tap('[data-live-card]');
  tap('.gm-add [data-live-game], .gm-panel [data-live-game]');
  click(q('[data-format=wolf]', F));
  gameDone();
  click(q('.gm-panel [data-live-go="1"]', L));
  pickWolf('x');
  tap('[data-live-step="1"]');
  assert.equal(choices(), 'xx 2 0 x', 'blind, then Cat, Gus, then alone');
  assert.ok(!q('.hb-sc', L), 'the scores come after the pick');
  scoreHole([4, 5, 5]);
  assert.match(paid(), /Mark the wolf’s pick to see what this hole pays/);
  pickWolf('x');
  assert.match(paid(), /Bea loses alone, 1 point each to the others/);
  pickWolf('xx');
  assert.match(paid(), /Bea loses blind, 2 points each to the others/);
  pickWolf('x');
});

await t('games: a tap that completes the hole is read out once, a moment later', async () => {
  tap('[data-live-step="1"]');
  tap('[data-live-wolf="x"]');
  scoreHole([5, 6]);
  assert.equal(gameSaid(), '');
  const heard = [];
  const ear = new window.MutationObserver(() => gameSaid() && heard.push(gameSaid()));
  ear.observe($('gameSaid'), { childList: true, characterData: true, subtree: true });
  setScore(2, 4);
  await sleep(1200);
  ear.disconnect();
  assert.equal(heard.length, 1, heard.join(' | '));
  assert.match(heard[0], /Cat beats both alone, 4 points\. Cat \d+ beats/);
  tap('[data-live-step="1"]');
  assert.equal(gameSaid(), '');
});

await t('games: Everyone, chosen in Settings, has all players in one list, and goes on to the putts', async () => {
  goTo('#settings');
  click(q('[data-entry-style=all]'));
  assert.equal(q('[data-entry-style=all]').getAttribute('aria-pressed'), 'true');
  goTo('#live');
  await until(() => q('[data-live-later]', L), 'the hole again');
  tap('[data-live-wolf="xx"]');
  assert.ok(!q('[data-live-cur]', L));
  for (const [p, v] of [[0, 4], [1, 5], [2, 9]]) {
    if (v > 7) tap(`[data-live-more="${p}"]`);
    tap(`[data-live-score="${p}:${v}"]`);
  }
  assert.equal(q('[data-live-part=putts]', L).getAttribute('aria-pressed'), 'true');
  tap('[data-live-more-putts="2"]');
  tap('[data-live-putts="2:7"]');
  tap('[data-live-result]');
  assert.match(paid(), /Gus beats both blind, 8 points/);
  assert.match(text(q('[data-live-fix="2"]', L)), /7 putts/);
  goTo('#settings');
  click(q('[data-entry-style=one]'));
  goTo('#live');
  await until(() => q('.lv-hole', L), 'the hole again');
  tap('[data-live-clear]');
});

await t('games: a round without a game has no help, and taking the game off takes the help along', async () => {
  tap('[data-live-card]');
  pickGame('');
  gameDone();
  tap('.flow-foot [data-live-go]');
  assert.ok(!q('.hb-game', L) && !helper() && !q('[data-live-wolf]', L));
  await discardRound(helped);
});

await t('games: typing a stroke index brings both cards up to date, and the field keeps the focus', async () => {
  await seed((db) => setDoc(doc(db, 'courses/barelinks'), { name: 'Bare Links', nameLower: 'bare links', nameTokens: [], source: 'official', createdBy: 'admin1', createdAt: ts, card: { pars: GPARS, addedBy: 'admin1', addedByName: 'K', addedAt: ts } }));
  await seed((db) => setDoc(doc(db, 'courses/barelinks/tees/white'), { name: 'White', holes: 18, source: 'official', createdBy: 'admin1', createdAt: ts, men: block(71.2, 128, 72) }));
  await seed((db) => setDoc(doc(db, 'users/g1/rounds/bare'), { date: '2026-10-09', courseId: 'barelinks', teeId: 'white', courseName: 'Bare Links', teeName: 'White', holes: 18, ratingSet: 'men', score: 92, par: 72, qualifying: true, notes: '', rating: 71.2, slope: 128, ratingSource: 'official' }));
  await swap('g1', 'Gus');
  await startWith('barelinks', ['Bea'], 'skins', () => {
    flip(q('[data-format-switch]', F), true);
    type($('fpHandicap0'), '0');
    type($('fpHandicap1'), '30');
  });
  const id = await started();
  scoreHole([4, 4]);
  assert.match(paid(), /Enter the stroke index to see what this hole counts/);
  const field = $('lvIndex');
  field.focus();
  type(field, '1');
  assert.match(paid(), /Bea takes 1 skin.*Net 2 was best/);
  assert.match(folded(), /Shots here: Bea 2\./);
  assert.equal(window.document.activeElement, field);
  assert.equal($('lvIndex'), field);
  await discardRound(id);
});

await t('games: the group can have the wolf tee off first, and it is still so when the round is opened again', async () => {
  await swap('g1', 'Gus');
  await startWith('gamelinks', ['Bea', 'Cat'], 'wolf', () => {
    assert.equal(q('[data-format-wolf=""]', F).getAttribute('aria-pressed'), 'true', 'last, until somebody says otherwise');
    click(q('[data-format-wolf="1"]', F));
    assert.equal(window.document.activeElement, q('[data-format-wolf="1"]', F));
    // it goes with another game, and is there again with wolf
    click(q('[data-format=skins]', F));
    assert.ok(!q('[data-format-wolf]', F));
    click(q('[data-format=wolf]', F));
  });
  assert.match(text($('lvGame')), /The wolf tees off first/);
  const id = await started();
  assert.equal((await myCard(id)).format.wolfFirst, true);
  assert.match(text(q('.hb-pick', L)), /Bea ?Tees off 2nd.*Cat ?3rd/);
  tap('[data-live-close]');
  goTo('#live');
  await until(() => q('.hb-pick', L), 'the hole again');
  assert.match(text(q('.hb-pick', L)), /Bea ?Tees off 2nd.*Cat ?3rd/);
  tap('[data-live-card]');
  tap('.gm-panel [data-live-game]');
  assert.equal(q('[data-format-wolf="1"]', F).getAttribute('aria-pressed'), 'true');
  click(q('[data-format-wolf=""]', F));
  gameDone();
  await until(async () => !('wolfFirst' in (await myCard(id)).format), 'the others to hear of it');
  tap('.flow-foot [data-live-go]');
  assert.match(text(q('.hb-pick', L)), /Bea ?Tees off 1st.*Cat ?2nd/);
  await discardRound(id);
});

await t('games: a group chooses its own points before the start, everybody sees them, and they can change during the round', async () => {
  const P = $('pointsBody');
  const shows = () => qa('[data-points-out]', P).map(text);
  const more = (k, by) => click(q(`[data-points-step="${k}"][data-by="${by}"]`, P));
  const closed = () => !$('pointsOverlay').classList.contains('show');
  await swap('g1', 'Gus');
  await startAt('gamelinks');
  addNamed('Bea');
  addNamed('Cat');
  click(q('#playerBody [data-pick-done]'));
  assert.ok($('lvPoints').hidden, 'nothing to choose without a game');
  tap('[data-live-game]');
  click(q('[data-format=skins]', F));
  assert.ok(!q('[data-format-points]', F), 'skins has no points');
  click(q('[data-format=wolf]', F));
  const button = q('[data-format-points]', F);
  button.focus();
  click(button);
  assert.equal(text($('pointsTitle')), 'Points for Wolf');
  assert.deepEqual(shows(), ['2', '3', '4', '1', '8', '2']);
  more(2, 1);
  // Escape closes only this window, and what was typed in it goes
  window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.ok(closed() && $('formatOverlay').classList.contains('show'));
  assert.equal(window.document.activeElement, button);
  click(button);
  assert.deepEqual(shows(), ['2', '3', '4', '1', '8', '2']);
  more(2, 1);
  more(2, 1);
  for (let n = 0; n < 3; n++) more(3, -1);
  assert.deepEqual(shows(), ['2', '3', '6', '0', '8', '2'], 'never below 0');
  click(q('[data-points-done]', P));
  assert.ok(closed());
  assert.match(text(q('.fp-points', F)), /Custom points: Wolf alone wins 6, The others beat a lone wolf 0 each/);
  // another game starts with its usual points
  click(q('[data-format=nines]', F));
  assert.match(text(q('.fp-points', F)), /The usual points/);
  click(q('[data-format=wolf]', F));
  assert.match(text(q('.fp-points', F)), /The usual points/);
  gameDone();
  // the button on the page itself
  assert.ok(!$('lvPoints').hidden);
  tap('#lvPoints');
  more(4, 1);
  click(q('[data-points-usual]', P));
  assert.deepEqual(shows(), ['2', '3', '4', '1', '8', '2']);
  more(4, 1);
  click(q('[data-points-done]', P));
  assert.match(text($('lvGame')), /Custom points: Blind wolf wins 9/);
  assert.equal(window.document.activeElement, $('lvPoints'));
  const had = await knownCards();
  tap('[data-live-start]');
  const id = await newCardFrom(had);
  assert.equal((await myCard(id)).format.points, '2,3,4,1,9,2');
  await until(() => q('.hb-pick', L), 'the first hole');
  assert.match(text(q('.hb-pick .blind', L)), /Win 9/);
  tap('[data-live-wolf="xx"]');
  scoreHole([3, 4, 5]);
  assert.match(paid(), /9 points/);
  tap('[data-live-card]');
  assert.match(text(q('.gm-panel', L)), /Custom points: Blind wolf wins 9\./);
  click(q('.gm-panel [data-game-rules]', L));
  assert.match(text($('guideBody')), /Points in this round/);
  click(q('[data-close=guideOverlay]'));
  // changed during the round: the hole is worked out again, and the pick stays
  tap('.gm-panel [data-live-game]');
  assert.match(text(q('.fp-points', F)), /Blind wolf wins 9/);
  click(q('[data-format-points]', F));
  more(4, 1);
  click(q('[data-points-done]', P));
  gameDone();
  await until(async () => (await myCard(id)).format.points === '2,3,4,1,10,2', 'the new points');
  assert.equal((await myCard(id)).format.marks[0], 'xx');
  assert.match(text(q('.gm-panel', L)), /leads by 10 points/);
  tap('.gm-panel [data-live-game]');
  click(q('[data-format-points]', F));
  click(q('[data-points-usual]', P));
  click(q('[data-points-done]', P));
  gameDone();
  await until(async () => !('points' in (await myCard(id)).format), 'the usual points');
  tap('.flow-foot [data-live-go]');
  await discardRound(id);
});

let friendly = '';
await t('games: a scramble has one score for four players and whose shots it was, and is nobody\'s round', async () => {
  await startAt('ninelinks');
  ['Bea', 'Cat', 'Dan'].forEach(addNamed);
  click(q('#playerBody [data-pick-done]'));
  pickGame('scramble');
  assert.match(text(F), /not added to your rounds/);
  gameDone();
  assert.match(text($('lvGame')), /Scramble.*One team against the course/);
  const had = await knownCards();
  tap('[data-live-start]');
  const id = await newCardFrom(had);
  assert.deepEqual((await myCard(id)).format, { type: 'scramble', marks: Array(9).fill(''), nineIndex: true });
  const enter = (v) => { if (!q(`[data-live-score="0:${v}"]`, L)) tap('[data-live-more="0"]'); tap(`[data-live-score="0:${v}"]`); };
  const by = (...who) => who.forEach((p) => tap(`[data-live-by="${p}"]`));
  enter(4);
  assert.match(text(q('.sb-tell h3', L)), /Whose tee shot\?/);
  by(2, 0, '-', 3);
  assert.match(paid(), /Par.*Team score/);
  assert.deepEqual(qa('.hb-res [data-live-shot]', L).map((x) => x.getAttribute('aria-label')), ['Tee shot, Cat', 'Shot 2, Gus', 'Shot 3, not told', 'Holed, Dan']);
  tap('.hb-res [data-live-shot="1"]');
  by(1); // a correction asks for nothing else
  assert.ok(paid());
  tap('[data-live-step="1"]');
  assert.match(board(), /Level par after 1 hole.*Tee shots used: Gus 0, Bea 0, Cat 1, Dan 0/);
  enter(4); // one under
  tap('[data-live-skip]');
  assert.match(paid(), /Birdie/);
  // once a score is in, there is no way out of a scramble
  tap('[data-live-card]');
  tap('[data-live-game]');
  assert.match(text(F), /this round stays a scramble/);
  assert.deepEqual(qa('[data-format]', F).map((x) => x.dataset.format), ['scramble']);
  click(q('[data-close=formatOverlay]'));
  tap('.card-tall [data-live-hole="2"] button');
  for (let i = 2; i < 9; i++) {
    enter(GPARS[i]);
    by(0);
    if (i < 8) tap('[data-live-step="1"]'); // the way on is there while shots are not told
  }
  tap('[data-live-finish]');
  assert.match(text(q('.gm-result', L)), /1 under par/);
  assert.match(text(L), /A scramble is a team score, so it is not added to your rounds/);
  assert.ok(!q('[data-live-save]', L));
  const before = await seedRounds('g1');
  tap('[data-live-done]');
  await until(async () => (await myCard(id)).status === 'finished', 'the finished card');
  const card = lv.readCard(await myCard(id));
  assert.deepEqual(card.players.map((x) => x.strokes), Array(4).fill([4, 4, 3, 4, 4, 4, 3, 5, 4]));
  assert.deepEqual(card.players.map((x) => x.save), Array(4).fill('none'));
  assert.deepEqual(card.format.marks.slice(0, 3), ['21-3', '', '0--']);
  assert.deepEqual(await seedRounds('g1'), before, 'no round is added');
  await until(() => q('.gt-stats', S), 'its stats');
  assert.match(text(q('.gt-stats', S)), /Whose shots you used/);
  await seed((db) => deleteDoc(doc(db, 'scorecards', id)));
});

await t('games: a friend who follows sees the last hole and why, until the round is finished', async () => {
  await swap('g1', 'Gus', [{ id: 'g1_g2', uid: 'g2', name: 'Ann', status: 'friend' }]);
  await startAt('gamelinks');
  tap('[data-live-add]');
  click(q('#playerBody [data-pick-friend=g2]'));
  click(q('#playerBody [data-pick-done]'));
  pickGame('match');
  gameDone();
  friendly = await started();
  for (const scores of [[4, 5], [5, 5], [3, 4]]) {
    scoreHole(scores);
    tap('[data-live-step="1"]');
  }
  await until(async () => (await myCard(friendly)).strokes.filter((v) => v !== null).length >= 6, 'the copy');
  await swap('g2', 'Ann');
  goTo('#scorecards');
  click(await until(() => q('[data-join=accept]'), 'the invite'));
  await until(() => q('.gm-panel .gh-result', S), 'the last hole');
  assert.match(text(q('.gm-panel .gh-result', S)), /^Hole 3: Gus wins the hole ?Gus 3 beats Ann 4\.$/);
  assert.ok(!q('[data-live-hole]', S), 'nothing to open');
  await swap('g1', 'Gus', [{ id: 'g1_g2', uid: 'g2', name: 'Ann', status: 'friend' }]);
  goTo('#live');
  await until(() => q('.lv-hole', L), 'the round');
  tap('[data-live-card]');
  tap('[data-live-finish]');
  tap('[data-live-done]');
  await until(async () => (await myCard(friendly)).status === 'finished', 'the finished card');
  await swap('g2', 'Ann');
  goTo('#scorecards/' + friendly);
  await until(() => q('.gm-panel', S) && /Gus/.test(text(q('.gm-said', S))), 'the finished card');
  assert.ok(!q('.gh-result', S));
});

await t('games: while correcting there is what each hole paid', async () => {
  await swap('g1', 'Gus');
  goTo('#scorecards/' + friendly);
  click(await until(() => q('[data-live-correct]', S), 'Correct scores'));
  tap('.card-wide [data-live-hole="0"] button');
  assert.match(paid(), /Gus wins the hole/);
  tap('[data-live-close]');
  await until(() => q('.gm-panel', S), 'the card again');
});

/* ------------------- joining before the start: l1 scores, l2 is a friend, l3 and l4 are not */
const lobbyOf = async (code) => { let d; await seed(async (db) => (d = (await getDoc(doc(db, 'lobbies', code))).data())); return d; };
const waitsAt = async (code, uid) => { let d; await seed(async (db) => (d = (await getDoc(doc(db, 'lobbies', code, 'people', uid))).data())); return d; };
const joinsAt = (code, uid, me) => seed((db) => setDoc(doc(db, 'lobbies', code, 'people', uid), { as: '', look: false, ...me }));
const PAL = [{ id: 'l1_l2', uid: 'l2', name: 'Fay', status: 'friend' }];
const labels = () => qa('.lv-group li', L).map(text);
let early = '';

await t('joining: before the start: Invite players gives a code, and who joins gets a row with their handicap', async () => {
  await seed(async (db) => {
    for (const u of ['l1', 'l2', 'l3', 'l4']) await setDoc(doc(db, 'users', u), { ...base, ratingSet: 'men' });
    await setDoc(doc(db, 'courses/earlylinks'), { name: 'Early Links', nameLower: 'early links', nameTokens: [], source: 'official', createdBy: 'admin1', createdAt: ts, card: { pars: GPARS, strokeIndex: GPARS.map((_, i) => i + 1), addedBy: 'admin1', addedByName: 'K', addedAt: ts } });
    await setDoc(doc(db, 'courses/earlylinks/tees/white'), { name: 'White', holes: 18, source: 'official', createdBy: 'admin1', createdAt: ts, men: block(71.2, 128, 72) });
    await setDoc(doc(db, 'friendships/l1_l2'), { users: ['l1', 'l2'], requestedBy: 'l1', status: 'accepted', names: {} });
    for (const u of ['l1', 'l2']) for (let i = 0; i < 5; i++) await setDoc(doc(db, `users/${u}/rounds/r${i}`), { date: `2026-10-0${i + 1}`, courseId: 'earlylinks', teeId: 'white', courseName: 'Early Links', teeName: 'White', holes: 18, ratingSet: 'men', score: 90 + i, par: 72, qualifying: true, notes: '', rating: 71.2, slope: 128, ratingSource: 'official' });
  });
  await swap('l1', 'Lou', PAL);
  await startAt('earlylinks');
  addNamed('Max');
  click(q('#playerBody [data-pick-done]'));
  pickGame('match');
  gameDone();
  tap('[data-live-invite]');
  early = text(await until(() => q('.jn-ticket b', L), 'the code')).replace(' ', '');
  assert.match(early, /^[A-Z0-9]{8}$/);
  const lobby = await lobbyOf(early);
  assert.deepEqual([lobby.ownerName, lobby.courseName, lobby.players, lobby.open, lobby.room], ['Lou', 'Early Links', ['Lou', 'Max'], ['Max'], true]);
  await joinsAt(early, 'l3', { name: 'Maximus', as: 'Max', handicap: 20.1, mode: 'differential' });
  await until(() => /Maximus.*Joined/.test(labels()[1]), 'Max to be Maximus');
  assert.match(text($('lvGame')), /^Matchplay/);
  await joinsAt(early, 'l2', { name: 'Fay', handicap: 12.4, mode: 'differential' });
  await joinsAt(early, 'l4', { name: 'Zoe', look: true });
  await until(() => /Fay.*Joined/.test(labels()[2]), 'Fay');
  assert.ok(!labels().some((x) => /Zoe/.test(x)), 'who only looks has no row');
  assert.match(text($('lvGame')), /Just score.*Matchplay needs 2 or 4 players/, 'somebody who joins can end the game, and it says why');
  await until(async () => (await lobbyOf(early)).players.length === 3, 'the others to hear of it');
  assert.deepEqual([(await lobbyOf(early)).players, (await lobbyOf(early)).open], [['Lou', 'Maximus', 'Fay'], []]);
  pickGame('skins');
  flip(q('[data-format-switch]', F), true);
  assert.deepEqual([1, 2].map((p) => $('fpHandicap' + p).value), ['20.1', '12.4']);
  type($('fpHandicap1'), '18');
  gameDone();
  snap('lobby-start');
});

await t('joining: before the start: the page and its invite are still there after a restart, and it is no round yet', async () => {
  await sleep(300);
  await swap('l1', 'Lou', PAL);
  assert.equal(text($('liveHome')), '', 'Home has nothing to continue');
  goTo('#scorecards');
  await until(() => $('jnCode'), 'the scorecards');
  assert.ok(!/Early Links/.test(text(S)));
  assert.equal((await cardsOf('l1')).length, 0);
  goTo('#live');
  await until(() => /Maximus.*Joined/.test(labels()[1] || ''), 'the players');
  assert.equal(text(q('.jn-ticket b', L)).replace(' ', ''), early);
  assert.match(text($('lvGame')), /Skins/);
  tap('[data-live-cancel]');
  assert.match(text($('toast')), /invite stays open today/);
  goTo('#live');
  assert.match(labels()[2], /Fay.*Joined/);
});

await t('joining: before the start: Start puts everybody on the card with their handicap, and the code goes on working', async () => {
  tap('[data-live-start]');
  assert.equal(holeTitle(), 'Hole 1', text(q('.rs-error', L)));
  const card = await until(async () => (await cardsOf('l1'))[0], 'the card');
  cardId = card.id;
  assert.deepEqual(card.players.slice(1).map((p) => [p.name, p.handicap]), [['Maximus', 18], ['Fay', 12.4]]);
  assert.ok(card.players[0].handicap > 0, 'and of who scores');
  assert.ok(!('uid' in card.players[1]) && !/l2|l3|handicap|Fay/.test(JSON.stringify(card.format)));
  await until(async () => !(await lobbyOf(early)) && !(await waitsAt(early, 'l3')) && !(await waitsAt(early, 'l4')), 'the invite to end');
  assert.equal(await codeNow(), early);
  assert.deepEqual([(await entryOf('l3')).player, (await entryOf('l3')).joined, (await entryOf('l2')).player, await entryOf('l4')], [1, false, 2, undefined]);
  await swap('l3', 'Maximus');
  goTo('#join/' + early);
  await until(() => window.location.hash === '#scorecards/' + cardId, 'the card to open without a question');
  await until(() => /You are Maximus/.test(text(S)), 'the player');
  assert.match(text(S), /Fay.*Handicap 12\.4/, 'everybody on the card sees the handicaps');
  await until(async () => (await entryOf('l3')).joined, 'joining');
});

const LOBBY = { ownerUid: 'l1', ownerName: 'Lou', courseName: 'Early Links', date: new Date().toLocaleDateString('en-CA'), players: ['Lou', 'Max', 'Ben'], open: ['Max', 'Ben'], room: true };
const setsUp = (code, extra = {}) => seed((db) => setDoc(doc(db, 'lobbies', code), { ...LOBBY, ...extra }));

await t('joining: before the start: the Join page says the handicap goes on the card, waits, and opens the card', async () => {
  await setsUp('EARLY222');
  await swap('l2', 'Max', []);
  goTo('#join/EARLY222');
  await until(() => q('input[name=jnPlayer]', J), 'the players');
  assert.deepEqual(qa('.jn-tile strong', J).map(text), ['Max', 'Ben', 'Max', 'I am not playing']);
  assert.equal(q('input[name=jnPlayer]:checked', J).value, 'as:Max', 'a typed name that is yours');
  await until(() => /Your handicap \(\d+\.\d\) goes on the card/.test(text(J)), 'the handicap');
  snap('lobby-join');
  click(q('[data-join=wait]', J));
  await until(() => /Waiting for Lou to start/.test(text(J)), 'waiting');
  const me = await waitsAt('EARLY222', 'l2');
  assert.deepEqual([me.name, me.as, me.look, me.handicap > 0], ['Max', 'Max', false, true]);
  snap('lobby-wait');
  // the scorer's phone starts the round
  await seed(async (db) => {
    const { id, ...data } = (await cardsOf('l1'))[0];
    await setDoc(doc(db, 'scorecards/early2'), { ...data });
    await setDoc(doc(db, 'scorecardCodes/EARLY222'), { cardId: 'early2', ownerUid: 'l1', ownerName: 'Lou', courseName: 'Early Links', date: LOBBY.date, players: data.players.map((p) => p.name) });
    await setDoc(doc(db, 'scorecards/early2/claimed/2'), { uid: 'l2' });
    await setDoc(doc(db, 'users/l2/scorecards/early2'), { ownerUid: 'l1', ownerName: 'Lou', courseName: 'Early Links', date: LOBBY.date, player: 2, joined: false, code: 'EARLY222' });
    await deleteDoc(doc(db, 'lobbies/EARLY222/people/l2'));
    await deleteDoc(doc(db, 'lobbies/EARLY222'));
  });
  await until(() => window.location.hash === '#scorecards/early2', 'the card');
  await until(async () => (await entryOf('l2', 'early2')).joined, 'joining');
});

await t('joining: before the start: no handicap, every place taken, taken off, and a round that never starts', async () => {
  await setsUp('EARLY333', { players: ['Lou', 'A', 'B', 'C'], open: [], room: false });
  await swap('l4', 'Zoe');
  goTo('#join/early333');
  await until(() => /Every place is taken/.test(text(J)), 'being told');
  assert.deepEqual(qa('.jn-tile strong', J).map(text), ['I am not playing']);
  await setsUp('EARLY333', { players: ['Lou', 'A'], open: ['A'] });
  await until(() => qa('.jn-tile', J).length === 3, 'a place that came free');
  choose(q('input[name=jnPlayer][value=new]', J));
  assert.ok(!/Your handicap/.test(text(J)), 'nothing is said or asked without one');
  click(q('[data-join=wait]', J));
  await until(() => /Waiting for Lou/.test(text(J)), 'waiting');
  assert.ok(!('handicap' in (await waitsAt('EARLY333', 'l4'))));
  await seed((db) => deleteDoc(doc(db, 'lobbies/EARLY333/people/l4')));
  await until(() => /Lou took you off the list/.test(text(J)), 'being told');
  choose(q('input[name=jnPlayer][value=look]', J));
  click(q('[data-join=wait]', J));
  await until(() => /You joined to look\. Waiting/.test(text(J)), 'waiting to look');
  await seed(async (db) => {
    await deleteDoc(doc(db, 'lobbies/EARLY333/people/l4'));
    await deleteDoc(doc(db, 'lobbies/EARLY333'));
  });
  await until(() => /This round did not start/.test(text(J)), 'the end of it');
});

await t('joining: before the start: Cancel invite keeps the names, and the start is what it always was', async () => {
  await swap('l1', 'Lou', PAL);
  goTo('#live');
  if (q('[data-live-card]', L)) tap('[data-live-card]');
  tap('[data-live-finish]');
  tap('[data-live-discard]');
  click(await until(() => q('.dlg [data-dlg=ok]'), 'the question'));
  await until(async () => !(await cardsOf('l1')).some((c) => c.id === cardId), 'the round to go');
  await startAt('earlylinks');
  tap('[data-live-invite]');
  const code = text(await until(() => q('.jn-ticket b', L), 'the code')).replace(' ', '');
  await joinsAt(code, 'l4', { name: 'Zoe' });
  await until(() => /Zoe.*Joined/.test(labels()[1]), 'Zoe');
  tap('[data-live-uninvite]');
  click(await until(() => q('.dlg [data-dlg=ok]'), 'the question'));
  await until(async () => !(await lobbyOf(code)) && !(await waitsAt(code, 'l4')), 'the invite to go');
  assert.equal(q('[data-live-name="0"]', L).value, 'Zoe');
  assert.ok(q('[data-live-invite]', L));
  tap('[data-live-cancel]');
});

/* ---- friends see that you play: p1 scores, p2 shares it and joined, p3 joined with sharing off, and one name is typed ---- */
const stored = async (path) => { let d; await seed(async (db) => (d = (await getDoc(doc(db, path))).data())); return d; };
const seen = (uid) => stored('playing/' + uid);
const noteOf = (uid) => stored(`users/${uid}/game/playing`);
const asks = () => /Show friends that you are playing\?/.test(text(q('.dlg')));
const PALS = ['p2', 'p3'].map((uid) => ({ id: 'p1_' + uid, uid, name: uid === 'p2' ? 'Ann' : 'Off', status: 'friend' }));
const nextHole = () => tap('.flow-foot [data-live-step="1"]');
const discardNow = async () => {
  if (q('[data-live-card]', L)) tap('[data-live-card]');
  tap('[data-live-finish]');
  tap('[data-live-discard]');
  click(await until(() => q('.dlg [data-dlg=ok]'), 'the question'));
};
const playAt = async () => {
  click(q('.sidebar [data-view=rounds]'));
  click($('liveTop'));
  click(await until(() => q('[data-pick-mine^=royaldurban]', L), 'the course'));
  await until(() => q('input[name=lvTee]:checked', L), 'the tees');
  for (const name of ['Ann', 'Off', 'Typed']) addNamed(name);
  click(q('#playerBody [data-pick-done]'));
  const had = new Set((await cardsOf('p1')).map((c) => c.id));
  tap('[data-live-start]');
  cardId = (await until(async () => (await cardsOf('p1')).find((c) => !had.has(c.id)), 'the card')).id;
};

await t('playing: without friends there is no question, and nothing is shared', async () => {
  await seed(async (db) => {
    for (const uid of ['p1', 'p2', 'p3']) await setDoc(doc(db, 'users', uid), { ...base, ratingSet: 'men' });
    await setDoc(doc(db, 'users/p1/rounds/x1'), { date: '2026-10-01', courseId: 'royaldurbangolfclub', teeId: 'white', courseName: 'Royal Durban Golf Club', teeName: 'White', holes: 18, ratingSet: 'men', score: 99, par: 72, qualifying: true, notes: '' });
    for (const uid of ['p2', 'p3']) await setDoc(doc(db, 'friendships/p1_' + uid), { users: ['p1', uid], requestedBy: 'p1', status: 'accepted', names: {} });
    await setDoc(doc(db, 'users/p3/game/playing'), { on: false });
  });
  await swap('p1', 'Pat', []);
  await playAt();
  nextHole();
  await sleep(1200);
  assert.deepEqual([q('.dlg'), await noteOf('p1'), await seen('p1')], [null, undefined, undefined]);
  await discardNow();
});

await t('playing: the question comes once, after the start, and nothing is shared before the answer', async () => {
  await swap('p1', 'Pat', PALS);
  await playAt();
  await until(asks, 'the question');
  assert.equal(holeTitle(), 'Hole 1', 'the round has started behind it');
  assert.equal(await seen('p1'), undefined);
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  nextHole();
  await sleep(1200);
  assert.deepEqual([q('.dlg'), await noteOf('p1'), await seen('p1')], [null, undefined, undefined], 'Escape is no answer');
  await swap('p1', 'Pat', PALS); // opened again
  click(await until(() => q('#liveHome [data-live-continue]'), 'the round'));
  nextHole();
  await until(asks, 'the question again');
  click(q('.dlg [data-dlg=cancel]'));
  await until(async () => (await noteOf('p1'))?.on === false, 'the answer');
  assert.match(text($('toast')), /Friends will not see when you play/);
  nextHole();
  await sleep(1000);
  assert.deepEqual([q('.dlg'), await seen('p1')], [null, undefined]);
  await discardNow();
  await seed((db) => deleteDoc(doc(db, 'users/p1/game/playing')));
});

await t('playing: a yes shares it, with everybody who joined and wants it, after every hole', async () => {
  await seed((db) => setDoc(doc(db, 'users/p2/game/playing'), { on: true, by: 'p1', round: 'ABCD2345', at: Timestamp.now() }));
  await swap('p1', 'Pat', PALS);
  await playAt();
  click(await until(() => asks() && q('.dlg [data-dlg=ok]'), 'the question'));
  const start = await until(() => seen('p1'), 'their own summary');
  assert.deepEqual([start.played, start.others, start.toPar, start.lastHoles, start.courseName], [0, 3, null, [], 'Royal Durban Golf Club']);
  assert.match(start.group, /^[a-z0-9]{20}$/);
  const { at, ...told } = await until(() => stored(`outbox/${cardId}_started`), 'friends to be told');
  assert.deepEqual(told, { kind: 'started', from: 'p1', card: cardId });
  await seed((db) => deleteDoc(doc(db, 'outbox', cardId + '_started')));
  await seed(async (db) => {
    for (const [i, uid] of ['p2', 'p3'].entries()) await setDoc(doc(db, 'scorecards', cardId, 'people', uid), { name: uid, player: i + 1 });
    await setDoc(doc(db, 'scorecards', cardId, 'people/p9'), { name: 'Looks', player: 0 });
  });
  await until(async () => (await seen('p2'))?.group === start.group, 'Ann, as soon as she joined');
  for (const p of [0, 1, 2]) oneMore(p);
  oneMore(1);
  await sleep(500);
  assert.equal((await seen('p1')).played, 0, 'not before the hole is left');
  nextHole();
  await until(async () => (await seen('p1')).played === 1 && (await seen('p2')).played === 1, 'the first hole');
  assert.equal(await stored(`outbox/${cardId}_started`), undefined, 'friends are told once');
  const [own, hers] = [await seen('p1'), await seen('p2')];
  assert.deepEqual([own.lastHoles, hers.lastHoles, hers.lastStrokes[0] - own.lastStrokes[0]], [[1], [1], 1]);
  assert.doesNotMatch(JSON.stringify([own, hers]).replaceAll(own.group, ''), /Pat|Ann|Typed|p1|p2|p3/);
  assert.deepEqual([await seen('p3'), await seen('p9')], [undefined, undefined], 'sharing off, and somebody who only looks');
  assert.equal((await cardsOf('p1')).find((c) => c.id === cardId).status, 'playing');
});

await t('playing: only what changed is sent, and a restart neither sends it again nor makes a new group', async () => {
  const [own, hers] = [await seen('p1'), await seen('p2')];
  tap('[data-live-step="-1"]');
  oneMore(1);
  nextHole();
  await until(async () => (await seen('p2')).lastStrokes[0] === hers.lastStrokes[0] + 1, 'the correction');
  assert.equal((await seen('p1')).asOf.toMillis(), own.asOf.toMillis(), 'one document');
  await swap('p1', 'Pat', PALS);
  await sleep(700);
  const before = await seen('p2');
  click(await until(() => q('#liveHome [data-live-continue]'), 'the round'));
  nextHole();
  await sleep(700);
  assert.equal((await seen('p2')).asOf.toMillis(), before.asOf.toMillis());
  oneMore(1);
  nextHole();
  await until(async () => (await seen('p2')).played === 2, 'the next hole');
  assert.equal((await seen('p2')).group, own.group);
});

await t('playing: the end takes it away for everybody, and a correction afterwards shows nothing', async () => {
  await seed((db) => setDoc(doc(db, 'playing/p3'), { left: true })); // nothing the scorer may touch
  tap('[data-live-card]');
  tap('[data-live-finish]');
  tap('[data-live-done]');
  await until(async () => !(await seen('p1')) && !(await seen('p2')), 'both to go');
  assert.ok(await seen('p3'));
  assert.ok(!q('.dlg'), 'a refusal is not shown');
  click(await until(() => q('#scorecardsBody [data-live-correct]'), 'the card'));
  tap('.card-wide [data-live-hole="0"] button');
  oneMore(1);
  nextHole();
  tap('[data-live-card]');
  tap('[data-live-finish]');
  tap('[data-live-done]');
  await sleep(800);
  assert.deepEqual([await seen('p1'), await seen('p2')], [undefined, undefined]);
});

await t('playing: discarding takes it away too, also a round that another phone scored', async () => {
  await playAt();
  await until(() => seen('p1'), 'their own summary');
  await discardNow();
  await until(async () => !(await seen('p1')), 'it to go');
  await playAt();
  await until(() => seen('p1'), 'their own summary');
  const id = cardId;
  await seed(async (db) => {
    await setDoc(doc(db, 'users/p2/scorecards', id), { ownerUid: 'p1', ownerName: 'Pat', courseName: 'Royal Durban Golf Club', date: '2026-12-24', player: 1, joined: true });
    await setDoc(doc(db, 'scorecards', id, 'people/p2'), { name: 'Ann', player: 1 });
  });
  await until(() => seen('p2'), 'Ann');
  await seed((db) => updateDoc(doc(db, 'scorecards', id), { turn: 2, device: 'other-phone' }));
  await until(() => /moved to another phone/.test(text(L)), 'the other phone');
  assert.ok((await seen('p1')) && (await seen('p2')), 'the other phone goes on from here');
  click(q('[data-live-view]', L));
  click(await until(() => q(`[data-card-delete="${id}"]`), 'Discard'));
  click(await until(() => q('.dlg [data-dlg=ok]'), 'the question'));
  await until(async () => !(await seen('p1')) && !(await seen('p2')), 'both to go');
});

/* ---- the same part of the app without its pages, so that one player can have two devices, or an old copy of the note ---- */
const { createSharing } = await import('../../js/playing-share.js?v=20261224-7');
const { readCard } = await import('../../js/live.js?v=20261224-7');
const { takeOff } = await import('../../js/scorecards-firebase.js?v=20261224-7');
const device = (uid, { entries = [], own = 0 } = {}) => {
  const it = createSharing({ friends: () => PALS, entries: () => entries, own: () => own });
  it.start(uid);
  it.off = () => it.stop();
  return it;
};
/** Signs in without the app's pages, with `note` stored. Gives the changes of the note's round since then. */
const alone = async (uid, note) => {
  globalThis.__fireUser(null);
  await seed((db) => (note ? setDoc(doc(db, 'users', uid, 'game/playing'), note) : deleteDoc(doc(db, 'users', uid, 'game/playing'))));
  const changes = [];
  const stop = onSnapshot(doc(as(uid), 'users', uid, 'game/playing'), (d) => {
    const now = d.data()?.round || '';
    if (now !== changes.at(-1)) changes.push(now);
  });
  await until(() => changes.length, 'the note');
  return { changes, stop, db: globalThis.__db };
};
const cardFor = async (id) => {
  const card = { ...(await cardsOf('p1'))[0], status: 'playing', startedAt: Date.now() };
  delete card.id;
  await seed((db) => setDoc(doc(db, 'scorecards', id), card));
  return readCard(card);
};
const own = { date: '2026-12-24', player: 1, joined: true };

await t('playing: a device with an old copy cannot turn sharing on again, nor bring the note back', async () => {
  for (const later of [{ on: false }, null]) {
    const { stop, db } = await alone('p4', { on: true, by: 's1', round: 'ABCD2345', at: Timestamp.now() });
    const phone = device('p4');
    await until(() => phone.state().asked, 'the note');
    await disableNetwork(db);
    await seed((d) => (later ? setDoc(doc(d, 'users/p4/game/playing'), later) : deleteDoc(doc(d, 'users/p4/game/playing'))));
    phone.scoring('a-card-started-without-signal', await cardFor('a-card-started-without-signal'), []); // the scorer's permission ends
    phone.waiting('s2', 'EFGH2345');
    await sleep(500);
    await enableNetwork(db);
    await sleep(1500);
    assert.equal((await noteOf('p4'))?.on, later?.on, 'the answer from the other device stays');
    assert.equal(await seen('p4'), undefined);
    phone.off();
    stop();
  }
});

await t('playing: the player\'s own answer counts, on whichever device', async () => {
  const { stop } = await alone('p4', { on: false, by: 's1', round: 'ABCD2345', at: Timestamp.now() });
  const phone = device('p4');
  await until(async () => { const n = await noteOf('p4'); return n.on === false && !n.by; }, 'the scorer\'s account to go from a note that is off');
  phone.setOn(true);
  await until(async () => (await noteOf('p4')).on === true, 'on');
  phone.waiting('s2', 'EFGH2345');
  await until(async () => (await noteOf('p4')).by === 's2', 'the scorer');
  phone.setOn(false);
  await until(async () => { const n = await noteOf('p4'); return n.on === false && !n.by; }, 'off');
  phone.off();
  stop();
});

await t('playing: a player who is taken off the card is not sent again', async () => {
  const id = 'a-card-to-be-taken-off-1';
  const card = await cardFor(id);
  await seed(async (db) => {
    await setDoc(doc(db, 'users/p2/game/playing'), { on: true, by: 'p1', round: id, at: Timestamp.now() });
    await setDoc(doc(db, 'users/p2/scorecards', id), { ownerUid: 'p1', ownerName: 'Pat', courseName: 'Club', ...own });
    await setDoc(doc(db, 'scorecards', id, 'people/p2'), { name: 'Ann', player: 1 });
    await setDoc(doc(db, 'scorecards', id, 'claimed/1'), { uid: 'p2' });
  });
  for (const guests of [[], [{ uid: 'p2', player: 1 }], undefined]) {
    const { stop } = await alone('p1', { on: true });
    const phone = device('p1', { own: Date.now() });
    phone.scoring(id, card, guests);
    await until(() => seen('p2'), 'Ann');
    takeOff(id, { uid: 'p2', player: 1 });
    phone.removed(id, 'p2');
    await sleep(1200);
    assert.equal(await seen('p2'), undefined, 'gone, and not back');
    phone.ended(id);
    await sleep(200);
    phone.off();
    stop();
    await seed(async (db) => {
      await setDoc(doc(db, 'users/p2/scorecards', id), { ownerUid: 'p1', ownerName: 'Pat', courseName: 'Club', ...own });
      await setDoc(doc(db, 'scorecards', id, 'people/p2'), { name: 'Ann', player: 1 });
      await setDoc(doc(db, 'scorecards', id, 'claimed/1'), { uid: 'p2' });
    });
  }
});

await t('playing: an invite that was not answered shows nobody, also with an earlier permission', async () => {
  const id = 'a-card-with-an-open-invite';
  const card = await cardFor(id);
  await seed(async (db) => {
    await setDoc(doc(db, 'users/p2/game/playing'), { on: true, by: 'p1', round: 'an-earlier-card-of-today', at: Timestamp.now() });
    await setDoc(doc(db, 'scorecards', id, 'claimed/1'), { uid: 'p2' });
  });
  const { stop } = await alone('p1', { on: true });
  const phone = device('p1', { own: Date.now() });
  phone.scoring(id, card, []);
  await until(() => seen('p1'), 'their own');
  await sleep(800);
  phone.scoring(id, card); // the next hole
  await sleep(800);
  assert.equal(await seen('p2'), undefined);
  await seed((db) => setDoc(doc(db, 'scorecards', id, 'people/p2'), { name: 'Ann', player: 1 }));
  await until(() => seen('p2'), 'Ann, once she joined');
  phone.ended(id);
  await until(async () => !(await seen('p2')), 'the end');
  phone.off();
  stop();
});

await t('playing: two devices of one player do not undo each other\'s note', async () => {
  // each waits for another round
  const one = await alone('p4', { on: true });
  let [a, b] = [device('p4'), device('p4')];
  a.waiting('s1', 'ABCD2345');
  b.waiting('s2', 'EFGH2345');
  await sleep(2000);
  assert.ok(one.changes.length <= 4, 'waiting: ' + one.changes.length);
  a.notWaiting('ABCD2345'); b.notWaiting('EFGH2345'); // both keep it in the same place here
  await sleep(300);
  a.off(); b.off(); one.stop();
  // one waited for the round that has started, and the other has only an older one
  const now = Date.now();
  const entries = [
    { id: 'the-newer-one-not-opened', ownerUid: 's1', code: 'ABCD2345', player: 1, joined: false, card: { status: 'playing', startedAt: now - 60000 } },
    { id: 'the-older-one-still-open', ownerUid: 's2', code: '', player: 1, joined: true, card: { status: 'playing', startedAt: now - 3600000 } },
  ];
  const two = await alone('p4', { on: true });
  b = device('p4', { entries });
  await until(async () => (await noteOf('p4')).by === 's2', 'the older one');
  a = device('p4', { entries });
  a.waiting('s1', 'ABCD2345');
  await sleep(2000);
  assert.ok(two.changes.length <= 4, 'started: ' + two.changes.length);
  assert.equal((await noteOf('p4')).by, 's1');
  a.off(); b.off(); two.stop();
});

await t('playing: whatever another device does, a phone changes the note only a few times, and the switch still works', async () => {
  const { stop, db } = await alone('p4', { on: true });
  const entries = [{ id: 'the-one-this-phone-knows', ownerUid: 's1', code: '', player: 1, joined: true, card: { status: 'playing', startedAt: Date.now() } }];
  const phone = device('p4', { entries });
  let gave = 0;
  const other = onSnapshot(doc(db, 'users/p4/game/playing'), { includeMetadataChanges: true }, (d) => {
    if (d.data()?.by !== 's1' || d.metadata.hasPendingWrites || gave > 30) return;
    gave++;
    setDoc(doc(db, 'users/p4/game/playing'), { on: true });
  });
  await sleep(2500);
  assert.ok(gave >= 2 && gave <= 5, 'times: ' + gave);
  phone.setOn(false);
  await until(async () => (await noteOf('p4')).on === false, 'off');
  phone.setOn(true);
  await until(async () => (await noteOf('p4')).on === true, 'on');
  other();
  phone.off();
  stop();
});

/* ------------------------------------------------------------------- badges */
const BD = 'users/bd1/rounds';
const HOLES = [-1, -1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2];
const bdRound = (i) => ({
  ...celRound(72 + HOLES.reduce((a, b) => a + b, 0), { date: `2026-10-0${i}`, notes: 'mine' }),
  holeScores: HOLES,
  putts: HOLES.map((_, h) => (h < 3 ? 1 : 2)),
});
const bdStored = async (path) => (await getDoc(doc(globalThis.__db, path))).data();
const bdRounds = async () => new Map((await getDocs(collection(globalThis.__db, BD))).docs.map((d) => [d.id, d.data()]));
const bdMoment = () => q('.bm-layer:not(.leave)');
const bdTile = (id) => q(`#badgesPage a[href="#badges/${id}"]`);
const bdGo = async (hash, ready, what) => {
  window.location.hash = hash;
  window.dispatchEvent(new window.PopStateEvent('popstate'));
  return until(ready, what);
};

await t('badges: past rounds are filled in with the note and nothing else, and a second time writes nothing', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'users/bd1'), { ...base, useCourseRatings: false, ratingSet: 'men' });
    await setDoc(doc(db, 'users/bd1/game/playing'), { on: true });
    for (let i = 1; i <= 6; i++) await setDoc(doc(db, `${BD}/b${i}`), bdRound(i));
  });
  await signIn('bd1', 'Bea');
  const rounds = await until(async () => {
    const all = await bdRounds();
    return [...all.values()].every((r) => r.played) && all;
  }, 'the notes');
  for (let i = 1; i <= 6; i++) {
    const { played, ...rest } = rounds.get('b' + i);
    assert.deepEqual(rest, bdRound(i), 'b' + i + ' only gained the note');
    assert.equal(played.mode, 'overPar');
    assert.equal(typeof played.value, 'number');
  }
  let changes = -1;
  const off = onSnapshot(collection(globalThis.__db, BD), (s) => (changes += s.docChanges().length ? 1 : 0));
  await swap('u1', 'Una');
  await swap('bd1', 'Bea');
  await sleep(1500);
  off();
  assert.equal(changes, 0, 'nothing written the second time');
});

await t('badges: the page shows the first visit once, earned badges with their counts, and the rest in grey', async () => {
  await bdGo('#badges', () => bdTile('birdie'), 'the badges page');
  assert.ok($('badges').classList.contains('active'));
  assert.equal(text($('pageTitle')), 'Badges');
  assert.match(text(q('#badgesPage .bp-first')), /Your 6 rounds earned \d+ badges/);
  assert.equal(qa('#badgesPage .bp-badge').length, 57);
  assert.match(bdTile('birdie').getAttribute('aria-label'), /Birdie, Common, 12 times/);
  assert.equal(text(q('.bdg-n', bdTile('birdie'))), '×12');
  assert.ok(bdTile('ace').classList.contains('off'));
  assert.ok(!bdTile('birdie').classList.contains('off'));
  click(q('#badgesPage [data-bp=all]'));
  await until(async () => (await bdStored('users/bd1/game/badges'))?.seen === true, 'seen');
  assert.ok(!q('#badgesPage .bp-first'));
});

await t('badges: one badge has its tiers and rounds, and pinning it is saved and published', async () => {
  await bdGo('#badges/birdie', () => q('#badgesPage .bd'), 'one badge');
  assert.equal(qa('#badgesPage .bd-slide').length, 1); // a Birdie has one tier: one card and no rail
  assert.ok(!q('#badgesPage .bd-rail'));
  assert.match(text(q('#badgesPage .bd-slide')), /Common.*Unlocked.*First 01\/10\/2026 · last 06\/10\/2026/);
  assert.equal(qa('#badgesPage .bd-rounds a').length, 6);
  click(q('#badgesPage [data-bp=pin]'));
  await until(async () => (await bdStored('users/bd1/game/badges')).pins?.[0] === 'birdie', 'the pin');
  const sent = await until(() => {
    const x = globalThis.__published?.badges?.(false);
    return x?.pins.length && x;
  }, 'what friends get');
  assert.deepEqual(sent.pins, ['birdie']);
  assert.match(sent.badges, /(^|,)birdie 12 0 0 0(,|$)/);
});

await t('badges: a round’s page says what it earned, and only there', async () => {
  await bdGo('#rounds/b1', () => q('#roundDetailBody .rb'), 'the round');
  assert.match(text(q('#roundDetailBody .rb')), /Earned in this round.*Birdie/);
  assert.ok(q('#roundDetailBody .rb a[href="#badges/birdie"]'));
});

await t('badges: a new round plays the moment once, after the handicap, and an edit plays nothing', async () => {
  await bdGo('#home', () => $('dashboard').classList.contains('active'), 'Home');
  const had = [...(await bdRounds()).keys()];
  await openSheet();
  click(await until(() => q('[data-pick-mine]'), 'my course'));
  await until(() => $('rsScore'), 'the score step');
  type($('rsScore'), '74');
  await goNext('#roundSave:not([hidden])');
  click($('roundSave'));
  await until(party, 'the celebration');
  assert.ok(!bdMoment(), 'the badges wait for the handicap');
  click(q('.cel-done'));
  await sleep(400);
  if (party()) click(party());
  const box = await until(bdMoment, 'the badges', 6000);
  assert.match(text(box), /New badge/);
  await sleep(400); // a tap sooner than that is the second half of a double tap
  click(q('.bm-done', box));
  await until(() => !q('.bm-layer'), 'it to close');
  const id = [...(await bdRounds()).keys()].find((x) => !had.includes(x));
  await bdGo('#rounds/' + id + '/edit', () => $('rsScore') && $('rsScore').value === '74', 'the edit');
  type($('rsScore'), '73');
  click($('roundSave'));
  await until(async () => (await bdStored(`${BD}/${id}`)).score === 73, 'the edit saved');
  await sleep(800);
  assert.ok(!bdMoment(), 'no badges for an edit');
});

/* ------------------------------------- head to head: vs1 is a friend of u8 (Ann), not of x9 */
const VS_ANN = [{ id: 'u8_vs1', uid: 'u8', name: 'Ann <b>Bold</b>', status: 'friend' }, { id: 'vs1_x7', uid: 'x7', name: 'Never Played', status: 'friend' }];
const vsHoles = (over) => Array.from({ length: 18 }, (_, i) => 4 + (i < over ? 1 : 0));
/** A finished card of `owner`, with strokes over par for each player. */
const vsCard = (owner, date, course, overs, extra = {}) => ({
  ownerUid: owner, courseId: 'maccauvlei', courseName: course, date, startedAt: Date.parse(date), status: 'finished', holes: 18, first: 1, hole: 17, turn: 1, device: 'd', typed: '', extras: false,
  pars: Array(18).fill(4), strokeIndex: Array.from({ length: 18 }, (_, i) => i + 1), updatedAt: ts,
  players: overs.map((_, p) => ({ name: ['One', 'Two', 'Three'][p], teeId: 'white', teeName: 'White', ...(p ? {} : { uid: owner }) })),
  strokes: overs.flatMap(vsHoles), putts: overs.flatMap(() => Array(18).fill(null)), fairways: overs.flatMap(() => Array(18).fill(null)), ...extra,
});
const vsTab = () => bdGo('#analysis/head-to-head', () => !$('versus').hidden, 'the tab');

await t('versus: without a shared card the tab says how to get one, and a friend\'s page has one line', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'users/vs1'), { ...base, useCourseRatings: false, ratingSet: 'men' });
    await setDoc(doc(db, 'users/vs1/game/playing'), { on: true });
  });
  await swap('vs1', 'Vera', VS_ANN);
  globalThis.__shared = { u8: { name: 'Ann', level: 'full', mode: 'overPar', handicap: 10, roundsCount: 0, qualifyingCount: 0 } };
  await vsTab();
  await until(() => /No rounds with friends yet/.test(text($('versusIntro'))), 'the empty tab');
  assert.ok($('versusMain').hidden && !$('versusIntro').hidden);
  await bdGo('#friends/u8', () => q('#friendsPage .vs-none'), 'the line');
  assert.match(text(q('.vs-none')), /no finished scorecard yet with both you and Ann <b>Bold<\/b> on it/);
});

await t('versus: cards you scored and joined count by account, on the tab and on the friend\'s page', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'scorecards/vsA'), vsCard('vs1', '2026-11-01', 'Vs <i>Links</i>', [2, 5, 9], { format: { type: 'match' }, players: [{ name: 'Vera', uid: 'vs1', teeId: 'white', teeName: 'White' }, { name: 'Somebody', teeId: 'white', teeName: 'White' }], strokes: [2, 5].flatMap(vsHoles), putts: Array(36).fill(null), fairways: Array(36).fill(null) }));
    await setDoc(doc(db, 'scorecards/vsA/claimed/1'), { uid: 'u8' });
    // a card of Ann's that Vera joined, with a stranger, and one where "Ann" is only a name
    await setDoc(doc(db, 'scorecards/vsB'), vsCard('u8', '2026-11-08', 'Other Links', [1, 4, 0]));
    await setDoc(doc(db, 'scorecards/vsB/claimed/1'), { uid: 'vs1' });
    await setDoc(doc(db, 'scorecards/vsB/claimed/2'), { uid: 'x9' });
    await setDoc(doc(db, 'users/vs1/scorecards/vsB'), { ownerUid: 'u8', ownerName: 'Ann', courseName: 'Other Links', date: '2026-11-08', player: 1, joined: true });
    const typed = vsCard('vs1', '2026-11-09', 'Third Links', [0, 1]);
    typed.players[1].name = 'Ann';
    await setDoc(doc(db, 'scorecards/vsC'), typed);
  });
  await vsTab();
  const friend = await until(() => /2 rounds together/.test(text($('versusBody'))) && $('vsFriend-u8'), 'Ann on the tab');
  assert.equal(qa('#versusBody [data-vs-friend]').length, 1, 'neither the stranger nor a friend you never played with');
  assert.match(text(friend), /Ann <b>Bold<\/b>2 rounds together, last 08\/11\/2026Won 1, lost 1 on strokes · on average levelWon 1, lost 0 in games/);
  await until(() => /On one scorecard somebody has no account linked/.test(text($('versusBody'))), 'the last card to be looked up');
  assert.ok(!q('#versusBody .statbox'), 'nothing stands out after two rounds');
  snap('versus');
  click($('vsFriend-u8')); // the list was drawn again after the look-up
  assert.equal(window.location.hash, '#friends/u8');
  const panel = await until(() => q('#friendsPage .vs-panel'), 'the panel');
  assert.match(text(panel), /You and Ann.*2 rounds together.*StrokesWon 1, lost 1.*Biggest win: by 3, 01\/11\/2026.*HolesWon 3, lost 3, halved 30.*GamesWon 1, lost 0Matchplay/);
  assert.deepEqual(qa('.vs-list strong', panel).map((x) => x.textContent), ['Other Links', 'Vs <i>Links</i>']);
  snap('versus-friend');
});

await t('versus: a new card shows at once and the focus stays, and a round opens its scorecard', async () => {
  $('vsCard-vsA').focus();
  await seed(async (db) => {
    await setDoc(doc(db, 'scorecards/vsD/claimed/1'), { uid: 'u8' });
    await setDoc(doc(db, 'scorecards/vsD'), vsCard('vs1', '2026-11-12', 'Fourth Links', [0, 1]));
  });
  await until(() => q('#friendsPage #vsCard-vsD'), 'the new round');
  assert.equal(document.activeElement.id, 'vsCard-vsA');
  click($('vsCard-vsD'));
  assert.equal(window.location.hash, '#scorecards/vsD');
  assert.match(text(S), /Fourth Links/);
});

await t('versus: who was on a card is kept on the device for that account, and the next player sees nothing of it', async () => {
  const kept = await until(() => { const x = JSON.parse(localStorage.getItem('handi-live.versus:vs1')); return x?.cards.vsD && x; }, 'what is kept');
  assert.deepEqual(kept.cards.vsA.places, { 1: 'u8' });
  assert.deepEqual(kept.cards.vsC.places, {});
  await seed((db) => deleteDoc(doc(db, 'scorecards/vsA/claimed/1'))); // so an answer from the server would differ
  await vsTab();
  await swap('vs2', 'Vic', VS_ANN);
  await vsTab();
  await until(() => !$('versusIntro').hidden, 'the empty tab');
  assert.doesNotMatch(text($('versus')), /together/);
  await swap('vs1', 'Vera', VS_ANN);
  await vsTab();
  await until(() => /3 rounds together/.test(text($('versusBody'))), 'all three rounds again');
});

await t('versus: the Games tab adds up the games on your scorecards, by the names on them, and a row opens its card', async () => {
  const empty = () => Array(36).fill(null);
  const players = ['Vera', 'Gus <i>G</i>'].map((name) => ({ name, teeId: 'white', teeName: 'White' }));
  // Vera takes the first hole and the rest is tied, so the match goes to the last hole and one skin is won
  const strokes = [...Array(18).fill(4), 5, ...Array(17).fill(4)];
  await seed(async (db) => {
    for (const [id, date, type] of [['grA', '2026-11-20', 'match'], ['grB', '2026-11-21', 'skins']]) {
      await setDoc(doc(db, 'scorecards/' + id), vsCard('vs1', date, 'Games <i>Links</i>', [0, 0], { format: { type }, players, strokes, putts: empty(), fairways: empty() }));
    }
  });
  await bdGo('#analysis/games', () => !$('gameStats').hidden, 'the tab');
  await until(() => q('#grCard-last-grA') && q('#grCard-last-grB'), 'both games');
  assert.ok($('gameStatsIntro').hidden);
  assert.match(text($('gameStatsBody')), /Gus <i>G<\/i>/);
  click($('grPick'));
  assert.ok($('chooserOverlay').classList.contains('show'));
  assert.match(text($('chooserBody')), /Matchplay.*2 rounds.*Skins.*1 round/);
  assert.match(text($('chooserBody')), /once you play them: Wolf/);
  click($('grSection-skins'));
  assert.ok(!$('chooserOverlay').classList.contains('show'));
  assert.equal(document.activeElement.id, 'grPick', 'the focus is put on the button after a redraw');
  assert.match(text($('grPick')), /Skins/);
  assert.match(text(q('#gameStats .gr-hero')), /You took 1 of 1 skin(?!s)/);
  snap('games-skins');
  click($('grPick'));
  click($('grSection-all'));
  click($('grCard-last-grA'));
  assert.equal(window.location.hash, '#scorecards/grA');
});

await env.cleanup();
console.log(`\n${passed} app checks passed, ${failures.length} failed.`);
if (failures.length) {
  console.log('\nFailures:\n  - ' + failures.join('\n  - '));
  process.exit(1);
}
process.exit(0);
