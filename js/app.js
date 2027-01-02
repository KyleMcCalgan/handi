import * as fb from './firebase.js?v=20270102-1';
import * as cd from './course-data.js?v=20270102-1';
import {
  teeKey,
  myRatingKey,
  effectiveRating,
  blockFor,
  validProfile,
  validPar,
  cleanName as cleanCourseName,
  docId as courseDocId,
  courseHandicap,
  shotsText,
  sourceLabel,
  sourceClass,
  cardFor,
} from './courses.js?v=20270102-1';
import { createRoundSheet } from './round-sheet.js?v=20270102-1';
import { createLibrary } from './course-library.js?v=20270102-1';
import { createCoursePage } from './course-page.js?v=20270102-1';
import { createAdmin } from './admin.js?v=20270102-1';
import { showPlay, hidePlay, resetPlay } from './play.js?v=20270102-1';
import { initAuth, showAuth, showApp, showInvite } from './auth-ui.js?v=20270102-1';
import { startSocial, stopSocial, subscribeFriends, getFriends, updateRounds, fetchShared, peekShared, pausePublishing, resumePublishing, getProfile, getBackend, subscribeProfile } from './social.js?v=20270102-1';
import { initFriends, setFriends, showFriends, resetFriends, renderFriends } from './friends.js?v=20270102-1';
import { initAccount, renderAccountPage, resetAccount } from './account.js?v=20270102-1';
import { acceptTerms, askTerms, showLegal, showSignedOutLegal } from './legal-view.js?v=20270102-1';
import { initHelpPage } from './help-page.js?v=20270102-1';
import { initImportGuide } from './import-guide.js?v=20270102-1';
import { renderStats, initStats } from './insights.js?v=20270102-1';
import { createEstimator } from './estimator.js?v=20270102-1';
import { roundList, roundGroups } from './round-list.js?v=20270102-1';
import { countedScores, countsAs } from './hole-limit.js?v=20270102-1';
import { roundDetailHTML } from './round-detail.js?v=20270102-1';
import { durationText } from './live.js?v=20270102-1';
import * as hc from './handicap.js?v=20270102-1';
import { scoreRecord } from './stats.js?v=20270102-1';
import { createHome } from './home.js?v=20270102-1';
import { normalizeGoals, goalMode, usualCourses } from './home-stats.js?v=20270102-1';
import { initPopover } from './popover.js?v=20270102-1';
import { helpFor } from './help.js?v=20270102-1';
import { createFormatPicker } from './format-picker.js?v=20270102-1';
import { formatOf } from './formats.js?v=20270102-1';
import { modeSwitch } from './mode-switch.js?v=20270102-1';
import { validHoleScores, holesMatchScore } from './prince.js?v=20270102-1';
import { validPutts, validFairways, puttsProblem, roundHoleStats } from './hole-stats.js?v=20270102-1';
import { createConnection, createFreshStart, isRefused, barText, savedText, backText } from './connection.js?v=20270102-1';
import { scorecardTable } from './scorecard.js?v=20270102-1';
import { ENTRY_STYLES, entryStyle, setEntryStyle } from './hole-view.js?v=20270102-1';
import { isScorecardFile, planScorecards } from './scorecard-import.js?v=20270102-1';
import { initPrince, renderPrince } from './prince-view.js?v=20270102-1';
import { initHoles, renderHoles } from './holes-view.js?v=20270102-1';
import { initPace, renderPace } from './pace-view.js?v=20270102-1';
import { createVersus } from './versus-view.js?v=20270102-1';
import { createGameStats } from './games-record-view.js?v=20270102-1';
import { lostFields, lostOf } from './lost-balls.js?v=20270102-1';
import { initYardage, renderYardage, resetYardage } from './yardage-view.js?v=20270102-1';
import { normalizeClub, validUnit, UNIT_NAMES, MAX_CLUBS } from './yardage.js?v=20270102-1';
import { createLive } from './live-view.js?v=20270102-1';
import { readCode } from './joining.js?v=20270102-1';
import { createPlayerPicker } from './player-picker.js?v=20270102-1';
import { createJoining } from './join-view.js?v=20270102-1';
import { initScorecards, showScorecards, renderScorecards } from './scorecards-view.js?v=20270102-1';
import { initMobile, showBottomNav, showPanel } from './mobile.js?v=20270102-1';
import { initOffline } from './offline.js?v=20270102-1';
import { initInstall } from './install-view.js?v=20270102-1';
import { initUpdate } from './update-view.js?v=20270102-1';
import { initNotify, startNotify, stopNotify, leaveNotify, notifyInvite, notifyStarted, notifyRound, notifyReady, notifyFriend } from './notify-view.js?v=20270102-1';
import { keepSplash, forgetSplash } from './splash.js?v=20270102-1';
import { showToast, confirmDialog, alertDialog, withUndo } from './dialog.js?v=20270102-1';
import { createCelebration } from './celebrate-view.js?v=20270102-1';
import { createSharing } from './playing-share.js?v=20270102-1';
import { createPlayingNow } from './playing-now.js?v=20270102-1';
import { fetchPlaying } from './playing-firebase.js?v=20270102-1';
import { homeHTML as playingHomeHTML } from './playing.js?v=20270102-1';
import { evaluateSafely } from './badges.js?v=20270102-1';
import { encodeCounts, cleanPins } from './badge-list.js?v=20270102-1';
import { validPlayed } from './played.js?v=20270102-1';
import { createKeeper } from './played-keeper.js?v=20270102-1';
import { createBadgesPage, roundBadgesHTML } from './badges-view.js?v=20270102-1';
import { createBadgeMoment } from './badges-moment.js?v=20270102-1';
import { gamesHelpHTML, guideHTML } from './games-view.js?v=20270102-1';
import { startTrail, resetTrail, pushPage, replacePage, stayOn, arrived, pageBefore, backLabel, keepScroll, scrollHere } from './trail.js?v=20270102-1';

let rounds = []; // derived: this user's rounds
let settings = {
  useCourseRatings: false,
  useCustomSelection: false,
  customBestCount: 8,
  customWindowCount: 20,
  ratingSet: null, // 'men' | 'women': which published rating table scores this player
  distanceUnit: null, // 'm' | 'yd': how the yardage book shows distances (metres until chosen)
  goals: {}, // the target handicap for each way of calculating (js/home-stats.js)
};
let currentView = 'dashboard';
let currentHash = '#home';
let currentParam = null; // the extra part of its address
let detailId = ''; // the round open on its own page
let courseAt = { id: '' }; // the course open on its own page: { id, tab?, tee? }
let flowFrom = { view: 'rounds', param: null }; // where Add round was opened from, to go back there
let analysisTab = 'forecast';
let estimators = []; // the Forecast tab's and the pop-up's

// Live Firestore data (the data model is described in firebase.js and js/course-data.js)
let session = null; // { uid, email, user, stop }
let stopFriendsWatch = null;
let sessionReady = false;
let role = 'none'; // 'admin' | 'adder' | 'none'
let myCourses = new Map(); // venueId -> { starred? }: venues this user has starred
let myRatings = new Map(); // venue__tee__set -> { rating, slope }: this user's own values
let rawRounds = []; // this user's round documents
let clubs = null; // the yardage book; null until it has loaded
let clubsFailed = false;
let loaded = {};
let libraryKey = ''; // which venues have been preloaded
let home = null; // the Home page (js/home.js)
let sheet = null; // the Add Round sheet
let library = null; // the Courses page
let coursePage = null; // one of your courses on its own page (js/course-page.js)
let admin = null; // the Admin page
let live = null; // the live round (js/live-view.js)
let joining = null; // joining scorecards (js/join-view.js)
let picker = null; // the window for adding players (js/player-picker.js)
let formatPicker = null; // the window for choosing a game (js/format-picker.js)
let popover = null; // what an "i" circle says (js/popover.js)
let friendsWaiting = 0; // friend requests to answer
let liveFrom = null; // where the live round was opened from
let celebration = null; // when a new round lowers the handicap (js/celebrate-view.js)
let versus = null; // you against your friends (js/versus-view.js)
let gameStats = null; // the games on your scorecards (js/games-record-view.js)
let keeper = null; // the notes on your rounds that the badges need, and the pins (js/played-keeper.js)
let badgesPage = null; // the Badges page (js/badges-view.js)
let moment = null; // the badges of a new round (js/badges-moment.js)
const OVER = ['guideOverlay', 'pointsOverlay', 'chooserOverlay']; // windows that open over another one, the topmost first: the one under them stays
const cameFrom = {}; // what had the focus when one of those was opened
let badgeCache = null; // what evaluate() gave, until the rounds, their courses or their cards change
let roundsConfirmed = false; // the server has answered with the rounds, not only this device's copy
let settingsConfirmed = false; // and with the settings
const connection = createConnection({
  onChange: ({ status, waiting, back }) => {
    const text = session ? barText({ status, waiting }) : '';
    $('offlineBar').textContent = text;
    $('offlineBar').hidden = !text;
    $('offlineBar').classList.toggle('syncing', status === 'syncing');
    if (back && session) showToast(backText(back.rounds));
    if (status === 'online') loadMissingCourses();
    badgesChanged(); // what is written depends on being online
    if (sessionReady) renderAll(); // the "Waiting to sync" marks
  },
});
const freshStart = createFreshStart({ storage: () => window.sessionStorage, reload: () => window.location.reload() });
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
// A course's id after merges, and the 18 pars and stroke indexes on its scorecard (null without one).
const venueIdOf = (id) => cd.getVenue(id)?.id || id;
const parsOf = (r) => cardFor(cd.getVenue(r.courseId))?.pars || null;
const strokeIndexOf = (r) => cardFor(cd.getVenue(r.courseId))?.strokeIndex || null;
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
    holeScores: r.holes !== 9 && validHoleScores(r.holeScores) ? r.holeScores : null,
    putts: r.holes !== 9 && validPutts(r.putts) ? r.putts : null,
    fairways: r.holes !== 9 && validFairways(r.fairways) ? r.fairways : null,
    ...lostFields(r),
    scorecardId: String(r.scorecardId || ''),
    played: r.played || null,
  }));
  limitHoles();
}
// Limits very high holes for the handicap (js/hole-limit.js). True when a round now counts as something else, which also
// happens when a course's stroke indexes load.
function limitHoles() {
  const counted = countedScores(ordered(), settings, strokeIndexOf);
  let changed = false;
  for (const r of rounds) {
    const next = counted.get(r.id);
    if (JSON.stringify(next) !== JSON.stringify(r.counted)) changed = true;
    r.counted = next;
  }
  return changed;
}
// Renders once every listener has delivered its first snapshot, then on every change.
function onDataChange() {
  if (!session || !loaded.settings || !loaded.rounds || !loaded.mine || !loaded.ratings || !loaded.role) return;
  rebuild();
  preloadLibrary();
  badgesChanged();
  publishToFriends();
  keepSplashLines();
  if (!sessionReady) {
    sessionReady = true;
    openWaitingJoin();
    startTrail(isOver); // a link may have been followed on the sign-in screen
    goToHash({ history: 'replace' });
    showApp();
  }
  $('adminNavGroup').hidden = role !== 'admin';
  updateBadges();
  renderAccount();
  renderAll();
  celebration.check();
  safely(() => moment.check()); // after it: the badges wait for the handicap celebration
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
// A course that could not be read, with no signal for one, is asked for again once there is a connection.
function loadMissingCourses() {
  if (!sessionReady || coursesKnown()) return;
  libraryKey = '';
  preloadLibrary();
}
const coursesKnown = () => rounds.every((r) => !r.courseId || cd.venueKnown(r.courseId));
// ---- Badges ----------------------------------------------------------------
const venueOf = (r) => venueIdOf(r.courseId);
// Badges are an extra: a fault in them must not keep anybody on the splash screen or stop a page or a save.
function safely(fn, otherwise) {
  try {
    return fn();
  } catch (error) {
    console.warn('badges', error);
    return otherwise;
  }
}
const evaluateRounds = (list) => evaluateSafely(list, { parsOf, venueOf, notes: () => keeper.notes() });
/** Every badge of your rounds (js/badges.js). Worked out when asked for, and only then. */
const badgeResult = () => (badgeCache ||= evaluateRounds(ordered()));
/** Rounds, courses or cards changed. */
function badgesChanged() {
  badgeCache = null;
  safely(() => keeper?.changed());
}
/** The notes, the pins or "seen" changed (js/played-keeper.js), so it must not be told. */
function badgesKept() {
  badgeCache = null;
  if (!sessionReady) return;
  renderBadges();
  renderRoundDetail();
  if (currentView === 'friends') renderFriends();
  publishToFriends();
}
function renderBadges() {
  if (currentView === 'badges') safely(() => badgesPage.render());
}
/** What friends see of them. Null while not everything has loaded: js/social.js then waits, and asks `late` at last. */
function sharedBadges(late) {
  const known = keeper.loaded() && coursesKnown() && live?.cards() && joining?.cards();
  if (!known && !late) return null;
  const { counts, failed } = badgeResult();
  if (failed) return false; // not known is not the same as none
  return { badges: encodeCounts(counts), pins: cleanPins(keeper.pins(), counts) };
}
let courseRefresh = 0;
function onCoursesChanged() {
  clearTimeout(courseRefresh);
  courseRefresh = setTimeout(() => {
    if (!sessionReady) return;
    badgesChanged();
    if (limitHoles()) keepSplashLines();
    publishToFriends(); // the badges may differ even when no score counts differently
    renderAll();
  }, 120);
}
// The line for the next time Handi opens (js/splash.js).
const keepSplashLines = () => session && keepSplash(session.uid, eligible(), settings, new Date().toLocaleDateString('en-CA'));
// What friends see is built from these rounds and your handicap (js/social.js and js/profile.js).
function publishToFriends() {
  if (!session) return;
  updateRounds({
    rounds: rounds.filter((r) => r.holes !== 9),
    handicap: calc(eligible()).handicap,
    mode: settings.useCourseRatings ? 'differential' : 'overPar',
    detailedRounds,
    badges: sharedBadges,
  });
}
// Every round with what a friend needs to read it: its value, whether it counts, and the handicap just after it.
function detailedRounds() {
  const e = eligible();
  const counted = new Set(calc(e).best.map((r) => r.id));
  const after = new Map(hc.handicapSeries(e, settings).map((x) => [x.id, x.val]));
  return rounds.map((r) => {
    const value = handicapValue(r);
    return { ...r, value: Number.isFinite(value) ? value : null, counts: counted.has(r.id), after: after.has(r.id) ? after.get(r.id) : null };
  });
}
function updateFriendsBadge(list) {
  friendsWaiting = list.filter((f) => f.status === 'incoming').length;
  updateBadges();
}
// The menu: friend requests, scorecard invites, and both together on More.
function updateBadges() {
  const cards = joining?.waiting() || 0;
  for (const [cls, waiting] of [['friends-badge', friendsWaiting], ['cards-badge', cards], ['more-badge', friendsWaiting + cards]]) {
    document.querySelectorAll('.' + cls).forEach((badge) => {
      badge.hidden = waiting === 0;
      badge.textContent = String(waiting);
    });
  }
}
// Home's panels: the round being scored, invites to scorecards, and scores to add.
function renderLiveHome() {
  $('liveHome').innerHTML = live && joining ? live.homeHTML() + joining.homeHTML() + playingLine() : '';
}
function renderAccount() {
  if (!session) return;
  const name = getProfile()?.name || String(session.email).split('@')[0];
  $('accountName').textContent = name;
  $('accountInitial').textContent = name.trim().charAt(0).toUpperCase() || '?';
  $('accountStatus').textContent = session.email;
}
function setAccountMenu(open) {
  $('accountMenu').hidden = !open;
  $('accountToggle').setAttribute('aria-expanded', String(open));
}
$('termsOk').onclick = () => session && acceptTerms(session.uid);
function startSession(user) {
  if (session?.uid === user.uid) return;
  stopSession();
  signedOut = false;
  showSignedOutLegal('');
  session = { uid: user.uid, email: user.email || user.displayName || 'your account', user, stop: null };
  askTerms(user.uid);
  forgetSplash(user.uid); // somebody else's
  showAuth('loading');
  startSocial(user, notifyFriend);
  stopFriendsWatch = subscribeFriends((list) => {
    setFriends(list);
    safely(() => versus.update());
    updateFriendsBadge(list);
    joining?.paint();
    sharing.changed();
    lookAtFriends();
  });
  const uid = user.uid;
  const mine = session;
  cd.watchMyRole(
    uid,
    (r) => {
      if (session !== mine || (loaded.role && r === role)) return;
      role = r;
      loaded.role = true;
      onDataChange();
    },
    () => session === mine,
  );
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
    clubs: (list) => {
      clubs = list.map(normalizeClub).filter(Boolean);
      clubsFailed = false;
      renderYardageBook();
    },
    connection: (state) => {
      const confirmed = !state.fromCache;
      const news = confirmed !== roundsConfirmed;
      roundsConfirmed = confirmed;
      connection.rounds(state);
      if (news) badgesChanged();
    },
    settingsConfirmed: () => {
      settingsConfirmed = true;
      badgesChanged(); // what is filled in depends on them
    },
    clubsError: (error) => {
      console.error(error);
      clubsFailed = true;
      renderYardageBook();
    },
    loaded: () => freshStart.loaded(),
    error: (error) => {
      console.error(error);
      if (isRefused(error) && freshStart.once(uid)) return;
      showAuth('error', 'We could not load your data. ' + fb.describeError(error));
    },
  });
  renderAccount();
  live.start(uid);
  joining.start(uid);
  safely(() => keeper.start(uid));
  safely(() => versus.start(uid));
  safely(() => gameStats.start());
  sharing.start(uid);
  startNotify(uid);
}
function stopSession() {
  celebration?.reset();
  safely(() => moment?.reset());
  safely(() => keeper?.stop());
  safely(() => badgesPage?.reset());
  badgeCache = null;
  roundsConfirmed = false;
  settingsConfirmed = false;
  live?.stop();
  joining?.stop();
  sharing.stop();
  safely(() => versus.stop());
  safely(() => gameStats.stop());
  playingNow.reset();
  home?.reset();
  picker?.reset();
  formatPicker?.reset();
  updateBadges();
  resetPlay();
  stopFriendsWatch?.();
  stopFriendsWatch = null;
  stopSocial();
  resetFriends();
  resetAccount();
  session?.stop?.();
  session = null;
  sessionReady = false;
  connection.reset();
  $('offlineBar').hidden = true;
  loaded = {};
  rawRounds = [];
  rounds = [];
  role = 'none';
  myCourses = new Map();
  myRatings = new Map();
  clubs = null;
  clubsFailed = false;
  resetYardage();
  libraryKey = '';
  cd.resetCourseCache();
  sheet?.reset();
  library?.reset();
  coursePage?.reset();
  admin?.reset();
  settings = normalizeSettings();
  estimators = [];
  buildEstimators();
}
// A scorecard link opened while signed out. The address keeps it through signing in or up on the same page; this copy is
// for somebody who closes the page on the way (to read an email, say) and opens Handi again within a day.
let signedOut = false; // known to be signed out, not still finding out
const JOIN_KEY = 'handi.join';
const JOIN_KEPT_MS = 24 * 60 * 60 * 1000;
const joinCode = () => {
  const { view, param } = routeFromHash();
  return view === 'join' ? readCode(param.code) : '';
};
function waitingJoin() {
  const code = joinCode();
  try {
    if (code) localStorage.setItem(JOIN_KEY, JSON.stringify({ code, at: Date.now() }));
    const kept = JSON.parse(localStorage.getItem(JOIN_KEY));
    return code || (kept && Date.now() - kept.at < JOIN_KEPT_MS ? readCode(kept.code) : '');
  } catch {
    return code;
  }
}
function forgetJoin() {
  try {
    localStorage.removeItem(JOIN_KEY);
  } catch {
    /* storage blocked: nothing was kept */
  }
}
function openWaitingJoin() {
  const code = waitingJoin();
  forgetJoin();
  if (code && routeFromHash().view === 'dashboard') replacePage('#' + hashFor('join', { code }));
}
function endSession() {
  // After signing out the next player starts on Home. An address opened while signed out is kept, and so is a scorecard
  // link that has not opened yet: another tab may just have been opened with it.
  if (session) resetTrail(window.location.pathname + window.location.search);
  stopSession();
  forgetSplash();
  stopNotify();
  signedOut = true;
  showAuth('signedOut');
  showSignedOutPage();
}
// The sign-in screen, or the privacy notice or terms when the address asks for one. A link can change it at any time.
function showSignedOutPage() {
  const { view } = routeFromHash();
  showSignedOutLegal(isLegal(view) ? view : '');
  showInvite(waitingJoin());
}
// Fire-and-forget: Firestore resolves a write only when the server confirms it (never, while offline),
// and the listeners above already show local writes immediately, so the UI never waits on this.
function fire(promise, what) {
  promise.catch((error) => {
    console.error(error);
    alertDialog('Could not ' + what, fb.describeError(error));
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
    rounds: rounds.map(({ id, date, course, courseId, tee, teeId, holes, ratingSet, score, par, qualifying, notes, rating, slope, ratingSource, holeScores, putts, fairways, lost, lostTotal, scorecardId, played }) => ({
      id, date, course, courseId, tee, teeId, holes, ratingSet, score, par, qualifying, notes, rating, slope, ratingSource,
      ...(holeScores ? { holeScores } : {}),
      ...(putts ? { putts } : {}),
      ...(fairways ? { fairways } : {}),
      ...lostFields({ holes, lost, lostTotal }),
      ...(scorecardId ? { scorecardId } : {}),
      ...(validPlayed(played) ? { played } : {}),
    })),
    myRatings: own,
    clubs: clubs || [],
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
    settings: { ...backup.settings, ratingSet: backup.settings.ratingSet || settings.ratingSet, distanceUnit: backup.settings.distanceUnit || settings.distanceUnit, goals: { ...settings.goals, ...backup.settings.goals } },
    clubs: backup.clubs,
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
      for (const key of ['holeScores', 'putts', 'fairways', 'scorecardId', 'played']) if (r[key]) round[key] = r[key];
      Object.assign(round, lostFields(r));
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
      holeScores: Number(r.holes) !== 9 && validHoleScores(r.holeScores) && holesMatchScore(r.holeScores, r.score, r.par) ? r.holeScores : null,
      putts: Number(r.holes) !== 9 && validPutts(r.putts) && !puttsProblem(r.putts, { score: Number(r.score) }) ? r.putts : null,
      fairways: Number(r.holes) !== 9 && validFairways(r.fairways) ? r.fairways : null,
      ...lostFields({ holes: Number(r.holes) === 9 ? 9 : 18, lost: r.lost, lostTotal: r.lostTotal }),
      scorecardId: typeof r.scorecardId === 'string' ? r.scorecardId.slice(0, 100) : '',
      played: validPlayed(r.played) ? r.played : null,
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
    distanceUnit: validUnit(raw?.distanceUnit),
    goals: normalizeGoals(raw?.goals),
  };
}
function validateBackup(data) {
  if (Array.isArray(data))
    return { rounds: validate(data), courseRatings: {}, clubs: [], settings: normalizeSettings() };
  if (!data || (data.version !== 2 && data.version !== 3) || !Array.isArray(data.rounds)) throw Error('Unsupported backup format');
  return {
    rounds: validate(data.rounds),
    courseRatings: data.version === 2 ? validateCourseRatings(data.courseRatings || {}) : {},
    clubs: Array.isArray(data.clubs) ? data.clubs.map(normalizeClub).filter(Boolean).slice(0, MAX_CLUBS) : [],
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
  return 'WHS score-count schedule: 3–5 scores use the lowest 1; 6–8 use 2; 9–11 use 3; 12–14 use 4; 15–16 use 5; 17–18 use 6; 19 use 7; 20 uses 8 of the latest 20. Early-record offsets apply in Rating + Slope mode. Very high holes are limited to net double bogey; other WHS safeguards are not included.';
}
function syncSelectionUI() {
  let enabled = settings.useCustomSelection;
  $('customSelectionToggle').checked = enabled;
  $('customSelectionFields').hidden = !enabled;
  $('customBestCount').value = settings.customBestCount;
  $('customWindowCount').value = settings.customWindowCount;
  $('selectionSummary').textContent = enabled
    ? `Best ${settings.customBestCount} of your latest ${settings.customWindowCount} qualifying rounds.`
    : 'WHS schedule: up to the best 8 of your latest 20 qualifying rounds.';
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
  limitHoles();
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
  if (settings.useCourseRatings && !Number.isFinite(hc.roundDifferential(synthetic)))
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
// On a phone the menu is a sheet that slides up from the bottom bar's "More".
function setMobileMenu(open) {
  const sidebar = $('sidebar');
  const button = $('moreToggle');
  const wasOpen = sidebar.classList.contains('menu-open');
  sidebar.classList.toggle('menu-open', open);
  document.body.classList.toggle('menu-open', open);
  button.setAttribute('aria-expanded', String(open));
  $('menuBackdrop').hidden = !open;
  if (!open && wasOpen && document.activeElement?.closest('#sidebarMenu')) button.focus({ preventScroll: true });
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
const openTeePage = (id, tee) => switchView('courseDetail', { param: { id, tab: 'tees', tee } });
function rateRoundTee(roundId) {
  const r = rounds.find((x) => x.id === roundId);
  if (!r) return;
  openTeePage(r.courseId, r.teeId);
}
const rulesText = () => (settings.useCourseRatings && settings.ratingSet ? `${SET_NAMES[settings.ratingSet]} ratings · ` : '') + hc.shortRule(settings);
// The mode switch and the one-line summary beside it, on every page the mode changes. Home has them in the handicap
// card, once there is one.
function renderCalcBar() {
  const show = ['rounds', 'forecast', 'insights'].includes(currentView) || (currentView === 'dashboard' && !rounds.length);
  $('calcBar').hidden = !show;
  $('calcSwitch').innerHTML = modeSwitch(settings.useCourseRatings);
  $('settingsSwitch').innerHTML = modeSwitch(settings.useCourseRatings);
  $('calcSummary').textContent = rulesText();
  $('calcSummary').setAttribute('aria-label', `Calculation settings: ${$('calcSummary').textContent}`);
  $('ruleLine').textContent = 'Counting: ' + (settings.useCustomSelection ? `your best ${settings.customBestCount} of the latest ${settings.customWindowCount} qualifying rounds.` : 'the WHS schedule, up to the best 8 of your latest 20 qualifying rounds.');
}
// ---- Estimator -------------------------------------------------------------
function defaultProfileKey() {
  const list = teeProfiles();
  const latest = [...eligible()].reverse().find((r) => list.some((p) => p.key === teeKey(r.courseId, r.teeId)));
  return latest ? teeKey(latest.courseId, latest.teeId) : list[0]?.key || '';
}
function buildEstimators() {
  estimators = [$('forecastEstimator'), $('modalEstimator')].map((root) =>
    createEstimator(root, {
      ratingMode: () => settings.useCourseRatings,
      profiles: teeProfiles,
      defaultKey: defaultProfileKey,
      result: scenarioHTML,
    }),
  );
}
function scenarioHTML(n, teeKeyValue = '') {
  const s = simulate(n, teeKeyValue);
  if (s.invalid) return '<div class="note">Choose a course with a rating.</div>';
  const delta = s.delta;
  const change =
    delta === null ? 'Add more qualifying rounds to compare' : Math.abs(delta) < 0.05 ? 'No change' : `${fmt(Math.abs(delta))} ${delta < 0 ? 'lower' : 'higher'} than ${fmt(s.before.handicap)}`;
  const dropped = s.outgoing && Number.isFinite(handicapValue(s.outgoing)) ? ` Your ${signed(handicapValue(s.outgoing))} from ${dateShort(s.outgoing.date)} drops out of the window.` : '';
  return `<div class="projection"><div class="projection-label">Handicap after this round</div><div class="big">${fmt(s.after.handicap)}</div><div class="callout">${change}</div>
    <p>${s.entering ? 'This score would count.' : 'This score would not count.'}${dropped}</p></div>`;
}
// ---- Home ------------------------------------------------------------------
const listContext = () => ({ ratingMode: settings.useCourseRatings, value: handicapValue, signed, dateShort, esc: escapeHTML, handicap: calc(eligible()).handicap, waiting: connection.isWaiting });
// A tee set as "What do I need to shoot?" needs it, or null without a rating (or, in Over par mode, a par). The latest
// round there fills in for tees that have not loaded.
function placeOf(id, teeId) {
  const venueId = venueIdOf(id);
  const venue = cd.getVenue(venueId);
  const tee = cd.getTee(venueId, teeId);
  const set = settings.ratingSet;
  const last = ordered().findLast((r) => r.holes !== 9 && venueIdOf(r.courseId) === venueId && r.teeId === teeId);
  let eff = set && tee ? effectiveRating(tee, set, myRatings.get(myRatingKey(venueId, teeId, set))) : null;
  if (!eff && last && last.ratingSet === set && Number.isFinite(last.rating)) eff = last;
  const card = cardFor(venue)?.pars;
  const par = eff?.par || last?.par || (card?.length === 18 ? card.reduce((a, b) => a + b, 0) : null) || (tee && (blockFor(tee, 'men') || blockFor(tee, 'women'))?.par) || null;
  if (settings.useCourseRatings ? !eff : !par) return null;
  return { venueId, teeId, name: venue?.name || last?.course || '', tee: tee?.name || last?.tee || '', par, rating: eff?.rating ?? null, slope: eff?.slope ?? null };
}
function homeData() {
  const e = eligible();
  const all = ordered();
  const played = all.filter((r) => r.holes !== 9 && r.courseId && r.teeId).map((r) => ({ venueId: venueIdOf(r.courseId), teeId: r.teeId, date: r.date }));
  return {
    settings,
    rules: rulesText(),
    rounds: all,
    eligible: e,
    usual: usualCourses(played.filter((r) => placeOf(r.venueId, r.teeId))).map((x) => placeOf(x.venueId, x.teeId)),
    series: hc.handicapSeries(e, settings),
    before: goingIn(e),
  };
}
// The handicap going into each qualifying round.
const goingIn = (e) => e.map((_, i) => (i < 1 ? null : calc(e.slice(0, i)).handicap));
function renderDashboard() {
  renderLiveHome();
  home.render();
}
function openWhatIf() {
  estimators[1]?.refresh();
  open('estimateOverlay');
}
function openStatistics(panel) {
  switchView('insights');
  if (panel) showPanel($(panel).closest('.panel'));
}
function saveGoal(goal) {
  const mode = goalMode(settings);
  const had = settings.goals[mode];
  const goals = { ...settings.goals };
  if (goal) goals[mode] = goal;
  else delete goals[mode];
  const put = (value) => {
    settings.goals = value;
    saveSettings();
    renderDashboard();
  };
  const before = settings.goals;
  put(goals);
  if (goal) showToast(had ? 'Goal changed' : 'Goal set');
  else withUndo('Goal removed', () => put(before));
}
// ---- Rounds ----------------------------------------------------------------
function activeFilters() {
  return ($('searchRounds').value.trim() ? 1 : 0) + ($('qualFilter').value !== 'all' ? 1 : 0) + ($('historySort').value !== 'date-desc' ? 1 : 0);
}
function renderHistory() {
  const q = $('searchRounds').value.toLowerCase().trim();
  const f = $('qualFilter').value;
  const sort = $('historySort').value;
  const data = ordered().filter(
    (r) => (f === 'all' || r.qualifying === (f === 'yes')) && [r.course, r.tee, r.date, dateShort(r.date), r.notes].join(' ').toLowerCase().includes(q),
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
  const n = activeFilters();
  $('filterCount').hidden = !n;
  $('filterCount').textContent = String(n);
  $('roundsCount').textContent = `${data.length} ${data.length === 1 ? 'round' : 'rounds'}`;
  const dated = sort === 'date-desc' || sort === 'date-asc';
  $('historyTable').innerHTML = data.length
    ? dated
      ? roundGroups(data, listContext())
      : roundList(data, listContext())
    : rounds.length
      ? '<div class="empty">No matching rounds. <button type="button" class="link-btn" id="filterResetInline">Clear filters</button></div>'
      : `<div class="panel stack welcome"><h2>No rounds yet</h2><p>Add your first round to start your history.</p><button type="button" class="btn primary" data-add-round-home>Add round</button></div>`;
}
function setFiltersOpen(open) {
  $('roundFilters').hidden = !open;
  $('filterToggle').setAttribute('aria-expanded', String(open));
}
function resetFilters() {
  $('searchRounds').value = '';
  $('qualFilter').value = 'all';
  $('historySort').value = 'date-desc';
  renderHistory();
}
// ---- One round on its own page ---------------------------------------------
function roundInfo(r) {
  const e = eligible();
  const all = ordered();
  const value = handicapValue(r);
  const c = calc(e);
  let status;
  if (r.holes === 9) status = { tone: 'off', title: 'Not counted', text: '9-hole rounds are recorded but do not count towards the estimate yet.' };
  else if (!r.qualifying) status = { tone: 'off', title: 'Not counted', text: 'This round is marked as not qualifying.' };
  else if (settings.useCourseRatings && !Number.isFinite(value)) status = { tone: 'off', title: 'Not counted yet', text: 'These tees have no rating, so there is no differential. Add a rating to include this round.' };
  else {
    const pos = positionInfo(e).find((p) => p.id === r.id);
    if (!pos) status = { tone: 'off', title: 'Not counted', text: `It is older than your latest ${c.window} qualifying rounds.` };
    else if (pos.inBest) status = { tone: 'good', title: 'Counts towards your handicap', text: `One of your best ${c.best.length} scores. It drops out after ${pos.left} more qualifying ${pos.left === 1 ? 'round' : 'rounds'}.` };
    else status = { tone: 'plain', title: 'In your window, not counted', text: `It is among your latest ${c.window} qualifying rounds but not one of your best ${c.best.length}.` };
  }
  let after = null;
  const at = e.findIndex((x) => x.id === r.id);
  if (at >= 0) {
    const now = calc(e.slice(0, at + 1)).handicap;
    const before = at > 0 ? calc(e.slice(0, at)).handicap : null;
    after = { value: now, delta: now !== null && before !== null ? now - before : null };
    if (now === null) after = null;
  }
  const here = r.holes !== 9 && r.courseId && r.teeId ? scoreRecord(all.filter((x) => venueIdOf(x.courseId) === venueIdOf(r.courseId) && x.teeId === r.teeId), r) : null;
  const mineSource = r.ratingSource === 'mine';
  const ratingLine = r.ratingSet && Number.isFinite(r.rating) ? `${SET_NAMES[r.ratingSet]} ${r.rating} / ${r.slope}` : '';
  const ratingTag = ratingLine
    ? mineSource
      ? '<span class="tag mine">Your own values</span>'
      : `<span class="tag ${sourceClass(r.ratingSource)}">${escapeHTML(sourceLabel(r.ratingSource))}</span>`
    : '';
  let shots = '';
  if (settings.useCourseRatings && Number.isFinite(r.rating) && r.holes !== 9) {
    const n = courseHandicap(c.handicap, r.rating, r.slope, r.par);
    shots = n === null ? '' : shotsText(n);
  }
  const i = all.findIndex((x) => x.id === r.id);
  const holesCard = cardFor(cd.getVenue(r.courseId));
  return {
    round: r,
    ratingMode: settings.useCourseRatings,
    value,
    ratingLine,
    ratingTag,
    status,
    after,
    here,
    shots,
    holesTable: r.holeScores || r.putts || r.fairways || r.lost ? scorecardTable(holesCard, { vsPar: r.holeScores, total: r.score, putts: r.putts, fairways: r.fairways, lost: r.lost }) : '',
    holeStats: roundHoleStats(r, holesCard?.pars),
    lost: lostOf(r),
    took: r.played?.minutes ? durationText(r.played.minutes) : '',
    limited: r.counted?.[settings.useCourseRatings ? 'rating' : 'overPar']?.holes || [],
    waiting: connection.isWaiting(r.id),
    scorecard: r.scorecardId,
    backLabel: backLabel('Rounds'),
    older: i > 0 ? all[i - 1].id : '',
    newer: i >= 0 && i < all.length - 1 ? all[i + 1].id : '',
    esc: escapeHTML,
    signed,
    dateShort,
  };
}
function renderRoundDetail() {
  if (currentView !== 'roundDetail') return;
  const r = rounds.find((x) => x.id === detailId);
  $('roundDetailBody').innerHTML = r
    ? roundDetailHTML({ ...roundInfo(r), badges: safely(() => roundBadgesHTML(badgeResult().byRound.get(r.id)), '') })
    : `<div class="panel stack welcome"><h2>Round not found</h2><p>It may have been deleted.</p><button type="button" class="btn primary" data-round-back>Back to rounds</button></div>`;
}
// ---- Analysis: Forecast ------------------------------------------------------
function scoreRow(r, badge, lead = '') {
  const value = handicapValue(r);
  const limited = countsAs(value, r, settings.useCourseRatings);
  return `<div class="score-row">${lead}<div class="sr-main"><strong>${escapeHTML(r.course || 'Unknown course')}</strong><span class="hint">${dateShort(r.date)} · ${r.score}/${r.par}${limited ? ` · ${limited}` : ''}</span></div><b class="sr-value">${Number.isFinite(value) ? signed(value) : '—'}</b>${badge}</div>`;
}
const dropBadge = (left) => `<span class="pill ${left <= 5 ? 'warn' : ''}" title="Qualifying rounds until it drops out">${left} ${left === 1 ? 'round' : 'rounds'} left</span>`;
function renderForecast() {
  const e = eligible();
  const c = calc(e);
  const pos = positionInfo(e);
  const counted = pos.filter((r) => r.inBest).sort((a, b) => a.left - b.left);
  const left = new Map(pos.map((r) => [r.id, r.left]));
  $('expiryTable').innerHTML = counted.length ? counted.map((r) => scoreRow(r, dropBadge(r.left))).join('') : '<div class="empty">No counted scores yet.</div>';
  $('replacements').innerHTML = c.other.length
    ? c.other.map((r, i) => scoreRow(r, dropBadge(left.get(r.id)), `<span class="rank">${i + 1}</span>`)).join('')
    : '<div class="empty">Every scored round in your window is counted.</div>';
}
// ---- Analysis: Statistics ----------------------------------------------------
function renderStatistics() {
  const e = eligible();
  $('insights').classList.toggle('empty-tab', !rounds.length);
  $('statsEmpty').hidden = Boolean(rounds.length);
  renderStats({
    all: ordered(),
    qualifying: e,
    valueOf: handicapValue,
    ratingMode: settings.useCourseRatings,
    series: hc.handicapSeries(e, settings),
    before: goingIn(e),
    esc: escapeHTML,
    dateShort,
    today: new Date().toLocaleDateString('en-CA'),
    venueOf: (r) => venueIdOf(r.courseId),
    parsOf,
    openCourseStats: (id) => switchView('courseDetail', { param: { id, tab: 'stats' } }),
    openCourse: openTeePage,
  });
}
// ---- Analysis: Prince of Wales -----------------------------------------------
function renderPrinceTab() {
  renderPrince({ rounds: ordered(), esc: escapeHTML, dateShort });
}
// ---- Analysis: Holes ---------------------------------------------------------
function renderHolesTab() {
  renderHoles({ rounds: ordered(), parsOf, venueOf: (r) => venueIdOf(r.courseId), esc: escapeHTML, dateShort });
}
// ---- Analysis: Pace and Head to head -------------------------------------------
function renderPaceTab() {
  renderPace({
    rounds: ordered(),
    noteOf: (r) => safely(() => keeper.notes().get(r.id), null) || r.played || null,
    venueOf: (r) => venueIdOf(r.courseId),
    esc: escapeHTML,
    dateShort,
    openRound: (id) => switchView('roundDetail', { param: { id } }),
  });
}
function renderVersus() {
  if (currentView === 'versus') safely(() => versus.render());
  if (currentView === 'friends') renderFriends();
}
// ---- Yardage book ------------------------------------------------------------
function renderYardageBook() {
  const unit = settings.distanceUnit || 'm';
  $('settingsUnit').innerHTML = Object.entries(UNIT_NAMES).map(([key, name]) => `<button type="button" data-distance-unit="${key}" class="${key === unit ? 'on' : ''}" aria-pressed="${key === unit}">${name}</button>`).join('');
  if (sessionReady) renderYardage({ clubs, failed: clubsFailed, unit: settings.distanceUnit || 'm', esc: escapeHTML });
  renderEntry();
}
// How scores are entered on a live scorecard: a choice for this device, js/hole-view.js
const ENTRY_HINTS = { one: 'One player at a time: fairway, putts and the score, then the next player comes up.', all: 'Everybody on one screen: all the scores, then all the putts and fairways.' };
function renderEntry() {
  const style = entryStyle();
  $('settingsEntry').innerHTML = Object.entries(ENTRY_STYLES).map(([key, name]) => `<button type="button" data-entry-style="${key}" class="${key === style ? 'on' : ''}" aria-pressed="${key === style}">${name}</button>`).join('');
  $('entryHint').textContent = ENTRY_HINTS[style];
}
function setEntry(style) {
  setEntryStyle(style);
  renderEntry();
  $('settingsEntry').querySelector(`[data-entry-style="${style}"]`).focus({ preventScroll: true });
}
function setDistanceUnit(unit) {
  settings.distanceUnit = validUnit(unit);
  saveSettings();
  renderYardageBook();
}
// ---- The whole app -----------------------------------------------------------
function syncModeUI() {
  const enabled = settings.useCourseRatings;
  const sort = $('historySort');
  sort.querySelector('[value="over-asc"]').textContent = enabled ? 'Lowest differential first' : 'Best scores first';
  sort.querySelector('[value="over-desc"]').textContent = enabled ? 'Highest differential first' : 'Highest over par';
  syncSelectionUI();
  renderCalcBar();
  renderOmittedNotice();
  estimators.forEach((estimator) => estimator.refresh());
}
function setHandicapMode(enabled) {
  if (settings.useCourseRatings === enabled) return;
  settings.useCourseRatings = enabled;
  saveSettings();
  publishToFriends();
  renderAll();
  sheet?.refresh();
  showToast(enabled ? 'Now using Rating + slope' : 'Now using Over par');
}
// Charts are drawn at the size of their box, so only the page on screen can draw them.
function renderCharts() {
  if (currentView === 'dashboard') renderDashboard();
  if (currentView === 'insights') renderStatistics();
  if (currentView === 'pace') safely(renderPaceTab);
}
function renderAll() {
  syncModeUI();
  syncRatingSetUI();
  renderDashboard();
  renderHistory();
  renderForecast();
  renderStatistics();
  renderPrinceTab();
  renderHolesTab();
  safely(renderPaceTab);
  renderYardageBook();
  renderRoundDetail();
  renderBadges();
  if (currentView === 'scorecards') renderScorecards();
  if (currentView === 'courses') library?.refresh();
  if (currentView === 'courseDetail') coursePage.render();
}
// ---- Pages and their addresses -----------------------------------------------
// Each page has its own #address, so the Back button moves between pages instead of leaving the app.
//   #rounds/<id>          one round        #rounds/<id>/edit     editing it
//   #add/course|score|review   adding a round, one address per step
//   #courses/<id>[/stats|/tees|/scorecard]   one course        #courses/<id>/tees/<tee>   one of its tee sets
//   #live[/<hole>|/card|/finish]   scoring a round live
//   #scorecards[/<id>]    the scorecards of live rounds, and one of them
//   #join/<code>          joining somebody else's scorecard
//   #badges[/<id>]        your badges, and one of them
//   #friends/<uid>[/<round>]   a friend's profile and one of their rounds
//   #help/import          the format of a file for Import backup
//   #privacy  #terms      the legal pages, which also open while signed out
const ROUTES = {
  dashboard: 'home',
  rounds: 'rounds',
  courses: 'courses',
  yardage: 'yardage',
  forecast: 'analysis',
  insights: 'analysis/statistics',
  badges: 'badges',
  prince: 'analysis/prince',
  holes: 'analysis/holes',
  pace: 'analysis/pace',
  versus: 'analysis/head-to-head',
  gameStats: 'analysis/games',
  play: 'play',
  friends: 'friends',
  account: 'account',
  settings: 'settings',
  guide: 'help',
  importGuide: 'help/import',
  privacy: 'privacy',
  terms: 'terms',
  admin: 'admin',
  roundDetail: 'rounds',
  courseDetail: 'courses',
  roundFlow: 'add',
  live: 'live',
  scorecards: 'scorecards',
  join: 'join',
};
const TITLES = {
  dashboard: 'Home',
  rounds: 'Rounds',
  courses: 'Courses',
  yardage: 'Yardage book',
  forecast: 'Analysis',
  insights: 'Analysis',
  badges: 'Badges',
  prince: 'Analysis',
  holes: 'Analysis',
  pace: 'Analysis',
  versus: 'Analysis',
  gameStats: 'Analysis',
  play: 'Handi Golf',
  friends: 'Friends',
  account: 'Account',
  settings: 'Settings',
  guide: 'Help',
  importGuide: 'Import file',
  privacy: 'Privacy and terms',
  terms: 'Privacy and terms',
  admin: 'Course admin',
  roundDetail: 'Round',
  courseDetail: 'Course',
  roundFlow: 'Add round',
  live: 'Score it live',
  scorecards: 'Scorecards',
  join: 'Join a scorecard',
};
// The menu item a page belongs under.
const NAV_OF = { roundDetail: 'rounds', courseDetail: 'courses', roundFlow: 'rounds', live: 'scorecards', join: 'scorecards', importGuide: 'guide' };
// Which header buttons make sense on a page.
const PAGE_ACTIONS = {
  dashboard: ['addTop'],
  rounds: ['estimateTop', 'liveTop', 'addTop'],
  courses: ['addTop'],
  insights: ['estimateTop', 'addTop'],
  forecast: ['addTop'],
  prince: ['addTop'],
  holes: ['addTop'],
  pace: ['addTop'],
  versus: ['addTop'],
  gameStats: ['addTop'],
};
const ANALYSIS = ['forecast', 'insights', 'prince', 'holes', 'pace', 'versus', 'gameStats']; // its tabs
const isLegal = (v) => v === 'privacy' || v === 'terms';
const FLOW_STEPS = ['course', 'score', 'review'];
const hashFor = (v, param) => {
  if (v === 'roundDetail') return `rounds/${encodeURIComponent(param?.id || '')}`;
  if (v === 'courseDetail') return ['courses', param?.id || '', ...(param?.tab ? [param.tab, ...(param.tee ? [param.tee] : [])] : [])].map(encodeURIComponent).join('/');
  if (v === 'roundFlow') return param?.edit ? `rounds/${encodeURIComponent(param.edit)}/edit` : `add/${FLOW_STEPS.includes(param?.step) ? param.step : 'course'}`;
  if (v === 'friends' && param?.friend) return `friends/${encodeURIComponent(param.friend)}${param.round ? '/' + encodeURIComponent(param.round) : ''}`;
  if (v === 'live' && param?.part) return 'live/' + param.part;
  if (v === 'scorecards' && param?.id) return `scorecards/${encodeURIComponent(param.id)}`;
  if (v === 'badges' && param?.id) return `badges/${encodeURIComponent(param.id)}`;
  if (v === 'join' && param?.code) return `join/${encodeURIComponent(param.code)}`;
  return ROUTES[v];
};
// Reads the address bar: which page, and the extra part of the address for pages that have one.
const routeFromHash = () => {
  const hash = window.location.hash.slice(1);
  const [a, b, c, d] = hash.split('/').map((x) => {
    try {
      return decodeURIComponent(x);
    } catch {
      return x;
    }
  });
  if (a === 'rounds' && b) return c === 'edit' ? { view: 'roundFlow', param: { edit: b } } : { view: 'roundDetail', param: { id: b } };
  if (a === 'courses' && b) return { view: 'courseDetail', param: { id: b, tab: c || '', tee: (c === 'tees' && d) || '' } };
  if (a === 'add') return { view: 'roundFlow', param: { step: b || 'course' } };
  if (a === 'friends' && b) return { view: 'friends', param: { friend: b, round: c || '' } };
  if (a === 'live') return { view: 'live', param: { part: b || '' } };
  if (a === 'scorecards') return { view: 'scorecards', param: { id: b || '' } };
  if (a === 'join') return { view: 'join', param: { code: b || '' } };
  if (a === 'badges') return { view: 'badges', param: { id: b || '' } };
  const view = Object.keys(ROUTES).find((x) => ROUTES[x] === hash && x !== 'roundDetail' && x !== 'courseDetail' && x !== 'roundFlow');
  return { view: view || 'dashboard', param: null };
};
const TAB_NAMES = { forecast: 'Forecast', insights: 'Statistics', prince: 'Prince of Wales', holes: 'Holes', pace: 'Pace', versus: 'Head to head', gameStats: 'Games' };
// The page that is open: to come back to, and as a back link names it.
const here = () => ({ view: currentView, param: currentView === 'join' ? null : currentParam });
function hereNamed() {
  const { friend, id } = currentParam || {};
  const name =
    (currentView === 'courseDetail' && cd.getVenue(courseAt.id)?.name) ||
    (currentView === 'friends' && friend && nameOfFriend(friend)) ||
    (currentView === 'scorecards' && id && 'Scorecard') ||
    (currentView === 'badges' && id && 'Badge');
  return { hash: currentHash, label: name || TAB_NAMES[currentView] || TITLES[currentView] };
}
// A form that was finished or left: Back passes over its address.
function isOver(hash) {
  if (/^#live\/./.test(hash)) return !live?.open();
  const edit = /^#rounds\/([^/]+)\/edit$/.exec(hash);
  if (edit) return !(sheet?.active() && sheet.mode() === 'edit' && encodeURIComponent(sheet.editId()) === edit[1]);
  return /^#add(\/|$)/.test(hash) && !(sheet?.active() && sheet.mode() === 'add');
}
startTrail(isOver);
function switchView(v, { history: record = 'push', param = null } = {}) {
  if (v === 'analysis') v = analysisTab;
  if (!ROUTES[v] || (v === 'admin' && role !== 'admin')) v = 'dashboard';
  // The add and edit pages only exist while a round is being worked on.
  if (v === 'roundFlow') {
    const wantEdit = param?.edit;
    const fresh = wantEdit ? sheet.mode() === 'edit' && sheet.editId() === wantEdit : sheet.active() && sheet.mode() === 'add';
    if (!fresh) {
      const r = wantEdit ? rounds.find((x) => x.id === wantEdit) : null;
      if (wantEdit && r && sessionReady) {
        flowFrom = { view: 'roundDetail', param: { id: wantEdit } };
        sheet.open({ round: r });
      } else {
        // an address with no round in progress (a reload, or Back after saving): go to where it started
        return switchView(flowFrom.view === 'roundFlow' ? 'rounds' : flowFrom.view, { history: 'replace', param: flowFrom.param });
      }
    }
  }
  if (v === 'roundDetail') {
    detailId = param?.id || detailId;
    param = { id: detailId };
  }
  if (v === 'courseDetail') {
    if (param?.id) courseAt = param;
    param = courseAt;
  }
  const section = ANALYSIS.includes(v) ? 'analysis' : isLegal(v) ? 'legal' : v;
  if (section === 'analysis') analysisTab = v;
  setMobileMenu(false);
  setAccountMenu(false);
  const badge = v === 'badges' ? param?.id || '' : '';
  if (currentView === 'badges' && v !== 'badges') safely(() => badgesPage.leave());
  const hash = '#' + hashFor(v, param);
  if (v === 'live' && currentView !== 'live' && record === 'push') liveFrom = currentView === 'roundFlow' ? flowFrom : here();
  if (record && window.location.hash !== hash) {
    if (record === 'push') {
      keepScroll();
      pushPage(hash, hereNamed());
    } else replacePage(hash);
  }
  currentView = v;
  currentHash = hash;
  currentParam = param;
  document.querySelectorAll('.view').forEach((x) => x.classList.toggle('active', x.id === section));
  document.querySelectorAll('.atab').forEach((x) => (x.hidden = x.id !== analysisTab));
  const navView = NAV_OF[v] || v;
  document.querySelectorAll('[data-view]').forEach((b) => {
    const on = b.dataset.view === navView || b.dataset.view === section;
    b.classList.toggle('active', on);
    if (b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', String(on));
    else if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  document.body.classList.toggle('on-play', v === 'play');
  document.body.classList.toggle('on-flow', v === 'roundFlow' || v === 'live');
  document.body.classList.toggle('on-live', v === 'live');
  $('moreToggle').classList.toggle('active', !['dashboard', 'rounds'].includes(navView) && section !== 'analysis');
  showBottomNav();
  const actions = PAGE_ACTIONS[v] || [];
  ['estimateTop', 'liveTop', 'addTop'].forEach((id) => ($(id).hidden = !actions.includes(id)));
  syncLiveButton();
  $('pageActions').hidden = !actions.length;
  $('pageTitle').textContent = TITLES[v];
  if (v === 'play' && session) showPlay(session.user, {
    openFriends: () => switchView('friends'),
    openFriendProfile: (uid) => switchView('friends', { param: { friend: uid } }),
  });
  else hidePlay();
  if (v === 'friends' && session) showFriends(param);
  if (v === 'account') renderAccountPage();
  if (isLegal(v)) showLegal(v);
  if (v === 'dashboard' && session) home.refreshDaily();
  if (v === 'importGuide') $('importGuide').querySelector('.back-link').textContent = `‹ ${backLabel('Help')}`;
  if (v === 'courses') library?.refresh();
  if (v === 'admin') admin?.show();
  if (v === 'roundFlow') sheet.show(param?.edit ? 'course' : param?.step);
  if (v === 'roundDetail') renderRoundDetail();
  if (v === 'courseDetail') coursePage.show(courseAt);
  if (v === 'scorecards') showScorecards(param?.id);
  if (v === 'versus' && session) safely(() => versus.render());
  if (v === 'gameStats' && session) safely(() => gameStats.render());
  if (v === 'badges') safely(() => badgesPage.show(badge));
  if (sessionReady) {
    renderCalcBar();
    renderOmittedNotice();
    renderCharts();
  }
  window.scrollTo({ top: record ? 0 : scrollHere(), behavior: 'instant' });
  // last, because these can go straight on to another address
  lookAtFriends();
  if (v === 'live') live.show(param?.part);
  else live?.hide();
  if (v === 'join') joining.show(param?.code);
  else joining?.hide();
}
/** Switches to whatever the address bar says. */
function goToHash(options = {}) {
  const { view, param } = routeFromHash();
  switchView(view, { ...options, param });
}
// Add round: the pages are only reachable while the sheet holds a round in progress.
function startAddRound(preset = null) {
  if (!sessionReady) return;
  flowFrom = currentView === 'roundFlow' ? flowFrom : here();
  sheet.open({ ...(preset || {}) });
  switchView('roundFlow', { param: { step: 'course' } });
}
function editRound(id, openHoles = false) {
  const r = rounds.find((x) => x.id === id);
  if (!r) return;
  if (currentView !== 'roundFlow') flowFrom = here();
  sheet.open({ round: r, openHoles });
  switchView('roundFlow', { param: { edit: id } });
}
// ---- Friends who are playing now (js/playing.js) ----
const nameOfFriend = (uid) => peekShared(uid)?.name || getFriends().find((f) => f.uid === uid)?.name || 'A friend';
// What your friends see while you play, and what this phone sends for others on the card.
const sharing = createSharing({
  friends: getFriends,
  entries: () => joining?.entries() ?? null,
  own: () => {
    const cards = live?.cards();
    return cards ? Math.max(0, ...cards.filter((c) => c.status === 'playing').map((c) => c.startedAt)) : null;
  },
  started: notifyStarted,
});
const playingNow = createPlayingNow({
  friends: () => getFriends().filter((f) => f.status === 'friend').map((f) => f.uid),
  me: () => session?.uid || '',
  fetch: fetchPlaying,
});
// Home's line about them, which is last in #liveHome.
function playingLine() {
  const { rows, offline, now } = playingNow.state();
  return offline ? '' : playingHomeHTML(rows, nameOfFriend, now);
}
playingNow.subscribe(() => {
  if (!sessionReady || currentView !== 'dashboard') return;
  const old = $('liveHome').querySelector('.pn-home');
  const html = playingLine();
  if ((old?.outerHTML || '') === html) return;
  const focused = old && old === document.activeElement;
  old?.remove();
  $('liveHome').insertAdjacentHTML('beforeend', html);
  if (focused) $('liveHome').querySelector('.pn-home')?.focus({ preventScroll: true });
});
// Asked for while somebody looks: every three minutes on Friends, and now and then on Home.
function lookAtFriends() {
  const looking = Boolean(session) && !document.hidden;
  playingNow.watch(looking && currentView === 'friends');
  if (looking && currentView === 'friends') playingNow.refresh({ maxAge: 30 * 1000 });
  else if (looking && currentView === 'dashboard') playingNow.refresh({ maxAge: 10 * 60 * 1000 });
}
document.addEventListener('visibilitychange', lookAtFriends);
window.addEventListener('online', lookAtFriends);
$('liveHome').addEventListener('click', (evt) => {
  const el = evt.target.closest('[data-pn-open]');
  if (el) switchView('friends', { param: el.dataset.pnOpen ? { friend: el.dataset.pnOpen } : null });
});
// A scorecard, an invite or a round in progress changed.
function scorecardsChanged() {
  sharing.changed();
  badgesChanged(); // the cards say who played
  safely(() => versus.update());
  safely(() => gameStats.update());
  if (!sessionReady) return;
  publishToFriends();
  renderLiveHome();
  home.renderTools();
  syncLiveButton();
  updateBadges();
  if (currentView === 'scorecards') renderScorecards();
}
// With a round in progress the button continues it.
function syncLiveButton() {
  $('liveTop').textContent = live.playing() ? 'Continue round' : 'Score it live';
  $('liveTop').hidden = !PAGE_ACTIONS[currentView]?.includes('liveTop');
}
// Score it live: opens the round in progress, or the form that starts one.
function startLive() {
  if (!sessionReady) return;
  if (currentView === 'roundFlow') sheet.reset();
  if (live.playing()) live.carryOn();
  else switchView('live');
}
function leaveFlow() {
  sheet?.reset();
  switchView(flowFrom.view === 'roundFlow' ? 'rounds' : flowFrom.view, { history: 'replace', param: flowFrom.param });
}
// After a round is deleted, nothing should still be showing it.
function leaveRoundPages(id) {
  if (currentView === 'roundFlow' || (currentView === 'roundDetail' && detailId === id)) {
    sheet?.reset();
    switchView('rounds', { history: 'replace' });
  }
}
/** The first of OVER that is open, or undefined. */
const topWindow = () => OVER.find((id) => $(id).classList.contains('show'));
function close(id) {
  popover?.close();
  $(id).classList.remove('show');
  if (!document.querySelector('.modal-backdrop.show')) document.body.style.overflow = ''; // the rules of a game open over the window to choose one
  if (!OVER.includes(id)) return;
  cameFrom[id]?.isConnected && cameFrom[id].focus({ preventScroll: true });
  cameFrom[id] = null;
}
function open(id) {
  if (OVER.includes(id)) cameFrom[id] = document.activeElement;
  $(id).classList.add('show');
  document.body.style.overflow = 'hidden';
}
/** Everything about one game, over whatever is open, so that choosing one or scoring a round is not lost. */
function openGuide(type, points) {
  if (!formatOf(type)) return;
  $('guideTitle').textContent = formatOf(type).name;
  $('guideBody').innerHTML = guideHTML(type, points);
  open('guideOverlay');
  $('guideOverlay').querySelector('.modal').scrollTop = 0;
  $('guideOverlay').querySelector('[data-close]').focus({ preventScroll: true });
}
async function deleteRoundById(id, words = {}) {
  const r = rounds.find((x) => x.id === id);
  if (!r) return;
  const ok = await confirmDialog({
    title: 'Delete this round?',
    message: 'It is removed from your history and your handicap is worked out again.',
    detail: `${dateShort(r.date)} · ${r.course || 'Unknown course'} · ${r.score}`,
    confirmLabel: 'Delete round',
    cancelLabel: 'Keep it',
    danger: true,
    ...words,
  });
  if (!ok) return;
  const saved = rawRounds.find((x) => x.id === id);
  keeper.forget(id);
  fire(fb.deleteRound(session.uid, id), 'delete the round');
  live.roundDeleted(id);
  leaveRoundPages(id);
  withUndo(savedText('Round deleted', connection.status()), () => saved && fire(fb.restoreRound(session.uid, saved), 'restore the round'));
}
// What the course modules need from the app (null when nobody is signed in).
function courseContext() {
  if (!session) return null;
  const { handicap } = calc(eligible());
  return {
    uid: session.uid,
    who: getProfile()?.name || 'Golfer',
    role,
    ratingSet: settings.ratingSet || '',
    ratingMode: settings.useCourseRatings,
    // the app's estimate, for "how many shots do I get"; only a differential-based one means anything per tee
    handicap: settings.useCourseRatings ? handicap : null,
    // the estimate whichever way it is worked out, for handicap shots in a game
    mine: { handicap, mode: settings.useCourseRatings ? 'differential' : 'overPar' },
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
  confirmDialog({
    title: `Re-score ${updates.length === 1 ? 'one earlier round' : `${updates.length} earlier rounds`}?`,
    message: `Use ${SET_NAMES[set]} ratings where the course has them. Choosing "Leave them" keeps each round as it was saved.`,
    confirmLabel: 'Re-score',
    cancelLabel: 'Leave them',
  }).then((ok) => ok && fire(cd.updateRoundSnapshots(session.uid, updates), 're-score your rounds'));
}
document.querySelectorAll('input[name="ratingSet"]').forEach((input) => input.addEventListener('change', () => chooseRatingSet(input.value)));
$('saveCustomSelection').onclick = saveCustomSelection;
$('customSelectionToggle').addEventListener('change', (evt) => {
  settings.useCustomSelection = evt.target.checked;
  saveSettings();
  renderAll();
  showToast(evt.target.checked ? 'Using your best X of Y' : 'Using the WHS schedule');
});
$('calcSummary').onclick = () => switchView('settings');
$('addTop').onclick = () => startAddRound();
$('liveTop').onclick = $('flowLive').onclick = startLive;
$('estimateTop').onclick = openWhatIf;
$('accountToggle').onclick = () => setAccountMenu($('accountMenu').hidden);
$('moreToggle').onclick = () => setMobileMenu(!$('sidebar').classList.contains('menu-open'));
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
// Back and forward. With a window open, Back just closes it and stays on the page.
window.addEventListener('popstate', () => {
  if (signedOut) showSignedOutPage(); // the legal pages, or a scorecard link opened over the sign-in screen
  if (!sessionReady) return;
  moment.reset(); // neither holds up the page asked for, and no badges follow it
  celebration.close();
  const openModals = document.querySelectorAll('.modal-backdrop.show');
  if (openModals.length) {
    const top = topWindow();
    if (top) close(top);
    else openModals.forEach((m) => close(m.id));
    stayOn(currentHash);
    return;
  }
  keepScroll();
  if (!arrived(hereNamed())) return;
  goToHash({ history: null });
});
// "‹ Rounds" at the top of a page goes back to where you were. A page opened by its address has nothing before it: its link
// then goes to the page it belongs under.
document.addEventListener(
  'click',
  (evt) => {
    if (!sessionReady || !evt.target.closest('.back-link') || !pageBefore()) return;
    evt.preventDefault();
    evt.stopPropagation();
    window.history.back();
  },
  true,
);
document.addEventListener('click', (evt) => {
  const hit = (selector) => evt.target.closest(selector);
  let el;
  if ((el = hit('[data-game-rules]'))) openGuide(el.dataset.gameRules, el.dataset.gamePoints);
  else if ((el = hit('[data-mode]'))) setHandicapMode(el.dataset.mode === 'rating');
  else if ((el = hit('[data-distance-unit]'))) setDistanceUnit(el.dataset.distanceUnit);
  else if ((el = hit('[data-entry-style]'))) setEntry(el.dataset.entryStyle);
  else if ((el = hit('[data-rate]'))) rateRoundTee(el.dataset.rate);
  else if ((el = hit('[data-edit]'))) editRound(el.dataset.edit);
  else if ((el = hit('[data-delete-round]'))) deleteRoundById(el.dataset.deleteRound);
  else if ((el = hit('[data-round-go]'))) switchView('roundDetail', { history: currentView === 'roundDetail' ? 'replace' : 'push', param: { id: el.dataset.roundGo } });
  else if (hit('[data-round-back]')) switchView('rounds');
  else if ((el = hit('[data-view]'))) switchView(el.dataset.view);
  else if ((el = hit('[data-go]'))) switchView(el.dataset.go);
  else if (hit('[data-add-round-home]')) startAddRound();
  else if (hit('[data-live-new]')) startLive();
  else if ((el = hit('[data-live-continue]'))) live.carryOn(el.dataset.liveContinue);
  else if ((el = hit('[data-live-correct]'))) live.correct(el.dataset.liveCorrect);
  else if ((el = hit('[data-card-delete]'))) live.discard(el.dataset.cardDelete);
  else if ((el = hit('[data-scorecard]'))) switchView('scorecards', { param: { id: el.dataset.scorecard } });
  else if (hit('#filterResetInline')) resetFilters();
  else if ((el = hit('.round-row[data-round]')) && !hit('button') && !hit('#friendsPage')) switchView('roundDetail', { param: { id: el.dataset.round } });
  if ($('sidebar').classList.contains('menu-open') && !hit('#sidebar') && !hit('#moreToggle')) setMobileMenu(false);
  if (!$('accountMenu').hidden && !hit('.nav-bottom')) setAccountMenu(false);
});
document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => close(b.dataset.close)));
document.querySelectorAll('.modal-backdrop').forEach((b) =>
  b.addEventListener('mousedown', (e) => {
    if (e.target === b) close(b.id);
  }),
);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (document.querySelector('.popover:not([hidden])')) return; // the "i" text closes first
    const top = topWindow();
    if (top) return close(top); // and what is under it stays
    document.querySelectorAll('.modal-backdrop.show').forEach((b) => close(b.id));
    setMobileMenu(false);
    setAccountMenu(false);
  }
});
['searchRounds', 'qualFilter', 'historySort'].forEach((id) => $(id).addEventListener('input', renderHistory));
$('filterToggle').onclick = () => setFiltersOpen($('roundFilters').hidden);
$('filterReset').onclick = resetFilters;
document.addEventListener('keydown', (e) => {
  const row = e.target.closest && e.target.closest('.round-row[data-round]');
  if (row && !row.closest('#friendsPage') && (e.key === 'Enter' || e.key === ' ') && e.target === row) {
    e.preventDefault();
    switchView('roundDetail', { param: { id: row.dataset.round } });
  }
});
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
  setAccountMenu(false);
  signOut();
};
async function signOut() {
  await leaveNotify();
  fb.logOut();
}

// ---- Backup import (the Account page drives the screens; see js/account.js) ----------
// Reads a backup file and works out what importing it would do, without changing anything.
// `commit()` then performs the import.
async function prepareImport(file) {
  const data = JSON.parse(await file.text());
  if (isScorecardFile(data)) return prepareScorecards(file.name, data);
  const plan = await buildImportPlan(validateBackup(data));
  if (!plan.rounds && !plan.clubs.length) throw Error('No rounds with a course name were found in that file.');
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
      clubs: plan.clubs.length,
    },
    commit: async () => {
      await cd.writeImport(session.uid, getProfile()?.name || 'Golfer', plan);
      if (plan.clubs.length) await fb.saveClubs(session.uid, { set: plan.clubs });
      await fb.saveSettings(session.uid, plan.settings);
    },
  };
}

// A scorecard file only adds hole-by-hole detail to rounds you already have.
function prepareScorecards(fileName, data) {
  const plan = planScorecards(data, rounds);
  if (!plan.updates.length) throw Error(plan.problems.join(' ') || 'No rounds in that file.');
  const lines = plan.updates.map((u) => `${dateShort(u.date)} · ${u.course}${u.par === u.oldPar ? '' : ` (par changes from ${u.oldPar} to ${u.par})`}`);
  const summary = { kind: 'scorecards', rounds: plan.updates.length, lines, problems: plan.problems, note: '' };
  return {
    file: fileName,
    summary,
    commit: async () => {
      const failed = await cd.writeScorecards(session.uid, getProfile()?.name || 'Golfer', plan);
      if (failed.length) summary.note = ` Hole scores are saved, but par and stroke could not be saved for: ${failed.join(', ')}.`;
    },
  };
}

// ---- Start ---------------------------------------------------------------------------
function boot() {
  celebration = createCelebration({ rounds: ordered, settings: () => settings, strokeIndexOf });
  celebration.init();
  keeper = createKeeper({
    rounds: ordered,
    settings: () => settings,
    strokeIndexOf,
    ownCards: () => live?.cards() ?? null,
    joinedCards: () => joining?.cards() ?? null,
    ready: () => Boolean(session) && roundsConfirmed && settingsConfirmed && connection.status() === 'online' && coursesKnown(),
    courses: coursesKnown,
    changed: badgesKept,
  });
  badgesPage = createBadgesPage($('badgesPage'), {
    result: badgeResult,
    rounds: ordered,
    pins: () => keeper.pins(),
    setPins: (ids) => keeper.setPins(ids),
    seen: () => keeper.seen(),
    markSeen: () => keeper.markSeen(),
    loaded: () => keeper.loaded(),
    dateShort,
    toast: showToast,
  });
  moment = createBadgeMoment({
    rounds: ordered,
    resultWith: (list) => (list.length === rounds.length ? badgeResult() : evaluateRounds(list)),
    after: celebration.after,
  });
  // a new round: the celebration of the handicap first, then its badges
  const adding = (id) => {
    celebration.adding(id);
    safely(() => moment.adding(id));
  };
  home = createHome({
    data: homeData,
    context: courseContext,
    resolve: placeOf,
    listContext,
    signed,
    dateShort,
    esc: escapeHTML,
    playing: () => Boolean(live?.playing()),
    daily: async () => {
      const game = getBackend();
      return game?.daily ? { daily: (await game.storage.loadLifetime())?.daily || null, today: game.daily.getToday() } : null;
    },
    actions: {
      live: startLive,
      hit: () => open('hitOverlay'),
      whatIf: openWhatIf,
      daily: () => switchView('play'),
      statistics: openStatistics,
      forecast: () => switchView('forecast'),
    },
    saveGoal,
    open,
    close,
  });
  sheet = createRoundSheet({
    context: courseContext,
    chooseRatingSet,
    fire,
    toast: showToast,
    saved: (text) => showToast(savedText(text, connection.status()), { ms: connection.status() === 'offline' ? 5000 : 2600 }),
    adding,
    added: notifyRound,
    navigate: (step) => switchView('roundFlow', { param: { step } }),
    cancel: leaveFlow,
    done: (id) => switchView('roundDetail', { history: 'replace', param: { id } }),
    deleteRound: deleteRoundById,
  });
  sheet.init();
  library = createLibrary($('courseLibrary'), {
    context: courseContext,
    openCourse: (id, tab) => switchView('courseDetail', { param: { id, tab } }),
    fire,
    toast: showToast,
  });
  coursePage = createCoursePage($('courseDetailBody'), {
    context: courseContext,
    rounds: ordered,
    venueOf: venueIdOf,
    venue: cd.getVenue,
    parsOf,
    addRound: (preset) => startAddRound(preset),
    go: (param, how) => switchView('courseDetail', { history: how, param }),
    goSettings: () => switchView('settings'),
    fire,
    toast: showToast,
    esc: escapeHTML,
    dateShort,
  });
  picker = createPlayerPicker({ open, close });
  formatPicker = createFormatPicker({ open, close, closeHelp: () => popover?.close() });
  live = createLive($('livePage'), {
    picker,
    formatPicker,
    shared: fetchShared,
    context: courseContext,
    chooseRatingSet,
    savedRound: (id) => rawRounds.find((r) => r.id === id) || null,
    status: () => connection.status(),
    openHit: () => open('hitOverlay'),
    go: (part, how = 'push') => switchView('live', { history: how, param: { part } }),
    leave: () => switchView(liveFrom?.view || 'dashboard', { history: 'replace', param: liveFrom?.param }),
    openCard: (id, how = 'push') => switchView('scorecards', { history: how, param: { id } }),
    friends: getFriends,
    adding,
    added: notifyRound,
    ready: notifyReady,
    begun: (...round) => joining.begun(...round),
    claimed: (id) => joining.claimed(id),
    scoring: sharing.scoring,
    ended: sharing.ended,
    handedOver: sharing.handedOver,
    share: (id, kind) => joining.share(id, kind),
    shareButton: (id) => joining.shareButton(id),
    changed: scorecardsChanged,
    deleteRound: deleteRoundById,
  });
  joining = createJoining($('joinPage'), {
    picker,
    context: courseContext,
    chooseRatingSet,
    savedRound: (id) => rawRounds.find((r) => r.id === id) || null,
    status: () => connection.status(),
    friends: getFriends,
    adding,
    added: notifyRound,
    addFriend: (who) => getBackend().addPlayer(who),
    ownCards: () => live.cards(),
    openCard: (id, how = 'push') => switchView('scorecards', { history: how, param: { id } }),
    openStart: (how = 'push') => switchView('live', { history: how, param: { part: '' } }),
    openJoin: (code, how = 'push') => switchView('join', { history: how, param: { code } }),
    changed: scorecardsChanged,
    waiting: sharing.waiting,
    notWaiting: sharing.notWaiting,
    removed: sharing.removed,
    invited: notifyInvite,
    open,
    close,
  });
  const allCards = () => {
    const own = live.cards();
    const theirs = joining.cards();
    return own && theirs && [...own, ...theirs].sort((a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt);
  };
  versus = createVersus({
    cards: allCards,
    friends: getFriends,
    status: () => connection.status(),
    changed: renderVersus,
    openFriend: (uid) => switchView('friends', { param: { friend: uid } }),
    openCard: (id) => switchView('scorecards', { param: { id } }),
    esc: escapeHTML,
    dateShort,
  });
  gameStats = createGameStats({
    cards: allCards,
    openWindow: open,
    closeWindow: close,
    openCard: (id) => switchView('scorecards', { param: { id } }),
    esc: escapeHTML,
    dateShort,
  });
  initScorecards({
    cards: allCards,
    joining,
    hasRound: (id) => rounds.some((r) => r.scorecardId === id),
    status: () => connection.status(),
    esc: escapeHTML,
    signed,
    dateShort,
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
    openTee: openTeePage,
  });
  cd.onCoursesChange(onCoursesChanged);
  popover = initPopover((key) => helpFor(key, { settings, method: selectionMethodText() }));
  initStats();
  initPrince((id) => editRound(id, true));
  initHoles((id) => editRound(id, true));
  initPace();
  initYardage({
    save: (changes) => {
      fire(fb.saveClubs(session.uid, changes), 'save your clubs');
      showToast(savedText('Yardage book saved', connection.status()));
    },
    setUnit: setDistanceUnit,
    open,
    close,
    openBook: () => {
      close('hitOverlay');
      switchView('yardage');
    },
  });
  buildEstimators();
  initMobile({ addRound: () => startAddRound(), newCard: startLive, playing: () => live.playing(), onUnfold: renderCharts });
  // the name and friend code can arrive after a page that shows them is already open
  subscribeProfile(() => {
    renderAccount();
    if (currentView === 'friends') renderFriends();
  });
  initOffline();
  connection.browser(navigator.onLine !== false);
  for (const name of ['online', 'offline']) window.addEventListener(name, () => connection.browser(name === 'online'));
  // a correction not yet followed is followed now: the app may be closed before it gets an idle moment
  const putAway = () => safely(() => keeper.flush());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && putAway());
  window.addEventListener('pagehide', putAway);
  initInstall();
  initUpdate();
  initNotify({
    idToken: () => fb.idToken(),
    openAt: (hash) => {
      if (sessionReady) document.querySelectorAll('.modal-backdrop.show').forEach((m) => close(m.id));
      if (window.location.hash !== hash) {
        keepScroll();
        pushPage(hash, hereNamed());
      }
      if (sessionReady) {
        moment.reset();
        goToHash({ history: null });
      }
    },
  });
  initAuth();
  $('helpGames').innerHTML = gamesHelpHTML();
  initHelpPage();
  initImportGuide($('importGuide'), { toast: showToast });
  initAccount({
    signOut,
    exportBackup: exportJSON,
    prepareImport,
    toast: showToast,
    // Stop anything that would write to the account while it is being deleted.
    beforeDelete: () => {
      pausePublishing();
      sharing.pause();
      safely(() => keeper.stop()); // no note or pin is written into what is being deleted
    },
    afterDeleteFailed: () => {
      resumePublishing();
      sharing.resume();
      safely(() => keeper.start(session.uid));
    },
  });
  initFriends({
    toast: showToast,
    goAccount: () => switchView('account'),
    go: (param, history = 'push') => switchView('friends', { history, param }),
    playing: playingNow,
    sharing,
    status: () => connection.status(),
    myBadges: () => badgeResult().counts,
    versus: (uid) => safely(() => versus.friendHTML(uid), ''),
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
