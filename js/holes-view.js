// The Holes tab of Analysis: how you play each hole number over your last rounds, two holes side by side with the
// courses the scores came from, and what stands out.
//
// The sums are in js/hole-form.js. app.js passes in what it owns through `renderHoles(ctx)`:
//   rounds, parsOf(round), venueOf(round), esc, dateShort
// Rows with data-round-go are heard by js/app.js.

import { HOLE_COUNT, selectRounds, usableRounds, coursesWithHoles, missingHoleScores } from './prince.js?v=20261225-11';
import { DEFAULT_ROUNDS, holeForm, holeInsights, holeTone } from './hole-form.js?v=20261225-11';
import { ballsText } from './lost-balls.js?v=20261225-11';

const $ = (id) => document.getElementById(id);
const COUNTS = [5, 10, 20, 0]; // 0: all of them
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
/** Against par: 'E', '+1.2' or '−0.3'. */
const signed = (n, digits = 1) => {
  const text = Math.abs(n).toFixed(digits);
  return Number(text) === 0 ? 'E' : (n > 0 ? '+' : '−') + text;
};
const NAMES = { '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double' };
const named = (v) => NAMES[v] || signed(v, 0);

const state = { mode: 'latest', count: DEFAULT_ROUNDS, courseId: '', holes: [1, 10] };
let ctx = null;

const chosen = () => selectRounds(ctx.rounds, { mode: state.mode, count: state.count || Infinity, courseId: state.courseId });
const box = (n, label, sub = '') => `<div class="statbox"><div class="n">${n}</div><div class="l">${label}</div>${sub ? `<div class="l sub">${sub}</div>` : ''}</div>`;

function controlsHTML() {
  const e = ctx.esc;
  const course = state.mode === 'course'
    ? `<label class="prince-count" for="hfCourse"><span>Course</span><select id="hfCourse" class="field">${coursesWithHoles(ctx.rounds)
        .map((c) => `<option value="${e(c.id)}"${c.id === state.courseId ? ' selected' : ''}>${e(c.name)} (${c.rounds})</option>`)
        .join('')}</select></label>`
    : '';
  const counts = COUNTS.map((n) => `<button type="button" class="chip${n === state.count ? ' on' : ''}" aria-pressed="${n === state.count}" data-hf-count="${n}">${n ? `Last ${n}` : 'All'}</button>`).join('');
  return `${course}<div class="chips" role="group" aria-label="How many rounds">${counts}</div>`;
}

/** The 18 holes as on a card, a nine to a row: tap two to compare them. */
function tilesHTML(holes, usual) {
  const tile = (h) => {
    const on = state.holes.includes(h.hole);
    return `<button type="button" class="hf-tile" data-tone="${holeTone(h.average, usual)}" data-hf-hole="${h.hole}" aria-pressed="${on}" aria-label="Hole ${h.hole}, average ${signed(h.average)} against par" title="Hole ${h.hole}: ${signed(h.average)} against par"><small>${h.hole}</small><b>${signed(h.average)}</b></button>`;
  };
  const nine = (label, from) => `<div class="hf-nine"><h3>${label}</h3><div class="hf-tiles">${holes.slice(from, from + 9).map(tile).join('')}</div></div>`;
  return `${nine('Front nine', 0)}${nine('Back nine', 9)}
    <div class="hf-legend" aria-hidden="true"><span>Better than your usual ${signed(usual)}</span>${[-2, -1, 0, 1, 2].map((t) => `<i data-tone="${t}"></i>`).join('')}<span>Worse</span></div>`;
}

const RESULTS = [
  ['under', 'Birdie or better'],
  ['par', 'Par'],
  ['bogey', 'Bogey'],
  ['double', 'Double or worse'],
];

function holeHTML(h) {
  const e = ctx.esc;
  const facts = [`Best: ${named(h.best)}`, `Worst: ${named(h.worst)}`, h.putts === null ? '' : `${h.putts.toFixed(1)} putts`, h.lost ? ballsText(h.lost.balls) : ''].filter(Boolean).join(' · ');
  const courses = h.courses
    .map((c) => `<li><span><strong>${e(c.course)}</strong><small class="hint">${plural(c.rounds, 'round')}</small></span><b>${signed(c.average)}</b></li>`)
    .join('');
  const rounds = h.played
    .map((x) => {
      const more = [ctx.dateShort(x.round.date), x.par === null ? '' : `par ${x.par}, scored ${x.par + x.score}`, x.lost ? ballsText(x.lost) : ''].filter(Boolean).join(' · ');
      return `<li><button type="button" data-round-go="${e(x.round.id)}"><span><strong>${e(x.round.course || 'Unknown course')}</strong><small class="hint">${e(more)}</small></span><b>${named(x.score)}</b></button></li>`;
    })
    .join('');
  return `<section class="hf-card" aria-label="Hole ${h.hole}"><div class="hf-top"><h3>Hole ${h.hole}</h3><div><b>${signed(h.average)}</b><span class="hint">average</span></div></div>
    <div class="sp-split" aria-hidden="true">${RESULTS.map(([key]) => (h.results[key] ? `<span class="hf-${key}" style="flex-grow:${h.results[key]}"></span>` : '')).join('')}</div>
    <ul class="sp-key">${RESULTS.map(([key, name]) => `<li><i class="hf-${key}" aria-hidden="true"></i><span>${name}</span><b>${h.results[key]}</b></li>`).join('')}</ul>
    <p class="hint">${facts}</p>
    <h4>${h.courses.length > 1 ? 'By course, hardest first' : 'Course'}</h4><ul class="hf-list">${courses}</ul>
    <details class="hf-rounds"><summary>Round by round</summary><ul class="hf-list">${rounds}</ul></details></section>`;
}

function compareHTML(holes) {
  const [a, b] = state.holes.map((n) => holes[n - 1]);
  let line = 'Tap another hole to compare it with this one.';
  if (b) {
    const gap = b.average - a.average;
    const [hard, easy] = gap > 0 ? [b, a] : [a, b];
    line = Math.abs(gap) < 0.05 ? `You play holes ${a.hole} and ${b.hole} equally well.` : `Hole ${hard.hole} costs you <strong>${Math.abs(gap).toFixed(1)}</strong> more than hole ${easy.hole}, on average.`;
  }
  return `<p class="hf-line" aria-live="polite">${line}</p><div class="hf-cards">${[a, b].filter(Boolean).map(holeHTML).join('')}</div>`;
}

function insightsHTML(x) {
  const e = ctx.esc;
  const at = (h) => `${e(h.course)}${h.par ? `, par ${h.par}` : ''}: ${signed(h.average)} over ${plural(h.rounds, 'round')}`;
  const split = (parts) => `<span class="hf-split">${parts.map(([label, v]) => `<span><b>${v}</b><small>${label}</small></span>`).join('')}</span>`;
  const pars = [3, 4, 5].filter((p) => x.pars[p]).map((p) => [`Par ${p}s`, signed(x.pars[p].average)]);
  const boxes = [
    x.hardest && box(`Hole ${x.hardest.hole}`, 'your hardest hole', at(x.hardest)),
    x.easiest && box(`Hole ${x.easiest.hole}`, 'your easiest hole', at(x.easiest)),
    box(split([['Front', signed(x.front)], ['Back', signed(x.back)]]), 'front and back nine, average a hole'),
    box(split([['1–3', signed(x.start)], ['4–15', signed(x.middle)], ['16–18', signed(x.finish)]]), 'start, middle and finish, average a hole'),
    pars.length && box(split(pars), 'by par, average a hole'),
    x.afterDouble && box(signed(x.afterDouble.average), 'the hole after a double or worse', `${plural(x.afterDouble.times, 'time')}, against your usual ${signed(x.usual)}`),
  ].filter(Boolean);
  const wait = x.hardest ? '' : '<p class="hint">Your hardest and easiest holes appear once you have two rounds at the same course.</p>';
  return `<div class="hf-facts">${boxes.join('')}</div>${wait}`;
}

function missingHTML() {
  const missing = missingHoleScores(ctx.rounds);
  if (!missing.length) return '';
  const e = ctx.esc;
  return `<p class="hint">${plural(missing.length, 'round has', 'rounds have')} no hole scores, so ${missing.length === 1 ? 'it is' : 'they are'} left out. Add them to:</p>
    <div class="drilldown-list">${missing.slice(0, 3).map((r) => `<button type="button" class="round-chip" data-hf-add="${e(r.id)}">${e(ctx.dateShort(r.date))} | ${e(r.course || 'Unknown course')} | ${e(r.score)}</button>`).join('')}</div>`;
}

function draw() {
  const usable = usableRounds(ctx.rounds);
  const none = !usable.length;
  $('holesIntro').hidden = !none;
  $('holesMain').hidden = none;
  $('holesFacts').hidden = none;
  if (none) {
    $('holesIntro').innerHTML = `<h2>No hole scores yet</h2><p>See how you play each hole over your last rounds. Score a round live, or fill in Hole by hole when you add or edit an 18-hole round.</p>${missingHTML()}`;
    return;
  }
  const courses = coursesWithHoles(ctx.rounds);
  if (!courses.some((c) => c.id === state.courseId)) state.courseId = usable[usable.length - 1].courseId || courses[0]?.id || '';
  document.querySelectorAll('#holesMode [data-hf-mode]').forEach((b) => {
    const on = b.dataset.hfMode === state.mode;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  $('holesControls').innerHTML = controlsHTML();
  const rounds = chosen();
  const holes = holeForm(rounds, ctx);
  if (!holes.length) {
    $('holesResult').innerHTML = $('holesFactsBody').innerHTML = '<div class="empty">No rounds match. Choose another course.</div>';
    return;
  }
  const facts = holeInsights(rounds, ctx);
  const dates = [rounds[0], rounds[rounds.length - 1]].map((r) => ctx.dateShort(r.date));
  $('holesResult').innerHTML = `<p class="hint">Average against par over ${plural(rounds.length, 'round')}, ${rounds.length > 1 ? `${ctx.esc(dates[0])} to ${ctx.esc(dates[1])}` : ctx.esc(dates[0])}. Tap two holes to compare them.</p>
    ${tilesHTML(holes, facts.usual)}${compareHTML(holes)}${missingHTML()}`;
  $('holesFactsBody').innerHTML = insightsHTML(facts);
}

export function renderHoles(context) {
  ctx = context;
  draw();
}

/** Tapping a hole that is on takes it off (one always stays); a third hole takes the place of the first one chosen. */
export function pickHole(holes, n) {
  if (holes.includes(n)) return holes.length > 1 ? holes.filter((h) => h !== n) : holes;
  return [...holes, n].slice(-2);
}

export function initHoles(onAddHoles) {
  /** A redraw replaces the control that was used, so the focus is put back on it. */
  const redraw = (selector) => {
    draw();
    $('holes').querySelector(selector)?.focus({ preventScroll: true });
  };
  $('holes').addEventListener('click', (evt) => {
    if (!ctx) return;
    const hit = (name) => evt.target.closest(`[data-hf-${name}]`);
    let el;
    if ((el = hit('mode'))) {
      state.mode = el.dataset.hfMode;
      redraw(`[data-hf-mode="${state.mode}"]`);
    } else if ((el = hit('count'))) {
      state.count = Number(el.dataset.hfCount);
      redraw(`[data-hf-count="${state.count}"]`);
    } else if ((el = hit('hole'))) {
      const n = Number(el.dataset.hfHole);
      if (n >= 1 && n <= HOLE_COUNT) state.holes = pickHole(state.holes, n);
      redraw(`[data-hf-hole="${n}"]`);
    } else if ((el = hit('add'))) onAddHoles(el.dataset.hfAdd);
  });
  $('holes').addEventListener('change', (evt) => {
    if (!ctx || evt.target.id !== 'hfCourse') return;
    state.courseId = evt.target.value;
    redraw('#hfCourse');
  });
}
