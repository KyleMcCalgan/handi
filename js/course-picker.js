// Choosing a course and tees: your recent tees, a search of the shared library, and the list of tee sets. Shared by
// Add round (js/round-sheet.js) and a live round (js/live-start.js), which own the page around it and the taps:
//   [data-pick-mine] teeKey   [data-pick-venue] id   [data-new-venue]   and the radio buttons of teeListHTML

import * as cd from './course-data.js?v=20261223-15';
import { SET_LABEL, cleanName, looseMatch, effectiveRating, blockFor, sourceLabel, sourceClass, teeKey, courseHandicap, shotsText } from './courses.js?v=20261223-15';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tag = (source) => `<span class="tag ${sourceClass(source)}">${esc(sourceLabel(source))}</span>`;

/** The latest round on each tee set you have played, newest first. */
export function playedTees(rounds) {
  const seen = new Map();
  // Newest first, but a full round describes a tee better than a 9-hole one (par, rating).
  [...rounds]
    .sort((a, b) => (b.holes === 18) - (a.holes === 18) || b.date.localeCompare(a.date))
    .forEach((r) => {
      const k = teeKey(r.courseId, r.teeId);
      if (!seen.has(k)) seen.set(k, r);
    });
  return [...seen.values()];
}

/** The search box's state. `context()` gives { uid, rounds }; `changed()` is called when there is something to redraw. */
export function createCourseSearch({ context, changed }) {
  let timer = 0;
  let seq = 0;
  const state = { query: '', results: [], searching: false, error: '' };

  async function run() {
    const q = state.query;
    const mine = ++seq;
    if (cleanName(q).length < 3) {
      state.results = [];
      state.searching = false;
      changed();
      return;
    }
    state.searching = true;
    changed();
    try {
      const { uid, rounds } = context();
      const found = await cd.searchVenues(q, { mine: new Set(playedTees(rounds).map((r) => r.courseId)), uid });
      if (mine !== seq) return;
      state.results = found;
      state.error = '';
    } catch (error) {
      console.warn('course search failed', error);
      if (mine !== seq) return;
      state.results = [];
      state.error = 'Search is unavailable right now. Check your connection.';
    }
    state.searching = false;
    changed();
  }

  return {
    state,
    type(query) {
      state.query = query;
      changed();
      clearTimeout(timer);
      timer = setTimeout(run, 250);
    },
    reset() {
      clearTimeout(timer);
      seq++;
      Object.assign(state, { query: '', results: [], searching: false, error: '' });
    },
  };
}

/** The rows under the search box. `set` is the player's rating table, `search` the state above, `add` offers a new course. */
export function courseListHTML({ rounds, set, search, add = true }) {
  const q = search.query;
  const mine = playedTees(rounds).filter((r) => looseMatch(r.course + ' ' + r.tee, q));
  const out = [];
  if (mine.length) {
    out.push('<div class="rs-sub">My courses</div>');
    mine.slice(0, 8).forEach((r) => {
      const sameSet = r.ratingSet === set && Number.isFinite(r.rating);
      const info = sameSet ? `par ${r.par} · ${r.rating} / ${r.slope}` : `par ${r.par}`;
      out.push(`<button type="button" class="rs-row" data-pick-mine="${esc(teeKey(r.courseId, r.teeId))}"><span><strong>${esc(r.course)}</strong> · ${esc(r.tee)}<span class="hint">${esc(info)}</span></span><span aria-hidden="true">›</span></button>`);
    });
  }
  const shownIds = new Set(mine.map((r) => r.courseId));
  const results = search.results.filter((v) => !shownIds.has(v.id));
  if (cleanName(q).length >= 3) {
    out.push('<div class="rs-sub">Shared library</div>');
    if (search.searching) out.push('<div class="rs-note">Searching…</div>');
    else if (search.error) out.push(`<div class="rs-note">${esc(search.error)}</div>`);
    else if (!results.length) out.push('<div class="rs-note">No matching course in the library yet.</div>');
    results.slice(0, 12).forEach((v) => {
      const meta = [v.town, v.country].filter(Boolean).join(', ');
      out.push(`<button type="button" class="rs-row" data-pick-venue="${esc(v.id)}"><span><strong>${esc(v.name)}</strong> ${tag(v.source)}<span class="hint">${esc(meta || 'Choose tees')}</span></span><span aria-hidden="true">›</span></button>`);
    });
    if (add) out.push(`<button type="button" class="rs-row rs-new" data-new-venue><span><strong>＋ Add “${esc(cleanName(q))}” as a new course</strong><span class="hint">Only if it is not in the list above.</span></span></button>`);
  } else if (!mine.length) {
    out.push(`<div class="rs-note">Type at least 3 letters to search the shared library${add ? ', or add a new course' : ''}.</div>`);
    if (add) out.push('<button type="button" class="rs-row rs-new" data-new-venue><span><strong>＋ Add a new course</strong></span></button>');
  }
  return out.join('');
}

/** A course's tee sets as radio buttons called `name`. `myRating(teeId)` is the player's own rating, or null. */
export function teeListHTML({ tees, set, myRating, handicap, selected, name }) {
  const rows = tees.map((t) => {
    const b = set ? blockFor(t, set) : null;
    const mine = set ? myRating(t.id) : null;
    const text = b
      ? `par ${b.par || '–'} · ${b.rating} / ${b.slope}`
      : mine
        ? `your values ${mine.rating} / ${mine.slope}`
        : set
          ? `no ${SET_LABEL[set] || ''} rating yet`
          : '';
    const eff = set ? effectiveRating(t, set, mine) : null;
    const shots = eff && t.holes === 18 ? courseHandicap(handicap, eff.rating, eff.slope, eff.par) : null;
    return `<label class="rs-tee"><input type="radio" name="${name}" value="${esc(t.id)}"${selected === t.id ? ' checked' : ''}>
          <span><strong>${esc(t.name)}</strong> <span class="hint">${t.holes} holes · ${esc(text)}${shots === null ? '' : ' · ' + esc(shotsText(shots))}</span></span>${b ? tag(b.source) : ''}</label>`;
  });
  return `<div class="rs-tees">${rows.join('')}</div>`;
}
