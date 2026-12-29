// The stats of the game on one scorecard: wolf, skins and matchplay. Pure sums over what js/game-facts.js tells, no DOM
// (tests/game-card-stats.test.js). js/game-card-stats-view.js draws them. Players are places on the card (0 to 3), and `hole` is the
// number on the card. Points can be anything a group chose, also 0, so who won a hole always comes from the winners.

import { gameFacts } from './game-facts.js?v=20261229-4';
import { net } from './formats.js?v=20261229-4';

const FEWEST = 3; // holes that count, before there is anything to say
const sum = (a) => a.reduce((s, v) => s + v, 0);
const each = (card, fn) => card.players.map((_, p) => fn(p));

/** The stats of a card: { type, counted, … } with what its game adds below. null for the other games, and after too few holes. */
export function cardStats(card) {
  const told = gameFacts(card);
  if (!told?.facts || told.counted < FEWEST) return null;
  const { type, name, counted, facts } = told;
  return { type, name, counted, ...{ wolf, skins, match }[type](card, facts) };
}

/** Everybody with the highest of `values`, as { players, n }, or null when that is below `least` or all have the same. */
function most(values, least) {
  const n = Math.max(...values);
  const players = values.flatMap((v, p) => (v === n ? [p] : []));
  return n < least || players.length === values.length ? null : { players, n };
}

/**
 * picks    [wolf][partner]: how often. `picked` adds them up for the partner, and `alone` has the holes without one, blind or not
 * most     who was picked most, all of them when level: { players, n } or null
 * from     where each player's points came from: { pair, alone: as the wolf, partner: picked by the wolf, against: beating the wolf, total }
 * record   each player as the wolf, by `pair`, `alone` and `blind`: [won, lost, tied]
 * pair     the wolf and partner who won most together, whoever was the wolf: { players, won, of } or null
 * biggest  the one hole that paid a player more than any other: { hole, how, wolfWon, winners, n } or null
 * wolfWon, tied   holes
 */
function wolf(card, { holes }) {
  const picks = each(card, () => each(card, () => 0));
  const alone = each(card, () => 0);
  const from = each(card, () => ({ pair: 0, alone: 0, partner: 0, against: 0, total: 0 }));
  const record = each(card, () => ({ pair: [0, 0, 0], alone: [0, 0, 0], blind: [0, 0, 0] }));
  const pairs = new Map();
  for (const h of holes) {
    record[h.wolf][h.how][h.won === null ? 2 : h.won ? 0 : 1]++;
    if (h.how === 'pair') {
      picks[h.wolf][h.partner]++;
      const players = [h.wolf, h.partner].sort();
      const pair = pairs.get(players.join()) || { players, won: 0, of: 0 };
      pair.of++;
      if (h.won) pair.won++;
      pairs.set(players.join(), pair);
    } else alone[h.wolf]++;
    for (const p of h.winners) {
      from[p][p === h.wolf ? (h.how === 'pair' ? 'pair' : 'alone') : p === h.partner ? 'partner' : 'against'] += h.points[p];
      from[p].total += h.points[p];
    }
  }
  const picked = each(card, (p) => sum(picks.map((row) => row[p])));
  // as many wins from fewer holes is better. Still level: nobody is the best
  const [best, next] = [...pairs.values()].sort((a, b) => b.won - a.won || a.of - b.of);
  const pays = holes.map((h) => Math.max(...h.points));
  const top = Math.max(...pays);
  const big = holes[pays.indexOf(top)];
  return {
    picks, picked, alone, from, record, most: most(picked, 2),
    pair: best?.won >= 2 && !(next?.won === best.won && next.of === best.of) ? best : null,
    biggest: top > 0 && holes.length >= 6 && pays.filter((n) => n === top).length === 1 ? { hole: big.hole, how: big.how, wolfWon: big.won, winners: big.winners, n: top } : null,
    wolfWon: holes.filter((h) => h.won).length, tied: holes.filter((h) => h.won === null).length,
  };
}

/** What each player scored on the holes they won, before handicap shots: [under par, par, over par]. null for only a hole or two. */
function wonWith(card, wins) {
  const known = wins.filter(({ i }) => card.pars[i] !== null);
  if (known.length < FEWEST) return null;
  const table = each(card, () => [0, 0, 0]);
  for (const { i, p } of known) table[p][Math.sign(card.players[p].strokes[i] - card.pars[i]) + 1]++;
  return table;
}

/**
 * pots     what each player won, in order: [[{ hole, size }]]
 * skins    each player's skins
 * biggest  { size, pots: [{ player, hole }] }, all of that size, or null when no skin was carried
 * average  skins in a pot, or null before one is won
 * won, tied, left    holes won and tied, and skins nobody has (yet)
 * drought  who went longest without winning a hole: { players, n, from, to: of the first of them } or null
 * scores   see wonWith()
 */
function skins(card, { holes, left }) {
  const won = holes.filter((h) => h.winner >= 0);
  const pots = each(card, (p) => won.filter((h) => h.winner === p).map(({ hole, size }) => ({ hole, size })));
  const size = Math.max(0, ...won.map((h) => h.size));
  const waits = each(card, (p) => longest(holes, (h) => h.winner !== p)[0] || { n: 0 });
  const wait = most(waits.map((x) => x.n), 5);
  return {
    pots, skins: pots.map((list) => sum(list.map((x) => x.size))), won: won.length, tied: holes.length - won.length, left,
    biggest: size > 1 ? { size, pots: won.filter((h) => h.size === size).map((h) => ({ player: h.winner, hole: h.hole })) } : null,
    average: won.length ? sum(won.map((h) => h.size)) / won.length : null,
    drought: wait && { ...wait, from: waits[wait.players[0]].from, to: waits[wait.players[0]].to },
    scores: wonWith(card, won.map((h) => ({ i: h.i, p: h.winner }))),
  };
}

/** The longest runs of holes that pass, all of the same length: [{ n, from, to }]. */
function longest(holes, passes) {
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

/**
 * sides, won, halved    as js/game-facts.js has them
 * line     how far side 0 is ahead after each hole: [{ hole, up }]
 * leads    each side's biggest lead: { up, hole: where it was first reached }, up is 0 for a side that never led
 * changes  how often the other side took the lead over, `level` how many holes left the match level
 * runs     the longest runs of holes won, all of the same length: [{ side, n, from, to }], [] when there is none of two
 * carried  in pairs: on how many holes each player’s score was the one that counted, and `same` when both had it:
 *          [{ players: [0, 1], n: [5, 3], same: 2 }] by side, otherwise null
 * scores   for two players, see wonWith()
 */
function match(card, { sides, holes, won, halved }) {
  const leads = [1, -1].map((sign) => {
    const up = Math.max(0, ...holes.map((h) => h.up * sign));
    return { up, hole: up ? holes.find((h) => h.up * sign === up).hole : null };
  });
  const ahead = holes.map((h) => Math.sign(h.up)).filter(Boolean);
  const runs = [0, 1].flatMap((side) => longest(holes, (h) => h.winner === side).map((run) => ({ side, ...run })));
  const n = Math.max(0, ...runs.map((x) => x.n));
  const pairs = sides[0].length > 1;
  return {
    sides, won, halved, leads, line: holes.map(({ hole, up }) => ({ hole, up })),
    changes: ahead.filter((v, k) => k && v !== ahead[k - 1]).length, level: holes.filter((h) => !h.up).length,
    runs: n > 1 ? runs.filter((x) => x.n === n) : [],
    carried: pairs ? sides.map((players) => {
      const by = holes.map(({ i }) => Math.sign(net(card, players[0], i) - net(card, players[1], i)));
      return { players, n: [by.filter((v) => v < 0).length, by.filter((v) => v > 0).length], same: by.filter((v) => !v).length };
    }) : null,
    scores: pairs ? null : wonWith(card, holes.filter((h) => h.winner >= 0).map((h) => ({ i: h.i, p: sides[h.winner][0] }))),
  };
}
