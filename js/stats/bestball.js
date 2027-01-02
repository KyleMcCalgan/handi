// Best ball: whose score counted, what the two of a side were worth to each other, and how the lead went. On the scorecard and in
// the Games tab; js/stats/index.js says what each part is. Every score is the one that counts in the game: less the handicap shots,
// where the group plays with them. A side is 0 or 1, and `up` is how many strokes side 0 is ahead: fewer is better, so not its total.

import { net } from '../formats.js?v=20270102-1';
import { ENOUGH, ENOUGH_HOLES, FEWEST, YOU, range, sum, at, none, add, tallyOf, sole, values, each, company, standouts } from './tools.js?v=20270102-1';
import { esc, count, times, part, factsHTML, tableHTML, splitHTML } from './card-html.js?v=20270102-1';
import * as tab from './record-html.js?v=20270102-1';

/** 3 under par, as a number: '−3', '+1.5' or 'Level'. */
const against = (n) => { const text = tab.dec(Math.abs(n)); return text === '0' ? 'Level' : `${n < 0 ? '−' : '+'}${text}`; };

/* ------------------------------------------------------------- one card */

/**
 * sides    [[0, 1], [2, 3]]
 * holes    [{ i, hole, par: or null, nets: [per player], best: [per side], counts: [per side, the place whose score counted, -1 for both the same],
 *          saved: [per player, how much better than the partner], up }]
 */
function facts(card, played) {
  const sides = [0, 1].map((g) => range(4).filter((p) => card.format.sides[p] === g));
  let up = 0;
  const holes = played.map(({ i, hole, points }) => {
    const nets = each(card, (p) => net(card, p, i));
    const best = sides.map(([p]) => points[p]);
    up += best[1] - best[0];
    const saved = each(card, (p) => Math.max(0, nets[sides[card.format.sides[p]].find((o) => o !== p)] - nets[p]));
    return { i, hole, par: card.pars[i] ?? null, nets, best, counts: sides.map((side) => side.find((p) => saved[p]) ?? -1), saved, up };
  });
  return { sides, holes };
}

/** The one hole with the most of something, or null when it is shared or below 2. */
function top(list) {
  const x = list.length === 1 ? list[0] : sole(list, (h) => h.n);
  return x?.n >= 2 ? x : null;
}

/**
 * carried  whose score counted, by side: [{ players, n: [5, 3], same: 2 }]
 * own, saved    each player's own total, and the strokes they saved their side
 * totals   the best ball of each side
 * par      { holes: with a known par, by: [[under par, par, over par]], over: [strokes over par] } by side, or null for too few
 * line, leads, changes, level    how the lead went, as in matchplay but in strokes
 * swing    the hole a side won by the most: { side, n, hole } or null
 * save     the most anybody saved on one hole: { p, n, hole } or null
 */
function card(card, { sides, holes }) {
  const known = holes.filter((h) => h.par !== null);
  const leads = [1, -1].map((sign) => {
    const up = Math.max(0, ...holes.map((h) => h.up * sign));
    return { up, hole: up ? holes.find((h) => h.up * sign === up).hole : null };
  });
  const ahead = holes.map((h) => Math.sign(h.up)).filter(Boolean);
  return {
    sides,
    carried: sides.map((players, g) => ({ players, n: players.map((p) => holes.filter((h) => h.counts[g] === p).length), same: holes.filter((h) => h.counts[g] < 0).length })),
    own: each(card, (p) => sum(holes.map((h) => h.nets[p]))),
    saved: each(card, (p) => sum(holes.map((h) => h.saved[p]))),
    totals: [0, 1].map((g) => sum(holes.map((h) => h.best[g]))),
    par: known.length < FEWEST ? null : {
      holes: known.length,
      by: [0, 1].map((g) => [-1, 0, 1].map((sign) => known.filter((h) => Math.sign(h.best[g] - h.par) === sign).length)),
      over: [0, 1].map((g) => sum(known.map((h) => h.best[g] - h.par))),
    },
    line: holes.map(({ hole, up }) => ({ hole, up })), leads,
    changes: ahead.filter((v, k) => k && v !== ahead[k - 1]).length, level: holes.filter((h) => !h.up).length,
    swing: top(holes.map((h) => ({ side: h.best[0] < h.best[1] ? 0 : 1, n: Math.abs(h.best[0] - h.best[1]), hole: h.hole }))),
    save: top(holes.flatMap((h) => h.saved.map((n, p) => ({ p, n, hole: h.hole })))),
  };
}

function cardHTML(s, say) {
  const { who, names, card } = say;
  const sides = s.sides.map(who);
  const most = Math.max(...s.leads.map((x) => x.up));
  const ahead = [0, 1].filter((g) => most && s.leads[g].up === most);
  const facts = factsHTML([
    ahead.length && ['Biggest lead', ahead.length > 1 ? [] : s.sides[ahead[0]], ahead.length > 1 ? count(most, 'stroke') : sides[ahead[0]], ahead.length > 1 ? 'by both sides' : `${count(most, 'stroke')} after hole ${s.leads[ahead[0]].hole}`],
    s.swing && ['Biggest hole', s.sides[s.swing.side], sides[s.swing.side], `won hole ${s.swing.hole} by ${count(s.swing.n, 'stroke')}`],
    s.save && ['Best rescue', [s.save.p], names[s.save.p], `${count(s.save.n, 'stroke')} better than ${names[s.sides.find((x) => x.includes(s.save.p)).find((p) => p !== s.save.p)]} on hole ${s.save.hole}`],
    ['Lead changed hands', [], s.changes ? times(s.changes).replace(/^./, (c) => c.toUpperCase()) : 'Never', s.level ? `level after ${s.level} of ${s.counted} holes` : 'and not level after any hole'],
  ], say);
  const net = card.format.shots ? ', after handicap shots' : '';
  const carried = part('Whose score counted', s.carried.map(({ players, n, same }, g) => splitHTML([
    { n: n[0], name: names[players[0]], cls: 'ab'[g] }, { n: same, name: 'both the same', cls: 'same' }, { n: n[1], name: names[players[1]], cls: `${'ab'[g]} two` },
  ])).join(''), `The lower score of each side, hole by hole${net}.`);
  const worth = part('What the partners saved', s.sides.map((places, g) => tableHTML(say, {
    caption: `Own scores and strokes saved: ${esc(sides[g])}`, heads: ['Own score', 'Strokes saved'], places,
    cells: (p) => [[s.own[p]], [s.saved[p], '', s.saved[p] ? 'on' : '']],
    foot: `<tfoot><tr><th scope="row">Best ball</th><td>${s.totals[g]}</td><td></td></tr></tfoot>`,
  })).join(''), `Your own score, less what your partner saved, is the best ball.${net && ' Scores are after handicap shots.'}`);
  const total = (n) => (n ? `${Math.abs(n)} ${n < 0 ? 'under' : 'over'} par` : 'level with par');
  const par = s.par && part('The best ball against par', `<table class="gt-table"><caption class="rs-hidden">Holes by score against par</caption><thead><tr><td></td>${['Birdie or better', 'Par', 'Bogey or worse'].map((x) => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${sides.map((name, g) => `<tr><th scope="row"><b>${esc(name)}</b><small class="gt-bestball-total">${total(s.par.over[g])}</small></th>${s.par.by[g].map((n) => `<td${n ? ' class="on"' : ''}>${n}</td>`).join('')}</tr>`).join('')}</tbody></table>`,
    [net && 'After handicap shots.', s.par.holes < s.counted && `From the ${s.par.holes} holes with a par.`].filter(Boolean).join(' '));
  return [facts, part('The lead, hole by hole', leadHTML(s, sides, card)), carried, worth, par];
}

/** A bar for each hole, up for one side and down for the other, as in matchplay (js/game-card-stats-view.js) but in strokes. */
function leadHTML(s, sides, card) {
  const [over, under] = s.leads.map((x) => x.up);
  if (!over && !under) return '<p>Level all the way.</p>';
  const first = s.line[0].hole;
  const bars = s.line.map(({ hole, up }) => {
    const tall = (Math.abs(up) / Math.max(over, under)) * 64;
    const told = tall >= 18 && s.leads[up > 0 ? 0 : 1].hole === hole; // a lower bar has no room for its number
    return `<i class="${up > 0 ? 'a' : up ? 'b' : 'level'}" style="grid-column:${hole - first + 1}${up ? `;height:${tall}px` : ''}">${told ? Math.abs(up) : ''}</i>`;
  });
  const row = (cls, sign) => `<div class="${cls}">${bars.filter((_, k) => Math.sign(s.line[k].up) === sign).join('')}</div>`;
  const marks = range(card.holes).map((i) => first + i).filter((n) => card.holes <= 9 || n === first || n % 3 === 0);
  const said = s.line.map(({ hole, up }) => `hole ${hole}, ${up ? `${sides[up > 0 ? 0 : 1]} ahead by ${Math.abs(up)}` : 'level'}`).join('; ');
  const name = (g) => `<span class="gt-side"><i class="${'ab'[g]}"></i>${esc(sides[g])} ahead</span>`;
  return `<div class="gt-lead" role="img" aria-label="${esc(`Strokes ahead after each hole: ${said}`)}">${over ? name(0) : ''}<div style="--holes:${card.holes}">${row('up', 1)}${row('mid', 0)}${row('down', -1)}</div>${under ? name(1) : ''}<div class="axis" style="--holes:${card.holes}">${marks.map((n) => `<span style="grid-column:${n - first + 1}">${n}</span>`).join('')}</div></div>`;
}

/* ------------------------------------------------------------ many cards */

const person = () => ({ rounds: none(), holes: 0, counted: 0, same: 0, saved: 0, by: { 18: { rounds: 0, saved: 0 }, 9: { rounds: 0, saved: 0 } } });
const cover = () => ({ games: 0, won: 0, tied: 0, lost: 0 }); // of the holes where one of the two went over par: won is covered, lost is both over

/**
 * people   everybody: { key, rounds, holes, counted: holes where only their score did, same, saved, by: { 18, 9 }: { rounds, saved } }
 * mates    strokes your partners saved you, by 18 and 9 holes
 * totals   the best ball of your side against par, never mixed: [{ holes, shots, rounds, average, low: { over, game }, same: other rounds as low }]
 * cover    { all, you: holes you covered, them, with: [{ key, … }] }, see cover()
 */
function record(games) {
  const map = new Map();
  const pairs = new Map();
  const all = { all: cover(), you: 0, them: 0 };
  const mates = { 18: 0, 9: 0 };
  const kinds = new Map();
  for (const game of games) {
    const { facts, people, results, me, holes, card } = game;
    const g = card.format.sides[me];
    const mate = facts.sides[g].find((p) => p !== me);
    people.forEach((on, p) => {
      if (!on) return;
      const x = at(map, on.key, person);
      const saved = sum(facts.holes.map((h) => h.saved[p]));
      add(x.rounds, results[p]);
      x.holes += facts.holes.length;
      x.counted += facts.holes.filter((h) => h.saved[p]).length;
      x.same += facts.holes.filter((h) => h.counts[card.format.sides[p]] < 0).length;
      x.saved += saved;
      x.by[holes].rounds++;
      x.by[holes].saved += saved;
    });
    mates[holes] += sum(facts.holes.map((h) => h.saved[mate]));
    for (const h of facts.holes) {
      if (h.par === null) continue;
      const [mine, theirs] = [h.nets[me] > h.par, h.nets[mate] > h.par];
      if (!mine && !theirs) continue;
      const result = mine && theirs ? 'lost' : 'won';
      add(all.all, result);
      if (people[mate]) add(at(pairs, people[mate].key, cover), result);
      if (!mine) all.you++;
      if (!theirs) all.them++;
    }
    if (facts.holes.some((h) => h.par === null)) continue; // no total against par
    const shots = Boolean(card.format.shots);
    at(kinds, `${holes}${shots}`, () => ({ holes, shots, list: [] })).list.push({ over: sum(facts.holes.map((h) => h.best[g] - h.par)), game });
  }
  const totals = [...kinds.values()].map(({ holes, shots, list }) => {
    const low = list.reduce((a, b) => (b.over < a.over ? b : a)); // the latest of the same
    return { holes, shots, rounds: list.length, average: sum(list.map((x) => x.over)) / list.length, low, same: list.filter((x) => x.over === low.over).length - 1 };
  }).sort((a, b) => b.holes - a.holes || b.rounds - a.rounds);
  const people = values(map);
  const met = company(games);
  return {
    ...tallyOf(games.map((x) => x.results[x.me])), people, you: people.find((x) => x.key === YOU), mates, totals,
    cover: { ...all, with: values(pairs).sort((a, b) => b.games - a.games) }, shots: games.some((x) => x.card.format.shots), ...met, ...standouts(met),
  };
}

function recordHTML(s, { who, cardRow, capped, board, company }) {
  const { you, cover } = s;
  const { hero, row, list, meter, panel, note, line, boxes, bar, plural, dec } = tab;
  const long = you.by[18].rounds ? 18 : 9; // rounds of 18, or nines while there is nothing else: never mixed
  const { rounds } = you.by[long];
  const saves = [you.by[long].saved, s.mates[long]].map((n) => dec(n / rounds));
  const single = s.games === 1;
  const top = hero(
    { text: single ? `You ${tab.resultOf(s)} your one round of best ball` : `You won ${s.won} of ${s.games} rounds of best ball`, help: 'games-bestball', about: 'your best ball numbers' },
    single ? '' : `${tab.tallyText(s)}.${s.games >= ENOUGH ? ' An even share would be half.' : ''}`,
    [[tab.part(you.counted, you.holes), 'only your score counts'], [saves[0], `strokes saved a round of ${long}`], cover.all.games > 0 && [tab.part(cover.all.won, cover.all.games), 'bad holes covered']],
    single ? '' : bar(s),
  );

  const theirs = you.holes - you.counted - you.same;
  const counts = [['Your score', you.counted], ['Both the same', you.same], ['Your partner’s', theirs]].map(([label, n]) => row(label, tab.part(n, you.holes), plural(n, 'hole'), meter(n / you.holes, label === 'Your score')));
  const saved = `<h3>Strokes saved</h3><div class="gr-two"><div><b>${saves[0]}</b><small>you saved the side</small></div><div><b>${saves[1]}</b><small>your partners saved you</small></div></div>${note(`${rounds === 1 ? `In your one round of ${long}` : `A round, over ${rounds} rounds of ${long}`}: how much lower than the other score on the side.`)}`;

  const totals = s.totals.map((x) => {
    const id = `${x.holes}${x.shots ? 'shots' : ''}`;
    return cardRow(id, x.low.game.id, `${x.holes} holes${x.shots ? ', with shots' : ''}`, against(x.low.over), x.rounds === 1 ? 'Your one round' : `Lowest of ${x.rounds}${x.same ? `, reached ${tab.times(x.same + 1)}` : ''} · average ${against(x.average).toLowerCase()}`);
  });

  const covered = cover.all.games && `${line(`On <strong>${plural(cover.all.games, 'hole')}</strong> you or your partner went over par, and on <strong>${cover.all.won}</strong> of them the other did not: you covered ${cover.you}, they covered ${cover.them}.`)}${cover.with.length ? `<h3>By partner</h3>${capped('cover', cover.with.map((x) => row(who(x.key), x.games >= ENOUGH_HOLES ? tab.part(x.won, x.games) : 'Too few yet', `Covered ${x.won} of ${plural(x.games, 'hole')}`, x.games >= ENOUGH_HOLES ? meter(x.won / x.games) : '')))}` : ''}${note(`A hole is covered when one of you goes over par and the other does not${s.shots ? ', after handicap shots where you play with them' : ''}.`)}`;

  const facts = boxes([
    s.partner && ['Best partner', who(s.partner.key), tab.wonOf(s.partner, 'round')],
    s.toughest && ['Toughest opponent', who(s.toughest.key), tab.tallyText(s.toughest)],
    s.easiest && ['You beat most', who(s.easiest.key), tab.tallyText(s.easiest)],
  ]);
  const went = (x) => tab.tallyText(x);
  const people = `${facts}<h3>On your side</h3>${s.partners.length ? company('partners', s.partners, 'round', went) : note('Your partner has deleted their account.')}<h3>Against</h3>${s.opponents.length ? company('rivals', s.opponents, 'round', went) : note('Whoever you played has deleted their account.')}${note('The percentage is rounds you won.')}`;
  return top + tab.columns(
    [panel('Whose score counts', list(counts) + saved), panel('Covering for each other', covered), panel('Your best ball against par', totals.length ? list(totals) : '')],
    [panel('With and against', people), board('bestball', 'The whole group', s.people)],
  );
}

const boards = [
  tab.share('counts', 'Score counts', (x) => x.counted / x.holes, (x) => x.holes, ENOUGH * ENOUGH_HOLES, (x) => `alone on ${x.counted} of ${tab.plural(x.holes, 'hole')}`),
  { id: 'saved', label: 'Strokes saved', value: (x) => x.saved / x.holes, sample: (x) => x.holes, enough: ENOUGH * ENOUGH_HOLES, show: (n) => `${n.toFixed(2)} a hole`, note: (x) => `${x.saved} in ${tab.plural(x.holes, 'hole')}` },
  tab.roundsWon('Rounds won', (x) => x.rounds),
];

const help = {
  title: 'Your best ball',
  text:
    'Your score counts when it is lower than your partner’s. When both are the same it counts for both of you, and is kept apart. Strokes saved is how much lower your score was on the holes where it counted.\n\n' +
    'A bad hole is covered when one of you goes over par and the other does not. The best ball against par is only for rounds with every par filled in, and rounds of 18 and 9, with and without handicap shots, are kept apart.\n\n' +
    'With handicap shots, every score here is the one after those shots.',
};

export default { facts, card, cardHTML, record, recordHTML, boards, help };
