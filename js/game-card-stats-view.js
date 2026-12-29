// The stats of the game under its holes on a scorecard (js/format-view.js): bars, small tables and a few facts. The sums are in
// js/game-card-stats.js and the looks in css/games.css (.gt-*). Names are not to be trusted: everything with one in it is escaped.

import { cardStats } from './game-card-stats.js?v=20261229-4';
import { gameNames, listed, number } from './formats.js?v=20261229-4';
import { avatar } from './avatar.js?v=20261229-4';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const count = (n, one) => `${number(n)} ${one}${n === 1 ? '' : 's'}`;
const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const hidden = (text) => `<span class="rs-hidden">${esc(text)}</span>`;

/** The stats, or '' without a game that has them or before there is something to say. */
export function cardStatsHTML(card) {
  const s = cardStats(card);
  if (!s) return '';
  const names = gameNames(card);
  const say = {
    names, card,
    who: (places) => listed(places.map((p) => names[p])),
    faces: (places) => `<span class="gt-faces">${places.map((p) => avatar(card.players[p].name, p)).join('')}</span>`,
  };
  const body = { wolf, skins, match }[s.type](s, say).filter(Boolean).join('');
  return `<section class="gt-stats" aria-label="${esc(s.name)} stats"><h3>${esc(s.name)} stats</h3>${body}</section>`;
}

/* ------------------------------------------------------ the parts of all */

/** A part with a heading. `hint` says how to read it. */
const part = (title, html, hint = '') => `<div class="gt-part"><h4>${title}</h4>${hint ? `<p>${hint}</p>` : ''}${html}</div>`;

/** The facts at the top: [label, places, who or what, more]. The ones that are false are left out. */
function factsHTML(facts, { faces }) {
  const list = facts.filter(Boolean);
  return list.length ? `<ul class="gt-facts">${list.map(([label, places, main, more]) => `<li><span>${label}</span>${places.length ? faces(places) : ''}<b>${esc(main)}</b><small>${esc(more)}</small></li>`).join('')}</ul>` : '';
}

/** A table with a row for each of `places`, and `cls` for its looks. `cells(p)` gives [text, what a screen reader hears, class]. */
function tableHTML({ names, card }, { cls: kind = '', caption, heads, places = names.map((_, p) => p), cells, foot = '' }) {
  const row = (p) => `<tr><th scope="row"><span>${avatar(card.players[p].name, p)}<b>${esc(names[p])}</b></span></th>${cells(p).map(([text, said = '', cls = '']) => `<td${cls ? ` class="${cls}"` : ''}>${said ? `<span aria-hidden="true">${text}</span>${hidden(said)}` : text}</td>`).join('')}</tr>`;
  return `<table class="gt-table ${kind}"><caption class="rs-hidden">${caption}</caption><thead><tr><td></td>${heads.map((x) => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${places.map(row).join('')}</tbody>${foot}</table>`;
}

/** One bar cut in parts, left to right, with what each part is above it: [{ n, name, cls }]. */
function splitHTML(parts) {
  return `<div class="gt-split"><div>${parts.map((x) => `<span class="${x.cls}"><b>${x.n}</b> ${esc(x.name)}</span>`).join('')}</div><div class="gt-bar" aria-hidden="true">${parts.filter((x) => x.n).map((x) => `<i class="${x.cls}" style="flex:${x.n}"></i>`).join('')}</div></div>`;
}

/** What the holes were won with. */
function scoresHTML(scores, what, say) {
  if (!scores) return '';
  const places = say.names.map((_, p) => p).filter((p) => scores[p].some(Boolean));
  return part(`Scores that won ${what}`, tableHTML(say, {
    caption: `Scores that won ${what}`, heads: ['Birdie or better', 'Par', 'Bogey or worse'], places,
    cells: (p) => scores[p].map((n) => [n, '', n ? 'on' : '']),
  }), say.card.format.shots ? 'Before handicap shots.' : '');
}

/* ------------------------------------------------------------------ wolf */

const FROM = [['pair', 'Wolf with partner'], ['alone', 'Wolf alone'], ['partner', 'Picked as partner'], ['against', 'Beating the wolf']];

function wolf(s, say) {
  const { names, who, faces, card } = say;
  const big = s.biggest;
  const how = big && (!big.wolfWon ? 'beating the wolf' : { pair: 'as wolf and partner', alone: 'as a lone wolf', blind: 'as a blind wolf' }[big.how]);
  const facts = factsHTML([
    s.most && ['Picked most', s.most.players, who(s.most.players), `${times(s.most.n)}${s.most.players.length > 1 ? ' each' : ''}`],
    s.pair && ['Best pair', s.pair.players, who(s.pair.players), `won ${s.pair.won} of ${s.pair.of} together`],
    big && ['Biggest hole', big.winners, who(big.winners), `${count(big.n, 'point')}${big.winners.length > 1 ? ' each' : ''} ${how}, hole ${big.hole}`],
  ], say);

  const best = Math.max(...s.from.map((x) => x.total));
  const order = names.map((_, p) => p).sort((a, b) => s.from[b].total - s.from[a].total);
  const row = (p) => {
    const x = s.from[p];
    return `<li><div class="gt-name">${faces([p])}<b>${esc(names[p])}</b><strong>${number(x.total)}</strong></div>
      <div class="gt-bar" aria-hidden="true"><span style="width:${(x.total / best) * 100}%">${FROM.filter(([k]) => x[k]).map(([k]) => `<i class="${k}" style="flex:${x[k]}"></i>`).join('')}</span></div>
      <div class="gt-of">${FROM.map(([k, label]) => `<span class="${x[k] ? '' : 'none'}"><i class="${k}"></i>${hidden(`${label}: `)}${number(x[k])}</span>`).join('')}</div></li>`;
  };
  const points = best > 0 && part('Where the points came from', `<div class="gt-of gt-key" aria-hidden="true">${FROM.map(([k, label]) => `<span><i class="${k}"></i>${label}</span>`).join('')}</div><ul class="gt-rows">${order.map(row).join('')}</ul>`);

  // without the holes alone, which are in the record: long names need the room
  const picks = s.picked.some(Boolean) && part('Who picked whom', tableHTML(say, {
    cls: 'picks', caption: 'How often each wolf picked each partner', heads: names.map((x, p) => faces([p]) + hidden(x)),
    cells: (w) => s.picks[w].map((n, p) => (p === w ? ['', 'themselves', 'self'] : [n, '', n ? `on n${Math.min(n, 4)}` : ''])),
    foot: `<tfoot><tr><th scope="row">Times picked</th>${s.picked.map((n) => `<td>${n}</td>`).join('')}</tr></tfoot>`,
  }), 'The wolf is on the left, the partner on top.');

  const kinds = [['pair', 'With partner'], ['alone', 'Alone'], ['blind', 'Blind']].filter(([k]) => s.record.some((x) => x[k].some(Boolean)));
  const record = part('Record as the wolf', tableHTML(say, {
    caption: 'Holes won, lost and tied as the wolf', heads: kinds.map(([, label]) => label),
    cells: (p) => kinds.map(([k]) => { const r = s.record[p][k]; return r.some(Boolean) ? [r.join('–'), `${r[0]} won, ${r[1]} lost, ${r[2]} tied`, 'on'] : ['–', 'never']; }),
  }), `Won–lost–tied. The wolf won ${s.wolfWon} of ${s.counted} holes${s.tied ? `, and ${s.tied} ${s.tied === 1 ? 'was' : 'were'} tied` : ''}.`);
  return [facts, points, picks, record];
}

/* ----------------------------------------------------------------- skins */

function skins(s, say) {
  const { names, who, faces } = say;
  const { biggest: big, drought } = s;
  const winners = big && [...new Set(big.pots.map((x) => x.player))];
  const facts = factsHTML([
    // more of them than three is nothing special
    big && big.pots.length < 4 && ['Biggest pot', winners, who(winners), `${big.size} skins on hole${big.pots.length > 1 ? 's' : ''} ${listed(big.pots.map((x) => String(x.hole)))}`],
    s.tied && ['Holes tied', [], `${s.tied} of ${s.counted}`, s.average ? `with an average pot of ${s.average.toFixed(1)} skins` : 'nobody has won one yet'],
    drought && drought.players.length < 3 && ['Longest wait', drought.players, who(drought.players), `${drought.n} holes without a skin${drought.players.length > 1 ? '' : `, ${drought.from} to ${drought.to}`}`],
  ], say);
  const best = Math.max(...s.skins);
  const order = names.map((_, p) => p).sort((a, b) => s.skins[b] - s.skins[a]);
  const row = (p) => `<li><div class="gt-name">${faces([p])}<b>${esc(names[p])}</b><strong>${s.skins[p]}</strong><small>${s.pots[p].length ? `from ${count(s.pots[p].length, 'hole')}` : 'no skins'}</small></div>
    <div class="gt-bar pots" aria-hidden="true"><span style="width:${(s.skins[p] / best) * 100}%">${s.pots[p].map((x) => `<i style="flex:${x.size}">${x.size}</i>`).join('')}</span></div></li>`;
  const pots = best > 0 && part('How the skins were won', `<ul class="gt-rows">${order.map(row).join('')}</ul>`, 'Each block is a hole won, with the skins it paid.');
  return [facts, pots, scoresHTML(s.scores, 'skins', say)];
}

/* ------------------------------------------------------------- matchplay */

function match(s, say) {
  const { who, card } = say;
  const [a, b] = s.sides.map(who);
  const top = Math.max(...s.leads.map((x) => x.up));
  const ahead = [0, 1].filter((g) => top && s.leads[g].up === top);
  const runners = [...new Set(s.runs.map((x) => x.side))];
  const [run] = s.runs;
  const facts = factsHTML([
    ahead.length && ['Biggest lead', ahead.length > 1 ? [] : s.sides[ahead[0]], ahead.length > 1 ? `${top} up` : [a, b][ahead[0]], ahead.length > 1 ? 'by both sides' : `${top} up after hole ${s.leads[ahead[0]].hole}`],
    run && ['Most holes in a row', runners.length > 1 ? [] : s.sides[run.side], runners.length > 1 ? `${run.n} holes` : [a, b][run.side], runners.length > 1 ? 'by both sides' : `${run.n} won, ${s.runs.length > 1 ? times(s.runs.length) : `holes ${run.from} to ${run.to}`}`],
    ['Lead changed hands', [], s.changes ? times(s.changes).replace(/^./, (c) => c.toUpperCase()) : 'Never', `level after ${s.level} of ${s.counted} holes`],
  ], say);
  const won = part('Holes won', splitHTML([{ n: s.won[0], name: a, cls: 'a' }, { n: s.halved, name: 'halved', cls: 'same' }, { n: s.won[1], name: b, cls: 'b' }]));
  const carried = s.carried && part('Whose score counted', s.carried.map(({ players, n, same }, g) => splitHTML([{ n: n[0], name: say.names[players[0]], cls: 'ab'[g] }, { n: same, name: 'both', cls: 'same' }, { n: n[1], name: say.names[players[1]], cls: `${'ab'[g]} two` }])).join(''), `The better score of each side, hole by hole${card.format.shots ? ', after handicap shots' : ''}.`);
  return [facts, won, part('The match, hole by hole', leadHTML(s, a, b, card)), carried, scoresHTML(s.scores, 'holes', say)];
}

/** How the lead went: a bar for each hole, up for one side and down for the other. The numbers are at the biggest leads. */
function leadHTML(s, a, b, card) {
  const [over, under] = s.leads.map((x) => x.up);
  if (!over && !under) return '<p>Level all the way.</p>';
  const first = s.line[0].hole;
  const bars = s.line.map(({ hole, up }) => {
    const tall = (Math.abs(up) / Math.max(over, under)) * 64;
    const told = tall >= 18 && s.leads[up > 0 ? 0 : 1].hole === hole; // a lower bar has no room for its number
    return `<i class="${up > 0 ? 'a' : up ? 'b' : 'level'}" style="grid-column:${hole - first + 1}${up ? `;height:${tall}px` : ''}">${told ? Math.abs(up) : ''}</i>`;
  });
  const marks = Array.from({ length: card.holes }, (_, i) => first + i).filter((n) => card.holes <= 9 || n === first || n % 3 === 0);
  const said = s.line.map(({ hole, up }) => `hole ${hole}, ${up ? `${up > 0 ? a : b} ${Math.abs(up)} up` : 'level'}`).join('; ');
  const name = (text, cls) => `<span class="gt-side"><i class="${cls}"></i>${esc(text)} up</span>`;
  return `<div class="gt-lead" role="img" aria-label="${esc(`After each hole: ${said}`)}">${over ? name(a, 'a') : ''}<div style="--holes:${card.holes}"><div class="up">${bars.filter((_, k) => s.line[k].up > 0).join('')}</div><div class="mid">${bars.filter((_, k) => !s.line[k].up).join('')}</div><div class="down">${bars.filter((_, k) => s.line[k].up < 0).join('')}</div></div>${under ? name(b, 'b') : ''}<div class="axis" style="--holes:${card.holes}">${marks.map((n) => `<span style="grid-column:${n - first + 1}">${n}</span>`).join('')}</div></div>`;
}
