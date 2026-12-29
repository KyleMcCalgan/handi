// The help for a game (js/game-helper.js) on the hole screen, folded behind an "i" until somebody opens it, and the last hole for
// people who follow the round on their own phone. The looks are in css/games.css (.gh-*). js/live-view.js hears data-live-helper.

import { playGame, formatOf } from './formats.js?v=20261229-5';
import { rulesButton } from './format-picker.js?v=20261229-5';
import { lastResult } from './game-helper.js?v=20261229-5';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEY = 'handi-game-help'; // 'open' or 'folded', on this device

let chosen = null; // for a browser that stores nothing
const kept = () => { try { return localStorage.getItem(KEY) || chosen; } catch { return chosen; } };
/** Folded, until somebody opens it: the scores come first. */
export const helpOpen = () => kept() === 'open';
export function setHelpOpen(open) {
  chosen = open ? 'open' : 'folded';
  try { localStorage.setItem(KEY, chosen); } catch { /* no localStorage */ }
}

const lines = (list) => list.map((x) => `<p>${esc(x)}</p>`).join('');

function tableHTML(rows, heads) {
  return `<table class="gh-table"><caption class="rs-hidden">Strokes each player needs on this hole</caption><thead><tr><td></td>${heads.map((x) => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${esc(r.name)}</th>${r.strokes.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

/** The help for a hole: the "i" that opens it, and what it opens. `type` is the game, for its rules, with the `points` its group chose. */
export function helpHTML(help, type, points = '') {
  const { main, lines: more, table, heads } = help.tee;
  const open = helpOpen();
  return {
    button: `<button type="button" class="info-trigger" data-live-helper aria-expanded="${open}" aria-controls="ghMore" aria-label="Help for this hole">i</button>`,
    panel: `<div id="ghMore" class="gh-more"${open ? '' : ' hidden'}>${table ? tableHTML(table, heads) : lines([main])}${lines(more)}${rulesButton(type, formatOf(type).name, points)}</div>`,
  };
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
