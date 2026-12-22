// Add a round is a short run of pages, each with its own address (#add/course, #add/score, #add/review) and
// dots at the bottom showing where you are. Editing a round is one page.
//
//   1. Where did you play?   your recent tees, then a search of the shared library, then "add it yourself";
//                            then which tees (each shows the rating for your rating set)
//   2. How did it go?        date, holes and score, with a live differential
//   3. Check and save        a summary, a rating if the tees have none, and "more options" (par, counting, notes)
//
// Nothing is written until Save. Then the round and anything it needs (a new venue, a new tee set, a
// shared rating, your own rating) are saved in one batch, so cancelling never leaves a course behind.
//
// The app (js/app.js) passes in what it owns through `host`:
//   context()          { uid, who, role, ratingSet, ratingMode, handicap, rounds, myRatings }
//   chooseRatingSet(set)  saves the account's rating set
//   fire(promise, what), toast(text), deleteRound(id)
//   saved(text)        says a round was saved, and with no connection that it will be sent later
//   navigate(step)     moves to a step's address (the app then calls show(step))
//   cancel()           leave without saving;  done(roundId, edited)  leave after saving

import * as cd from './course-data.js?v=20261222-7';
import {
  SET_LABEL,
  TEE_NAMES,
  cleanName,
  docId,
  looseMatch,
  differential,
  validProfile,
  validPar,
  RATING_ERROR,
  effectiveRating,
  blockFor,
  sourceLabel,
  sourceClass,
  allowedSources,
  isOfficialRole,
  teeKey,
  myRatingKey,
  courseHandicap,
  shotsText,
  cardFor,
} from './courses.js?v=20261222-7';
import { modeSwitch } from './mode-switch.js?v=20261222-7';
import { MOST_PUTTS, FAIRWAYS, validPutts, validFairways, hasFairway, puttsProblem } from './hole-stats.js?v=20261222-7';
import { HOLE_COUNT, LOWEST_HOLE, HIGHEST_HOLE, validHoleScores } from './prince.js?v=20261222-7';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const signed = (n) => (n > 0 ? '+' + n : String(n));
const tag = (source) => `<span class="tag ${sourceClass(source)}">${esc(sourceLabel(source))}</span>`;

export function createRoundSheet(host) {
  const $ = (id) => document.getElementById(id);
  let s = null; // the sheet's state while it is open
  let searchTimer = 0;
  let searchSeq = 0;

  const ctx = () => host.context();
  const curSet = () => s.ratingSet || ctx().ratingSet || '';
  const setName = () => SET_LABEL[curSet()] || '';

  /* ------------------------------------------------------------ opening */

  function open({ round = null, venueId = '', teeId = '', openHoles = false } = {}) {
    const c = ctx();
    s = {
      editId: round ? round.id : '',
      orig: round ? { courseId: round.courseId, teeId: round.teeId, set: round.ratingSet } : null,
      date: round ? round.date : new Date().toLocaleDateString('en-CA'),
      ratingSet: '',
      venue: null,
      newVenue: null,
      tees: [],
      teeId: '',
      newTee: null,
      query: '',
      results: [],
      searching: false,
      score: round ? String(round.score) : '',
      par: round ? String(round.par) : '',
      parUnlocked: false,
      holes: round && round.holes === 9 ? 9 : 18,
      qualifying: round ? round.qualifying : true,
      notes: round ? round.notes : '',
      holeScores: round && validHoleScores(round.holeScores) ? round.holeScores.map(String) : Array(HOLE_COUNT).fill(''),
      putts: round && validPutts(round.putts) ? round.putts.map((v) => (v === null ? '' : String(v))) : Array(HOLE_COUNT).fill(''),
      fairways: round && validFairways(round.fairways) ? [...round.fairways] : Array(HOLE_COUNT).fill(null),
      holeTab: 'score', // 'score' | 'putts' | 'fairways': what the hole by hole cells show
      scoreAuto: false, // the score was filled in from the holes, so it follows them until typed over
      holesOpen: Boolean(openHoles || (round && (validHoleScores(round.holeScores) || validPutts(round.putts) || validFairways(round.fairways)))),
      keep: round && Number.isFinite(round.rating) ? { rating: round.rating, slope: round.slope, source: round.ratingSource } : null,
      useKeep: Boolean(round && Number.isFinite(round.rating)),
      ratingIn: { rating: '', slope: '' },
      share: 'share',
      addSource: isOfficialRole(c.role) ? 'official' : 'community',
      error: '',
      saving: false,
      mode: round ? 'edit' : 'add',
      step: 'course',
      changingCourse: false, // editing: the course and tee pickers are open
      dir: 1,
    };
    const startVenue = round ? round.courseId : venueId;
    let startTee = round ? round.teeId : teeId;
    if (!round && startVenue && !startTee) {
      // "Add round" on a course: start on the tees the player last used there; the other tee sets stay one tap away
      const last = [...c.rounds].filter((r) => r.courseId === startVenue).sort((a, b) => b.date.localeCompare(a.date))[0];
      startTee = last ? last.teeId : '';
    }
    if (startVenue) {
      s.venue = cd.getVenue(startVenue) || { id: startVenue, name: round ? round.course : '' };
      s.teeId = startTee || '';
      s.tees = cd.getTees(s.venue.id);
      loadTeesFor(s.venue.id);
    }
    // "Add round" on a course skips the search and starts on the tees
    render();
  }

  async function loadTeesFor(venueId) {
    try {
      const v = await cd.loadVenue(venueId);
      const tees = await cd.loadTees(venueId);
      if (!s || !s.venue || s.venue.id !== venueId) return;
      if (v) s.venue = v;
      s.tees = tees;
      if (s.teeId && !s.parUnlocked && !s.editId) applyTeeDefaults();
      render();
    } catch (error) {
      console.warn('could not load tee sets', error);
      if (s) {
        s.error = 'Could not load the tee sets for this course. Check your connection.';
        render();
      }
    }
  }

  /* ------------------------------------------------------------ helpers */

  const chosenTee = () => (s.venue && s.teeId ? s.tees.find((t) => t.id === s.teeId) || null : null);

  function myRatingFor(venueId, teeId) {
    return ctx().myRatings.get(myRatingKey(venueId, teeId, curSet())) || null;
  }

  /** The values that would score the round right now, or null. */
  function activeValues() {
    if (s.holes === 9 || !curSet()) return null;
    const sameTee = s.orig && s.venue && s.venue.id === s.orig.courseId && s.teeId === s.orig.teeId && curSet() === s.orig.set;
    if (s.useKeep && s.keep && sameTee) return { rating: s.keep.rating, slope: s.keep.slope, source: s.keep.source || 'mine', asSaved: true };
    const tee = chosenTee();
    if (tee) {
      const e = effectiveRating(tee, curSet(), myRatingFor(s.venue.id, tee.id));
      if (e) return { rating: e.rating, slope: e.slope, source: e.source };
    }
    if (validProfile(s.ratingIn.rating, s.ratingIn.slope)) {
      return { rating: Number(s.ratingIn.rating), slope: Number(s.ratingIn.slope), source: s.share === 'mine' ? 'mine' : sourceFor(), typed: true };
    }
    return null;
  }

  const sourceFor = () => (allowedSources(ctx().role).includes(s.addSource) ? s.addSource : 'community');

  /** The par the tee publishes for this player's rating set, if any. */
  function lockedPar() {
    if (s.holes === 9) return null; // a tee set publishes the par of the full 18
    const tee = chosenTee();
    const b = tee ? blockFor(tee, curSet()) : null;
    return b && b.par ? b.par : null;
  }

  function applyTeeDefaults() {
    const lock = lockedPar();
    const c = ctx();
    const last = c.rounds
      .filter((r) => s.venue && r.courseId === s.venue.id && r.teeId === s.teeId && r.holes === s.holes)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    s.par = String(lock || (last ? last.par : s.holes === 9 ? 36 : 72));
    s.parUnlocked = !lock;
  }

  /** Does this tee still need a rating for the player's set, so the sheet should ask for one? */
  function needsRatingInput() {
    const c = ctx();
    if (!c.ratingMode || s.holes === 9 || !curSet()) return false;
    if (s.newTee) return true;
    const tee = chosenTee();
    if (!tee) return false;
    return !blockFor(tee, curSet()) && !myRatingFor(s.venue.id, tee.id);
  }

  /* ------------------------------------------------------------ search */

  function myTees() {
    const seen = new Map();
    // Newest first, but a full round describes a tee better than a 9-hole one (par, rating).
    [...ctx().rounds]
      .sort((a, b) => (b.holes === 18) - (a.holes === 18) || b.date.localeCompare(a.date))
      .forEach((r) => {
        const k = teeKey(r.courseId, r.teeId);
        if (!seen.has(k)) seen.set(k, r);
      });
    return [...seen.values()];
  }

  function scheduleSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 250);
  }

  async function runSearch() {
    const q = s.query;
    const seq = ++searchSeq;
    if (cleanName(q).length < 3) {
      s.results = [];
      s.searching = false;
      renderResults();
      return;
    }
    s.searching = true;
    renderResults();
    try {
      const mine = new Set(myTees().map((r) => r.courseId));
      const found = await cd.searchVenues(q, { mine, uid: ctx().uid });
      if (!s || seq !== searchSeq) return;
      s.results = found;
      s.searchError = '';
    } catch (error) {
      console.warn('course search failed', error);
      if (!s || seq !== searchSeq) return;
      s.results = [];
      s.searchError = 'Search is unavailable right now. Check your connection.';
    }
    s.searching = false;
    renderResults();
  }

  /* ------------------------------------------------------------- render */

  const STEPS = ['course', 'score', 'review'];
  const STEP_NAMES = { course: 'Course and tees', score: 'Score', review: 'Check and save' };
  const chosen = () => Boolean((s.venue || s.newVenue) && (s.teeId || s.newTee));
  const scoreOk = () => s.score !== '' && Number.isFinite(Number(s.score)) && Number(s.score) > 0 && Number(s.score) <= 999;

  /** Can this step be shown yet? Later steps need what the earlier ones collect. */
  function canEnter(step) {
    if (step === 'course') return true;
    if (!chosen()) return false;
    return step === 'score' || scoreOk();
  }

  function render() {
    const body = $('roundSheetBody');
    const active = document.activeElement && body.contains(document.activeElement) ? document.activeElement : null;
    const focusId = active && active.id;
    const caret = active && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
    const parts = s.mode === 'edit' ? renderEditPage() : s.step === 'score' ? renderScoreStep() : s.step === 'review' ? renderReviewStep() : renderCourseStep();
    body.innerHTML = `<div class="flow-step" data-step="${s.mode === 'edit' ? 'edit' : s.step}">${parts}${s.error ? `<div class="rs-error" role="alert">${esc(s.error)}</div>` : ''}</div>`;
    if (focusId && $(focusId)) {
      $(focusId).focus({ preventScroll: true });
      if (caret) {
        try {
          $(focusId).setSelectionRange(caret[0], caret[1]);
        } catch {
          /* not a text input */
        }
      }
    }
    renderResults();
    syncFooter();
  }

  /** The title, the dots, and which buttons the footer shows for this step. */
  function syncFooter() {
    const add = s.mode === 'add';
    const at = STEPS.indexOf(s.step);
    $('roundTitle').textContent = add ? 'Add a round' : 'Edit round';
    $('flowStepName').textContent = add ? STEP_NAMES[s.step] : '';
    $('flowDots').hidden = !add;
    $('flowDots').innerHTML = add
      ? STEPS.map((name, i) => {
          const state = i === at ? 'on' : i < at ? 'done' : '';
          return `<button type="button" class="dot ${state}" data-dot="${name}" aria-label="Step ${i + 1} of ${STEPS.length}: ${esc(STEP_NAMES[name])}"${i === at ? ' aria-current="step"' : ''}${i > at && !canEnter(name) ? ' disabled' : ''}></button>`;
        }).join('')
      : '';
    const last = !add || s.step === 'review';
    $('deleteRound').hidden = add;
    $('flowPrev').hidden = !add || at === 0;
    $('flowNext').hidden = last;
    $('flowNext').disabled = s.step === 'course' ? !chosen() : !scoreOk();
    $('roundSave').hidden = !last;
    $('roundSave').disabled = !chosen() || s.saving;
    $('roundSave').textContent = s.saving ? 'Saving…' : add ? 'Save round' : 'Save changes';
  }

  /** Asks for the rating table once, the first time; afterwards the choice lives in Settings. */
  function renderSetPrompt() {
    const c = ctx();
    const set = curSet();
    if (set) return '';
    const choice = (value, label) => `<label class="rs-choice"><input type="radio" name="rsSet" value="${value}"${set === value ? ' checked' : ''}> ${label}</label>`;
    return `<div class="rs-box rs-attn">
      <strong>How should your handicap be worked out?</strong>
      ${modeSwitch(c.ratingMode)}
      <strong>Which rating table applies to you?</strong>
      <div class="rs-choices inline">${choice('men', "Men's")}${choice('women', "Women's")}</div>
      <div class="hint">Courses publish separate ratings for men and women. You can change both later in Settings.</div></div>`;
  }

  /* ---- the three steps (and the one edit page) ---- */

  function renderCourseStep() {
    return `<h3 class="flow-q">Where did you play?</h3>${renderSetPrompt()}${renderCourse()}${renderTees()}`;
  }

  /** The course and tees as one line, with a way back to the picker. */
  function recap() {
    const name = s.newVenue ? cleanName(s.newVenue.name) || 'New course' : (s.venue && s.venue.name) || '';
    const teeName = s.newTee ? cleanName(s.newTee.name === '__other' ? s.newTee.custom : s.newTee.name) : chosenTee()?.name || '';
    return `<div class="rv-recap"><div><strong>${esc(name)}</strong><span class="hint">${esc(teeName ? teeName + ' tees' : '')}</span></div>
      <button type="button" class="link-btn" data-goto="course">Change</button></div>`;
  }

  function dateHolesScore() {
    const nine = s.holes === 9;
    return `<div class="rs-grid">
      <div class="formfield"><label for="rsDate">Date</label><input type="date" id="rsDate" value="${esc(s.date)}" required></div>
      <div class="formfield"><label>Holes</label><div class="rs-seg" role="group" aria-label="Holes played"><button type="button" class="${nine ? '' : 'on'}" data-holes="18">18</button><button type="button" class="${nine ? 'on' : ''}" data-holes="9">9</button></div></div>
    </div>
    <div class="formfield flow-score"><label for="rsScore">Gross score</label><input type="number" id="rsScore" min="1" max="999" inputmode="numeric" value="${esc(s.score)}" required></div>`;
  }

  /** The pars of the course's scorecard, when it has all 18. */
  function holePars() {
    const card = s.venue ? cardFor(cd.getVenue(s.venue.id) || s.venue) : null;
    return card && card.pars.length === HOLE_COUNT ? card.pars : null;
  }

  const HOLE_TABS = {
    score: ['Score', 'Each hole against par: 0 is par, 1 a bogey, −1 a birdie. Used for your Prince of Wales score, and with putts for greens in regulation.'],
    putts: ['Putts', 'The first tap fills in 2. Leave a hole empty if you did not count.'],
    fairways: ['Fairways', 'Where your tee shot finished: left, centre (a hit) or right. Tap again to clear.'],
  };

  /** One hole: its number, par and stroke, then what the chosen tab records. */
  function holeCell(i, info, pars) {
    const n = i + 1;
    if (s.holeTab === 'fairways') {
      const sides = FAIRWAYS.map((side) => `<button type="button" class="hole-side${s.fairways[i] === side ? ' on' : ''}" data-fairway="${i}" data-side="${side}" aria-pressed="${s.fairways[i] === side}" aria-label="Hole ${n} ${side}">${side[0].toUpperCase()}</button>`).join('');
      return `<div class="hole-cell"><label>${n}${info}</label><div class="hole-step" role="group" aria-label="Hole ${n} fairway">${hasFairway(pars, i) ? sides : '<span class="hole-side hole-none">No fairway</span>'}</div></div>`;
    }
    const putts = s.holeTab === 'putts';
    const id = (putts ? 'rsPutt' : 'rsHole') + i;
    const step = putts ? 'data-putt-step' : 'data-hole-step';
    const [min, max, value, what] = putts ? [0, MOST_PUTTS, s.putts[i], 'putts'] : [LOWEST_HOLE, HIGHEST_HOLE, s.holeScores[i], 'against par'];
    return `<div class="hole-cell"><label for="${id}">${n}${info}</label>
        <div class="hole-step"><button type="button" tabindex="-1" ${step}="${i}" data-by="-1" aria-label="Hole ${n} one ${putts ? 'putt ' : ''}fewer">−</button>
        <input type="number" class="hole-in" id="${id}" min="${min}" max="${max}" step="1"${putts ? ' inputmode="numeric"' : ''} value="${esc(value)}" aria-label="Hole ${n} ${what}" placeholder="–">
        <button type="button" tabindex="-1" ${step}="${i}" data-by="1" aria-label="Hole ${n} one ${putts ? 'putt ' : ''}more">+</button></div></div>`;
  }

  /** Each hole's score against par, putts and fairway. Optional, 18-hole rounds only. */
  function holeEntry() {
    if (s.holes === 9) return '';
    const card = s.venue ? cardFor(cd.getVenue(s.venue.id) || s.venue) : null;
    const pars = holePars();
    const info = (i) => (pars ? ` <span class="hole-info">par ${pars[i]}${card.strokeIndex ? ' · stroke ' + card.strokeIndex[i] : ''}</span>` : '');
    const cells = Array.from({ length: HOLE_COUNT }, (_, i) => holeCell(i, info(i), pars)).join('');
    const tabs = Object.entries(HOLE_TABS).map(([key, [name]]) => `<button type="button" class="${s.holeTab === key ? 'on' : ''}" aria-pressed="${s.holeTab === key}" data-hole-tab="${key}">${name}</button>`).join('');
    const fill = { score: 'Fill empty holes with par', putts: 'Fill empty holes with 2' }[s.holeTab];
    queueMicrotask(updateHoleTotal);
    return `<details class="rs-more rs-holes"${s.holesOpen ? ' open' : ''}><summary>Hole by hole (optional)</summary>
      <div class="rs-seg hole-tabs" role="group" aria-label="What to fill in">${tabs}</div>
      <p class="hint">${HOLE_TABS[s.holeTab][1]}${s.holeTab === 'fairways' && !pars ? ' This course has no scorecard yet, so leave the par 3s empty.' : ''}</p>
      <div class="hole-grid">${cells}</div>
      <div class="hole-foot"><span id="rsHoleTotal" class="hint" aria-live="polite"></span>
        <span>${fill ? `<button type="button" class="link-btn" data-holes-par>${fill}</button> ` : ''}<button type="button" class="link-btn" data-holes-clear>Clear</button></span></div>
    </details>`;
  }

  const holeNumbers = () => s.holeScores.map((v) => (v === '' ? null : Number(v)));
  const holesFilled = () => s.holeScores.filter((v) => v !== '').length;
  const puttNumbers = () => s.putts.map((v) => (v === '' ? null : Number(v)));
  // A fairway tapped before the course was changed to one where the hole is a par 3 does not count.
  const fairwayList = () => s.fairways.map((v, i) => (hasFairway(holePars(), i) ? v : null));

  /** The line under the holes for putts and fairways. */
  function sideTotal() {
    if (s.holeTab === 'putts') {
      const filled = puttNumbers().filter((v) => v !== null);
      return filled.length ? `${filled.length} of ${HOLE_COUNT} holes · ${filled.reduce((a, b) => a + b, 0)} putts` : '';
    }
    const drives = fairwayList().filter(Boolean);
    return drives.length ? `${drives.filter((v) => v === 'centre').length} of ${drives.length} fairways hit` : '';
  }

  /** The running total under the holes, and the score filled in from them when it is still empty. */
  function updateHoleTotal() {
    const box = $('rsHoleTotal');
    if (!s || !box) return;
    if (s.holeTab !== 'score') {
      box.textContent = sideTotal();
      return;
    }
    const n = holesFilled();
    if (!n) {
      box.textContent = '';
      return;
    }
    const nums = holeNumbers().filter((v) => v !== null);
    const total = nums.reduce((a, b) => a + b, 0);
    const text = `${n} of ${HOLE_COUNT} holes · ${signed(total)}`;
    if (n < HOLE_COUNT) {
      box.textContent = text;
      return;
    }
    const par = Number(s.par);
    if ((s.score === '' || s.scoreAuto) && Number.isFinite(par) && par > 0) {
      s.score = String(par + total);
      s.scoreAuto = true;
      if ($('rsScore')) $('rsScore').value = s.score;
      updatePreview();
      syncFooter();
    }
    const score = Number(s.score);
    const gap = Number.isFinite(score) && Number.isFinite(par) && s.score !== '' ? score - par - total : 0;
    box.textContent = gap === 0 ? `${text} · adds up to your score` : `${text} · your score is ${signed(score - par)}, so something is off`;
  }

  function stepHole(i, by) {
    const cur = s.holeScores[i] === '' ? 0 : Number(s.holeScores[i]);
    const next = Math.min(HIGHEST_HOLE, Math.max(LOWEST_HOLE, (Number.isFinite(cur) ? cur : 0) + by));
    s.holeScores[i] = String(next);
    s.holesOpen = true;
    if ($('rsHole' + i)) $('rsHole' + i).value = s.holeScores[i];
    updateHoleTotal();
  }

  function stepPutts(i, by) {
    const cur = s.putts[i] === '' ? NaN : Number(s.putts[i]);
    s.putts[i] = String(Number.isFinite(cur) ? Math.min(MOST_PUTTS, Math.max(0, cur + by)) : 2);
    s.holesOpen = true;
    if ($('rsPutt' + i)) $('rsPutt' + i).value = s.putts[i];
    updateHoleTotal();
  }

  function tapFairway(i, side) {
    s.fairways[i] = s.fairways[i] === side ? null : side;
    s.holesOpen = true;
    $('roundSheetBody').querySelectorAll(`[data-fairway="${i}"]`).forEach((b) => {
      const on = b.dataset.side === s.fairways[i];
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    updateHoleTotal();
  }

  /** { putts?, fairways? } to save with the round; throws a plain message when the putts do not fit the score. */
  function sidesToSave(holeScores) {
    if (s.holes === 9) return {};
    const out = {};
    const putts = puttNumbers();
    const problem = puttsProblem(putts, { holeScores, pars: holePars(), score: Number(s.score) });
    if (problem) {
      s.holeTab = 'putts';
      throw new Error(problem);
    }
    if (validPutts(putts)) out.putts = putts;
    const fairways = fairwayList();
    if (validFairways(fairways)) out.fairways = fairways;
    return out;
  }

  /** The 18 numbers to save, null when none were entered; throws a plain message when they are half done or wrong. */
  function holesToSave() {
    if (s.holes === 9 || !holesFilled()) return null;
    if (holesFilled() < HOLE_COUNT) throw new Error(`Fill in all ${HOLE_COUNT} holes, or clear them all. ${HOLE_COUNT - holesFilled()} still empty.`);
    const nums = holeNumbers();
    if (!validHoleScores(nums)) throw new Error(`Each hole must be a whole number from ${LOWEST_HOLE} to ${HIGHEST_HOLE} against par.`);
    const total = nums.reduce((a, b) => a + b, 0);
    const want = Number(s.score) - Number(s.par);
    if (total !== want) {
      throw new Error(`Your holes add up to ${signed(total)} against par (a score of ${Number(s.par) + total}), but the round score is ${s.score} on a par of ${s.par}. Change the score or a hole.`);
    }
    return nums;
  }

  function renderScoreStep() {
    queueMicrotask(updatePreview);
    return `${recap()}<h3 class="flow-q">How did it go?</h3>${dateHolesScore()}<div id="rsPreview" class="rs-preview"></div>${holeEntry()}`;
  }

  function parField() {
    const par = lockedPar();
    return `<div class="formfield"><label for="rsPar">Par${par ? ' (from the tee)' : ''}</label><input type="number" id="rsPar" min="1" max="200" value="${esc(s.par)}"${s.parUnlocked || !par ? '' : ' readonly'}>${par && !s.parUnlocked ? '<button type="button" class="link-btn" data-edit-par>Edit par</button>' : ''}</div>`;
  }

  function qualifyingAndNotes() {
    const nine = s.holes === 9;
    return `<label class="toggle"><input id="rsQualifying" type="checkbox"${s.qualifying && !nine ? ' checked' : ''}${nine ? ' disabled' : ''}><span><strong>Include in handicap calculation</strong><div class="hint">${nine ? '9-hole rounds are recorded but do not count towards the estimate yet.' : 'Turn off for scrambles or part rounds.'}</div></span></label>
      <div class="formfield"><label for="rsNotes">Notes</label><textarea id="rsNotes" rows="2" maxlength="500" placeholder="e.g. Scramble, playing partner…">${esc(s.notes)}</textarea></div>`;
  }

  function ratingBox() {
    if (!needsRatingInput()) return '';
    const label = s.newTee ? 'Add its rating (optional)' : `No ${setName()} rating for these tees yet`;
    return `<div class="rs-box"><strong>${esc(label)}</strong>
      <div class="rs-grid">
        <div class="formfield"><label for="rsRating">${esc(setName())} Course Rating</label><input type="number" id="rsRating" min="50" max="90" step="0.1" value="${esc(s.ratingIn.rating)}"></div>
        <div class="formfield"><label for="rsSlope">Slope Rating</label><input type="number" id="rsSlope" min="55" max="155" step="1" value="${esc(s.ratingIn.slope)}"></div>
      </div>
      <div class="rs-choices">
        <label class="rs-choice"><input type="radio" name="rsShare" value="share"${s.share === 'share' ? ' checked' : ''}> <span><strong>Share with everyone</strong><span class="hint"> Tagged ${esc(sourceLabel(sourceFor()))}. An official course adder can replace it later.</span></span></label>
        <label class="rs-choice"><input type="radio" name="rsShare" value="mine"${s.share === 'mine' ? ' checked' : ''}> <span><strong>Keep for me only</strong><span class="hint"> Nobody else sees it.</span></span></label>
      </div>
      ${s.share === 'share' && !s.newTee ? renderSourcePick('This rating') : ''}</div>`;
  }

  const recorded = () => {
    const names = [holesFilled() === HOLE_COUNT && 'scores', s.putts.some((v) => v !== '') && 'putts', fairwayList().some(Boolean) && 'fairways'].filter(Boolean);
    return names.map((name, i) => (i ? name : name[0].toUpperCase() + name.slice(1)));
  };

  function renderReviewStep() {
    queueMicrotask(updatePreview);
    const score = Number(s.score);
    const par = Number(s.par);
    const over = Number.isFinite(score) && Number.isFinite(par) ? score - par : null;
    const needPar = s.parUnlocked || !lockedPar();
    const row = (k, v) => `<div class="rv-row"><span>${k}</span><strong>${v}</strong></div>`;
    return `<h3 class="flow-q">Check and save</h3>
      <div class="rv-card">
        ${row('Course', esc(s.newVenue ? cleanName(s.newVenue.name) : s.venue.name))}
        ${row('Tees', esc(s.newTee ? cleanName(s.newTee.name === '__other' ? s.newTee.custom : s.newTee.name) : chosenTee()?.name || ''))}
        ${row('Date', esc(s.date))}
        ${row('Holes', esc(s.holes))}
        ${row('Score', `${esc(s.score)}${over === null ? '' : ` <span class="hint">par ${esc(s.par)} · ${esc(signed(over))}</span>`}`)}
        ${s.holes === 18 && recorded().length ? row('Hole by hole', recorded().join(', ')) : ''}
      </div>
      <div id="rsPreview" class="rs-preview"></div>
      ${ratingBox()}
      ${needPar ? `<div class="rs-grid">${parField()}</div>` : ''}
      <details class="rs-more"><summary>More options</summary>
        ${needPar ? '' : `<div class="rs-grid">${parField()}</div>`}
        ${qualifyingAndNotes()}
      </details>`;
  }

  function renderEditPage() {
    queueMicrotask(updatePreview);
    const picker = s.changingCourse || !chosen();
    const head = picker
      ? `${renderSetPrompt()}${renderCourse()}${renderTees()}`
      : `<div class="rv-recap"><div><strong>${esc(s.venue ? s.venue.name : '')}</strong><span class="hint">${esc(chosenTee() ? chosenTee().name + ' tees' : '')}</span></div><button type="button" class="link-btn" data-change-course-edit>Change course or tees</button></div>`;
    if (!chosen()) return head;
    return `${head}${picker ? '' : renderSetPrompt()}
      <section class="rs-step"><div class="rs-label">The round</div>${dateHolesScore()}
        <div class="rs-grid">${parField()}</div>
        ${ratingBox()}<div id="rsPreview" class="rs-preview"></div>
        ${holeEntry()}
        ${qualifyingAndNotes()}</section>`;
  }

  function renderCourse() {
    if (s.newVenue) {
      return `<section class="rs-step"><div class="rs-label">New course</div>
        <div class="rs-grid">
          <div class="formfield"><label for="rsVenueName">Course name</label><input id="rsVenueName" maxlength="80" autocomplete="off" value="${esc(s.newVenue.name)}" placeholder="e.g. Royal Durban Golf Club"></div>
          <div class="formfield"><label for="rsVenueTown">Town (optional)</label><input id="rsVenueTown" maxlength="60" autocomplete="off" value="${esc(s.newVenue.town)}"></div>
        </div>
        ${renderSourcePick('This new course')}
        <div class="rs-note">Everyone will be able to find it. It is tagged ${esc(sourceLabel(sourceFor()))} and added by you.</div>
        <button type="button" class="link-btn" data-change-course>Search again instead</button></section>`;
    }
    if (s.venue) {
      const v = s.venue;
      const who = v.createdBy && v.createdBy === ctx().uid ? ' · added by you' : '';
      return `<section class="rs-step"><div class="rs-card"><div><strong>${esc(v.name)}</strong> ${v.source ? tag(v.source) : ''}
        <div class="hint">${esc([v.town, v.country].filter(Boolean).join(', '))}${who}</div></div>
        <button type="button" class="btn small" data-change-course>Change</button></div></section>`;
    }
    return `<section class="rs-step"><label class="rs-label rs-hidden" for="rsQuery">Search courses</label>
      <input id="rsQuery" class="field" type="search" autocomplete="off" placeholder="Search courses…" value="${esc(s.query)}" aria-controls="rsResults">
      <div id="rsResults" class="rs-list" aria-live="polite"></div></section>`;
  }

  function renderResults() {
    const box = $('rsResults');
    if (!box || s.venue || s.newVenue) return;
    const q = s.query;
    const mine = myTees().filter((r) => looseMatch(r.course + ' ' + r.tee, q));
    const out = [];
    if (mine.length) {
      out.push('<div class="rs-sub">My courses</div>');
      mine.slice(0, 8).forEach((r) => {
        const sameSet = r.ratingSet === curSet() && Number.isFinite(r.rating);
        const info = sameSet ? `par ${r.par} · ${r.rating} / ${r.slope}` : `par ${r.par}`;
        out.push(`<button type="button" class="rs-row" data-pick-mine="${esc(teeKey(r.courseId, r.teeId))}"><span><strong>${esc(r.course)}</strong> · ${esc(r.tee)}<span class="hint">${esc(info)}</span></span><span aria-hidden="true">›</span></button>`);
      });
    }
    const shownIds = new Set(mine.map((r) => r.courseId));
    const results = s.results.filter((v) => !shownIds.has(v.id));
    if (cleanName(q).length >= 3) {
      out.push('<div class="rs-sub">Shared library</div>');
      if (s.searching) out.push('<div class="rs-note">Searching…</div>');
      else if (s.searchError) out.push(`<div class="rs-note">${esc(s.searchError)}</div>`);
      else if (!results.length) out.push('<div class="rs-note">No matching course in the library yet.</div>');
      results.slice(0, 12).forEach((v) => {
        const meta = [v.town, v.country].filter(Boolean).join(', ');
        out.push(`<button type="button" class="rs-row" data-pick-venue="${esc(v.id)}"><span><strong>${esc(v.name)}</strong> ${tag(v.source)}<span class="hint">${esc(meta || 'Choose tees')}</span></span><span aria-hidden="true">›</span></button>`);
      });
      out.push(`<button type="button" class="rs-row rs-new" data-new-venue><span><strong>＋ Add “${esc(cleanName(q))}” as a new course</strong><span class="hint">Only if it is not in the list above.</span></span></button>`);
    } else if (!mine.length) {
      out.push('<div class="rs-note">Type at least 3 letters to search the shared library, or add a new course.</div>');
      out.push('<button type="button" class="rs-row rs-new" data-new-venue><span><strong>＋ Add a new course</strong></span></button>');
    }
    box.innerHTML = out.join('');
  }

  function renderSourcePick(what) {
    if (!isOfficialRole(ctx().role)) return '';
    return `<div class="formfield"><label for="rsSource">${esc(what)} is tagged</label>
      <select id="rsSource"><option value="official"${s.addSource === 'official' ? ' selected' : ''}>Handi official</option><option value="community"${s.addSource === 'community' ? ' selected' : ''}>Community</option></select></div>`;
  }

  function renderTees() {
    if (!s.venue && !s.newVenue) return '';
    const set = curSet();
    let html = '<section class="rs-step"><div class="rs-label">Which tees did you play?</div>';
    if (s.venue && !s.newVenue) {
      if (!s.tees.length && !s.newTee) html += '<div class="rs-note">No tee sets have been added to this course yet.</div>';
      html += '<div class="rs-tees">';
      s.tees.forEach((t) => {
        const b = set ? blockFor(t, set) : null;
        const mineV = set ? myRatingFor(s.venue.id, t.id) : null;
        const text = b
          ? `par ${b.par || '–'} · ${b.rating} / ${b.slope}`
          : mineV
            ? `your values ${mineV.rating} / ${mineV.slope}`
            : set
              ? `no ${setName()} rating yet`
              : '';
        const eff = set ? effectiveRating(t, set, mineV) : null;
        const shots = eff && t.holes === 18 ? courseHandicap(ctx().handicap, eff.rating, eff.slope, eff.par) : null;
        html += `<label class="rs-tee"><input type="radio" name="rsTee" value="${esc(t.id)}"${!s.newTee && s.teeId === t.id ? ' checked' : ''}>
          <span><strong>${esc(t.name)}</strong> <span class="hint">${t.holes} holes · ${esc(text)}${shots === null ? '' : ' · ' + esc(shotsText(shots))}</span></span>${b ? tag(b.source) : ''}</label>`;
      });
      html += '</div>';
    }
    if (s.newTee) {
      const nt = s.newTee;
      html += `<div class="rs-box"><div class="rs-grid">
        <div class="formfield"><label for="rsTeeName">Tee set</label><select id="rsTeeName">${TEE_NAMES.map((n) => `<option${nt.name === n ? ' selected' : ''}>${n}</option>`).join('')}<option value="__other"${nt.name === '__other' ? ' selected' : ''}>Other…</option></select></div>
        <div class="formfield"${nt.name === '__other' ? '' : ' hidden'}><label for="rsTeeCustom">Tee name</label><input id="rsTeeCustom" maxlength="30" value="${esc(nt.custom)}"></div>
        </div>
        ${s.venue && !s.newVenue ? renderSourcePick('This tee set') : ''}
        ${s.venue && !s.newVenue ? '<button type="button" class="link-btn" data-cancel-tee>Cancel adding a tee set</button>' : ''}</div>`;
    } else if (s.venue && !s.newVenue) {
      html += '<button type="button" class="link-btn" data-add-tee>＋ Add a tee set</button>';
    }
    return html + '</section>';
  }

  function updatePreview() {
    const box = $('rsPreview');
    if (!box || !s) return;
    const score = Number(s.score);
    const par = Number(s.par);
    if (!s.score || !s.par || !Number.isFinite(score) || !Number.isFinite(par)) {
      box.textContent = 'Enter your gross score.';
      return;
    }
    const parts = [`Over par ${signed(score - par)}`];
    const v = activeValues();
    const c = ctx();
    if (s.holes === 9) parts.push('9-hole rounds do not produce a differential yet');
    else if (c.ratingMode) {
      if (v) {
        const d = differential(score, v.rating, v.slope);
        const src = v.source === 'mine' ? 'your values' : sourceLabel(v.source);
        parts.push(`Differential ${d === null ? '—' : signed(d)}`);
        parts.push(`using ${esc(setName())} ${v.rating} / ${v.slope} (${esc(src)}${v.asSaved ? ', as saved' : ''})`);
      } else parts.push(s.newTee || needsRatingInput() ? 'Add the rating above to get a differential' : 'No rating, so no differential');
    }
    box.innerHTML = parts.join(' · ');
    if (s.keep && s.useKeep && v && v.asSaved) box.innerHTML += ' <button type="button" class="link-btn" data-use-current>Use current ratings</button>';
  }

  /* ------------------------------------------------------------- events */

  function pickVenue(id) {
    const v = cd.getVenue(id);
    s.venue = v || { id, name: '' };
    s.newVenue = null;
    s.teeId = '';
    s.tees = cd.getTees(id);
    s.error = '';
    render();
    loadTeesFor(id);
  }

  function pickTee(teeId) {
    s.teeId = teeId;
    s.newTee = null;
    s.useKeep = false;
    s.error = '';
    applyTeeDefaults();
    render();
  }

  /* ---- moving between steps ---- */

  /** Checks the course step before leaving it; returns an error message, or ''. */
  function courseProblem() {
    if (s.newVenue && (cleanName(s.newVenue.name).length < 2 || docId(s.newVenue.name).length < 2)) return 'Enter the course name.';
    if (s.newTee && s.newTee.name === '__other' && !docId(s.newTee.custom)) return 'Enter a name for the tee set.';
    return '';
  }

  function go(step) {
    if (!s || !STEPS.includes(step) || step === s.step) return;
    if (STEPS.indexOf(step) > STEPS.indexOf(s.step)) {
      const problem = s.step === 'course' ? courseProblem() : '';
      if (problem) return fail(problem);
      if (!canEnter(step)) return;
    }
    s.error = '';
    host.navigate(step);
  }

  /** The app calls this when the address changes to one of the steps. Returns false if it cannot be shown. */
  function show(step) {
    if (!s) return false;
    const wanted = s.mode === 'edit' ? 'course' : STEPS.includes(step) ? step : 'course';
    const target = canEnter(wanted) ? wanted : 'course';
    s.dir = STEPS.indexOf(target) < STEPS.indexOf(s.step) ? -1 : 1;
    s.step = target;
    render();
    const pageEl = $('roundSheetBody').firstElementChild;
    if (pageEl) pageEl.classList.add('enter', ...(s.dir < 0 ? ['back'] : []));
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (target === 'course' && s.mode === 'add' && $('rsQuery') && !s.venue) $('rsQuery').focus({ preventScroll: true });
    else if (target === 'score' && $('rsScore') && !s.score) $('rsScore').focus({ preventScroll: true });
    return true;
  }

  const next = () => go(STEPS[STEPS.indexOf(s.step) + 1]);
  const back = () => (STEPS.indexOf(s.step) > 0 ? go(STEPS[STEPS.indexOf(s.step) - 1]) : host.cancel());

  function onClick(evt) {
    const t = evt.target;
    let el;
    if ((el = t.closest('[data-pick-mine]'))) {
      const r = myTees().find((x) => teeKey(x.courseId, x.teeId) === el.dataset.pickMine);
      if (!r) return;
      s.venue = cd.getVenue(r.courseId) || { id: r.courseId, name: r.course };
      s.teeId = r.teeId;
      s.tees = cd.getTees(r.courseId);
      applyTeeDefaults();
      render();
      loadTeesFor(r.courseId);
      if (s.mode === 'add') go('score');
    } else if ((el = t.closest('[data-pick-venue]'))) pickVenue(el.dataset.pickVenue);
    else if (t.closest('[data-new-venue]')) {
      s.newVenue = { name: cleanName(s.query), town: '', country: '' };
      s.venue = null;
      s.tees = [];
      s.teeId = '';
      s.newTee = { name: 'White', custom: '' };
      s.parUnlocked = true;
      s.par = s.par || String(s.holes === 9 ? 36 : 72);
      render();
      $('rsVenueName')?.focus();
    } else if (t.closest('[data-change-course]')) {
      s.venue = null;
      s.newVenue = null;
      s.newTee = null;
      s.teeId = '';
      s.tees = [];
      s.error = '';
      render();
    } else if (t.closest('[data-add-tee]')) {
      s.newTee = { name: 'White', custom: '' };
      s.teeId = '';
      s.parUnlocked = true;
      s.par = s.par || String(s.holes === 9 ? 36 : 72);
      render();
    } else if (t.closest('[data-cancel-tee]')) {
      s.newTee = null;
      render();
    } else if (t.closest('[data-edit-par]')) {
      s.parUnlocked = true;
      render();
      $('rsPar')?.focus();
    } else if ((el = t.closest('[data-holes]'))) {
      const holes = Number(el.dataset.holes) === 9 ? 9 : 18;
      if (holes !== s.holes) {
        const wasDefault = s.par === (s.holes === 9 ? '36' : '72') || s.par === String(lockedPar() || '');
        s.holes = holes;
        if (s.useKeep) s.useKeep = false;
        const lock = lockedPar();
        if (!s.editId) s.parUnlocked = !lock;
        if (wasDefault || !s.par) s.par = String(lock || (holes === 9 ? 36 : 72));
        render();
      }
    } else if ((el = t.closest('[data-hole-step]'))) stepHole(Number(el.dataset.holeStep), Number(el.dataset.by));
    else if ((el = t.closest('[data-putt-step]'))) stepPutts(Number(el.dataset.puttStep), Number(el.dataset.by));
    else if ((el = t.closest('[data-fairway]'))) tapFairway(Number(el.dataset.fairway), el.dataset.side);
    else if ((el = t.closest('[data-hole-tab]'))) {
      s.holeTab = el.dataset.holeTab;
      s.holesOpen = true;
      render();
    } else if (t.closest('[data-holes-par]')) {
      if (s.holeTab === 'putts') s.putts = s.putts.map((v) => (v === '' ? '2' : v));
      else s.holeScores = s.holeScores.map((v) => (v === '' ? '0' : v));
      s.holesOpen = true;
      render();
    } else if (t.closest('[data-holes-clear]')) {
      if (s.holeTab === 'putts') s.putts = Array(HOLE_COUNT).fill('');
      else if (s.holeTab === 'fairways') s.fairways = Array(HOLE_COUNT).fill(null);
      else s.holeScores = Array(HOLE_COUNT).fill('');
      render();
    } else if ((el = t.closest('[data-goto]'))) go(el.dataset.goto);
    else if ((el = t.closest('[data-dot]'))) go(el.dataset.dot);
    else if (t.closest('[data-change-course-edit]')) {
      s.changingCourse = true;
      s.venue = null;
      s.teeId = '';
      s.tees = [];
      s.error = '';
      render();
    } else if (t.closest('[data-use-current]')) {
      s.useKeep = false;
      render();
    }
  }

  function onChange(evt) {
    const t = evt.target;
    if (t.name === 'rsSet') {
      s.ratingSet = t.value;
      host.chooseRatingSet(t.value);
      render();
    } else if (t.name === 'rsTee') pickTee(t.value);
    else if (t.name === 'rsShare') {
      s.share = t.value;
      render();
    } else if (t.id === 'rsSource') {
      s.addSource = t.value;
      render();
    } else if (t.id === 'rsTeeName') {
      s.newTee.name = t.value;
      render();
      if (t.value === '__other') $('rsTeeCustom')?.focus();
    }
  }

  function onInput(evt) {
    const t = evt.target;
    const id = t.id;
    if (id === 'rsQuery') {
      s.query = t.value;
      renderResults();
      scheduleSearch();
      return;
    }
    const map = { rsDate: 'date', rsScore: 'score', rsPar: 'par', rsNotes: 'notes' };
    if (t.classList.contains('hole-in')) {
      (id.startsWith('rsPutt') ? s.putts : s.holeScores)[Number(id.slice(6))] = t.value;
      s.holesOpen = true;
      updateHoleTotal();
      return;
    }
    if (map[id]) s[map[id]] = t.value;
    else if (id === 'rsRating') s.ratingIn.rating = t.value;
    else if (id === 'rsSlope') s.ratingIn.slope = t.value;
    else if (id === 'rsQualifying') s.qualifying = t.checked;
    else if (id === 'rsVenueName' && s.newVenue) s.newVenue.name = t.value;
    else if (id === 'rsVenueTown' && s.newVenue) s.newVenue.town = t.value;
    else if (id === 'rsTeeCustom' && s.newTee) s.newTee.custom = t.value;
    else return;
    if (id === 'rsPar' || id === 'rsScore' || id === 'rsRating' || id === 'rsSlope') updatePreview();
    if (id === 'rsScore') {
      s.scoreAuto = false;
      syncFooter();
    }
    if (id === 'rsScore' || id === 'rsPar') updateHoleTotal();
  }

  /* --------------------------------------------------------------- save */

  const fail = (message) => {
    s.error = message;
    render();
    $('roundSheetBody').querySelector('.rs-error')?.scrollIntoView({ block: 'nearest' });
  };

  async function save() {
    if (!s || s.saving) return;
    const c = ctx();
    const set = curSet();
    if (!set) return fail("Choose Men's or Women's ratings first.");
    if (!s.venue && !s.newVenue) return fail('Choose where you played.');
    if (!s.teeId && !s.newTee) return fail('Choose which tees you played.');
    const score = Number(s.score);
    const par = Number(s.par);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date)) return fail('Enter the date.');
    if (!s.score || !Number.isFinite(score) || score <= 0 || score > 999) return fail('Enter your gross score.');
    if (!s.par || !Number.isFinite(par) || par <= 0 || par > 200) return fail('Enter the par.');
    let holeScores = null;
    let sides = {};
    try {
      const tab = s.holeTab;
      s.holeTab = 'score'; // where a problem with the scores is put right
      holeScores = holesToSave();
      s.holeTab = tab;
      sides = sidesToSave(holeScores);
    } catch (error) {
      s.holesOpen = true;
      return fail(error.message);
    }

    s.saving = true;
    syncFooter();
    const bundle = {};
    try {
      let venueId;
      let venueName;
      if (s.newVenue) {
        venueName = cleanName(s.newVenue.name);
        venueId = docId(venueName);
        if (venueName.length < 2 || venueId.length < 2) throw new Error('Enter the course name.');
        const existing = await cd.loadVenue(venueId);
        if (existing) {
          s.venue = existing;
          s.newVenue = null;
          s.tees = await cd.loadTees(existing.id);
          s.newTee = null;
          s.teeId = '';
          s.saving = false;
          return fail(`“${existing.name}” is already in the library, so it has been selected. Choose the tees you played.`);
        }
        bundle.newVenue = { id: venueId, name: venueName, town: s.newVenue.town, country: '', source: sourceFor() };
      } else {
        venueId = s.venue.id;
        venueName = s.venue.name;
        if (!venueName) venueName = (await cd.loadVenue(venueId))?.name || '';
        if (!venueName) throw new Error('That course could not be loaded. Try choosing it again.');
      }

      const typed = c.ratingMode && s.holes === 18 && needsRatingInput() && (s.ratingIn.rating !== '' || s.ratingIn.slope !== '');
      if (typed) {
        if (!validProfile(s.ratingIn.rating, s.ratingIn.slope)) throw new Error(RATING_ERROR);
        if (s.share === 'share' && !validPar(par)) throw new Error('A shared rating needs a par from 27 to 80.');
      }
      const values = typed ? { par, rating: Number(s.ratingIn.rating), slope: Number(s.ratingIn.slope) } : null;

      let teeId;
      let teeName;
      if (s.newTee) {
        teeName = cleanName(s.newTee.name === '__other' ? s.newTee.custom : s.newTee.name).slice(0, 30);
        teeId = docId(teeName);
        if (!teeId) throw new Error('Enter a name for the tee set.');
        if (s.tees.some((t) => t.id === teeId)) throw new Error(`“${teeName}” tees already exist for this course. Select them instead.`);
        if (!validPar(par)) throw new Error('A new tee set needs a par from 27 to 80.');
        const source = s.newVenue ? bundle.newVenue.source : sourceFor();
        const blocks = {};
        if (values && s.share === 'share') blocks[set] = values;
        bundle.newTee = { venueId, id: teeId, name: teeName, holes: s.holes, source, blocks };
      } else {
        teeId = s.teeId;
        teeName = chosenTee()?.name || '';
        if (!teeName) throw new Error('That tee set could not be loaded. Try choosing it again.');
        if (values && s.share === 'share') bundle.share = { venueId, teeId, set, values, source: sourceFor() };
      }
      if (values && s.share === 'mine') bundle.mine = { venueId, teeId, set, rating: values.rating, slope: values.slope };

      const snap = s.holes === 9 ? null : activeValues();
      const round = {
        id: s.editId || 'r-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
        date: s.date,
        courseId: venueId,
        teeId,
        courseName: venueName,
        teeName,
        holes: s.holes,
        ratingSet: set,
        score,
        par,
        qualifying: s.holes === 9 ? false : s.qualifying,
        notes: s.notes.trim().slice(0, 500),
      };
      if (holeScores) round.holeScores = holeScores;
      Object.assign(round, sides);
      if (snap) {
        round.rating = snap.rating;
        round.slope = snap.slope;
        round.ratingSource = snap.source;
      }
      bundle.round = round;

      host.fire(cd.saveRoundBundle(c.uid, c.who, bundle), 'save the round');
      cacheOptimistically(c, bundle, set);
      const edited = Boolean(s.editId);
      s = null;
      host.saved(edited ? 'Round updated' : 'Round added');
      host.done(round.id, edited);
    } catch (error) {
      if (s) {
        s.saving = false;
        fail(error.message || 'Could not save the round.');
      }
    }
  }

  /** Shows what was just written straight away; the server's copy replaces it when it arrives. */
  function cacheOptimistically(c, bundle, set) {
    const stamp = (v, source) => ({ par: v.par, rating: v.rating, slope: v.slope, source, addedBy: c.uid, addedByName: c.who });
    if (bundle.newVenue) {
      const nv = bundle.newVenue;
      cd.cacheVenue({ id: nv.id, name: nv.name, town: nv.town, source: nv.source, createdBy: c.uid, createdAt: Date.now() });
    }
    if (bundle.newTee) {
      const t = bundle.newTee;
      const tee = { id: t.id, name: t.name, holes: t.holes, source: t.source, createdBy: c.uid };
      if (t.blocks[set]) tee[set] = { ...stamp(t.blocks[set], t.source), addedAt: Date.now() };
      cd.cacheTee(t.venueId, tee);
    }
    if (bundle.share) cd.cacheBlock(bundle.share.venueId, bundle.share.teeId, set, stamp(bundle.share.values, bundle.share.source));
  }

  /* -------------------------------------------------------------- wiring */

  function init() {
    const form = $('roundForm');
    form.addEventListener('click', onClick);
    form.addEventListener('change', onChange);
    form.addEventListener('input', onInput);
    form.addEventListener('toggle', (e) => {
      if (s && e.target.classList && e.target.classList.contains('rs-holes')) s.holesOpen = e.target.open;
    }, true);
    form.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !s) return;
      if (e.target.id === 'rsQuery') e.preventDefault();
      else if (e.target.classList.contains('hole-in')) {
        e.preventDefault();
        $(e.target.id.slice(0, 6) + (Number(e.target.id.slice(6)) + 1))?.focus();
      } else if (s.mode === 'add' && s.step !== 'review' && e.target.matches('input:not([type=radio]):not([type=checkbox])')) {
        e.preventDefault();
        if (!$('flowNext').disabled) next();
      }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (s && s.mode === 'add' && s.step !== 'review') next();
      else save();
    });
    $('flowNext').onclick = () => s && next();
    $('flowPrev').onclick = () => s && back();
    $('flowBack').onclick = () => s && back();
    $('flowClose').onclick = () => host.cancel();
    $('deleteRound').onclick = () => s && s.editId && host.deleteRound(s.editId);
  }

  function reset() {
    s = null;
    clearTimeout(searchTimer);
  }

  /** Redraws an open sheet after the mode or rating table changes. */
  function refresh() {
    if (s) render();
  }

  return { init, open, show, reset, refresh, active: () => Boolean(s), step: () => (s ? s.step : ''), mode: () => (s ? s.mode : ''), editId: () => (s ? s.editId : '') };
}
