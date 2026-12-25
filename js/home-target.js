// "What do I need to shoot?" on Home: type a handicap and see the score that gets you there, at the courses you play most
// and any other you choose. The sums are valueToReach, scoreFor and usualCourses in js/home-stats.js.
//
// host: { context(), resolve(venueId, teeId) -> { venueId, teeId, name, tee, par, rating, slope } or null, open(id), close(id) }

import * as cd from './course-data.js?v=20261225-16';
import * as hc from './handicap.js?v=20261225-16';
import { createCourseSearch, courseListHTML } from './course-picker.js?v=20261225-16';
import { teeKey } from './courses.js?v=20261225-16';
import { valueToReach, scoreFor, bestValue, goalMode, goalProblem } from './home-stats.js?v=20261225-16';

const $ = (id) => document.getElementById(id);
const COUNTS = [1, 3, 5];

export function createTarget(host) {
  const { esc, signed } = host;
  let d = null; // what Home was last drawn with
  const fresh = () => ({ typed: {}, count: 0, extra: [] });
  let state = fresh(); // typed: a target per way of calculating; count 0: the first that is within reach
  let venue = null; // the course whose tees the window shows
  const search = createCourseSearch({ context: host.context, changed: showResults });

  const now = () => hc.calculate(d.eligible, d.settings).handicap;
  /** What is typed, or else your goal, or half a stroke lower. */
  function target() {
    const mode = goalMode(d.settings);
    if (state.typed[mode] !== undefined) return state.typed[mode];
    const goal = d.settings.goals[mode]?.target;
    return goal !== undefined && !goalProblem(goal, now()) ? goal : Number((now() - 0.5).toFixed(1));
  }

  /* ---------------------------------------------------------------- card */

  function rowHTML(place, value, best, extra) {
    const score = value === null ? null : scoreFor(place, value, d.settings);
    const far = score === null || value < best - 10;
    const answer = far ? '<span class="hint">Out of reach</span>' : `<b>${score}</b><span>${place.par ? signed(score - place.par) : ''}</span>`;
    return `<li><span class="ht-course"><strong>${esc(place.name)}</strong><span class="hint">${esc(place.tee)}</span></span><span class="ht-score">${answer}</span>${
      extra ? `<button type="button" class="ht-drop" data-target-drop="${esc(teeKey(place.venueId, place.teeId))}" aria-label="Remove ${esc(place.name)}">×</button>` : ''}</li>`;
  }

  function update() {
    const handicap = now();
    $('targetBody').hidden = handicap === null;
    $('targetEmpty').hidden = handicap !== null;
    if (handicap === null) return;
    const aim = target();
    if (document.activeElement !== $('targetInput')) $('targetInput').value = Number.isFinite(aim) ? aim.toFixed(1) : '';
    const problem = goalProblem(aim, handicap);
    const values = COUNTS.map((n) => (problem ? null : valueToReach(d.eligible, d.settings, aim, n)));
    const best = bestValue(d.eligible, d.settings);
    const reach = values.findIndex((v) => v !== null && v >= best);
    const count = state.count || COUNTS[reach < 0 ? COUNTS.length - 1 : reach];
    const value = values[COUNTS.indexOf(count)];
    document.querySelectorAll('#targetCounts button').forEach((b) => {
      const on = Number(b.dataset.targetCount) === count;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const extra = state.extra.map((x) => host.resolve(x.venueId, x.teeId)).filter(Boolean);
    const isExtra = new Set(extra.map((x) => teeKey(x.venueId, x.teeId)));
    const usual = d.usual.filter((x) => !isExtra.has(teeKey(x.venueId, x.teeId)));
    const html = problem ? '' : usual.map((x) => rowHTML(x, value, best, false)).join('') + extra.map((x) => rowHTML(x, value, best, true)).join('');
    if ($('targetRows').innerHTML !== html) $('targetRows').innerHTML = html;
    $('targetNote').textContent = problem || (!html
      ? 'Choose a course with a rating to see a score.'
      : value === null || value < best ? 'That is better than any round you have recorded.'
        : count === 1 ? 'Or better, in your next qualifying round.' : `Or better, in each of your next ${count} qualifying rounds.`);
    $('targetNote').classList.toggle('warn', Boolean(problem) || Boolean(html && (value === null || value < best)));
  }

  $('targetInput').addEventListener('input', () => {
    const text = $('targetInput').value.trim();
    state.typed[goalMode(d.settings)] = text ? Number(text) : NaN;
    update();
  });
  // left empty: back to the suggestion
  $('targetInput').addEventListener('change', () => {
    if ($('targetInput').value.trim()) return;
    delete state.typed[goalMode(d.settings)];
    $('targetInput').value = target().toFixed(1);
    update();
  });
  $('homeTarget').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.targetStep) {
      const from = Number.isFinite(target()) ? target() : now();
      const next = Number((from + Number(b.dataset.targetStep)).toFixed(1));
      if (goalProblem(next, now())) return;
      state.typed[goalMode(d.settings)] = next;
      update();
    } else if (b.dataset.targetCount) {
      state.count = Number(b.dataset.targetCount);
      update();
    } else if (b.dataset.targetDrop) {
      state.extra = state.extra.filter((x) => teeKey(x.venueId, x.teeId) !== b.dataset.targetDrop);
      update();
      $('targetOther').focus({ preventScroll: true });
    } else if (b.id === 'targetOther') openPicker();
  });

  /* ------------------------------------------------- choosing any course */

  function openPicker() {
    venue = null;
    search.reset();
    $('courseBody').innerHTML = `<label class="rs-hidden" for="tgQuery">Search courses</label>
      <input id="tgQuery" class="field lv-query" type="search" autocomplete="off" placeholder="Search courses…" aria-controls="tgResults"><div id="tgResults" class="rs-list" aria-live="polite"></div>`;
    showResults();
    host.open('courseOverlay');
    $('tgQuery').focus();
  }

  function showResults() {
    const { rounds, ratingSet } = host.context() || {};
    if ($('tgResults') && rounds) $('tgResults').innerHTML = courseListHTML({ rounds: rounds.filter((r) => r.holes !== 9), set: ratingSet, search: search.state, add: false });
  }

  function choose(venueId, teeId) {
    const key = teeKey(venueId, teeId);
    const have = [...d.usual, ...state.extra].some((x) => teeKey(x.venueId, x.teeId) === key);
    if (!have) state.extra.push({ venueId, teeId });
    host.close('courseOverlay');
    update();
  }

  async function showTees(id) {
    const mine = (venue = { id });
    $('courseBody').innerHTML = '<p class="hint">Loading the tees…</p>';
    let tees = [];
    let failed = false;
    try {
      await cd.loadVenue(id);
      tees = (await cd.loadTees(id)).filter((t) => t.holes !== 9);
    } catch (error) {
      console.warn('could not load the tees', error);
      failed = true;
    }
    if (mine !== venue) return;
    const lack = d.settings.useCourseRatings ? 'No rating yet' : 'No par yet';
    $('courseBody').innerHTML = `<h3 class="tg-name">${esc(cd.getVenue(id)?.name || '')}</h3>
      <div class="rs-list">${tees.map((t) => {
        const place = host.resolve(id, t.id);
        const text = !place ? lack : [place.par ? `par ${place.par}` : '', d.settings.useCourseRatings ? `${place.rating} / ${place.slope}` : ''].filter(Boolean).join(' · ');
        return `<button type="button" class="rs-row" data-target-tee="${esc(t.id)}"${place ? '' : ' disabled'}><span><strong>${esc(t.name)}</strong><span class="hint">${esc(text)}</span></span><span aria-hidden="true">›</span></button>`;
      }).join('') || `<p class="hint">${failed ? 'Could not load the tees. Check your connection.' : 'This course has no 18-hole tees yet.'}</p>`}</div>
      <button type="button" class="link-btn" data-target-back>Other courses</button>`;
  }

  $('courseBody').addEventListener('input', (e) => e.target.id === 'tgQuery' && search.type(e.target.value));
  $('courseBody').addEventListener('click', (e) => {
    const hit = (name) => e.target.closest(`[${name}]`)?.getAttribute(name);
    const played = hit('data-pick-mine');
    const found = hit('data-pick-venue');
    const tee = hit('data-target-tee');
    if (played) {
      const [id, teeId] = played.split('__');
      const place = host.resolve(id, teeId);
      if (place) choose(place.venueId, teeId);
      else showTees(id);
    } else if (found) showTees(found);
    else if (tee) choose(cd.getVenue(venue.id)?.id || venue.id, tee);
    else if (e.target.closest('[data-target-back]')) openPicker();
  });

  return {
    render(data) {
      d = data;
      update();
    },
    reset() {
      state = fresh();
      venue = null;
      search.reset();
    },
  };
}
