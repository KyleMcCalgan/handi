// The hole screen of a live round below its header: how the game stands, the players, the buttons for their scores, and what the
// hole came to once everybody has one. Strings only: js/live-view.js keeps what is open (`ui`) and hears the buttons. The looks are
// in css/games.css (.hb-*), the sums in js/formats.js and js/live.js, and the words of a game in js/game-helper.js.
//
// `ui`, which starts again on every hole:
//   cur      the player being scored, or null for the first one without a score
//   part     what "Everyone" enters: 'strokes', 'putts', 'fairways' or 'lost'
//   more     the player whose other scores are open, or null;  morePutts  the same for 4 putts and up
//   edit     the buttons are shown although everybody has a score
//   pick     the wolf is choosing again;  later  the scores come before the wolf's choice
//   tell     scramble: the first player of the team whose shots are asked, or null;  step  the shot that is asked;  one  only that shot
// In a scramble a team has one score: it is asked and shown once, under its first player.
//
// Buttons: data-live-score="player:strokes", data-live-putts="player:putts", data-live-side + data-player,
// data-live-balls="player:lost", data-live-more, data-live-more-putts, data-live-cur, data-live-fix, data-live-part, data-live-result,
// data-live-wolf, data-live-pick, data-live-later, data-live-bingo + data-player. For the shots of a scramble see js/scramble-view.js.

import { playGame, standing, gameNames, fullNames, listed, shotsOn, net, wolfOn, wolfKnown, markOn, wolfOrder, wolfAlone, BLIND, pointsOf, hasOwnPoints, number, teamScore, teamsOn, teamOf, teamStrokes } from './formats.js?v=20270102-1';
import { faces, teamName, telling, tellHTML, usedHTML } from './scramble-view.js?v=20270102-1';
import { cardBefore, scoreWords } from './game-helper.js?v=20270102-1';
import { helpHTML } from './game-helper-view.js?v=20270102-1';
import { avatar } from './avatar.js?v=20270102-1';
import { totals, resultName, holeNumber, MOST_STROKES } from './live.js?v=20270102-1';
import { markHTML } from './marks.js?v=20270102-1';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const range = (n) => Array.from({ length: n }, (_, i) => i);
const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** Points on a button or beside a name: '2 pts', '1 pt', '2½ pts'. */
const pts = (n) => `${number(n)} ${Math.abs(n) === 1 ? 'pt' : 'pts'}`;
const plus = (n) => `${n > 0 ? '+' : ''}${number(n)}`;
/** Against par, as golfers write it. */
export const toPar = (n) => (n === 0 ? 'E' : n > 0 ? `+${n}` : `−${-n}`);
export const WOLF = '<svg class="hb-wolf" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M3 2l6 5h6l6-5-1 11-4 4-4 5-4-5-4-4zM7.5 11.5l3 1.8v-1zM16.5 11.5l-3 1.8v-1z"/></svg>';

/* ------------------------------------------------- how scores are entered: a choice in Settings, kept on this device */

const KEY = 'handi-entry';
export const ENTRY_STYLES = { one: 'One by one', all: 'Everyone' };
let chosen = null; // for a browser that stores nothing
export const entryStyle = () => { try { chosen = localStorage.getItem(KEY) || chosen; } catch { /* no localStorage */ } return chosen === 'all' ? 'all' : 'one'; };
export function setEntryStyle(style) {
  chosen = style;
  try { localStorage.setItem(KEY, style); } catch { /* no localStorage */ }
}

export const newUi = () => ({ cur: null, part: 'strokes', more: null, morePutts: null, edit: false, pick: false, later: false, tell: null, step: null, one: false });
export const everybodyIn = (card, i) => card.players.every((x) => x.strokes[i] !== null);
/** Is the wolf asked now? Not once the scores are in: then the hole only points it out. */
const picking = (card, i, ui) => card.format?.type === 'wolf' && (ui.pick || (!markOn(card, i) && !ui.later && !everybodyIn(card, i)));
export const showsResult = (card, i, ui) => everybodyIn(card, i) && !ui.edit && !picking(card, i, ui) && !telling(card, i, ui);

/* ---------------------------------------------------------------- facts */

/** The two sides on hole `i`, or null when everybody plays alone. */
export function sidesOn(card, i) {
  const all = range(card.players.length);
  const { type, sides } = card.format || {};
  if (type === 'wolf') {
    const mark = markOn(card, i);
    if (!mark) return null;
    const pack = wolfAlone(mark) ? [wolfOn(card, i)] : [wolfOn(card, i), Number(mark)];
    return [pack, all.filter((p) => !pack.includes(p))];
  }
  if (type === 'sixes') return playGame(card).matches[Math.floor(i / 6)].sides;
  if (sides) return [0, 1].map((s) => all.filter((p) => sides[p] === s));
  return type === 'match' || type === 'nassau' ? [[0], [1]] : null;
}
const order = (card, i) => sidesOn(card, i)?.flat() ?? range(card.players.length);
/** Who a score is asked and shown for: every player, or in a scramble the first of each team. */
const askedFor = (card, i) => (teamScore(card) ? teamsOn(card).map(([p]) => p) : order(card, i));
/** Their badge and their name, or those of the team. The name is NOT escaped. */
const face = (card, p) => (teamScore(card) ? faces(card, teamOf(card, p)) : avatar(card.players[p].name, p));
const called = (card, p) => (teamScore(card) ? teamName(card, teamOf(card, p)) : gameNames(card)[p]);
export const current = (card, i, ui) => ui.cur ?? order(card, i).find((p) => card.players[p].strokes[i] === null) ?? order(card, i)[0];

const shotsFor = (card, p, i) => (card.format?.shots ? shotsOn(card, p, i) || 0 : 0);
const MATCHES = ['match', 'nassau'];

/** The net total against par over the holes that count, or null while a par is missing. */
export function netToPar(card, p, at) {
  const holes = range(at);
  return holes.every((i) => card.pars[i] !== null) ? holes.reduce((s, i) => s + net(card, p, i) - card.pars[i], 0) : null;
}

/** What a player has so far, as short as it goes. `game` is the card up to the hole that counts. */
function hasSoFar(game, p) {
  if (!game.format) { const t = totals(game, p); return t.toPar === null ? '' : toPar(t.toPar); }
  const { type } = game.format;
  if (MATCHES.includes(type)) return '';
  const now = standing(game);
  const row = now.rows.find((x) => x.players.includes(p));
  if (type === 'rabbit' && row.detail) return 'Has it';
  if (row.score === '–') return '';
  if (type === 'stroke' || type === 'scramble') { const n = netToPar(game, p, now.counted); return n === null ? row.score : `${toPar(n)}${game.format.shots ? ' net' : ''}`; }
  if (type === 'par' || type === 'bestball') return row.score;
  return type === 'skins' ? many(Number(row.score), 'skin') : `${row.score} ${/^−?1$/.test(row.score) ? 'pt' : 'pts'}`; // the score can be 2½
}

/* ------------------------------------------------------------ the game */

/** What the game says above the scores: a line on how it stands, and one on what this hole can do. */
function gameHTML(card, i, done, help, style) {
  if (!card.format) return '';
  const { type, marks } = card.format;
  const names = gameNames(card);
  const game = done ? card : cardBefore(card, i);
  const now = standing(game);
  const play = playGame(game);
  const left = card.holes - play.at;
  const toGo = left ? `${left} to play` : '';
  const box = (main, small, picture = '', cls = '') => `<div class="hb-game${cls}"><div class="hb-line"><strong>${main}</strong>${help ? help.button : ''}</div>${small ? `<small>${small}</small>` : ''}${picture}</div>`;
  const said = esc(now.result || now.headline);
  // the partner of somebody who is in. Or one player still to score, where the buttons do not say what each score would do
  const hint = !done && help?.now && (style === 'all' || card.format.sides) && !(style === 'one' && MATCHES.concat('highlow', 'vegas').includes(type)) ? esc(`${help.now.main.replace(/ still to score/, '')}: ${help.now.lines[0]}`) : '';
  const guide = done ? '' : hint || esc(help?.main || '');

  if (type === 'match') {
    const [m] = play.matches;
    const up = !m.best ? 0 : m.best === m.sides[0] ? m.up : -m.up;
    return box(esc(m.score), m.over ? '' : hint || `${m.left} to play`, `<div class="hb-rope" aria-hidden="true"><b data-k="rope" style="left:${50 - Math.max(-46, Math.min(46, up * 11))}%"></b></div>`);
  }
  if (type === 'stroke') {
    const least = Math.min(...play.totals);
    const most = Math.max(8, ...play.totals.map((v) => v - least));
    const seen = {};
    const field = range(card.players.length).sort((a, b) => play.totals[b] - play.totals[a]).map((p) => {
      const v = play.totals[p] - least;
      const k = (seen[v] = (seen[v] ?? -1) + 1);
      return `<span class="hb-at" data-k="f${p}" style="left:calc(${100 - (v / most) * 100}% - ${k * 21 + 8}px)">${avatar(card.players[p].name, p)}</span>`;
    });
    return box(said || 'All level', toGo, `<div class="hb-field" aria-hidden="true">${field.join('')}</div>`);
  }
  if (type === 'skins') {
    const hole = done && play.holes[i];
    const n = hole && hole.winners.length ? playGame(cardBefore(card, i)).carried + 1 : play.carried + (done ? 0 : 1);
    return box(hole ? (hole.winners.length ? `${esc(names[hole.winners[0]])} has the pot` : `${n} in the pot`) : `${many(n, 'skin')} on this hole`, done ? said : hint || (n > 1 ? 'Win it alone to take them all' : 'Win it alone to take it'), `<span class="hb-coins" aria-hidden="true">${'<i></i>'.repeat(Math.min(n, 9))}</span>`, ' skins');
  }
  if (type === 'wolf') {
    const wolf = esc(names[wolfOn(card, i)]);
    const mark = markOn(card, i);
    const others = card.players.length > 3 ? 'the others get' : 'they get';
    const change = `<button type="button" class="link-btn" data-live-pick>${mark ? 'Change' : 'Pick the partner'}</button>`;
    const top = (main, small, cls = '') => `<div class="hb-game${cls}">${cls ? WOLF : ''}<div><div class="hb-line"><strong>${main}</strong>${change}${help ? help.button : ''}</div><small>${small}</small></div></div>`;
    if (!mark) return top(`${wolf} is the wolf`, 'Counts once the wolf’s pick is in');
    const { pair, againstPair, alone, againstAlone, blind, againstBlind } = pointsOf(card.format);
    if (wolfAlone(mark)) return top(`${wolf} ${mark === BLIND ? 'went blind' : 'plays alone'}`, done ? said : mark === BLIND ? `Win ${many(blind, 'point')}, or ${others} ${againstBlind} each` : `Win ${many(alone, 'point')}, or ${others} ${againstAlone} each`, ' solo');
    return top(`${wolf} and ${esc(names[Number(mark)])} together`, done ? said : `Win ${many(pair, 'point')} each, or ${card.players.length > 3 ? `the others get ${againstPair} each` : `the other gets ${againstPair}`}`);
  }
  // every other game: how it stands, and the one thing to know about this hole
  return said ? box(said, guide.startsWith(`${said}. `) ? guide.slice(said.length + 2) : guide) : box(guide || esc(now.name), done ? '' : esc(help?.lines[0] || ''));
}

/** The wolf's choices, in the order they come up on the tee. */
function wolfPickHTML(card, i, ui) {
  const names = gameNames(card);
  const full = fullNames(card);
  const wolf = wolfOn(card, i);
  const first = card.format.wolfFirst;
  const mark = markOn(card, i);
  const others = wolfOrder(card, i).filter((p) => p !== wolf);
  const on = (value) => `aria-pressed="${mark === value}" data-live-wolf="${value}"`;
  const worth = (a, b) => `<span class="worth"><b>Win ${a}</b>or lose ${b}</span>`;
  const against = others.length > 2 ? 'all three' : 'both';
  const { pair, againstPair, alone, againstAlone, blind, againstBlind } = pointsOf(card.format);
  const place = ['1st', '2nd', '3rd', '4th'].slice(first ? 1 : 0);
  return `<section class="hb-pick" aria-label="The wolf’s pick"><h3>${WOLF}<span>${esc(names[wolf])} is the wolf</span></h3>
    <h4>Before anyone tees off</h4><button type="button" class="way blind" ${on(BLIND)}><span><b>Go blind</b>${esc(names[wolf])} tees off first, alone against ${against}</span>${worth(blind, `${againstBlind} each`)}</button>
    <h4>Or watch the others tee off, then pick a partner<span>Win ${pair} each, or lose ${againstPair}${others.length > 2 ? ' each' : ''}</span></h4><div class="mates">${others.map((p, k) => `<button type="button" ${on(String(p))} aria-label="${esc(full[p])} is the partner">${avatar(card.players[p].name, p)}<b>${esc(names[p])}</b><small>${k ? '' : 'Tees off '}${place[k]}</small></button>`).join('')}</div>
    <h4>Nobody good enough?</h4><button type="button" class="way" ${on('x')}><span><b>Play alone</b>${esc(names[wolf])} against ${against}</span>${worth(alone, `${againstAlone} each`)}</button>
    ${ui.pick ? '' : '<button type="button" class="link-btn" data-live-later>Score first, pick later</button>'}</section>`;
}

/* ---------------------------------------------------------- the buttons */

const key = (data, on, text, { cls = '', label = '', off = false } = {}) => `<button type="button" class="hb-k ${cls}" aria-pressed="${on}" ${data}${label ? ` aria-label="${esc(label)}"` : ''}${off ? ' disabled' : ''}>${text}</button>`;
const SHORT = { 'Double bogey': 'Double', 'Triple bogey': 'Triple', 'Hole in one': 'Ace' };

/** The five likely scores, and the rest behind the dots. `words` says under each what it is, or does to the game. */
function scoreKeys(card, i, p, ui, name, words) {
  const par = card.pars[i];
  const near = range(5).map((k) => (par ?? 4) - 1 + k);
  const now = card.players[p].strokes[i];
  const rest = range(MOST_STROKES).map((k) => k + 1).filter((v) => !near.includes(v));
  const data = (v) => `data-live-score="${p}:${v}"`;
  if (ui.more === p) return rest.map((v) => key(data(v), now === v, v, { label: `${name}, ${many(v, 'stroke')}` })).join('') + key('data-live-more=""', false, 'Back');
  const said = words ? scoreWords(card, i, p, near) : {};
  const under = (v) => { const result = resultName(v, par); return words ? said[v] || SHORT[result] || result : v === par ? 'Par' : ''; };
  const other = rest.includes(now);
  return near.map((v) => { const small = under(v); return key(data(v), now === v, `${v}${small ? `<small>${esc(small)}</small>` : ''}`, { cls: v === par ? 'par' : '', label: `${name}, ${[v, resultName(v, par), said[v]].filter(Boolean).join(', ')}` }); }).join('')
    + key(`data-live-more="${p}"`, other, other ? now : '···', { cls: 'etc', label: other ? `${name}, ${now}. More scores` : 'More scores' });
}

function puttKeys(card, i, p, ui, name) {
  const now = card.players[p].putts[i];
  const strokes = card.players[p].strokes[i] ?? 99;
  const one = (v) => key(`data-live-putts="${p}:${v}"`, now === v, v, { label: `${name}, ${many(v, 'putt')}`, off: v > strokes });
  if (ui.morePutts === p) return [4, 5, 6, 7, 8, 9, 10].map(one).join('');
  return [0, 1, 2, 3].map(one).join('') + key(`data-live-more-putts="${p}"`, now > 3, now > 3 ? now : '4+', { label: now > 3 ? `${name}, ${now} putts, change` : '4 putts or more', off: strokes < 4 });
}

const SIDES = [['left', -42], ['centre', 0], ['right', 42]];
const fairwayKeys = (card, i, p, name, drawn) =>
  SIDES.map(([side, turn]) => key(`data-live-side="${side}" data-player="${p}"`, card.players[p].fairways[i] === side, drawn ? `<svg viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${turn}deg)"><path d="M12 20V5M6 11l6-6 6 6"/></svg>` : side[0].toUpperCase() + side.slice(1), { label: `${name}, fairway ${side}` })).join('');

/** What is entered but not finished can be cleared; what is finished can be looked at. */
function sideLink(card, i) {
  if (everybodyIn(card, i)) return '<button type="button" class="link-btn" data-live-result>See the result</button>';
  const any = card.players.some((x) => x.strokes[i] !== null || x.putts[i] !== null || x.fairways[i] !== null || x.lost?.[i]) || Boolean(card.format?.marks?.[i]);
  return any ? '<button type="button" class="link-btn" data-live-clear aria-label="Clear this hole">Clear</button>' : '';
}

/** The players are the scoreboard: what they have, and their score on this hole. */
function tabsHTML(card, i, ui) {
  if (card.players.length < 2) return '';
  const team = teamScore(card);
  if (team && !card.format.sides) return ''; // one team: the game above says it already
  const names = gameNames(card);
  const full = team ? card.players.map((_, p) => called(card, p)) : fullNames(card);
  const sides = sidesOn(card, i);
  const cur = ui.tell ?? current(card, i, ui);
  const game = cardBefore(card, i);
  const wolf = card.format?.type === 'wolf' ? wolfOn(card, i) : -1;
  const tab = (p) => {
    const now = card.players[p].strokes[i];
    const shots = shotsFor(card, p, i);
    const has = hasSoFar(game, p);
    const inWords = shots ? `${shots > 0 ? '+' : '−'}${many(Math.abs(shots), 'shot')}` : '';
    const small = has || inWords;
    return `<button type="button" class="hb-tab" aria-pressed="${p === cur}" data-live-cur="${p}" aria-label="${esc([full[p], now === null ? '' : String(now), has, inWords, p === wolf ? 'the wolf' : ''].filter(Boolean).join(', '))}"><span class="r">${face(card, p)}${now !== null ? markHTML(now, card.pars[i]) : shots && has ? `<span class="shot" data-shots="${p}">${shots > 0 ? '+' : '−'}${Math.abs(shots)}</span>` : ''}</span><b><span>${esc(team ? called(card, p) : names[p])}</span>${p === wolf ? WOLF : ''}</b><small>${esc(small)}</small></button>`;
  };
  return `<div class="hb-tabs">${(sides || [range(card.players.length)]).map((side) => (team ? side.slice(0, 1) : side).map(tab).join('')).join('<em>v</em>')}</div>`;
}

/** One player at a time. The score is the last thing asked, and brings the next player. */
function onePad(card, i, ui) {
  const p = current(card, i, ui);
  const x = card.players[p];
  const name = called(card, p);
  const team = teamScore(card); // no fairway and no lost balls: those are somebody's own
  const lost = x.lost?.[i] || 0;
  const balls = !card.extras || team ? '' : `<div class="hb-lost">${lost ? `<button type="button" data-live-balls="${p}:${lost - 1}" aria-label="One lost ball less">−</button>` : ''}<button type="button" class="${lost ? 'has' : ''}" data-live-balls="${p}:${lost + 1}"${lost ? ` aria-label="${many(lost, 'ball')} lost. One more"` : ''}>${lost ? `${lost} lost` : '+ Lost ball'}</button></div>`;
  const open = ui.morePutts === p;
  const stats = !card.extras ? '' : `<div class="hb-stats"><div${open || team ? ' hidden' : ''}><span>Fairway</span>${card.pars[i] === 3 ? '<p>None on a par 3</p>' : `<div class="hb-fw" role="group" aria-label="Fairway">${fairwayKeys(card, i, p, name, true)}</div>`}</div><div><span>Putts${open ? ' <button type="button" class="link-btn" data-live-more-putts="">Back</button>' : ''}</span><div class="hb-pu${open ? ' hi' : ''}" role="group" aria-label="Putts">${puttKeys(card, i, p, ui, name)}</div></div></div>`;
  return `<section class="hb-pad hb-one${card.extras ? '' : ' bare'}" aria-label="Score of ${esc(name)}"><div class="hb-who"><h3 tabindex="-1">${esc(name)}</h3>${sideLink(card, i)}${balls}</div>${stats}<div class="hb-sc${ui.more === p ? ' rest' : ''}" role="group" aria-label="Score">${scoreKeys(card, i, p, ui, name, true)}</div></section>`;
}

const PARTS = [['strokes', 'Score'], ['putts', 'Putts'], ['fairways', 'Fairway'], ['lost', 'Lost']];
export const partsOf = (card, i) => (card.extras ? PARTS.filter(([part]) => (teamScore(card) ? part === 'strokes' || part === 'putts' : part !== 'fairways' || card.pars[i] !== 3)) : PARTS.slice(0, 1));

/** Everybody's score, then everybody's putts, and so on. */
function allPad(card, i, ui) {
  const parts = partsOf(card, i);
  const part = parts.some(([k]) => k === ui.part) ? ui.part : 'strokes';
  const names = card.players.map((_, p) => called(card, p));
  const game = cardBefore(card, i);
  const keys = {
    strokes: (p) => scoreKeys(card, i, p, ui, names[p], false),
    putts: (p) => puttKeys(card, i, p, ui, names[p]),
    fairways: (p) => fairwayKeys(card, i, p, names[p], false),
    lost: (p) => range(5).map((v) => key(`data-live-balls="${p}:${v}"`, (card.players[p].lost?.[i] ?? null) === v, v, { label: `${names[p]}, ${many(v, 'ball')} lost` })).join(''),
  };
  const sides = sidesOn(card, i);
  const row = (p) => {
    const now = card.players[p].strokes[i];
    const shots = shotsFor(card, p, i);
    return `<div class="hb-row${sides && p === sides[1][0] ? ' side' : ''}" role="group" aria-label="${esc(names[p])}"><p>${face(card, p)}<b>${esc(names[p])}</b>${part !== 'strokes' && now !== null ? markHTML(now, card.pars[i]) : ''}${part === 'strokes' && shots ? `<span class="shot" data-shots="${p}">${shots > 0 ? '+' : '−'}${many(Math.abs(shots), 'shot')}</span>` : ''}<span class="has">${esc(hasSoFar(game, p))}</span></p><div class="${ui.more === p && part === 'strokes' ? 'rest' : ''}">${keys[part](p)}</div></div>`;
  };
  const tabs = parts.length > 1 ? `<div class="hb-seg" role="group" aria-label="What to enter">${parts.map(([k, text]) => `<button type="button" aria-pressed="${part === k}" data-live-part="${k}">${text}</button>`).join('')}</div>` : '';
  return `<section class="hb-pad hb-all" aria-label="Scores">${tabs}${askedFor(card, i).map(row).join('')}<div class="hb-side">${sideLink(card, i)}</div></section>`;
}

/* ---- bingo bango bongo: who got the three points */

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
  const worth = hasOwnPoints(card.format) ? Object.values(pointsOf(card.format)) : null; // only said when it is not 1 each
  const rows = POINTS.map((what, k) => {
    const buttons = card.players.map((_, p) => {
      const on = mark[k] === String(p);
      return `<button type="button" class="${on ? 'on' : ''}" aria-pressed="${on}" data-live-bingo="${k}" data-player="${p}" aria-label="${esc(names[p])}"><span class="lv-avatar p${p}" aria-hidden="true">${esc(short[p])}</span></button>`;
    });
    return `<div class="gm-point${mark[k] === '-' ? '' : ' given'}" role="group" aria-label="${what}"><span>${what}${worth ? `, ${pts(worth[k])}` : ''}</span><div>${buttons.join('')}</div></div>`;
  });
  return `<section class="gm-marks gm-bingo">${rows.join('')}</section>`;
}

/** The points marked on a hole after a tap. A second tap on the same player takes it off again. */
export function bingoMark(card, i, k, p) {
  const mark = [...(card.format.marks[i] || '---')];
  mark[k] = mark[k] === String(p) ? '-' : String(p);
  return mark.join('') === '---' ? '' : mark.join('');
}

/* ----------------------------------------------------------- the result */

/** What the hole gave a player, in the words of the game. */
function gained(card, i, p, hole) {
  if (!hole) return '';
  const { type, shots } = card.format;
  const got = hole.points?.[p];
  if (type === 'skins') return hole.winners.includes(p) ? many(playGame(cardBefore(card, i)).carried + 1, 'skin') : '';
  if (type === 'rabbit') return playGame(cardBefore(card, i + 1)).holder === p ? 'Rabbit' : '';
  if (type === 'par') return plus(got);
  if (['stableford', 'nines'].includes(type)) return pts(got);
  if (['wolf', 'bingo', 'highlow', 'vegas'].includes(type)) return got ? `+${pts(got)}` : '';
  return shots ? `net ${net(card, p, i)}` : '';
}
/** The lines of the explanation that the rows do not say already. */
const WHY = { stableford: () => [], par: () => [], stroke: () => [], scramble: () => [], nines: (x) => x.slice(1), vegas: (x) => x.slice(0, 1), match: versus, nassau: versus, sixes: versus, wolf: versus, skins: lowest, rabbit: lowest };
/** The best score of each side, in place of who made them. */
function versus([, ...rest], card, i) {
  const best = sidesOn(card, i).map((side) => Math.min(...side.map((p) => net(card, p, i)))).sort((a, b) => a - b);
  return [`Best ${card.format.shots ? 'net ' : ''}scores: ${best.join(' against ')}.`, ...rest];
}
function lowest([, ...rest], card, i) {
  const nets = card.players.map((_, p) => net(card, p, i));
  const low = Math.min(...nets);
  const who = gameNames(card).filter((_, p) => nets[p] === low);
  const score = card.format.shots ? `net ${low}` : low;
  return [who.length > 1 ? `${listed(who)} ${who.length > 2 ? 'all' : 'both'} made ${score}.` : `${score} was best, and nobody matched it.`.replace(/^n/, 'N'), ...rest];
}

function resultHTML(card, i, help) {
  const team = teamScore(card);
  const names = card.players.map((_, p) => (team ? called(card, p) : gameNames(card)[p]));
  const { format } = card;
  const hole = format && playGame(cardBefore(card, i + 1)).holes[i];
  const alone = card.players.length === 1;
  const title = help?.result?.main || (alone ? resultName(card.players[0].strokes[i], card.pars[i]) : '') || `Hole ${holeNumber(card, i)} is in`;
  const lines = help?.result ? (hole && WHY[format.type] ? WHY[format.type](help.result.lines, card, i) : help.result.lines) : [];
  const rows = askedFor(card, i).map((p) => {
    const x = card.players[p];
    const stats = [x.putts[i] !== null ? many(x.putts[i], 'putt') : '', card.pars[i] !== 3 && x.fairways[i] ? { left: 'left', centre: 'fairway hit', right: 'right' }[x.fairways[i]] : '', x.lost?.[i] ? `${x.lost[i]} lost` : ''].filter(Boolean).join(', ');
    const small = stats || (card.extras ? `Add putts${card.pars[i] === 3 || team ? '' : ' and fairway'}` : '');
    return `<li class="${hole?.winners.includes(p) && !(team && !format.sides) ? 'won' : ''}"><button type="button" data-live-fix="${p}" aria-label="Change ${esc(names[p])}, ${x.strokes[i]}">${face(card, p)}<span class="n"><b>${esc(names[p])}</b>${small ? `<small>${small}</small>` : ''}</span>${markHTML(x.strokes[i], card.pars[i])}${format && !(team && !format.shots) ? `<span class="gain">${esc(gained(card, i, p, hole))}</span>` : ''}</button>${team ? usedHTML(card, i, p) : ''}</li>`;
  });
  const next = format?.type === 'wolf' && i < card.holes - 1 ? `Next wolf: ${wolfKnown(card, i + 1) ? esc(names[wolfOn(card, i + 1)]) : 'whoever is last on points'}` : team ? 'Tap anything to change it' : 'Tap a player to change something';
  return `<section class="hb-res gh-result${hole ? ' done' : ''}"><h3 tabindex="-1">${esc(title)}</h3>${lines.map((x) => `<p>${esc(x)}</p>`).join('')}${bingoHTML(card, i)}<ul>${rows.join('')}</ul></section>
    <div class="hb-under"><span>${next}</span><button type="button" class="link-btn" data-live-clear>Clear this hole</button></div>${hole ? lastHoles(card, i) : ''}`;
}

/** The last five holes, for a phone tall enough. */
function lastHoles(card, i) {
  const { holes } = playGame(cardBefore(card, i + 1));
  const { type } = card.format;
  const alone = teamScore(card) && !card.format.sides; // one team against the course: its scores, and nobody who won
  const from = Math.max(0, i - 4);
  const list = range(i - from + 1).map((k) => from + k).filter((h) => holes[h]);
  const strokes = (h) => teamStrokes(card, teamOf(card, 0), h);
  const word = (h) => {
    const { winners, points } = holes[h];
    if (alone) { const said = resultName(strokes(h), card.pars[h]); return SHORT[said] || said || 'Strokes'; }
    if (!winners.length) return type === 'skins' ? 'Carried' : type === 'match' || type === 'nassau' || type === 'sixes' ? 'Halved' : 'Tied';
    if (type === 'skins') return many(playGame(cardBefore(card, h)).carried + 1, 'skin');
    if (!points) return 'Won';
    if (['stroke', 'bestball', 'scramble'].includes(type)) return String(points[winners[0]]);
    return type === 'par' ? plus(points[winners[0]]) : pts(points[winners[0]]);
  };
  return `<section class="hb-last"><h4>Last holes</h4><div>${list.map((h) => `<button type="button" data-live-go="${holeNumber(card, h)}" aria-label="Hole ${holeNumber(card, h)}: ${esc(alone ? `${strokes(h)}, ${word(h)}` : holes[h].winners.length ? listed(holes[h].winners.map((p) => gameNames(card)[p])) : word(h))}"><span>${holeNumber(card, h)}</span><span class="ws">${alone ? markHTML(strokes(h), card.pars[h]) : holes[h].winners.length ? holes[h].winners.map((p) => avatar(card.players[p].name, p)).join('') : '='}</span><span>${word(h)}</span></button>`).join('')}${'<i></i>'.repeat(5 - list.length)}</div></section>`;
}

/* ------------------------------------------------------------ together */

/** Everything between the notices and the bar at the bottom. `help` is gameHelp(), and null for a card without a game. */
export function boardHTML(card, i, ui, help, style = entryStyle()) {
  if (picking(card, i, ui)) return wolfPickHTML(card, i, ui);
  const done = showsResult(card, i, ui);
  const more = help && helpHTML(help, card.format.type, card.format.points);
  const top = gameHTML(card, i, done, help && { button: more.button, main: help.tee.main, lines: help.tee.lines, now: help.now }, style) + (more?.panel || '');
  if (telling(card, i, ui)) return top + tabsHTML(card, i, ui) + tellHTML(card, i, ui);
  if (teamScore(card) && !card.format.sides) style = 'one'; // one score to enter, however scores are entered
  return top + (done ? resultHTML(card, i, help) : style === 'all' ? allPad(card, i, ui) : tabsHTML(card, i, ui) + onePad(card, i, ui));
}
