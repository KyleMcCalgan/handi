// How the help for a game (js/game-helper.js) looks on the hole screen: a card above the scores for the tee, which folds to one
// line, and one under them for the last scores and for what the hole paid. The looks are in css/games.css (.gh-*).
// js/live-view.js hears data-live-helper.

import { playGame } from './formats.js?v=20261225-18';
import { gameHelp, lastResult } from './game-helper.js?v=20261225-18';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEY = 'handi-game-help'; // 'open' or 'folded', on this device

let chosen = null; // for a browser that stores nothing
const kept = () => { try { return localStorage.getItem(KEY) || chosen; } catch { return chosen; } };
/** Until somebody chooses, it is folded on a short phone: the score buttons come first. */
export const helpOpen = () => { const way = kept(); return way ? way === 'open' : (globalThis.innerHeight ?? 800) > 720 || (globalThis.innerWidth ?? 0) > 700; };
export function setHelpOpen(open) {
  chosen = open ? 'open' : 'folded';
  try { localStorage.setItem(KEY, chosen); } catch { /* no localStorage */ }
}

const lines = (list) => list.map((x) => `<p>${esc(x)}</p>`).join('');

function tableHTML(rows) {
  return `<table class="gh-table"><caption class="rs-hidden">Strokes each player needs on this hole</caption><thead><tr><td></td>${['3 pts', '2 pts', '1 pt', 'Pick up'].map((x) => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${esc(r.name)}</th>${r.strokes.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

/** Above the scores. Its height does not change while the hole is scored, so no button moves under a thumb. */
export function teeHTML(help) {
  if (!help) return '';
  const { main, lines: more, table } = help.tee;
  const open = helpOpen();
  return `<section class="gh-tee" aria-label="Help for this hole"><button type="button" data-live-helper aria-expanded="${open}" aria-controls="ghMore"><span>${esc(table && open ? 'Strokes each player needs' : main)}</span><i aria-hidden="true"></i></button><div id="ghMore" class="gh-more"${open ? '' : ' hidden'}>${table ? tableHTML(table) : ''}${lines(more)}</div></section>`;
}

/** Under the scores: what the last scores would do, then what the hole paid and why. */
export function underHTML(help) {
  const said = help?.result || help?.now;
  if (!said) return '';
  return `<section class="gh-result${help.result ? ' done' : ''}" aria-label="${help.result ? 'What this hole paid' : 'Still to score'}"><strong>${esc(said.main)}</strong>${lines(said.lines)}</section>`;
}

/** What a screen reader hears once a hole counts. */
export const spoken = (help) => (help?.result ? [help.result.main, ...help.result.lines].map((x) => x.replace(/\.?$/, '.')).join(' ') : '');

/** The last hole that counts, for people who follow the round on another phone. '' before the first. */
export function lastHoleHTML(card) {
  const { holes } = playGame(card);
  const i = holes.findLastIndex(Boolean);
  const said = i < 0 ? null : lastResult(card, i);
  return said ? `<div class="gh-result done"><strong>Hole ${card.first + i}: ${esc(said.main)}</strong>${lines(said.lines)}</div>` : '';
}
