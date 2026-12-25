// Rounds as cards: date, course and tees, the score in a box, and what it counts as. Tap a card to open the round.
// Used for "Recent rounds" on Home and, grouped by month, for the whole history on Rounds. A friend's rounds
// use the same card.
//
// ctx: { ratingMode, value(round) -> number | null, signed(n), dateShort(d), esc(s), handicap?, waiting(id)?, badge(round)? }
// `waiting` says a round is saved on this device but not sent yet; `badge` is a short word on the round, or ''.

import { MONTHS } from './stats.js?v=20261225-15';
import { countsAs } from './hole-limit.js?v=20261225-15';

const SET_NAMES = { men: "Men's", women: "Women's" };
const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Why a round does not count, or '' when it is an ordinary counted round. */
export function notCountedLabel(r) {
  if (r.holes === 9) return '9 holes · not counted';
  if (!r.qualifying) return 'Not counted';
  return '';
}

export function roundRow(r, ctx, { notes = true, href = '' } = {}) {
  const e = ctx.esc;
  const [year, month, day] = r.date.split('-');
  const value = ctx.value(r);
  const tees = [
    r.tee,
    r.holes === 9 ? '9 holes' : '',
    ctx.ratingMode && Number.isFinite(r.rating) ? `${SET_NAMES[r.ratingSet] || ''} ${r.rating} / ${r.slope}` : '',
  ].filter(Boolean);
  const counts = Number.isFinite(value)
    ? `<strong>${ctx.signed(value)}</strong><span>${countsAs(value, r, ctx.ratingMode) || (ctx.ratingMode ? 'differential' : 'over par')}</span>`
    : r.holes === 9
      ? '<span>9 holes</span>'
      : '<span class="rr-needs">Needs a rating</span>';
  const label = notCountedLabel(r);
  const waiting = Boolean(ctx.waiting && ctx.waiting(r.id));
  const badge = ctx.badge ? ctx.badge(r) : '';
  const beat = Number.isFinite(value) && Number.isFinite(ctx.handicap) && r.qualifying && r.holes !== 9 && value <= ctx.handicap;
  const classes = ['round-row', label ? 'rr-off' : '', beat ? 'rr-good' : ''].filter(Boolean).join(' ');
  const name = `${ctx.dateShort(r.date)} at ${r.course || 'unknown course'}, ${r.score}`;
  return `<article class="${classes}" data-round="${e(r.id)}"${href ? ` data-href="${e(href)}"` : ''} tabindex="0" role="link" aria-label="${e(name)}">
    <div class="rr-date" title="${e(ctx.dateShort(r.date))}"><strong>${Number(day)} ${MONTHS[Number(month) - 1] || ''}</strong><span>${e(year)}</span></div>
    <div class="rr-main"><strong class="rr-course">${e(r.course || 'Unknown course')}</strong><span class="hint">${e(tees.join(' · '))}</span>
      ${label || waiting || badge || (notes && r.notes) ? `<span class="rr-tags">${waiting ? '<span class="pill wait">Waiting to sync</span>' : ''}${badge ? `<span class="pill">${e(badge)}</span>` : ''}${label ? `<span class="pill no">${e(label)}</span>` : ''}${notes && r.notes ? `<span class="rr-note" title="${e(r.notes)}">${e(r.notes)}</span>` : ''}</span>` : ''}</div>
    <div class="rr-score"><b>${e(r.score)}</b><span>par ${e(r.par)}</span></div>
    <div class="rr-value">${counts}</div>
    <span class="rr-chev" aria-hidden="true">›</span>
  </article>`;
}

export const roundList = (rounds, ctx, options) => rounds.map((r) => roundRow(r, ctx, options)).join('');

/** The rounds in month blocks, in the order given, each with a short heading ("March 2026 · 4 rounds"). */
export function roundGroups(rounds, ctx, options) {
  const groups = [];
  for (const r of rounds) {
    const key = r.date.slice(0, 7);
    if (!groups.length || groups[groups.length - 1].key !== key) groups.push({ key, items: [] });
    groups[groups.length - 1].items.push(r);
  }
  return groups
    .map((g) => {
      const [y, m] = g.key.split('-');
      const full = g.items.filter((r) => r.holes !== 9);
      const mean = full.length ? full.reduce((t, r) => t + (Number(r.score) - Number(r.par)), 0) / full.length : null;
      const bits = [`${g.items.length} ${g.items.length === 1 ? 'round' : 'rounds'}`];
      if (mean !== null) bits.push(`avg ${ctx.signed(Math.round(mean * 10) / 10)} vs par`);
      return `<section class="rr-group"><header class="rr-group-head"><h3>${FULL_MONTHS[Number(m) - 1] || ''} ${ctx.esc(y)}</h3><span class="hint">${bits.join(' · ')}</span></header>${roundList(g.items, ctx, options)}</section>`;
    })
    .join('');
}
