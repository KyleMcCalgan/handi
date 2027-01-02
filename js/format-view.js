// How the game on a scorecard is shown away from the hole screen (js/hole-view.js): what it still needs, the Game half of the card,
// and the result on the finish page. The sums are in js/formats.js, whose texts hold the players' names: everything that comes out
// of it is escaped here. js/live-view.js hears the buttons: data-live-hole, data-live-go, data-live-game, data-card-sheet.

import { teamScore, teamsOn, teamStrokes, shotsUsed, standing, playGame, gaps, gameNames, shotsOn, wolfOn, wolfAlone, BLIND, formatOf, number, ownPointsLine } from './formats.js?v=20270102-1';
import { holeNumber } from './live.js?v=20270102-1';
import { avatar } from './avatar.js?v=20270102-1';
import { markHTML } from './marks.js?v=20270102-1';
import { listOfShots } from './scramble-view.js?v=20270102-1';
import { listed, rulesButton } from './format-picker.js?v=20270102-1';
import { lastHoleHTML } from './game-helper-view.js?v=20270102-1';
import { toPar, netToPar } from './hole-view.js?v=20270102-1';
import { cardStatsHTML } from './game-card-stats-view.js?v=20270102-1';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** The name of the game on a card, or ''. */
export const gameName = (card) => formatOf(card.format?.type)?.name || '';
/** The card as it is judged at the end of a round: the hole on screen is no longer being played. */
const ended = (card) => ({ ...card, status: 'finished' });

/* ------------------------------------------------------ what is missing */

const WANTS = { score: 'a score', par: 'the par', index: 'the stroke index', wolf: 'a pick', bingo: 'the points' };

/** The hole that holds the game up, as a line that opens it. Not for the hole on screen, or one in `told`. */
export function waitingHTML(card, i, told = []) {
  const wait = standing(card)?.waiting;
  if (!wait || wait.hole === i || (wait.needs === 'score' && told.includes(wait.hole))) return '';
  const n = holeNumber(card, wait.hole);
  return `<button type="button" class="link-btn gm-wait" data-live-go="${n}">${esc(gameName(card))} needs ${WANTS[wait.needs]} on hole ${n}</button>`;
}

/** Do the shots of this game wait for stroke indexes the card does not have? */
export const needsIndex = (card) => Boolean(card.format?.shots) && card.strokeIndex.some((v, i) => v === null && card.players.some((_, p) => shotsOn(card, p, i) === null));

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

/* ---- the holes: each game tells them in its own way, a line at a time */

const range = (n) => Array.from({ length: n }, (_, i) => i);
const faces = (card, places) => places.map((p) => avatar(card.players[p].name, p)).join('');
const coins = (n) => `<span class="hb-coins" aria-hidden="true">${'<i></i>'.repeat(Math.min(n, 6))}</span>`;
const MATCHES = ['match', 'nassau', 'sixes'];

/** The lines, with a name for what is green in them, or ''. With `edit` a line opens its hole. */
function storyHTML(card, now, edit) {
  const { type, marks, sides } = card.format;
  const names = gameNames(card);
  const played = range(card.holes).filter((i) => now.holes[i]);
  if (!played.length) return { key: '', lines: '<p class="hint">Each hole shows here once everybody has a score.</p>' };
  const line = (i, cls, html, first = holeNumber(card, i)) => (edit ? `<button type="button" class="gs-line ${cls}" data-live-hole="${i}" aria-label="Go to hole ${holeNumber(card, i)}: ${esc(now.holes[i].winners.length ? listed(now.holes[i].winners.map((p) => names[p])) : 'nobody')}"><i>${first}</i>${html}</button>` : `<div class="gs-line ${cls}"><i>${first}</i>${html}</div>`);

  if (type === 'match') {
    const { sides: [a, b] } = playGame(card).matches[0];
    let up = 0;
    const side = (group) => `<span>${faces(card, group)}<b>${esc(listed(group.map((p) => names[p])))}</b></span>`;
    const lines = played.map((i) => {
      const [w] = now.holes[i].winners;
      const won = w === undefined ? 0 : a.includes(w) ? 1 : -1;
      up += won;
      const cell = (mine, ahead) => `<span class="${mine ? 'won' : ahead ? '' : 'level'}">${ahead > 0 ? `${ahead} up` : !ahead && (mine || !won) ? 'Level' : ''}</span>`;
      return line(i, 'ladder', cell(won > 0, up) + cell(won < 0, -up));
    });
    return { key: 'Won the hole', lines: `<div class="gs-line gs-head ladder"><i></i>${side(a)}${side(b)}</div>${lines.join('')}` };
  }
  if (type === 'skins') {
    const { at, carried } = playGame(card);
    const lines = [];
    let from = 0;
    const holes = (to) => (from === to ? holeNumber(card, to) : `${holeNumber(card, from)}–${holeNumber(card, to)}`);
    for (const i of played) {
      const [p] = now.holes[i].winners;
      if (p === undefined) continue;
      const n = i - from + 1;
      lines.push(line(i, 'pot', `<span class="who">${faces(card, [p])}<b>${esc(names[p])}</b></span>${coins(n)}<b class="n">${n}</b>`, holes(i)));
      from = i + 1;
    }
    const n = carried + (at < card.holes ? 1 : 0);
    if (n) lines.push(`<div class="gs-line pot still"><i>${holes(carried ? at - 1 : at)}</i><span>${at === card.holes ? 'Tied, left over' : carried ? 'Tied, still in the pot' : 'Up next'}</span>${coins(n)}<b class="n">${n}</b></div>`);
    return { key: '', lines: lines.join('') };
  }
  if (type === 'wolf') {
    const lines = played.map((i) => {
      const { winners, points } = now.holes[i];
      const wolf = wolfOn(card, i);
      const won = winners.includes(wolf);
      const n = winners.length ? `${number(points[winners[0]])} ${points[winners[0]] === 1 ? 'pt' : 'pts'}` : '';
      return line(i, 'pays', `<span class="who">${faces(card, wolfAlone(marks[i]) ? [wolf] : [wolf, Number(marks[i])])}<b>${marks[i] === BLIND ? 'Blind' : wolfAlone(marks[i]) ? 'Alone' : ''}</b></span><span class="${won ? 'won' : ''}">${!n ? 'Tied' : won ? `Wolf wins ${n}` : `Others win ${n}`}</span>`);
    });
    return { key: '', lines: lines.join('') };
  }
  if (MATCHES.includes(type) || type === 'rabbit') {
    return { key: '', lines: played.map((i) => { const { winners, text } = now.holes[i]; return line(i, 'pays', `<span class="who">${faces(card, winners)}<b>${winners.length ? esc(listed(winners.map((p) => names[p]))) : ''}</b></span><span class="${winners.length ? 'won' : ''}">${type === 'rabbit' ? esc(text.replace(/^.* (takes|keeps) it$/, (_, what) => (what === 'takes' ? 'Takes it' : 'Kept'))) : winners.length ? 'Won' : 'Halved'}</span>`); }).join('') };
  }
  if (type === 'scramble' && !sides) {
    const told = played.some((i) => shotsUsed(card, i)[0]);
    const pars = played.every((i) => card.pars[i] !== null);
    let total = 0;
    const lines = played.map((i) => {
      const strokes = teamStrokes(card, teamsOn(card)[0], i);
      total += now.holes[i].points[0] - (pars ? card.pars[i] : 0);
      const html = `<span class="sb-line">${told ? listOfShots(card, i, 0) : ''}</span><span class="sb-score">${markHTML(strokes, card.pars[i])}</span><b>${pars ? toPar(total) : total}</b>`;
      return edit ? `<button type="button" class="gs-line sb-holes" data-live-hole="${i}" aria-label="Go to hole ${holeNumber(card, i)}: ${strokes}"><i>${holeNumber(card, i)}</i>${html}</button>` : `<div class="gs-line sb-holes"><i>${holeNumber(card, i)}</i>${html}</div>`;
    });
    return { key: '', lines: `<div class="gs-line gs-head sb-holes"><i>Hole</i><span>${told ? 'Whose shots' : ''}</span><span>Score</span><span>${card.format.shots ? 'Net' : pars ? 'To par' : 'Total'}</span></div>${lines.join('')}` };
  }
  // the others: a column for each player, or for each side
  const groups = sides ? [0, 1].map((s) => range(card.players.length).filter((p) => sides[p] === s)) : range(card.players.length).map((p) => [p]);
  const total = groups.map(() => 0);
  const running = type === 'stroke';
  const against = running && played.every((i) => card.pars[i] !== null);
  const low = type === 'bestball' || type === 'scramble';
  const tees = type === 'scramble' && played.some((i) => shotsUsed(card, i).some((x) => x?.[0] >= 0));
  const tee = (i, g) => { const p = tees ? (shotsUsed(card, i)[g]?.[0] ?? -1) : -1; return p < 0 ? '' : avatar(card.players[p].name, p); };
  const lines = played.map((i) => {
    const { points, winners } = now.holes[i];
    const cells = groups.map(([p], g) => {
      total[g] += points[p] - (against ? card.pars[i] : 0);
      return points[p];
    });
    const best = running ? Math.min(...total) : null;
    return line(i, 'cols', groups.map(([p], g) => `<span class="${(running ? total[g] === best : winners.includes(p)) ? 'won' : ''}">${running ? (against ? toPar(total[g]) : total[g]) : `${type === 'par' && cells[g] > 0 ? '+' : ''}${number(cells[g])}${tee(i, g)}`}</span>`).join(''));
  });
  return { note: tees ? 'Beside a score: whose tee shot it was.' : '', key: running ? 'In the lead after that hole' : low ? 'Best score on the hole' : 'Most points on the hole', lines: `<div class="gs-line gs-head cols"><i>Hole</i>${groups.map((g) => `<span>${faces(card, g)}<span class="rs-hidden">${esc(listed(g.map((p) => names[p])))}</span></span>`).join('')}</div>${lines.join('')}` };
}

/**
 * The whole game: how it stands, everybody's score, the holes and the stats. '' for a card without one. `edit` is for whoever scores the
 * round: the game can be changed, and the holes open.
 */
export function gameHTML(card, { edit = false } = {}) {
  const now = standing(card);
  if (!now) return '';
  const said = now.result || now.headline;
  const names = gameNames(card);
  const left = card.holes - playGame(card).at;
  const against = now.type === 'stroke' || now.type === 'scramble' ? (p) => netToPar(card, p, now.counted) : () => null;
  const rows = now.type === 'match' || (teamScore(card) && !card.format.sides) ? [] : now.rows.map((x) => { const n = against(x.players[0]); return `<li class="${x.lead ? 'lead' : ''}">${faces(card, x.players)}<small>${esc(listed(x.players.map((p) => names[p])))}</small><b>${esc(n === null || x.score === '–' ? x.score : toPar(n))}</b></li>`; });
  const { key, lines, note = '' } = storyHTML(card, now, edit);
  const own = ownPointsLine(card.format);
  return `<section class="gm-panel" aria-label="Game"><div class="gs-sum"><h3 class="gm-said">${esc(said || 'Not started')}</h3>${left && !/to play$/.test(said) ? `<span>${left} to play</span>` : ''}</div>
    ${missingHTML(card, now, edit)}${partsHTML(now)}${!edit && card.status === 'playing' ? lastHoleHTML(card) : ''}${rows.length ? `<ul class="gm-rows">${rows.join('')}</ul>` : ''}
    ${key ? `<div class="gs-key"><i></i>${key}</div>` : ''}${note ? `<p class="hint">${note}</p>` : ''}<div class="gs-holes">${lines}</div>
    ${cardStatsHTML(card)}${own ? `<p class="hint gm-own">Custom points: ${esc(own)}.</p>` : ''}<div class="gs-more">${rulesButton(now.type, now.name, card.format.points)}${edit ? '<button type="button" class="link-btn" data-live-game>Change game</button>' : ''}</div></section>`;
}

/**
 * A scorecard's page in two halves with a switch: the game, and all scores (`scores`, from js/scorecards-view.js). Without a game
 * there are only the scores. Both are always there: a phone on its side shows the scores, whatever the switch says.
 */
export function sheetHTML(card, scores, { shown = 'game', edit = false } = {}) {
  const game = gameHTML(card, { edit });
  if (!game) return `${edit ? '<div class="gm-add"><button type="button" class="link-btn" data-live-game>Add a game</button></div>' : ''}${scores}`;
  const on = shown === 'scores' ? 'scores' : 'game';
  const tab = (value, text) => `<button type="button" aria-pressed="${on === value}" data-card-sheet="${value}">${text}</button>`;
  return `<div class="hb-seg gs-switch" role="group" aria-label="What to show">${tab('game', esc(gameName(card)))}${tab('scores', 'All scores')}</div><div class="gs-game"${on === 'game' ? '' : ' hidden'}>${game}</div><div class="gs-scores"${on === 'scores' ? '' : ' hidden'}>${scores}</div>`;
}

/** One more thing to say about the result, or ''. */
function besides(card, now) {
  const names = gameNames(card);
  const { type } = card.format;
  const won = card.players.map((_, p) => now.holes.filter((x) => x?.winners.includes(p)).length);
  if (type === 'skins') {
    let from = 0;
    const pots = now.holes.flatMap((x, i) => { if (!x?.winners.length) return []; const pot = { p: x.winners[0], n: i - from + 1, i }; from = i + 1; return [pot]; });
    const big = pots.sort((a, b) => b.n - a.n)[0];
    return big?.n > 1 ? `Biggest pot: ${names[big.p]} took ${big.n} skins on hole ${holeNumber(card, big.i)}` : '';
  }
  if (type === 'wolf') { const most = Math.max(...won); return most ? `Most holes won: ${listed(names.filter((_, p) => won[p] === most))}, ${most}` : ''; }
  if (type === 'match') return playGame(card).matches[0].sides.map((g) => `${listed(g.map((p) => names[p]))} ${won[g[0]]}`).join(', ').replace(/^/, 'Holes won: ');
  return ['stroke', 'scramble'].includes(type) && card.format.shots ? 'After handicap shots' : '';
}

/** The result above the players on the finish page, with what is missing. */
export function resultHTML(card) {
  const now = standing(ended(card));
  if (!now) return '';
  const said = now.result || now.headline;
  const best = now.rows.filter((x) => x.lead);
  const top = best.length < now.rows.length || (said && teamScore(card) && !card.format.sides) ? best.flatMap((x) => x.players) : []; // one team in a scramble: all of them
  const more = said ? besides(card, now) : '';
  return `<section class="gm-result" aria-label="Game">${top.length ? `<div class="faces">${faces(card, top)}</div>` : ''}<span>${esc(now.name)}</span>${said ? `<strong>${esc(said)}</strong>` : ''}${more ? `<p>${esc(more)}</p>` : ''}${partsHTML(now)}${missingHTML(ended(card), now, true)}</section>`;
}
