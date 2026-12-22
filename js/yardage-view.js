// The Yardage book page: your clubs with how far each carries at 50%, 75% and a full swing, "What do I hit?" for a
// distance, and the gaps between clubs.
//
// The sums are in js/yardage.js. app.js passes in what it owns through `renderYardage(ctx)`:
//   clubs     the player's clubs (distances in metres), or null while they load
//   failed    true when the clubs could not be loaded
//   unit      'm' | 'yd'
//   esc
// and through `initYardage(host)`:
//   save({ set, remove })   write the clubs that changed
//   setUnit(unit)
//
// Clubs are edited as one form, so a whole bag can be filled in and saved at once. What is typed lives in `draft`
// until Save, and data arriving from another device never redraws the form underneath it.

import {
  SWINGS, CLUB_NAMES, STARTER_SET, MAX_CLUBS, RULES_CLUBS, MAX_NAME, MAX_NOTES, MAX_DISTANCE, WINDS, fromMetres,
  toMetres, sortClubs, readClubs, clubChanges, fullGaps, playsLike, shotsFor,
} from './yardage.js?v=20261222-2';

const $ = (id) => document.getElementById(id);
const UNIT_NAMES = { m: 'Metres', yd: 'Yards' };
const RISES = [20, 10, 5, 0, -5, -10, -20];
const newId = () => 'c-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);

let ctx = null;
let host = null;
let draft = null; // { unit, rows: [{ id, name, notes, half, threeQuarter, full }] } while editing
let finderUnit = ''; // the unit the finder's boxes were last filled for

const dist = (metres) => `${fromMetres(metres, ctx.unit)} ${ctx.unit}`;
const has = (club) => SWINGS.some(({ key }) => club[key] !== null);

const box = (title, value, hint = '') =>
  `<div class="statbox"><div class="n">${value}</div><div class="l">${title}</div>${hint ? `<div class="l sub">${hint}</div>` : ''}</div>`;

/* ----------------------------------------------------------------- clubs */

function tableHTML(clubs) {
  const e = ctx.esc;
  const cell = (v) => `<td class="num">${v === null ? '<span class="muted">—</span>' : fromMetres(v, ctx.unit)}</td>`;
  return `<div class="tablewrap"><table class="table yb-table">
    <thead><tr><th scope="col">Club</th>${SWINGS.map((s) => `<th scope="col">${s.label}</th>`).join('')}</tr></thead>
    <tbody>${clubs
      .map((c) => `<tr><th scope="row"><strong>${e(c.name)}</strong>${c.notes ? `<span class="hint">${e(c.notes)}</span>` : ''}</th>${SWINGS.map((s) => cell(c[s.key])).join('')}</tr>`)
      .join('')}</tbody></table></div>
    <p class="hint yb-foot">Carry in ${UNIT_NAMES[ctx.unit].toLowerCase()}.${clubs.length > RULES_CLUBS ? ` The Rules of Golf allow ${RULES_CLUBS} clubs and a putter in a round, and you have ${clubs.length} here.` : ''}</p>`;
}

function rowHTML(r) {
  const e = ctx.esc;
  const id = e(r.id);
  const who = e(r.name || 'New club');
  return `<div class="yb-row" data-yb-row="${id}">
      <div class="formfield yb-name"><label for="yb-name-${id}">Club</label><input id="yb-name-${id}" data-yb-field="name" maxlength="${MAX_NAME}" autocomplete="off" value="${e(r.name)}"></div>
      ${SWINGS.map((s) => `<div class="formfield"><label for="yb-${s.key}-${id}">${s.label}</label><input id="yb-${s.key}-${id}" data-yb-field="${s.key}" type="number" inputmode="numeric" min="1" max="${MAX_DISTANCE}" step="1" value="${e(r[s.key])}" aria-label="${who}, ${s.name.toLowerCase()}"></div>`).join('')}
      <div class="formfield yb-notes"><label for="yb-notes-${id}">Note</label><input id="yb-notes-${id}" data-yb-field="notes" maxlength="${MAX_NOTES}" autocomplete="off" placeholder="Optional" value="${e(r.notes)}"></div>
      <button type="button" class="iconbtn" data-yb-remove="${id}" aria-label="Remove ${who}">×</button>
    </div>`;
}

function renderForm() {
  const e = ctx.esc;
  const used = new Set(draft.rows.map((r) => r.name.trim().toLowerCase()));
  const full = draft.rows.length >= MAX_CLUBS;
  $('ybClubsBody').innerHTML = `<form id="ybForm" novalidate>
      <p class="hint">Carry in ${UNIT_NAMES[draft.unit].toLowerCase()}. Leave a box empty if you do not use that swing.</p>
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
  $('ybEdit').hidden = $('ybPrint').hidden = Boolean(draft);
  if (!draft) $('ybClubsBody').innerHTML = tableHTML(clubs);
}

const blankRow = (name) => ({ id: newId(), name, notes: '', half: '', threeQuarter: '', full: '' });

function startEditing(names = []) {
  const text = (v) => (v === null ? '' : String(fromMetres(v, ctx.unit)));
  draft = {
    unit: ctx.unit,
    rows: [
      ...sortClubs(ctx.clubs || []).map((c) => ({ id: c.id, name: c.name, notes: c.notes, half: text(c.half), threeQuarter: text(c.threeQuarter), full: text(c.full) })),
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
  const { clubs, error, row } = readClubs(draft.rows, draft.unit, before);
  if (error) {
    $('ybMsg').textContent = error;
    $('yb-name-' + draft.rows[row].id).focus();
    return;
  }
  const changes = clubChanges(before, clubs);
  ctx = { ...ctx, clubs }; // shown at once; the saved copy follows through renderYardage
  stopEditing();
  if (changes.set.length || changes.remove.length) host.save(changes);
}

/* --------------------------------------------------------- what do I hit? */

function fillFinder() {
  if (finderUnit === ctx.unit) return;
  const target = $('ybTarget');
  const typed = Number(target.value);
  if (finderUnit && target.value && Number.isFinite(typed)) target.value = String(fromMetres(toMetres(typed, finderUnit), ctx.unit));
  finderUnit = ctx.unit;
  $('ybTargetLabel').textContent = `Distance to target (${ctx.unit})`;
  const rise = $('ybRise').value || '0';
  $('ybRise').innerHTML = RISES.map((n) => `<option value="${n}">${n ? `${Math.abs(n)} ${ctx.unit} ${n > 0 ? 'uphill' : 'downhill'}` : 'Level'}</option>`).join('');
  $('ybRise').value = rise;
}

function away(diff) {
  const n = Math.abs(fromMetres(diff, ctx.unit));
  return n ? `${n} ${ctx.unit} ${diff < 0 ? 'short' : 'past'}` : 'On the number';
}

function renderResult() {
  const e = ctx.esc;
  const out = $('ybResult');
  const n = Number($('ybTarget').value);
  if (!$('ybTarget').value.trim()) return (out.innerHTML = '<p class="hint">Enter the distance to your target.</p>');
  if (!Number.isFinite(n) || n < 1 || n > 700) return (out.innerHTML = '<p class="hint">Enter a distance from 1 to 700.</p>');
  const metres = toMetres(n, ctx.unit);
  const plays = playsLike(metres, { wind: $('ybWind').value, rise: toMetres(Number($('ybRise').value), ctx.unit) });
  const shots = shotsFor(ctx.clubs || [], plays);
  const [best, ...others] = shots;
  if (!best) return (out.innerHTML = '<p class="hint">Add distances to your clubs first.</p>');
  const adjusted = fromMetres(plays, ctx.unit) === n ? '' : `Plays like ${dist(plays)}. `;
  const longestShot = Math.max(...shots.map((s) => s.carry));
  const shortestShot = Math.min(...shots.map((s) => s.carry));
  const reach = plays > longestShot + 5 ? 'That is further than your longest shot.' : plays < shortestShot - 5 ? 'That is shorter than your shortest swing.' : '';
  out.innerHTML = `<div class="projection"><div class="projection-label">${best.swing.name}</div><div class="big">${e(best.club.name)}</div><div class="callout">${dist(best.carry)} · ${away(best.diff)}</div>
      <p>${adjusted}${reach}${best.club.notes ? `${adjusted || reach ? '<br>' : ''}${e(best.club.notes)}` : ''}</p></div>
    ${others.length ? `<div class="section-label">Next closest</div>${others
      .slice(0, 3)
      .map((s) => `<div class="score-row"><div class="sr-main"><strong>${e(s.club.name)}</strong><span class="hint">${s.swing.name} · ${away(s.diff)}</span></div><b class="sr-value">${dist(s.carry)}</b></div>`)
      .join('')}` : ''}`;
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
  $('ybFinder').hidden = $('ybGaps').hidden = Boolean(draft) || !clubs.some(has);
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
  fillFinder();
  renderResult();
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
  finderUnit = '';
  $('ybTarget').value = '';
  $('ybWind').value = 'none';
  $('ybRise').innerHTML = '';
  ['ybIntro', 'ybResult', 'ybClubsBody', 'ybGapsBody'].forEach((id) => ($(id).innerHTML = ''));
}

// Prints only the table of clubs (see "Yardage book" in css/styles.css), to keep in the bag.
function printCard() {
  document.body.classList.add('print-yardage');
  window.addEventListener('afterprint', () => document.body.classList.remove('print-yardage'), { once: true });
  window.print();
}

export function initYardage(callbacks) {
  host = callbacks;
  $('ybWind').innerHTML = WINDS.map((w) => `<option value="${w.key}">${w.label}</option>`).join('');
  $('yardage').addEventListener('click', (evt) => {
    if (!ctx) return;
    const hit = (selector) => evt.target.closest(selector);
    let el;
    if ((el = hit('[data-yb-unit]'))) {
      if (el.dataset.ybUnit !== ctx.unit) host.setUnit(el.dataset.ybUnit);
    } else if ((el = hit('[data-yb-start]'))) startEditing(el.dataset.ybStart === 'set' ? STARTER_SET : []);
    else if (hit('#ybEdit')) startEditing();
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
    } else if (evt.target.closest('#ybFinder')) renderResult();
  });
  $('yardage').addEventListener('submit', (evt) => {
    evt.preventDefault();
    if (draft) saveClubs();
  });
}
