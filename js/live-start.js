// Starting a live round: the course and tees, 9 or 18 holes, who is playing and what to record. js/live-view.js
// owns the page and is told when the form is complete:
//   context()   { uid, who, ratingSet, handicap, rounds, myRatings }
//   chooseRatingSet(set)
//   start({ course, tee, libraryCard, courseHoles, holes, first, extras, players })
//   cancel()

import * as cd from './course-data.js?v=20261222-11';
import { cleanName, docId, teeKey, myRatingKey, cardFor } from './courses.js?v=20261222-11';
import { createCourseSearch, courseListHTML, teeListHTML, playedTees } from './course-picker.js?v=20261222-11';
import { MAX_PLAYERS } from './live.js?v=20261222-11';
import { isInstalled } from './offline.js?v=20261222-11';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function createLiveStart(root, host) {
  const fresh = () => ({ venue: null, isNew: false, tees: [], loading: false, teeId: '', teeName: '', holes: 18, first: 1, extras: true, others: [], error: '' });
  let s = fresh();
  const $ = (id) => document.getElementById(id);
  const search = createCourseSearch({ context: host.context, changed: showResults });

  const card = () => (s.venue && !s.isNew ? cardFor(cd.getVenue(s.venue.id) || s.venue) : null);
  const typedTee = () => !s.tees.length && !s.loading;

  function showResults() {
    if ($('lvResults')) $('lvResults').innerHTML = courseListHTML({ rounds: host.context().rounds, set: host.context().ratingSet, search: search.state });
  }

  /* ---------------------------------------------------------------- page */

  function courseHTML() {
    if (!s.venue) {
      return `<section class="rs-step"><label class="rs-label rs-hidden" for="lvQuery">Search courses</label>
        <input id="lvQuery" class="field" type="search" autocomplete="off" placeholder="Search courses…" value="${esc(search.state.query)}" aria-controls="lvResults">
        <div id="lvResults" class="rs-list" aria-live="polite"></div></section>`;
    }
    const name = s.isNew
      ? `<div class="formfield"><label for="lvCourse">Course name</label><input id="lvCourse" maxlength="80" autocomplete="off" value="${esc(s.venue.name)}" placeholder="e.g. Royal Durban Golf Club"></div><button type="button" class="link-btn" data-live-course>Search again instead</button>`
      : `<div class="rv-recap"><div><strong>${esc(s.venue.name)}</strong></div><button type="button" class="link-btn" data-live-course>Change</button></div>`;
    const { ratingSet: set, handicap, myRatings } = host.context();
    const tees = s.loading
      ? '<div class="rs-note">Loading the tees…</div>'
      : typedTee()
        ? `<div class="formfield"><label for="lvTee">Your tees</label><input id="lvTee" maxlength="30" autocomplete="off" value="${esc(s.teeName)}" placeholder="e.g. White"></div>`
        : `<div class="rs-label">Your tees</div>${teeListHTML({ tees: s.tees, set, myRating: (id) => myRatings.get(myRatingKey(s.venue.id, id, set)) || null, handicap, selected: s.teeId, name: 'lvTee' })}`;
    const hint = card() || s.loading ? '' : '<div class="rs-note">This course has no scorecard yet. You can enter each hole\'s par as you reach it.</div>';
    return `<section class="rs-step">${name}${tees}${hint}</section>`;
  }

  function holesHTML() {
    const seg = (key, value, label) => `<button type="button" class="${s[key] === value ? 'on' : ''}" aria-pressed="${s[key] === value}" data-live-${key}="${value}">${label}</button>`;
    return `<section class="rs-step"><div class="rs-grid">
        <div class="formfield"><label>Holes</label><div class="rs-seg" role="group" aria-label="Holes">${seg('holes', 18, '18')}${seg('holes', 9, '9')}</div></div>
        ${s.holes === 9 ? `<div class="formfield"><label>Which nine</label><div class="rs-seg" role="group" aria-label="Which nine">${seg('first', 1, 'Front')}${seg('first', 10, 'Back')}</div></div>` : ''}
      </div></section>`;
  }

  function playersHTML() {
    const tees = (x, i) =>
      s.tees.length > 1
        ? `<select data-live-tee="${i}" aria-label="Tees for player ${i + 2}"><option value="">Same tees as you</option>${s.tees.map((t) => `<option value="${esc(t.id)}"${x.teeId === t.id ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select>`
        : '';
    const rows = s.others.map((x, i) => `<div class="lv-other"><input data-live-name="${i}" maxlength="24" autocomplete="off" value="${esc(x.name)}" placeholder="Name" aria-label="Name of player ${i + 2}">${tees(x, i)}<button type="button" class="iconbtn" data-live-drop="${i}" aria-label="Remove player ${i + 2}">×</button></div>`);
    return `<section class="rs-step"><div class="rs-label">Who is playing</div>
      <div class="lv-you">${esc(host.context().who)} <span class="hint">you</span></div>${rows.join('')}
      ${s.others.length < MAX_PLAYERS - 1 ? '<button type="button" class="link-btn" data-live-add>＋ Add a player</button>' : ''}</section>
      <section class="rs-step"><label class="toggle"><input id="lvExtras" type="checkbox"${s.extras ? ' checked' : ''}><span><strong>Putts and fairways</strong><div class="hint">For every player, next to the score.</div></span></label></section>`;
  }

  function render() {
    const focus = document.activeElement?.id;
    const { ratingSet } = host.context();
    const ask = ratingSet
      ? ''
      : `<div class="rs-box rs-attn"><strong>Which rating table applies to you?</strong><div class="rs-choices inline">${['men', 'women'].map((v) => `<label class="rs-choice"><input type="radio" name="lvSet" value="${v}"> ${v === 'men' ? "Men's" : "Women's"}</label>`).join('')}</div></div>`;
    const install = isInstalled() ? '' : '<p class="hint">Best with Handi installed, so your phone keeps the round safe. See Install Handi in Settings.</p>';
    root.innerHTML = `<div class="flow"><header class="flow-head"><div class="flow-title"><h2>Score it live</h2><span class="hint">Works without signal</span></div>
        <button class="iconbtn" type="button" data-live-cancel aria-label="Close">×</button></header>
      <div class="flow-body"><h3 class="flow-q">Where are you playing?</h3>${ask}${courseHTML()}${s.venue ? holesHTML() + playersHTML() + install : ''}
        ${s.error ? `<div class="rs-error" role="alert">${esc(s.error)}</div>` : ''}</div>
      ${s.venue ? '<footer class="flow-foot"><div class="flow-actions"><button type="button" class="btn primary" data-live-start>Start round</button></div></footer>' : ''}</div>`;
    showResults();
    if (focus && $(focus)) $(focus).focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------- changes */

  async function pick(venue, teeId = '') {
    const known = cd.getTees(venue.id);
    Object.assign(s, { venue, isNew: false, teeId, tees: known, loading: !known.length, error: '' });
    render();
    const mine = s;
    try {
      const found = await cd.loadVenue(venue.id);
      const tees = await cd.loadTees(venue.id);
      if (s !== mine || s.venue !== venue) return;
      if (found) s.venue = found;
      s.tees = tees;
    } catch (error) {
      console.warn('could not load the tees', error); // no signal, and never opened here: they are typed in
    }
    if (s !== mine) return;
    s.loading = false;
    if (!s.tees.some((t) => t.id === s.teeId)) s.teeId = s.tees.length === 1 ? s.tees[0].id : '';
    if (s.tees.find((t) => t.id === s.teeId)?.holes === 9) s.holes = 9;
    render();
  }

  function fail(message) {
    s.error = message;
    render();
    root.querySelector('.rs-error')?.scrollIntoView({ block: 'nearest' });
  }

  function start() {
    const c = host.context();
    if (!c.ratingSet) return fail("Choose Men's or Women's ratings first.");
    const name = cleanName(s.venue.name);
    if (docId(name).length < 2) return fail('Enter the course name.');
    if (s.loading) return fail('Still loading the tees. Try again in a moment.');
    const picked = s.tees.find((t) => t.id === s.teeId);
    const typed = cleanName(s.teeName);
    if (!picked && !(typedTee() && docId(typed))) return fail(typedTee() ? 'Enter which tees you are playing.' : 'Choose which tees you are playing.');
    const tee = picked ? { teeId: picked.id, teeName: picked.name } : { teeId: docId(typed), teeName: typed };
    const others = s.others.filter((x) => x.name.trim()).map((x) => {
      const own = s.tees.find((t) => t.id === x.teeId);
      return { name: cleanName(x.name).slice(0, 24), ...(own ? { teeId: own.id, teeName: own.name } : tee) };
    });
    host.start({
      course: { id: s.isNew ? docId(name) : s.venue.id, name },
      libraryCard: card(),
      courseHoles: picked && picked.holes === 9 ? 9 : 18,
      holes: s.holes,
      first: s.first,
      extras: s.extras,
      players: [{ name: c.who.slice(0, 40), ...tee }, ...others],
    });
  }

  /** Returns true when the tap was for this form. */
  function onClick(t) {
    let el;
    if ((el = t.closest('[data-pick-mine]'))) {
      const r = playedTees(host.context().rounds).find((x) => teeKey(x.courseId, x.teeId) === el.dataset.pickMine);
      if (r) pick(cd.getVenue(r.courseId) || { id: r.courseId, name: r.course }, r.teeId);
    } else if ((el = t.closest('[data-pick-venue]'))) {
      const row = search.state.results.find((v) => v.id === el.dataset.pickVenue);
      pick(cd.getVenue(el.dataset.pickVenue) || { id: el.dataset.pickVenue, name: row ? row.name : '' });
    } else if (t.closest('[data-new-venue]')) {
      Object.assign(s, { venue: { id: '', name: cleanName(search.state.query) }, isNew: true, tees: [], teeId: '', teeName: 'White', error: '' });
      render();
    } else if (t.closest('[data-live-course]')) {
      Object.assign(s, { venue: null, isNew: false, tees: [], teeId: '', loading: false, error: '' });
      render();
    } else if ((el = t.closest('[data-live-holes]'))) {
      s.holes = Number(el.dataset.liveHoles);
      render();
    } else if ((el = t.closest('[data-live-first]'))) {
      s.first = Number(el.dataset.liveFirst);
      render();
    } else if (t.closest('[data-live-add]')) {
      s.others.push({ name: '', teeId: '' });
      render();
      root.querySelector(`[data-live-name="${s.others.length - 1}"]`)?.focus();
    } else if ((el = t.closest('[data-live-drop]'))) {
      s.others.splice(Number(el.dataset.liveDrop), 1);
      render();
    } else if (t.closest('[data-live-start]')) start();
    else if (t.closest('[data-live-cancel]')) host.cancel();
    else return false;
    return true;
  }

  function onInput(t) {
    if (t.id === 'lvQuery') search.type(t.value);
    else if (t.id === 'lvCourse') s.venue.name = t.value;
    else if (t.id === 'lvTee') s.teeName = t.value;
    else if (t.id === 'lvExtras') s.extras = t.checked;
    else if (t.name === 'lvTee') s.teeId = t.value;
    else if (t.name === 'lvSet') host.chooseRatingSet(t.value);
    else if (t.dataset.liveName) s.others[Number(t.dataset.liveName)].name = t.value;
    else if (t.dataset.liveTee) s.others[Number(t.dataset.liveTee)].teeId = t.value;
  }

  return {
    render,
    onClick,
    onInput,
    reset() {
      s = fresh();
      search.reset();
    },
  };
}
