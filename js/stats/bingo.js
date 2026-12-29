// Bingo bango bongo: who takes which of the three points, on the scorecard and in the Games tab; js/stats/index.js says what each
// part is. A group can choose what the points are worth, also nothing, so mostly this counts how often somebody took one.

import { OUTCOMES, listed, number } from '../formats.js?v=20261229-6';
import { ENOUGH, ENOUGH_HOLES, YOU, range, sum, at, none, add, sole, values, each, most, longest, samePoints } from './tools.js?v=20261229-6';
import { esc, count, times, part, factsHTML, tableHTML } from './card-html.js?v=20261229-6';
import * as tab from './record-html.js?v=20261229-6';

const KINDS = OUTCOMES.bingo.map((x) => x.label); // in the order of the marks
const NAMES = ['Bingo', 'Bango', 'Bongo'];

/* ------------------------------------------------------------- one card */

/** holes: [{ i, hole, got: [who took each of the three], n: [per player, how many of the three], points: [per player], low: places with the lowest score, [] when all have the same }] */
function facts(card, played) {
  return {
    holes: played.map(({ i, hole, points }) => {
      const got = [...card.format.marks[i]].map(Number);
      const strokes = each(card, (p) => card.players[p].strokes[i]);
      const least = Math.min(...strokes);
      const low = range(strokes.length).filter((p) => strokes[p] === least);
      return { i, hole, got, n: each(card, (p) => got.filter((x) => x === p).length), points, low: low.length < strokes.length ? low : [] };
    }),
  };
}

const swept = (holes, p) => holes.filter((h) => h.n[p] === 3).map((h) => h.hole);

/**
 * got      how often each player took each of the three: [[2, 0, 5]]
 * strip    the holes of each player: [{ hole, n }]
 * sweeps   the holes where a player took all three, by player
 * run      the most holes in a row with a point: { n, runs: [{ p, from, to }] }, or null below three or when shared by more than two
 * wait     who went longest without one: { players, n, from, to: of the first of them } or null
 * path     the points after some of the holes and the last one so far: [{ hole, points }]
 * changes  how often somebody else took the lead alone
 */
function card(card, { holes }) {
  const totals = each(card, () => 0);
  const after = holes.map((h) => ({ hole: h.hole, points: totals.map((_, p) => (totals[p] += h.points[p])) }));
  const stops = (card.holes === 9 ? [3, 6] : [6, 12, 15]).filter((n) => n < holes.length);
  const leaders = after.map((x) => first(x.points)).filter((x) => x.length === 1).map(([p]) => p);
  const runs = each(card, (p) => longest(holes, (h) => h.n[p]).map((x) => ({ p, ...x }))).flat();
  const n = Math.max(...runs.map((x) => x.n));
  const best = runs.filter((x) => x.n === n);
  const waits = each(card, (p) => longest(holes, (h) => !h.n[p])[0] || { n: 0 });
  const wait = most(waits.map((x) => x.n), 4);
  return {
    got: each(card, (p) => range(3).map((k) => holes.filter((h) => h.got[k] === p).length)),
    strip: each(card, (p) => holes.map((h) => ({ hole: h.hole, n: h.n[p] }))),
    sweeps: each(card, (p) => swept(holes, p)),
    run: n >= 3 && best.length < 3 ? { n, runs: best } : null,
    wait: wait && wait.players.length < 3 ? { ...wait, from: waits[wait.players[0]].from, to: waits[wait.players[0]].to } : null,
    path: [...stops, holes.length].map((n) => after[n - 1]),
    changes: leaders.filter((p, k) => k && p !== leaders[k - 1]).length,
  };
}

/** The places with the most, nobody when all have the same. */
const first = (values) => most(values, -Infinity)?.players || [];

function cardHTML(s, say) {
  const { names, who, faces, card } = say;
  const sweepers = names.map((_, p) => p).filter((p) => s.sweeps[p].length);
  const all = sum(s.sweeps.map((x) => x.length));
  const on = (holes) => (holes.length > 3 ? `on ${holes.length} holes` : `on hole${holes.length > 1 ? 's' : ''} ${listed(holes.map(String))}`);
  const runners = s.run && [...new Set(s.run.runs.map((x) => x.p))];
  const facts = factsHTML([
    !all ? ['Clean sweeps', [], s.counted < card.holes ? 'None yet' : 'None', 'nobody took all three on a hole']
      : sweepers.length > 1 ? ['Clean sweeps', [], count(all, 'hole'), listed(sweepers.map((p) => `${names[p]} ${s.sweeps[p].length}`))]
        : [`Clean sweep${all > 1 ? 's' : ''}`, sweepers, who(sweepers), `all three ${on(s.sweeps[sweepers[0]])}`],
    s.run && ['Longest run with a point', runners, who(runners), `${s.run.n} holes${s.run.runs.length > 1 ? `, ${runners.length > 1 ? 'each' : 'twice'}` : `, ${s.run.runs[0].from} to ${s.run.runs[0].to}`}`],
    s.wait && ['Longest wait', s.wait.players, who(s.wait.players), `${s.wait.n} holes without a point${s.wait.players.length > 1 ? ' each' : `, ${s.wait.from} to ${s.wait.to}`}`],
    ['Lead changed hands', [], s.changes ? times(s.changes).replace(/^./, (c) => c.toUpperCase()) : 'Never', `in ${s.counted} holes`],
  ], say);

  const top = range(3).map((k) => first(s.got.map((x) => x[k])));
  const which = part('Who got which', tableHTML(say, {
    caption: 'How often each player took each of the three points', heads: NAMES,
    cells: (p) => s.got[p].map((n, k) => (top[k].includes(p) ? [n, `${n}, the most`, 'on'] : [n])),
  }), 'Bingo is first on the green, bango nearest the pin, bongo first in the hole.');

  const start = s.strip[0][0].hole;
  const marks = range(card.holes).map((i) => start + i).filter((n) => card.holes <= 9 || n === start || n % 3 === 0);
  const strip = part('Hole by hole', `<ul class="gt-rows gt-bingo">${s.strip.map((list, p) => {
    const some = list.filter((x) => x.n).length;
    return `<li><div class="gt-name">${faces([p])}<b>${esc(names[p])}</b><small>${some} of ${count(s.counted, 'hole')}</small></div>
      <div class="gt-bingo-strip" style="--holes:${card.holes}" role="img" aria-label="${some ? esc(list.filter((x) => x.n).map((x) => `hole ${x.hole}: ${x.n}`).join(', ')) : 'No points'}">${range(card.holes).map((i) => `<i class="${list[i]?.n ? `n${list[i].n}` : list[i] ? '' : 'later'}">${list[i]?.n || ''}</i>`).join('')}</div></li>`;
  }).join('')}</ul><div class="gt-lead" aria-hidden="true"><div class="axis" style="--holes:${card.holes}">${marks.map((n) => `<span style="grid-column:${n - start + 1}">${n}</span>`).join('')}</div></div>`, 'How many of the three each player took, and on how many holes they took any.');

  const path = s.path.length > 1 && part('How the points went', tableHTML(say, {
    cls: 'gt-bingo-path', caption: 'Points after some of the holes', heads: s.path.map((x) => `<span class="rs-hidden">After hole </span>${x.hole}`),
    cells: (p) => s.path.map((x) => (first(x.points).includes(p) ? [number(x.points[p]), `${number(x.points[p])}, in front`, 'on'] : [number(x.points[p])])),
  }), 'The total after these holes. Whoever was in front is marked.');
  return [facts, which, strip, path];
}

/* ------------------------------------------------------------ many cards */

const person = () => ({ rounds: none(), holes: 0, got: [0, 0, 0], even: 0, sweeps: 0, blank: 0 });

/**
 * people   everybody: { key, rounds, holes, got: how often each of the three, even: what an even share of one of them would be, sweeps, blank: holes without any }
 * points   from rounds for the same points: { long: 18, or 9 while there is nothing else, rounds, average, high: { n, game }, same: other rounds as high, own }
 * run      your most holes in a row with a point: { n, from, to, game }, or null
 * low      how many of the three you took: [holes, taken] with the lowest score, and on the other holes
 */
function record(games) {
  const map = new Map();
  const low = { with: [0, 0], without: [0, 0] };
  let run = null;
  for (const game of games) {
    const { facts, people, results, me } = game;
    people.forEach((on, p) => {
      if (!on) return;
      const x = at(map, on.key, person);
      add(x.rounds, results[p]);
      x.holes += facts.holes.length;
      x.even += facts.holes.length / people.length;
      x.sweeps += swept(facts.holes, p).length;
      x.blank += facts.holes.filter((h) => !h.n[p]).length;
      for (const h of facts.holes) h.got.forEach((who, k) => who === p && x.got[k]++);
    });
    for (const h of facts.holes) {
      const to = low[h.low.includes(me) ? 'with' : 'without'];
      to[0]++;
      to[1] += h.n[me];
    }
    const [mine] = longest(facts.holes, (h) => h.n[me]);
    if (mine && mine.n > (run?.n || 0)) run = { ...mine, game };
  }
  const same = samePoints(games);
  const long = [...same.list].some((x) => x.holes === 18) ? 18 : 9;
  const rounds = games.filter((x) => same.list.has(x) && x.holes === long).map((game) => ({ n: sum(game.facts.holes.map((h) => h.points[game.me])), game }));
  const high = rounds.reduce((a, b) => (b.n > a.n ? b : a));
  const people = values(map);
  return {
    count: games.length, even: sum(games.map((x) => x.even)), people, you: people.find((x) => x.key === YOU), run, low,
    points: { long, rounds: rounds.length, average: sum(rounds.map((x) => x.n)) / rounds.length, high, same: rounds.filter((x) => x.n === high.n).length - 1, own: same.own, some: rounds.length < games.length },
  };
}

function recordHTML(s, { cardRow, board }) {
  const { you, points } = s;
  const { hero, row, list, meter, panel, note, line, plural, dec } = tab;
  const taken = sum(you.got);
  const from = `${plural(points.rounds, 'round')} of ${points.long}${points.own ? ' with the same points of your own' : ''}`;
  const top = hero(
    { text: s.count === 1 ? `You ${tab.resultOf(you.rounds)} your one round of bingo bango bongo` : `You won ${you.rounds.won} of ${s.count} rounds of bingo bango bongo`, help: 'games-bingo', about: 'your bingo bango bongo numbers' },
    `${s.count >= ENOUGH ? `${tab.part(you.rounds.won, s.count)}, where an even share would be ${tab.part(s.even, s.count)}.` : ''}${points.some || points.own ? ` Points a round are from ${from}.` : ''}`.trim(),
    [[dec(points.average), `points a round of ${points.long}`], [tab.part(taken, you.holes * 3), 'of the three are yours'], [you.sweeps, you.sweeps === 1 ? 'clean sweep' : 'clean sweeps']],
  );

  const named = s.count >= ENOUGH && you.holes >= ENOUGH_HOLES;
  const strong = named && sole(range(3).map((k) => ({ k, n: you.got[k] })), (x) => x.n);
  const which = list(range(3).map((k) => row(KINDS[k], tab.part(you.got[k], you.holes), `${NAMES[k]}: ${you.got[k]} of ${plural(you.holes, 'hole')}`, meter(you.got[k] / you.holes))))
    + line(`An even share of each would be <strong>${tab.part(you.even, you.holes)}</strong>.${strong ? ` ${strong.n > you.even ? `<strong>${KINDS[strong.k]}</strong> is the one you take most.` : 'You are at or below it on all three.'}` : ''}`);

  const { with: low, without } = s.low;
  const [a, b] = [low, without].map(([holes, n]) => (holes ? dec(n / holes, 2) : '–'));
  const enough = low[0] >= ENOUGH_HOLES && without[0] >= ENOUGH_HOLES;
  const score = `<div class="gr-two"><div><b>${a}</b><small>a hole when you had the lowest score, over ${plural(low[0], 'hole')}</small></div><div><b>${b}</b><small>a hole otherwise, over ${plural(without[0], 'hole')}</small></div></div>
    ${line(!enough ? `Whether it helps can be said after ${ENOUGH_HOLES} holes of each.` : a === b ? 'A low score makes no difference for you.' : Number(a) > Number(b) ? 'You take <strong>more</strong> of the three when you also score low.' : 'You take <strong>fewer</strong> of the three when you score low.')}
    ${note('How many of the three you took. The lowest score can be shared, but not by everybody.')}`;

  const some = you.holes - you.blank;
  const split = list([
    row('All three', tab.part(you.sweeps, you.holes), plural(you.sweeps, 'hole'), meter(you.sweeps / you.holes)),
    row('One or two', tab.part(some - you.sweeps, you.holes), plural(some - you.sweeps, 'hole'), meter((some - you.sweeps) / you.holes)),
    row('None', tab.part(you.blank, you.holes), plural(you.blank, 'hole'), meter(you.blank / you.holes, false)),
  ]);
  const { high } = points;
  const marks = [
    points.rounds > 1 && cardRow('high', high.game.id, 'Your most points', count(high.n, 'point'), `The most in ${from}${points.same ? `, reached ${tab.times(points.same + 1)}` : ''}`),
    s.run?.n >= 3 && cardRow('run', s.run.game.id, 'Your longest run with a point', plural(s.run.n, 'hole'), `Holes ${s.run.from} to ${s.run.to}`),
  ].filter(Boolean);
  return top + tab.columns(
    [panel('Which of the three is yours', which), panel('Your holes', split), panel('Does a low score help', score)],
    [panel('Rounds to remember', marks.length ? list(marks) : ''), board('bingo', 'The whole group', s.people, note('How often each of them took it, whatever it was worth. With more players there is less for everybody.'))],
  );
}

const taken = (id, label, k) => tab.share(id, label, (x) => x.got[k] / x.holes, (x) => x.holes, ENOUGH * ENOUGH_HOLES, (x) => `${x.got[k]} of ${tab.plural(x.holes, 'hole')}`);
const boards = [taken('green', KINDS[0], 0), taken('pin', KINDS[1], 1), taken('hole', KINDS[2], 2), tab.roundsWon('Rounds won', (x) => x.rounds)];

const help = {
  title: 'Your bingo bango bongo',
  text:
    'Every hole has three points: bingo for first on the green, bango for nearest the pin once everybody is on, and bongo for first in the hole. An even share is one in two with two players, one in three with three and one in four with four. A clean sweep is all three on one hole.\n\n' +
    'Points a round only adds up rounds played for the same points, and rounds of 18 and 9 are kept apart. Everything else counts how often you took one of the three, whatever it was worth.',
};

export default { facts, card, cardHTML, record, recordHTML, boards, help };
