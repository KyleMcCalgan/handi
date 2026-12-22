// The Scorecards page (your live rounds, newest first), one scorecard on a page of its own, and the full card, which
// the live round shows too. app.js passes in what it owns through `initScorecards(host)`:
//   cards()        your cards (js/scorecards-firebase.js), or null while they load
//   hasRound(id)   is there a round of yours from this card
//   status()       'online' | 'offline' | 'syncing'
//   esc, signed, dateShort
// Its buttons (data-live-continue, data-live-correct, data-card-delete, data-round-go) are heard by js/app.js.

import { totals, holeNumber, lastHolePlayed, roundIdFor } from './live.js?v=20261222-14';
import { greensHit } from './hole-stats.js?v=20261222-14';

const SHOWS = [['strokes', 'Strokes'], ['putts', 'Putts'], ['fairways', 'Fairways']];
let host = null;
let openId = '';
let show = 'strokes';

const range = (from, to) => Array.from({ length: to - from }, (_, i) => from + i);

/** Strokes, putts or fairways: what the full card shows. */
export const showSwitch = (card, chosen) =>
  card.extras
    ? `<div class="rs-seg card-show" role="group" aria-label="What the card shows">${SHOWS.map(([key, name]) => `<button type="button" class="${key === chosen ? 'on' : ''}" aria-pressed="${key === chosen}" data-card-shows="${key}">${name}</button>`).join('')}</div>`
    : '';

/**
 * The whole card, twice: all the holes in one row for a wide screen, and a table per nine for a phone held upright
 * (css shows one of them). With `tap`, a hole's cells carry data-live-hole and go to it.
 */
export function cardTable(card, { esc, signed, chosen = 'strokes', tap = false }) {
  const nines = card.holes === 18 ? [range(0, 9), range(9, 18)] : [range(0, 9)];
  const ends = card.holes === 18 ? ['Out', 'In'] : ['Total'];
  const cell = (player, i) => {
    const v = player[chosen][i];
    if (chosen === 'fairways') return card.pars[i] === 3 ? '' : v === null ? '–' : v[0].toUpperCase();
    return v === null ? '–' : v;
  };
  const value = (p, holes) => {
    const t = totals(card, p, holes);
    if (chosen === 'fairways') return t.fairways;
    if (chosen === 'putts') return t.putts;
    return t.holes ? t.strokes : '';
  };
  const known = (list) => (list.some((v) => v !== null) ? list.reduce((s, v) => s + (v ?? 0), 0) : '');

  const table = (groups, labels, total) => {
    const row = (label, at, end, last, cls = '') =>
      `<tr class="${cls}"><th scope="row">${label}</th>${groups.map((holes, g) => holes.map((i) => `<td${tap ? ` data-live-hole="${i}"` : ''}>${at(i)}</td>`).join('') + `<td class="sc-sum">${end(holes, g)}</td>`).join('')}${total ? `<td class="sc-sum sc-total">${last}</td>` : ''}</tr>`;
    const number = (i) => (tap ? `<button type="button" aria-label="Go to hole ${holeNumber(card, i)}">${holeNumber(card, i)}</button>` : holeNumber(card, i));
    const all = groups.flat();
    const rows = [
      row('Hole', number, (_, g) => labels[g], 'Total', 'sc-holes'),
      row('Par', (i) => card.pars[i] ?? '–', (holes) => known(holes.map((i) => card.pars[i])), known(all.map((i) => card.pars[i]))),
    ];
    if (card.strokeIndex.some((v) => v !== null)) rows.push(row('Stroke', (i) => card.strokeIndex[i] ?? '–', () => '', '', 'sc-index'));
    card.players.forEach((x, p) => rows.push(row(esc(x.name), (i) => cell(x, i), (holes) => value(p, holes), value(p, all), 'sc-score')));
    return `<div class="sc-scroll"><table class="sc-table"><tbody>${rows.join('')}</tbody></table></div>`;
  };
  const sums = card.players.map((x, p) => {
    const t = totals(card, p);
    const greens = card.holes === 18 && card.pars.every((v) => v !== null) && x.strokes.every((v) => v !== null) ? greensHit(x.strokes.map((v, i) => v - card.pars[i]), x.putts).filter((v) => v !== null) : [];
    const main = t.holes ? `${t.strokes}${t.toPar === null ? '' : ` (${t.toPar === 0 ? 'level' : signed(t.toPar)})`}` : 'No score yet';
    const more = [t.holes && t.holes < card.holes ? `after ${t.holes} ${t.holes === 1 ? 'hole' : 'holes'}` : '', x.putts.some((v) => v !== null) ? `${t.putts} putts` : '', greens.length ? `${greens.filter(Boolean).length} of ${greens.length} greens` : ''].filter(Boolean);
    return `<li><strong>${esc(x.name)}</strong><span class="hint">${esc([x.teeName, ...more].join(' · '))}</span><b>${main}</b></li>`;
  });
  return `<div class="full-card"><div class="card-wide">${table(nines, ends, card.holes === 18)}</div>
    <div class="card-tall scorecard">${nines.map((holes, g) => table([holes], [ends[g]], false)).join('')}</div>
    <ul class="card-sums">${sums.join('')}</ul></div>`;
}

/* ----------------------------------------------------------------- pages */

const stateText = (card) => (card.status === 'playing' ? (lastHolePlayed(card) ? `In progress · after hole ${lastHolePlayed(card)}` : 'In progress') : '');
const waitingPill = (card) => (card.waiting && host.status() !== 'online' ? '<span class="pill wait">Waiting to sync</span>' : '');

function listHTML(cards) {
  const e = host.esc;
  if (!cards) return '<div class="panel stack"><p class="hint">Loading your scorecards…</p></div>';
  const start = '<button type="button" class="btn primary" data-live-new>Score it live</button>';
  if (!cards.length) return `<div class="panel stack welcome"><h2>No scorecards yet</h2><p>Score a round live, for up to four players, and its card is kept here.</p>${start}</div>`;
  const rows = cards.map((c) => {
    const pills = [c.status === 'playing' ? `<span class="pill">${e(stateText(c))}</span>` : '', waitingPill(c)].filter(Boolean).join('');
    return `<button type="button" class="rs-row" data-scorecard="${e(c.id)}"><span><strong>${e(c.courseName)}</strong><span class="hint">${e(host.dateShort(c.date))} · ${c.holes} holes · ${e(c.players.map((x) => x.name).join(', '))}</span>${pills ? `<span class="rr-tags">${pills}</span>` : ''}</span><span aria-hidden="true">›</span></button>`;
  });
  return `<div class="rounds-bar"><div class="hint">${cards.length} ${cards.length === 1 ? 'scorecard' : 'scorecards'}</div>${start}</div><div class="card-list">${rows.join('')}</div>`;
}

function cardHTML(card) {
  const e = host.esc;
  const back = '<div class="rd-bar"><button type="button" class="link-btn back-link" data-view="scorecards">‹ Scorecards</button>';
  if (!card) return `${back}</div><div class="panel stack welcome"><h2>Scorecard not found</h2><p>It may have been deleted.</p></div>`;
  const playing = card.status === 'playing';
  const actions = [
    host.hasRound(card.id) ? `<button type="button" class="btn" data-round-go="${e(roundIdFor(card.id))}">My round</button>` : '',
    playing ? `<button type="button" class="btn primary" data-live-continue="${e(card.id)}">Continue round</button>` : `<button type="button" class="btn" data-live-correct="${e(card.id)}">Correct scores</button>`,
  ];
  return `<div class="rd">${back}<div class="rd-actions">${actions.join('')}</div></div>
    <section class="panel"><h2 class="rd-course">${e(card.courseName)}</h2>
      <div class="hint">${e([host.dateShort(card.date), card.holes === 9 ? (card.first === 10 ? 'back nine' : '9 holes') : '18 holes', stateText(card)].filter(Boolean).join(' · '))}</div>${waitingPill(card)}
      ${showSwitch(card, show)}${cardTable(card, { ...host, chosen: card.extras ? show : 'strokes' })}</section>
    <div class="rd-danger"><button type="button" class="btn danger" data-card-delete="${e(card.id)}">Delete scorecard</button></div></div>`;
}

export function initScorecards(callbacks) {
  host = callbacks;
  document.getElementById('scorecards').addEventListener('click', (evt) => {
    const el = evt.target.closest('[data-card-shows]');
    if (!el) return;
    show = el.dataset.cardShows;
    renderScorecards();
  });
}

/** Shows the list, or one card when `id` is given. */
export function showScorecards(id = '') {
  if (id !== openId) show = 'strokes';
  openId = id;
  renderScorecards();
}

export function renderScorecards() {
  if (!host) return;
  const cards = host.cards();
  document.getElementById('scorecardsBody').innerHTML = openId && cards ? cardHTML(cards.find((c) => c.id === openId)) : listHTML(cards);
}
