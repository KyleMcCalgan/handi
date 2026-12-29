// Sixes: a new partner every six holes, so the stats are about who wins with whom. What js/stats/index.js asks of a game.
// Tests: tests/stats-sixes.test.js.

import { matchesOf, carriedBy, margin, scoreOf, endOf, resultFor } from './matches.js?v=20261229-6';
import { YOU, ENOUGH, ENOUGH_HOLES, FEWEST, sum, at, each, most, none, add, rate, sole, ranked, values, samePoints } from './tools.js?v=20261229-6';
import { pointsOf, number } from '../formats.js?v=20261229-6';
import { holeNumber } from '../live.js?v=20261229-6';
import { part, factsHTML, tableHTML, splitHTML } from './card-html.js?v=20261229-6';
import { plural, part as partOf, dec, times, tallyText, bar, meter, panel, note, line, row, list, hero, columns, resultOf, boxes, share, roundsWon } from './record-html.js?v=20261229-6';

const sideOf = (m, p) => m.sides.findIndex((side) => side.includes(p));
const mateOf = (m, p) => m.sides[sideOf(m, p)].find((x) => x !== p);

/**
 * { sixes: matchesOf() with `from` as the hole number on the card and `carried`: carriedBy() of both sides,
 *   points: [per six, what each player got for it, or null while it is not over] }
 */
function facts(card, played) {
  const pay = pointsOf(card.format);
  const matches = matchesOf(card, played);
  return {
    sixes: matches.map((m) => ({ ...m, from: holeNumber(card, m.from), to: holeNumber(card, m.to - 1), carried: m.sides.map((side) => carriedBy(card, side, m.holes)) })),
    points: matches.map((m) => (m.over ? each(card, (p) => (m.best < 0 ? pay.half : m.sides[m.best].includes(p) ? pay.win : 0)) : null)),
  };
}

/** On how many holes a player's score alone was the one that counted: { mine, theirs: the partner's, same } in one six. */
function carriedIn(m, p) {
  const { players, n, same } = m.carried[sideOf(m, p)];
  const k = players.indexOf(p);
  return { mine: n[k], theirs: n[1 - k], same };
}

/* --------------------------------------------------------- one scorecard */

/**
 * sixes, points   as facts() has them
 * swept    the player who won with every partner, or -1
 * clearest the six won by most, once there are two to compare: its number, or -1
 * alone    [player][six]: carriedIn(), or null before that six began
 * carried  how many holes each player's score alone counted, and `most` who had most: { players, n } or null
 */
function card(card, { sixes, points }) {
  const over = sixes.filter((m) => m.over);
  const clearest = over.length > 1 ? sole(over, (m) => (m.best < 0 ? 0 : margin(m))) : null;
  const alone = each(card, (p) => sixes.map((m) => (m.holes.length ? carriedIn(m, p) : null)));
  const carried = alone.map((list) => sum(list.map((x) => x?.mine || 0)));
  return {
    sixes, points, alone, carried, most: most(carried, FEWEST), clearest: sixes.indexOf(clearest),
    swept: each(card, (p) => sixes.every((m) => m.over && m.best === sideOf(m, p))).indexOf(true),
  };
}

function cardHTML(s, say) {
  const { who, faces, names, card } = say;
  const label = (m) => `${m.from}–${m.to}`;
  const clear = s.sixes[s.clearest];
  const begun = s.sixes.filter((m) => m.holes.length);
  const top = factsHTML([
    s.swept >= 0 && ['Won with everybody', [s.swept], names[s.swept], 'all three sixes'],
    clear && ['Clearest win', clear.sides[clear.best], who(clear.sides[clear.best]), `${scoreOf(clear)}, holes ${label(clear)}`],
    s.most && ['Score counted most', s.most.players, who(s.most.players), `alone on ${s.most.n} of ${plural(s.counted, 'hole')}${s.most.players.length > 1 ? ' each' : ''}`],
  ], say);

  const sixes = part('Holes won in each six', begun.map((m) => {
    const [a, b] = m.sides.map(who);
    return `<div class="gt-six"><p><b>Holes ${label(m)}</b> <span>${endOf(m)}</span></p>${splitHTML([{ n: m.won[0], name: a, cls: 'a' }, { n: m.halved, name: 'halved', cls: 'same' }, { n: m.won[1], name: b, cls: 'b' }])}</div>`;
  }).join(''));

  const heads = s.sixes.map(label);
  const paid = s.points.some(Boolean) && part('Points with each partner', tableHTML(say, {
    cls: 'sixes', caption: 'The partner in each six, and the points it gave', heads,
    cells: (p) => s.sixes.map((m, k) => {
      const mate = mateOf(m, p);
      const n = s.points[k]?.[p];
      const result = s.points[k] && resultFor(m, sideOf(m, p));
      return [`${faces([mate])}${n === undefined ? '–' : number(n)}`, `with ${names[mate]}, ${result ? `${{ won: 'won', tied: 'halved', lost: 'lost' }[result]}, ${number(n)}` : 'not over'}`, result === 'won' ? 'on' : ''];
    }),
  }), 'The badge is the partner in that six.');

  // green is who carried the pair: the number of the partner is in the same column
  const carried = part('Whose score counted', tableHTML(say, {
    cls: 'sixes carried', caption: 'Holes on which only this player’s score counted for the pair', heads: [...heads, 'All'],
    cells: (p) => [...s.alone[p].map((x) => (x ? [x.mine, '', x.mine > x.theirs ? 'on' : ''] : ['–', 'not started'])), [`<b>${s.carried[p]}</b>`, '']],
  }), `Holes where a player had the better score of the pair${card.format.shots ? ', after handicap shots' : ''}. Green is more than the partner. The same score counts for neither.`);
  return [top, sixes, paid, carried];
}

/* ----------------------------------------------------------- many rounds */

const person = () => ({ rounds: none(), sixes: none(), sweeps: 0, points: 0, counted: 0, holes: 0, mine: 0, theirs: 0, same: 0 });
const carry = (x, m, p) => {
  const c = carriedIn(m, p);
  for (const k of ['mine', 'theirs', 'same']) x[k] += c[k];
  x.holes += m.holes.length;
};

/**
 * rounds, even    how many, and what an even share of them would be
 * usual           the rounds that points are added up over, see samePoints()
 * people, you     { key, rounds, sixes: tallies, sweeps: rounds with all three won, points and `counted` rounds, holes, and of those
 *                 mine: only their score counted, theirs: only the partner's, same }
 * partners        yours, the same way: { key, ...tally of sixes, holes, mine, theirs, same }, most sixes first
 * bestWith, worstWith   whom you win most and least with, among those with enough sixes, or null when level
 * pairs           every two people who were partners: { keys, ...tally }, with you first in keys. Only those with enough sixes, best first
 * thirds          your first, middle and last six, and `strongest`: its number, or -1 when level or too early
 * fixed           you had the same partner in the same six every round: then thirds say the same as partners
 * best, worst     your clearest win and loss: { game, m, mate } or null. `sweeps` are the rounds where you won all three
 */
function record(games) {
  const same = samePoints(games);
  const people = new Map();
  const partners = new Map();
  const pairs = new Map();
  const thirds = [none(), none(), none()];
  const mine = [];
  const sweeps = [];
  for (const game of games) {
    const { facts: { sixes, points }, me, results, people: on } = game;
    on.forEach((x, p) => {
      if (!x) return;
      const y = at(people, x.key, person);
      const all = sixes.map((m) => resultFor(m, sideOf(m, p)));
      add(y.rounds, results[p]);
      sixes.forEach((m, k) => {
        add(y.sixes, all[k]);
        carry(y, m, p);
      });
      if (all.every((r) => r === 'won')) {
        y.sweeps++;
        if (p === me) sweeps.push(game);
      }
      if (!same.list.has(game)) return;
      y.counted++;
      y.points += sum(points.map((n) => n[p]));
    });
    sixes.forEach((m, k) => {
      const side = sideOf(m, me);
      const mate = mateOf(m, me);
      const result = resultFor(m, side);
      add(thirds[k], result);
      mine.push({ game, k, m, mate: on[mate]?.key || '', result, up: m.up, left: m.left });
      if (on[mate]) {
        const x = at(partners, on[mate].key, () => ({ ...none(), holes: 0, mine: 0, theirs: 0, same: 0 }));
        add(x, result);
        carry(x, m, me);
      }
      m.sides.forEach((two, g) => {
        if (!two.every((p) => on[p])) return;
        const keys = two.map((p) => on[p].key).sort((a, b) => (b === YOU) - (a === YOU) || a.localeCompare(b));
        add(at(pairs, keys.join('\n'), () => ({ keys, ...none() })), resultFor(m, g));
      });
    });
  }
  const met = values(partners).sort((a, b) => b.games - a.games || b.won - a.won || a.key.localeCompare(b.key));
  const enough = met.filter((x) => x.games >= ENOUGH);
  const best = sole(enough, rate);
  const everybody = values(people);
  // a group that keeps its order on the card has the same partners in the same six
  const fixed = [0, 1, 2].every((k) => new Set(mine.filter((x) => x.k === k).map((x) => x.mate)).size === 1);
  const strongest = games.length >= ENOUGH && !fixed ? sole(thirds, (x) => x.won) : null;
  const top = (result) => mine.filter((x) => x.result === result).reduce((x, m) => (!x || margin(m) > margin(x) ? m : x), null);
  return {
    rounds: games.length, even: sum(games.map((x) => x.even)), usual: { rounds: same.rounds, own: same.own },
    people: everybody, you: everybody.find((x) => x.key === YOU), partners: met,
    bestWith: best, worstWith: sole(enough, (x) => -rate(x)),
    pairs: ranked(values(pairs), { value: rate, sample: (x) => x.games, enough: ENOUGH }).filter((x) => x.enough),
    thirds, fixed, strongest: thirds.indexOf(strongest), best: top('won'), worst: top('lost'), sweeps,
  };
}

function recordHTML(s, { who, cardRow, capped, board }) {
  const { you } = s;
  const single = s.rounds === 1;
  const went = (x) => tallyText(x, 'halved');
  const few = s.usual.rounds < s.rounds || s.usual.own
    ? `Points are from the ${s.usual.rounds === 1 ? 'one round' : `${s.usual.rounds} rounds`} ${s.usual.own ? 'with the same points of your own' : 'with the usual points'}.` : '';
  const top = hero(
    { text: single ? `You ${resultOf(you.rounds)} your one round of sixes` : `You won ${you.rounds.won} of ${s.rounds} rounds of sixes`, help: 'games-sixes', about: 'your sixes numbers' },
    s.rounds >= ENOUGH ? `${partOf(you.rounds.won, s.rounds)}, where an even share would be ${partOf(s.even, s.rounds)}.` : '',
    [[dec(you.points / you.counted), single ? 'points' : 'points a round'], [`${you.sixes.won} of ${you.sixes.games}`, 'sixes won'], !single && [s.sweeps.length, 'all three won']],
  );

  const stars = boxes([
    s.bestWith?.won && ['You win most with', who(s.bestWith.key), `Won ${s.bestWith.won} of ${s.bestWith.games} sixes`],
    s.worstWith && ['You win least with', who(s.worstWith.key), `Won ${s.worstWith.won} of ${s.worstWith.games} sixes`],
  ]);
  const partners = s.partners.length
    ? stars + capped('partners', s.partners.map((x) => row(who(x.key), partOf(x.won, x.games), went(x), bar(x)))) + note('The percentage is sixes won together.')
    : note('Your partners have deleted their accounts.');

  const names = (keys) => keys.map(who).join(' and ');
  const pairs = s.pairs.length > 1
    ? capped('pairs', s.pairs.map((x) => row(`<span class="gr-rank">${x.rank}</span>${names(x.keys)}`, partOf(x.won, x.games), went(x), meter(x.value, x.keys[0] === YOU)))) + note(`Pairs with at least ${ENOUGH} sixes together.`) : '';

  const thirds = list(s.thirds.map((x, k) => row(['First six', 'Middle six', 'Last six'][k], single ? '' : partOf(x.won, x.games), went(x), bar(x))))
    + (s.fixed && s.rounds >= ENOUGH ? note('You had the same partner in each of these every round, so this is as much about them. Another order on the card changes that.') : '')
    + (s.strongest < 0 ? '' : line(`You win most in the <strong>${['first', 'middle', 'last'][s.strongest]} six</strong>.`));

  const counted = list([['Only yours', 'mine', true], ['Only your partner’s', 'theirs'], ['You had the same', 'same']].map(([label, k, own]) => row(label, partOf(you[k], you.holes), plural(you[k], 'hole'), meter(you[k] / you.holes, Boolean(own)))));
  const enough = s.partners.filter((x) => x.holes >= ENOUGH_HOLES);
  const beside = enough.length > 1 ? `<h3>Yours or theirs</h3>${capped('beside', enough.map((x) => row(`With ${who(x.key)}`, `${x.mine}–${x.theirs}`, x.mine === x.theirs ? 'Level' : x.mine > x.theirs ? 'You counted more often' : 'They counted more often')))}` : '';

  const mark = (slot, title, x) => x && cardRow(slot, x.game.id, title, x.result === 'lost' && !x.m.left ? `${x.up} down` : scoreOf(x.m), `with ${x.mate ? who(x.mate) : 'a deleted player'}`);
  const marks = [
    mark('best', 'Your clearest win', s.best), mark('worst', 'Your heaviest loss', s.worst),
    s.sweeps[0] && cardRow('sweep', s.sweeps[0].id, `${s.sweeps.length > 1 ? 'The last time you' : 'You'} won all three`, '3 of 3', s.sweeps.length > 1 ? `Done ${times(s.sweeps.length)}` : ''),
  ].filter(Boolean);
  return top + columns(
    [panel('You and your partners', partners), panel('Whose score counted', counted + beside), panel('Sixes to remember', marks.length ? list(marks) : '')],
    [panel('Every pair', pairs), panel('First, middle and last six', thirds), board('sixes', 'The whole group', s.people, note(few))],
  );
}

export default {
  facts, card, cardHTML, record, recordHTML,
  boards: [
    share('sixes', 'Sixes won', (x) => rate(x.sixes), (x) => x.sixes.games, ENOUGH * 3, (x) => `${x.sixes.won} of ${plural(x.sixes.games, 'six', 'sixes')}`),
    { id: 'points', label: 'Points a round', value: (x) => x.points / x.counted, sample: (x) => x.counted, enough: ENOUGH, show: (n) => dec(n, 2), note: (x) => plural(x.counted, 'round') },
    share('carried', 'Score counted', (x) => x.mine / x.holes, (x) => x.holes, ENOUGH * ENOUGH_HOLES, (x) => `Alone on ${x.mine} of ${plural(x.holes, 'hole')}`),
    roundsWon('Rounds won', (x) => x.rounds),
  ],
  help: {
    title: 'Sixes',
    text:
      'You win a round with more points than everybody else. An even share is one round in four.\n\n' +
      'A six is won or lost with your partner of those six holes, and its holes count until it was decided. Nobody is named the partner you win most with before three sixes together, or when two are level.\n\n' +
      'Your score counted when it was the better one of the pair, after handicap shots. Points are only added up over rounds played for the same points.',
  },
};
