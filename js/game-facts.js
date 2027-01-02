// What happened in a game, hole by hole, for everything that counts it up: the stats on a scorecard
// (js/game-card-stats.js) and the Games tab of Analysis (js/games-record.js). Pure, no DOM and no Firebase
// (tests/game-facts.test.js). The rules are in js/formats.js; nothing here works out a score again.
//
// Only holes that count are in it, so it can be asked during a round. Players are places on the card (0 to 3). `i` is a hole
// counted from 0 and `hole` its number on the card.

import { standing, playGame, wolfOn, wolfAlone, BLIND } from './formats.js?v=20270102-1';
import { holeNumber } from './live.js?v=20270102-1';
import { STATS } from './stats/index.js?v=20270102-1';

const range = (n) => Array.from({ length: n }, (_, i) => i);

/** The games there are facts for. */
export const TOLD = ['wolf', 'skins', 'match', ...Object.keys(STATS)];

/**
 * The facts of a card, or null without a game or before a hole counts:
 *   type, name, done, result   as standing() has them. A finished card with holes missing is not `done`
 *   counted                    how many holes count
 *   leaders                    the places in front: whoever won, once it is done. All of a side in pairs, more when tied
 *   alone                      is only one player or side in front?
 *   against                    is there anybody to beat? Not on your own, and not for one team in a scramble
 * and for the games in TOLD, `facts` with one of these, or what facts() of its file in js/stats gives (otherwise null):
 *   wolf   { holes: [{ i, hole, wolf, how: 'pair' | 'alone' | 'blind', partner: place or -1, won: true | false | null when tied,
 *            winners, points: [per player], byPoints: is it one of the last two holes, where the last player is the wolf? }] }
 *   skins  { holes: [{ i, hole, winner: place or -1, size: skins taken, at: skins it was played for }], left: not won at the end or so far }
 *   match  { sides: [[0, 2], [1, 3]], holes: [{ i, hole, winner: side or -1, up: how far side 0 is ahead after it }], won: [holes per side],
 *            halved, best: the side ahead or -1, up, left: holes left when it ended or so far, over }
 */
export function gameFacts(card) {
  const now = standing(card);
  if (!now?.counted) return null;
  const front = now.rows.filter((x) => x.lead);
  const played = range(card.holes).filter((i) => now.holes[i]).map((i) => ({ i, hole: holeNumber(card, i), ...now.holes[i] }));
  const tell = { wolf, skins, match }[now.type] || STATS[now.type]?.facts;
  return {
    type: now.type, name: now.name, done: now.done, result: now.result, counted: now.counted,
    leaders: front.flatMap((x) => x.players).sort(), alone: front.length === 1, against: now.rows.length > 1,
    facts: tell ? tell(card, played) : null,
  };
}

function wolf(card, played) {
  const { marks, lastWolf } = card.format;
  return {
    holes: played.map(({ i, hole, winners, points }) => {
      const wolf = wolfOn(card, i);
      const alone = wolfAlone(marks[i]);
      return {
        i, hole, wolf, how: marks[i] === BLIND ? 'blind' : alone ? 'alone' : 'pair', partner: alone ? -1 : Number(marks[i]),
        won: winners.length ? winners.includes(wolf) : null, winners, points, byPoints: Boolean(lastWolf) && i >= card.holes - 2,
      };
    }),
  };
}

function skins(card, played) {
  let at = 0;
  const holes = played.map(({ i, hole, winners }) => {
    at++;
    const x = { i, hole, winner: winners[0] ?? -1, size: winners.length ? at : 0, at };
    if (winners.length) at = 0;
    return x;
  });
  return { holes, left: at };
}

function match(card, played) {
  const [m] = playGame(card).matches;
  let up = 0;
  const holes = played.map(({ i, hole, winners }) => {
    const winner = winners.length ? m.sides.findIndex((side) => side.includes(winners[0])) : -1;
    up += winner < 0 ? 0 : winner ? -1 : 1;
    return { i, hole, winner, up };
  });
  return { sides: m.sides, holes, won: m.won, halved: holes.filter((x) => x.winner < 0).length, best: m.best ? m.sides.indexOf(m.best) : -1, up: m.up, left: m.left, over: m.over };
}
