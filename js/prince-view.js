// The Prince of Wales tab of Analysis: choose which rounds to use, see the score and the hole-by-hole table.
//
// The sums are in js/prince.js. app.js passes in what it owns through `renderPrince(ctx)`:
//   rounds      every round (each 18-hole round may carry `holeScores`)
//   esc, dateShort, editRound(id, openHoles)
//
// The choices live here: Latest (the last n rounds, 4 to start with), At a course (the last n rounds at one
// course) and Pick rounds (tick any rounds you like).

import {
  DEFAULT_COUNT, HOLE_COUNT, princeOfWales, selectRounds, usableRounds, coursesWithHoles, missingHoleScores, roundToPar,
} from './prince.js?v=20261223-15';

const $ = (id) => document.getElementById(id);
const signed = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0');
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

const state = { mode: 'latest', count: DEFAULT_COUNT, courseId: '', picked: new Set() };
let ctx = null;
let controlsKey = '';

const box = (title, value, hint = '') =>
  `<div class="statbox"><div class="n">${value}</div><div class="l">${title}</div>${hint ? `<div class="l sub">${hint}</div>` : ''}</div>`;

/** What the current choices pick. */
function chosen() {
  const sel = { mode: state.mode, count: state.count, courseId: state.courseId, ids: [...state.picked] };
  return selectRounds(ctx.rounds, sel);
}

/* ------------------------------------------------------------- the choices */

function controlsHTML(usable) {
  const e = ctx.esc;
  const max = Math.max(1, usable.length);
  const count = (id, label) =>
    `<label class="prince-count" for="${id}"><span>${label}</span><input id="${id}" type="number" class="field" min="1" max="${max}" step="1" inputmode="numeric" value="${e(Math.min(state.count, max))}"></label>`;
  if (state.mode === 'latest') return count('princeCount', 'Most recent rounds') + `<span class="hint">of the ${plural(usable.length, 'round', 'rounds')} that have hole scores</span>`;
  if (state.mode === 'course') {
    const courses = coursesWithHoles(ctx.rounds);
    return `<label class="prince-count" for="princeCourse"><span>Course</span><select id="princeCourse" class="field">${courses
      .map((c) => `<option value="${e(c.id)}"${c.id === state.courseId ? ' selected' : ''}>${e(c.name)} (${c.rounds})</option>`)
      .join('')}</select></label>` + count('princeCount', 'Most recent rounds there');
  }
  return `<div class="prince-pick-head"><span class="hint">${plural(state.picked.size, 'round', 'rounds')} ticked</span>
      <span><button type="button" class="link-btn" data-prince-all>All</button> <button type="button" class="link-btn" data-prince-none>None</button></span></div>
    <div class="prince-pick">${[...usable].reverse()
      .map((r) => `<label class="prince-row"><input type="checkbox" data-prince-pick="${e(r.id)}"${state.picked.has(r.id) ? ' checked' : ''}>
        <span><strong>${e(r.course || 'Unknown course')}</strong><span class="hint"> ${e(ctx.dateShort(r.date))} · ${e(r.tee)} · ${e(r.score)} (${signed(roundToPar(r))})</span></span></label>`)
      .join('')}</div>`;
}

function renderControls(usable) {
  document.querySelectorAll('#princeMode [data-prince-mode]').forEach((b) => {
    const on = b.dataset.princeMode === state.mode;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  $('princeControls').innerHTML = controlsHTML(usable);
}

/* ------------------------------------------------------------- the result */

function tableHTML(p) {
  const e = ctx.esc;
  const head = Array.from({ length: HOLE_COUNT }, (_, i) => `<th scope="col">${i + 1}</th>`).join('');
  const rows = p.rounds
    .slice()
    .reverse()
    .map((r) => {
      const cells = r.holeScores
        .map((v, i) => `<td class="${v === p.holes[i].best ? 'pow-best' : ''}">${signed(v)}</td>`)
        .join('');
      return `<tr><th scope="row"><span class="pow-where">${e(r.course || 'Unknown course')}</span><span class="hint">${e(ctx.dateShort(r.date))}</span></th>${cells}<td class="pow-total">${signed(roundToPar(r))}</td></tr>`;
    })
    .join('');
  const best = p.holes.map((h) => `<td>${signed(h.best)}</td>`).join('');
  return `<div class="pow-scroll"><table class="pow-table"><thead><tr><th scope="col">Hole</th>${head}<th scope="col">Total</th></tr></thead>
    <tbody>${rows}</tbody>
    <tfoot><tr><th scope="row">Prince of Wales</th>${best}<td class="pow-total">${signed(p.toPar)}</td></tr></tfoot></table></div>`;
}

function resultHTML(p, mode) {
  const e = ctx.esc;
  if (!p) return `<div class="empty">${mode === 'pick' ? 'Tick at least one round.' : 'No rounds match. Choose another course.'}</div>`;
  const first = p.rounds[0];
  const gross = p.mixedPar
    ? `about ${p.score} on a par ${p.par} (the latest round's par)`
    : `${p.score} on a par ${p.par}`;
  const bestHint = `${e(p.bestRound.round.course || 'Unknown course')}, ${e(ctx.dateShort(p.bestRound.round.date))}`;
  const range = p.count === 1 ? ctx.dateShort(first.date) : `${ctx.dateShort(first.date)} to ${ctx.dateShort(p.rounds[p.count - 1].date)}`;
  return `<div class="stats-auto pow-boxes">
      ${box('Prince of Wales score', signed(p.toPar), e(gross))}
      ${box('Rounds used', p.count, e(range))}
      ${box('Best single round', signed(p.bestRound.toPar), bestHint)}
      ${box('Ahead of best round', plural(p.saved, 'stroke', 'strokes'), p.count === 1 ? 'Add more rounds to compare' : '')}
    </div>
    <div class="section-label">Best of each hole</div>
    ${tableHTML(p)}
    <p class="hint pow-note">Hole 1 is compared with hole 1 of every round, as strokes against par, so the par of the hole does not matter. Highlighted scores are the ones that count.</p>`;
}

function missingHTML(missing) {
  if (!missing.length) return '';
  const e = ctx.esc;
  const shown = missing.slice(0, 6);
  return `<div class="panel stack"><div class="panel-head"><div class="panel-title"><h2>Rounds without hole scores</h2></div></div>
    <p class="hint">${plural(missing.length, 'round has', 'rounds have')} no hole-by-hole scores, so ${missing.length === 1 ? 'it is' : 'they are'} left out. Open one and fill in the holes.</p>
    <div class="drilldown-list">${shown
      .map((r) => `<button type="button" class="round-chip" data-prince-add="${e(r.id)}">${e(ctx.dateShort(r.date))} | ${e(r.course || 'Unknown course')} | ${e(r.score)}</button>`)
      .join('')}</div>
    ${missing.length > shown.length ? `<div class="hint" style="margin-top:8px">The ${shown.length} most recent are shown.</div>` : ''}</div>`;
}

/* ------------------------------------------------------------------ entry */

function renderResult() {
  const picked = chosen();
  const p = princeOfWales(picked);
  $('princeResult').innerHTML = resultHTML(p, state.mode);
}

export function renderPrince(context) {
  ctx = context;
  const usable = usableRounds(ctx.rounds);
  const missing = missingHoleScores(ctx.rounds);
  const none = !usable.length;
  $('princeSetup').hidden = none;
  $('princeIntro').hidden = !none;
  $('princeMissing').innerHTML = missingHTML(missing);
  if (none) {
    $('princeIntro').innerHTML = ctx.rounds.length
      ? `<h2>No hole scores yet</h2><p>The Prince of Wales score takes your best score on each hole from several rounds. Add each hole's score against par when you add or edit an 18-hole round.</p>`
      : `<h2>No rounds yet</h2><p>The Prince of Wales score takes your best score on each hole from several rounds. Add a round, with its hole-by-hole scores, to see it.</p>`;
    return;
  }
  // keep the choices valid as rounds come and go
  const courses = coursesWithHoles(ctx.rounds);
  if (!courses.some((c) => c.id === state.courseId)) state.courseId = (usable[usable.length - 1].courseId || courses[0].id);
  const ids = new Set(usable.map((r) => r.id));
  state.picked = new Set([...state.picked].filter((id) => ids.has(id)));
  const key = [state.mode, usable.map((r) => r.id).join(',')].join('|');
  if (key !== controlsKey || !$('princeControls').innerHTML) {
    controlsKey = key;
    renderControls(usable);
  }
  renderResult();
}

export function initPrince(onAddHoles) {
  $('princeMode').addEventListener('click', (e) => {
    const b = e.target.closest('[data-prince-mode]');
    if (!b || !ctx) return;
    const usable = usableRounds(ctx.rounds);
    // Pick rounds starts from whatever is on screen, so it can be adjusted rather than rebuilt
    if (b.dataset.princeMode === 'pick' && state.mode !== 'pick') state.picked = new Set(chosen().map((r) => r.id));
    state.mode = b.dataset.princeMode;
    renderControls(usable);
    controlsKey = [state.mode, usable.map((r) => r.id).join(',')].join('|');
    renderResult();
  });
  const setCount = (value) => {
    const n = Math.floor(Number(value));
    if (!Number.isFinite(n) || n < 1) return;
    state.count = Math.min(n, Math.max(1, usableRounds(ctx.rounds).length));
    renderResult();
  };
  $('princeControls').addEventListener('input', (e) => {
    if (!ctx) return;
    if (e.target.id === 'princeCount') setCount(e.target.value);
    else if (e.target.dataset.princePick) {
      if (e.target.checked) state.picked.add(e.target.dataset.princePick);
      else state.picked.delete(e.target.dataset.princePick);
      $('princeControls').querySelector('.prince-pick-head .hint').textContent = plural(state.picked.size, 'round', 'rounds') + ' ticked';
      renderResult();
    }
  });
  $('princeControls').addEventListener('change', (e) => {
    if (ctx && e.target.id === 'princeCourse') {
      state.courseId = e.target.value;
      renderResult();
    }
  });
  $('princeControls').addEventListener('click', (e) => {
    if (!ctx) return;
    const all = e.target.closest('[data-prince-all]');
    const none = e.target.closest('[data-prince-none]');
    if (!all && !none) return;
    const usable = usableRounds(ctx.rounds);
    state.picked = all ? new Set(usable.map((r) => r.id)) : new Set();
    renderControls(usable);
    renderResult();
  });
  $('princeMissing').addEventListener('click', (e) => {
    const b = e.target.closest('[data-prince-add]');
    if (b) onAddHoles(b.dataset.princeAdd);
  });
}
