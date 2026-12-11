// The Courses page: "My courses" and "Find courses" over the shared course library.
//
// Every course shows its tee sets; every tee set shows its men's and women's rating with a source tag
// (Handi official or Community, and who added it). A player can keep their own values for themselves,
// share a value when none exists, confirm or flag a shared value, and see what a value used to be.
// Official users (admins and course adders) can also replace a shared value; the old one is kept in history.
//
// The app (js/app.js) passes in what it owns through `host`:
//   context()          { uid, who, role, ratingSet, rounds, myCourses, myRatings }
//   addRound({ venueId, teeId })    open the Add Round sheet for a course
//   goSettings()       open Settings (to change the rating table)
//   fire(promise, what), toast(text)

import * as cd from './course-data.js?v=20261211-1';
import {
  RATING_SETS,
  SET_LABEL,
  TEE_NAMES,
  cleanName,
  docId,
  matchesQuery,
  rankVenues,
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
  teeKey,
  myRatingKey,
} from './courses.js?v=20261211-1';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tag = (source) => `<span class="tag ${sourceClass(source)}">${esc(sourceLabel(source))}</span>`;

export function createLibrary(root, host) {
  const ui = {
    tab: 'mine',
    query: '',
    filter: 'all',
    results: [],
    searching: false,
    searchError: '',
    open: new Set(), // venues expanded on the Find tab
    editing: null, // { venueId, teeId, set }
    aiList: [], // AI-found courses, listed when that filter is chosen with no search
    adding: null, // venue id, or '__new'
    details: new Map(), // teeKey -> { loading, checks, history }
    flash: '',
  };
  let searchTimer = 0;
  let searchSeq = 0;
  let loadedFor = '';

  const ctx = () => host.context();
  const mySet = () => ctx().ratingSet || 'men';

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
        <div class="hint lib-set">${noSet ? 'Choose your rating table in Settings to see ratings that apply to you.' : `Showing ${esc(SET_LABEL[mySet()])} ratings.`} <button type="button" class="link-btn" data-go-settings>${noSet ? 'Open Settings' : 'Change in Settings'}</button></div></div>`;
    if (ui.flash) html += `<div class="mode-note">${esc(ui.flash)}</div>`;
    if (toFill.length) {
      html += `<div class="mode-note">${toFill.length} of your rounds ${toFill.length === 1 ? 'has' : 'have'} no differential, but ${toFill.length === 1 ? 'its tees now have' : 'their tees now have'} a rating you can use. <button type="button" class="link-btn" data-apply-fills>Apply it to ${toFill.length === 1 ? 'that round' : 'those rounds'}</button></div>`;
    }
    html += ui.tab === 'mine' ? renderMine() : renderFind();
    root.innerHTML = html;
  }

  function renderMine() {
    const venues = myVenues();
    if (!venues.length) {
      return `<div class="empty">No courses yet. Add a round and pick a course, or use <strong>Find courses</strong> to search the shared library.</div>`;
    }
    return venues.map((v) => venueCard(v, { open: true })).join('');
  }

  function renderFind() {
    const c = ctx();
    const mine = new Set(myVenueIds());
    const browsing = ui.filter === 'ai' && cleanName(ui.query).length < 3;
    let list = browsing ? ui.aiList : rankVenues(ui.results, ui.query, { mine, uid: c.uid });
    if (ui.filter === 'official') list = list.filter((v) => v.source === 'official');
    else if (ui.filter === 'community') list = list.filter((v) => v.source === 'community' || !v.source);
    else if (ui.filter === 'ai') list = list.filter((v) => v.source === 'ai');
    else if (ui.filter === 'me') list = list.filter((v) => v.createdBy === c.uid);
    let html = `<div class="lib-search"><input id="libQuery" class="field search" type="search" autocomplete="off" placeholder="Search the shared library…" value="${esc(ui.query)}">
      <select id="libFilter" class="field" aria-label="Filter by source">
        <option value="all"${ui.filter === 'all' ? ' selected' : ''}>All sources</option>
        <option value="official"${ui.filter === 'official' ? ' selected' : ''}>Handi official</option>
        <option value="community"${ui.filter === 'community' ? ' selected' : ''}>Community</option>
        <option value="ai"${ui.filter === 'ai' ? ' selected' : ''}>AI found (needs review)</option>
        <option value="me"${ui.filter === 'me' ? ' selected' : ''}>Added by me</option></select></div>`;
    if (browsing) html += list.length ? `<div class="hint" style="margin-bottom:10px">Courses found by an AI and not reviewed yet (${list.length} shown). Open one, check the values, then approve them.</div>${list.map((v) => venueCard(v, { open: ui.open.has(v.id) })).join('')}` : '<div class="empty">Nothing waiting for review.</div>';
    else if (cleanName(ui.query).length < 3) html += '<div class="empty">Type at least 3 letters to search the library.</div>';
    else if (ui.searching) html += '<div class="empty">Searching…</div>';
    else if (ui.searchError) html += `<div class="empty">${esc(ui.searchError)}</div>`;
    else if (!list.length) html += '<div class="empty">No matching course yet.</div>';
    else html += list.map((v) => venueCard(v, { open: ui.open.has(v.id) })).join('');
    html += ui.adding === '__new' ? newVenueForm() : `<div class="lib-add"><button type="button" class="btn" data-new-venue>＋ Add a course that is not in the library</button></div>`;
    return html;
  }

  function venueCard(v, { open }) {
    const c = ctx();
    const starred = c.myCourses.has(v.id);
    const tees = cd.getTees(v.id);
    const meta = [v.town, v.country].filter(Boolean).join(', ');
    const by = v.createdBy && v.createdBy === c.uid ? 'Added by you' : '';
    let body = '';
    if (open) {
      body = tees.length
        ? tees.map((t) => teeRow(v, t)).join('')
        : '<div class="hint lib-empty">No tee sets added yet.</div>';
      body += ui.adding === v.id ? teeForm(v) : `<button type="button" class="link-btn" data-add-tee="${esc(v.id)}">＋ Add a tee set</button>`;
    }
    return `<article class="venue" data-venue="${esc(v.id)}">
      <header class="venue-head"><div><strong>${esc(v.name)}</strong> ${tag(v.source)}
        <div class="hint">${esc([meta, by].filter(Boolean).join(' · '))}</div></div>
        <div class="row-actions">
          <button type="button" class="btn small" data-star="${esc(v.id)}" aria-pressed="${starred}">${starred ? '★ Starred' : '☆ Star'}</button>
          ${canApprove(v, tees) ? `<button type="button" class="btn small" data-approve-venue="${esc(v.id)}">Approve all as official</button>` : ''}
          <button type="button" class="btn small primary" data-add-round="${esc(v.id)}">Add round</button>
          ${open && ui.tab === 'find' ? '' : ui.tab === 'find' ? `<button type="button" class="btn small" data-expand="${esc(v.id)}">Show tees</button>` : ''}
        </div></header>${body ? `<div class="venue-body">${body}</div>` : ''}</article>`;
  }

  const hasAi = (tees) => tees.some((t) => RATING_SETS.some((s) => t[s] && t[s].source === 'ai'));
  function canApprove(v, tees) {
    return isOfficialRole(ctx().role) && (hasAi(tees) || (v.source === 'ai' && ctx().role === 'admin'));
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
    return `<div class="tee-set${lead}"><span class="set-name">${label}</span><span><strong>${eff.rating} / ${eff.slope}</strong>${par}</span>${chip}${shared}</div>`;
  }

  function teeRow(v, t) {
    const key = teeKey(v.id, t.id);
    const sets = [mySet(), ...RATING_SETS.filter((s) => s !== mySet())];
    const editing = ui.editing && ui.editing.venueId === v.id && ui.editing.teeId === t.id;
    const open = ui.details.has(key);
    return `<div class="tee" data-tee-row="${esc(key)}"><div class="tee-main">
        <div class="tee-name"><strong>${esc(t.name)}</strong> <span class="hint">${t.holes} holes</span></div>
        <div class="tee-sets">${sets.map((s) => setLine(v, t, s)).join('')}</div>
        <div class="row-actions">
          <button type="button" class="btn small" data-edit="${esc(key)}">${editing ? 'Close' : 'Edit values'}</button>
          <button type="button" class="btn small" data-details="${esc(key)}">${open ? 'Hide details' : 'Details'}</button>
          <button type="button" class="btn small primary" data-add-round="${esc(v.id)}" data-tee="${esc(t.id)}">Add round</button>
        </div></div>
      ${editing ? editor(v, t) : ''}${open ? detailsPanel(v, t) : ''}</div>`;
  }

  /* ------------------------------------------------------------- editors */

  function editor(v, t) {
    const c = ctx();
    const set = ui.editing.set;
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

  function teeForm(v) {
    const c = ctx();
    const official = isOfficialRole(c.role);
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
      <div class="hint">Search first: it may already be in the library. Everyone will be able to find this course.</div>
      <div class="rs-grid">
        <div class="formfield"><label for="nvName">Course name</label><input id="nvName" maxlength="80" autocomplete="off" value="${esc(cleanName(ui.query))}"></div>
        <div class="formfield"><label for="nvTown">Town (optional)</label><input id="nvTown" maxlength="60" autocomplete="off"></div>
      </div>
      ${teeFields(official)}
      <div class="row-actions left"><button type="submit" class="btn primary">Add course</button><button type="button" class="btn" data-cancel-add>Cancel</button></div>
      <div class="set-msg error" data-edit-error role="alert"></div></form>`;
  }

  function detailsPanel(v, t) {
    const c = ctx();
    const d = ui.details.get(teeKey(v.id, t.id));
    if (!d || d.loading) return '<div class="tee-details hint">Loading…</div>';
    let html = '<div class="tee-details">';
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
    const hist = d.history;
    if (hist.length) {
      html += `<div class="det-set"><strong>History</strong>${hist
        .map((h) => {
          const when = h.replacedAt?.toMillis ? new Date(h.replacedAt.toMillis()).toISOString().slice(0, 10) : '';
          return `<div class="hint">${esc(SET_LABEL[h.set] || h.set)} was ${h.rating} / ${h.slope} (${esc(sourceLabel(h.source))}${h.addedByName ? ', added by ' + esc(h.addedByName) : ''}), replaced by ${esc(h.replacedByName || 'an official user')} ${esc(when)}</div>`;
        })
        .join('')}</div>`;
    }
    return html + '</div>';
  }

  async function loadAiList() {
    try {
      ui.aiList = await cd.listVenuesBySource('ai');
      await Promise.all(ui.aiList.slice(0, 12).map((v) => cd.loadTees(v.id).catch(() => [])));
      ui.aiList.slice(0, 12).forEach((v) => ui.open.add(v.id));
    } catch (e) {
      console.warn('could not list AI-found courses', e);
      ui.aiList = [];
    }
    render({ force: true });
  }

  /* -------------------------------------------------------------- search */

  function scheduleSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 250);
  }

  async function runSearch() {
    const q = ui.query;
    const seq = ++searchSeq;
    if (cleanName(q).length < 3) {
      ui.results = [];
      ui.searching = false;
      return render({ force: !typing() });
    }
    ui.searching = true;
    try {
      ui.results = await cd.searchVenues(q);
      ui.searchError = '';
    } catch (error) {
      console.warn('course search failed', error);
      ui.results = [];
      ui.searchError = 'Search is unavailable right now. Check your connection.';
    }
    if (seq !== searchSeq) return;
    ui.searching = false;
    render({ force: true });
    const input = root.querySelector('#libQuery');
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  }

  /* ------------------------------------------------------------- actions */

  const msg = (form, text) => {
    const box = form.querySelector('[data-edit-error]');
    if (box) box.textContent = text;
  };

  function offerApply(venueId, teeId, set, values, source) {
    const c = ctx();
    const mineRounds = c.rounds.filter((r) => r.courseId === venueId && r.teeId === teeId && r.ratingSet === set && r.holes !== 9);
    const changed = mineRounds.filter((r) => !Number.isFinite(r.rating) || r.rating !== values.rating || r.slope !== values.slope);
    if (!changed.length) return;
    const ok = confirm(
      `Apply these values to your ${changed.length} earlier ${changed.length === 1 ? 'round' : 'rounds'} at these tees?\n\nOK updates their differentials. Cancel leaves them as they were; new rounds use the new values either way.`,
    );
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

  function saveMine(form) {
    const c = ctx();
    const { venue, tee } = form.dataset;
    const set = ui.editing.set;
    const r = readValues(form, { needPar: false });
    if (r.error) return msg(form, r.error);
    const t = cd.getTee(venue, tee);
    const block = blockFor(t, set);
    if (block && block.rating === r.values.rating && block.slope === r.values.slope) {
      host.fire(cd.clearMyRating(c.uid, venue, tee, set), 'save your values');
      host.toast('Those match the shared values, so you are using the shared ones');
      offerApply(venue, tee, set, r.values, block.source);
    } else {
      host.fire(cd.saveMyRating(c.uid, venue, tee, set, r.values), 'save your values');
      host.toast('Saved for you only');
      offerApply(venue, tee, set, r.values, 'mine');
    }
    ui.editing = null;
    render({ force: true });
  }

  function saveShared(form) {
    const c = ctx();
    const { venue, tee } = form.dataset;
    const set = ui.editing.set;
    const r = readValues(form, { needPar: true });
    if (r.error) return msg(form, r.error);
    const t = cd.getTee(venue, tee);
    const previous = t && t[set] ? t[set] : null;
    const source = allowedSources(c.role).includes(form.querySelector('#edSource')?.value) ? form.querySelector('#edSource').value : 'community';
    if (previous && !confirm(`Replace the shared ${SET_LABEL[set]} rating for everyone?\n\nThe current value stays in the history.`)) return;
    host.fire(cd.setSharedRating(c.uid, c.who, { venueId: venue, teeId: tee, set, values: r.values, source, previous }), 'share the rating');
    cd.cacheBlock(venue, tee, set, { ...r.values, source, addedBy: c.uid, addedByName: c.who });
    host.toast(previous ? 'Shared value replaced' : 'Shared with everyone');
    ui.details.delete(teeKey(venue, tee));
    offerApply(venue, tee, set, r.values, source);
    ui.editing = null;
    render({ force: true });
  }

  function approveBlock(form) {
    const c = ctx();
    const { venue, tee } = form.dataset;
    const set = ui.editing.set;
    const t = cd.getTee(venue, tee);
    const block = blockFor(t, set);
    if (!block || block.source !== 'ai') return;
    host.fire(cd.setSharedRating(c.uid, c.who, { venueId: venue, teeId: tee, set, values: { par: block.par || t[set].par, rating: block.rating, slope: block.slope }, source: 'official', previous: t[set], sourceUrl: block.sourceUrl }), 'approve the rating');
    cd.cacheBlock(venue, tee, set, { par: block.par, rating: block.rating, slope: block.slope, source: 'official', addedBy: c.uid, addedByName: c.who, sourceUrl: block.sourceUrl });
    ui.details.delete(teeKey(venue, tee));
    host.toast('Approved as official');
    ui.editing = null;
    render({ force: true });
  }

  async function approveAll(venueId) {
    const c = ctx();
    const v = cd.getVenue(venueId);
    if (!confirm(`Approve every AI-found rating for ${v ? v.name : 'this course'} as Handi official?\n\nThe AI-found values stay in the history.`)) return;
    try {
      const n = await cd.approveVenue(c.uid, c.who, venueId, { retagVenue: c.role === 'admin' });
      ui.aiList = ui.aiList.filter((x) => x.id !== venueId);
      host.toast(n ? `${n} ${n === 1 ? 'rating' : 'ratings'} approved` : 'Nothing to approve');
    } catch (e) {
      console.error(e);
      host.toast('Could not approve those ratings.');
    }
    render({ force: true });
  }

  async function openDetails(key) {
    if (ui.details.has(key)) {
      ui.details.delete(key);
      return render({ force: true });
    }
    const [venueId, teeId] = key.split('__');
    ui.details.set(key, { loading: true, checks: [], history: [] });
    render({ force: true });
    try {
      const [checks, history] = await Promise.all([cd.loadChecks(venueId, teeId), cd.loadHistory(venueId, teeId).catch(() => [])]);
      ui.details.set(key, { loading: false, checks, history });
    } catch (error) {
      console.warn('could not load details', error);
      ui.details.set(key, { loading: false, checks: [], history: [] });
    }
    render({ force: true });
  }

  function check(key, set, kind) {
    const c = ctx();
    const [venueId, teeId] = key.split('__');
    const block = blockFor(cd.getTee(venueId, teeId), set);
    if (!block) return;
    let note = '';
    if (kind === 'flag') {
      note = prompt('What looks wrong? (optional, up to 200 characters)') ?? null;
      if (note === null) return;
    }
    host.fire(cd.submitCheck(c.uid, { venueId, teeId, set, kind, rating: block.rating, slope: block.slope, note }), kind === 'flag' ? 'flag the rating' : 'confirm the rating');
    const d = ui.details.get(key);
    if (d) d.checks = [...d.checks.filter((x) => !(x.uid === c.uid && x.set === set)), { uid: c.uid, set, kind, rating: block.rating, slope: block.slope }];
    host.toast(kind === 'flag' ? 'Thanks, an admin can review it' : 'Thanks for confirming');
    render({ force: true });
  }

  function withdraw(key, set) {
    const c = ctx();
    const [venueId, teeId] = key.split('__');
    host.fire(cd.removeCheck(c.uid, venueId, teeId, set), 'withdraw your response');
    const d = ui.details.get(key);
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

  function onClick(evt) {
    const t = evt.target;
    let el;
    if ((el = t.closest('[data-tab]'))) {
      ui.tab = el.dataset.tab;
      ui.editing = null;
      ui.adding = null;
      ui.flash = '';
      render({ force: true });
      if (ui.tab === 'find') root.querySelector('#libQuery')?.focus();
    } else if (t.closest('[data-go-settings]')) host.goSettings();
    else if (t.closest('[data-apply-fills]')) {
      const list = fills();
      host.fire(cd.updateRoundSnapshots(ctx().uid, list), 'update your rounds');
      host.toast(`${list.length} ${list.length === 1 ? 'round' : 'rounds'} updated`);
    } else if ((el = t.closest('[data-star]'))) {
      const id = el.dataset.star;
      host.fire(cd.setStar(ctx().uid, id, !ctx().myCourses.has(id)), 'update your courses');
    } else if ((el = t.closest('[data-add-round]'))) host.addRound({ venueId: el.dataset.addRound, teeId: el.dataset.tee || '' });
    else if ((el = t.closest('[data-expand]'))) {
      const id = el.dataset.expand;
      ui.open.add(id);
      render({ force: true });
      cd.loadTees(id).then(() => render({ force: true }));
    } else if ((el = t.closest('[data-edit]'))) {
      const [venueId, teeId] = el.dataset.edit.split('__');
      const same = ui.editing && ui.editing.venueId === venueId && ui.editing.teeId === teeId;
      ui.editing = same ? null : { venueId, teeId, set: mySet() };
      render({ force: true });
    } else if ((el = t.closest('[data-details]'))) openDetails(el.dataset.details);
    else if (t.closest('[data-save-mine]')) saveMine(t.closest('form'));
    else if (t.closest('[data-save-shared]')) saveShared(t.closest('form'));
    else if (t.closest('[data-approve-block]')) approveBlock(t.closest('form'));
    else if ((el = t.closest('[data-approve-venue]'))) approveAll(el.dataset.approveVenue);
    else if (t.closest('[data-use-shared]')) {
      const f = t.closest('form');
      host.fire(cd.clearMyRating(ctx().uid, f.dataset.venue, f.dataset.tee, ui.editing.set), 'reset your values');
      host.toast('Using the shared values again');
      ui.editing = null;
      render({ force: true });
    } else if ((el = t.closest('[data-confirm]'))) check(t.closest('[data-tee-row]').dataset.teeRow, el.dataset.confirm, 'confirm');
    else if ((el = t.closest('[data-flag]'))) check(t.closest('[data-tee-row]').dataset.teeRow, el.dataset.flag, 'flag');
    else if ((el = t.closest('[data-withdraw]'))) withdraw(t.closest('[data-tee-row]').dataset.teeRow, el.dataset.withdraw);
    else if ((el = t.closest('[data-add-tee]'))) {
      ui.adding = el.dataset.addTee;
      render({ force: true });
    } else if (t.closest('[data-new-venue]')) {
      ui.adding = '__new';
      render({ force: true });
      root.querySelector('#nvName')?.focus();
    } else if (t.closest('[data-cancel-add]')) {
      ui.adding = null;
      render({ force: true });
    }
  }

  function onChange(evt) {
    const t = evt.target;
    if (t.name === 'edSet' && ui.editing) {
      ui.editing.set = t.value;
      render({ force: true });
    } else if (t.id === 'ntName') root.querySelector('#ntCustomWrap').hidden = t.value !== '__other';
    else if (t.id === 'libFilter') {
      ui.filter = t.value;
      if (ui.filter === 'ai') {
        // "AI found" lists everything waiting for review, so it starts from an empty search
        ui.query = '';
        ui.results = [];
      }
      render({ force: true });
      if (ui.filter === 'ai') loadAiList();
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
      ui.editing = { venueId: cd.getVenue(venueId)?.id || venueId, teeId, set: mySet() };
      render({ force: true });
      root.querySelector('.tee-edit')?.scrollIntoView({ block: 'center' });
    },
    reset() {
      loadedFor = '';
      ui.results = [];
      ui.query = '';
      ui.editing = null;
      ui.adding = null;
      ui.details.clear();
      ui.open.clear();
      root.innerHTML = '';
    },
  };
}
