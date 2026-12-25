// A course's scorecard (par and stroke index of each hole): the table and the form that edits it. The data lives
// on the shared venue document as `card`; the checks on it are in js/courses.js.

import { greensHit, hasFairway } from './hole-stats.js?v=20261225-11';
import { markHTML } from './marks.js?v=20261225-11';
import { HOLE_PARS, validHolePars, validStrokeIndex } from './courses.js?v=20261225-11';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const sum = (a) => a.reduce((s, v) => s + v, 0);
const signed = (n) => (n > 0 ? '+' + n : String(n));

/**
 * The scorecard as a table, nine holes to a block. `card` may be null when only a round's holes are known.
 * `vsPar` (a round's 18 numbers against par) adds the score row: as strokes when they agree with `total`,
 * otherwise as against par. `putts`, `fairways` (js/hole-stats.js) and `lost` (balls lost) add their rows, and greens when both the scores
 * and the putts are known.
 */
export function scorecardTable(card, { vsPar = null, total = null, putts = null, fairways = null, lost = null } = {}) {
  const known = vsPar || putts || fairways || lost;
  const count = card ? card.pars.length : known ? known.length : 0;
  if (!count) return '';
  const round = vsPar && vsPar.length === count ? vsPar : null;
  const gross = round && card && sum(card.pars) + sum(round) === Number(total) ? round.map((v, i) => card.pars[i] + v) : null;
  const fits = (a) => (a && a.length === count ? a : null);
  const greens = fits(putts) && round ? greensHit(round, putts) : null;
  const drives = fits(fairways);
  const blank = (v) => v ?? '–';
  const tally = (values, hit) => (values.some((v) => v !== null) ? values.filter((v) => v === hit).length : '');
  const blocks = [];
  for (let from = 0; from < count; from += 9) {
    const pick = (a) => a.slice(from, from + 9);
    const row = (label, values, end = '', cls = '', show = esc) =>
      `<tr class="${cls}"><th scope="row">${label}</th>${values.map((v, i) => `<td>${show(v, from + i)}</td>`).join('')}<td class="sc-sum">${esc(end)}</td></tr>`;
    const rows = [row('Hole', pick(Array.from({ length: count }, (_, i) => i + 1)), count > 9 ? (from ? 'In' : 'Out') : 'Total', 'sc-holes')];
    if (card) rows.push(row('Par', pick(card.pars), sum(pick(card.pars))));
    if (card && card.strokeIndex) rows.push(row('Stroke', pick(card.strokeIndex)));
    if (gross) rows.push(row('Score', pick(gross), sum(pick(gross)), 'sc-score', (v, i) => markHTML(v, card.pars[i])));
    else if (round) rows.push(row('To par', pick(round).map(signed), signed(sum(pick(round))), 'sc-score'));
    if (fits(putts)) rows.push(row('Putts', pick(putts).map(blank), sum(pick(putts).filter((v) => v !== null))));
    if (drives) {
      const shown = drives.map((v, i) => (hasFairway(card && card.pars, i) ? v : null));
      rows.push(row('Fairway', pick(shown).map((v) => (v ? v[0].toUpperCase() : '–')), tally(pick(shown), 'centre')));
    }
    if (greens) rows.push(row('Green', pick(greens).map((v) => (v === null ? '–' : v ? '✓' : '·')), tally(pick(greens), true)));
    if (fits(lost)) rows.push(row('Lost', pick(lost).map((v) => v || '·'), sum(pick(lost))));
    blocks.push(`<div class="sc-scroll"><table class="sc-table"><tbody>${rows.join('')}</tbody></table></div>`);
  }
  return `<div class="scorecard">${blocks.join('')}</div>`;
}

/**
 * Inputs for each hole's par and stroke index. `lockPars` is for someone who may only add the missing stroke
 * indexes. The caller owns the <form>; this is what goes inside it.
 */
export function scorecardFields(card, { lockPars = false } = {}) {
  const count = card ? card.pars.length : 18;
  const cells = Array.from({ length: count }, (_, i) => {
    const par = card ? card.pars[i] : '';
    const si = card && card.strokeIndex ? card.strokeIndex[i] : '';
    return `<fieldset class="sc-cell"><legend>Hole ${i + 1}</legend>
      <label>Par<input name="par${i}" type="number" min="${HOLE_PARS[0]}" max="${HOLE_PARS[HOLE_PARS.length - 1]}" inputmode="numeric" value="${esc(par)}"${lockPars ? ' readonly' : ''}></label>
      <label>Stroke<input name="si${i}" type="number" min="1" max="18" inputmode="numeric" value="${esc(si)}"></label></fieldset>`;
  }).join('');
  return `<div class="hole-grid">${cells}</div>`;
}

/** Reads scorecardFields back: { card: { pars, strokeIndex? } } or { error }. */
export function readScorecard(form) {
  const values = (prefix) => {
    const out = [];
    for (let i = 0; form.elements[prefix + i]; i++) out.push(form.elements[prefix + i].value.trim());
    return out;
  };
  const pars = values('par').map((v) => (v === '' ? null : Number(v)));
  if (!validHolePars(pars)) return { error: 'Enter a par from 3 to 6 for every hole.' };
  const typed = values('si');
  if (typed.every((v) => v === '')) return { card: { pars } };
  const strokeIndex = typed.map((v) => (v === '' ? null : Number(v)));
  if (!validStrokeIndex(strokeIndex, pars.length)) {
    return { error: 'Stroke: give every hole its own number from 1 to 18, or leave all of them empty.' };
  }
  return { card: { pars, strokeIndex } };
}
