// The Courses page: "My courses" and "Find courses" over the shared course library.
//
// Every course is one row that opens the course's own page (js/course-page.js), where everything about it is seen and
// changed. "My courses" are the ones played or starred, in the order the player picks; "Find courses" browses the whole
// library A-Z, a page at a time, and can be narrowed or searched. A course that is missing can be added there.
//
// The app (js/app.js) passes in what it owns through `host`:
//   context()          { uid, who, role, ratingSet, ratingMode, handicap, rounds, myCourses, myRatings }
//   openCourse(venueId, tab)        open a course's page
//   fire(promise, what), toast(text)

import * as cd from './course-data.js?v=20261223-17';
import { cleanName, docId, effectiveRating, myRatingKey, sortMyCourses, COURSE_ORDERS } from './courses.js?v=20261223-17';
import { courseRecord } from './hole-totals.js?v=20261223-17';
import { esc, tag, formError, teeFields, teeNameChanged, readTee, localTee } from './course-forms.js?v=20261223-17';

const PAGE_SIZE = 20;
const ORDER_KEY = 'handi.library.order';

// The order of "my courses" is remembered on this device. Storage can be blocked, so it is never relied on.
function loadOrder() {
  try {
    const order = localStorage.getItem(ORDER_KEY);
    return COURSE_ORDERS[order] ? order : 'starred';
  } catch {
    return 'starred';
  }
}
function saveOrder(order) {
  try {
    localStorage.setItem(ORDER_KEY, order);
  } catch {
    /* not saved: the page still works */
  }
}

const FILTERS = {
  all: () => true,
  official: (v) => v.source === 'official',
  community: (v) => v.source === 'community' || !v.source,
  ai: (v) => v.source === 'ai',
  me: (v, uid) => v.createdBy === uid,
};

export function createLibrary(root, host) {
  const ui = {
    tab: 'mine',
    order: loadOrder(),
    query: '',
    filter: 'all',
    results: [], // search results
    searching: false,
    searchError: '',
    adding: false, // the form for a new course is open
  };
  const browse = { items: [], page: 0, cursors: [null], hasNext: false, loading: false, error: '', loadedFor: '' };
  let searchTimer = 0;
  let searchSeq = 0;
  let loadedFor = '';
  let mineReady = false;
  let drawn = ''; // the page as it was last drawn

  const ctx = () => host.context();

  /* ---------------------------------------------------------- my courses */

  function myVenueIds() {
    const c = ctx();
    return [...new Set([...c.rounds.map((r) => r.courseId), ...c.myCourses.keys()])].filter(Boolean);
  }

  /** Loads the venues and tee sets behind the player's rounds and stars. */
  async function loadMine() {
    const ids = myVenueIds();
    const key = ids.sort().join('|');
    if (key === loadedFor) return;
    loadedFor = key;
    await cd.loadVenues(ids);
    if (loadedFor !== key) return;
    mineReady = true;
    render();
    await Promise.all(ids.map((id) => cd.loadTees(id).catch((e) => console.warn('could not load tees', id, e))));
    render();
  }

  /** The player's record at each course they have played: venue id -> courseRecord. */
  function records() {
    const byVenue = new Map();
    for (const r of ctx().rounds) {
      if (!r.courseId) continue;
      const id = cd.getVenue(r.courseId)?.id || r.courseId;
      if (!byVenue.has(id)) byVenue.set(id, []);
      byVenue.get(id).push(r);
    }
    return new Map([...byVenue].map(([id, rounds]) => [id, courseRecord(rounds)]));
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

  /** Something is being typed or picked, so a change elsewhere must not redraw the page under it. */
  function busy() {
    const a = document.activeElement;
    return ui.adding || (a && root.contains(a) && a.matches('input, select'));
  }

  function render({ force = false } = {}) {
    if (!ctx() || (!force && busy())) return; // signed out, or busy
    const typed = document.activeElement?.id === 'libQuery' ? document.activeElement.selectionStart : null;
    const toFill = fills();
    const one = toFill.length === 1;
    const tab = (key, label) => `<button type="button" role="tab" class="${ui.tab === key ? 'on' : ''}" data-tab="${key}" aria-selected="${ui.tab === key}">${label}</button>`;
    const html = `<div class="lib-tabs lib-main-tabs" role="tablist">${tab('mine', 'My courses')}${tab('find', 'Find courses')}</div>
      ${toFill.length ? `<div class="mode-note">${toFill.length} of your rounds ${one ? 'has' : 'have'} no differential, but ${one ? 'its tees now have' : 'their tees now have'} a rating you can use. <button type="button" class="link-btn" data-apply-fills>Apply it to ${one ? 'that round' : 'those rounds'}</button></div>` : ''}
      ${ui.tab === 'mine' ? renderMine() : renderFind()}`;
    if (!force && html === drawn) return; // courses arrive one by one: a row must not be replaced under a finger
    root.innerHTML = drawn = html;
    const input = typed === null ? null : root.querySelector('#libQuery');
    if (input) {
      // a redraw replaces the search box, so the cursor is put back
      input.focus();
      input.setSelectionRange(typed, typed);
    }
  }

  /** One course. In My courses the tag is left out when it is the usual one, Handi official. */
  function row(v, rec, { mine = false } = {}) {
    const c = ctx();
    const played = rec?.played ? `${rec.played} ${rec.played === 1 ? 'round' : 'rounds'}${rec.counted ? ` · avg <b>${rec.average.toFixed(1)}</b> · best <b>${rec.best}</b>` : ''}` : '';
    const place = mine ? '' : esc([v.town, v.country, v.createdBy && v.createdBy === c.uid ? 'Added by you' : ''].filter(Boolean).join(' · '));
    const lines = [place, played || (mine ? 'No rounds yet' : '')].filter(Boolean).map((line) => `<span class="cl-line">${line}</span>`).join('');
    const star = c.myCourses.has(v.id) ? '<span class="cl-star"><span aria-hidden="true">★</span><span class="sr-only">Starred: </span></span> ' : '';
    return `<button type="button" class="cl-row" data-open-venue="${esc(v.id)}"><span class="cl-main"><span class="cl-name">${star}<strong>${esc(v.name)}</strong>${mine && v.source === 'official' ? '' : ' ' + tag(v.source)}</span>${lines}</span><span class="cl-go" aria-hidden="true">›</span></button>`;
  }

  function renderMine() {
    const c = ctx();
    const ids = myVenueIds();
    const venues = [...new Map(ids.map((id) => cd.getVenue(id)).filter(Boolean).map((v) => [v.id, v])).values()];
    if (!venues.length) {
      return ids.length && !mineReady
        ? '<div class="empty">Loading your courses…</div>'
        : '<div class="empty">No courses yet. Add a round and pick a course, or use <strong>Find courses</strong> to browse the shared library.</div>';
    }
    const recs = records();
    const sorted = sortMyCourses(venues.map((v) => ({ venue: v, name: v.name, starred: c.myCourses.has(v.id), rec: recs.get(v.id) })), ui.order);
    return `<div class="lib-tools"><span class="hint">${venues.length} ${venues.length === 1 ? 'course' : 'courses'}</span>
        <label class="cl-order"><span class="sr-only">Order</span><select id="libOrder" class="field">${Object.entries(COURSE_ORDERS).map(([key, label]) => `<option value="${key}"${key === ui.order ? ' selected' : ''}>${label}</option>`).join('')}</select></label></div>
      <div class="cl-list">${sorted.map((x) => row(x.venue, x.rec, { mine: true })).join('')}</div>`;
  }

  /** Search results or a browsed page as rows, with what has changed since they were read. */
  function rows(list) {
    const { uid } = ctx();
    const recs = records();
    return list
      .map((v) => ({ ...v, ...(cd.getVenue(v.id) || {}) }))
      .filter((v) => FILTERS[ui.filter](v, uid))
      .map((v) => row(v, recs.get(v.id)))
      .join('');
  }

  function renderFind() {
    const option = (key, label) => `<option value="${key}"${ui.filter === key ? ' selected' : ''}>${label}</option>`;
    return `<div class="lib-search"><input id="libQuery" class="field search" type="search" autocomplete="off" aria-label="Search courses" placeholder="Search by course or town" value="${esc(ui.query)}">
      <select id="libFilter" class="field" aria-label="Filter courses">${option('all', 'All courses')}${option('official', 'Handi official')}${option('community', 'Community')}${option('ai', 'AI found (needs review)')}${option('me', 'Added by me')}</select></div>
      ${cleanName(ui.query).length >= 3 ? renderResults() : renderBrowse()}
      ${ui.adding ? newVenueForm() : '<div class="lib-add"><button type="button" class="btn" data-new-venue>＋ Add a missing course</button></div>'}`;
  }

  function renderResults() {
    if (ui.searching) return '<div class="empty">Searching…</div>';
    if (ui.searchError) return `<div class="empty">${esc(ui.searchError)}</div>`;
    const html = rows(ui.results);
    return html ? `<div class="cl-list">${html}</div>` : '<div class="empty">No matching course. Clear the search to browse everything.</div>';
  }

  function renderBrowse() {
    if (browse.loading && !browse.items.length) return '<div class="empty">Loading courses…</div>';
    if (browse.error) return `<div class="empty">${esc(browse.error)} <button type="button" class="link-btn" data-browse-retry>Try again</button></div>`;
    const html = rows(browse.items);
    if (!html && !browse.hasNext && !browse.page) {
      const what = { ai: 'Nothing is waiting for review.', me: 'You have not added any courses yet.', official: 'No Handi official courses yet.', community: 'No community courses yet.' }[ui.filter];
      return `<div class="empty">${esc(what || 'The library is empty.')}</div>`;
    }
    const first = browse.page * PAGE_SIZE + 1;
    const last = first + browse.items.length - 1;
    const pager = browse.page || browse.hasNext
      ? `<nav class="lib-pager" aria-label="Pages">
        <button type="button" class="btn small" data-page="prev"${browse.page === 0 || browse.loading ? ' disabled' : ''}>‹ Previous</button>
        <span class="hint">Showing ${first}–${last}${browse.hasNext ? '' : ' (end of the list)'}</span>
        <button type="button" class="btn small" data-page="next"${!browse.hasNext || browse.loading ? ' disabled' : ''}>Next ›</button></nav>`
      : '';
    return `<div class="cl-list${browse.loading ? ' lib-loading' : ''}">${html}</div>${pager}`;
  }

  function newVenueForm() {
    return `<form class="new-venue" data-venue-form novalidate><strong>Add a new course</strong>
      <div class="hint">Search first, in case it is already here. Everyone will be able to see this course.</div>
      <div class="rs-grid">
        <div class="formfield"><label for="nvName">Course name</label><input id="nvName" maxlength="80" autocomplete="off" value="${esc(cleanName(ui.query))}"></div>
        <div class="formfield"><label for="nvTown">Town (optional)</label><input id="nvTown" maxlength="60" autocomplete="off"></div>
      </div>
      ${teeFields(ctx())}
      <div class="row-actions left"><button type="submit" class="btn primary">Add course</button><button type="button" class="btn" data-cancel-add>Cancel</button></div>
      <div class="set-msg error" data-edit-error role="alert"></div></form>`;
  }

  /* -------------------------------------------------------------- search */

  function scheduleSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 250);
  }

  /** Redraws after a search change, unless the player has moved on. */
  function renderSearch() {
    if (!ui.adding && ui.tab === 'find' && ctx()) render({ force: true });
  }

  async function runSearch() {
    if (!ctx()) return;
    const q = ui.query;
    const seq = ++searchSeq;
    if (cleanName(q).length < 3) {
      // too short to search: go back to browsing the whole library
      ui.results = [];
      ui.searching = false;
      if (!browse.items.length && !browse.loading) loadBrowse(0, { reset: true });
      return renderSearch();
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
    renderSearch();
  }

  /* ------------------------------------------------------------- actions */

  function openCourse(id, tab = '') {
    ui.adding = false;
    host.openCourse(id, tab);
  }

  async function addVenue(form) {
    const c = ctx();
    const name = cleanName(form.querySelector('#nvName').value);
    const id = docId(name);
    if (name.length < 2 || id.length < 2) return formError(form, 'Enter the course name.');
    const r = readTee(form, c);
    if (r.error) return formError(form, r.error);
    const existing = await cd.loadVenue(id);
    if (existing) {
      host.toast(`“${existing.name}” is already in the library`);
      return openCourse(existing.id);
    }
    const venue = { id, name, town: cleanName(form.querySelector('#nvTown').value), country: '', source: r.tee.source };
    host.fire(cd.createVenue(c.uid, c.who, { venue, tee: r.tee }), 'add the course');
    cd.cacheVenue({ id, name, town: venue.town, source: venue.source, createdBy: c.uid, createdAt: Date.now() });
    cd.cacheTee(id, localTee(r.tee, c));
    host.toast(`${name} added`);
    browse.items = []; // read the list again next time, with the new course in it
    openCourse(id, 'tees');
  }

  /* -------------------------------------------------------------- events */

  root.addEventListener('click', (evt) => {
    const hit = (s) => evt.target.closest(s);
    let el;
    if ((el = hit('[data-open-venue]'))) openCourse(el.dataset.openVenue);
    else if ((el = hit('[data-tab]'))) {
      ui.tab = el.dataset.tab;
      ui.adding = false;
      render({ force: true });
      root.querySelector('.lib-main-tabs .on')?.focus({ preventScroll: true });
      if (ui.tab === 'find' && !browse.items.length && !browse.loading) loadBrowse(0, { reset: true });
    } else if (hit('[data-apply-fills]')) {
      const list = fills();
      host.fire(cd.updateRoundSnapshots(ctx().uid, list), 'update your rounds');
      host.toast(`${list.length} ${list.length === 1 ? 'round' : 'rounds'} updated`);
    } else if (hit('[data-new-venue]')) {
      ui.adding = true;
      render({ force: true });
      root.querySelector('#nvName')?.focus();
    } else if (hit('[data-cancel-add]')) {
      ui.adding = false;
      render({ force: true });
    } else if ((el = hit('[data-page]'))) {
      loadBrowse(browse.page + (el.dataset.page === 'next' ? 1 : -1));
      root.scrollIntoView?.({ block: 'start' });
    } else if (hit('[data-browse-retry]')) loadBrowse(browse.page);
  });
  root.addEventListener('change', (evt) => {
    const t = evt.target;
    if (t.id === 'ntName') teeNameChanged(t);
    else if (t.id === 'libOrder') {
      ui.order = t.value;
      saveOrder(ui.order);
      render({ force: true });
      root.querySelector('#libOrder').focus({ preventScroll: true });
    } else if (t.id === 'libFilter') {
      ui.filter = t.value;
      ui.adding = false;
      loadBrowse(0, { reset: true });
    }
  });
  root.addEventListener('input', (evt) => {
    if (evt.target.id !== 'libQuery') return;
    ui.query = evt.target.value;
    scheduleSearch();
  });
  root.addEventListener('submit', (evt) => {
    evt.preventDefault();
    if (evt.target.matches('[data-venue-form]')) addVenue(evt.target);
  });
  cd.onCoursesChange(() => render());

  return {
    /** Called whenever the player's own data changes, and when the view opens. */
    refresh() {
      if (!ctx()) return;
      loadMine();
      render();
      if (ui.tab === 'find' && !browse.items.length && !browse.loading && !browse.error) loadBrowse(0, { reset: true });
    },
    reset() {
      clearTimeout(searchTimer);
      searchSeq++;
      loadedFor = '';
      mineReady = false;
      drawn = '';
      Object.assign(ui, { tab: 'mine', results: [], query: '', filter: 'all', searching: false, searchError: '', adding: false });
      Object.assign(browse, { items: [], page: 0, cursors: [null], hasNext: false, loading: false, error: '', loadedFor: '' });
      root.innerHTML = '';
    },
  };
}
