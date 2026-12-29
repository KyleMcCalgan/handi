// The games guide as it is read: one game's whole explanation, for the window that every "Rules" button opens (js/app.js),
// and the section about games on the Help page. The words and example cards are in js/games-guide.js, the rules and every
// result in js/formats.js; the looks are in css/games.css. Strings only, no DOM (tests/games-guide.test.js).

import { FORMATS, OUTCOMES, formatOf, standing, shotsOn, gameNames, hasPoints, hasOwnPoints, pointsOf, number, teamScore, teamsOn, shotsUsed } from './formats.js?v=20261229-6';
import { GUIDE, INTRO, BASICS } from './games-guide.js?v=20261229-6';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const listed = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const signed = (n) => (n > 0 ? `+${n}` : String(n).replace('-', '−'));
const pts = (n) => `${n} ${n === 1 ? 'pt' : 'pts'}`;
const small = (text) => `<small>${esc(text)}</small>`;
const items = (list, tag = 'ul') => `<${tag}>${list.map((x) => `<li>${esc(x)}</li>`).join('')}</${tag}>`;

/* ------------------------------------------------------------- the example */

/** The card as it was after hole `i`, or before the first hole when `i` is below 0. */
const upTo = (card, i) => ({ ...card, status: 'playing', hole: i + 1, players: card.players.map((x) => ({ ...x, strokes: x.strokes.map((v, h) => (h > i ? null : v)) })) });

const PER_PLAYER = { stableford: pts, nines: pts, wolf: pts, bingo: pts, par: signed };
const TOTAL = { skins: 'Skins', stroke: 'Net', bestball: 'Total', scramble: 'Total', par: 'Score', match: '' };

/** The last column, what happened on the hole, or null for a game whose cells say it all. */
const HAPPENED = {
  match: ({ hole, card, i }) => won(hole) + small(standing(upTo(card, i)).headline),
  nassau: ({ hole }) => won(hole),
  sixes: ({ hole }) => won(hole),
  skins: ({ hole }) => esc(hole.text),
  rabbit: ({ hole }) => esc(hole.text),
  scramble: ({ hole, card, i, names }) => (card.format.marks[i] ? esc(shotsUsed(card, i)[0].map((p) => (p < 0 ? 'nobody' : names[p])).join(', ')) : esc(hole.points[0] === hole.points[2] ? 'Tied' : `${hole.points[0]} v ${hole.points[2]}`)),
  bestball: ({ hole }) => esc(`${hole.points[0]} v ${hole.points[2]}`),
  highlow: ({ hole }) => esc(`${hole.points[0]}–${hole.points[2]}`),
  vegas({ hole, names }) {
    const [a, , b] = hole.points;
    return esc(hole.text) + small(a || b ? `${a || b} to ${listed(a ? names.slice(0, 2) : names.slice(2))}` : 'No points');
  },
  wolf({ hole, names }) {
    const got = names.filter((_, p) => hole.points[p] > 0);
    const each = Math.max(...hole.points);
    return esc(hole.text) + small(got.length ? `${each}${got.length > 1 ? ' each' : ''} to ${listed(got)}` : 'Tied, no points');
  },
  bingo: ({ card, i, names }) => ['Green', 'Pin', 'Holed'].map((what, k) => small(`${what}: ${names[Number(card.format.marks[i][k])]}`)).join(''),
};
const won = (hole) => esc(hole.winners.length ? `${hole.text} ${hole.winners.length > 1 ? 'win' : 'wins'}` : hole.text);

function cellHTML(card, now, p, i) {
  const gross = card.players[p].strokes[i];
  const shots = card.format.shots ? shotsOn(card, p, i) : 0;
  const hole = now.holes[i];
  const best = card.format.type !== 'stroke' && !(teamScore(card) && !card.format.sides) && Boolean(hole?.winners.includes(p)); // strokeplay has no winner of a hole
  const own = PER_PLAYER[card.format.type];
  const dots = shots > 0 ? `<i aria-hidden="true">${'•'.repeat(shots)}</i><span class="gg-sr"> with ${shots === 1 ? 'a shot' : `${shots} shots`}</span>` : '';
  return `<td${best ? ' class="gg-win"' : ''}><b>${gross}${dots}</b>${shots ? small(`net ${gross - shots}`) : ''}${own && hole?.points ? `<em>${own(hole.points[p])}</em>` : ''}${best ? '<span class="gg-sr">, best on the hole</span>' : ''}</td>`;
}

/** The footer: what each player or side has, from standing(). */
function footHTML(card, now, last) {
  const { type, shots, sides } = card.format;
  if (TOTAL[type] === '') return '';
  const groups = sides ? [[0, 1], [2, 3]] : card.players.map((_, p) => [p]);
  const cells = (teamScore(card) ? teamsOn(card) : groups).map((group) => `<td colspan="${teamScore(card) ? 1 : group.length}"><b>${esc(now.rows.find((r) => r.players.includes(group[0])).score)}</b></td>`).join('');
  const rest = last ? '<td></td>' : '';
  const gross = type === 'stroke' && shots ? `<tr><th scope="row">Gross</th>${card.players.map((x) => `<td>${x.strokes.reduce((s, v) => s + (v ?? 0), 0)}</td>`).join('')}${rest}</tr>` : '';
  return `<tfoot>${gross}<tr><th scope="row">${TOTAL[type] || 'Points'}</th>${cells}${rest}</tr></tfoot>`;
}

function restText({ card, show, rest }) {
  if (rest === 'halved') return 'Every other hole was halved.';
  if (rest === 'tied') return 'On every other hole the best score was shared, so the rabbit stayed where it was.';
  if (rest !== 'before') return '';
  return `Holes 1 to ${show[0]} are not shown. After them: ${standing(upTo(card, show[0] - 1)).headline}.`;
}

function exampleHTML(example) {
  const { title, text, card } = example;
  const now = standing(card);
  const names = gameNames(card);
  const show = example.show || card.players[0].strokes.map((v, i) => (v === null ? null : i)).filter((i) => i !== null);
  const happened = HAPPENED[card.format.type];
  const teams = teamScore(card) ? teamsOn(card) : null; // one column for each team, which has one score
  const heads = teams ? teams.map((t) => (teams.length > 1 ? t.map((p) => names[p]).join(' & ') : 'Team')) : names;
  const sides = card.format.sides && !teams ? `<tr class="gg-sides"><td></td>${[[0, 1], [2, 3]].map((s) => `<th scope="colgroup" colspan="2">${esc(s.map((p) => names[p]).join(' & '))}</th>`).join('')}${happened ? '<td></td>' : ''}</tr>` : '';
  const rows = show.map((i) => `<tr><th scope="row">${i + 1}${small(`Par ${card.pars[i]}`)}${card.format.shots ? small(`SI ${card.strokeIndex[i]}`) : ''}</th>${(teams ? teams.map(([p]) => p) : card.players.map((_, p) => p)).map((p) => cellHTML(card, now, p, i)).join('')}${happened ? `<td class="gg-what">${happened({ hole: now.holes[i], card, i, names })}</td>` : ''}</tr>`).join('');
  const shots = card.format.shots ? `<p class="gg-note">Shots: ${esc(names.map((n, p) => `${n} ${card.format.shots[p]}`).join(', '))}.</p>` : '';
  const parts = now.parts.length ? `<dl class="gg-parts">${now.parts.map((x) => `<div><dt>${esc(x.name)}</dt><dd>${esc(x.text)}</dd></div>`).join('')}</dl>` : '';
  const after = now.done ? 'Result' : `After ${now.counted} holes`;
  const left = restText(example);
  return `<figure class="gg-example"><figcaption><h4>${esc(title)}</h4><p>${esc(text)}</p></figcaption>${shots}
    <div class="gg-scroll"><table class="gg-card gg-n${heads.length}"><thead>${sides}<tr><th scope="col">Hole</th>${heads.map((n) => `<th scope="col">${esc(n)}</th>`).join('')}${happened ? `<th scope="col" class="gg-what">${card.format.type === 'bingo' ? 'Points to' : teams?.length === 1 ? 'Shots used' : 'Result'}</th>` : ''}</tr></thead><tbody>${rows}</tbody>${footHTML(card, now, happened)}</table></div>
    ${left ? `<p class="gg-note">${esc(left)}</p>` : ''}${parts}<p class="gg-result"><span>${after}</span> <strong>${esc(now.headline)}</strong></p></figure>`;
}

/* ---------------------------------------------------------------- one game */

const SHOTS_CHIP = { others: 'Shots: off the lowest', course: 'Shots: your own', team: 'Shots: for the team', '': 'No handicap shots' };

function chips(f) {
  const pairs = f.type === 'scramble' ? 'One team, or two against two' : f.pairs === 'either' ? 'Alone or in pairs' : f.pairs === 'always' ? (f.players.length > 1 ? 'Pairs with four' : 'In pairs') : f.type === 'sixes' ? 'Partners change' : f.type === 'wolf' ? 'Partners by choice' : 'No pairs';
  return [f.needs.split(',')[0], f.holes.length > 1 ? '9 or 18 holes' : `${f.holes[0]} holes only`, pairs, SHOTS_CHIP[f.shots]];
}

const section = (title, body) => `<section class="panel gg-sec"><h3>${title}</h3>${body}</section>`;

/** The points a group chose for its round, above the rules with the usual ones. '' when they are the usual ones. */
function ownHTML(format) {
  if (!hasOwnPoints(format)) return '';
  const own = pointsOf(format);
  return section('Points in this round', `<table class="gg-points"><thead><tr><th scope="col">What happens</th><th scope="col">Points</th><th scope="col">Usually</th></tr></thead><tbody>${OUTCOMES[format.type].map((x) => `<tr><th scope="row">${esc(x.label)}</th><td>${number(own[x.key])}${x.each ? ' each' : ''}</td><td class="gg-usual">${number(x.value)}</td></tr>`).join('')}</tbody></table><p class="gg-note">The rest of this page is about the usual points.</p>`);
}
const MAY_CHANGE = '<p class="gg-note">These are the usual points. Tap <strong>Customise points</strong> before you start to choose your own.</p>';

/** One game's whole explanation, or '' for an unknown type. `points` are those of the round it is opened from, if they are its own. */
export function guideHTML(type, points = '') {
  const f = formatOf(type);
  if (!f) return '';
  const g = GUIDE[f.type];
  const table = g.points ? `<table class="gg-points"><thead><tr>${g.points.head.map((x) => `<th scope="col">${esc(x)}</th>`).join('')}</tr></thead><tbody>${g.points.rows.map(([a, b]) => `<tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</tbody></table>` : '';
  return `<article class="gg-guide"><header class="gg-head"><p>${esc(f.line)}</p><ul class="gg-chips">${chips(f).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></header>
    ${ownHTML({ type, points })}
    ${section('The idea', `<p>${esc(g.idea)}</p>`)}
    ${section('How it is scored', items(g.scoring, 'ol') + table + (hasPoints(type) ? MAY_CHANGE : ''))}
    ${section(g.examples.length > 1 ? 'Worked examples' : 'Worked example', g.examples.map(exampleHTML).join(''))}
    ${section('With handicap shots', `<p>${esc(g.shots)}</p>`)}
    ${section('Good to know', items(g.know))}
    ${g.tips?.length ? section('Tips', items(g.tips)) : ''}</article>`;
}

/* ---------------------------------------------------------------- in Help */

const WITH = ['On your own', 'Two players', 'Three players', 'Four players'];
const fold = (title, words, body) => `<details class="fold" data-words="${esc(words)}"><summary>${esc(title)}</summary><div class="guide-content fold-body">${body}</div></details>`;
const paragraphs = (list) => list.map((x) => `<p>${esc(x)}</p>`).join('');

/** The folds of "Games and their rules" on the Help page: how games work, which suits whom, and each game in short. */
export function gamesHelpHTML() {
  const suits = WITH.map((label, n) => `<p><strong>${label}:</strong> ${esc(listed(FORMATS.filter((f) => f.players.includes(n + 1)).map((f) => f.name)))}.</p>`).join('');
  return [
    fold('How do games work?', 'game rules', paragraphs(INTRO) + BASICS.map((x) => `<p><strong>${esc(x.title)}</strong></p>${paragraphs(x.text)}`).join('')),
    fold('Which game suits us?', 'game players two three four alone', suits),
    ...FORMATS.map((f) => fold(f.name, `game rules ${f.group}`, `<p><strong>${esc(f.line)}.</strong> ${esc(f.needs)}.</p><p>${esc(f.rules)}</p><button type="button" class="btn" data-game-rules="${f.type}" aria-haspopup="dialog" aria-label="Full rules and examples of ${esc(f.name)}">Full rules and examples</button>`)),
  ].join('');
}
