// The Courses page: "My courses" and "Find courses" over the shared course library.
//
// Every course is one card. The header holds the actions for the whole course (star, add a round, edit values,
// details); the body lists its tee sets with the men's and women's rating of each, tagged with where the value came
// from (Handi official, Community or AI found). Edit values and Details open one panel per course, with chips to switch
// between its tee sets, so nothing is repeated on every tee row. Cards collapse.
//
// A player can keep their own values for themselves, share a value when none exists, confirm or flag a shared
// value, and see what a value used to be. Official users (admins and course adders) can also replace a shared value
// and approve AI found ones; the old value is kept in history.
//
// "Find courses" browses the whole library A-Z, a page at a time, and can be narrowed or searched.
//
// The app (js/app.js) passes in what it owns through `host`:
//   context()          { uid, who, role, ratingSet, ratingMode, handicap, rounds, myCourses, myRatings }
//   addRound({ venueId, teeId })    open the Add Round sheet for a course
//   goSettings()       open Settings (to change the rating table)
//   openStats(venueId) open the player's own page for a course (js/course-page.js)
//   fire(promise, what), toast(text)

import * as cd from './course-data.js?v=20261223-1';
import { confirmDialog } from './dialog.js?v=20261223-1';
import { scoreRecord } from './stats.js?v=20261223-1';
import {
  RATING_SETS,
  SET_LABEL,
  TEE_NAMES,
  cleanName,
  docId,
  validProfile,
  validPar,
  RATING_ERROR,
  blockFor,
  effectiveRating,
  describeBlock,
  tallyChecks,
  sourceLabel,
  sourceClass,
  allowedSources,
  isOfficialRole,
  myRatingKey,
  courseHandicap,
  shotsText,
  cardFor,
  canEditCard,
} from './courses.js?v=20261223-1';
import { courseRecord } from './hole-totals.js?v=20261223-1';
import { scorecardTable, scorecardFields, readScorecard } from './scorecard.js?v=20261223-1';

const PAGE_SIZE = 20;
const COLLAPSED_KEY = 'handi.library.collapsed';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tag = (source) => `<span class="tag ${sourceClass(source)}">${esc(sourceLabel(source))}</span>`;

// Which of "my courses" are collapsed is remembered on this device. Storage can be blocked, so it is never relied on.
function loadCollapsed() {
  try {
    return new Set(JSON.parse(localStorage.getItem(COLLAPSED_KEY) || '[]'));
  } catch {
    return new Set();
  }
}
function saveCollapsed(set) {
  try {
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...set]));
  } catch {
    /* not saved: the page still works */
  }
}

export function createLibrary(root, host) {
  const ui = {
    tab: 'mine',
    query: '',
    filter: 'all',
    results: [], // search results
    searching: false,
    searchError: '',
    collapsed: loadCollapsed(), // "my courses" cards the player has collapsed
    open: new Set(), // "find courses" cards that are expanded
    panels: new Map(), // venueId -> { mode: 'edit' | 'details', teeId, set }
    details: new Map(), // "venue__tee" -> { loading, checks, history }
    adding: null, // venue id, or '__new'
    cards: new Set(), // courses whose scorecard is showing
    cardEdit: null, // venue id whose scorecard is being edited
    flash: '',
  };
  const browse = { items: [], page: 0, cursors: [null], hasNext: false, loading: false, error: '', loadedFor: '' };
  let searchTimer = 0;
  let searchSeq = 0;
  let loadedFor = '';

  const ctx = () => host.context();
  const mySet = () => ctx().ratingSet || 'men';
  const keyOf = (venueId, teeId) => `${venueId}__${teeId}`;

  /* ---------------------------------------------------------- my courses */

  function myVenueIds() {
    const c = ctx();
    const ids = new Set(c.rounds.map((r) => r.courseId));
    c.myCourses.forEach((v, id) => ids.add(id));
    return [...ids];
  }

  function myVenues() {
    return myVenueIds()
      .map((id) => cd.getVenue(id) || null)
      .filter(Boolean)
      .filter((v, i, a) => a.findIndex((x) => x.id === v.id) === i)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Loads the venues and tee sets behind the player's rounds and stars. */
  async function loadMine() {
    const key = myVenueIds().sort().join('|');
    if (key === loadedFor) return;
    loadedFor = key;
    await cd.loadVenues(myVenueIds());
    await Promise.all(myVenueIds().map((id) => cd.loadTees(id).catch((e) => console.warn('could not load tees', id, e))));
    render();
  }

  /** Rounds with no rating, at tee sets that now have one the player can use. */
  function fills() {
    const c = ctx();
    const out = [];
    for (const r of c.rounds) {
      if (r.holes === 9 || Number.isFinite(r.rating)) continue;
      const tee = cd.getTee(r.courseId, r.teeId);
      if (!tee) continue;
      const e = effectiveRating(tee, r.ratingSet, c.myRatings.get(myRatingKey(cd.getVenue(r.courseId)?.id || r.courseId, r.teeId, r.ratingSet)));
      if (e) out.push({ id: r.id, rating: e.rating, slope: e.slope, ratingSource: e.source });
    }
    return out;
  }

  /** The tee set a panel opens on: the one the player last played at this course, else the first. */
  function defaultTeeId(v, tees) {
    const last = [...ctx().rounds]
      .filter((r) => r.courseId === v.id && tees.some((t) => t.id === r.teeId))
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    return last ? last.teeId : tees[0]?.id || '';
  }

  /* ------------------------------------------------------------ browsing */

  /** Loads one page of the whole library (or starts over at page one). */
  async function loadBrowse(page = 0, { reset = false } = {}) {
    if (reset) {
      browse.cursors = [null];
      page = 0;
    }
    const c = ctx();
    if (!c) return;
    browse.loading = true;
    browse.error = '';
    const token = `${ui.filter}|${page}|${Date.now()}`;
    browse.loadedFor = token;
    render({ force: true });
    try {
      const res = await cd.browseVenues({ filter: ui.filter, uid: c.uid, after: browse.cursors[page] || null, size: PAGE_SIZE });
      if (browse.loadedFor !== token) return;
      browse.items = res.items;
      browse.page = page;
      browse.hasNext = res.hasNext;
      if (res.hasNext) browse.cursors[page + 1] = res.last;
    } catch (e) {
      console.warn('could not browse the library', e);
      if (browse.loadedFor !== token) return;
      browse.items = [];
      browse.error = 'Could not load the courses. Check your connection and try again.';
    }
    browse.loading = false;
    render({ force: true });
  }

  /* -------------------------------------------------------------- render */

  function typing() {
    const a = document.activeElement;
    return a && root.contains(a) && a.matches('input, textarea, select');
  }

  function render({ force = false } = {}) {
    if (!force && typing()) return;
    const c = ctx();
    if (!c) return; // signed out
    const noSet = !c.ratingSet;
    const toFill = fills();
    let html = `<div class="lib-head"><div class="lib-tabs" role="tablist">
        <button type="button" role="tab" class="${ui.tab === 'mine' ? 'on' : ''}" data-tab="mine" aria-selected="${ui.tab === 'mine'}">My courses</button>
        <button type="button" role="tab" class="${ui.tab === 'find' ? 'on' : ''}" data-tab="find" aria-selected="${ui.tab === 'find'}">Find courses</button></div>
        <div class="hint lib-set">${libraryNote(c, noSet)}</div></div>`;
    if (ui.flash) html += `<div class="mode-note">${esc(ui.flash)}</div>`;
    if (toFill.length) {
      html += `<div class="mode-note">${toFill.length} of your rounds ${toFill.length === 1 ? 'has' : 'have'} no differential, but ${toFill.length === 1 ? 'its tees now have' : 'their tees now have'} a rating you can use. <button type="button" class="link-btn" data-apply-fills>Apply it to ${toFill.length === 1 ? 'that round' : 'those rounds'}</button></div>`;
    }
    html += ui.tab === 'mine' ? renderMine() : renderFind();
    root.innerHTML = html;
  }

  /** What the ratings on this page mean for the player right now. */
  function libraryNote(c, noSet) {
    if (noSet) return 'Choose your rating table to see the ratings that apply to you. <button type="button" class="link-btn" data-go-settings>Open Settings</button>';
    const showing = `Showing ${esc(SET_LABEL[mySet()])} ratings.`;
    if (!c.ratingMode) return `${showing} Ratings are not used while you are in Over par mode.`;
    if (!Number.isFinite(c.handicap)) return showing;
    return `${showing} “You get” is your course handicap. <button class="info-trigger" type="button" data-help="courseHandicap" aria-expanded="false" aria-label="About course handicap">i</button>`;
  }

  function renderMine() {
    const venues = myVenues();
    if (!venues.length) {
      return `<div class="empty">No courses yet. Add a round and pick a course, or use <strong>Find courses</strong> to browse the shared library.</div>`;
    }
    const allCollapsed = venues.every((v) => ui.collapsed.has(v.id));
    return `<div class="lib-tools"><span class="hint">${venues.length} ${venues.length === 1 ? 'course' : 'courses'}</span>
        <button type="button" class="btn small" data-collapse-all="${allCollapsed ? 'expand' : 'collapse'}">${allCollapsed ? 'Expand all' : 'Collapse all'}</button></div>
      ${venues.map((v) => venueCard(v, { open: !ui.collapsed.has(v.id) })).join('')}`;
  }

  function renderFind() {
    const c = ctx();
    const searching = cleanName(ui.query).length >= 3;
    let html = `<div class="lib-search"><input id="libQuery" class="field search" type="search" autocomplete="off" placeholder="Search by name, or browse everything below…" value="${esc(ui.query)}">
      <select id="libFilter" class="field" aria-label="Filter courses">
        <option value="all"${ui.filter === 'all' ? ' selected' : ''}>All courses</option>
        <option value="official"${ui.filter === 'official' ? ' selected' : ''}>Handi official</option>
        <option value="community"${ui.filter === 'community' ? ' selected' : ''}>Community</option>
        <option value="ai"${ui.filter === 'ai' ? ' selected' : ''}>AI found (needs review)</option>
        <option value="me"${ui.filter === 'me' ? ' selected' : ''}>Added by me</option></select></div>`;
    if (searching) {
      let list = ui.results;
      if (ui.filter === 'official') list = list.filter((v) => v.source === 'official');
      else if (ui.filter === 'community') list = list.filter((v) => v.source === 'community' || !v.source);
      else if (ui.filter === 'ai') list = list.filter((v) => v.source === 'ai');
      else if (ui.filter === 'me') list = list.filter((v) => v.createdBy === c.uid);
      if (ui.searching) html += '<div class="empty">Searching…</div>';
      else if (ui.searchError) html += `<div class="empty">${esc(ui.searchError)}</div>`;
      else if (!list.length) html += '<div class="empty">No matching course. Clear the search to browse everything.</div>';
      else html += list.map((v) => venueCard(v, { open: ui.open.has(v.id) })).join('');
    } else {
      html += renderBrowse();
    }
    html += ui.adding === '__new' ? newVenueForm() : `<div class="lib-add"><button type="button" class="btn" data-new-venue>＋ Add a course that is not in the library</button></div>`;
    return html;
  }

  function renderBrowse() {
    if (browse.loading && !browse.items.length) return '<div class="empty">Loading courses…</div>';
    if (browse.error) return `<div class="empty">${esc(browse.error)} <button type="button" class="link-btn" data-browse-retry>Try again</button></div>`;
    if (!browse.items.length) {
      const what = { ai: 'Nothing is waiting for review.', me: 'You have not added any courses yet.', official: 'No Handi official courses yet.', community: 'No community courses yet.' }[ui.filter];
      return `<div class="empty">${esc(what || 'The library is empty.')}</div>`;
    }
    const first = browse.page * PAGE_SIZE + 1;
    const last = first + browse.items.length - 1;
    const pager = `<nav class="lib-pager" aria-label="Pages">
        <button type="button" class="btn small" data-page="prev"${browse.page === 0 || browse.loading ? ' disabled' : ''}>‹ Previous</button>
        <span class="hint">Showing ${first}–${last}${browse.hasNext ? '' : ' (end of the list)'}</span>
        <button type="button" class="btn small" data-page="next"${!browse.hasNext || browse.loading ? ' disabled' : ''}>Next ›</button></nav>`;
    return `${pager}<div class="${browse.loading ? 'lib-loading' : ''}">${browse.items.map((v) => venueCard(v, { open: ui.open.has(v.id) })).join('')}</div>${pager}`;
  }

  /* ----------------------------------------------------------- course card */

  const hasAi = (tees) => tees.some((t) => RATING_SETS.some((s) => t[s] && t[s].source === 'ai'));
  function canApprove(v, tees) {
    return isOfficialRole(ctx().role) && (hasAi(tees) || (v.source === 'ai' && ctx().role === 'admin'));
  }

  function venueCard(v, { open }) {
    const c = ctx();
    const starred = c.myCourses.has(v.id);
    const tees = cd.getTees(v.id);
    const panel = ui.panels.get(v.id);
    const meta = [v.town, v.country].filter(Boolean).join(', ');
    const by = v.createdBy && v.createdBy === c.uid ? 'Added by you' : '';
    const summary = !open && tees.length ? `${tees.length} tee ${tees.length === 1 ? 'set' : 'sets'}: ${tees.map((t) => t.name).join(', ')}` : '';
    let body = '';
    if (open) {
      body = tees.length ? tees.map((t) => teeRow(v, t, panel && panel.teeId === t.id)).join('') : '<div class="hint lib-empty">No tee sets added yet.</div>';
      if (panel) body += renderPanel(v, tees, panel);
      body += cardSection(v);
      body += ui.adding === v.id ? teeForm(v) : `<button type="button" class="link-btn" data-add-tee="${esc(v.id)}">＋ Add a tee set</button>`;
    }
    const modeBtn = (mode, label) => `<button type="button" class="btn small${panel && panel.mode === mode ? ' on' : ''}" data-panel-open="${mode}" data-venue="${esc(v.id)}" aria-pressed="${Boolean(panel && panel.mode === mode)}">${label}</button>`;
    return `<article class="venue${open ? '' : ' collapsed'}" data-venue="${esc(v.id)}">
      <header class="venue-head">
        <button type="button" class="chev" data-toggle="${esc(v.id)}" aria-expanded="${open}" aria-label="${open ? 'Collapse' : 'Expand'} ${esc(v.name)}"><span aria-hidden="true">${open ? '▾' : '▸'}</span></button>
        <div class="venue-title"><strong>${esc(v.name)}</strong> ${tag(v.source)}
          <div class="hint">${esc([meta, by, summary].filter(Boolean).join(' · '))}</div></div>
        <div class="row-actions">
          <button type="button" class="btn small" data-star="${esc(v.id)}" aria-pressed="${starred}">${starred ? '★ Starred' : '☆ Star'}</button>
          ${modeBtn('edit', 'Edit values')}${modeBtn('details', 'Details')}
          ${canApprove(v, tees) ? `<button type="button" class="btn small" data-approve-venue="${esc(v.id)}">Approve all as official</button>` : ''}
          <button type="button" class="btn small primary" data-add-round="${esc(v.id)}">Add round</button>
        </div></header>${statsLine(v)}${body ? `<div class="venue-body">${body}</div>` : ''}</article>`;
  }

  /** The player's rounds here in one line, with the way to their page for this course. */
  function statsLine(v) {
    const rec = courseRecord(ctx().rounds.filter((r) => (cd.getVenue(r.courseId)?.id || r.courseId) === v.id));
    if (!rec.played) return '';
    const scores = rec.counted ? ` · average <b>${rec.average.toFixed(1)}</b> · best <b>${rec.best}</b>` : '';
    return `<div class="venue-stats"><span><b>${rec.played}</b> ${rec.played === 1 ? 'round' : 'rounds'}${scores}</span><button type="button" class="btn small" data-my-stats="${esc(v.id)}">My stats here</button></div>`;
  }

  /** Par and stroke per hole: a link until opened, then the table and (if allowed) the form. */
  function cardSection(v) {
    const card = cardFor(cd.getVenue(v.id) || v);
    const editable = canEditCard(ctx().role, card);
    if (ui.cardEdit === v.id && editable) {
      const lockPars = Boolean(card) && !isOfficialRole(ctx().role);
      return `<form class="sc-form" data-card-form data-venue="${esc(v.id)}" novalidate>
        <div class="hint">Par and stroke index of each hole, as printed on the scorecard. Stroke can be left empty. Everyone sees this.</div>
        ${scorecardFields(card, { lockPars })}
        <div class="set-msg error" data-card-error role="alert"></div>
        <div class="row-actions left"><button type="submit" class="btn primary small">Save scorecard</button><button type="button" class="btn small" data-card-cancel>Cancel</button></div></form>`;
    }
    if (!card) return `<button type="button" class="link-btn" data-card-edit="${esc(v.id)}">＋ Add par and stroke for each hole</button> `;
    if (!ui.cards.has(v.id)) return `<button type="button" class="link-btn" data-card-show="${esc(v.id)}">Show scorecard</button> `;
    const edit = editable ? `<button type="button" class="link-btn" data-card-edit="${esc(v.id)}">${card.strokeIndex ? 'Edit scorecard' : 'Add stroke'}</button>` : '';
    return `<div class="sc-block">${scorecardTable(card)}<div class="row-actions left"><button type="button" class="link-btn" data-card-show="${esc(v.id)}">Hide scorecard</button> ${edit}</div></div>`;
  }

  async function saveScorecard(form) {
    const c = ctx();
    const venueId = form.dataset.venue;
    const box = form.querySelector('[data-card-error]');
    const read = readScorecard(form);
    if (read.error) return (box.textContent = read.error);
    box.textContent = 'Saving…';
    try {
      await cd.saveCard(c.uid, c.who, venueId, read.card);
    } catch (e) {
      console.warn('could not save the scorecard', e);
      return (box.textContent = 'Could not save the scorecard.');
    }
    ui.cardEdit = null;
    ui.cards.add(venueId);
    host.toast('Scorecard saved');
    render({ force: true });
  }

  function setLine(v, t, set) {
    const c = ctx();
    const block = blockFor(t, set);
    const own = c.myRatings.get(myRatingKey(v.id, t.id, set)) || null;
    const eff = effectiveRating(t, set, own);
    const label = SET_LABEL[set];
    const lead = set === mySet() ? ' lead' : '';
    if (!eff) return `<div class="tee-set${lead}"><span class="set-name">${label}</span><span class="hint">no rating yet</span></div>`;
    const par = eff.par ? ` · par ${eff.par}` : '';
    const chip = eff.custom ? '<span class="tag mine">Your values</span>' : tag(eff.source);
    const shared = eff.custom && block ? `<span class="hint">shared: ${block.rating} / ${block.slope}</span>` : eff.custom ? '<span class="hint">none shared yet</span>' : '';
    const shots = set === mySet() && t.holes === 18 ? courseHandicap(c.handicap, eff.rating, eff.slope, eff.par) : null;
    return `<div class="tee-set${lead}"><span class="set-name">${label}</span><span><strong>${eff.rating} / ${eff.slope}</strong>${par}</span>${chip}${shared}${shots === null ? '' : `<span class="shots">${esc(shotsText(shots))}</span>`}</div>`;
  }

  /** The player's own record at a tee set, by the same rule as "At these tees" on a round's page. */
  function recordLine(v, t) {
    const rec = scoreRecord(ctx().rounds.filter((r) => r.teeId === t.id && (cd.getVenue(r.courseId)?.id || r.courseId) === v.id));
    if (!rec) return '';
    return `<div class="hint tee-record">Your qualifying rounds: ${rec.times} · average ${rec.average.toFixed(1)} · best ${rec.best}</div>`;
  }

  /** A tee set: read-only. While a panel is open, clicking a row switches the panel to it. */
  function teeRow(v, t, selected) {
    const sets = [mySet(), ...RATING_SETS.filter((s) => s !== mySet())];
    const clickable = ui.panels.has(v.id);
    return `<div class="tee${selected ? ' selected' : ''}${clickable ? ' pickable' : ''}" data-tee-row="${esc(keyOf(v.id, t.id))}"${clickable ? ` data-pick-tee="${esc(t.id)}" data-venue="${esc(v.id)}"` : ''}>
      <div class="tee-main">
        <div class="tee-name"><strong>${esc(t.name)}</strong> <span class="hint">${t.holes} holes</span></div>
        <div class="tee-sets">${sets.map((s) => setLine(v, t, s)).join('')}${recordLine(v, t)}</div></div></div>`;
  }

  /* --------------------------------------------------------------- panel */

  function renderPanel(v, tees, panel) {
    if (!tees.length) return '<div class="venue-panel hint">Add a tee set first.</div>';
    const t = tees.find((x) => x.id === panel.teeId) || tees[0];
    const chips = tees.map((x) => `<button type="button" class="chip${x.id === t.id ? ' on' : ''}" data-pick-tee="${esc(x.id)}" data-venue="${esc(v.id)}" aria-pressed="${x.id === t.id}">${esc(x.name)}</button>`).join('');
    return `<section class="venue-panel" data-panel data-venue="${esc(v.id)}" data-tee="${esc(t.id)}">
      <div class="panel-bar">
        <div class="lib-tabs small" role="tablist">
          <button type="button" role="tab" class="${panel.mode === 'edit' ? 'on' : ''}" data-panel-open="edit" data-venue="${esc(v.id)}">Edit values</button>
          <button type="button" role="tab" class="${panel.mode === 'details' ? 'on' : ''}" data-panel-open="details" data-venue="${esc(v.id)}">Details</button></div>
        <div class="chips" role="group" aria-label="Tee set"><span class="hint">Tee set</span>${chips}</div>
        <button type="button" class="iconbtn" data-panel-close="${esc(v.id)}" aria-label="Close panel">×</button></div>
      ${panel.mode === 'edit' ? editor(v, t, panel) : detailsPanel(v, t)}</section>`;
  }

  function editor(v, t, panel) {
    const c = ctx();
    const set = panel.set;
    const block = blockFor(t, set);
    const own = c.myRatings.get(myRatingKey(v.id, t.id, set)) || null;
    const eff = effectiveRating(t, set, own);
    const official = isOfficialRole(c.role);
    const canShare = !block || official;
    const aiNote = block && block.source === 'ai' ? ' This value was found by an AI and has not been reviewed; check it, then approve it or correct it.' : '';
    const replaceNote = block && official ? `This replaces ${esc(describeBlock(block, c.uid))}. The old value is kept in history.` : '';
    return `<form class="tee-edit" data-edit-form data-venue="${esc(v.id)}" data-tee="${esc(t.id)}" novalidate>
      <div class="rs-choices inline">${RATING_SETS.map((s) => `<label class="rs-choice"><input type="radio" name="edSet" value="${s}"${s === set ? ' checked' : ''}> ${esc(SET_LABEL[s])}</label>`).join('')}</div>
      <div class="rs-grid three">
        <div class="formfield"><label for="edPar">Par</label><input id="edPar" type="number" min="27" max="80" step="1" value="${esc(eff?.par ?? block?.par ?? '')}"></div>
        <div class="formfield"><label for="edRating">Course Rating</label><input id="edRating" type="number" min="50" max="90" step="0.1" value="${esc(eff ? eff.rating : '')}"></div>
        <div class="formfield"><label for="edSlope">Slope Rating</label><input id="edSlope" type="number" min="55" max="155" step="1" value="${esc(eff ? eff.slope : '')}"></div>
      </div>
      ${official && canShare ? `<div class="formfield"><label for="edSource">Tag the shared value as</label><select id="edSource"><option value="official">Handi official</option><option value="community">Community</option></select></div>` : ''}
      <div class="row-actions left">
        <button type="button" class="btn small" data-save-mine>Save for me only</button>
        ${canShare ? `<button type="button" class="btn small primary" data-save-shared>${block ? 'Replace shared value' : 'Share with everyone'}</button>` : ''}
        ${block && block.source === 'ai' && official ? '<button type="button" class="btn small" data-approve-block>Approve as official</button>' : ''}
        ${own ? '<button type="button" class="btn small" data-use-shared>Use shared value</button>' : ''}
      </div>
      <div class="hint">${block && !canShare ? `A shared value already exists (${esc(describeBlock(block, c.uid))}). Your values apply only to you; confirm or flag the shared one under Details.` : block ? esc(replaceNote + aiNote) : 'No shared value yet. If you share one, it is tagged ' + esc(sourceLabel(official ? 'official' : 'community')) + ' and added by you; an official course adder can replace it later.'}</div>
      <div class="set-msg error" data-edit-error role="alert"></div></form>`;
  }

  function detailsPanel(v, t) {
    const c = ctx();
    const d = ui.details.get(keyOf(v.id, t.id));
    if (!d || d.loading) return '<div class="tee-details hint">Loading…</div>';
    let html = `<div class="tee-details" data-venue="${esc(v.id)}" data-tee="${esc(t.id)}">`;
    for (const set of RATING_SETS) {
      const block = blockFor(t, set);
      html += `<div class="det-set"><strong>${esc(SET_LABEL[set])}</strong> `;
      if (!block) {
        html += '<span class="hint">No shared rating.</span></div>';
        continue;
      }
      const { confirms, flags } = tallyChecks(d.checks, set, block);
      const mine = d.checks.find((x) => x.uid === c.uid && x.set === set && Number(x.rating) === block.rating && Number(x.slope) === block.slope);
      html += `${block.rating} / ${block.slope}${block.par ? ' · par ' + block.par : ''}<div class="hint">${esc(describeBlock(block, c.uid))}${block.sourceUrl ? ` · <a href="${esc(block.sourceUrl)}" target="_blank" rel="noopener noreferrer">source</a>` : ''}</div>
        <div class="hint">Confirmed by ${confirms} ${confirms === 1 ? 'golfer' : 'golfers'}${flags ? ` · flagged by ${flags}` : ''}</div>
        <div class="row-actions left">${
          mine
            ? `<button type="button" class="btn small" data-withdraw="${set}">Withdraw my ${mine.kind === 'flag' ? 'flag' : 'confirmation'}</button>`
            : `<button type="button" class="btn small" data-confirm="${set}">This is right</button><button type="button" class="btn small" data-flag="${set}">This looks wrong</button>`
        }</div></div>`;
    }
    if (d.history.length) {
      html += `<div class="det-set"><strong>History</strong>${d.history
        .map((h) => {
          const when = h.replacedAt?.toMillis ? new Date(h.replacedAt.toMillis()).toISOString().slice(0, 10) : '';
          return `<div class="hint">${esc(SET_LABEL[h.set] || h.set)} was ${h.rating} / ${h.slope} (${esc(sourceLabel(h.source))}${h.addedByName ? ', added by ' + esc(h.addedByName) : ''}), replaced by ${esc(h.replacedByName || 'an official user')} ${esc(when)}</div>`;
        })
        .join('')}</div>`;
    }
    return html + '</div>';
  }

  /** Opens (or switches, or closes) a course's panel. Makes sure the card is expanded and the tee sets are loaded. */
  async function openPanel(venueId, mode, teeId = '') {
    const existing = ui.panels.get(venueId);
    if (existing && existing.mode === mode && !teeId) {
      ui.panels.delete(venueId);
      return render({ force: true });
    }
    ui.collapsed.delete(venueId);
    saveCollapsed(ui.collapsed);
    ui.open.add(venueId);
    const tees = await cd.loadTees(venueId).catch(() => cd.getTees(venueId));
    const v = cd.getVenue(venueId);
    const tee = teeId && tees.some((t) => t.id === teeId) ? teeId : existing?.teeId || defaultTeeId(v, tees);
    ui.panels.set(venueId, { mode, teeId: tee, set: existing?.set || mySet() });
    if (mode === 'details' && tee) await ensureDetails(venueId, tee);
    render({ force: true });
  }

  async function ensureDetails(venueId, teeId) {
    const key = keyOf(venueId, teeId);
    if (ui.details.has(key) && !ui.details.get(key).loading) return;
    ui.details.set(key, { loading: true, checks: [], history: [] });
    render({ force: true });
    try {
      const [checks, history] = await Promise.all([cd.loadChecks(venueId, teeId), cd.loadHistory(venueId, teeId).catch(() => [])]);
      ui.details.set(key, { loading: false, checks, history });
    } catch (error) {
      console.warn('could not load details', error);
      ui.details.set(key, { loading: false, checks: [], history: [] });
    }
  }

  /* ------------------------------------------------------------- forms */

  function teeForm(v) {
    const official = isOfficialRole(ctx().role);
    return `<form class="tee-edit" data-tee-form data-venue="${esc(v.id)}" novalidate>${teeFields(official)}
      <div class="row-actions left"><button type="submit" class="btn small primary">Add tee set</button><button type="button" class="btn small" data-cancel-add>Cancel</button></div>
      <div class="set-msg error" data-edit-error role="alert"></div></form>`;
  }

  function teeFields(official) {
    return `<div class="rs-grid three">
        <div class="formfield"><label for="ntName">Tee set</label><select id="ntName">${TEE_NAMES.map((n) => `<option>${n}</option>`).join('')}<option value="__other">Other…</option></select></div>
        <div class="formfield" id="ntCustomWrap" hidden><label for="ntCustom">Tee name</label><input id="ntCustom" maxlength="30"></div>
        <div class="formfield"><label>Holes</label><div class="rs-choices inline"><label class="rs-choice"><input type="radio" name="ntHoles" value="18" checked> 18</label><label class="rs-choice"><input type="radio" name="ntHoles" value="9"> 9</label></div></div>
      </div>
      <div class="hint">Optionally add a rating now (for ${esc(SET_LABEL[mySet()])}); you can add the other table later.</div>
      <div class="rs-grid three">
        <div class="formfield"><label for="ntPar">Par</label><input id="ntPar" type="number" min="27" max="80" step="1"></div>
        <div class="formfield"><label for="ntRating">Course Rating</label><input id="ntRating" type="number" min="50" max="90" step="0.1"></div>
        <div class="formfield"><label for="ntSlope">Slope Rating</label><input id="ntSlope" type="number" min="55" max="155" step="1"></div>
      </div>
      ${official ? `<div class="formfield"><label for="ntSource">Tag as</label><select id="ntSource"><option value="official">Handi official</option><option value="community">Community</option></select></div>` : ''}`;
  }

  function newVenueForm() {
    const official = isOfficialRole(ctx().role);
    return `<form class="venue new-venue" data-venue-form novalidate><strong>Add a new course</strong>
      <div class="hint">Check Find courses first. Everyone will be able to see this course.</div>
      <div class="rs-grid">
        <div class="formfield"><label for="nvName">Course name</label><input id="nvName" maxlength="80" autocomplete="off" value="${esc(cleanName(ui.query))}"></div>
        <div class="formfield"><label for="nvTown">Town (optional)</label><input id="nvTown" maxlength="60" autocomplete="off"></div>
      </div>
      ${teeFields(official)}
      <div class="row-actions left"><button type="submit" class="btn primary">Add course</button><button type="button" class="btn" data-cancel-add>Cancel</button></div>
      <div class="set-msg error" data-edit-error role="alert"></div></form>`;
  }

  /* -------------------------------------------------------------- search */

  function scheduleSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 250);
  }

  /** Redraws after a search change, putting the cursor back in the search box (a redraw replaces it). */
  function renderKeepingSearchFocus() {
    render({ force: true });
    const input = root.querySelector('#libQuery');
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  }

  async function runSearch() {
    const q = ui.query;
    const seq = ++searchSeq;
    if (cleanName(q).length < 3) {
      // too short to search: go back to browsing the whole library
      ui.results = [];
      ui.searching = false;
      if (!browse.items.length && !browse.loading) loadBrowse(0, { reset: true });
      return renderKeepingSearchFocus();
    }
    ui.searching = true;
    try {
      ui.results = await cd.searchVenues(q, { mine: new Set(myVenueIds()), uid: ctx().uid });
      ui.searchError = '';
    } catch (error) {
      console.warn('course search failed', error);
      ui.results = [];
      ui.searchError = 'Search is unavailable right now. Check your connection.';
    }
    if (seq !== searchSeq) return;
    ui.searching = false;
    renderKeepingSearchFocus();
  }

  /* ------------------------------------------------------------- actions */

  const msg = (form, text) => {
    const box = form.querySelector('[data-edit-error]');
    if (box) box.textContent = text;
  };

  async function offerApply(venueId, teeId, set, values, source) {
    const c = ctx();
    const mineRounds = c.rounds.filter((r) => r.courseId === venueId && r.teeId === teeId && r.ratingSet === set && r.holes !== 9);
    const changed = mineRounds.filter((r) => !Number.isFinite(r.rating) || r.rating !== values.rating || r.slope !== values.slope);
    if (!changed.length) return;
    const ok = await confirmDialog({
      title: `Apply these values to ${changed.length === 1 ? 'one earlier round' : `${changed.length} earlier rounds`}?`,
      message: 'This updates their differentials. New rounds use the new values either way.',
      confirmLabel: 'Update rounds',
      cancelLabel: 'Leave them',
    });
    if (ok) host.fire(cd.updateRoundSnapshots(c.uid, changed.map((r) => ({ id: r.id, rating: values.rating, slope: values.slope, ratingSource: source }))), 'update your earlier rounds');
  }

  function readValues(form, { needPar }) {
    const par = Number(form.querySelector('#edPar')?.value);
    const rating = Number(form.querySelector('#edRating').value);
    const slope = Number(form.querySelector('#edSlope').value);
    if (!form.querySelector('#edRating').value || !validProfile(rating, slope)) return { error: RATING_ERROR };
    if (needPar && !validPar(par)) return { error: 'Enter the par for these tees (27 to 80).' };
    return { values: { par, rating, slope } };
  }

  const closePanel = (venueId) => ui.panels.delete(venueId);

  function saveMine(form) {
    const c = ctx();
    const { venue, tee } = form.dataset;
    const set = ui.panels.get(venue).set;
    const r = readValues(form, { needPar: false });
    if (r.error) return msg(form, r.error);
    const block = blockFor(cd.getTee(venue, tee), set);
    if (block && block.rating === r.values.rating && block.slope === r.values.slope) {
      host.fire(cd.clearMyRating(c.uid, venue, tee, set), 'save your values');
      host.toast('Those match the shared values, so you are using the shared ones');
      offerApply(venue, tee, set, r.values, block.source);
    } else {
      host.fire(cd.saveMyRating(c.uid, venue, tee, set, r.values), 'save your values');
      host.toast('Saved for you only');
      offerApply(venue, tee, set, r.values, 'mine');
    }
    closePanel(venue);
    render({ force: true });
  }

  async function saveShared(form) {
    const c = ctx();
    const { venue, tee } = form.dataset;
    const set = ui.panels.get(venue).set;
    const r = readValues(form, { needPar: true });
    if (r.error) return msg(form, r.error);
    const t = cd.getTee(venue, tee);
    const previous = t && t[set] ? t[set] : null;
    const source = allowedSources(c.role).includes(form.querySelector('#edSource')?.value) ? form.querySelector('#edSource').value : 'community';
    if (previous && !(await confirmDialog({
      title: `Replace the shared ${SET_LABEL[set]} rating?`,
      message: 'Everyone will see the new value. The current one stays in the history.',
      confirmLabel: 'Replace for everyone',
    }))) return;
    host.fire(cd.setSharedRating(c.uid, c.who, { venueId: venue, teeId: tee, set, values: r.values, source, previous }), 'share the rating');
    cd.cacheBlock(venue, tee, set, { ...r.values, source, addedBy: c.uid, addedByName: c.who });
    host.toast(previous ? 'Shared value replaced' : 'Shared with everyone');
    ui.details.delete(keyOf(venue, tee));
    offerApply(venue, tee, set, r.values, source);
    closePanel(venue);
    render({ force: true });
  }

  function approveBlock(form) {
    const c = ctx();
    const { venue, tee } = form.dataset;
    const set = ui.panels.get(venue).set;
    const t = cd.getTee(venue, tee);
    const block = blockFor(t, set);
    if (!block || block.source !== 'ai') return;
    host.fire(cd.setSharedRating(c.uid, c.who, { venueId: venue, teeId: tee, set, values: { par: block.par || t[set].par, rating: block.rating, slope: block.slope }, source: 'official', previous: t[set], sourceUrl: block.sourceUrl }), 'approve the rating');
    cd.cacheBlock(venue, tee, set, { par: block.par, rating: block.rating, slope: block.slope, source: 'official', addedBy: c.uid, addedByName: c.who, sourceUrl: block.sourceUrl });
    ui.details.delete(keyOf(venue, tee));
    host.toast('Approved as official');
    closePanel(venue);
    render({ force: true });
  }

  async function approveAll(venueId) {
    const c = ctx();
    const v = cd.getVenue(venueId);
    if (!(await confirmDialog({
      title: `Approve the AI-found ratings for ${v ? v.name : 'this course'}?`,
      message: 'They become Handi official. The AI-found values stay in the history.',
      confirmLabel: 'Approve',
    }))) return;
    try {
      const n = await cd.approveVenue(c.uid, c.who, venueId, { retagVenue: c.role === 'admin' });
      ui.details.forEach((_, k) => k.startsWith(venueId + '__') && ui.details.delete(k));
      host.toast(n ? `${n} ${n === 1 ? 'rating' : 'ratings'} approved` : 'Nothing to approve');
      if (ui.tab === 'find' && ui.filter === 'ai') {
        // an approved course leaves the review list
        browse.items = browse.items.filter((x) => x.id !== venueId);
      }
    } catch (e) {
      console.error(e);
      host.toast('Could not approve those ratings.');
    }
    render({ force: true });
  }

  async function check(venueId, teeId, set, kind) {
    const c = ctx();
    const block = blockFor(cd.getTee(venueId, teeId), set);
    if (!block) return;
    let note = '';
    if (kind === 'flag') {
      note = await confirmDialog({
        title: 'Flag this rating',
        message: 'An admin will look at it.',
        confirmLabel: 'Flag rating',
        field: { label: 'What looks wrong? (optional)', maxLength: 200, placeholder: 'e.g. The slope is for the white tees' },
      });
      if (note === null) return;
    }
    host.fire(cd.submitCheck(c.uid, { venueId, teeId, set, kind, rating: block.rating, slope: block.slope, note }), kind === 'flag' ? 'flag the rating' : 'confirm the rating');
    const d = ui.details.get(keyOf(venueId, teeId));
    if (d) d.checks = [...d.checks.filter((x) => !(x.uid === c.uid && x.set === set)), { uid: c.uid, set, kind, rating: block.rating, slope: block.slope }];
    host.toast(kind === 'flag' ? 'Thanks, an admin can review it' : 'Thanks for confirming');
    render({ force: true });
  }

  function withdraw(venueId, teeId, set) {
    const c = ctx();
    host.fire(cd.removeCheck(c.uid, venueId, teeId, set), 'withdraw your response');
    const d = ui.details.get(keyOf(venueId, teeId));
    if (d) d.checks = d.checks.filter((x) => !(x.uid === c.uid && x.set === set));
    render({ force: true });
  }

  function readTee(form, official) {
    const c = ctx();
    const set = mySet();
    const pick = form.querySelector('#ntName').value;
    const name = cleanName(pick === '__other' ? form.querySelector('#ntCustom').value : pick).slice(0, 30);
    const id = docId(name);
    if (!id) return { error: 'Enter a name for the tee set.' };
    const holes = form.querySelector('[name=ntHoles]:checked')?.value === '9' ? 9 : 18;
    const ratingRaw = form.querySelector('#ntRating').value;
    const slopeRaw = form.querySelector('#ntSlope').value;
    const blocks = {};
    if (ratingRaw || slopeRaw || form.querySelector('#ntPar').value) {
      const par = Number(form.querySelector('#ntPar').value);
      if (!validProfile(ratingRaw, slopeRaw)) return { error: RATING_ERROR };
      if (!validPar(par)) return { error: 'Enter the par (27 to 80) with the rating.' };
      blocks[set] = { par, rating: Number(ratingRaw), slope: Number(slopeRaw) };
    }
    const wanted = official ? form.querySelector('#ntSource')?.value : 'community';
    const source = allowedSources(c.role).includes(wanted) ? wanted : 'community';
    return { tee: { id, name, holes, source, blocks }, set };
  }

  function addTee(form) {
    const c = ctx();
    const venueId = form.dataset.venue;
    const r = readTee(form, isOfficialRole(c.role));
    if (r.error) return msg(form, r.error);
    if (cd.getTees(venueId).some((t) => t.id === r.tee.id)) return msg(form, `“${r.tee.name}” tees already exist for this course.`);
    host.fire(cd.addTee(c.uid, c.who, venueId, r.tee), 'add the tee set');
    const local = { id: r.tee.id, name: r.tee.name, holes: r.tee.holes, source: r.tee.source, createdBy: c.uid };
    if (r.tee.blocks[r.set]) local[r.set] = { ...r.tee.blocks[r.set], source: r.tee.source, addedBy: c.uid, addedByName: c.who, addedAt: Date.now() };
    cd.cacheTee(venueId, local);
    ui.adding = null;
    host.toast(`${r.tee.name} tees added`);
    render({ force: true });
  }

  async function addVenue(form) {
    const c = ctx();
    const name = cleanName(form.querySelector('#nvName').value);
    const id = docId(name);
    if (name.length < 2 || id.length < 2) return msg(form, 'Enter the course name.');
    const r = readTee(form, isOfficialRole(c.role));
    if (r.error) return msg(form, r.error);
    const existing = await cd.loadVenue(id);
    if (existing) {
      ui.adding = null;
      ui.query = existing.name;
      ui.results = [existing];
      ui.open.add(existing.id);
      cd.loadTees(existing.id).then(() => render({ force: true }));
      host.toast(`“${existing.name}” is already in the library`);
      return render({ force: true });
    }
    const venue = { id, name, town: form.querySelector('#nvTown').value, country: '', source: r.tee.source };
    host.fire(cd.createVenue(c.uid, c.who, { venue, tee: r.tee }), 'add the course');
    cd.cacheVenue({ id, name, town: cleanName(venue.town), source: venue.source, createdBy: c.uid, createdAt: Date.now() });
    const local = { id: r.tee.id, name: r.tee.name, holes: r.tee.holes, source: r.tee.source, createdBy: c.uid };
    if (r.tee.blocks[r.set]) local[r.set] = { ...r.tee.blocks[r.set], source: r.tee.source, addedBy: c.uid, addedByName: c.who, addedAt: Date.now() };
    cd.cacheTee(id, local);
    ui.adding = null;
    ui.query = name;
    ui.results = [cd.getVenue(id)];
    ui.open.add(id);
    host.toast(`${name} added`);
    render({ force: true });
  }

  /* -------------------------------------------------------------- events */

  function toggleCard(venueId) {
    if (ui.tab === 'mine') {
      if (ui.collapsed.has(venueId)) ui.collapsed.delete(venueId);
      else ui.collapsed.add(venueId);
      saveCollapsed(ui.collapsed);
    } else if (ui.open.has(venueId)) ui.open.delete(venueId);
    else {
      ui.open.add(venueId);
      cd.loadTees(venueId).then(() => render({ force: true }));
    }
    render({ force: true });
  }

  function onClick(evt) {
    const t = evt.target;
    let el;
    if ((el = t.closest('[data-tab]'))) {
      ui.tab = el.dataset.tab;
      ui.adding = null;
      ui.flash = '';
      render({ force: true });
      if (ui.tab === 'find' && !browse.items.length && !browse.loading) loadBrowse(0, { reset: true });
    } else if (t.closest('[data-go-settings]')) host.goSettings();
    else if (t.closest('[data-apply-fills]')) {
      const list = fills();
      host.fire(cd.updateRoundSnapshots(ctx().uid, list), 'update your rounds');
      host.toast(`${list.length} ${list.length === 1 ? 'round' : 'rounds'} updated`);
    } else if ((el = t.closest('[data-star]'))) {
      const id = el.dataset.star;
      host.fire(cd.setStar(ctx().uid, id, !ctx().myCourses.has(id)), 'update your courses');
    } else if ((el = t.closest('[data-add-round]'))) host.addRound({ venueId: el.dataset.addRound, teeId: '' });
    else if ((el = t.closest('[data-my-stats]'))) host.openStats(el.dataset.myStats);
    else if ((el = t.closest('[data-toggle]'))) toggleCard(el.dataset.toggle);
    else if ((el = t.closest('[data-collapse-all]'))) {
      const collapse = el.dataset.collapseAll === 'collapse';
      myVenues().forEach((v) => (collapse ? ui.collapsed.add(v.id) : ui.collapsed.delete(v.id)));
      saveCollapsed(ui.collapsed);
      render({ force: true });
    } else if ((el = t.closest('[data-panel-open]'))) {
      const venueId = el.dataset.venue;
      const mode = el.dataset.panelOpen;
      const existing = ui.panels.get(venueId);
      // the tabs inside an open panel switch its mode; the header buttons toggle the panel
      if (existing && el.closest('.panel-bar') && existing.mode !== mode) {
        existing.mode = mode;
        if (mode === 'details') ensureDetails(venueId, existing.teeId).then(() => render({ force: true }));
        render({ force: true });
      } else openPanel(venueId, mode);
    } else if ((el = t.closest('[data-panel-close]'))) {
      closePanel(el.dataset.panelClose);
      render({ force: true });
    } else if ((el = t.closest('[data-pick-tee]'))) {
      const p = ui.panels.get(el.dataset.venue);
      if (!p) return;
      p.teeId = el.dataset.pickTee;
      if (p.mode === 'details') ensureDetails(el.dataset.venue, p.teeId).then(() => render({ force: true }));
      render({ force: true });
    } else if (t.closest('[data-save-mine]')) saveMine(t.closest('form'));
    else if (t.closest('[data-save-shared]')) saveShared(t.closest('form'));
    else if (t.closest('[data-approve-block]')) approveBlock(t.closest('form'));
    else if ((el = t.closest('[data-approve-venue]'))) approveAll(el.dataset.approveVenue);
    else if (t.closest('[data-use-shared]')) {
      const f = t.closest('form');
      host.fire(cd.clearMyRating(ctx().uid, f.dataset.venue, f.dataset.tee, ui.panels.get(f.dataset.venue).set), 'reset your values');
      host.toast('Using the shared values again');
      closePanel(f.dataset.venue);
      render({ force: true });
    } else if ((el = t.closest('[data-confirm]'))) {
      const d = t.closest('[data-tee]');
      check(d.dataset.venue, d.dataset.tee, el.dataset.confirm, 'confirm');
    } else if ((el = t.closest('[data-flag]'))) {
      const d = t.closest('[data-tee]');
      check(d.dataset.venue, d.dataset.tee, el.dataset.flag, 'flag');
    } else if ((el = t.closest('[data-withdraw]'))) {
      const d = t.closest('[data-tee]');
      withdraw(d.dataset.venue, d.dataset.tee, el.dataset.withdraw);
    } else if ((el = t.closest('[data-card-show]'))) {
      const id = el.dataset.cardShow;
      if (ui.cards.has(id)) ui.cards.delete(id);
      else ui.cards.add(id);
      render({ force: true });
    } else if ((el = t.closest('[data-card-edit]'))) {
      const id = el.dataset.cardEdit;
      // read the course first, so a card someone else added is not typed over
      cd.loadVenue(id).then(() => {
        ui.cardEdit = id;
        render({ force: true });
      });
    } else if (t.closest('[data-card-cancel]')) {
      ui.cardEdit = null;
      render({ force: true });
    } else if ((el = t.closest('[data-add-tee]'))) {
      ui.adding = el.dataset.addTee;
      render({ force: true });
    } else if (t.closest('[data-new-venue]')) {
      ui.adding = '__new';
      render({ force: true });
      root.querySelector('#nvName')?.focus();
    } else if (t.closest('[data-cancel-add]')) {
      ui.adding = null;
      render({ force: true });
    } else if ((el = t.closest('[data-page]'))) {
      loadBrowse(browse.page + (el.dataset.page === 'next' ? 1 : -1));
      root.scrollIntoView?.({ block: 'start' });
    } else if (t.closest('[data-browse-retry]')) loadBrowse(browse.page);
  }

  function onChange(evt) {
    const t = evt.target;
    if (t.name === 'edSet') {
      const form = t.closest('form');
      const p = form && ui.panels.get(form.dataset.venue);
      if (p) {
        p.set = t.value;
        render({ force: true });
      }
    } else if (t.id === 'ntName') root.querySelector('#ntCustomWrap').hidden = t.value !== '__other';
    else if (t.id === 'libFilter') {
      ui.filter = t.value;
      render({ force: true });
      loadBrowse(0, { reset: true });
    }
  }

  function onInput(evt) {
    if (evt.target.id === 'libQuery') {
      ui.query = evt.target.value;
      scheduleSearch();
    }
  }

  function onSubmit(evt) {
    evt.preventDefault();
    const f = evt.target;
    if (f.matches('[data-tee-form]')) addTee(f);
    else if (f.matches('[data-venue-form]')) addVenue(f);
    else if (f.matches('[data-card-form]')) saveScorecard(f);
  }

  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);
  root.addEventListener('input', onInput);
  root.addEventListener('submit', onSubmit);
  cd.onCoursesChange(() => render());

  return {
    /** Called whenever the player's own data changes, and when the view opens. */
    refresh() {
      loadMine();
      render();
    },
    /** Opens the editor on one tee set (from "Rate this tee" in the round history). */
    async focusTee(venueId, teeId) {
      ui.tab = 'mine';
      await cd.loadVenue(venueId);
      await cd.loadTees(venueId);
      const v = cd.getVenue(venueId);
      ui.panels.set(v ? v.id : venueId, { mode: 'edit', teeId, set: mySet() });
      ui.collapsed.delete(v ? v.id : venueId);
      saveCollapsed(ui.collapsed);
      render({ force: true });
      root.querySelector('.venue-panel')?.scrollIntoView({ block: 'center' });
    },
    /** Opens the scorecard form of a course (from "Add the pars" on the player's page for it). */
    async editCard(venueId) {
      ui.tab = 'mine';
      const v = await cd.loadVenue(venueId);
      if (!v) return;
      ui.collapsed.delete(v.id);
      saveCollapsed(ui.collapsed);
      ui.cardEdit = v.id;
      render({ force: true });
      root.querySelector('[data-card-form]')?.scrollIntoView({ block: 'center' });
    },
    reset() {
      loadedFor = '';
      ui.results = [];
      ui.query = '';
      ui.filter = 'all';
      ui.panels.clear();
      ui.adding = null;
      ui.details.clear();
      ui.open.clear();
      ui.cards.clear();
      ui.cardEdit = null;
      Object.assign(browse, { items: [], page: 0, cursors: [null], hasNext: false, loading: false, error: '', loadedFor: '' });
      root.innerHTML = '';
    },
  };
}
