// Whose shots a team used in a scramble, on the hole screen: the steps of a hole, one tap on a player for each, and the row that shows
// them afterwards. Strings only: js/hole-view.js puts them in place, js/live-view.js hears the buttons, and the marks themselves are in
// js/scramble.js. The looks are at the end of css/games.css (.sb-*).
//
// `ui` (js/hole-view.js) has `tell`, the first player of the team whose shots are asked, or null, and `step`, the shot that is asked.
// Buttons: data-live-shot="step" + data-live-of="player" asks a step, data-live-by="place or -" answers it, data-live-tell="player"
// starts, data-live-skip stops.

import { gameNames, fullNames, listed, teamsOn, teamOf, teamScore, teamStrokes, shotsUsed } from './formats.js?v=20261229-5';
import { NOT_TOLD, stepNames } from './scramble.js?v=20261229-5';
import { avatar } from './avatar.js?v=20261229-5';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const NONE = '<span class="lv-avatar sb-none" aria-hidden="true"></span>';
const nth = (n) => (n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

/** The players of a team as their badges, one over the other. */
export const faces = (card, places) => `<span class="sb-faces">${places.map((p) => avatar(card.players[p].name, p)).join('')}</span>`;
/** What a team is called where its players are not to be seen. NOT escaped. */
export const teamName = (card, places) => (teamsOn(card).length < 2 ? 'Team score' : listed(places.map((p) => gameNames(card)[p])));

/** Is somebody being asked whose shots were used? Not without a score: that says how many there were. */
export const telling = (card, i, ui) => teamScore(card) && ui.tell !== null && ui.tell !== undefined && teamStrokes(card, teamOf(card, ui.tell), i) !== null;

/** Whose shots the team of player `p` used on hole `i`: a place for each stroke, -1 where it was not told. */
function used(card, p, i) {
  const team = teamsOn(card).findIndex((t) => t.includes(p));
  return shotsUsed(card, i)[team] || Array(teamStrokes(card, teamOf(card, p), i)).fill(-1);
}
/** Those shots as a row of badges, the tee shot first, for the hole's line on a scorecard. '' when nothing was told. */
export function listOfShots(card, i, team) {
  const list = shotsUsed(card, i)[team];
  const full = fullNames(card);
  return list ? `<span class="sb-list">${list.map((p) => `<span>${p < 0 ? NONE : avatar(card.players[p].name, p)}</span>`).join('')}</span><span class="rs-hidden">${esc(list.map((p) => (p < 0 ? 'not told' : full[p])).join(', '))}</span>` : '';
}
const stepsOf = (card, p, i) => stepNames(teamStrokes(card, teamOf(card, p), i), card.players[p].putts[i]);

/** The steps of a hole as buttons, with whoever's shot it was. `now` is the one that is asked. */
function stepsHTML(card, p, i, now = -1) {
  const full = fullNames(card);
  const steps = stepsOf(card, p, i);
  const who = used(card, p, i);
  const wide = Math.ceil(steps.length / Math.ceil(steps.length / 5)); // no more than five in a row, and rows that are alike
  return `<div class="sb-steps" style="--n:${wide}" role="group" aria-label="Shots of the hole">${steps.map((name, k) => `<button type="button" aria-pressed="${k === now}" data-live-shot="${k}" data-live-of="${p}" aria-label="${name}, ${who[k] < 0 ? 'not told' : esc(full[who[k]])}">${who[k] < 0 ? NONE : avatar(card.players[who[k]].name, who[k])}<span>${name}</span></button>`).join('')}</div>`;
}

/** The question: one tap on a player for each shot. It moves on by itself, and the next hole is always one tap away below it. */
export function tellHTML(card, i, ui) {
  const p = ui.tell;
  const team = teamOf(card, p);
  const names = gameNames(card);
  const full = fullNames(card);
  const steps = stepsOf(card, p, i);
  const step = Math.min(ui.step ?? 0, steps.length - 1);
  const name = steps[step];
  const ask = name === 'Tee shot' ? 'Whose tee shot?' : name === 'Holed' ? 'Who holed it?' : name === 'Putt' ? 'Whose putt?' : `Whose ${nth(step + 1)} shot?`;
  const now = used(card, p, i)[step];
  const by = team.map((q) => `<button type="button" aria-pressed="${now === q}" data-live-by="${q}" aria-label="${esc(full[q])}, ${name.toLowerCase()}">${avatar(card.players[q].name, q)}<b>${esc(names[q])}</b></button>`);
  return `<section class="hb-pad sb-tell" aria-label="Whose shots"><div class="hb-who"><h3 tabindex="-1">${ask}</h3><button type="button" class="link-btn" data-live-skip>Skip</button></div>
    ${stepsHTML(card, p, i, step)}<div class="sb-by" role="group" aria-label="${ask}">${by.join('')}<button type="button" data-live-by="${NOT_TOLD}" aria-label="Nobody, ${name.toLowerCase()}">${NONE}<b>Nobody</b></button></div>
    <div class="sb-foot"><span>A penalty stroke is nobody’s shot</span><button type="button" class="link-btn" data-live-fix="${p}">Change score</button></div></section>`;
}

/** What was told, below the score of a team once the hole is in. A tap on a shot changes it. */
export function usedHTML(card, i, p) {
  if (shotsUsed(card, i)[teamsOn(card).findIndex((t) => t.includes(p))]) return stepsHTML(card, p, i);
  return `<button type="button" class="link-btn sb-ask" data-live-tell="${p}">Whose shots did you use?</button>`;
}
