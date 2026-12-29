// The Yardage book page: your clubs with how far each carries at 50%, 75% and a full swing, "What do I hit?"
// (js/club-finder.js, also behind the button on Home), Calculate carry, and the gaps between clubs.
//
// The sums are in js/yardage.js. app.js passes in what it owns through `renderYardage(ctx)`:
//   clubs     the player's clubs (distances in metres), or null while they load
//   failed    true when the clubs could not be loaded
//   unit      'm' | 'yd'
//   esc
// and through `initYardage(host)`:
//   save({ set, remove })   write the clubs that changed
//   setUnit(unit)
//   open(id), close(id)     show and hide a pop-up
//   openBook()              go to this page, from the pop-up on Home
//
// Clubs are edited as one form, so a whole bag can be filled in and saved at once. What is typed lives in `draft`
// until Save, and data arriving from another device never redraws the form underneath it.

import {
  UNIT_NAMES, SWINGS, DISTANCES, MISSES, CLUB_NAMES, STARTER_SET, MAX_CLUBS, RULES_CLUBS, MAX_NAME, MAX_NOTES, MAX_DISTANCE,
  MAX_LOFT, MIN_SHOTS, MAX_SHOTS, fromMetres, toMetres, sortClubs, readClubs, clubChanges, fullGaps, carryFrom, withCarry,
} from './yardage.js?v=20261229-5';
import { createClubFinder } from './club-finder.js?v=20261229-5';

const $ = (id) => document.getElementById(id);
const newId = () => 'c-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);

let ctx = null;
let host = null;
let draft = null; // { unit, rows } while editing
let finders = []; // this page's and the pop-up's
const calc = { shots: [] }; // the shots in Calculate carry, in metres; only the answer is saved

const dist = (metres) => `${fromMetres(metres, ctx.unit)} ${ctx.unit}`;
const under = (club) => [club.miss && `Usual miss: ${MISSES[club.miss].toLowerCase()}`, club.notes].filter(Boolean).join(' · ');

const box = (title, value, hint = '') =>
  `<div class="statbox"><div class="n">${value}</div><div class="l">${title}</div>${hint ? `<div class="l sub">${hint}</div>` : ''}</div>`;

/* ----------------------------------------------------------------- clubs */

function tableHTML(clubs) {
  const e = ctx.esc;
  const cell = (v) => `<td class="num">${v ?? '<span class="muted">—</span>'}</td>`;
  return `<div class="tablewrap"><table class="table yb-table">
    <thead><tr><th scope="col">Club</th><th scope="col">Loft</th>${SWINGS.map((s) => `<th scope="col">${s.label}</th>`).join('')}<th scope="col">Total</th></tr></thead>
    <tbody>${clubs
      .map((c) => `<tr><th scope="row"><strong>${e(c.name)}</strong>${under(c) ? `<span class="hint">${e(under(c))}</span>` : ''}</th>${cell(c.loft == null ? null : `${c.loft}°`)}${DISTANCES.map((key) => cell(c[key] === null ? null : fromMetres(c[key], ctx.unit))).join('')}</tr>`)
      .join('')}</tbody></table></div>
    <p class="hint yb-foot">Carry in ${UNIT_NAMES[ctx.unit].toLowerCase()}. Total is a full swing with the roll.${clubs.length > RULES_CLUBS ? ` The Rules of Golf allow ${RULES_CLUBS} clubs and a putter in a round, and you have ${clubs.length} here.` : ''}</p>`;
}

function rowHTML(r) {
  const e = ctx.esc;
  const id = e(r.id);
  const who = e(r.name || 'New club');
  return `<div class="yb-row" data-yb-row="${id}">
      <div class="formfield yb-name"><label for="yb-name-${id}">Club</label><input id="yb-name-${id}" data-yb-field="name" maxlength="${MAX_NAME}" autocomplete="off" value="${e(r.name)}"></div>
      <div class="formfield"><label for="yb-loft-${id}">Loft (°)</label><input id="yb-loft-${id}" data-yb-field="loft" type="number" inputmode="decimal" min="0" max="${MAX_LOFT}" step="any" value="${e(r.loft)}" aria-label="${who}, loft in degrees"></div>
      ${[...SWINGS, { key: 'total', label: 'Total', name: 'Total with roll' }].map((s) => `<div class="formfield"><label for="yb-${s.key}-${id}">${s.label}</label><input id="yb-${s.key}-${id}" data-yb-field="${s.key}" type="number" inputmode="numeric" min="1" max="${MAX_DISTANCE}" step="1" value="${e(r[s.key])}" aria-label="${who}, ${s.name.toLowerCase()}"></div>`).join('')}
      <div class="formfield yb-miss"><label for="yb-miss-${id}">Usual miss</label><select id="yb-miss-${id}" data-yb-field="miss"><option value="">None</option>${Object.entries(MISSES).map(([key, label]) => `<option value="${key}"${key === r.miss ? ' selected' : ''}>${label}</option>`).join('')}</select></div>
      <div class="formfield yb-notes"><label for="yb-notes-${id}">Note</label><input id="yb-notes-${id}" data-yb-field="notes" maxlength="${MAX_NOTES}" autocomplete="off" placeholder="Optional" value="${e(r.notes)}"></div>
      <button type="button" class="iconbtn" data-yb-remove="${id}" aria-label="Remove ${who}">×</button>
    </div>`;
}

function renderForm() {
  const e = ctx.esc;
  const used = new Set(draft.rows.map((r) => r.name.trim().toLowerCase()));
  const full = draft.rows.length >= MAX_CLUBS;
  $('ybClubsBody').innerHTML = `<form id="ybForm" novalidate>
      <p class="hint">Carry in ${UNIT_NAMES[draft.unit].toLowerCase()}. Total is where a full swing stops after the roll. Leave empty anything you do not use or know.</p>
      <div class="yb-rows">${draft.rows.map(rowHTML).join('') || '<div class="empty">No clubs. Add one below.</div>'}</div>
      <div class="section-label">Add a club</div>
      ${full ? `<p class="hint">That is the most a yardage book holds.</p>` : `<div class="chips">${CLUB_NAMES.filter((n) => !used.has(n.toLowerCase()))
        .map((n) => `<button type="button" class="chip" data-yb-add="${e(n)}">${e(n)}</button>`)
        .join('')}<button type="button" class="chip" data-yb-add="">Other club</button></div>`}
      <div class="set-msg error" id="ybMsg" role="alert"></div>
      <div class="set-actions yb-actions"><button type="submit" class="btn primary">Save clubs</button><button type="button" class="btn" data-yb-cancel>Cancel</button></div>
    </form>`;
}

function renderClubs(clubs) {
  $('ybEdit').hidden = $('ybPrint').hidden = $('ybCalc').hidden = Boolean(draft);
  if (!draft) $('ybClubsBody').innerHTML = tableHTML(clubs);
}

const blankRow = (name) => ({ id: newId(), name, notes: '', miss: '', loft: '', half: '', threeQuarter: '', full: '', total: '' });

function startEditing(names = []) {
  const text = (v) => (v === null ? '' : String(fromMetres(v, ctx.unit)));
  draft = {
    unit: ctx.unit,
    rows: [
      ...sortClubs(ctx.clubs || []).map((c) => ({ id: c.id, name: c.name, notes: c.notes, miss: c.miss, loft: String(c.loft ?? ''), half: text(c.half), threeQuarter: text(c.threeQuarter), full: text(c.full), total: text(c.total) })),
      ...names.map(blankRow),
    ],
  };
  render();
  renderForm();
}

function stopEditing() {
  draft = null;
  render();
}

function addRow(name) {
  const row = blankRow(name);
  draft.rows.push(row);
  renderForm();
  $(`yb-${name ? 'half' : 'name'}-${row.id}`).focus();
}

function saveClubs() {
  const before = ctx.clubs || [];
  const { clubs, error, row, field = 'name' } = readClubs(draft.rows, draft.unit, before);
  if (error) {
    $('ybMsg').textContent = error;
    $(`yb-${field}-${draft.rows[row].id}`).focus();
    return;
  }
  const changes = clubChanges(before, clubs);
  ctx = { ...ctx, clubs }; // shown at once; the saved copy follows through renderYardage
  stopEditing();
  if (changes.set.length || changes.remove.length) host.save(changes);
}

/* ------------------------------------------------------- calculate carry */

function renderCalc() {
  const e = ctx.esc;
  const result = carryFrom(calc.shots);
  $('calcShots').innerHTML = calc.shots
    .map((m, i) => `<button type="button" class="chip${result && !result.used[i] ? ' yb-mishit' : ''}" data-calc-remove="${i}" aria-label="Remove ${dist(m)}${result && !result.used[i] ? ', left out' : ''}">${fromMetres(m, ctx.unit)} ×</button>`)
    .join('');
  $('calcSave').disabled = !result;
  const left = MIN_SHOTS - calc.shots.length;
  if (!result) return ($('calcResult').innerHTML = `<p class="hint">Add ${calc.shots.length ? `${left} more` : `at least ${MIN_SHOTS} shots`}.</p>`);
  const out = result.used.filter((u) => !u).length;
  $('calcResult').innerHTML = `<div class="projection"><div class="projection-label">${e($('calcClub').selectedOptions[0].textContent)}, ${SWINGS.find((s) => s.key === $('calcSwing').value).name.toLowerCase()}</div>
    <div class="big">${dist(result.carry)}</div><div class="callout">${dist(result.low)} to ${dist(result.high)}</div>
    <p>The average of ${calc.shots.length - out} shots.${out ? ` ${out} ${out === 1 ? 'mishit is' : 'mishits are'} left out.` : ''}</p></div>`;
}

function openCalc() {
  const e = ctx.esc;
  calc.shots = [];
  $('calcClub').innerHTML = sortClubs(ctx.clubs || []).map((c) => `<option value="${e(c.id)}">${e(c.name)}</option>`).join('');
  $('calcSwing').value = 'full';
  $('calcShotLabel').textContent = `Carry of one shot (${ctx.unit})`;
  $('calcShot').value = '';
  $('calcMsg').textContent = '';
  renderCalc();
  host.open('calcOverlay');
  $('calcShot').focus();
}

function addShot() {
  const n = Number($('calcShot').value);
  const ok = $('calcShot').value.trim() && Number.isInteger(n) && n >= 1 && n <= MAX_DISTANCE;
  const full = calc.shots.length >= MAX_SHOTS;
  $('calcMsg').textContent = full ? `That is the most shots it can take: ${MAX_SHOTS}.` : ok ? '' : `Enter a whole number from 1 to ${MAX_DISTANCE}.`;
  if (full || !ok) return;
  calc.shots.push(toMetres(n, ctx.unit));
  $('calcShot').value = '';
  $('calcShot').focus();
  renderCalc();
}

function saveCarry() {
  const result = carryFrom(calc.shots);
  const old = (ctx.clubs || []).find((c) => c.id === $('calcClub').value);
  if (!result) return;
  if (!old) return ($('calcMsg').textContent = 'That club is no longer in your yardage book.');
  const metres = toMetres(fromMetres(result.carry, ctx.unit), ctx.unit);
  const { club, error } = withCarry(old, $('calcSwing').value, metres);
  if (error) return ($('calcMsg').textContent = error);
  ctx = { ...ctx, clubs: ctx.clubs.map((c) => (c.id === club.id ? club : c)) };
  host.close('calcOverlay');
  render();
  host.save({ set: [club], remove: [] });
}

/* ------------------------------------------------------------------ gaps */

const GAP_PILLS = { big: '<span class="pill warn">Big gap</span>', small: '<span class="pill no">Very close</span>', even: '' };

function renderGaps(clubs) {
  const e = ctx.esc;
  const gaps = fullGaps(clubs);
  if (!gaps.length) return ($('ybGapsBody').innerHTML = '<div class="empty">Add a full swing distance to two clubs to see the gap between them.</div>');
  const widest = gaps.reduce((a, b) => (b.gap > a.gap ? b : a));
  const average = gaps.reduce((sum, g) => sum + g.gap, 0) / gaps.length;
  $('ybGapsBody').innerHTML = `<div class="stats-auto">
      ${box('Longest club', dist(gaps[0].from.full), e(gaps[0].from.name))}
      ${box('Average gap', dist(average), 'Between full swings')}
      ${box('Widest gap', dist(widest.gap), `${e(widest.from.name)} to ${e(widest.to.name)}`)}
    </div>
    <div class="section-label">Club by club</div>
    ${gaps.map((g) => `<div class="score-row"><div class="sr-main"><strong>${e(g.from.name)} to ${e(g.to.name)}</strong><span class="hint">${dist(g.from.full)} to ${dist(g.to.full)}</span></div>${GAP_PILLS[g.kind]}<b class="sr-value">${dist(g.gap)}</b></div>`).join('')}`;
}

/* ----------------------------------------------------------------- entry */

function render() {
  const clubs = sortClubs(ctx.clubs || []);
  const none = !clubs.length && !draft;
  $('ybUnit').innerHTML = `<div class="seg" role="group" aria-label="Units">${Object.entries(UNIT_NAMES)
    .map(([unit, name]) => `<button type="button" data-yb-unit="${unit}" class="${unit === ctx.unit ? 'on' : ''}" aria-pressed="${unit === ctx.unit}"${draft ? ' disabled' : ''}>${name}</button>`)
    .join('')}</div>`;
  $('ybIntro').hidden = !none;
  $('ybClubs').hidden = none;
  $('ybFinder').hidden = Boolean(draft) || !ctx.clubs;
  $('ybGaps').hidden = Boolean(draft) || none;
  finders.forEach((finder) => finder.refresh());
  if (none) {
    $('ybIntro').innerHTML = ctx.failed
      ? '<h2>Could not load your clubs</h2><p>Check your connection and reload the page. The rest of the app still works.</p>'
      : ctx.clubs === null
        ? '<p>Loading your clubs…</p>'
        : `<h2>Set up your yardage book</h2><p>Fill in how far you carry each club with a 50%, 75% and full swing. Then enter any distance to see which club to hit.</p>
          <div class="set-actions"><button type="button" class="btn primary" data-yb-start="set">Start with a standard set</button><button type="button" class="btn" data-yb-start="empty">Add clubs one by one</button></div>`;
    return;
  }
  renderClubs(clubs);
  if (draft) return;
  renderGaps(clubs);
}

export function renderYardage(context) {
  ctx = context;
  render();
}

/** Forgets what was typed, for the next player. */
export function resetYardage() {
  ctx = null;
  draft = null;
  calc.shots = [];
  finders.forEach((finder) => finder.reset());
  ['ybIntro', 'ybClubsBody', 'ybGapsBody', 'calcClub', 'calcShots', 'calcResult'].forEach((id) => ($(id).innerHTML = ''));
}

// Prints only the table of clubs (see "Yardage book" in css/styles.css), to keep in the bag.
function printCard() {
  document.body.classList.add('print-yardage');
  window.addEventListener('afterprint', () => document.body.classList.remove('print-yardage'), { once: true });
  window.print();
}

export function initYardage(callbacks) {
  host = callbacks;
  const source = { clubs: () => ctx?.clubs || null, unit: () => ctx?.unit || 'm' };
  finders = [
    createClubFinder($('ybFinderBody'), source),
    createClubFinder($('modalFinder'), { ...source, openBook: () => host.openBook() }),
  ];
  $('calcSwing').innerHTML = SWINGS.map((s) => `<option value="${s.key}">${s.name}</option>`).join('');
  ['calcClub', 'calcSwing'].forEach((id) =>
    $(id).addEventListener('change', () => {
      $('calcMsg').textContent = '';
      renderCalc();
    }),
  );
  $('calcForm').addEventListener('submit', (evt) => {
    evt.preventDefault();
    addShot();
  });
  $('calcSave').addEventListener('click', saveCarry);
  $('calcShots').addEventListener('click', (evt) => {
    const el = evt.target.closest('[data-calc-remove]');
    if (!el) return;
    calc.shots.splice(Number(el.dataset.calcRemove), 1);
    renderCalc();
  });
  $('yardage').addEventListener('click', (evt) => {
    if (!ctx) return;
    const hit = (selector) => evt.target.closest(selector);
    let el;
    if ((el = hit('[data-yb-unit]'))) {
      if (el.dataset.ybUnit !== ctx.unit) host.setUnit(el.dataset.ybUnit);
    } else if ((el = hit('[data-yb-start]'))) startEditing(el.dataset.ybStart === 'set' ? STARTER_SET : []);
    else if (hit('#ybEdit')) startEditing();
    else if (hit('#ybCalc')) openCalc();
    else if (hit('#ybPrint')) printCard();
    else if (hit('[data-yb-cancel]')) stopEditing();
    else if ((el = hit('[data-yb-add]'))) addRow(el.dataset.ybAdd);
    else if ((el = hit('[data-yb-remove]'))) {
      draft.rows = draft.rows.filter((r) => r.id !== el.dataset.ybRemove);
      renderForm();
    }
  });
  $('yardage').addEventListener('input', (evt) => {
    if (!ctx) return;
    const field = evt.target.dataset.ybField;
    if (field && draft) {
      const row = draft.rows.find((r) => r.id === evt.target.closest('[data-yb-row]').dataset.ybRow);
      // a number box reports half-typed text such as "1e" as empty: keep it wrong, so Save says so
      row[field] = evt.target.validity?.badInput ? 'x' : evt.target.value;
    }
  });
  $('yardage').addEventListener('submit', (evt) => {
    evt.preventDefault();
    if (draft) saveClubs();
  });
}
