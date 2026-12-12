// The Add / Edit round sheet: one sheet, one Save.
//
//   1. Where did you play?   your recent tees, then a search of the shared library, then "add it yourself"
//   2. Which tees?           each tee set shows the rating for your rating set (men's or women's)
//   3. How did it go?        date, holes, score, par (from the tee) and a live differential
//
// Nothing is written until Save. Then the round and anything it needs (a new venue, a new tee set, a
// shared rating, your own rating) are saved in one batch, so cancelling never leaves a course behind.
//
// The app (js/app.js) passes in what it owns through `host`:
//   context()          { uid, who, role, ratingSet, ratingMode, handicap, rounds, myRatings }
//   chooseRatingSet(set)  saves the account's rating set
//   fire(promise, what), toast(text), close(), deleteRound(id)

import * as cd from './course-data.js?v=20261212-8';
import {
  SET_LABEL,
  TEE_NAMES,
  cleanName,
  docId,
  matchesQuery,
  rankVenues,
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
} from './courses.js?v=20261212-8';
import { modeSwitch } from './mode-switch.js?v=20261212-8';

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

  function open({ round = null, venueId = '', teeId = '' } = {}) {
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
      keep: round && Number.isFinite(round.rating) ? { rating: round.rating, slope: round.slope, source: round.ratingSource } : null,
      useKeep: Boolean(round && Number.isFinite(round.rating)),
      ratingIn: { rating: '', slope: '' },
      share: 'share',
      addSource: isOfficialRole(c.role) ? 'official' : 'community',
      error: '',
      saving: false,
      changing: false, // the mode and rating table choices are showing
    };
    $('roundTitle').textContent = round ? 'Edit round' : 'Add a round';
    $('deleteRound').style.display = round ? '' : 'none';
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
      const found = await cd.searchVenues(q);
      if (!s || seq !== searchSeq) return;
      const mine = new Set(myTees().map((r) => r.courseId));
      s.results = rankVenues(found, q, { mine, uid: ctx().uid });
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

  function render() {
    const body = $('roundSheetBody');
    const active = document.activeElement && body.contains(document.activeElement) ? document.activeElement : null;
    const focusId = active && active.id;
    const caret = active && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
    body.innerHTML = [renderSetPrompt(), renderCourse(), renderTees(), renderDetails(), s.error ? `<div class="rs-error" role="alert">${esc(s.error)}</div>` : ''].join('');
    if (focusId && $(focusId)) {
      $(focusId).focus();
      if (caret) {
        try {
          $(focusId).setSelectionRange(caret[0], caret[1]);
        } catch {
          /* not a text input */
        }
      }
    } else if (!s.venue && !s.newVenue && $('rsQuery') && !s.editId) {
      $('rsQuery').focus();
    }
    renderResults();
    syncFooter();
  }

  function syncFooter() {
    const ready = Boolean((s.venue || s.newVenue) && (s.teeId || s.newTee));
    $('roundSave').disabled = !ready || s.saving;
    $('roundSave').textContent = s.saving ? 'Saving…' : 'Save round';
  }

  /** Asks for the mode and rating table once; afterwards it is one quiet line with a way to change them. */
  function renderSetPrompt() {
    const c = ctx();
    const set = curSet();
    if (set && !s.changing) {
      const how = c.ratingMode ? `Scoring with ${setName()} ratings` : 'Scoring over par';
      return `<div class="rs-line"><span>${esc(how)}</span> <button type="button" class="link-btn" data-change-calc>Change</button></div>`;
    }
    const choice = (value, label) => `<label class="rs-choice"><input type="radio" name="rsSet" value="${value}"${set === value ? ' checked' : ''}> ${label}</label>`;
    return `<div class="rs-box${set ? '' : ' rs-attn'}">
      <strong>How should your handicap be worked out?</strong>
      ${modeSwitch(c.ratingMode)}
      <strong>Which rating table applies to you?</strong>
      <div class="rs-choices inline">${choice('men', "Men's")}${choice('women', "Women's")}</div>
      <div class="hint">Courses publish separate ratings for men and women. You can change both later.</div>
      ${set ? '<button type="button" class="link-btn" data-done-calc>Done</button>' : ''}</div>`;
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
    return `<section class="rs-step"><label class="rs-label" for="rsQuery">Where did you play?</label>
      <input id="rsQuery" class="field" type="search" autocomplete="off" placeholder="Search courses…" value="${esc(s.query)}" aria-controls="rsResults">
      <div id="rsResults" class="rs-list" aria-live="polite"></div></section>`;
  }

  function renderResults() {
    const box = $('rsResults');
    if (!box || s.venue || s.newVenue) return;
    const q = s.query;
    const mine = myTees().filter((r) => matchesQuery(r.course + ' ' + r.tee, q));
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

  function renderDetails() {
    if (!((s.venue || s.newVenue) && (s.teeId || s.newTee))) return '';
    const c = ctx();
    const tee = chosenTee();
    const nine = s.holes === 9;
    let html = '<section class="rs-step"><div class="rs-label">How did it go?</div><div class="rs-grid">';
    html += `<div class="formfield"><label for="rsDate">Date</label><input type="date" id="rsDate" value="${esc(s.date)}" required></div>`;
    html += `<div class="formfield"><label>Holes</label><div class="rs-seg" role="group" aria-label="Holes played"><button type="button" class="${nine ? '' : 'on'}" data-holes="18">18</button><button type="button" class="${nine ? 'on' : ''}" data-holes="9">9</button></div></div>`;
    html += `<div class="formfield"><label for="rsScore">Gross score</label><input type="number" id="rsScore" min="1" max="999" inputmode="numeric" value="${esc(s.score)}" required></div>`;
    const par = lockedPar();
    html += `<div class="formfield"><label for="rsPar">Par${par ? ' (from the tee)' : ''}</label><input type="number" id="rsPar" min="1" max="200" value="${esc(s.par)}"${s.parUnlocked ? '' : ' readonly'}>${par && !s.parUnlocked ? '<button type="button" class="link-btn" data-edit-par>Edit par</button>' : ''}</div>`;
    html += '</div>';
    if (needsRatingInput()) {
      const label = s.newTee ? 'Add its rating (optional)' : `No ${setName()} rating for these tees yet`;
      html += `<div class="rs-box"><strong>${esc(label)}</strong>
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
    html += `<div id="rsPreview" class="rs-preview"></div>`;
    html += `<label class="toggle"><input id="rsQualifying" type="checkbox"${s.qualifying && !nine ? ' checked' : ''}${nine ? ' disabled' : ''}><span><strong>Include in handicap calculation</strong><div class="hint">${nine ? '9-hole rounds are recorded but do not count towards the estimate yet.' : "Turn off for scrambles, partial rounds, social formats or scores you don't want counted."}</div></span></label>`;
    html += `<details class="rs-more"${s.notes ? ' open' : ''}><summary>Notes</summary><textarea id="rsNotes" rows="2" maxlength="500" placeholder="e.g. Scramble, playing partner…">${esc(s.notes)}</textarea></details>`;
    html += '</section>';
    queueMicrotask(updatePreview);
    return html;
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
        const wasDefault = s.par === (s.holes === 9 ? '36' : '72');
        s.holes = holes;
        if (s.useKeep) s.useKeep = false;
        if (wasDefault || !s.par) s.par = holes === 9 ? '36' : '72';
        render();
      }
    } else if (t.closest('[data-change-calc]')) {
      s.changing = true;
      render();
    } else if (t.closest('[data-done-calc]')) {
      s.changing = false;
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
      s.changing = false;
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
    if (map[id]) s[map[id]] = t.value;
    else if (id === 'rsRating') s.ratingIn.rating = t.value;
    else if (id === 'rsSlope') s.ratingIn.slope = t.value;
    else if (id === 'rsQualifying') s.qualifying = t.checked;
    else if (id === 'rsVenueName' && s.newVenue) s.newVenue.name = t.value;
    else if (id === 'rsVenueTown' && s.newVenue) s.newVenue.town = t.value;
    else if (id === 'rsTeeCustom' && s.newTee) s.newTee.custom = t.value;
    else return;
    if (id === 'rsPar' || id === 'rsScore' || id === 'rsRating' || id === 'rsSlope') updatePreview();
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
      if (snap) {
        round.rating = snap.rating;
        round.slope = snap.slope;
        round.ratingSource = snap.source;
      }
      bundle.round = round;

      host.fire(cd.saveRoundBundle(c.uid, c.who, bundle), 'save the round');
      cacheOptimistically(c, bundle, set);
      const edited = Boolean(s.editId);
      host.close();
      host.toast(edited ? 'Round updated' : 'Round added');
      s = null;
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
    form.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.id === 'rsQuery') e.preventDefault();
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      save();
    });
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

  return { init, open, reset, refresh };
}
