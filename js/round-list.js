// A round as a scorecard line: date, course and tees, the score in a box, and what it counts as.
// Used for "Recent rounds" on Home and for the whole history on Rounds.
//
// ctx: { ratingMode, value(round) -> number | null, signed(n), dateShort(d), esc(s) }

import { MONTHS } from './stats.js?v=20261212-13';

const SET_NAMES = { men: "Men's", women: "Women's" };

export function roundRow(r, ctx, { notes = true } = {}) {
  const e = ctx.esc;
  const [year, month, day] = r.date.split('-');
  const value = ctx.value(r);
  const tees = [
    r.tee,
    r.holes === 9 ? '9 holes' : '',
    ctx.ratingMode && Number.isFinite(r.rating) ? `${SET_NAMES[r.ratingSet] || ''} ${r.rating} / ${r.slope}` : '',
  ].filter(Boolean);
  const counts = Number.isFinite(value)
    ? `<strong>${ctx.signed(value)}</strong><span>${ctx.ratingMode ? 'differential' : 'over par'}</span>`
    : r.holes === 9
      ? '<span>9 holes</span>'
      : `<button type="button" class="btn small" data-rate="${e(r.id)}">Rate<span class="wide-only"> this tee</span></button>`;
  const pill = `<span class="pill ${r.qualifying ? '' : 'no'}">${r.holes === 9 ? 'Not counted (9 holes)' : r.qualifying ? 'Qualifying' : 'Non-qualifying'}</span>`;
  return `<article class="round-row" data-round="${e(r.id)}">
    <div class="rr-date" title="${e(ctx.dateShort(r.date))}"><strong>${Number(day)} ${MONTHS[Number(month) - 1] || ''}</strong><span>${e(year)}</span></div>
    <div class="rr-main"><strong class="rr-course">${e(r.course || 'Unknown course')}</strong><span class="hint">${e(tees.join(' · '))}</span>
      <span class="rr-tags">${pill}${notes && r.notes ? `<span class="rr-note" title="${e(r.notes)}">${e(r.notes)}</span>` : ''}</span></div>
    <div class="rr-score"><b>${e(r.score)}</b><span>par ${e(r.par)}</span></div>
    <div class="rr-value">${counts}</div>
    <button type="button" class="btn small rr-edit" data-edit="${e(r.id)}" aria-label="Edit round of ${e(ctx.dateShort(r.date))}">Edit</button>
  </article>`;
}

export const roundList = (rounds, ctx, options) => rounds.map((r) => roundRow(r, ctx, options)).join('');
