import * as fb from './firebase.js?v=20261212-3';
import * as cd from './course-data.js?v=20261212-3';
import {
  teeKey,
  myRatingKey,
  effectiveRating,
  blockFor,
  validProfile,
  validPar,
  cleanName as cleanCourseName,
  docId as courseDocId,
} from './courses.js?v=20261212-3';
import { createRoundSheet } from './round-sheet.js?v=20261212-3';
import { createLibrary } from './course-library.js?v=20261212-3';
import { createAdmin } from './admin.js?v=20261212-3';
import { showPlay, hidePlay, resetPlay } from './play.js?v=20261212-3';
import { initAuth, showAuth, showApp } from './auth-ui.js?v=20261212-3';
import { startSocial, stopSocial, subscribeFriends, updateRounds, pausePublishing, resumePublishing, getProfile, getBackend } from './social.js?v=20261212-3';
import { initFriends, setFriends, showFriends, resetFriends, showFriendProfile } from './friends.js?v=20261212-3';
import { initSettings, renderSettings, resetSettings } from './settings.js?v=20261212-3';
import { renderExtraStats, initInsights } from './insights.js?v=20261212-3';
import * as hc from './handicap.js?v=20261212-3';
import { lineChart, barChart } from './charts.js?v=20261212-3';
import { groupByCourse } from './stats.js?v=20261212-3';
import { initPopover } from './popover.js?v=20261212-3';
import { helpFor } from './help.js?v=20261212-3';
import { modeSwitch } from './mode-switch.js?v=20261212-3';

let rounds = []; // derived: this user's rounds
let settings = {
  useCourseRatings: false,
  useCustomSelection: false,
  customBestCount: 8,
  customWindowCount: 20,
  ratingSet: null, // 'men' | 'women': which published rating table scores this player
};
let currentView = 'dashboard';
let toastTimeout;
let modeUiInitialized = null; // the mode the estimator inputs were last set up for

// Live Firestore data (the data model is described in firebase.js and js/course-data.js)
let session = null; // { uid, email, user, stop }
let stopFriendsWatch = null;
let sessionReady = false;
let role = 'none'; // 'admin' | 'adder' | 'none'
let myCourses = new Map(); // venueId -> { starred? }: venues this user has starred
let myRatings = new Map(); // venue__tee__set -> { rating, slope }: this user's own values
let rawRounds = []; // this user's round documents
let loaded = {};
let libraryKey = ''; // which venues have been preloaded
let sheet = null; // the Add Round sheet
let library = null; // the Courses page
let admin = null; // the Admin page
const $ = (id) => document.getElementById(id);
const escapeHTML = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const dateShort = (d) => {
  if (!d) return '—';
  let [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
};
const fmt = (n) => (Number.isFinite(n) ? n.toFixed(1) : '—');
const over = hc.overPar;
const signed = (n) => (n > 0 ? '+' + n : String(n));
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const courseDifferential = hc.roundDifferential;
const handicapValue = (r) => hc.valueOf(r, settings);
const handicapValueLabel = () => (settings.useCourseRatings ? 'Differential' : 'Over par');
function compareHandicap(a, b, descending = false) {
  let av = handicapValue(a),
    bv = handicapValue(b);
  if (Number.isFinite(av) && Number.isFinite(bv)) return descending ? bv - av : av - bv;
  if (!Number.isFinite(av) && !Number.isFinite(bv)) return 0;
  return Number.isFinite(av) ? -1 : 1;
}
// ---- Courses ---------------------------------------------------------------
// A round points at a venue and a tee set in the shared library (js/course-data.js) and carries a snapshot of
// their names and of the rating it was scored with, so rounds never depend on the library being loaded.
const byName = (a, b) => a.name.localeCompare(b.name);
// Tee sets the player has played, with the rating that applies to them now (for the "what if" pickers).
function teeProfiles() {
  const set = settings.ratingSet;
  const out = new Map();
  [...rounds]
    .sort((a, b) => b.date.localeCompare(a.date))
    .forEach((r) => {
      if (r.holes === 9 || !r.courseId || !r.teeId) return;
      const key = teeKey(r.courseId, r.teeId);
      if (out.has(key)) return;
      const tee = cd.getTee(r.courseId, r.teeId);
      const venueId = cd.getVenue(r.courseId)?.id || r.courseId;
      let eff = set && tee ? effectiveRating(tee, set, myRatings.get(myRatingKey(venueId, r.teeId, set))) : null;
      if (!eff && r.ratingSet === set && Number.isFinite(r.rating)) eff = { rating: r.rating, slope: r.slope, par: r.par };
      if (eff) out.set(key, { key, name: r.course + ' · ' + r.tee, rating: eff.rating, slope: eff.slope, par: eff.par || r.par });
    });
  return [...out.values()].sort(byName);
}
const SET_NAMES = { men: "Men's", women: "Women's" };
const uniqId = () => 'r-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
// ---- Live data ---------------------------------------------------------------
// Turns Firestore documents into the shapes the rest of the app already works with.
function rebuild() {
  rounds = rawRounds.map((r) => ({
    id: r.id,
    date: r.date,
    course: String(r.courseName || ''),
    courseId: r.courseId || '',
    tee: String(r.teeName || ''),
    teeId: r.teeId || '',
    holes: r.holes === 9 ? 9 : 18,
    ratingSet: r.ratingSet === 'women' ? 'women' : r.ratingSet === 'men' ? 'men' : '',
    rating: Number.isFinite(r.rating) ? r.rating : null,
    slope: Number.isFinite(r.slope) ? r.slope : null,
    ratingSource: r.ratingSource || '',
    score: Number(r.score),
    par: Number(r.par),
    qualifying: r.qualifying === true,
    notes: String(r.notes || ''),
  }));
}
// Renders once every listener has delivered its first snapshot, then on every change.
function onDataChange() {
  if (!session || !loaded.settings || !loaded.rounds || !loaded.mine || !loaded.ratings || !loaded.role) return;
  rebuild();
  preloadLibrary();
  publishToFriends();
  if (!sessionReady) {
    sessionReady = true;
    switchView('dashboard');
    showApp();
  }
  $('adminNavGroup').hidden = role !== 'admin';
  renderAll();
}
// The library is read on demand, so load the venues and tee sets this player uses (it is small).
function preloadLibrary() {
  const ids = [...new Set([...rawRounds.map((r) => r.courseId), ...myCourses.keys()])].filter(Boolean).sort();
  const key = ids.join('|');
  if (key === libraryKey) return;
  libraryKey = key;
  cd.loadVenues(ids)
    .then(() => Promise.all(ids.map((id) => cd.loadTees(id).catch((e) => console.warn('could not load tee sets', id, e)))))
    .catch((e) => console.warn('could not load your courses', e));
}
let courseRefresh = 0;
function onCoursesChanged() {
  clearTimeout(courseRefresh);
  courseRefresh = setTimeout(() => {
    if (sessionReady) renderAll();
  }, 120);
}
// What friends can see is built from these rounds and your handicap (js/social.js and js/profile.js).
function publishToFriends() {
  if (!session) return;
  updateRounds({
    rounds: rounds.filter((r) => r.holes !== 9),
    handicap: calc(eligible()).handicap,
    mode: settings.useCourseRatings ? 'differential' : 'overPar',
  });
}
function updateFriendsBadge(list) {
  const waiting = list.filter((f) => f.status === 'incoming').length;
  $('friendsNavBadge').hidden = waiting === 0;
  $('friendsNavBadge').textContent = String(waiting);
}
function startSession(user) {
  if (session?.uid === user.uid) return;
  stopSession();
  session = { uid: user.uid, email: user.email || user.displayName || 'your account', user, stop: null };
  showAuth('loading');
  startSocial(user);
  stopFriendsWatch = subscribeFriends((list) => {
    setFriends(list);
    updateFriendsBadge(list);
  });
  const uid = user.uid;
  cd.loadMyRole(uid).then((r) => {
    if (session?.uid !== uid) return;
    role = r;
    loaded.role = true;
    onDataChange();
  });
  session.stop = fb.watchUserData(uid, {
    settings: (data) => {
      settings = normalizeSettings(data);
      loaded.settings = true;
      onDataChange();
    },
    rounds: (list) => {
      rawRounds = list;
      loaded.rounds = true;
      onDataChange();
    },
    myCourses: (map) => {
      // Only documents marked starred count; older "my list" entries (empty or rating-only) do not.
      myCourses = new Map([...map].filter(([, v]) => v && v.starred === true));
      loaded.mine = true;
      onDataChange();
    },
    myRatings: (map) => {
      myRatings = map;
      loaded.ratings = true;
      onDataChange();
    },
    error: (error) => {
      console.error(error);
      showAuth('error', 'We could not load your data. ' + fb.describeError(error));
    },
  });
  $('accountStatus').textContent =
    'Signed in as ' + session.email + '. Your rounds and courses are saved to your account.';
}
function stopSession() {
  resetPlay();
  stopFriendsWatch?.();
  stopFriendsWatch = null;
  stopSocial();
  resetFriends();
  resetSettings();
  session?.stop?.();
  session = null;
  sessionReady = false;
  loaded = {};
  rawRounds = [];
  rounds = [];
  role = 'none';
  myCourses = new Map();
  myRatings = new Map();
  libraryKey = '';
  cd.resetCourseCache();
  sheet?.reset();
  library?.reset();
  admin?.reset();
  settings = normalizeSettings();
  modeUiInitialized = null;
}
function endSession() {
  stopSession();
  showAuth('signedOut');
}
// Fire-and-forget: Firestore resolves a write only when the server confirms it (never, while offline),
// and the listeners above already show local writes immediately, so the UI never waits on this.
function fire(promise, what) {
  promise.catch((error) => {
    console.error(error);
    alert('Could not ' + what + ': ' + fb.describeError(error));
  });
}
function saveSettings() {
  if (session) fire(fb.saveSettings(session.uid, normalizeSettings(settings)), 'save your settings');
}
function currentBackup() {
  const own = {};
  myRatings.forEach((v, k) => (own[k] = { rating: v.rating, slope: v.slope }));
  return {
    format: 'handi-backup',
    version: 3,
    rounds: rounds.map(({ id, date, course, courseId, tee, teeId, holes, ratingSet, score, par, qualifying, notes, rating, slope, ratingSource }) => ({
      id, date, course, courseId, tee, teeId, holes, ratingSet, score, par, qualifying, notes, rating, slope, ratingSource,
    })),
    myRatings: own,
    settings,
  };
}
const legacyKey = (name) => String(name || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
// Works out what a backup file adds to the library, to your own ratings and to your rounds, without changing anything.
// Older backups (version 2) have no tee information: those rounds are filed under "White" tees, with the
// rating from the backup. Ratings go into the shared library only where it has none yet, tagged Community.
async function buildImportPlan(backup) {
  const fallbackSet = settings.ratingSet || 'men';
  const plan = {
    groups: [],
    settings: { ...backup.settings, ratingSet: backup.settings.ratingSet || settings.ratingSet },
    skipped: 0,
    rounds: 0,
  };
  const byVenue = new Map();
  for (const r of backup.rounds) {
    const name = cleanCourseName(r.course).slice(0, 80);
    const id = courseDocId(name);
    if (!id || name.length < 2) {
      plan.skipped++;
      continue;
    }
    if (!byVenue.has(id)) byVenue.set(id, { id, name, rounds: [] });
    byVenue.get(id).rounds.push(r);
  }
  for (const g of byVenue.values()) {
    const existing = await cd.loadVenue(g.id);
    const venueId = existing ? existing.id : g.id;
    const tees = existing ? await cd.loadTees(venueId) : [];
    const group = { venueId, name: existing ? existing.name : g.name, newVenue: !existing, newTees: new Map(), fills: new Map(), myRatings: new Map(), rounds: [] };
    for (const r of g.rounds) {
      const teeName = cleanCourseName(r.tee).slice(0, 30) || 'White';
      const teeId = courseDocId(teeName) || 'white';
      const set = r.ratingSet || fallbackSet;
      let rating = r.rating;
      let slope = r.slope;
      const legacy = backup.courseRatings[legacyKey(r.course)];
      if (!Number.isFinite(rating) && legacy && !r.ratingSet) ({ rating, slope } = legacy);
      const usable = r.holes !== 9 && validProfile(rating, slope);
      let tee = tees.find((t) => t.id === teeId);
      if (!tee && !group.newTees.has(teeId)) group.newTees.set(teeId, { id: teeId, name: teeName, holes: r.holes, blocks: {} });
      const planned = group.newTees.get(teeId);
      const shared = tee ? blockFor(tee, set) : planned && planned.blocks[set] ? { ...planned.blocks[set], source: 'community' } : null;
      let source = '';
      if (usable) {
        if (!shared && validPar(r.par)) {
          const values = { par: r.par, rating, slope };
          if (planned) planned.blocks[set] = values;
          else group.fills.set(teeId + '|' + set, { teeId, set, values });
          source = 'community';
        } else if (shared && shared.rating === rating && shared.slope === slope) source = shared.source;
        else {
          group.myRatings.set(myRatingKey(venueId, teeId, set), { rating, slope });
          source = 'mine';
        }
      }
      const round = {
        id: r.id, date: r.date, courseId: venueId, teeId, courseName: group.name, teeName: tee ? tee.name : teeName,
        holes: r.holes, ratingSet: set, score: r.score, par: r.par, qualifying: r.holes === 9 ? false : r.qualifying, notes: r.notes.slice(0, 500),
      };
      if (usable && source) Object.assign(round, { rating, slope, ratingSource: source });
      group.rounds.push(round);
      plan.rounds++;
    }
    plan.groups.push(group);
  }
  return plan;
}
function validate(data) {
  if (!Array.isArray(data) || data.length > 50000) throw Error('Invalid round list');
  const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  return data.map((r, i) => {
    if (
      !r ||
      !/^\d{4}-\d{2}-\d{2}$/.test(r.date) ||
      !Number.isFinite(Number(r.score)) ||
      !Number.isFinite(Number(r.par)) ||
      Number(r.score) <= 0 ||
      Number(r.par) <= 0
    )
      throw Error('Invalid round at ' + (i + 1));
    return {
      id: String(r.id || uniqId()).replace(/\//g, '_').slice(0, 100),
      date: r.date,
      course: String(r.course || ''),
      tee: String(r.tee || ''),
      holes: Number(r.holes) === 9 ? 9 : 18,
      ratingSet: r.ratingSet === 'women' ? 'women' : r.ratingSet === 'men' ? 'men' : '',
      rating: num(r.rating),
      slope: num(r.slope),
      score: Number(r.score),
      par: Number(r.par),
      qualifying: r.qualifying === true,
      notes: String(r.notes || ''),
    };
  });
}
function validateCourseRatings(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Invalid course ratings');
  let out = {};
  for (let [key, p] of Object.entries(data)) {
    if (!key || !validProfile(p?.rating, p?.slope)) throw Error('Invalid rating or slope for ' + key);
    out[legacyKey(key)] = { rating: Number(p.rating), slope: Number(p.slope) };
  }
  return out;
}
function normalizeSettings(raw = {}) {
  let windowCount = Number(raw?.customWindowCount),
    bestCount = Number(raw?.customBestCount);
  if (!Number.isInteger(windowCount) || windowCount < 1 || windowCount > 20) windowCount = 20;
  if (!Number.isInteger(bestCount) || bestCount < 1 || bestCount > windowCount)
    bestCount = Math.min(8, windowCount);
  return {
    useCourseRatings: raw?.useCourseRatings === true,
    useCustomSelection: raw?.useCustomSelection === true,
    customBestCount: bestCount,
    customWindowCount: windowCount,
    ratingSet: raw?.ratingSet === 'men' || raw?.ratingSet === 'women' ? raw.ratingSet : null,
  };
}
function validateBackup(data) {
  if (Array.isArray(data))
    return { rounds: validate(data), courseRatings: {}, settings: normalizeSettings() };
  if (!data || (data.version !== 2 && data.version !== 3) || !Array.isArray(data.rounds)) throw Error('Unsupported backup format');
  return {
    rounds: validate(data.rounds),
    courseRatings: data.version === 2 ? validateCourseRatings(data.courseRatings || {}) : {},
    settings: normalizeSettings(data.settings || {}),
  };
}
function ordered() {
  return [...rounds].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}
function eligible() {
  return ordered().filter((r) => r.qualifying && r.holes !== 9);
}
function selectionMethodText() {
  if (settings.useCustomSelection)
    return (
      'Custom selection: best ' +
      settings.customBestCount +
      ' of the latest ' +
      settings.customWindowCount +
      ' qualifying rounds.'
    );
  return 'WHS score-count schedule: 3–5 scores use the lowest 1; 6–8 use 2; 9–11 use 3; 12–14 use 4; 15–16 use 5; 17–18 use 6; 19 use 7; 20 uses 8 of the latest 20. Early-record offsets apply in Rating + Slope mode; other WHS safeguards are not included.';
}
function syncSelectionUI() {
  let enabled = settings.useCustomSelection;
  $('customSelectionToggle').checked = enabled;
  $('customSelectionFields').hidden = !enabled;
  $('customBestCount').value = settings.customBestCount;
  $('customWindowCount').value = settings.customWindowCount;
  $('selectionSummary').textContent =
    selectionMethodText() +
    (settings.useCourseRatings
      ? ''
      : ' Over-par mode is an approximation; the official score-differential formula needs course ratings and slope.');
}
function saveCustomSelection() {
  let best = Number($('customBestCount').value),
    windowCount = Number($('customWindowCount').value),
    error = $('selectionError');
  if (
    !Number.isInteger(best) ||
    best < 1 ||
    best > 20 ||
    !Number.isInteger(windowCount) ||
    windowCount < 1 ||
    windowCount > 20 ||
    best > windowCount
  ) {
    error.textContent = 'Enter whole numbers from 1 to 20, with Best X no greater than Window Y.';
    error.hidden = false;
    return;
  }
  settings.customBestCount = best;
  settings.customWindowCount = windowCount;
  error.hidden = true;
  saveSettings();
  renderAll();
  showToast('Custom score window saved');
}
const calc = (arr) => hc.calculate(arr, settings);
const positionInfo = (arr) => hc.windowPositions(arr, settings);
function simulate(n, teeKeyValue = '') {
  let a = eligible(),
    before = calc(a),
    profile = settings.useCourseRatings ? teeProfiles().find((p) => p.key === teeKeyValue) || null : null,
    synthetic = settings.useCourseRatings
      ? {
          id: 'simulation',
          date: '9999-12-31',
          course: profile ? profile.name : '',
          holes: 18,
          score: Number(n),
          par: profile ? profile.par : 72,
          rating: profile ? profile.rating : null,
          slope: profile ? profile.slope : null,
          qualifying: true,
          notes: '',
        }
      : {
          id: 'simulation',
          date: '9999-12-31',
          course: 'Simulated round',
          holes: 18,
          score: 72 + Number(n),
          par: 72,
          qualifying: true,
          notes: '',
        };
  if (settings.useCourseRatings && !Number.isFinite(courseDifferential(synthetic)))
    return {
      before,
      after: before,
      outgoing: null,
      entering: false,
      delta: null,
      exitingBest: [],
      newBest: [],
      invalid: true,
    };
  let windowSize = hc.windowSize(settings),
    outgoing = a.length >= windowSize ? a[a.length - windowSize] : null,
    after = calc([...a, synthetic]),
    delta = before.handicap === null || after.handicap === null ? null : after.handicap - before.handicap;
  return {
    before,
    after,
    outgoing,
    entering: after.best.some((x) => x.id === 'simulation'),
    delta,
    exitingBest: before.best.filter((x) => !after.best.some((y) => y.id === x.id)),
    newBest: after.best.filter((x) => !before.best.some((y) => y.id === x.id)),
    invalid: false,
  };
}
const helpButton = (key, label) =>
  `<button class="info-trigger" type="button" data-help="${key}" aria-expanded="false" aria-label="About ${escapeHTML(label)}">i</button>`;
function metric(k, v, foot, { featured = false, help = '' } = {}) {
  return `<div class="card ${featured ? 'highlight' : ''}"><div class="card-head"><div class="k">${escapeHTML(k)}</div>${help ? helpButton(help, k) : ''}</div><div class="v">${v}</div>${foot ? `<div class="foot">${escapeHTML(foot)}</div>` : ''}</div>`;
}
function setMobileMenu(open) {
  let sidebar = $('sidebar'),
    button = $('menuToggle'),
    backdrop = $('menuBackdrop'),
    wasOpen = sidebar?.classList.contains('menu-open');
  if (!sidebar || !button || !backdrop) return;
  sidebar.classList.toggle('menu-open', open);
  button.setAttribute('aria-expanded', String(open));
  button.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
  button.querySelector('.menu-icon').textContent = open ? '×' : '☰';
  button.lastElementChild.textContent = open ? 'Close' : 'Menu';
  backdrop.hidden = !open;
  if (!open && wasOpen && window.innerWidth <= 700 && document.activeElement?.closest('#sidebarMenu'))
    button.focus({ preventScroll: true });
}
function showToast(s) {
  let t = $('toast');
  t.textContent = s;
  t.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => t.classList.remove('show'), 2600);
}
// Only shown when something really is left out of the estimate, with the way to fix it.
function renderOmittedNotice() {
  const missing = settings.useCourseRatings ? calc(eligible()).missing : [];
  const box = $('omittedNotice');
  box.hidden = !missing.length || !['dashboard', 'rounds', 'forecast', 'insights'].includes(currentView);
  if (!missing.length) return (box.innerHTML = '');
  const courses = [...new Set(missing.map((r) => r.course.trim() || 'Unknown course'))];
  const one = missing.length === 1;
  box.innerHTML = `${missing.length} ${one ? 'round' : 'rounds'} in your current window ${one ? 'has' : 'have'} no rating, so ${one ? 'it is' : 'they are'} left out (${courses.map(escapeHTML).join(', ')}). <button type="button" class="link-btn" data-rate="${escapeHTML(missing[0].id)}">Rate ${one ? 'this tee' : 'these tees'}</button>`;
}
function rateRoundTee(roundId) {
  const r = rounds.find((x) => x.id === roundId);
  if (!r) return;
  switchView('courses');
  library.focusTee(r.courseId, r.teeId);
}
// The mode switch and the one-line summary beside it, on every page the mode changes.
function renderCalcBar() {
  const show = ['dashboard', 'rounds', 'courses', 'forecast', 'insights'].includes(currentView);
  $('calcBar').hidden = !show;
  $('calcSwitch').innerHTML = modeSwitch(settings.useCourseRatings);
  $('settingsSwitch').innerHTML = modeSwitch(settings.useCourseRatings);
  const table = settings.useCourseRatings && settings.ratingSet ? `${SET_NAMES[settings.ratingSet]} ratings · ` : '';
  $('calcSummary').textContent = table + hc.shortRule(settings);
  $('calcSummary').setAttribute('aria-label', `Calculation settings: ${$('calcSummary').textContent}`);
  $('ruleLine').textContent = 'Counting: ' + (settings.useCustomSelection ? `your best ${settings.customBestCount} of the latest ${settings.customWindowCount} qualifying rounds.` : 'the WHS schedule, up to the best 8 of your latest 20 qualifying rounds.');
}
function updateCoursePickers() {
  let list = teeProfiles(),
    latest = [...eligible()].reverse().find((r) => list.some((p) => p.key === teeKey(r.courseId, r.teeId))),
    fallback = latest ? teeKey(latest.courseId, latest.teeId) : list[0]?.key || '';
  ['quickCourse', 'scenarioCourse', 'estimateCourse'].forEach((id) => {
    let el = $(id);
    if (!el) return;
    let previous = el.value;
    el.innerHTML = list.length
      ? `<option value="">Choose a rated course</option>${list.map((p) => `<option value="${escapeHTML(p.key)}">${escapeHTML(p.name)}</option>`).join('')}`
      : '<option value="">No rated courses yet</option>';
    el.value = list.some((p) => p.key === previous) ? previous : fallback;
  });
}
function syncModeUI() {
  let enabled = settings.useCourseRatings;
  // Whenever the mode changes (a toggle here, an import, or a change from another device), move the
  // estimator boxes between an over-par default (18) and a gross-score default (90).
  if (modeUiInitialized !== enabled) {
    ['quickScore', 'scenarioOver', 'estimateOver'].forEach((id) => {
      const input = $(id);
      if (enabled && Number(input.value) < 50) input.value = '90';
      if (!enabled && Number(input.value) >= 50) input.value = '18';
    });
    modeUiInitialized = enabled;
  }
  [
    ['quickCourse', enabled],
    ['scenarioCourse', enabled],
    ['estimateCourseWrap', enabled],
  ].forEach(([id, show]) => {
    let el = $(id);
    if (el) el.hidden = !show;
  });
  if ($('estimateParWrap')) $('estimateParWrap').hidden = enabled;
  if ($('quickPrompt'))
    $('quickPrompt').textContent = enabled
      ? 'Enter a gross score and course for your next qualifying round.'
      : 'Enter an over-par score for your next qualifying round.';
  if ($('quickScore')) $('quickScore').setAttribute('aria-label', enabled ? 'Gross score' : 'Over-par score');
  if ($('scenarioScoreLabel'))
    $('scenarioScoreLabel').textContent = enabled ? 'Gross score' : 'Score over par';
  if ($('scenarioOver'))
    $('scenarioOver').setAttribute('aria-label', enabled ? 'Scenario gross score' : 'Scenario over par');
  if ($('scenarioPrompt'))
    $('scenarioPrompt').textContent = enabled
      ? 'Try a gross score at a course with saved ratings.'
      : 'Try an over-par score for your next qualifying round.';
  if ($('estimateScoreLabel'))
    $('estimateScoreLabel').textContent = enabled ? 'Gross score' : 'Score over par';
  if ($('estimateOver'))
    $('estimateOver').setAttribute('aria-label', enabled ? 'Gross score' : 'Score over par');
  let sort = $('historySort');
  if (sort) {
    let low = sort.querySelector('[value="over-asc"]'),
      high = sort.querySelector('[value="over-desc"]');
    if (low) low.textContent = enabled ? 'Lowest differential first' : 'Best scores first';
    if (high) high.textContent = enabled ? 'Highest differential first' : 'Highest over par';
  }
  updateCoursePickers();
  syncSelectionUI();
  renderCalcBar();
  renderOmittedNotice();
}
function setHandicapMode(enabled) {
  if (settings.useCourseRatings === enabled) return;
  settings.useCourseRatings = enabled;
  if (enabled) {
    ['quickScore', 'scenarioOver', 'estimateOver'].forEach((id) => {
      let input = $(id);
      if (Number(input.value) < 50) input.value = '90';
    });
  } else {
    ['quickScore', 'scenarioOver', 'estimateOver'].forEach((id) => {
      let input = $(id);
      if (Number(input.value) >= 50) input.value = '18';
    });
  }
  saveSettings();
  publishToFriends();
  renderAll();
  sheet?.refresh();
  showToast(enabled ? 'Now using Rating + slope' : 'Now using Over par');
}
function renderDashboard() {
  let e = eligible(),
    c = calc(e),
    prev = e.length > 1 ? calc(e.slice(0, -1)).handicap : null,
    mean = avg(e.map(over)),
    best =
      e
        .filter((r) => Number.isFinite(handicapValue(r)))
        .sort((a, b) => handicapValue(a) - handicapValue(b))[0] || null;
  const scored = e.filter((r) => Number.isFinite(handicapValue(r))).length;
  const others = rounds.length - e.length;
  $('kpis').innerHTML =
    metric(
      'Estimated handicap',
      fmt(c.handicap),
      c.handicap === null
        ? `${c.recordCount} of the 3 scores needed`
        : `Best ${c.best.length} of ${c.recordCount}` +
          (c.adjustment ? `, includes a −${Math.abs(c.adjustment).toFixed(1)} early-record adjustment` : ''),
      { featured: true, help: 'handicap' },
    ) +
    metric(
      'Qualifying rounds',
      e.length,
      (scored < e.length ? `${scored} scored` : 'All scored') + (others ? ` · ${others} not qualifying` : ''),
      { help: 'qualifying' },
    ) +
    metric(
      settings.useCourseRatings ? 'Lowest differential' : 'Best qualifying round',
      best ? signed(handicapValue(best)) : '-',
      best ? `${best.course || 'Course unknown'} | ${dateShort(best.date)}` : 'No rated scores',
    ) +
    metric(
      'Average over par',
      mean === null ? '-' : signed(Number(mean.toFixed(1))),
      prev === null ? 'All qualifying rounds' : `Handicap before your last round: ${fmt(prev)}`,
    );
  let trend = e
    .map((r, i) => ({ date: r.date, val: calc(e.slice(0, i + 1)).handicap }))
    .filter((x) => Number.isFinite(x.val));
  lineChart($('handicapChart'), trend, {
    values: (r) => r.val,
    describe: (r, v) => `Handicap ${fmt(v)} on ${dateShort(r.date)}`,
    ariaLabel: 'Handicap over time',
  });
  lineChart($('scoresChart'), e.slice(-12), {
    values: over,
    describe: (r, v) => `${signed(v)} at ${r.course || 'unknown course'}, ${dateShort(r.date)}`,
    ariaLabel: 'Recent scores over par',
  });
  let pos = positionInfo(e),
    row = pos.filter((r) => r.inBest).sort((a, b) => handicapValue(a) - handicapValue(b) || b.pos - a.pos);
  $('selectedScoresDashboard').innerHTML =
    `<table class="table"><thead><tr><th>Rank</th><th>Round</th><th>Score</th><th>${handicapValueLabel()}</th><th>Window</th><th>Expires in</th></tr></thead><tbody>${row.map((r, i) => `<tr><td><span class="rank">${i + 1}</span></td><td><div class="course" title="${escapeHTML(r.course)}">${escapeHTML(r.course || 'Unknown course')}</div><div class="hint">${dateShort(r.date)}</div></td><td>${r.score}/${r.par}</td><td class="num good">${signed(handicapValue(r))}</td><td>${r.pos}/${r.window}</td><td><span class="pill ${r.left <= 5 ? 'warn' : ''}">${r.left} rounds</span></td></tr>`).join('')}</tbody></table>`;
  let exp = [...pos].sort((a, b) => a.left - b.left).slice(0, 4);
  $('nextExpire').innerHTML =
    exp
      .map(
        (r) =>
          `<div style="padding:9px 0;border-bottom:1px solid #edf2ed"><div class="overline"><span style="font-weight:750;font-size:12px">${escapeHTML(r.course || 'Unknown course')}</span><span class="pill ${r.left <= 5 ? 'warn' : ''}">${r.left} new</span></div><div class="hint">${dateShort(r.date)} | ${Number.isFinite(handicapValue(r)) ? signed(handicapValue(r)) + ' ' + handicapValueLabel().toLowerCase() : 'Course rating missing'} | ${r.inBest ? 'Counted in estimate' : 'Outside current count'}</div></div>`,
      )
      .join('') || '<div class="empty">No qualifying rounds</div>';
  renderQuick();
}
function renderQuick() {
  let raw = $('quickScore').value,
    n = Number(raw),
    course = $('quickCourse').value;
  if (!raw.trim() || !Number.isFinite(n)) {
    $('quickResult').textContent = settings.useCourseRatings
      ? 'Enter a gross score and select a rated course.'
      : 'Enter a score to estimate.';
    return;
  }
  if (settings.useCourseRatings && !course) {
    $('quickResult').textContent =
      'Save a course rating and slope on the Courses page, then choose that course.';
    return;
  }
  let s = simulate(n, course);
  if (s.invalid) {
    $('quickResult').textContent = 'That course needs a saved Course Rating and Slope Rating.';
    return;
  }
  let deltaText =
    s.delta === null
      ? 'Add more qualifying rounds to compare'
      : `(${s.delta > 0 ? '+' : ''}${fmt(s.delta)} change)`;
  $('quickResult').innerHTML =
    `Estimated handicap: <strong style="color:#205a3b">${fmt(s.after.handicap)}</strong> <span class="muted">${deltaText}</span> | ${s.entering ? 'Score enters selected count' : 'Score does not enter selected count'}.`;
}
function renderHistory() {
  let q = $('searchRounds').value.toLowerCase().trim(),
    f = $('qualFilter').value,
    sort = $('historySort').value;
  let data = ordered().filter(
    (r) =>
      (f === 'all' || r.qualifying === (f === 'yes')) &&
      [r.course, r.tee, r.date, dateShort(r.date), r.notes].join(' ').toLowerCase().includes(q),
  );
  data.sort((a, b) =>
    sort === 'date-asc'
      ? a.date.localeCompare(b.date) || a.id.localeCompare(b.id)
      : sort === 'over-asc'
        ? compareHandicap(a, b)
        : sort === 'over-desc'
          ? compareHandicap(a, b, true)
          : sort === 'course-asc'
            ? a.course.localeCompare(b.course)
            : b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
  );
  $('roundsCount').textContent = `${data.length} rounds`;
  $('historyTable').innerHTML =
    `<table class="table"><thead><tr><th>Date</th><th>Course</th><th>Gross</th><th>Par</th><th>${handicapValueLabel()}</th><th>Type</th><th>Notes</th><th>Action</th></tr></thead><tbody>${data.map((r) => `<tr><td>${dateShort(r.date)}</td><td><div class="course">${escapeHTML(r.course || 'Unknown course')}</div><div class="hint">${escapeHTML(r.tee)}${r.holes === 9 ? ' · 9 holes' : ''}${settings.useCourseRatings && Number.isFinite(r.rating) ? ' · ' + escapeHTML(SET_NAMES[r.ratingSet] || '') + ' ' + r.rating + ' / ' + r.slope : ''}</div></td><td class="num">${r.score}</td><td>${r.par}</td><td class="num ${Number.isFinite(handicapValue(r)) ? 'good' : ''}">${Number.isFinite(handicapValue(r)) ? signed(handicapValue(r)) : r.holes === 9 ? '9 holes' : `<button class="btn small" data-rate="${escapeHTML(r.id)}">Rate this tee</button>`}</td><td><span class="pill ${r.qualifying ? '' : 'no'}">${r.holes === 9 ? 'Not counted (9 holes)' : r.qualifying ? 'Qualifying' : 'Non-qualifying'}</span></td><td class="muted" title="${escapeHTML(r.notes)}">${escapeHTML(r.notes || '-')}</td><td><button class="btn small" data-edit="${escapeHTML(r.id)}">Edit</button></td></tr>`).join('')}</tbody></table>${data.length ? '' : '<div class="empty">No matching rounds</div>'}`;
  document.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => openRound(b.dataset.edit)));
}
function renderForecast() {
  let e = eligible(),
    c = calc(e),
    pos = positionInfo(e),
    b = pos.filter((r) => r.inBest).sort((a, b) => a.left - b.left);
  $('forecastKpis').innerHTML =
    metric('Current estimate', fmt(c.handicap), hc.shortRule(settings), { featured: true, help: 'handicap' }) +
    metric(
      'Oldest counted score expires',
      b.length ? b[0].left + ' rounds' : '-',
      b.length ? dateShort(b[0].date) : 'No scores',
    ) +
    metric(
      'Counted scores near expiry',
      b.filter((r) => r.left <= 5).length,
      'Within next 5 qualifying rounds',
    ) +
    metric(
      settings.useCourseRatings ? 'Missing course ratings' : 'Outside the current count',
      settings.useCourseRatings ? c.missing.length : c.other.length,
      settings.useCourseRatings ? 'In the current score window' : 'Eligible replacement candidates',
    );
  $('expiryTable').innerHTML =
    `<table class="table"><thead><tr><th>Course / date</th><th>Score</th><th>${handicapValueLabel()}</th><th>Window pos.</th><th>New rounds until exit</th><th>Remaining</th></tr></thead><tbody>${b.map((r) => `<tr><td><div class="course">${escapeHTML(r.course || 'Unknown course')}</div><div class="hint">${dateShort(r.date)}</div></td><td>${r.score}/${r.par}</td><td class="num good">${signed(handicapValue(r))}</td><td>${r.pos}/${r.window}</td><td><span class="pill ${r.left <= 5 ? 'warn' : ''}">${r.left}</span></td><td style="min-width:110px"><div class="meter"><i style="width:${(r.left / r.window) * 100}%"></i></div></td></tr>`).join('')}</tbody></table>`;
  $('upcomingTable').innerHTML =
    `<table class="table"><thead><tr><th>After new round #</th><th>Round leaving current window</th><th>${handicapValueLabel()}</th><th>Counted now?</th></tr></thead><tbody>${pos.map((r) => `<tr><td class="num">${r.left}</td><td><div class="course">${escapeHTML(r.course || 'Unknown course')}</div><span class="hint">${dateShort(r.date)}</span></td><td class="num">${Number.isFinite(handicapValue(r)) ? signed(handicapValue(r)) : 'Needs rating'}</td><td>${r.inBest ? '<span class="pill warn">Yes</span>' : '<span class="muted">No</span>'}</td></tr>`).join('')}</tbody></table>`;
  $('replacements').innerHTML =
    `<table class="table"><thead><tr><th>Rank outside current count</th><th>Course / date</th><th>${handicapValueLabel()}</th></tr></thead><tbody>${c.other.map((r, i) => `<tr><td>${i + 1}</td><td><div class="course">${escapeHTML(r.course || 'Unknown course')}</div><span class="hint">${dateShort(r.date)}</span></td><td class="num">${signed(handicapValue(r))}</td></tr>`).join('')}</tbody></table>`;
  renderScenario();
}
function scenarioHTML(n, teeKeyValue = '') {
  let s = simulate(n, teeKeyValue),
    courseName = teeProfiles().find((p) => p.key === teeKeyValue)?.name || '';
  if (s.invalid) return '<div class="note">Choose a course with saved Course Rating and Slope Rating.</div>';
  let delta = s.delta,
    deltaLabel =
      delta === null
        ? 'Add more qualifying rounds to compare'
        : delta < -0.0001
          ? fmt(Math.abs(delta)) + ' lower'
          : delta > 0.0001
            ? fmt(delta) + ' higher'
            : 'No change',
    scoreDescription = settings.useCourseRatings
      ? `Gross score ${n} at ${escapeHTML(courseName)}`
      : `${signed(n)} over par`;
  return `<div class="projection"><div class="eyebrow">Projected estimate after one new qualifying round</div><div class="big">${fmt(s.after.handicap)}</div><div class="callout">${deltaLabel}${delta === null ? '' : ' vs ' + fmt(s.before.handicap)}</div><p>${scoreDescription}: ${s.entering ? 'the score enters the selected count.' : 'the score does not enter the selected count.'}</p></div><div class="stats3"><div class="statbox"><div class="n">${s.outgoing && Number.isFinite(handicapValue(s.outgoing)) ? signed(handicapValue(s.outgoing)) : '-'}</div><div class="l">Oldest round removed</div></div><div class="statbox"><div class="n">${s.exitingBest.length}</div><div class="l">Previous selected count displaced</div></div><div class="statbox"><div class="n">${s.newBest.length}</div><div class="l">New selected count entries</div></div></div><div class="section-label">Projected selected count</div><div class="tablewrap"><table class="table"><thead><tr><th>Course</th><th>Round</th><th>${handicapValueLabel()}</th></tr></thead><tbody>${[
    ...s.after.best,
  ]
    .sort((a, b) => handicapValue(a) - handicapValue(b))
    .map(
      (r) =>
        `<tr><td class="course">${escapeHTML(r.course || 'Unknown course')}</td><td>${r.id === 'simulation' ? 'Hypothetical' : dateShort(r.date)}</td><td class="num good">${signed(handicapValue(r))}</td></tr>`,
    )
    .join('')}</tbody></table></div>`;
}
function renderScenario() {
  let raw = $('scenarioOver').value,
    n = Number(raw),
    course = $('scenarioCourse').value;
  if (!raw.trim() || !Number.isFinite(n)) {
    $('scenarioOutput').innerHTML = '<p>Enter a valid score.</p>';
    return;
  }
  if (settings.useCourseRatings && !course) {
    $('scenarioOutput').innerHTML =
      '<p>Select a course with saved ratings. Add course values on the Courses page.</p>';
    return;
  }
  $('scenarioOutput').innerHTML = scenarioHTML(n, course);
}
const openCourses = new Set(); // courses whose tee sets are showing
function renderCourseBreakdown() {
  const includeExcluded = $('includeExcludedRounds').checked;
  const all = ordered();
  const visible = includeExcluded ? all : all.filter((r) => r.qualifying);
  const groups = groupByCourse(visible, handicapValue).sort((a, b) => b.n - a.n || (a.avg ?? Infinity) - (b.avg ?? Infinity));
  const avgText = (v) => (v === null ? '—' : signed(Number(v.toFixed(1))));
  const cells = (g) =>
    `<td>${g.n}</td><td class="num">${avgText(g.avg)}</td><td class="num good">${g.best === null ? '—' : signed(g.best)}</td><td>${dateShort(g.last)}</td>`;
  $('courseBreakdown').innerHTML = groups.length
    ? `<table class="table"><thead><tr><th>Course</th><th>Rounds</th><th>Average</th><th>Best</th><th>Last played</th></tr></thead><tbody>${groups
        .map((g) => {
          const open = openCourses.has(g.key);
          return (
            `<tr><td class="course"><button type="button" class="tee-toggle" data-course-tees="${escapeHTML(g.key)}" aria-expanded="${open}"><span aria-hidden="true">${open ? '▾' : '▸'}</span> ${escapeHTML(g.name)}</button></td>${cells(g)}</tr>` +
            (open ? g.tees.map((t) => `<tr class="tee-sub"><td>${escapeHTML(t.name)} tees</td>${cells(t)}</tr>`).join('') : '')
          );
        })
        .join('')}</tbody></table>`
    : `<div class="empty">${includeExcluded ? 'No rounds recorded yet.' : 'No qualifying rounds yet. Tick “Include non-qualifying rounds” to see the others.'}</div>`;
  $('courseBreakdown')
    .querySelectorAll('[data-course-tees]')
    .forEach((b) => {
      b.onclick = () => {
        const key = b.dataset.courseTees;
        if (!openCourses.delete(key)) openCourses.add(key);
        renderCourseBreakdown();
      };
    });
}
function renderInsights() {
  let e = eligible(),
    eOver = e.map(over),
    metricRounds = settings.useCourseRatings ? e.filter((r) => Number.isFinite(handicapValue(r))) : e,
    metricValues = metricRounds.map(handicapValue),
    l = ordered();
  let last5 = metricRounds.slice(-5).map(handicapValue),
    earlier = metricRounds.slice(-10, -5).map(handicapValue);
  $('insightKpis').innerHTML =
    metric('Rounds recorded', l.length, `${e.length} qualifying, ${l.length - e.length} excluded`, true) +
    metric(
      settings.useCourseRatings ? 'Lowest differential' : 'Lowest over par',
      metricValues.length ? signed(Math.min(...metricValues)) : '-',
      'Best recorded qualifying value',
    ) +
    metric(
      settings.useCourseRatings ? 'Last 5 differential avg' : 'Last 5 avg',
      last5.length ? signed(Number(avg(last5).toFixed(1))) : '-',
      earlier.length
        ? `Previous 5: ${signed(Number(avg(earlier).toFixed(1)))}`
        : 'Recent qualifying performance',
    ) +
    metric(
      'Courses played',
      new Set(l.map((r) => r.course.trim()).filter(Boolean)).size,
      'All recorded rounds',
    );
  let selectScoreRound = (r) => {
    document.querySelectorAll('#allScoresChart .dot').forEach((dot) => {
      let active = dot.dataset.roundId === r.id;
      dot.classList.toggle('selected', active);
      dot.setAttribute('aria-pressed', String(active));
    });
    let differential = courseDifferential(r),
      roundSummary = settings.useCourseRatings
        ? `${dateShort(r.date)} | ${r.score}/${r.par} | ${Number.isFinite(differential) ? signed(differential) + ' differential' : 'Needs course rating'} | ${signed(over(r))} over par`
        : `${dateShort(r.date)} | ${r.score}/${r.par} | ${signed(over(r))} over par`;
    $('scorePointDetails').hidden = false;
    $('scorePointDetails').innerHTML =
      `<div class="detail-copy"><strong>${escapeHTML(r.course || 'Unknown course')}</strong><span class="hint">${roundSummary}</span></div><button class="btn small" data-score-edit>Edit round</button>`;
    $('scorePointDetails').querySelector('[data-score-edit]').onclick = () => openRound(r.id);
  };
  let scoreRounds = settings.useCourseRatings ? e.filter((r) => Number.isFinite(handicapValue(r))) : e;
  $('statsScoreHeading').textContent = settings.useCourseRatings
    ? 'Score differentials across rated rounds'
    : 'Scores across all qualifying rounds';
  lineChart($('allScoresChart'), scoreRounds, {
    values: handicapValue,
    describe: (r, v) =>
      `${dateShort(r.date)} | ${r.course || 'Unknown course'} | ${r.score}/${r.par} | ${signed(v)} ${settings.useCourseRatings ? 'differential' : 'over par'}`,
    onPoint: selectScoreRound,
    ariaLabel: 'Scores over time',
  });
  let buckets = [-Infinity, 10, 15, 20, 25, 30, Infinity],
    names = ['≤10', '11–15', '16–20', '21–25', '26–30', '31+'];
  barChart(
    $('distChart'),
    names,
    names.map((_, i) => eOver.filter((n) => n > buckets[i] && n <= buckets[i + 1]).length),
    {
      onSelect: (index) => {
        if (index === null) {
          $('distributionDetail').innerHTML = '';
          $('distributionDetail').hidden = true;
          return;
        }
        let matching = e
            .filter((r) => over(r) > buckets[index] && over(r) <= buckets[index + 1])
            .sort((a, b) => b.date.localeCompare(a.date)),
          shown = matching.slice(0, 6),
          label = names[index];
        $('distributionDetail').hidden = false;
        $('distributionDetail').innerHTML =
          `<div class="drilldown-head"><span>${label} over par</span><span class="muted">${matching.length} qualifying ${matching.length === 1 ? 'round' : 'rounds'}</span></div>${matching.length ? `<div class="drilldown-list">${shown.map((r) => `<button class="round-chip" data-range-round="${escapeHTML(r.id)}">${dateShort(r.date)} | ${escapeHTML(r.course || 'Unknown course')} | ${signed(over(r))}</button>`).join('')}</div>${matching.length > shown.length ? `<div class="hint" style="margin-top:8px">Showing the 6 most recent rounds.</div>` : ''}` : '<div class="hint" style="margin-top:8px">No qualifying rounds in this range.</div>'}`;
        $('distributionDetail')
          .querySelectorAll('[data-range-round]')
          .forEach(
            (button) =>
              (button.onclick = () => {
                let r = e.find((round) => round.id === button.dataset.rangeRound);
                if (r) selectScoreRound(r);
              }),
          );
      },
    },
  );
  renderCourseBreakdown();
  let totals = new Map();
  l.forEach((r) => {
    let k = r.course || 'Unknown course';
    totals.set(k, (totals.get(k) || 0) + 1);
  });
  let tops = [...totals].sort((a, b) => b[1] - a[1]).slice(0, 8),
    max = Math.max(...tops.map((x) => x[1]), 1);
  $('courseBars').innerHTML = tops
    .map(
      ([name, n]) =>
        `<div class="barrow"><div title="${escapeHTML(name)}" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:650">${escapeHTML(name)}</div><div class="bar"><b style="width:${(n / max) * 100}%"></b></div><div class="num">${n}</div></div>`,
    )
    .join('');
  // Extra statistics (js/insights.js): the handicap after each qualifying round, and going into each one.
  renderExtraStats({
    all: l,
    qualifying: e,
    valueOf: handicapValue,
    label: handicapValueLabel(),
    series: e.map((r, i) => ({ date: r.date, val: calc(e.slice(0, i + 1)).handicap })).filter((x) => Number.isFinite(x.val)),
    before: e.map((_, i) => (i < 1 ? null : calc(e.slice(0, i)).handicap)),
    lineChart: (id, entries, options) => lineChart($(id), entries, options),
    barChart: (id, labels, values, options) => barChart($(id), labels, values, options),
    esc: escapeHTML,
    dateShort,
    today: new Date().toLocaleDateString('en-CA'),
  });
}
function renderCharts() {
  renderDashboard();
  renderInsights();
}
function renderAll() {
  syncModeUI();
  syncRatingSetUI();
  renderDashboard();
  renderHistory();
  renderForecast();
  renderInsights();
  if (currentView === 'courses') library?.refresh();
}
function switchView(v) {
  if (v === 'admin' && role !== 'admin') v = 'dashboard';
  setMobileMenu(false);
  currentView = v;
  document.querySelectorAll('.view').forEach((x) => x.classList.toggle('active', x.id === v));
  document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
  const titles = {
    dashboard: ['Home'],
    rounds: ['Rounds'],
    forecast: ['Forecast'],
    courses: ['Courses'],
    admin: ['Course admin'],
    insights: ['Statistics'],
    play: ['Handi Golf'],
    friends: ['Friends'],
    settings: ['Settings'],
    guide: ['Help'],
  };
  document.body.classList.toggle('on-play', v === 'play');
  $('pageActions').hidden = v === 'friends';
  if (v === 'play' && session) showPlay(session.user, {
    openFriends: () => switchView('friends'),
    openFriendProfile: (uid) => { switchView('friends'); showFriendProfile(uid); },
  });
  else hidePlay();
  if (v === 'friends' && session) showFriends();
  if (v === 'settings') renderSettings();
  if (v === 'courses') library?.refresh();
  if (v === 'admin') admin?.show();
  if (sessionReady && ['dashboard', 'insights'].includes(v)) renderCharts();
  $('pageTitle').textContent = titles[v][0];
  if (sessionReady) {
    renderCalcBar();
    renderOmittedNotice();
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}
function close(id) {
  if (id === 'roundOverlay') sheet?.reset();
  $(id).classList.remove('show');
  document.body.style.overflow = '';
}
function open(id) {
  $(id).classList.add('show');
  document.body.style.overflow = 'hidden';
}
function openRound(id = null, preset = null) {
  let r = id ? rounds.find((x) => x.id === id) : null;
  sheet.open({ round: r, ...(preset || {}) });
  open('roundOverlay');
}
function deleteRoundById(id) {
  const r = rounds.find((x) => x.id === id);
  if (!r || !confirm(`Permanently delete ${dateShort(r.date)} at ${r.course || 'unknown course'}?`)) return;
  fire(fb.deleteRound(session.uid, id), 'delete the round');
  close('roundOverlay');
  showToast('Round deleted');
}
// What the course modules need from the app (null when nobody is signed in).
function courseContext() {
  if (!session) return null;
  return {
    uid: session.uid,
    who: getProfile()?.name || 'Golfer',
    role,
    ratingSet: settings.ratingSet || '',
    ratingMode: settings.useCourseRatings,
    // the app's estimate, for "how many shots do I get"; only a differential-based one means anything per tee
    handicap: settings.useCourseRatings ? calc(eligible()).handicap : null,
    rounds,
    myCourses,
    myRatings,
  };
}
function setRatingSet(set) {
  if (set !== 'men' && set !== 'women') return;
  settings.ratingSet = set;
  saveSettings();
  renderAll();
  sheet?.refresh();
}
function syncRatingSetUI() {
  document.querySelectorAll('input[name="ratingSet"]').forEach((input) => (input.checked = input.value === settings.ratingSet));
  $('ratingSetHint').textContent = settings.ratingSet
    ? `New rounds are scored with ${SET_NAMES[settings.ratingSet]} ratings. Earlier rounds keep the table they were saved with.`
    : 'Not chosen yet. You will be asked the first time you add a round.';
}
// Switching tables only affects new rounds; the player can choose to re-score earlier ones where a rating exists.
function chooseRatingSet(set) {
  const changed = settings.ratingSet && settings.ratingSet !== set;
  setRatingSet(set);
  showToast(`Using ${SET_NAMES[set]} ratings`);
  if (!changed) return;
  const updates = [];
  for (const r of rounds) {
    if (r.holes === 9 || r.ratingSet === set) continue;
    const tee = cd.getTee(r.courseId, r.teeId);
    if (!tee) continue;
    const vid = cd.getVenue(r.courseId)?.id || r.courseId;
    const eff = effectiveRating(tee, set, myRatings.get(myRatingKey(vid, r.teeId, set)));
    if (eff) updates.push({ id: r.id, ratingSet: set, rating: eff.rating, slope: eff.slope, ratingSource: eff.source });
  }
  if (!updates.length) return;
  if (confirm(`Re-score your ${updates.length} earlier ${updates.length === 1 ? 'round' : 'rounds'} with ${SET_NAMES[set]} ratings where the course has them?\n\nOK re-scores them. Cancel leaves them as they were.`))
    fire(cd.updateRoundSnapshots(session.uid, updates), 're-score your rounds');
}
document.querySelectorAll('input[name="ratingSet"]').forEach((input) => input.addEventListener('change', () => chooseRatingSet(input.value)));
function estimateModal() {
  open('estimateOverlay');
  $('estimateOver').value = $('quickScore').value || '18';
  $('estimateCourse').value = $('quickCourse').value;
  renderEstimate();
}
function renderEstimate() {
  let raw = $('estimateOver').value,
    n = Number(raw),
    course = $('estimateCourse').value;
  if (!raw.trim() || !Number.isFinite(n)) {
    $('estimateResult').innerHTML = '<p>Enter a valid score.</p>';
    return;
  }
  if (settings.useCourseRatings && !course) {
    $('estimateResult').innerHTML =
      '<p>Select a course with saved ratings. Add course values on the Courses page.</p>';
    return;
  }
  $('estimateResult').innerHTML = scenarioHTML(n, course);
}
$('estimateCalculate').onclick = renderEstimate;
$('estimateOver').addEventListener('input', renderEstimate);
$('estimateCourse').addEventListener('change', renderEstimate);
$('quickEstimate').onclick = renderQuick;
$('quickScore').addEventListener('input', renderQuick);
$('quickCourse').addEventListener('change', renderQuick);
$('scenarioRun').onclick = renderScenario;
$('scenarioOver').addEventListener('input', renderScenario);
$('scenarioCourse').addEventListener('change', renderScenario);
$('calcSummary').onclick = () => switchView('settings');
$('customSelectionToggle').addEventListener('change', (evt) => {
  settings.useCustomSelection = evt.target.checked;
  saveSettings();
  renderAll();
  showToast(evt.target.checked ? 'Custom score selection enabled' : 'WHS score-count schedule enabled');
});
$('saveCustomSelection').onclick = saveCustomSelection;
$('includeExcludedRounds').addEventListener('change', renderCourseBreakdown);
$('addTop').onclick = () => openRound();
$('estimateTop').onclick = estimateModal;
$('menuToggle').onclick = () => setMobileMenu(!$('sidebar').classList.contains('menu-open'));
$('menuBackdrop').onclick = () => setMobileMenu(false);
let chartWidth = window.innerWidth;
let resizeTimer = 0;
window.addEventListener('resize', () => {
  if (window.innerWidth > 700) setMobileMenu(false);
  if (window.innerWidth === chartWidth) return; // a phone hiding its address bar changes only the height
  chartWidth = window.innerWidth;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => sessionReady && renderCharts(), 200);
});
document.addEventListener('click', (evt) => {
  const mode = evt.target.closest('[data-mode]');
  if (mode) setHandicapMode(mode.dataset.mode === 'rating');
  const rate = evt.target.closest('[data-rate]');
  if (rate) rateRoundTee(rate.dataset.rate);
  if ($('sidebar').classList.contains('menu-open') && !evt.target.closest('#sidebar')) setMobileMenu(false);
});
document.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => switchView(b.dataset.view)));
document.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => switchView(b.dataset.go)));
document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => close(b.dataset.close)));
document.querySelectorAll('.modal-backdrop').forEach((b) =>
  b.addEventListener('mousedown', (e) => {
    if (e.target === b) close(b.id);
  }),
);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-backdrop.show').forEach((b) => close(b.id));
    setMobileMenu(false);
  }
});
['searchRounds', 'qualFilter', 'historySort'].forEach((id) => $(id).addEventListener('input', renderHistory));
function exportJSON() {
  let data = JSON.stringify(currentBackup(), null, 2),
    blob = new Blob([data], { type: 'application/json' }),
    url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = 'handi-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  showToast('Backup downloaded');
}
$('signOutNav').onclick = () => {
  setMobileMenu(false);
  fb.logOut();
};

// ---- Backup import (the Settings page drives the screens; see js/settings.js) ---------
// Reads a backup file and works out what importing it would do, without changing anything.
// `commit()` then performs the import.
async function prepareImport(file) {
  const plan = await buildImportPlan(validateBackup(JSON.parse(await file.text())));
  if (!plan.rounds) throw Error('No rounds with a course name were found in that file.');
  const have = new Set(rawRounds.map((r) => r.id));
  const all = plan.groups.flatMap((g) => g.rounds);
  const overwritten = all.filter((r) => have.has(r.id)).length;
  return {
    file: file.name,
    summary: {
      rounds: plan.rounds,
      newRounds: plan.rounds - overwritten,
      overwritten,
      courses: plan.groups.length,
      newCourses: plan.groups.filter((g) => g.newVenue).length,
      skipped: plan.skipped,
    },
    commit: async () => {
      await cd.writeImport(session.uid, getProfile()?.name || 'Golfer', plan);
      await fb.saveSettings(session.uid, plan.settings);
    },
  };
}

// ---- Start ---------------------------------------------------------------------------
function boot() {
  sheet = createRoundSheet({
    context: courseContext,
    chooseRatingSet,
    fire,
    toast: showToast,
    close: () => close('roundOverlay'),
    deleteRound: deleteRoundById,
  });
  sheet.init();
  library = createLibrary($('courseLibrary'), {
    context: courseContext,
    addRound: (preset) => openRound(null, preset),
    goSettings: () => switchView('settings'),
    fire,
    toast: showToast,
  });
  admin = createAdmin($('adminPanel'), {
    context: courseContext,
    toast: showToast,
    fire,
    searchPlayers: (term) => {
      const backend = getBackend();
      if (!backend) throw new Error('Still loading your account. Try again in a moment.');
      return backend.searchPlayers(term);
    },
    openTee: (venueId, teeId) => {
      switchView('courses');
      library.focusTee(venueId, teeId);
    },
  });
  cd.onCoursesChange(onCoursesChanged);
  initPopover((key) => helpFor(key, { settings, method: selectionMethodText() }));
  initInsights();
  initAuth();
  initSettings({
    exportBackup: exportJSON,
    prepareImport,
    toast: showToast,
    // Stop anything that would write to the account while it is being deleted.
    beforeDelete: pausePublishing,
    afterDeleteFailed: resumePublishing,
  });
  initFriends({
    toast: showToast,
    goSettings: () => switchView('settings'),
    getMine: () => ({
      handicap: calc(eligible()).handicap,
      mode: settings.useCourseRatings ? 'differential' : 'overPar',
    }),
  });
  if (!fb.configured) {
    showAuth('setup');
    return;
  }
  showAuth('loading');
  fb.onUser((user) => (user ? startSession(user) : endSession()));
}
boot();
