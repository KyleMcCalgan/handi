// What Nassau and sixes share: both are made of three matches. Pure, no DOM (tests/stats-nassau.test.js, tests/stats-sixes.test.js).
//
// A hole of standing() does not say which match it was for, and one that is decided early can have holes after it that only count
// for another. So each match is walked from its first hole until it was over.

import { playGame, net, decided } from '../formats.js?v=20270102-1';
import { sum } from './tools.js?v=20270102-1';

/**
 * The matches of a card, with only the holes that counted for each:
 *   { name, from, to, sides, holes: [{ i, hole, winner: side or -1, up: how far side 0 is ahead after it }], won: [holes per side], halved,
 *     best: the side ahead or -1, up, left, over, end: the hole it was over on, or null }
 */
export function matchesOf(card, played) {
  return playGame(card).matches.map(({ name, from, to, sides, won, best, up, left, over }) => {
    const holes = [];
    let ahead = 0;
    for (const { i, hole, winners } of played) {
      if (i < from || i >= to) continue;
      const winner = winners.length ? sides.findIndex((side) => side.includes(winners[0])) : -1;
      ahead += winner < 0 ? 0 : winner ? -1 : 1;
      holes.push({ i, hole, winner, up: ahead });
      if (decided(Math.abs(ahead), to - i - 1)) break;
    }
    return { name, from, to, sides, holes, won, halved: holes.length - sum(won), best: best ? sides.indexOf(best) : -1, up, left, over, end: over ? holes.at(-1).hole : null };
  });
}

/** Whose score was the one that counted for two partners: { players, n: [holes each], same: holes on which both had it }. */
export function carriedBy(card, players, holes) {
  const by = holes.map(({ i }) => Math.sign(net(card, players[0], i) - net(card, players[1], i)));
  return { players, n: [by.filter((v) => v < 0).length, by.filter((v) => v > 0).length], same: by.filter((v) => !v).length };
}

/** How clear a win was: 5 & 4 before 5 & 3. */
export const margin = (m) => m.up * 20 + m.left;
/** '3 & 2', or '1 up' on the last hole. */
export const scoreOf = (m) => (m.left ? `${m.up} & ${m.left}` : `${m.up} up`);
/** How a match ended or stands, without who won it. */
export const endOf = (m) => (!m.holes.length ? 'Not started' : !m.over ? `${m.left} to play` : m.best < 0 ? 'Halved' : m.left ? `Decided on hole ${m.end}` : 'To the last hole');

/** The result of a match for a side. */
export const resultFor = (m, side) => (m.best < 0 ? 'tied' : m.best === side ? 'won' : 'lost');
