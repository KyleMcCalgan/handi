// The stats of strokeplay, on a scorecard and in the Games tab. What the parts of the object are is in js/stats/index.js.
// Who is ahead goes by the strokes that count, less any handicap shots. Birdies, pars and everything against par are gross.

import { ENOUGH, ENOUGH_HOLES, range, sum, at, each, none, add, tallyOf, values } from './tools.js?v=20270102-1';
import { count, times, part, factsHTML, tableHTML, esc } from './card-html.js?v=20270102-1';
import { plural, part as partOf, dec, meter, bar, panel, note, line, row, list, hero, columns, share, roundsWon, tallyText } from './record-html.js?v=20270102-1';
import { stackHTML, PARS, parKind, minus } from './stableford.js?v=20270102-1';

/** Birdie or better, par, bogey, double or worse. */
const KINDS = 4;
const kindOf = (over) => Math.max(-1, Math.min(2, over)) + 1;
const signed = (n, digits = 1) => { const v = Number(n.toFixed(digits)); return v > 0 ? `+${v}` : minus(v || 0); };
/** The lowest of `a`, as the places that have it. */
const lowest = (a) => range(a.length).filter((p) => a[p] === Math.min(...a));

/* -------------------------------------------------------- one scorecard */

/** { shots, holes: [{ i, hole, par or null, gross: [per player], net: [per player], total: [net so far] }] } */
function facts(card, played) {
  const total = card.players.map(() => 0);
  return {
    shots: Boolean(card.format.shots),
    holes: played.map(({ i, hole, points }) => {
      points.forEach((n, p) => (total[p] += n));
      return { i, hole, par: card.pars[i], gross: each(card, (p) => card.players[p].strokes[i]), net: points, total: [...total] };
    }),
  };
}

/** How player `p` did against par, on the holes with one: { holes, over, kinds, pars: { 3: { holes, over }, … } } */
function toPar(holes, p) {
  const known = holes.filter((h) => h.par !== null).map((h) => ({ par: parKind(h.par), over: h.gross[p] - h.par }));
  const over = (rows) => ({ holes: rows.length, over: sum(rows.map((x) => x.over)) });
  return { ...over(known), kinds: range(KINDS).map((k) => known.filter((x) => kindOf(x.over) === k).length), pars: Object.fromEntries(PARS.map((par) => [par, over(known.filter((x) => x.par === par))])) };
}

/** The hole, or the two or three in a row, where `a` took the most strokes off `b`: { n, from, to }. null when it was no more than one, or in more places than one. */
function swing(holes, a, b) {
  const spans = [1, 2, 3].flatMap((size) => range(Math.max(0, holes.length - size + 1)).map((k) => {
    const list = holes.slice(k, k + size);
    return { size, n: sum(list.map((h) => h.net[b] - h.net[a])), from: list[0].hole, to: list.at(-1).hole };
  }));
  const most = Math.max(...spans.map((x) => x.n));
  const best = spans.filter((x) => x.n === most);
  const short = best.filter((x) => x.size === best[0].size); // a hole more that changed nothing is not part of it
  return most > 1 && short.length === 1 ? { n: most, from: short[0].from, to: short[0].to } : null;
}

/**
 * after    who led after each hole: [{ hole, leaders, by: strokes ahead of the next, 0 when shared }]
 * changes  how often somebody else took the lead over, `level` after how many holes it was shared
 * biggest  { n, players, hole: where it was first reached } or null when nobody ever led alone
 * turn     where the first of now got away from the second: { first, second, n, from, to } or null, also while either place is shared
 * nine     the best gross nine: { player, n, back } or null when that is shared or 18 holes are not in
 * line     for two players, how many strokes the first is ahead after each hole, otherwise null
 * par      see toPar(), per player
 */
function card(on, { shots, holes }) {
  const after = holes.map(({ hole, total }) => {
    const leaders = lowest(total);
    return { hole, leaders, by: leaders.length > 1 ? 0 : Math.min(...total.filter((_, p) => p !== leaders[0])) - total[leaders[0]] };
  });
  const alone = after.filter((x) => x.by).map((x) => x.leaders[0]);
  const n = Math.max(0, ...after.map((x) => x.by));
  const top = after.filter((x) => n && x.by === n);
  const { total } = holes.at(-1);
  const first = lowest(total);
  const second = first.length === 1 ? lowest(total.map((v, p) => (p === first[0] ? Infinity : v))) : [];
  const turn = holes.length >= 6 && second.length === 1 ? swing(holes, first[0], second[0]) : null;
  const nines = holes.length === 18 ? each(on, (player) => [false, true].map((back) => ({ player, back, n: sum(holes.filter((h) => h.i >= 9 === back).map((h) => h.gross[player])) }))).flat().sort((a, b) => a.n - b.n) : [];
  return {
    shots, after, done: holes.length === on.holes, changes: alone.filter((p, k) => k && p !== alone[k - 1]).length, level: after.filter((x) => !x.by).length,
    biggest: n ? { n, players: [...new Set(top.map((x) => x.leaders[0]))], hole: top[0].hole } : null,
    turn: turn && { first: first[0], second: second[0], ...turn },
    nine: nines.length && nines[0].n < nines[1].n ? nines[0] : null,
    line: on.players.length === 2 ? holes.map((h) => h.total[1] - h.total[0]) : null,
    par: each(on, (p) => toPar(holes, p)),
  };
}

function cardHTML(s, say) {
  const { who, names } = say;
  const { biggest: big, turn, nine } = s;
  const shown = factsHTML([
    ['Lead changed hands', [], s.changes ? times(s.changes).replace(/^./, (c) => c.toUpperCase()) : 'Never', `level after ${s.level} of ${s.after.length} holes`],
    big && ['Biggest lead', big.players, who(big.players), `${count(big.n, 'stroke')}${big.players.length > 1 ? ' each' : ''}, ${big.players.length > 1 ? 'first ' : ''}after hole ${big.hole}`],
    turn && [s.done ? 'Where it was won' : 'Where the lead was made', [turn.first], turn.from === turn.to ? `Hole ${turn.from}` : `Holes ${turn.from} to ${turn.to}`, `${count(turn.n, 'stroke')} better than ${names[turn.second]}`],
    nine && ['Best nine', [nine.player], who([nine.player]), `${nine.n} on the ${nine.back ? 'back' : 'front'}${s.shots ? ', before shots' : ''}`],
  ], say);
  const lead = part('How the lead went', s.line ? leadHTML(s, say) : ledHTML(s, say), s.line ? 'Strokes ahead after each hole.' : 'After each hole: a tall block led alone, a low one shared the lead.');
  const known = s.par[0].holes;
  const before = s.shots ? ' Before handicap shots.' : '';
  const order = names.map((_, p) => p).sort((a, b) => s.par[a].over - s.par[b].over);
  const missing = s.after.length - known;
  const made = known && part('Birdies, pars and bogeys', stackHTML(order.map((p) => ({ p, total: s.par[p].over ? signed(s.par[p].over) : 'Level', more: s.par[p].over ? 'to par' : 'with par', n: s.par[p].kinds })), { cls: 'gt-stroke', labels: ['Birdie+', 'Par', 'Bogey', 'Double+'] }, say),
    `Birdie+ is a birdie or better, Double+ a double bogey or worse.${before}${missing ? ` Without ${count(missing, 'hole')} that has no par.` : ''}`);
  const kinds = PARS.filter((par) => s.par[0].pars[par].holes);
  const pars = known >= 6 && kinds.length > 1 && part('By par', tableHTML(say, {
    caption: 'Strokes over par a hole, by par', heads: kinds.map((par) => `Par ${par}<br>(${s.par[0].pars[par].holes})`),
    cells: (p) => kinds.map((par) => {
      const all = s.par.map((x) => x.pars[par].over);
      return [signed(all[p] / s.par[p].pars[par].holes, 2), '', lowest(all).length === 1 && lowest(all)[0] === p ? 'on' : ''];
    }),
  }), `Strokes over par a hole, on average, with the number of holes in brackets. The lowest is marked.${before}`);
  return [shown, lead, made, pars];
}

const marksOf = (after) => after.map((x) => x.hole);
/** The numbers of the holes under a picture, not all of them on 18. */
const axis = (holes, first) => `<div class="axis">${range(holes).map((i) => first + i).filter((n) => holes <= 9 || n === first || n % 3 === 0).map((n) => `<span style="grid-column:${n - first + 1}">${n}</span>`).join('')}</div>`;

/** Two players: a bar for each hole, up for one and down for the other, as matchplay has it. */
function leadHTML(s, { names, card }) {
  const [over, under] = [1, -1].map((sign) => Math.max(0, ...s.line.map((n) => n * sign)));
  if (!over && !under) return '<p>Level all the way.</p>';
  const most = Math.max(over, under);
  const [first] = marksOf(s.after);
  const bars = (sign) => s.line.map((n, k) => {
    if (Math.sign(n) !== sign) return '';
    const tall = (Math.abs(n) / most) * 64;
    const told = Math.abs(n) < 100 && tall >= 18 && s.line.indexOf(sign * (sign > 0 ? over : under)) === k; // a lower bar has no room for its number
    return `<i class="${sign > 0 ? 'a' : sign ? 'b' : 'level'}" style="grid-column:${k + 1}${sign ? `;height:${tall}px` : ''}">${told ? Math.abs(n) : ''}</i>`;
  }).join('');
  const said = s.line.map((n, k) => `hole ${first + k}, ${n ? `${names[n > 0 ? 0 : 1]} ahead by ${Math.abs(n)}` : 'level'}`).join('; ');
  const name = (p, cls) => `<span class="gt-side"><i class="${cls}"></i>${esc(names[p])} ahead</span>`;
  return `<div class="gt-lead" style="--holes:${card.holes}" role="img" aria-label="${esc(`After each hole: ${said}`)}">${over ? name(0, 'a') : ''}<div class="up">${bars(1)}</div><div class="mid">${bars(0)}</div><div class="down">${bars(-1)}</div>${under ? name(1, 'b') : ''}${axis(card.holes, first)}</div>`;
}

/** Three or four players: a row for each, with a block for every hole after which they led. */
function ledHTML(s, { names, faces, card }) {
  const [first] = marksOf(s.after);
  const row = (name, p) => {
    const led = s.after.map((x) => (x.leaders.includes(p) ? (x.by ? 'alone' : 'shared') : 'behind'));
    const [alone, shared] = ['alone', 'shared'].map((k) => led.filter((x) => x === k).length);
    const text = [alone && `led ${alone}`, shared && `shared ${shared}`].filter(Boolean).join(', ') || 'never led';
    return `<li><div class="gt-name">${faces([p])}<b>${esc(name)}</b><small>${text}</small></div><div class="gt-stroke-led" aria-hidden="true">${led.map((x) => `<i class="${x}"></i>`).join('')}</div></li>`;
  };
  return `<div class="gt-lead" style="--holes:${card.holes}"><ul class="gt-rows">${names.map(row).join('')}</ul><div aria-hidden="true">${axis(card.holes, first)}</div></div>`;
}

/* ------------------------------------------------------- the Games tab */

const person = () => ({ rounds: none(), holes: 0, over: 0, kinds: range(KINDS).map(() => 0) });
const resultOf = (totals, me) => { const low = lowest(totals); return !low.includes(me) ? 'lost' : low.length > 1 ? 'tied' : 'won'; };
const mean = (a) => (a.length ? sum(a) / a.length : null);

/**
 * rounds   [{ game, result, by: strokes you were ahead of the best of the others, below 0 behind, turn: the same after nine of 18 or null }]
 * holes    18, or 9 while there are no rounds of 18: averages a round are over those only. `margins` { won, lost } and `over` par
 * best, worst, close    the biggest win, the heaviest loss and the closest one that was not tied, or null
 * turn     how the rounds ended you were { ahead, behind } in after nine
 * nines    over par on { front, back } of rounds of 18 with every par, or null
 * shots    rounds with handicap shots: { net, gross } are your tallies with them and without, or null
 * versus   you against whoever was best of the others, a round: { rounds, kinds: [[you, them]], pars: [{ par, n: strokes you lost there }] } or null
 */
function record(games) {
  const people = new Map();
  const holes = games.some((x) => x.holes === 18) ? 18 : 9;
  const rounds = games.map((game) => {
    const { facts, me, results } = game;
    const ahead = ({ total }) => Math.min(...total.filter((_, p) => p !== me)) - total[me];
    game.people.forEach((who, p) => {
      if (!who) return;
      const x = at(people, who.key, person);
      const par = toPar(facts.holes, p);
      add(x.rounds, results[p]);
      x.holes += par.holes;
      x.over += par.over;
      par.kinds.forEach((n, k) => (x.kinds[k] += n));
    });
    return { game, result: results[me], by: ahead(facts.holes.at(-1)), turn: game.holes === 18 ? ahead(facts.holes[8]) : null };
  });
  const long = rounds.filter((x) => x.game.holes === holes);
  const rated = long.filter((x) => x.game.facts.holes.every((h) => h.par !== null));
  const mine = rated.map(({ game }) => toPar(game.facts.holes, game.me));
  const nine = (back) => mean(rated.map(({ game }) => toPar(game.facts.holes.filter((h) => h.i >= 9 === back), game.me).over));
  // the best of the others can be two players: each is half of it then
  const theirs = rated.map(({ game: { facts, me } }) => {
    const total = facts.holes.at(-1).total.map((n, p) => (p === me ? Infinity : n));
    return lowest(total).map((p) => toPar(facts.holes, p));
  });
  const gap = (of) => mean(mine.map((x, k) => of(x) - mean(theirs[k].map(of))));
  const pick = (of) => rounds.reduce((x, y) => (of(y) > 0 && (!x || of(y) > of(x)) ? y : x), null);
  const shots = rounds.filter((x) => x.game.facts.shots);
  return {
    ...tallyOf(rounds.map((x) => x.result)), even: sum(games.map((x) => x.even)), rounds, holes, people: values(people),
    margins: { won: mean(long.filter((x) => x.by > 0).map((x) => x.by)), lost: mean(long.filter((x) => x.by < 0).map((x) => -x.by)) },
    over: mean(mine.map((x) => x.over)), rated: rated.length,
    best: pick((x) => x.by), worst: pick((x) => -x.by), close: pick((x) => (x.by ? 1 / Math.abs(x.by) : 0)),
    turn: { ahead: tallyOf(rounds.filter((x) => x.turn > 0).map((x) => x.result)), behind: tallyOf(rounds.filter((x) => x.turn !== null && x.turn < 0).map((x) => x.result)) },
    nines: holes === 18 && rated.length ? { front: nine(false), back: nine(true) } : null,
    shots: shots.length ? { net: tallyOf(shots.map((x) => x.result)), gross: tallyOf(shots.map(({ game: { facts, me } }) => resultOf(facts.holes[0].gross.map((_, p) => sum(facts.holes.map((h) => h.gross[p]))), me))) } : null,
    versus: rated.length ? {
      rounds: rated.length, kinds: range(KINDS).map((k) => [mean(mine.map((x) => x.kinds[k])), mean(theirs.map((l) => mean(l.map((x) => x.kinds[k]))))]),
      pars: PARS.filter((par) => mine.some((x) => x.pars[par].holes)).map((par) => ({ par, n: gap((x) => x.pars[par].over) })),
    } : null,
  };
}

function recordHTML(s, { who, cardRow, board }) {
  const { holes, margins, versus } = s;
  const single = s.games === 1;
  const word = { won: 'won', tied: 'tied', lost: 'lost' };
  const top = hero(
    { text: single ? `You ${word[s.rounds[0].result]} your one round of strokeplay` : `You won ${s.won} of ${s.games} rounds of strokeplay`, help: 'games-stroke', about: 'your strokeplay numbers' },
    single ? '' : `${tallyText(s)}.${s.games >= ENOUGH ? ` An even share, by how many played, would be ${dec(s.even)} won.` : ''}`,
    [
      margins.won !== null && [plural(dec(margins.won), 'stroke'), s.won === 1 ? 'your win' : 'average win'],
      margins.lost !== null && [plural(dec(margins.lost), 'stroke'), s.lost === 1 ? 'behind in your loss' : 'behind in a loss, on average'],
      s.over !== null && [signed(s.over), `to par ${s.rated === 1 ? 'in' : 'a round, over'} ${holes} holes`],
    ],
    single ? '' : bar(s),
  );

  const others = ({ game }) => `v ${game.people.map((x, p) => (p === game.me ? '' : x ? who(x.key) : 'a deleted player')).filter(Boolean).join(', ')}`;
  const by = (x) => `${x.by > 0 ? 'Won' : 'Lost'} by ${Math.abs(x.by)}`;
  const marks = [
    s.best && cardRow('best', s.best.game.id, single ? 'Your round' : 'Your biggest win', by(s.best), others(s.best)),
    s.worst && cardRow('worst', s.worst.game.id, single ? 'Your round' : 'Your heaviest loss', by(s.worst), others(s.worst)),
    s.close && s.close !== s.best && s.close !== s.worst && cardRow('close', s.close.game.id, 'Your closest finish', by(s.close), others(s.close)),
  ].filter(Boolean);

  const names = ['Birdies or better', 'Pars', 'Bogeys', 'Doubles or worse'];
  let made = '';
  if (versus) {
    const most = Math.max(...versus.kinds.flat());
    const rows = versus.kinds.map(([you, them], k) => row(names[k], `${dec(you)} v ${dec(them)}`, '', meter(you / most) + meter(them / most, false)));
    const lost = versus.pars.map(({ par, n }) => { const v = Number(n.toFixed(1)); return row(`Par ${par}s`, v ? `${dec(Math.abs(v))} ${v > 0 ? 'lost' : 'gained'}` : 'Level'); });
    const [you, them] = versus.kinds[3];
    const more = Number((Number(you.toFixed(1)) - Number(them.toFixed(1))).toFixed(1)); // from the numbers that are shown
    made = `${note('You against the best of the others in each round, before handicap shots. You are the upper bar.')}${list(rows)}${versus.rounds >= ENOUGH && more ? line(`You make <strong>${dec(Math.abs(more))} ${more > 0 ? 'more' : 'fewer'}</strong> doubles or worse a round than they do.`) : ''}
      <h3>Strokes against them, by par</h3>${list(lost)}${note(versus.rounds === 1 ? `From one round of ${holes}.` : `Averages a round, over ${versus.rounds} rounds of ${holes}.`)}`;
  }

  const { ahead, behind } = s.turn;
  const halfway = [
    ahead.games ? row('Ahead after nine', `${ahead.won} of ${ahead.games}`, 'rounds won', bar(ahead)) : '',
    behind.games ? row('Behind after nine', `${behind.won} of ${behind.games}`, 'rounds won', bar(behind)) : '',
  ].filter(Boolean);
  const { nines } = s;
  const wide = nines && Number((Number(nines.back.toFixed(1)) - Number(nines.front.toFixed(1))).toFixed(1));
  const halves = (halfway.length ? list(halfway) : '') + (nines ? `<h3>Your strokes to par</h3><div class="gr-two">${[['front', 'Front nine'], ['back', 'Back nine']].map(([k, label]) => `<div><b>${signed(nines[k])}</b><small>${label}</small></div>`).join('')}</div>${s.rated >= ENOUGH ? line(wide ? `You take <strong>${dec(Math.abs(wide))} fewer</strong> to par on the ${wide > 0 ? 'front' : 'back'} nine.` : 'You play both the same.') : ''}${note(`Before handicap shots, ${s.rated === 1 ? 'in one round' : `on average over ${s.rated} rounds`} of 18.`)}` : '');

  const x = s.shots;
  const turned = x && x.net.won - x.gross.won;
  const shots = x && list([row('With them', `${x.net.won} of ${x.net.games}`, tallyText(x.net), bar(x.net)), row('Without them', `${x.gross.won} of ${x.gross.games}`, tallyText(x.gross), bar(x.gross))])
    + line(turned ? `The shots ${turned > 0 ? 'gave' : 'cost'} you <strong>${plural(Math.abs(turned), 'win')}</strong>.` : 'The shots made no difference to how many you won.') + note(`${plural(x.net.games, 'round')} with handicap shots, and how the same scores would have ended without.`);

  return top + columns(
    [panel(single ? 'Worth remembering' : 'Rounds to remember', marks.length ? list(marks) : ''), panel('What the difference is made of', made)],
    [panel('Halfway and home', halves), panel('What handicap shots did', shots), board('stroke', 'The whole group', s.people, note('Against par is before handicap shots.'))],
  );
}

const boards = [
  roundsWon('Rounds won', (x) => x.rounds),
  // fewer is better, so the order and the bar go by what is left of two over on every hole
  { id: 'par', label: 'Against par', value: (x) => 2 - x.over / x.holes, sample: (x) => x.holes, enough: ENOUGH * ENOUGH_HOLES, show: (n) => `${signed(2 - n, 2)} a hole`, note: (x) => plural(x.holes, 'hole') },
  share('pars', 'Par or better', (x) => (x.kinds[0] + x.kinds[1]) / x.holes, (x) => x.holes, ENOUGH * ENOUGH_HOLES, (x) => `${x.kinds[0] + x.kinds[1]} of ${plural(x.holes, 'hole')}`),
  share('steady', 'No double', (x) => 1 - x.kinds[3] / x.holes, (x) => x.holes, ENOUGH * ENOUGH_HOLES, (x) => `${x.holes - x.kinds[3]} of ${plural(x.holes, 'hole')}`),
];

const help = {
  title: 'Strokeplay',
  text:
    'You win with the lowest total alone, less handicap shots when the round was played with them. The average win and loss are the strokes between you and the best of the others.\n\n'
    + 'Birdies, bogeys and strokes to par are gross: no shots taken off. Averages use rounds of 18, or of nine while there are no others, and need the par of every hole.\n\n'
    + 'In the group, Against par is the average over all holes, so fewer is better and the bar is longer.',
};

export default { facts, card, cardHTML, record, recordHTML, boards, help };
