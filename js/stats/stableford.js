// The stats of Stableford, on a scorecard and in the Games tab. What the parts of the object are is in js/stats/index.js.
// Everything here is each player's own ball, in pairs too: the points of the side are in the standing, and there both have the same.
// Points can be the group's own, also below 0, so a hole is told by its score to par and "without points" is 0 or less.

import { net, number, pointsOf, hasOwnPoints, stablefordPoints } from '../formats.js?v=20261229-5';
import { ENOUGH, ENOUGH_HOLES, range, sum, at, each, most, longest, none, add, sole, values } from './tools.js?v=20261229-5';
import { esc, count, part, hidden, factsHTML, tableHTML, splitHTML } from './card-html.js?v=20261229-5';
import { plural, part as partOf, dec, meter, bar, panel, note, line, row, list, hero, columns, share, roundsWon } from './record-html.js?v=20261229-5';

/** Two over par or worse, bogey, par, birdie, and better: with the usual points 0, 1, 2, 3 and more. */
const KINDS = 5;
const kindOf = (over) => 2 - Math.max(-2, Math.min(2, over));
const byPoints = ['0 pts', '1 pt', '2 pts', '3 pts', '4+ pts'];
const byScore = ['Worse', 'Bogey', 'Par', 'Birdie', 'Eagle+'];
/** Three kinds of holes are enough: a par 6 is a long one, too. */
export const PARS = [3, 4, 5];
export const parKind = (par) => Math.max(3, Math.min(5, par));
/** Two decimals, or one where a group's own points make it long. */
const fine = (n) => n.toFixed(Math.abs(n) < 10 ? 2 : 1);
export const minus = (text) => String(text).replace('-', '−');

/* -------------------------------------------------------- one scorecard */

/** { own, shots, sides, holes: [{ i, hole, par, points: [each player's own], kinds: [0 to 4, see kindOf()] }] } */
function facts(card, played) {
  const { format } = card;
  return {
    own: hasOwnPoints(format), shots: Boolean(format.shots),
    sides: format.sides ? [0, 1].map((side) => range(4).filter((p) => format.sides[p] === side)) : null,
    holes: played.map(({ i, hole }) => {
      const nets = each(card, (p) => net(card, p, i));
      return { i, hole, par: card.pars[i], points: nets.map((n) => stablefordPoints(n, card.pars[i], format)), kinds: nets.map((n) => kindOf(n - card.pars[i])) };
    }),
  };
}

/** What each player made over `holes`: { total, kinds: [holes of each kind], blanks: [holes without points] } */
const tell = (holes, p) => ({
  total: sum(holes.map((h) => h.points[p])),
  kinds: range(KINDS).map((k) => holes.filter((h) => h.kinds[p] === k).length),
  blanks: holes.filter((h) => h.points[p] <= 0).map((h) => h.hole),
});

/**
 * each     see tell()
 * run      who scored on the most holes in a row: { players, n, from, to: of the first of them } or null
 * three    the best three holes in a row of anybody: { player, n, from, to, more: did they do it again? } or null when two players are level
 * parts    points on each third of the round, as far as it was played: [{ from, to, points: [per player] }]
 * pars     points a hole by par: [{ par, holes, points: [per player] }], [] with fewer than two kinds or six holes
 * counted  in pairs, whose score counted: [{ players, n: [5, 3], same, neither }] by side, otherwise null
 */
function card(on, { own, shots, sides, holes }) {
  const runs = each(on, (p) => longest(holes, (h) => h.points[p] > 0)[0] || { n: 0 });
  const alone = on.players.length === 1;
  const run = alone ? (runs[0].n >= 4 ? { players: [0], n: runs[0].n } : null) : most(runs.map((x) => x.n), 4);
  const stretches = holes.length < 6 ? [] : each(on, (p) => range(holes.length - 2).map((k) => ({ player: p, n: sum(holes.slice(k, k + 3).map((h) => h.points[p])), from: holes[k].hole, to: holes[k + 2].hole }))).flat();
  const top = Math.max(0, ...stretches.map((x) => x.n));
  const best = stretches.filter((x) => x.n === top);
  const third = on.holes / 3;
  const kinds = PARS.map((par) => ({ par, list: holes.filter((h) => parKind(h.par) === par) })).filter((x) => x.list.length);
  return {
    own, shots, each: each(on, (p) => tell(holes, p)),
    run: run && { ...run, from: runs[run.players[0]].from, to: runs[run.players[0]].to },
    three: top > 0 && best.every((x) => x.player === best[0].player) ? { ...best[0], more: best.length > 1 } : null,
    parts: range(3).map((k) => holes.filter((h) => Math.floor(h.i / third) === k)).filter((x) => x.length).map((x) => ({ from: x[0].hole, to: x.at(-1).hole, points: each(on, (p) => sum(x.map((h) => h.points[p]))) })),
    pars: holes.length < 6 || kinds.length < 2 ? [] : kinds.map(({ par, list }) => ({ par, holes: list.length, points: each(on, (p) => sum(list.map((h) => h.points[p])) / list.length) })),
    counted: sides && sides.map((players) => {
      const [a, b] = players.map((p) => holes.map((h) => h.points[p]));
      const level = holes.map((_, k) => a[k] === b[k]);
      const blank = a.filter((v, k) => level[k] && v <= 0).length;
      return { players, n: [a.filter((v, k) => v > b[k]).length, b.filter((v, k) => v > a[k]).length], same: level.filter(Boolean).length - blank, neither: blank };
    }),
  };
}

/** For each player a bar of all their holes, cut by kind, with the numbers under it: rows are { p, total, more, n: [holes] }. */
export function stackHTML(rows, { cls, labels }, { names, faces }) {
  const kind = (k) => `<i class="${cls}-${k}"></i>`;
  const one = ({ p, total, more, n }) => `<li><div class="gt-name">${faces([p])}<b>${esc(names[p])}</b><strong>${total}</strong>${more ? `<small>${more}</small>` : ''}</div>
    <div class="gt-bar" aria-hidden="true">${n.map((v, k) => (v ? `<i class="${cls}-${k}" style="flex:${v}"></i>` : '')).join('')}</div>
    <div class="gt-of ${cls}">${n.map((v, k) => `<span class="${v ? '' : 'none'}">${kind(k)}${hidden(`${labels[k]}: `)}${v}</span>`).join('')}</div></li>`;
  return `<div class="gt-of gt-key ${cls}" aria-hidden="true">${labels.map((x, k) => `<span>${kind(k)}${x}</span>`).join('')}</div><ul class="gt-rows">${rows.map(one).join('')}</ul>`;
}

const only = (row) => (row.length > 1 && row.filter((v) => v === Math.max(...row)).length === 1 ? row.indexOf(Math.max(...row)) : -1);

function cardHTML(s, say) {
  const { who, names } = say;
  const { run, three } = s;
  const alone = names.length === 1;
  const blanks = s.each[0].blanks;
  const shown = factsHTML([
    run && run.players.length < 3 && ['Longest scoring run', run.players, who(run.players), `${run.n} holes in a row with points${run.players.length > 1 ? '' : `, ${run.from} to ${run.to}`}`],
    three && ['Best three holes', [three.player], who([three.player]), `${count(three.n, 'point')}${three.more ? ', first' : ''} on holes ${three.from} to ${three.to}`],
    alone && ['Holes without points', [], blanks.length ? String(blanks.length) : 'None', !blanks.length ? 'points on every hole' : blanks.length > 9 ? `of ${sum(s.each[0].kinds)}` : `hole${blanks.length > 1 ? 's' : ''} ${blanks.join(', ')}`],
  ], say);
  const order = names.map((_, p) => p).sort((a, b) => s.each[b].total - s.each[a].total);
  const mine = s.counted ? ' Everybody’s own score, not the side’s.' : '';
  const made = part(s.own ? 'Holes by score' : 'Holes by points', stackHTML(order.map((p) => ({ p, total: number(s.each[p].total), more: s.each[p].total === 1 ? 'point' : 'points', n: s.each[p].kinds })), { cls: 'gt-stableford', labels: s.own ? byScore : byPoints }, say),
    `${s.own ? `How many holes were a par, a birdie and so on${s.shots ? ', after handicap shots' : ''}.` : 'How many holes gave no points, one point and so on.'}${mine}`);
  const counted = s.counted && part('Whose score counted', s.counted.map(({ players: [a, b], n, same }, g) => splitHTML([{ n: n[0], name: names[a], cls: 'ab'[g] }, { n: same, name: 'both', cls: 'same' }, { n: n[1], name: names[b], cls: `${'ab'[g]} two` }])).join(''), `The better score of each side. Holes where neither scored: ${s.counted.map((x) => x.neither).join(' and ')}.`);
  const table = (title, hint, cols, show) => part(title, tableHTML(say, {
    caption: title, heads: cols.map((x) => x.head),
    cells: (p) => cols.map((x) => [show(x.points[p]), '', only(x.points) === p ? 'on' : '']),
  }), hint);
  const marked = alone ? '' : ' The most is marked.';
  const parts = s.parts.length > 1 && table('Through the round', `Points on each part of it.${marked}`, s.parts.map((x) => ({ ...x, head: x.from === x.to ? `Hole<br>${x.from}` : `Holes<br>${x.from}–${x.to}` })), number);
  const pars = !s.counted && s.pars.length && table('By par', `Points a hole, on average, with the number of holes in brackets.${marked}`, s.pars.map((x) => ({ par: x.par, points: x.points.map((n) => Number(fine(n))), head: `Par ${x.par}<br>(${x.holes})` })), (n) => minus(fine(n)));
  return [shown, made, counted, parts, pars];
}

/* ------------------------------------------------------- the Games tab */

const person = () => ({ rounds: none(), scored: { rounds: 0, points: 0, best: null }, holes: 0, scoring: 0 });

/**
 * Points are only added up over rounds that are alike: the same points an outcome, and with handicap shots or without. `usual` is the
 * kind most rounds were, `holes` 18 or, while there are none of those, 9. From those rounds, all your own:
 *   scores   [{ game, points }] of that many holes, newest first, with `average`, `best` and `low`
 *   made     holes of each kind, see kindOf(), and `total` of them, `blanks` without points
 *   pars     [{ par, holes, points }], `nines` { front, back } average points over rounds of 18, or null
 *   run      the longest run of holes with points: { n, game } or null
 * and from every round `versus` (rounds with somebody else), `rounds` won there, `pairs` whose score counted, and `people`.
 */
function record(games) {
  const kinds = new Map();
  for (const x of games) at(kinds, `${Object.values(pointsOf(x.card.format)).join()}|${x.facts.shots}`, () => []).push(x);
  const [alike] = [...kinds.values()].sort((a, b) => b.length - a.length || a[0].facts.own - b[0].facts.own || b[0].facts.shots - a[0].facts.shots);
  const holes = alike.some((x) => x.holes === 18) ? 18 : 9;
  const mine = alike.map((game) => ({ game, points: tell(game.facts.holes, game.me).total }));
  const scores = mine.filter((x) => x.game.holes === holes);
  const all = alike.flatMap(({ facts, me }) => facts.holes.map((h) => ({ par: parKind(h.par), points: h.points[me], kind: h.kinds[me] })));
  const long = alike.filter((x) => x.holes === 18);
  const nine = (back) => sum(long.flatMap(({ facts, me }) => facts.holes.filter((h) => h.i >= 9 === back).map((h) => h.points[me]))) / long.length;
  const runs = alike.map((game) => ({ game, n: longest(game.facts.holes, (h) => h.points[game.me] > 0)[0]?.n || 0 }));

  const people = new Map();
  const rounds = none();
  const pairs = { rounds: 0, won: 0, tied: 0, lost: 0 };
  for (const game of games) {
    const { facts, me, results } = game;
    if (results[me]) add(rounds, results[me]);
    if (facts.sides) {
      const mate = facts.sides.find((side) => side.includes(me)).find((p) => p !== me);
      pairs.rounds++;
      for (const { points } of facts.holes) if (points[me] !== points[mate] || points[me] > 0) pairs[points[me] > points[mate] ? 'won' : points[me] < points[mate] ? 'lost' : 'tied']++;
    }
    game.people.forEach((who, p) => {
      if (!who) return;
      const x = at(people, who.key, person);
      if (results[p]) add(x.rounds, results[p]);
      if (!alike.includes(game)) return;
      const { total, blanks } = tell(facts.holes, p);
      x.holes += facts.holes.length;
      x.scoring += facts.holes.length - blanks.length;
      if (game.holes !== holes) return;
      x.scored.rounds++;
      x.scored.points += total;
      x.scored.best = Math.max(total, x.scored.best ?? total);
    });
  }
  const first = (by) => scores.reduce((x, y) => (!x || by(y) > by(x) ? y : x), null);
  return {
    games: games.length, usual: { rounds: alike.length, own: alike[0].facts.own, shots: alike[0].facts.shots }, holes, scores,
    average: sum(scores.map((x) => x.points)) / scores.length, best: first((x) => x.points), low: first((x) => -x.points),
    made: range(KINDS).map((k) => all.filter((h) => h.kind === k).length), total: all.length, blanks: all.filter((h) => h.points <= 0).length,
    pars: PARS.map((par) => ({ par, list: all.filter((h) => h.par === par) })).filter((x) => x.list.length).map(({ par, list }) => ({ par, holes: list.length, points: sum(list.map((h) => h.points)) / list.length })),
    nines: long.length ? { front: nine(false), back: nine(true), rounds: long.length } : null,
    run: runs.reduce((x, y) => (y.n > (x?.n || 0) ? y : x), null),
    versus: rounds.games, rounds, pairs, people: values(people),
  };
}

const LAST = 10; // rounds in the picture

/** The last rounds as columns, oldest first, with a line at `goal` when there is one. */
function trendHTML(scores, goal, { esc: safe, dateShort }) {
  const text = scores.map((x) => number(x.points));
  // numbers of three figures and more, which a group's own points can give, need the room
  const shown = scores.slice(0, text.some((x) => x.length > 2) ? 6 : LAST).reverse();
  if (!shown.some((x) => x.points > 0)) return ''; // nothing to draw
  const most = Math.max(goal, ...shown.map((x) => x.points));
  const cols = shown.map((x) => `<span><b>${number(x.points)}</b><i style="height:${Math.max(3, (Math.max(0, x.points) / most) * 84)}px"></i></span>`).join('');
  const day = (x) => safe(dateShort(x.game.date));
  return `<div class="gr-stableford" role="img" aria-label="Points a round, oldest first: ${shown.map((x) => number(x.points)).join(', ')}"><div>${goal ? `<em style="bottom:${(goal / most) * 84}px"></em>` : ''}${cols}</div><p><span>${day(shown[0])}</span><span>${day(shown.at(-1))}</span></p></div>`;
}

function recordHTML(s, { esc: safe, dateShort, cardRow, board }) {
  const { usual, holes, scores, rounds } = s;
  const single = scores.length === 1;
  const goal = usual.own ? 0 : holes * 2;
  const off = Number(s.average.toFixed(1)) - goal; // from the number that is shown, as with the nines below
  const mean = minus(dec(s.average));
  const against = goal && (usual.shots
    ? `${goal} is what playing to your handicap gives. ${single ? 'You were' : 'Your average is'} ${Math.abs(off) > 0.05 ? `${dec(Math.abs(off))} ${off > 0 ? 'over' : 'under'} it` : 'exactly that'}.`
    : `Played without handicap shots, so ${goal} would be level par, not your handicap.`);
  const top = hero(
    { text: single ? `You made ${count(scores[0].points, 'point')} in ${s.games > 1 ? 'one round' : 'your one round'} of ${holes}` : `You average ${mean} points a round of ${holes}`, help: 'games-stableford', about: 'your Stableford numbers' },
    against || 'Played for points of your own, so there is no usual score to hold it against.',
    [
      scores.length >= ENOUGH && [number(s.best.points), 'your best round'],
      [minus(dec((s.blanks / s.total) * holes)), `${single ? 'holes' : 'holes a round'} without points`],
      s.versus && [`${rounds.won} of ${s.versus}`, `${s.versus === 1 ? 'round' : 'rounds'} won against others`],
    ],
  );
  const rest = s.games - usual.rounds;
  const kind = `${usual.shots ? 'with handicap shots' : 'without handicap shots'}${usual.own ? ', for the same points of your own' : ' and with the usual points'}`;
  const few = rest ? `Points are from your ${plural(usual.rounds, 'round')} ${kind}. ${rest === 1 ? 'The other one is' : `The other ${rest} are`} not added to them.` : '';

  const marks = [
    scores.length >= ENOUGH && cardRow('best', s.best.game.id, 'Your best round', plural(number(s.best.points), 'point'), ''),
    scores.length >= ENOUGH && s.low.points < s.best.points && cardRow('low', s.low.game.id, 'Your lowest round', plural(number(s.low.points), 'point'), ''),
    s.run && s.run.n >= 4 && cardRow('run', s.run.game.id, 'Longest scoring run', plural(s.run.n, 'hole'), 'Points on every hole'),
  ].filter(Boolean);
  const drawn = single ? '' : trendHTML(scores, goal, { esc: safe, dateShort });
  const trend = drawn && drawn + note(goal ? `The line is ${goal} points. Oldest round on the left.` : 'Oldest round on the left.');

  const name = usual.own ? ['Double bogey or worse', 'Bogey', 'Par', 'Birdie', 'Eagle or better'] : ['No points', '1 point', '2 points', '3 points', '4 points or more'];
  const under = usual.own ? [] : ['Double bogey or worse', 'Bogey', 'Par', 'Birdie', 'Eagle or better'];
  const made = list(range(KINDS).reverse().filter((k) => k < 4 || s.made[k]).map((k) => row(name[k], partOf(s.made[k], s.total), [under[k], plural(s.made[k], 'hole')].filter(Boolean).join(' · '), meter(s.made[k] / s.total))))
    + note(usual.shots ? 'The score on the hole after handicap shots.' : '');

  const rounded = s.pars.map((x) => ({ ...x, points: Number(fine(x.points)) }));
  const high = Math.max(0, ...rounded.map((x) => x.points));
  const sure = rounded.length > 1 && rounded.every((x) => x.holes >= ENOUGH_HOLES);
  const [good, bad] = sure ? [sole(rounded, (x) => x.points), sole(rounded, (x) => -x.points)] : [];
  const pars = rounded.length > 1 && list(rounded.map((x) => row(`Par ${x.par}s`, `${minus(fine(x.points))} a hole`, plural(x.holes, 'hole'), meter(high ? x.points / high : 0))))
    + line([good && `Par ${good.par}s pay you best.`, bad && `You get the least from par ${bad.par}s.`].filter(Boolean).join(' '));

  const { nines } = s;
  const more = nines && Number(nines.back.toFixed(1)) - Number(nines.front.toFixed(1));
  const halves = nines && `<div class="gr-two">${[['front', 'Front nine'], ['back', 'Back nine']].map(([k, label]) => `<div><b>${minus(dec(nines[k]))}</b><small>${label}</small></div>`).join('')}</div>${nines.rounds >= ENOUGH ? line(Math.abs(more) > 0.05 ? `You make <strong>${dec(Math.abs(more))} more</strong> on the ${more > 0 ? 'back' : 'front'} nine.` : 'You make as many on both.') : ''}${note(`Average points, over ${plural(nines.rounds, 'round')} of 18.`)}`;

  const p = s.pairs;
  const counting = p.won + p.tied + p.lost;
  const pairs = counting && `${bar(p)}${list([row('Only yours', partOf(p.won, counting), plural(p.won, 'hole')), row('Both the same', partOf(p.tied, counting), plural(p.tied, 'hole')), row('Only your partner’s', partOf(p.lost, counting), plural(p.lost, 'hole'))])}${note(`Over ${plural(p.rounds, 'round')} in pairs, on holes where either of you scored.`)}`;

  return top + columns(
    [panel(single ? 'Worth remembering' : 'Your last rounds', trend + (marks.length ? list(marks) : '') + note(few)), panel('What your holes give you', made)],
    [panel('Par 3s, 4s and 5s', pars), panel('Front and back nine', halves), panel('Whose score counts in pairs', pairs), board('stableford', 'The whole group', s.people, note(few))],
  );
}

const boards = [
  { id: 'average', label: 'Points a round', value: (x) => x.scored.points / x.scored.rounds, sample: (x) => x.scored.rounds, enough: ENOUGH, show: (n) => minus(dec(n)), note: (x) => plural(x.scored.rounds, 'round') },
  { id: 'best', label: 'Best round', value: (x) => x.scored.best, sample: (x) => x.scored.rounds, enough: ENOUGH, show: number, note: (x) => `in ${plural(x.scored.rounds, 'round')}` },
  share('scoring', 'Holes with points', (x) => x.scoring / x.holes, (x) => x.holes, ENOUGH * ENOUGH_HOLES, (x) => `${x.scoring} of ${plural(x.holes, 'hole')}`),
  roundsWon('Rounds won', (x) => x.rounds),
];

const help = {
  title: 'Stableford',
  text:
    'Your points come from your own scores, in pairs too, where the side counts the better of the two. Rounds on your own count for everything except rounds won.\n\n'
    + 'Two points a hole make 36 over 18 holes. With handicap shots and the usual points, that is what playing to your handicap gives. Without shots it is level par.\n\n'
    + 'Points are only added up over rounds that are alike: the same points for a par, a birdie and so on, and all with handicap shots or all without. The kind you played most is used. Averages use rounds of 18, or of nine while there are no others.',
};

export default { facts, card, cardHTML, record, recordHTML, boards, help };
