// The Scorecards page (your live rounds, newest first), one scorecard on a page of its own, and the full card, which
// the live round shows too. app.js passes in what it owns through `initScorecards(host)`:
//   cards()        your own cards and those you joined (they have an `entry`), or null while they load
//   joining        invites, the code box, sharing, and what you can do on a card you joined (js/join-view.js)
//   hasRound(id)   is there a round of yours from this card
//   status()       'online' | 'offline' | 'syncing'
//   esc, signed, dateShort
// Its buttons (data-live-continue, data-live-correct, data-card-delete, data-round-go) are heard by js/app.js.

import { totals, countsLost, holeNumber, lastHolePlayed, roundIdFor, roundMinutes, sectionMinutes, SECTION, durationText } from './live.js?v=20261229-1';
import { markHTML } from './marks.js?v=20261229-1';
import { ballsText } from './lost-balls.js?v=20261229-1';
import { greensHit } from './hole-stats.js?v=20261229-1';
import { partsHTML } from './pace-view.js?v=20261229-1';
import { sheetHTML, gameName } from './format-view.js?v=20261229-1';

const SHOWS = [['strokes', 'Strokes'], ['putts', 'Putts'], ['fairways', 'Fairways'], ['lost', 'Lost']];
let host = null;
let openId = '';
let show = 'strokes';
let sheet = 'game'; // or 'scores': the half of a card with a game

const range = (from, to) => Array.from({ length: to - from }, (_, i) => from + i);

/** Strokes, putts, fairways or balls lost: what the full card shows. */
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
    if (chosen === 'lost') return countsLost(player) ? player.lost[i] || '·' : '–';
    const v = player[chosen][i];
    if (chosen === 'fairways') return card.pars[i] === 3 ? '' : v === null ? '–' : v[0].toUpperCase();
    if (v === null) return '–';
    return chosen === 'strokes' ? markHTML(v, card.pars[i]) : v;
  };
  const value = (p, holes) => {
    const t = totals(card, p, holes);
    if (chosen === 'fairways') return t.fairways;
    if (chosen === 'putts') return t.putts;
    if (chosen === 'lost') return t.lost ?? '';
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
    const more = [t.holes && t.holes < card.holes ? `after ${t.holes} ${t.holes === 1 ? 'hole' : 'holes'}` : '', x.putts.some((v) => v !== null) ? `${t.putts} putts` : '', greens.length ? `${greens.filter(Boolean).length} of ${greens.length} greens` : '', t.lost === null ? '' : ballsText(t.lost)].filter(Boolean);
    return `<li><strong>${esc(x.name)}</strong><span class="hint">${esc([x.teeName, Number.isFinite(x.handicap) ? `Handicap ${x.handicap.toFixed(1)}` : '', ...more].filter(Boolean).join(' · '))}</span><b>${main}</b></li>`;
  });
  return `<div class="full-card"><div class="card-wide">${table(nines, ends, card.holes === 18)}</div>
    <div class="card-tall scorecard">${nines.map((holes, g) => table([holes], [ends[g]], false)).join('')}</div>
    <ul class="card-sums">${sums.join('')}</ul></div>`;
}

/* ----------------------------------------------------------------- pages */

const stateText = (card) => (card.status === 'playing' ? (lastHolePlayed(card) ? `In progress · after hole ${lastHolePlayed(card)}` : 'In progress') : '');
const timeText = (card) => (card.status === 'finished' && roundMinutes(card) ? `Round time ${durationText(roundMinutes(card))}` : '');
/** The time of every three holes, under the numbers they have on this card. */
const partsText = (card) => {
  const parts = card.status === 'finished' && sectionMinutes(card);
  return parts ? partsHTML(parts.map((minutes, s) => ({ name: `${holeNumber(card, s * SECTION)}–${holeNumber(card, s * SECTION + SECTION - 1)}`, minutes }))) : '';
};
const waitingPill = (card) => (card.waiting && host.status() !== 'online' ? '<span class="pill wait">Waiting to sync</span>' : '');

function listHTML(cards) {
  const e = host.esc;
  if (!cards) return '<div class="panel stack"><p class="hint">Loading your scorecards…</p></div>';
  const start = '<button type="button" class="btn primary" data-live-new>Score it live</button>';
  const top = host.joining.invitesHTML() + `<div class="panel jn-code">${host.joining.boxHTML()}</div>`;
  if (!cards.length) return `${top}<div class="panel stack welcome"><h2>No scorecards yet</h2><p>Score a round live, for up to four players, and its card is kept here.</p>${start}</div>`;
  const rows = cards.map((c) => {
    const pills = [c.status === 'playing' ? `<span class="pill">${e(stateText(c))}</span>` : '', waitingPill(c)].filter(Boolean).join('');
    return `<button type="button" class="rs-row" data-scorecard="${e(c.id)}"><span><strong>${e(c.courseName)}</strong><span class="hint">${e(host.dateShort(c.date))} · ${c.holes} holes · ${c.format ? `${e(gameName(c))} · ` : ''}${e(c.players.map((x) => x.name).join(', '))}${c.entry ? ` · scored by ${e(c.entry.ownerName)}` : ''}</span>${pills ? `<span class="rr-tags">${pills}</span>` : ''}</span><span aria-hidden="true">›</span></button>`;
  });
  return `${top}<div class="rounds-bar"><div class="hint">${cards.length} ${cards.length === 1 ? 'scorecard' : 'scorecards'}</div>${start}</div><div class="card-list">${rows.join('')}</div>`;
}

function cardHTML(card) {
  const e = host.esc;
  const back = '<div class="rd-bar"><button type="button" class="link-btn back-link" data-view="scorecards">‹ Scorecards</button>';
  if (!card) return `${back}</div><div class="panel stack welcome"><h2>This scorecard is no longer available</h2><p>Whoever scored it may have deleted it, or removed you from it. A round you added from it stays in your rounds.</p></div>`;
  const { entry } = card;
  const playing = card.status === 'playing';
  const actions = [
    host.hasRound(card.id) ? `<button type="button" class="btn" data-round-go="${e(roundIdFor(card.id))}">My round</button>` : '',
    entry ? '' : playing ? `<button type="button" class="btn primary" data-live-continue="${e(card.id)}">Continue round</button>` : `<button type="button" class="btn" data-live-correct="${e(card.id)}">Correct scores</button><button type="button" class="btn primary" data-join="picture" data-card="${e(card.id)}">Share picture</button>`,
  ];
  const foot = entry ? `<button type="button" class="btn" data-join="leave" data-card="${e(card.id)}">Remove from my scorecards</button>` : `<button type="button" class="btn danger" data-card-delete="${e(card.id)}">Delete scorecard</button>`;
  return `<div class="rd">${back}<div class="rd-actions">${actions.join('')}</div></div>${entry ? host.joining.mineHTML(card.id) : ''}
    <section class="panel"><h2 class="rd-course">${e(card.courseName)}</h2>
      <div class="hint">${e([host.dateShort(card.date), card.holes === 9 ? (card.first === 10 ? 'back nine' : '9 holes') : '18 holes', stateText(card), timeText(card), entry ? `Scored by ${entry.ownerName}` : ''].filter(Boolean).join(' · '))}</div>${waitingPill(card)}
      ${sheetHTML(card, showSwitch(card, show) + cardTable(card, { ...host, chosen: card.extras ? show : 'strokes' }), { shown: sheet })}${partsText(card)}</section>
    ${entry ? '' : `<section class="panel">${host.joining.share(card.id)}</section>`}${entry && !entry.joined ? '' : `<div class="rd-danger">${foot}</div>`}</div>`;
}

export function initScorecards(callbacks) {
  host = callbacks;
  document.getElementById('scorecards').addEventListener('click', (evt) => {
    const el = evt.target.closest('[data-card-shows], [data-card-sheet]');
    if (!el) return;
    if (el.dataset.cardSheet) sheet = el.dataset.cardSheet;
    else show = el.dataset.cardShows;
    renderScorecards();
    focusAgain(body(), el);
  });
}

const body = () => document.getElementById('scorecardsBody');
/** After a page was drawn again: the focus goes back to the same button. True when it is there. */
export function focusAgain(root, el) {
  const same = [...el.attributes].filter((a) => a.name.startsWith('data-')).map((a) => `[${a.name}=${JSON.stringify(a.value)}]`).join('');
  const again = same && root.querySelector(`button${same}`);
  again?.focus({ preventScroll: true });
  return Boolean(again);
}

/** Shows the list, or one card when `id` is given. */
export function showScorecards(id = '') {
  if (id !== openId) [show, sheet] = ['strokes', 'game'];
  openId = id;
  renderScorecards();
}

export function renderScorecards() {
  if (!host) return;
  const cards = host.cards();
  const body = document.getElementById('scorecardsBody');
  // a code being typed stays, with the keyboard
  const typed = document.getElementById('jnCode');
  const keep = typed && body.contains(typed) ? { value: typed.value, focus: document.activeElement === typed } : null;
  const theirs = openId && host.joining.card(openId);
  if (theirs && !theirs.card) body.innerHTML = '<div class="panel stack"><p class="hint">Loading the scorecard…</p></div>';
  else if (openId && cards) body.innerHTML = cardHTML(cards.find((c) => c.id === openId) || (theirs && { ...theirs.card, entry: theirs.entry }));
  else body.innerHTML = listHTML(cards);
  const again = keep && body.querySelector('#jnCode');
  if (again) {
    again.value = keep.value;
    if (keep.focus) again.focus({ preventScroll: true });
  }
}
