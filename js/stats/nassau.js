// Nassau: three matches in one round, so the stats are about each of them. What js/stats/index.js asks of a game.
// Tests: tests/stats-nassau.test.js.

import { matchesOf, carriedBy, margin, scoreOf, endOf, resultFor } from './matches.js?v=20261229-6';
import { YOU, ENOUGH, ENOUGH_HOLES, at, none, add, sole, values, company, standouts, wonWith } from './tools.js?v=20261229-6';
import { esc, part, factsHTML, splitHTML, scoresHTML } from './card-html.js?v=20261229-6';
import { plural, part as partOf, times, tallyText, wonOf, bar, panel, note, line, row, list, hero, columns, resultOf, boxes, share, roundsWon } from './record-html.js?v=20261229-6';

const NAMES = ['Front nine', 'Back nine', 'All 18'];
const ON = ['on the front nine', 'on the back nine', 'on all 18'];

/** { sides, matches: [front, back, all] as matchesOf() has them, holes: [{ i, hole, winner: side or -1 }] every one that counted for any } */
function facts(card, played) {
  const matches = matchesOf(card, played);
  const { sides } = matches[0];
  return { sides, matches, holes: played.map(({ i, hole, winners }) => ({ i, hole, winner: winners.length ? sides.findIndex((side) => side.includes(winners[0])) : -1 })) };
}

/* --------------------------------------------------------- one scorecard */

/**
 * sides, matches   as facts() has them
 * shown    which matches have something of their own to show: not all 18 while it is still the same as the front nine
 * won      holes won by each side, and halved: { all: [a, halved, b], nines: [front, back] }, a nine is null before it began
 * closest  the match with the smallest margin, once all are over: its number, or -1
 * lead     the biggest lead of any match: { up, k: match, side, hole } or null, with side -1 when both had one
 * turned   the match that was won from furthest behind, at least two down: { k, side, down } or null
 * settled  a hole that won somebody two matches at once: { hole, side, both: [k, k] } or null
 * carried  in pairs, see carriedBy(), by side
 * scores   for two players, see wonWith()
 */
function card(card, { sides, matches, holes }) {
  const count = (list) => [0, -1, 1].map((side) => list.filter((h) => h.winner === side).length);
  const [front, back, all] = matches;
  const same = !back.holes.length && front.holes.length === all.holes.length;
  const nines = [holes.filter((h) => h.i < 9), holes.filter((h) => h.i >= 9)].map((x) => (x.length ? count(x) : null));

  const closest = matches.every((m) => m.over) ? sole(matches, (m) => -margin(m)) : null;
  // on all 18 first: with the same lead that says more than on a nine
  const leads = (same ? [0] : [2, 0, 1]).flatMap((k) => [1, -1].map((sign, side) => {
    const up = Math.max(0, ...matches[k].holes.map((h) => h.up * sign));
    return { up, k, side, hole: up ? matches[k].holes.find((h) => h.up * sign === up).hole : null };
  }));
  const top = Math.max(...leads.map((x) => x.up));
  const ahead = leads.filter((x) => x.up === top);
  const turns = matches.flatMap((m, k) => (m.over && m.best >= 0 ? [{ k, side: m.best, down: Math.max(0, ...m.holes.map((h) => h.up * (m.best ? 1 : -1))) }] : []));
  const turned = sole([...turns, { down: 1 }], (x) => x.down);
  // winning the last hole while already ahead settles nothing: a half would have done
  const ends = matches.flatMap((m, k) => (m.over && m.best >= 0 && m.holes.at(-1).winner === m.best && (m.left || m.up === 1) ? [{ k, hole: m.end, side: m.best }] : []));
  const twice = ends.filter((x) => ends.some((y) => y !== x && y.hole === x.hole && y.side === x.side));
  const pairs = sides[0].length > 1;
  return {
    sides, matches, shown: same ? [0] : [0, 1, 2], won: { all: count(holes), nines },
    closest: matches.indexOf(closest),
    lead: top ? { ...ahead[0], side: ahead.some((x) => x.side !== ahead[0].side) ? -1 : ahead[0].side } : null,
    turned: turned?.down > 1 ? turned : null,
    settled: twice.length ? { hole: twice[0].hole, side: twice[0].side, both: twice.map((x) => x.k) } : null,
    carried: pairs ? sides.map((players) => carriedBy(card, players, holes)) : null,
    scores: pairs ? null : wonWith(card, holes.filter((h) => h.winner >= 0).map((h) => ({ i: h.i, p: sides[h.winner][0] }))),
  };
}

function cardHTML(s, say) {
  const { who, names } = say;
  const [a, b] = s.sides.map(who);
  const { lead, turned, settled } = s;
  const close = s.matches[s.closest];
  const low = (k) => NAMES[k].replace(/^[FB]/, (c) => c.toLowerCase());
  const the = (k) => (k < 2 ? `the ${low(k)}` : low(k));
  const top = factsHTML([
    close && ['Closest match', [], NAMES[s.closest], close.best < 0 ? 'halved' : `${[a, b][close.best]} won ${scoreOf(close)}`],
    lead && ['Biggest lead', lead.side < 0 ? [] : s.sides[lead.side], lead.side < 0 ? `${lead.up} up` : [a, b][lead.side], lead.side < 0 ? 'by both sides' : `${lead.up} up ${ON[lead.k]}, after hole ${lead.hole}`],
    turned && ['Turned around', s.sides[turned.side], [a, b][turned.side], `from ${turned.down} down ${ON[turned.k]}`],
    settled && ['Two matches at once', s.sides[settled.side], `Hole ${settled.hole}`, `won ${settled.both.map(the).join(' and ')}`],
  ], say);
  const pictures = part(s.shown.length > 1 ? 'The three matches' : 'The front nine', picturesHTML(s, a, b));
  const nines = s.won.nines.every(Boolean) ? s.won.nines.map(([x, , y], k) => `${k ? low(k) : NAMES[k]} ${x}–${y}`).join(', ') + '.' : '';
  const [x, halved, y] = s.won.all;
  const won = part('Holes won', splitHTML([{ n: x, name: a, cls: 'a' }, { n: halved, name: 'halved', cls: 'same' }, { n: y, name: b, cls: 'b' }]), nines);
  const carried = s.carried && part('Whose score counted', s.carried.map(({ players, n, same }, g) => splitHTML([{ n: n[0], name: names[players[0]], cls: 'ab'[g] }, { n: same, name: 'both', cls: 'same' }, { n: n[1], name: names[players[1]], cls: `${'ab'[g]} two` }])).join(''), `The better score of each side, hole by hole${say.card.format.shots ? ', after handicap shots' : ''}.`);
  return [top, pictures, won, carried, scoresHTML(s.scores, 'holes', say)];
}

/** The lead in every match, the nines next to each other: all on one scale, so that they can be compared. */
function picturesHTML(s, a, b) {
  const all = s.shown.map((k) => s.matches[k]);
  const reach = (list, sign) => Math.max(0, ...list.flatMap((m) => m.holes.map((h) => h.up * sign)));
  const scale = 60 / Math.max(1, reach(all, 1), reach(all, -1));
  const first = s.matches[0].holes[0].hole;
  const picture = (k) => {
    const m = s.matches[k];
    const beside = k < 2 ? all.filter((x) => x !== s.matches[2]) : [m]; // the nines keep their lines level with each other
    const size = m.to - m.from;
    const peaks = [1, -1].map((sign) => { const up = reach([m], sign); return up && m.holes.find((h) => h.up * sign === up).hole; });
    const bars = (pick) => m.holes.filter(pick).map(({ i, hole, up }) => {
      const tall = Math.abs(up) * scale;
      const told = tall >= 18 && hole === peaks[up > 0 ? 0 : 1]; // a lower bar has no room for its number
      return `<i class="${up > 0 ? 'a' : up ? 'b' : 'level'}" style="grid-column:${i - m.from + 1}${up ? `;height:${tall}px` : ''}">${told ? Math.abs(up) : ''}</i>`;
    }).join('');
    const said = m.holes.map(({ hole, up }) => `hole ${hole}, ${up ? `${up > 0 ? a : b} ${Math.abs(up)} up` : 'level'}`).join('; ');
    const marks = Array.from({ length: size }, (_, i) => first + m.from + i).filter((n, i) => !i || n % 3 === 0);
    return `<div class="gt-lead${k === 2 ? ' all' : ''}"><p>${s.shown.length > 1 ? `<b>${NAMES[k]}</b> ` : ''}<span>${endOf(m)}</span></p><div role="img" style="--holes:${size}" aria-label="${esc(said ? `After each hole: ${said}` : 'Not started')}">
      <div class="up" style="min-height:${reach(beside, 1) * scale}px">${bars((h) => h.up > 0)}</div><div class="mid">${bars((h) => !h.up)}</div><div class="down" style="min-height:${reach(beside, -1) * scale}px">${bars((h) => h.up < 0)}</div>
      <div class="axis">${marks.map((n) => `<span style="grid-column:${n - first - m.from + 1}">${n}</span>`).join('')}</div></div></div>`;
  };
  const key = (cls, text) => `<span class="gt-side"><i class="${cls}"></i>${esc(text)}</span>`;
  return `<div class="gt-nassau-key">${key('a', `Above the line: ${a} ahead`)}${key('b', `Below the line: ${b} ahead`)}</div><div class="gt-nassau${s.shown.length > 1 ? '' : ' one'}">${s.shown.map(picture).join('')}</div>`;
}

/* ----------------------------------------------------------- many rounds */

/**
 * Told from your side, newest first:
 *   games, won, tied, lost   whole Nassaus. A group can make a match worth nothing, so these come from the result and not from the matches
 *   matches   [{ game, k, result, up, left, low: furthest behind }], and `three` has a tally for the front nine, the back nine and all 18
 *   played    the tally of all matches
 *   sweeps, swept   rounds with all three matches won or lost, as games
 *   nines     holes won, halved and lost on the front and the back, and `better`: 0, 1 or -1 when level or too early
 *   after     by how the front nine went, 'won' or 'lost': the back nine after it, and `still` how many whole Nassaus were won
 *   best, worst, back   matches to remember, or null
 */
function record(games) {
  const people = new Map();
  const three = NAMES.map(none);
  const nines = [none(), none()];
  const after = { won: { back: none(), still: 0 }, lost: { back: none(), still: 0 } };
  const matches = [];
  const [sweeps, swept] = [[], []];
  for (const game of games) {
    const { facts: { sides, matches: played, holes }, me, results, people: on } = game;
    const mine = sides.findIndex((side) => side.includes(me));
    const went = played.map((m) => resultFor(m, mine));
    played.forEach((m, k) => {
      add(three[k], went[k]);
      matches.push({ game, k, result: went[k], up: m.up, left: m.left, low: Math.min(0, ...m.holes.map((h) => h.up * (mine ? -1 : 1))) });
    });
    for (const h of holes) add(nines[h.i < 9 ? 0 : 1], h.winner < 0 ? 'tied' : h.winner === mine ? 'won' : 'lost');
    if (went.every((r) => r === 'won')) sweeps.push(game);
    if (went.every((r) => r === 'lost')) swept.push(game);
    if (after[went[0]]) {
      add(after[went[0]].back, went[1]);
      if (results[me] === 'won') after[went[0]].still++;
    }
    on.forEach((x, p) => {
      if (!x) return;
      const side = sides.findIndex((s) => s.includes(p));
      const y = at(people, x.key, () => ({ ...none(), matches: none(), sweeps: 0, holes: 0, holesWon: 0 }));
      add(y, results[p]);
      for (const m of played) add(y.matches, resultFor(m, side));
      if (played.every((m) => m.best === side)) y.sweeps++;
      y.holes += holes.length;
      y.holesWon += holes.filter((h) => h.winner === side).length;
    });
  }
  const top = (list, by) => list.reduce((x, m) => (!x || by(m) > by(x) ? m : x), null);
  const net = nines.map((x) => x.won - x.lost);
  const met = company(games);
  const you = people.get(YOU);
  return {
    games: you.games, won: you.won, tied: you.tied, lost: you.lost, played: you.matches, three, matches, nines, after, sweeps, swept,
    better: games.length < ENOUGH || net[0] === net[1] ? -1 : net[0] > net[1] ? 0 : 1,
    best: top(matches.filter((m) => m.result === 'won'), margin), worst: top(matches.filter((m) => m.result === 'lost'), margin),
    back: top(matches.filter((m) => m.result === 'won' && m.low < -1), (m) => -m.low),
    people: values(people), ...met, ...standouts(met),
  };
}

function recordHTML(s, { who, cardRow, board, company: rows }) {
  const single = s.games === 1;
  const top = hero(
    { text: single ? `You ${resultOf(s)} your one Nassau` : `You won ${s.won} of ${s.games} Nassaus`, help: 'games-nassau', about: 'your Nassau numbers' },
    single ? '' : `${tallyText(s)}.`,
    [[`${s.played.won} of ${s.played.games}`, 'matches won'], !single && [s.sweeps.length, 'all three won'], !single && [s.swept.length, 'all three lost']],
    single ? '' : bar(s),
  );
  const went = (x) => tallyText(x, 'halved');
  const three = list(s.three.map((x, k) => row(NAMES[k], single ? '' : partOf(x.won, x.games), went(x), bar(x)))) + (single ? '' : note('The percentage is matches won.'));

  const net = (x) => (x.won === x.lost ? 'Level' : `${x.won > x.lost ? '+' : '−'}${Math.abs(x.won - x.lost)}`);
  const holes = list(s.nines.map((x, k) => row(`Holes on the ${['front', 'back'][k]}`, net(x), went(x), bar(x))))
    + note('The number is holes won less holes lost.') + (s.better < 0 ? '' : line(`The <strong>${['front', 'back'][s.better]} nine</strong> is your better one.`));
  const { won, lost } = s.after;
  const turn = [['After losing the front', lost], ['After winning the front', won]].filter(([, x]) => x.back.games).map(([label, { back }]) => row(label, `${back.won} of ${back.games}`, `Back nine: ${went(back).toLowerCase()}`, bar(back)));
  const story = lost.back.games ? lost.still ? `You lost the front nine and still won the Nassau <strong>${times(lost.still)}</strong>.` : lost.back.games >= ENOUGH ? 'You have not won a Nassau yet after losing the front nine.' : '' : '';

  const versus = ({ people, side, me }) => `v ${people.map((x, p) => (side[p] === side[me] ? '' : x ? who(x.key) : 'a deleted player')).filter(Boolean).join(' and ')}`;
  const by = (m) => (m.left || m.result === 'won' ? scoreOf(m) : `${m.up} down`);
  const mark = (slot, title, m, value) => m && cardRow(slot, m.game.id, title, value(m), `${NAMES[m.k]} · ${versus(m.game)}`);
  const marks = [
    mark('best', 'Your biggest win', s.best, by), mark('worst', 'Your heaviest loss', s.worst, by), mark('back', 'Your best comeback', s.back, (m) => `from ${-m.low} down`),
    s.sweeps[0] && cardRow('sweep', s.sweeps[0].id, `${s.sweeps.length > 1 ? 'The last time you' : 'You'} won all three`, '3–0', versus(s.sweeps[0])),
  ].filter(Boolean);

  const stars = boxes([
    s.toughest && ['Toughest opponent', who(s.toughest.key), tallyText(s.toughest)],
    s.easiest && ['You beat most', who(s.easiest.key), tallyText(s.easiest)],
    s.partner && ['Best partner', who(s.partner.key), wonOf(s.partner, 'Nassau')],
  ]);
  const text = (x) => tallyText(x);
  const people = `${stars}<h3>Against</h3>${s.opponents.length ? rows('rivals', s.opponents, 'Nassau', text) : note('Whoever you played has deleted their account.')}${s.partners.length ? `<h3>On your side</h3>${rows('partners', s.partners, 'Nassau', text)}` : ''}${note('The percentage is whole Nassaus won.')}`;
  return top + columns(
    [panel('The three matches', three), panel('Front nine or back nine', holes + (turn.length ? `<h3>How the back nine went</h3>${list(turn)}` : '') + line(story)), panel('Matches to remember', marks.length ? list(marks) : '')],
    [panel('With and against', people), board('nassau', 'The whole group', s.people)],
  );
}

export default {
  facts, card, cardHTML, record, recordHTML,
  boards: [
    roundsWon('Nassaus won', (x) => x),
    share('matches', 'Matches won', (x) => x.matches.won / x.matches.games, (x) => x.matches.games, ENOUGH * 3, (x) => `${x.matches.won} of ${plural(x.matches.games, 'match', 'matches')}`),
    share('holes', 'Holes won', (x) => x.holesWon / x.holes, (x) => x.holes, ENOUGH * ENOUGH_HOLES, (x) => `${x.holesWon} of ${plural(x.holes, 'hole')}`),
    share('sweeps', 'All three won', (x) => x.sweeps / x.games, (x) => x.games, ENOUGH, (x) => `${x.sweeps} of ${plural(x.games, 'Nassau')}`),
  ],
  help: {
    title: 'Nassau',
    text:
      'Each round has three matches: the front nine, the back nine and all 18. You win the Nassau with more points than the other side, whatever your group made each match worth. The rest counts matches and holes, and not points.\n\n' +
      'A hole counts until every match it is part of was decided. A comeback is a match you won after being at least two down.\n\n' +
      'All three won means every match in one round, with none halved.',
  },
};
