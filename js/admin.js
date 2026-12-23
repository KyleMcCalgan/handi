// The Admin view, shown only to an admin (roles/{uid}.role == 'admin'; the rules enforce this, hiding the
// page is just courtesy). It covers:
//   - courses: find or browse every course, then edit it all in one place: the course (name, town, country,
//     tag), each tee set (name, 9 or 18 holes, tag) and each men's and women's rating (par, rating, slope, tag),
//     with the history of replaced values, and merge a duplicate into the surviving course
//   - flagged ratings: what players have said looks wrong
//   - course adders: find a player by display name, grant or revoke the official course-adder role
//   - import: add official courses and ratings from a file (see tools/seed/README.md for the format)
//
// Edits are saved straight away. A rating that is replaced keeps its old value in the tee set's history, so
// nothing an admin changes is lost.
//
// The app passes in `host`: context() -> { uid, who }, toast(text), fire(promise, what),
// searchPlayers(term), openTee(venueId, teeId).

import * as cd from './course-data.js?v=20261223-17';
import { confirmDialog, withUndo } from './dialog.js?v=20261223-17';
import { SET_LABEL, RATING_SETS, cleanName, docId, sourceLabel, sourceClass, validateLibraryRows, validProfile, validPar, RATING_ERROR, cardFor } from './courses.js?v=20261223-17';
import { scorecardFields, readScorecard } from './scorecard.js?v=20261223-17';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const PAGE = 20;
const SOURCES = ['official', 'community', 'ai'];
const FILTERS = { all: 'All courses', ai: 'AI found (needs review)', community: 'Community', official: 'Handi official', flagged: 'Flagged ratings' };

const sourceSelect = (name, value) =>
  `<select name="${name}" aria-label="Tag">${SOURCES.map((x) => `<option value="${x}"${x === (value || 'community') ? ' selected' : ''}>${esc(sourceLabel(x))}</option>`).join('')}</select>`;
const when = (ts) => (ts && ts.toMillis ? new Date(ts.toMillis()).toISOString().slice(0, 10) : '');

export function createAdmin(root, host) {
  const st = {
    adders: [],
    addersError: '',
    people: [],
    peopleMsg: '',
    all: null, // every course (name, town, tag), loaded when the page opens
    allError: '',
    query: '',
    results: null, // search results, or null while browsing
    filter: 'all',
    page: 0,
    venue: null, // the course being edited
    tees: [],
    teesLoading: false,
    history: {}, // teeId -> [replaced values]
    msg: '', // the last result of a save, shown in the editor
    msgError: false,
    mergeResults: [],
    flags: [],
    flagsLoaded: false,
    loaded: false, // the first load of adders and flags has finished
    importPlan: null,
    importProblems: [],
    importMsg: '',
    busy: false,
  };
  let searchTimer = 0;
  let searchSeq = 0;

  const ctx = () => host.context();

  async function load() {
    try {
      st.adders = await cd.listAdders();
      st.addersError = '';
    } catch (e) {
      console.warn('could not load adders', e);
      st.addersError = 'Could not load the list of course adders. Is the new rules file published?';
    }
    try {
      st.flags = await cd.listFlags();
      st.flagsLoaded = true;
      await Promise.all(st.flags.map((f) => cd.loadTees(f.venueId).catch(() => [])));
    } catch (e) {
      console.warn('could not load flags', e);
      st.flagsLoaded = false;
    }
    try {
      st.all = await cd.allVenues();
      st.allError = '';
    } catch (e) {
      console.warn('could not load the course list', e);
      st.allError = 'Could not load the course list. Check your connection.';
    }
    st.loaded = true;
    render({ force: true });
  }

  function typing() {
    const a = document.activeElement;
    return a && root.contains(a) && a.matches('input, textarea, select');
  }

  /** Redraws the page and puts the cursor back where it was, so typing in a field is not interrupted. */
  function render({ force = false } = {}) {
    if ((!force && typing()) || !ctx()) return;
    const a = document.activeElement;
    const keep = a && root.contains(a) && a.id ? { id: a.id, start: a.selectionStart, end: a.selectionEnd } : null;
    const scroll = window.scrollY;
    root.innerHTML = `<div class="panel"><div class="panel-head"><div><h2>Courses</h2><p>Find a course and edit anything about it: the course, its tee sets and their ratings.</p></div></div>${courses()}</div>
      <div class="panel"><div class="panel-head"><div><h2>Flagged ratings</h2></div><button type="button" class="btn small" data-reload-flags>Refresh</button></div>${flags()}</div>
      <div class="panel"><div class="panel-head"><div><h2>Course adders</h2>
        <p>Course adders can tag what they add as <strong>Handi official</strong> and can replace shared ratings (the old value is kept in history). Everyone else adds community data.</p></div></div>
        ${adders()}</div>
      <div class="panel"><div class="panel-head"><div><h2>Import courses</h2><p>From a JSON file. Anything already in the library is left as it is.</p></div></div>${importer()}</div>`;
    if (keep && root.querySelector('#' + keep.id)) {
      const el = root.querySelector('#' + keep.id);
      el.focus({ preventScroll: true });
      try {
        if (keep.start !== null) el.setSelectionRange(keep.start, keep.end);
      } catch {
        /* not a text field */
      }
      window.scrollTo({ top: scroll, behavior: 'instant' });
    }
  }

  /* ------------------------------------------------------- course adders */

  function adders() {
    const mine = ctx().uid;
    const list = st.adders.length
      ? `<div class="match-list">${st.adders.map((a) => `<div class="match-item"><div><div class="name">${esc(a.name || 'Unnamed player')}</div><div class="hint">Course adder</div></div><button type="button" class="btn small danger" data-revoke="${esc(a.uid)}">Revoke</button></div>`).join('')}</div>`
      : `<div class="hint">${esc(st.addersError || (st.loaded ? 'No course adders yet.' : 'Loading…'))}</div>`;
    const people = st.people.length
      ? `<div class="match-list">${st.people
          .filter((p) => p.uid !== mine)
          .map((p) => {
            const already = st.adders.some((a) => a.uid === p.uid);
            return `<div class="match-item"><div class="name">${esc(p.name)}</div>${already ? '<span class="hint">Already a course adder</span>' : `<button type="button" class="btn small primary" data-grant="${esc(p.uid)}" data-name="${esc(p.name)}">Make course adder</button>`}</div>`;
          })
          .join('')}</div>`
      : '';
    return `${list}<form class="set-inline" data-people-form style="margin-top:12px"><input id="adPeople" type="search" class="field" placeholder="Find a player by display name…" autocomplete="off"><button type="submit" class="btn">Search</button></form>
      <div class="hint">${esc(st.peopleMsg)}</div>${people}`;
  }

  async function searchPeople(term) {
    st.peopleMsg = 'Searching…';
    st.people = [];
    render({ force: true });
    try {
      st.people = await host.searchPlayers(term);
      st.peopleMsg = st.people.length ? '' : 'No player found with that name.';
    } catch (e) {
      st.peopleMsg = e.message || 'Search failed.';
    }
    render({ force: true });
  }

  /* ------------------------------------------------------------- courses */

  const flaggedIds = () => new Set(st.flags.map((f) => f.venueId));

  /** The courses to list: search results, or everything (narrowed by the filter) a page at a time. */
  function listed() {
    if (st.results) return st.results;
    let list = st.all || [];
    if (st.filter === 'flagged') {
      const ids = flaggedIds();
      list = list.filter((v) => ids.has(v.id));
    } else if (st.filter !== 'all') list = list.filter((v) => (v.source || 'community') === st.filter);
    return list;
  }

  function courses() {
    if (st.venue) return editor();
    const searching = st.results !== null;
    const list = listed();
    const pages = Math.max(1, Math.ceil(list.length / PAGE));
    const page = Math.min(st.page, pages - 1);
    const shown = searching ? list.slice(0, 30) : list.slice(page * PAGE, page * PAGE + PAGE);
    let html = `<div class="lib-search ad-search"><input id="adVenue" type="search" class="field search" placeholder="Search courses by name or town…" autocomplete="off" value="${esc(st.query)}">
      <select id="adFilter" class="field" aria-label="Filter courses"${searching ? ' disabled' : ''}>${Object.entries(FILTERS).map(([k, v]) => `<option value="${k}"${st.filter === k ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></div>`;
    if (st.all === null && !st.allError) html += '<div class="hint" style="margin-top:12px">Loading courses…</div>';
    else if (st.allError) html += `<div class="hint" style="margin-top:12px">${esc(st.allError)}</div>`;
    else if (!shown.length) html += `<div class="hint" style="margin-top:12px">${searching ? 'No matching course.' : 'Nothing here.'}</div>`;
    else {
      html += `<div class="match-list" style="margin-top:12px">${shown
        .map((v) => `<div class="match-item"><div><div class="name">${esc(v.name)} <span class="tag ${sourceClass(v.source)}">${esc(sourceLabel(v.source))}</span></div><div class="hint">${esc([v.town, v.country].filter(Boolean).join(', ') || 'No town set')}</div></div><button type="button" class="btn small" data-pick="${esc(v.id)}">Edit</button></div>`)
        .join('')}</div>`;
      if (!searching && pages > 1) {
        html += `<nav class="lib-pager" aria-label="Pages"><button type="button" class="btn small" data-page="prev"${page === 0 ? ' disabled' : ''}>‹ Previous</button>
          <span class="hint">${page * PAGE + 1}–${page * PAGE + shown.length} of ${list.length}</span>
          <button type="button" class="btn small" data-page="next"${page >= pages - 1 ? ' disabled' : ''}>Next ›</button></nav>`;
      } else if (!searching) html += `<div class="hint" style="margin-top:8px">${list.length} ${list.length === 1 ? 'course' : 'courses'}</div>`;
    }
    return html;
  }

  /* ---- the editor for one course ---- */

  const field = (label, control, hint = '') => `<div class="formfield"><label>${esc(label)}</label>${control}${hint ? `<div class="hint">${esc(hint)}</div>` : ''}</div>`;

  function ratingFields(tee, set) {
    const b = tee[set] || null;
    const meta = b
      ? [sourceLabel(b.source), b.addedByName ? 'added by ' + b.addedByName : '', when(b.addedAt)].filter(Boolean).join(' · ')
      : 'No rating yet. Fill in par, rating and slope to add one.';
    return `<fieldset class="ad-set"><legend>${esc(SET_LABEL[set])}</legend>
      <div class="ad-grid">
        ${field('Par', `<input name="${set}_par" type="number" min="27" max="80" inputmode="numeric" value="${esc(b && b.par ? b.par : '')}">`)}
        ${field('Course Rating', `<input name="${set}_rating" type="number" min="50" max="90" step="0.1" inputmode="decimal" value="${esc(b ? b.rating : '')}">`)}
        ${field('Slope', `<input name="${set}_slope" type="number" min="55" max="155" step="1" inputmode="numeric" value="${esc(b ? b.slope : '')}">`)}
        ${field('Tag', sourceSelect(`${set}_source`, b ? b.source : tee.source))}
      </div>
      <div class="hint">${esc(meta)}</div></fieldset>`;
  }

  function teeCard(tee) {
    const hist = st.history[tee.id];
    const flagged = st.flags.filter((f) => f.venueId === st.venue.id && f.teeId === tee.id);
    return `<form class="ad-tee" data-tee-form="${esc(tee.id)}" novalidate>
      <header class="ad-tee-head"><strong>${esc(tee.name)}</strong> <span class="tag ${sourceClass(tee.source)}">${esc(sourceLabel(tee.source))}</span>
        <span class="hint">${tee.holes} holes · id ${esc(tee.id)}</span></header>
      <div class="ad-grid">
        ${field('Tee set name', `<input name="name" maxlength="30" value="${esc(tee.name)}">`)}
        ${field('Holes', `<select name="holes"><option value="18"${tee.holes === 18 ? ' selected' : ''}>18</option><option value="9"${tee.holes === 9 ? ' selected' : ''}>9</option></select>`)}
        ${field('Tag', sourceSelect('source', tee.source))}
      </div>
      ${RATING_SETS.map((set) => ratingFields(tee, set)).join('')}
      ${flagged.length ? `<div class="ad-flags">${flagged.map((f) => `<div class="hint">Flagged ${esc(SET_LABEL[f.set] || f.set)} ${esc(f.rating)} / ${esc(f.slope)}${f.note ? ' · “' + esc(f.note) + '”' : ''}</div>`).join('')}</div>` : ''}
      <div class="set-msg error" data-tee-error="${esc(tee.id)}" role="alert"></div>
      <div class="row-actions left">
        <button type="submit" class="btn primary small">Save ${esc(tee.name)}</button>
        <button type="button" class="btn small" data-history="${esc(tee.id)}">${hist ? 'Hide history' : 'History'}</button>
        <button type="button" class="btn small" data-open-tee="${esc(st.venue.id)}" data-tee="${esc(tee.id)}">Open on Courses page</button>
      </div>
      ${hist ? historyList(hist) : ''}
    </form>`;
  }

  function historyList(list) {
    if (!list.length) return '<div class="hint ad-history">No replaced values yet.</div>';
    return `<div class="ad-history">${list
      .map((h) => `<div class="hint">${esc(SET_LABEL[h.set] || h.set)} ${esc(h.rating)} / ${esc(h.slope)}${h.par ? ' par ' + esc(h.par) : ''} (${esc(sourceLabel(h.source))}) replaced by ${esc(h.replacedByName || 'someone')} on ${esc(when(h.replacedAt))}</div>`)
      .join('')}</div>`;
  }

  function editor() {
    const v = st.venue;
    const hasAi = st.tees.some((t) => RATING_SETS.some((s) => t[s] && t[s].source === 'ai')) || v.source === 'ai';
    return `<div class="venue ad-editor"><header class="venue-head"><div><strong>${esc(v.name)}</strong> <span class="tag ${sourceClass(v.source)}">${esc(sourceLabel(v.source))}</span>
        <div class="hint">id: ${esc(v.id)}${v.mergedInto ? ' · merged into ' + esc(v.mergedInto) : ''}</div></div>
        <button type="button" class="btn small" data-close-venue>‹ All courses</button></header>
      <div class="venue-body">
        <div class="set-msg${st.msgError ? ' error' : ' ok'}" role="status">${esc(st.msg)}</div>
        <form class="ad-block" data-venue-form novalidate>
          <h3 class="set-sub">Course</h3>
          <div class="ad-grid">
            ${field('Name', `<input name="name" maxlength="80" value="${esc(v.name)}">`)}
            ${field('Town', `<input name="town" maxlength="60" value="${esc(v.town || '')}">`)}
            ${field('Country', `<input name="country" maxlength="40" value="${esc(v.country || '')}">`)}
            ${field('Tag', sourceSelect('source', v.source))}
          </div>
          <div class="hint">Renaming keeps the same id, so saved rounds and links still work. Saved rounds keep the name they were saved with.</div>
          <div class="row-actions left"><button type="submit" class="btn primary small">Save course</button>${hasAi ? '<button type="button" class="btn small" data-approve>Approve all AI-found values</button>' : ''}</div>
        </form>
        <form class="ad-block sc-form" data-card-form novalidate>
          <h3 class="set-sub">Scorecard</h3>
          <div class="hint">Par and stroke index of each hole, shared by every tee set. Stroke can be left empty.</div>
          ${scorecardFields(cardFor(v))}
          <div class="set-msg error" data-card-error role="alert"></div>
          <div class="row-actions left"><button type="submit" class="btn primary small">Save scorecard</button></div>
        </form>
        <div class="ad-block"><h3 class="set-sub">Tee sets</h3>
          ${st.teesLoading ? '<div class="hint">Loading tee sets…</div>' : st.tees.length ? st.tees.map(teeCard).join('') : '<div class="hint">No tee sets yet.</div>'}
        </div>
        <form class="ad-block ad-tee" data-new-tee novalidate>
          <h3 class="set-sub">Add a tee set</h3>
          <div class="ad-grid">
            ${field('Tee set name', '<input name="name" maxlength="30" placeholder="e.g. White">')}
            ${field('Holes', '<select name="holes"><option value="18">18</option><option value="9">9</option></select>')}
            ${field('Tag', sourceSelect('source', 'official'))}
          </div>
          <div class="set-msg error" data-new-tee-error role="alert"></div>
          <div class="row-actions left"><button type="submit" class="btn small">Add tee set</button></div>
        </form>
        <div class="ad-block"><h3 class="set-sub">Merge this course into another</h3>
          <div class="hint">Its tee sets and ratings are copied to the course you choose (anything that one already has wins), and this one then points at it.</div>
          <form class="set-inline" data-merge-search><input id="adMerge" type="search" class="field" placeholder="Search for the course that should stay…" autocomplete="off"><button type="submit" class="btn">Search</button></form>
          ${st.mergeResults.length ? `<div class="match-list">${st.mergeResults.filter((m) => m.id !== v.id && !m.mergedInto).slice(0, 10).map((m) => `<div class="match-item"><div class="name">${esc(m.name)} <span class="hint">${esc(m.town || '')}</span></div><button type="button" class="btn small danger" data-merge="${esc(m.id)}">Merge into this</button></div>`).join('')}</div>` : ''}
        </div>
      </div></div>`;
  }

  async function openVenue(id) {
    const row = (st.all || []).find((v) => v.id === id) || (st.results || []).find((v) => v.id === id);
    st.venue = row || { id, name: id };
    st.tees = cd.getTees(id);
    st.history = {};
    st.msg = '';
    st.mergeResults = [];
    st.teesLoading = true;
    render({ force: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
    try {
      const full = await cd.loadVenue(id);
      if (full) st.venue = full;
      st.tees = await cd.loadTees(id, { force: true });
    } catch (e) {
      console.warn('could not load the course', e);
      st.msg = 'Could not load this course. Check your connection.';
      st.msgError = true;
    }
    st.teesLoading = false;
    render({ force: true });
  }

  const note = (text, error = false) => {
    st.msg = text;
    st.msgError = error;
  };

  const fail = (text) => {
    note(text, true);
    render({ force: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /** What a form's rating fields say for one rating set: { empty }, { error }, or { values, source }. */
  function readSet(form, set) {
    const get = (k) => form.elements[`${set}_${k}`].value.trim();
    const [par, rating, slope] = [get('par'), get('rating'), get('slope')];
    if (!par && !rating && !slope) return { empty: true, source: get('source') };
    if (!validProfile(rating, slope)) return { error: `${SET_LABEL[set]}: ${RATING_ERROR}` };
    if (!validPar(par)) return { error: `${SET_LABEL[set]}: enter the par (27 to 80).` };
    return { values: { par: Number(par), rating: Number(rating), slope: Number(slope) }, source: get('source') };
  }

  async function saveVenue(form) {
    const name = cleanName(form.elements.name.value);
    if (name.length < 2 || docId(name).length < 2) return fail('Enter a course name.');
    const v = st.venue;
    const next = { name, town: form.elements.town.value, country: form.elements.country.value, source: form.elements.source.value };
    const twin = (st.all || []).find((x) => x.id !== v.id && !x.mergedInto && docId(x.name) === docId(name));
    if (twin) return fail(`“${twin.name}” already exists. Merge the two instead of giving them the same name.`);
    try {
      await cd.updateVenue(v.id, next);
    } catch (e) {
      return fail(e.message || 'Could not save the course.');
    }
    st.venue = { ...v, ...next, town: cleanName(next.town), country: cleanName(next.country), nameLower: name.toLowerCase() };
    cd.cacheVenue(st.venue);
    st.all = await cd.allVenues().catch(() => st.all);
    note('Course saved.');
    render({ force: true });
  }

  async function saveScorecard(form) {
    const c = ctx();
    const box = form.querySelector('[data-card-error]');
    const read = readScorecard(form);
    if (read.error) return (box.textContent = read.error);
    box.textContent = 'Saving…';
    try {
      await cd.saveCard(c.uid, c.who, st.venue.id, read.card);
    } catch (e) {
      return (box.textContent = e.message || 'Could not save the scorecard.');
    }
    st.venue = { ...st.venue, card: read.card };
    note('Scorecard saved.');
    render({ force: true });
  }

  async function saveTee(form) {
    const c = ctx();
    const venueId = st.venue.id;
    const teeId = form.dataset.teeForm;
    const tee = st.tees.find((t) => t.id === teeId);
    const box = form.querySelector('[data-tee-error]');
    const stop = (text) => {
      box.textContent = text;
    };
    const name = cleanName(form.elements.name.value);
    if (!name) return stop('Enter a name for the tee set.');
    const fields = { name, holes: Number(form.elements.holes.value), source: form.elements.source.value };
    const sets = {};
    for (const set of RATING_SETS) {
      const r = readSet(form, set);
      if (r.error) return stop(r.error);
      const had = tee[set] || null;
      if (r.empty) {
        if (had) return stop(`${SET_LABEL[set]}: a saved rating cannot be left empty. Replace it with the right numbers.`);
        continue;
      }
      const changed = !had || had.par !== r.values.par || had.rating !== r.values.rating || had.slope !== r.values.slope || had.source !== r.source;
      if (changed) sets[set] = { ...r, previous: had };
    }
    const teeChanged = fields.name !== tee.name || fields.holes !== tee.holes || fields.source !== tee.source;
    if (!teeChanged && !Object.keys(sets).length) return stop('Nothing has changed.');
    stop('Saving…');
    try {
      const jobs = [];
      if (teeChanged) jobs.push(cd.updateTee(venueId, teeId, fields));
      for (const [set, r] of Object.entries(sets)) {
        jobs.push(cd.setSharedRating(c.uid, c.who, { venueId, teeId, set, values: r.values, source: r.source, previous: r.previous }));
      }
      await Promise.all(jobs);
      st.tees = await cd.loadTees(venueId, { force: true });
      delete st.history[teeId];
      note(`${fields.name} saved.`);
    } catch (e) {
      return stop(e.message || 'Could not save the tee set.');
    }
    render({ force: true });
  }

  async function addTee(form) {
    const c = ctx();
    const box = form.querySelector('[data-new-tee-error]');
    const name = cleanName(form.elements.name.value).slice(0, 30);
    const id = docId(name);
    if (!id) return (box.textContent = 'Enter a name for the tee set.');
    if (st.tees.some((t) => t.id === id)) return (box.textContent = `“${name}” tees already exist for this course.`);
    box.textContent = 'Adding…';
    try {
      await cd.addTee(c.uid, c.who, st.venue.id, { id, name, holes: Number(form.elements.holes.value), source: form.elements.source.value });
      st.tees = await cd.loadTees(st.venue.id, { force: true });
      note(`${name} added. Fill in its ratings below.`);
    } catch (e) {
      return (box.textContent = e.message || 'Could not add the tee set.');
    }
    render({ force: true });
  }

  async function showHistory(teeId) {
    if (st.history[teeId]) {
      delete st.history[teeId];
    } else {
      try {
        st.history[teeId] = await cd.loadHistory(st.venue.id, teeId);
      } catch (e) {
        note('Could not load the history.', true);
      }
    }
    render({ force: true });
  }

  /* ---- searching ---- */

  function scheduleSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 160);
  }

  async function runSearch() {
    const q = st.query.trim();
    const seq = ++searchSeq;
    if (q.length < 2) {
      st.results = null;
      return render({ force: true });
    }
    try {
      const found = await cd.searchVenues(q, { uid: ctx().uid, limit: 30 });
      if (seq !== searchSeq) return;
      st.results = found;
    } catch (e) {
      st.results = [];
    }
    render({ force: true });
  }

  async function searchMerge(term) {
    try {
      st.mergeResults = await cd.searchVenues(term, { uid: ctx().uid, limit: 12 });
      if (!st.mergeResults.length) host.toast('No matching course');
    } catch (e) {
      host.toast('Search failed. Check your connection.');
    }
    render({ force: true });
  }

  /* --------------------------------------------------------------- flags */

  function flags() {
    if (!st.loaded) return '<div class="hint">Loading…</div>';
    if (!st.flagsLoaded) return '<div class="hint">Could not load flags.</div>';
    if (!st.flags.length) return '<div class="hint">Nothing has been flagged.</div>';
    return `<div class="match-list">${st.flags
      .map((f) => {
        const v = cd.getVenue(f.venueId);
        const t = cd.getTee(f.venueId, f.teeId);
        return `<div class="match-item"><div><div class="name">${esc(v ? v.name : f.venueId)} · ${esc(t ? t.name : f.teeId)}</div>
          <div class="hint">${esc(SET_LABEL[f.set] || f.set)} ${f.rating} / ${f.slope}${f.note ? ' · “' + esc(f.note) + '”' : ''} · ${esc(when(f.at))}</div></div>
          <div class="row-actions"><button type="button" class="btn small" data-pick="${esc(f.venueId)}">Edit course</button><button type="button" class="btn small" data-dismiss="${esc(f.id)}">Dismiss</button></div></div>`;
      })
      .join('')}</div>`;
  }

  /* -------------------------------------------------------------- import */

  function importer() {
    let html = `<div class="set-actions"><button type="button" class="btn" data-pick-import>Choose a file…</button><input type="file" id="adImportFile" accept=".json,application/json" hidden></div>`;
    if (st.importProblems.length) {
      html += `<div class="hint" style="margin-top:10px"><strong>${st.importProblems.length} ${st.importProblems.length === 1 ? 'problem' : 'problems'} in the file</strong> (these parts will be skipped):<ul>${st.importProblems.slice(0, 15).map((p) => `<li>${esc(p)}</li>`).join('')}</ul>${st.importProblems.length > 15 ? `…and ${st.importProblems.length - 15} more` : ''}</div>`;
    }
    const p = st.importPlan;
    if (p) {
      html += `<div class="import-preview" style="margin-top:10px"><div class="import-title">Ready to import</div><ul>
        <li>${p.newVenues} new ${p.newVenues === 1 ? 'course' : 'courses'}</li>
        <li>${p.newTees} new tee ${p.newTees === 1 ? 'set' : 'sets'}</li>
        <li>${p.newRatings} new ${p.newRatings === 1 ? 'rating' : 'ratings'}, tagged ${esc(sourceLabel(p.source))}</li>
        ${p.skippedRatings ? `<li>${p.skippedRatings} ${p.skippedRatings === 1 ? 'rating' : 'ratings'} already in the library, left untouched</li>` : ''}</ul>
        <div class="set-actions"><button type="button" class="btn primary" data-run-import${st.busy ? ' disabled' : ''}>${st.busy ? 'Importing…' : 'Import'}</button><button type="button" class="btn" data-cancel-import>Cancel</button></div></div>`;
    }
    return html + `<div class="set-msg" role="status">${esc(st.importMsg)}</div>`;
  }

  async function readImport(file) {
    st.importMsg = 'Reading ' + file.name + '…';
    st.importPlan = null;
    st.importProblems = [];
    render({ force: true });
    try {
      const { rows, problems, source } = validateLibraryRows(JSON.parse(await file.text()));
      st.importProblems = problems;
      const plan = await cd.planLibraryImport(rows, source);
      st.importPlan = plan.venues.length ? plan : null;
      st.importMsg = plan.venues.length ? '' : 'Nothing new to import: everything in that file is already in the library.';
    } catch (e) {
      console.error(e);
      st.importMsg = 'Could not read that file: ' + (e.message || e);
    }
    render({ force: true });
  }

  async function runImport() {
    const c = ctx();
    st.busy = true;
    render({ force: true });
    try {
      await cd.runLibraryImport(c.uid, c.who, st.importPlan);
      st.importMsg = 'Imported.';
      st.importPlan = null;
      host.toast('Courses imported');
      st.all = await cd.allVenues().catch(() => st.all);
    } catch (e) {
      console.error(e);
      st.importMsg = 'Import stopped: ' + (e.message || e) + ' Some courses may already have been added; run it again to add the rest.';
    }
    st.busy = false;
    render({ force: true });
  }

  /* -------------------------------------------------------------- events */

  async function onClick(evt) {
    const t = evt.target;
    let el;
    const c = ctx();
    if ((el = t.closest('[data-grant]'))) {
      host.fire(cd.grantAdder(c.uid, { uid: el.dataset.grant, name: el.dataset.name }), 'make that player a course adder');
      st.adders = [...st.adders, { uid: el.dataset.grant, name: el.dataset.name, role: 'adder' }];
      host.toast(`${el.dataset.name} is now a course adder`);
      render({ force: true });
    } else if ((el = t.closest('[data-revoke]'))) {
      const gone = st.adders.find((a) => a.uid === el.dataset.revoke);
      if (!(await confirmDialog({
        title: `Remove ${gone ? gone.name || 'this player' : 'this player'} as a course adder?`,
        message: 'Courses they added keep their Handi official tag.',
        confirmLabel: 'Remove',
        danger: true,
      }))) return;
      host.fire(cd.revokeAdder(el.dataset.revoke), 'revoke the role');
      st.adders = st.adders.filter((a) => a.uid !== el.dataset.revoke);
      render({ force: true });
      if (gone) {
        withUndo('Course adder removed', () => {
          host.fire(cd.grantAdder(c.uid, { uid: gone.uid, name: gone.name }), 'restore the role');
          st.adders = [...st.adders, gone];
          render({ force: true });
        });
      }
    } else if ((el = t.closest('[data-pick]'))) openVenue(el.dataset.pick);
    else if (t.closest('[data-close-venue]')) {
      st.venue = null;
      st.tees = [];
      st.msg = '';
      render({ force: true });
    } else if ((el = t.closest('[data-page]'))) {
      st.page = Math.max(0, st.page + (el.dataset.page === 'next' ? 1 : -1));
      render({ force: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
    } else if ((el = t.closest('[data-history]'))) showHistory(el.dataset.history);
    else if (t.closest('[data-approve]')) {
      if (!(await confirmDialog({
        title: `Approve the AI-found values for ${st.venue.name}?`,
        message: 'They become Handi official. The AI-found values stay in each tee set’s history.',
        confirmLabel: 'Approve',
      }))) return;
      try {
        const n = await cd.approveVenue(c.uid, c.who, st.venue.id, { retagVenue: true });
        st.venue = cd.getVenue(st.venue.id) || st.venue;
        st.tees = await cd.loadTees(st.venue.id, { force: true });
        st.history = {};
        note(n ? `${n} ${n === 1 ? 'rating' : 'ratings'} approved.` : 'Nothing to approve.');
      } catch (e) {
        note('Could not approve those ratings.', true);
      }
      render({ force: true });
    } else if ((el = t.closest('[data-merge]'))) {
      const into = st.mergeResults.find((m) => m.id === el.dataset.merge);
      if (!into || !(await confirmDialog({
        title: 'Merge these courses?',
        message: 'Its tee sets and ratings are copied across and this course then points at the other one. This cannot be undone from the app.',
        detail: `“${st.venue.name}” → “${into.name}”`,
        confirmLabel: 'Merge courses',
        danger: true,
      }))) return;
      try {
        await cd.mergeVenue(st.venue.id, into.id);
        host.toast('Merged');
        st.venue = null;
        st.tees = [];
        st.mergeResults = [];
        st.results = null;
        st.query = '';
        st.all = await cd.allVenues();
      } catch (e) {
        host.toast(e.message || 'Could not merge those courses.');
      }
      render({ force: true });
    } else if (t.closest('[data-reload-flags]')) load();
    else if ((el = t.closest('[data-dismiss]'))) {
      host.fire(cd.dismissCheck(el.dataset.dismiss), 'dismiss the flag');
      st.flags = st.flags.filter((f) => f.id !== el.dataset.dismiss);
      render({ force: true });
    } else if ((el = t.closest('[data-open-tee]'))) host.openTee(el.dataset.openTee, el.dataset.tee);
    else if (t.closest('[data-pick-import]')) root.querySelector('#adImportFile').click();
    else if (t.closest('[data-run-import]')) runImport();
    else if (t.closest('[data-cancel-import]')) {
      st.importPlan = null;
      st.importProblems = [];
      st.importMsg = '';
      render({ force: true });
    }
  }

  root.addEventListener('click', onClick);
  root.addEventListener('input', (e) => {
    if (e.target.id === 'adVenue') {
      st.query = e.target.value;
      st.page = 0;
      scheduleSearch();
    }
  });
  root.addEventListener('change', (e) => {
    if (e.target.id === 'adImportFile' && e.target.files[0]) {
      readImport(e.target.files[0]);
      e.target.value = '';
    } else if (e.target.id === 'adFilter') {
      st.filter = e.target.value;
      st.page = 0;
      render({ force: true });
    }
  });
  root.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.matches('[data-people-form]')) searchPeople(root.querySelector('#adPeople').value);
    else if (f.matches('[data-merge-search]')) searchMerge(root.querySelector('#adMerge').value);
    else if (f.matches('[data-venue-form]')) saveVenue(f);
    else if (f.matches('[data-card-form]')) saveScorecard(f);
    else if (f.matches('[data-tee-form]')) saveTee(f);
    else if (f.matches('[data-new-tee]')) addTee(f);
  });

  return {
    show() {
      render({ force: true });
      load();
    },
    reset() {
      Object.assign(st, {
        adders: [], people: [], peopleMsg: '', all: null, allError: '', query: '', results: null, filter: 'all', page: 0,
        venue: null, tees: [], history: {}, msg: '', mergeResults: [], flags: [], flagsLoaded: false, loaded: false,
        importPlan: null, importProblems: [], importMsg: '', busy: false,
      });
      root.innerHTML = '';
    },
  };
}
