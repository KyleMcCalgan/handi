// How the game on a scorecard is shown: the line on the hole screen, the dots for handicap shots, the buttons for the
// wolf and for bingo bango bongo, and the Game panel of the card, the live round and the finish page. The sums are in
// js/formats.js, whose texts hold the players' names: everything that comes out of it is escaped here.
// js/live-view.js hears the buttons: data-live-card, data-live-go, data-live-game, data-live-wolf, data-live-bingo.

import { standing, gaps, gameNames, fullNames, shotsOn, wolfOn, formatOf } from './formats.js?v=20261225-14';
import { holeNumber } from './live.js?v=20261225-14';
import { avatar } from './live-start.js?v=20261225-14';
import { listed, rulesButton } from './format-picker.js?v=20261225-14';
import { lastHoleHTML } from './game-helper-view.js?v=20261225-14';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** The name of the game on a card, or ''. */
export const gameName = (card) => formatOf(card.format?.type)?.name || '';
/** The card as it is judged at the end of a round: the hole on screen is no longer being played. */
const ended = (card) => ({ ...card, status: 'finished' });

/* ------------------------------------------------------- the hole screen */

const WANTS = { score: 'a score', par: 'the par', index: 'the stroke index', wolf: 'a pick', bingo: 'the points' };

/** What the line under the hole strip says. */
export function lineHTML(card) {
  const now = standing(card);
  return now ? `<strong>${esc(now.name)}</strong> <span>${esc(now.result || now.headline)}</span>` : '';
}

/** The hole that holds the game up, as a line that opens it. Not for the hole on screen, or one in `told`. */
export function waitingHTML(card, i, told = []) {
  const wait = standing(card)?.waiting;
  if (!wait || wait.hole === i || (wait.needs === 'score' && told.includes(wait.hole))) return '';
  const n = holeNumber(card, wait.hole);
  return `<button type="button" class="link-btn gm-wait" data-live-go="${n}">${esc(gameName(card))} needs ${WANTS[wait.needs]} on hole ${n}</button>`;
}

/** A dot for each shot a player gets on this hole, and a ring for one given back. */
export function dotsHTML(card, p, i) {
  const n = card.format?.shots ? shotsOn(card, p, i) : 0;
  if (!n) return '';
  const many = Math.abs(n);
  return `${`<i class="${n < 0 ? 'back' : ''}" aria-hidden="true"></i>`.repeat(many)}<span class="rs-hidden">${n < 0 ? 'gives back ' : ''}${many} ${many === 1 ? 'shot' : 'shots'}</span>`;
}

/** Do the shots of this game wait for stroke indexes the card does not have? */
export const needsIndex = (card) => Boolean(card.format?.shots) && card.strokeIndex.some((v, i) => v === null && card.players.some((_, p) => shotsOn(card, p, i) === null));

/** Who the wolf plays with on hole `i`. */
export function wolfHTML(card, i) {
  if (card.format?.type !== 'wolf') return '';
  const wolf = wolfOn(card, i);
  const pick = card.format.marks[i];
  const names = gameNames(card);
  const full = fullNames(card);
  const button = (value, name, label) => `<button type="button" class="${pick === value ? 'on' : ''}" aria-pressed="${pick === value}" data-live-wolf="${value}" aria-label="${esc(label)}">${esc(name)}</button>`;
  const partners = names.map((name, p) => (p === wolf ? '' : button(String(p), name, `${full[p]} is the partner`))).join('');
  return `<section class="gm-marks gm-wolf" role="group" aria-label="The wolf’s pick"><div class="gm-ask">${avatar(card.players[wolf].name, wolf)}<span><strong>${esc(names[wolf])}</strong> is the wolf</span>${button('x', 'Alone', 'The wolf plays alone')}</div><div class="gm-picks">${partners}</div></section>`;
}

const POINTS = ['First on the green', 'Nearest the pin', 'First in the hole'];

/** As few letters of each name as tell the players apart. */
function letters(names) {
  const low = names.map((x) => [...x.toLowerCase()]);
  return names.map((name, p) => {
    const n = [1, 2, 3].find((k) => low.every((x, q) => q === p || x.slice(0, k).join('') !== low[p].slice(0, k).join('')));
    return n ? [...name].slice(0, n).join('').trim() : `${[...name][0]}${p + 1}`;
  });
}

/** The three points of bingo bango bongo on hole `i`. */
export function bingoHTML(card, i) {
  if (card.format?.type !== 'bingo') return '';
  const mark = card.format.marks[i] || '---';
  const names = fullNames(card);
  const short = letters(card.players.map((x) => x.name));
  const rows = POINTS.map((what, k) => {
    const buttons = card.players.map((_, p) => {
      const on = mark[k] === String(p);
      return `<button type="button" class="${on ? 'on' : ''}" aria-pressed="${on}" data-live-bingo="${k}" data-player="${p}" aria-label="${esc(names[p])}"><span class="lv-avatar p${p}" aria-hidden="true">${esc(short[p])}</span></button>`;
    });
    return `<div class="gm-point${mark[k] === '-' ? '' : ' given'}" role="group" aria-label="${what}"><span>${what}</span><div>${buttons.join('')}</div></div>`;
  });
  return `<section class="gm-marks gm-bingo">${rows.join('')}</section>`;
}

/** A hole's mark after a tap. A second tap on the same button takes it off again. */
export const wolfMark = (card, i, value) => (card.format.marks[i] === value ? '' : value);
export function bingoMark(card, i, k, p) {
  const mark = [...(card.format.marks[i] || '---')];
  mark[k] = mark[k] === String(p) ? '-' : String(p);
  return mark.join('') === '---' ? '' : mark.join('');
}

/* -------------------------------------------------------- the Game panel */

const LACKS = { score: 'Score missing', par: 'Par missing', index: 'Stroke index missing', wolf: 'The wolf’s pick is missing', bingo: 'Points missing' };

/** What the game still needs, a line for each kind. With `tap`, the holes open. */
function missingHTML(card, now, tap) {
  const holes = new Map();
  if (now.waiting?.needs === 'score') holes.set('score', [now.waiting.hole]);
  for (const { hole, needs } of gaps(card)) holes.set(needs, [...(holes.get(needs) || []), hole]);
  const name = (i) => (tap ? `<button type="button" class="link-btn" data-live-go="${holeNumber(card, i)}">${holeNumber(card, i)}</button>` : holeNumber(card, i));
  return [...holes].map(([needs, list]) => `<p class="lv-missing">${LACKS[needs]} on ${list.map(name).join(', ')}</p>`).join('');
}

const partsHTML = (now) => (now.parts.length ? `<ul class="gm-parts">${now.parts.map((x) => `<li><span>${esc(x.name)}</span><b>${esc(x.text)}</b></li>`).join('')}</ul>` : '');

let holesOpen = false; // the list of holes stays open while the page is drawn again
document.addEventListener('toggle', (evt) => evt.target.matches?.('.gm-holes') && (holesOpen = evt.target.open), true);

/** A row for each hole that counts: who won it, or everybody's points. */
function holesHTML(card, now) {
  const counted = now.holes.map((x, i) => x && { ...x, i }).filter(Boolean);
  if (!counted.length) return '';
  const points = counted.some((x) => x.points);
  const row = (x) => {
    const n = `<th scope="row">${holeNumber(card, x.i)}</th>`;
    if (!x.points) return `<tr>${n}<td${points ? ` colspan="${card.players.length}"` : ''}>${esc(x.text)}</td></tr>`;
    return `<tr${x.text ? ' class="with"' : ''}>${n}${x.points.map((v, p) => `<td class="${x.winners.includes(p) ? 'won' : ''}"><b>${esc(v)}</b></td>`).join('')}</tr>${x.text ? `<tr class="gm-note"><td></td><td colspan="${x.points.length}">${esc(x.text)}</td></tr>` : ''}`;
  };
  const names = fullNames(card);
  const head = points ? `<thead><tr><th scope="col">Hole</th>${card.players.map((x, p) => `<th scope="col">${avatar(x.name, p)}<span class="rs-hidden">${esc(names[p])}</span></th>`).join('')}</tr></thead>` : '';
  return `<details class="fold gm-holes"${holesOpen ? ' open' : ''}><summary>Hole by hole</summary><table class="${points ? 'points' : ''}">${head}<tbody>${counted.map(row).join('')}</tbody></table></details>`;
}

/**
 * The whole game: how it stands, its parts, everybody's score and the holes. '' for a card without one. `edit` is for
 * whoever scores the round: the game can be changed, and the holes that need something open.
 */
export function gameHTML(card, { edit = false } = {}) {
  const now = standing(card);
  if (!now) return '';
  const said = now.result || now.headline;
  const names = fullNames(card);
  const rows = now.rows.map((x) => `<li class="${x.lead ? 'lead' : ''}"><span class="gm-who">${x.players.map((p) => avatar(card.players[p].name, p)).join('')}<span><strong>${esc(listed(x.players.map((p) => names[p])))}</strong>${x.detail ? `<small>${esc(x.detail)}</small>` : ''}</span></span><b>${esc(x.score)}</b></li>`);
  return `<section class="gm-panel" aria-label="Game"><div class="gm-top"><h3>${esc(now.name)}</h3>${rulesButton(now.type, now.name)}${edit ? '<button type="button" class="link-btn" data-live-game>Change</button>' : ''}</div>
    ${said ? `<p class="gm-said">${esc(said)}</p>` : ''}${missingHTML(card, now, edit)}${partsHTML(now)}${!edit && card.status === 'playing' ? lastHoleHTML(card) : ''}${rows.length ? `<ul class="gm-rows">${rows.join('')}</ul>` : ''}${holesHTML(card, now)}</section>`;
}

/** The result above the players on the finish page, with what is missing. */
export function resultHTML(card) {
  const now = standing(ended(card));
  if (!now) return '';
  const said = now.result || now.headline;
  return `<section class="rv-card gm-result" aria-label="Game"><span>${esc(now.name)}</span>${said ? `<strong>${esc(said)}</strong>` : ''}${partsHTML(now)}${missingHTML(ended(card), now, true)}</section>`;
}
