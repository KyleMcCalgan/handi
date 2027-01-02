// What the stats of all games are counted with (js/game-card-stats.js, js/games-record.js and the files next to this one). Pure, no DOM.

import { ENOUGH } from '../versus.js?v=20270102-1';
import { pointsOf, hasOwnPoints } from '../formats.js?v=20270102-1';

export { ENOUGH }; // games before somebody is named the best or the toughest
export const ENOUGH_HOLES = 8; // holes before a rate per hole is ranked or named
export const YOU = 'you';
export const FEWEST = 3; // holes that count on one card, before there is anything to say

export const range = (n) => Array.from({ length: n }, (_, i) => i);
export const sum = (a) => a.reduce((s, v) => s + v, 0);
export const at = (map, key, make) => map.get(key) || map.set(key, make()).get(key);

/* ------------------------------------------------------------- one card */

export const each = (card, fn) => card.players.map((_, p) => fn(p));

/** Everybody with the highest of `values`, as { players, n }, or null when that is below `least` or all have the same. */
export function most(values, least) {
  const n = Math.max(...values);
  const players = values.flatMap((v, p) => (v === n ? [p] : []));
  return n < least || players.length === values.length ? null : { players, n };
}

/** What each player scored on the holes they won, before handicap shots: [under par, par, over par]. null for only a hole or two. */
export function wonWith(card, wins) {
  const known = wins.filter(({ i }) => card.pars[i] !== null);
  if (known.length < FEWEST) return null;
  const table = each(card, () => [0, 0, 0]);
  for (const { i, p } of known) table[p][Math.sign(card.players[p].strokes[i] - card.pars[i]) + 1]++;
  return table;
}

/** The longest runs of holes that pass, all of the same length: [{ n, from, to }]. */
export function longest(holes, passes) {
  const runs = [];
  let run = null;
  for (const h of holes) {
    if (!passes(h)) { run = null; continue; }
    if (!run) runs.push((run = { n: 0, from: h.hole }));
    run.n++;
    run.to = h.hole;
  }
  const n = Math.max(0, ...runs.map((x) => x.n));
  return runs.filter((x) => x.n === n);
}

/* ------------------------------------------------------------ many cards */

export const ofType = (games, type) => games.filter((x) => x.type === type && x.facts);

export const none = () => ({ games: 0, won: 0, tied: 0, lost: 0 });
export function add(tally, result) {
  tally.games++;
  tally[result]++;
  return tally;
}
export const tallyOf = (results) => results.reduce(add, none());
export const rate = (x) => x.won / x.games;

/** The one with the highest `value`, or null when it is shared or there is nobody to compare with. */
export function sole(list, value) {
  if (list.length < 2) return null;
  const [first, second] = [...list].sort((a, b) => value(b) - value(a));
  return value(first) > value(second) ? first : null;
}

/** The people of a board, best first, with the same `rank` for the same value. Whoever has too few games or holes for it comes after, by how many they have. */
export function ranked(list, { value, sample, enough }) {
  const rows = list.filter((x) => sample(x) > 0).map((x) => ({ ...x, value: value(x), sample: sample(x), enough: sample(x) >= enough }));
  rows.sort((a, b) => b.enough - a.enough || (a.enough ? b.value - a.value || b.sample - a.sample : b.sample - a.sample) || (a.key === YOU ? -1 : b.key === YOU ? 1 : a.key.localeCompare(b.key)));
  return rows.map((x) => ({ ...x, rank: x.enough ? 1 + rows.filter((o) => o.enough && o.value > x.value).length : 0 }));
}

export const values = (map) => [...map].map(([key, x]) => ({ key, ...x }));

/** You with somebody and against somebody: { partners, opponents } as [{ key, games, won, tied, lost, theirs }], most games first. */
export function company(games) {
  const partners = new Map();
  const opponents = new Map();
  for (const { people, side, me, results } of games) {
    people.forEach((x, p) => {
      if (!x || p === me) return;
      const together = side[p] === side[me];
      const tally = add(at(together ? partners : opponents, x.key, () => ({ ...none(), theirs: 0 })), results[me]);
      if (!together && results[p] === 'won') tally.theirs++;
    });
  }
  const often = (a, b) => b.games - a.games || b.won - a.won || a.key.localeCompare(b.key);
  return { partners: values(partners).sort(often), opponents: values(opponents).sort(often) };
}

/** Games won by everybody, you too. */
export function everybody(games) {
  const all = new Map();
  for (const { people, results } of games) people.forEach((x, p) => x && add(at(all, x.key, none), results[p]));
  return values(all);
}

export const enoughOf = (list) => list.filter((x) => x.games >= ENOUGH);

/** What can be said about whom you play with: whoever wins more against you than you do, the other way round, and your best partner. */
export function standouts({ partners, opponents }) {
  const ahead = (x) => (x.won - x.theirs) / x.games;
  const list = enoughOf(opponents);
  const [toughest, easiest] = [sole(list, (x) => -ahead(x)), sole(list, ahead)];
  const partner = sole(enoughOf(partners), rate);
  return { toughest: toughest && ahead(toughest) < 0 ? toughest : null, easiest: easiest && ahead(easiest) > 0 ? easiest : null, partner: partner?.won ? partner : null };
}

/** The rounds with the points that most of them were played for, the usual ones when it is even: only those can be added up. */
export function samePoints(games) {
  const sets = new Map();
  for (const x of games) at(sets, Object.values(pointsOf(x.card.format)).join(), () => []).push(x);
  const [most = []] = [...sets.values()].sort((a, b) => b.length - a.length || hasOwnPoints(a[0].card.format) - hasOwnPoints(b[0].card.format));
  return { list: new Set(most), rounds: most.length, own: Boolean(most.length && hasOwnPoints(most[0].card.format)) };
}
