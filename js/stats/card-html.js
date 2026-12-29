// The parts the stats on a scorecard are drawn with (js/game-card-stats-view.js and the files next to this one). The looks are in
// css/games.css (.gt-*). Names are not to be trusted: whatever has one in it is escaped.

import { number } from '../formats.js?v=20261229-6';
import { avatar } from '../avatar.js?v=20261229-6';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const count = (n, one) => `${number(n)} ${one}${n === 1 ? '' : 's'}`;
export const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
export const hidden = (text) => `<span class="rs-hidden">${esc(text)}</span>`;

/** A part with a heading. `hint` says how to read it. */
export const part = (title, html, hint = '') => `<div class="gt-part"><h4>${title}</h4>${hint ? `<p>${hint}</p>` : ''}${html}</div>`;

/** The facts at the top: [label, places, who or what, more]. The ones that are false are left out. */
export function factsHTML(facts, { faces }) {
  const list = facts.filter(Boolean);
  return list.length ? `<ul class="gt-facts">${list.map(([label, places, main, more]) => `<li><span>${label}</span>${places.length ? faces(places) : ''}<b>${esc(main)}</b><small>${esc(more)}</small></li>`).join('')}</ul>` : '';
}

/** A table with a row for each of `places`, and `cls` for its looks. `cells(p)` gives [text, what a screen reader hears, class]. */
export function tableHTML({ names, card }, { cls: kind = '', caption, heads, places = names.map((_, p) => p), cells, foot = '' }) {
  const row = (p) => `<tr><th scope="row"><span>${avatar(card.players[p].name, p)}<b>${esc(names[p])}</b></span></th>${cells(p).map(([text, said = '', cls = '']) => `<td${cls ? ` class="${cls}"` : ''}>${said ? `<span aria-hidden="true">${text}</span>${hidden(said)}` : text}</td>`).join('')}</tr>`;
  return `<table class="gt-table ${kind}"><caption class="rs-hidden">${caption}</caption><thead><tr><td></td>${heads.map((x) => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${places.map(row).join('')}</tbody>${foot}</table>`;
}

/** One bar cut in parts, left to right, with what each part is above it: [{ n, name, cls }]. */
export function splitHTML(parts) {
  return `<div class="gt-split"><div>${parts.map((x) => `<span class="${x.cls}"><b>${x.n}</b> ${esc(x.name)}</span>`).join('')}</div><div class="gt-bar" aria-hidden="true">${parts.filter((x) => x.n).map((x) => `<i class="${x.cls}" style="flex:${x.n}"></i>`).join('')}</div></div>`;
}

/** What the holes were won with. */
export function scoresHTML(scores, what, say) {
  if (!scores) return '';
  const places = say.names.map((_, p) => p).filter((p) => scores[p].some(Boolean));
  return part(`Scores that won ${what}`, tableHTML(say, {
    caption: `Scores that won ${what}`, heads: ['Birdie or better', 'Par', 'Bogey or worse'], places,
    cells: (p) => scores[p].map((n) => [n, '', n ? 'on' : '']),
  }), say.card.format.shots ? 'Before handicap shots.' : '');
}
