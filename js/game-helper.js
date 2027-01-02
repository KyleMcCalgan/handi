// What the hole screen says to help a group with its game: on the tee, while the last scores come in, and what the hole paid
// and why. Pure, no DOM (tests/game-helper.test.js); js/game-helper-view.js draws it. Every number comes from js/formats.js.
// The texts hold the players' names and are NOT escaped. The plan is docs/game-helpers-plan.md.

import { playGame, standing, shotsOn, net, wolfOn, wolfKnown, wolfOrder, wolfAlone, BLIND, gameNames, listed, vegasNumber, stablefordPoints, decided, pointsOf, hasOwnPoints, number, sixths, teamsOn, shotsUsed } from './formats.js?v=20270102-1';
import { MOST_STROKES, resultName } from './live.js?v=20270102-1';

const range = (n) => Array.from({ length: n }, (_, i) => i);
const sum = (a) => a.reduce((s, v) => s + v, 0);
const count = (n, one) => `${number(n)} ${one}${Math.abs(n) === 1 ? '' : 's'}`;
const signed = (n) => `${n > 0 ? '+' : ''}${number(n)}`;
const holeNo = (card, i) => card.first + i;
/** 'wins' for one player or side, 'win' for two. */
const verb = (group, one, more) => (group.length > 1 ? more : one);
const last = (list) => list.at(-1);
/** A cut name at the end of a sentence: 'Christopher…' and not 'Christopher….'. Empty lines go. */
const told = (main, lines) => ({ main: main.replaceAll('….', '…'), lines: lines.filter(Boolean).map((v) => v.replaceAll('….', '…')) });

/** The card as it was on the tee of hole `from`: no scores from there on. */
export const cardBefore = (card, from) => ({
  ...card, status: 'playing', hole: Math.min(from, card.holes - 1),
  players: card.players.map((x) => ({ ...x, strokes: x.strokes.map((v, h) => (h >= from ? null : v)) })),
});

/** Everything the texts of one hole need, worked out once. */
function look(card, i) {
  const { type, shots, sides } = card.format;
  const names = gameNames(card);
  const team = (group) => listed(group.map((p) => names[p]));
  const all = range(card.players.length);
  const before = playGame(cardBefore(card, i));
  const after = playGame(cardBefore(card, i + 1));
  const shotsFor = (p, h = i) => (shots ? shotsOn(card, p, h) : 0);
  return {
    card, i, type, names, team, all, before, after, shotsFor,
    pay: pointsOf(card.format), own: hasOwnPoints(card.format), // what each outcome is worth, and whether the group chose that
    no: holeNo(card, i), par: card.pars[i], left: card.holes - i,
    ready: before.at >= i, // the game is known up to this hole
    waits: holeNo(card, before.at),
    groups: type === 'scramble' ? teamsOn(card) : sides ? [0, 1].map((s) => all.filter((p) => sides[p] === s)) : all.map((p) => [p]),
    netFor: (p) => net(card, p, i),
    /** 'net 4 (5 with a shot)', or just '4'. */
    score(p) {
      const gross = card.players[p].strokes[i];
      const n = shotsFor(p);
      return !n ? String(gross) : `net ${gross - n} (${gross}${n > 0 ? ` with ${n === 1 ? 'a shot' : `${n} shots`}` : `, giving back ${n === -1 ? 'a shot' : `${-n} shots`}`})`;
    },
    named(p) { return `${names[p]} ${this.score(p)}`; },
    /** The players of a group with its lowest net score, with that score. */
    lowest(group) {
      const low = Math.min(...group.map(this.netFor));
      return group.filter((p) => this.netFor(p) === low);
    },
    list(group) { return listed(group.map((p) => this.named(p))); },
  };
}

/* ---------------------------------------------------------- on the tee */

const NEEDS_HOLE = (x) => `The game goes on once hole ${x.waits} is complete.`;

/** What this hole can do to match `m`: [short, the rest]. `won` is how winning it is said: 'the match', 'the front nine'. */
function stakes(x, m, won) {
  if (!m.best) {
    if (m.left === 1) return ['All square with 1 to play.', `Whoever wins this hole wins ${won}. A half halves it.`];
    return ['Win this hole to go 1 up.', m.begun || m.sides[0].length < 2 ? '' : `${x.team(m.sides[0])} against ${x.team(m.sides[1])}.`];
  }
  const lead = m.best;
  const other = m.sides.find((side) => side !== lead);
  const [a, b] = [x.team(lead), x.team(other)];
  if (m.up === m.left) {
    return [`${a} cannot lose: ${m.up} up with ${m.left} to play (dormie).`, `A half here wins ${won}. ${b} must win ${m.left === 1 ? 'this hole' : 'every hole left'} to halve it.`];
  }
  const back = m.up === 1 ? 'get level' : `get back to ${m.up - 1} down`;
  if (decided(m.up + 1, m.left - 1)) return [`${a} can win ${won} here.`, `Winning the hole is enough. ${b} can ${back}.`];
  return [`${a} can go ${m.up + 1} up here.`, `${b} can ${back}.`];
}

const NASSAU = ['the front nine', 'the back nine', 'all 18'];
const live = (x) => x.before.matches.filter((m) => m.from <= x.i && x.i < m.to && !m.over);

/** Who is behind and by how much, for the games of totals. */
function chase(x, one, low = false) {
  const totals = x.groups.map(([p]) => x.before.totals[p]);
  const best = low ? Math.min(...totals) : Math.max(...totals);
  const behind = x.groups.map((group, g) => ({ group, gap: sixths(Math.abs(totals[g] - best)) })).sort((a, b) => a.gap - b.gap);
  const chasing = behind.filter((b) => b.gap);
  const front = `${count(x.left, 'hole')} left`;
  if (!chasing.length) return { text: `${front} and all level.`, chasing };
  const gaps = chasing.map((b, n) => `${x.team(b.group)} ${n ? '' : `${verb(b.group, 'has', 'have')} `}${n ? number(b.gap) : `${count(b.gap, one)} to make up`}`);
  return { text: `${front}: ${gaps.join(', ')}.`, chasing, leaders: behind.filter((b) => !b.gap).flatMap((b) => b.group) };
}

/** 'Ben cannot catch up any more', where a hole can only make up `most`. */
function outOfReach(x, chasing, most) {
  const out = chasing.filter((b) => b.gap > most * x.left);
  return out.length ? `${x.team(out.flatMap((b) => b.group))} cannot catch up any more: a hole makes up at most ${number(most)}.` : '';
}

/** The points of nines in their order: '5, 3 and 1'. */
const placesOf = (x) => `${x.pay.first}, ${x.pay.second} and ${x.pay.third}`;
/** The strokes with which a player gets `points` on this hole, as the usual points go: 3 is one under par. */
const strokesFor = (x, p, points) => x.par + x.shotsFor(p) + 2 - points;

const TEE = {
  match(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const [m] = x.before.matches;
    return m.over ? [`${m.score === 'Halved' ? 'The match was halved' : m.score}.`, 'The holes left do not change the match.'] : stakes(x, m, 'the match');
  },
  nassau(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const { matches } = x.before;
    const open = live(x);
    if (!open.length) return ['All three matches are decided.', 'The holes left do not change them.'];
    const [main, ...lines] = stakes(x, open[0], NASSAU[matches.indexOf(open[0])]);
    const said = `${open[0].name}: ${main}`;
    const nine = matches[x.i < 9 ? 0 : 1];
    if (nine.over) return [said, ...lines, `This hole counts for all 18 only: the ${nine.name.toLowerCase()} is decided.`];
    return [said, ...lines, open.length > 1 ? `All 18: ${stakes(x, matches[2], NASSAU[2])[0]}` : 'All 18 is decided, so this hole counts for the back nine only.'];
  },
  sixes(x) {
    const m = x.before.matches[Math.floor(x.i / 6)];
    const versus = `${x.team(m.sides[0])} against ${x.team(m.sides[1])}`;
    const main = `${x.i % 6 ? '' : x.i ? 'New partners: ' : ''}${versus}.`;
    const next = x.before.matches[Math.floor(x.i / 6) + 1];
    const change = next && x.i % 6 > 2 ? `From hole ${holeNo(x.card, next.from)}: ${x.team(next.sides[0])} against ${x.team(next.sides[1])}.` : '';
    if (!x.ready) return [main, NEEDS_HOLE(x), change];
    if (m.over) return [main, `This six is decided: ${m.best ? m.score : 'halved'}. Holes up to ${m.to} do not count.`, change];
    return [main, m.begun ? stakes(x, m, 'this six').filter(Boolean).join(' ') : 'Win this hole to go 1 up.', change];
  },
  skins(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const n = x.before.carried + 1;
    const tie = x.left === 1 ? `a tie leaves ${n === 1 ? 'it' : 'them'} with nobody` : `a tie makes the next hole worth ${n + 1}`;
    return [n === 1 ? '1 skin on this hole.' : `${n} skins on this hole: this one and ${n - 1} carried.`, `Win it alone to take ${n === 1 ? 'it' : 'them all'}; ${tie}.`];
  },
  rabbit(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const { holder } = x.before;
    const pays = 9 - (x.i % 9);
    const main = holder < 0 ? 'Nobody has the rabbit.' : `${x.names[holder]} has the rabbit.`;
    const how = holder < 0 ? 'Win a hole alone to catch it.' : 'Only winning a hole alone takes it; a tie changes nothing.';
    return [`${main} ${pays === 1 ? 'It pays after this hole.' : `It pays in ${pays} holes.`}`, how];
  },
  stableford(x) {
    const table = pointsNeeded(x);
    return table ? [`For ${count(x.pay.par, 'point')}: ${table.map((r) => `${x.names[r.p]} ${r.strokes[1]}`).join(', ')}.`] : [x.par === null ? 'Enter the par to see what each player needs.' : 'Enter the stroke index to see what each player needs.'];
  },
  par(x) {
    if (x.par === null) return ['Enter the par to see what each player needs.'];
    if (x.all.some((p) => x.shotsFor(p) === null)) return ['Enter the stroke index to see what each player needs.'];
    const target = x.all.map((p) => strokesFor(x, p, 3));
    return [target.every((v) => v === target[0]) ? `${target[0]} beats par here.` : `To beat par: ${x.all.map((p) => `${x.names[p]} ${target[p]}`).join(', ')}.`, x.own ? `Under par counts ${signed(x.pay.under)}, par ${signed(x.pay.level)} and over par ${signed(x.pay.over)}.` : 'One stroke more halves the hole. Any more than that loses it.'];
  },
  stroke(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const { text, chasing, leaders } = chase(x, 'stroke', true);
    return [text, chasing.length ? lastHole(x, chasing[0], leaders) : '', shotsToCome(x)];
  },
  bestball(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const { text, chasing, leaders } = chase(x, 'stroke', true);
    const used = x.all.map((p) => range(x.i).filter((h) => net(x.card, p, h) === Math.min(...x.groups.find((g) => g.includes(p)).map((q) => net(x.card, q, h)))).length);
    return [text, chasing.length ? lastHole(x, chasing[0], leaders) : '', x.i ? `Scores that counted so far: ${x.groups.map((g) => g.map((p) => `${x.names[p]} ${used[p]}`).join(', ')).join('; ')}.` : 'Only the better score of each side counts.'];
  },
  scramble(x) {
    const all = teeShots(x);
    if (x.groups.length < 2) return [all || 'Everybody tees off, and you pick the best ball.', all ? '' : 'Tap whose shots you used after the score, and you see here how many each of you has.'];
    if (!x.ready) return [NEEDS_HOLE(x), all];
    const { text, chasing, leaders } = chase(x, 'stroke', true);
    return [text, chasing.length ? lastHole(x, chasing[0], leaders) : '', all];
  },
  highlow(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const { text, chasing } = chase(x, 'point');
    return [text, `${count(x.pay.best, 'point')} for the best score, ${x.pay.worst} for the lower of the worst scores.`, outOfReach(x, chasing, x.pay.best + x.pay.worst)];
  },
  nines(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const { text, chasing } = chase(x, 'point');
    const places = Object.values(x.pay);
    const most = Math.max(...places) - Math.min(...places);
    return [text, `${placesOf(x)} points, and ties share. The most you can gain on somebody is ${most}.`, outOfReach(x, chasing, most)];
  },
  bingo(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const { text, chasing } = chase(x, 'point');
    const { green, pin, hole } = x.pay;
    return [text, x.own ? `First on the green ${green}, nearest the pin ${pin}, first in the hole ${hole}. Furthest from the hole plays first.` : 'Furthest from the hole plays first, to keep the three points fair.', outOfReach(x, chasing, green + pin + hole)];
  },
  vegas(x) {
    const at = (a, b) => vegasNumber([a, b]);
    if (x.par === null) return ['The lower score goes first: 4 and 5 make 45.', 'So a stroke on the better score is worth 10, and on the other 1.'];
    return [`Two pars make ${at(x.par, x.par)} here.`, `One birdie makes it ${at(x.par - 1, x.par)}, one bogey ${at(x.par, x.par + 1)}, two bogeys ${at(x.par + 1, x.par + 1)}.`];
  },
  wolf(x) {
    const n = x.all.length;
    const order = wolfOrder(x.card, x.i);
    const { pair, againstPair, alone, againstAlone, blind, againstBlind } = x.pay;
    return [
      `Tee order: ${order.map((p) => x.names[p]).join(', ')}.`,
      `Partner: ${count(pair, 'point')} each if you win, ${againstPair} ${n === 3 ? 'to the other player' : 'to each of the others'} if you lose. Alone: ${alone}, or ${againstAlone} to each of the others. Blind: ${blind}, or ${againstBlind} each.`,
      x.left <= 1 ? 'This is the last hole.' : wolfKnown(cardBefore(x.card, x.i), x.i + 1) ? `Next wolf: ${x.names[wolfOn(x.card, x.i + 1)]}, on hole ${x.no + 1}.` : `Next wolf: whoever is last on points, on hole ${x.no + 1}.`,
    ];
  },
};

/** Scramble: how many tee shots of each player were used on the holes before this one. '' while none was told. */
function teeShots(x) {
  const n = x.all.map(() => 0);
  range(x.i).forEach((h) => shotsUsed(x.card, h).forEach((team) => team && team[0] >= 0 && n[team[0]]++));
  return sum(n) ? `Tee shots used: ${x.groups.map((g) => g.map((p) => `${x.names[p]} ${n[p]}`).join(', ')).join('; ')}.` : '';
}

/** What the closest side has to do on the last hole. */
function lastHole(x, { group, gap }, leaders) {
  if (x.left > 1) return '';
  return `${x.team(group)} must beat ${x.team(leaders)} by ${gap} here to tie, or by ${gap + 1} to win${x.card.format.shots ? ', after shots' : ''}.`;
}

/** Shots each player still gets, from this hole on: '' without shots, or while a stroke index is missing. */
function shotsToCome(x) {
  if (!x.card.format.shots) return '';
  const rest = x.all.map((p) => range(x.left).map((k) => x.shotsFor(p, x.i + k)));
  if (rest.flat().includes(null)) return '';
  return `Shots still to come, with this hole: ${x.all.map((p) => `${x.names[p]} ${signed(sum(rest[p])).replace('+', '')}`).join(', ')}.`;
}

/** Stableford: the strokes for a birdie, a par, a bogey and a double bogey (3, 2 and 1 points and none), for each player, or null while the par or an index is missing. */
function pointsNeeded(x) {
  if (x.par === null || x.all.some((p) => x.shotsFor(p) === null)) return null;
  return x.all.map((p) => ({ p, name: x.names[p], strokes: [3, 2, 1, 0].map((n) => strokesFor(x, p, n)) }));
}
/** What stands above those strokes: the points. The last is where picking up costs nothing more. */
function pointsHeads({ pay: { birdie, par, bogey, double, worse } }) {
  return [birdie, par, bogey].map((n) => count(n, 'pt')).concat(double || worse ? count(double, 'pt') : 'Pick up');
}

/** Who gets a shot here, in the games where it is not in the text already. */
function shotsHere(x) {
  if (!x.card.format.shots || ['stableford', 'par'].includes(x.type)) return '';
  const got = x.all.map((p) => x.shotsFor(p));
  if (got.includes(null)) return '';
  if (x.type === 'scramble') {
    const some = x.groups.filter(([p]) => got[p]);
    const has = ([p]) => (got[p] < 0 ? `gives back ${-got[p]}` : count(got[p], 'shot'));
    if (x.groups.length < 2) return some.length ? `The team ${got[0] < 0 ? has(some[0]) : `gets ${has(some[0])}`} here.` : 'The team gets no shot here.';
    return some.length ? `Shots here: ${some.map((g) => `${x.team(g)} ${has(g).replace(/ shots?$/, '')}`).join('; ')}.` : 'Nobody gets a shot here.';
  }
  const some = x.all.filter((p) => got[p]);
  return some.length ? `Shots here: ${some.map((p) => (got[p] < 0 ? `${x.names[p]} gives back ${-got[p]}` : `${x.names[p]} ${got[p]}`)).join(', ')}.` : 'Nobody gets a shot here.';
}

/** Games of holes won: whoever won the last one goes first. In the others the lowest strokes on the last hole do. */
const BY_WINNER = ['match', 'nassau', 'sixes'];

/**
 * Who tees off first, as far as the card can tell, or ''. Ties keep the order of the tee before, so it looks further back;
 * the order on the first tee is not known, so a tie all the way back says nothing.
 */
export function teeOrder(card, i) {
  const { type } = card.format;
  if (type === 'wolf' || type === 'scramble' || card.players.length < 2) return ''; // in a scramble a team picks its own order
  const names = gameNames(card);
  if (BY_WINNER.includes(type)) {
    const from = type === 'sixes' ? i - (i % 6) : 0;
    const { holes } = playGame(cardBefore(card, i));
    for (let h = i - 1; h >= from && holes[h]; h--) {
      const w = holes[h].winners;
      if (w.length) return `${listed(w.map((p) => names[p]))} ${verb(w, 'tees', 'tee')} off first.`;
    }
    return '';
  }
  const back = [];
  for (let h = i - 1; h >= 0 && card.players.every((x) => x.strokes[h] !== null); h--) back.push(h);
  const compare = (a, b) => { const h = back.find((k) => card.players[a].strokes[k] !== card.players[b].strokes[k]); return h === undefined ? 0 : card.players[a].strokes[h] - card.players[b].strokes[h]; };
  const order = range(card.players.length).sort(compare);
  const clear = order.slice(1).map((p, k) => compare(order[k], p) !== 0);
  if (clear.every(Boolean)) return `Tee order: ${order.map((p) => names[p]).join(', ')}.`;
  return clear[0] ? `${names[order[0]]} tees off first.` : '';
}

/* ------------------------------------------------- while scores come in */

/** What the hole would be for player `p`, in words, on a card where everybody has a score. '' when it does not count. */
const OUTCOME = {
  match: (x, p) => { const h = x.after.holes[x.i]; return !h ? '' : !h.winners.length ? 'halves it' : h.winners.includes(p) ? 'wins the hole' : 'loses it'; },
  skins(x, p) {
    const w = x.after.holes[x.i].winners;
    const n = x.before.carried + 1;
    return !w.length ? (x.left === 1 ? 'ties, so nobody takes it' : 'ties and carries') : w[0] === p ? `takes ${count(n, 'skin')}` : `leaves ${n === 1 ? 'it' : 'them'} to ${x.names[w[0]]}`;
  },
  rabbit(x, p) {
    const { holder } = x.after;
    return holder < 0 ? 'catches nothing' : holder === p ? (x.before.holder === p ? 'keeps the rabbit' : 'takes the rabbit') : x.before.holder === holder ? `leaves it with ${x.names[holder]}` : `gives it to ${x.names[holder]}`;
  },
  vegas(x, p) { const [a, b] = mineAndTheirs(x, p); return a ? `wins ${a}` : b ? `loses ${b}` : 'gives nobody points'; },
  highlow(x, p) { const [a, b] = mineAndTheirs(x, p); return a === b ? `shares it ${a}–${b}` : `${a > b ? 'wins' : 'loses'} it ${a}–${b}`; },
  wolf(x, p) { const { points, winners } = x.after.holes[x.i]; return winners.includes(p) ? `wins ${points[p]}` : winners.length ? 'loses' : 'ties'; },
  nines: (x, p) => `gets ${number(x.after.holes[x.i].points[p])}`,
};
OUTCOME.nassau = OUTCOME.sixes = OUTCOME.match;
const mineAndTheirs = (x, p) => { const { points } = x.after.holes[x.i]; return [points[p], points[x.groups.find((g) => !g.includes(p))[0]]]; };

const withStrokes = (card, p, i, v) => ({ ...card, players: card.players.map((x, q) => (q === p ? { ...x, strokes: x.strokes.map((s, h) => (h === i ? v : s)) } : x)) });

/** One player still to score: what each score would do. The strokes are as taken, before any shot. */
function lastToScore(x, p) {
  const say = OUTCOME[x.type];
  const n = x.shotsFor(p);
  if (!say || !x.ready || n === null) return null;
  const around = (x.par ?? 4) + n;
  const from = Math.max(1, around - (x.type === 'vegas' ? 1 : 2));
  const to = Math.min(MOST_STROKES, around + (x.type === 'vegas' ? 2 : 3));
  const outcome = (v) => {
    const card = withStrokes(x.card, p, x.i, v);
    const after = playGame(cardBefore(card, x.i + 1));
    return after.holes[x.i] ? say({ ...x, card, after }, p) : '';
  };
  const results = range(to - from + 1).map((k) => outcome(from + k));
  if (results.includes('')) return null;
  const bands = [];
  results.forEach((text, k) => (last(bands)?.text === text ? (last(bands).to = from + k) : bands.push({ text, from: from + k, to: from + k })));
  if (bands.length < 2) return null; // no score that is likely changes anything
  // 'or better' and 'or more' only where they are true all the way
  const best = outcome(1) === bands[0].text;
  const worst = outcome(MOST_STROKES) === last(bands).text;
  const said = bands.map((b, k) => `${best && !k && b.to > b.from ? `${b.to} or better` : worst && k === bands.length - 1 ? `${b.from} or more` : b.to === b.from ? b.from : `${b.from} ${b.to - b.from > 1 ? 'to' : 'or'} ${b.to}`} ${b.text}`);
  return told(`${x.names[p]} still to score${n ? `, ${n > 0 ? `with ${n === 1 ? 'a shot' : `${n} shots`}` : `giving back ${-n}`}` : ''}`, [`${said.join(', ')}.`]);
}

/** In pairs where only the better score counts: what the partner of somebody who is in still needs. */
function partnerToScore(x, open) {
  const lines = [];
  for (const group of x.groups) {
    const p = group.find((q) => open.includes(q));
    const mate = group.find((q) => !open.includes(q));
    if (p === undefined || mate === undefined || x.shotsFor(p) === null || x.shotsFor(mate) === null) continue;
    const points = (q, v) => stablefordPoints(v - x.shotsFor(q), x.par, x.card.format);
    const better = x.type === 'bestball' ? (v) => v - x.shotsFor(p) < x.netFor(mate) : (v) => points(p, v) > points(mate, x.card.players[mate].strokes[x.i]);
    const most = Math.max(0, ...range(MOST_STROKES).map((k) => k + 1).filter(better));
    if (!range(most).every((k) => better(k + 1))) continue; // own points where a better score can be worth less: no one line says it
    lines.push(`${x.named(mate)} is in, so ${x.names[p]} ${most ? `counts with ${most} or better` : 'cannot improve it'}.`);
  }
  return lines.length ? told('Only the better score counts', lines) : null;
}

/** What each score would do for player `p`, in a word or two for the buttons: { 3: 'Win', 4: 'Halve' }. {} while that cannot be said. */
const WORD = {
  match: (x, p) => { const h = x.after.holes[x.i]; return !h ? '' : !h.winners.length ? 'Halve' : h.winners.includes(p) ? 'Win' : 'Lose'; },
  skins: (x, p) => { const w = x.after.holes[x.i].winners; return !w.length ? 'Tie' : w[0] === p ? `Take ${x.before.carried + 1}` : 'No skin'; },
  rabbit(x, p) {
    const { holder } = x.after;
    const had = x.before.holder;
    return holder === p ? (had === p ? 'Keep it' : 'Take it') : had === p ? 'Lose it' : x.after.holes[x.i].winners.length ? 'Miss' : 'Tie';
  },
  vegas(x, p) { const [a, b] = mineAndTheirs(x, p); return a ? `+${a}` : b ? `−${b}` : 'Tie'; },
  highlow(x, p) { const [a, b] = mineAndTheirs(x, p); return `${a}–${b}`; },
  wolf(x, p) { const { points, winners } = x.after.holes[x.i]; return winners.includes(p) ? count(points[p], 'pt') : winners.length ? 'Lose' : 'Tie'; },
  nines: (x, p) => count(x.after.holes[x.i].points[p], 'pt'),
};
WORD.nassau = WORD.sixes = WORD.match;

export function scoreWords(card, i, p, scores) {
  if (!card.format) return {};
  const x = look(card, i);
  const { type, par } = x;
  const n = x.shotsFor(p);
  if (n === null) return {};
  // against par nobody else matters
  if (type === 'stableford') return par === null ? {} : Object.fromEntries(scores.map((v) => [v, count(stablefordPoints(v - n, par, card.format), 'pt')]));
  if (type === 'par') {
    const say = x.own ? [x.pay.over, x.pay.level, x.pay.under].map((v) => count(v, 'pt')) : ['Lose', 'Halve', 'Win'];
    return par === null ? {} : Object.fromEntries(scores.map((v) => [v, say[Math.sign(par + n - v) + 1]]));
  }
  if (!WORD[type] || !x.ready || x.all.some((q) => q !== p && card.players[q].strokes[i] === null)) return {};
  return Object.fromEntries(scores.map((v) => {
    const tried = withStrokes(card, p, i, v);
    const after = playGame(cardBefore(tried, i + 1));
    return [v, after.holes[i] ? WORD[type]({ ...x, card: tried, after }, p) : ''];
  }));
}

/* ------------------------------------------------------ after the hole */

const REL = (n) => (n === 0 ? 'par' : `${Math.abs(n)} ${n < 0 ? 'under' : 'over'} par`);
/** 'Ann 4 beats Ben 5', for the best scores of two sides. */
const beats = (x, won, lost) => { const a = x.lowest(won); return `${x.list(a)} ${verb(a, 'beats', 'beat')} ${x.list(x.lowest(lost))}.`; };
/** The points of a hole, best first: 'Ben 3 points, Ann 2, Cat 0'. */
const paid = (x, points) => x.all.slice().sort((a, b) => points[b] - points[a]).map((p, k) => `${x.names[p]} ${k ? number(points[p]) : count(points[p], 'point')}`).join(', ');
const everybody = (x) => x.all.map((p) => x.named(p)).join(', ');

function afterMatch(x) {
  const m = x.after.matches.find((y) => y.from <= x.i && x.i < y.to);
  const { winners } = x.after.holes[x.i];
  const lost = m.sides.find((side) => side !== winners);
  if (!winners.length) return ['Halved', `${m.sides.map((side) => x.list(x.lowest(side))).join(' against ')}.`];
  return [`${x.team(winners)} ${verb(winners, 'wins', 'win')} the hole`, beats(x, winners, lost)];
}

/** The best score alone, or who share it. */
function best(x) {
  const low = x.lowest(x.all);
  const rest = x.all.filter((p) => !low.includes(p));
  return low.length > 1 ? `${x.list(low)} share the best score.` : `${x.named(low[0])} beats ${x.list(rest)}.`;
}

/** A game of two sides: both numbers of points. */
const twoSides = (x) => { const { points } = x.after.holes[x.i]; const [a, b] = x.groups; return { a, b, pa: points[a[0]], pb: points[b[0]] }; };

const AFTER = {
  match: afterMatch,
  nassau: (x) => [...afterMatch(x), `${x.after.parts.filter((_, k) => { const m = x.after.matches[k]; return m.from <= x.i && x.i < m.to; }).map((q) => `${q.name}: ${q.text}`).join('. ')}.`],
  sixes(x) {
    const m = x.after.matches[Math.floor(x.i / 6)];
    const state = m.over ? (m.best ? `${m.score}: ${count(x.pay.win, 'point')} each.` : `This six is halved: ${x.pay.half === 0.5 ? 'half a point' : count(x.pay.half, 'point')} each.`) : `This six: ${m.score}, ${m.left} to play.`;
    return [...afterMatch(x), state];
  },
  skins(x) {
    const { winners: [p] } = x.after.holes[x.i];
    const n = x.before.carried + 1;
    if (p === undefined) return [x.left === 1 ? `${count(n, 'skin')} left over` : `Tied, so the next hole is worth ${count(n + 1, 'skin')}`, best(x)];
    return [`${x.names[p]} takes ${count(n, 'skin')}`, best(x), n > 1 ? `1 for this hole and ${n - 1} carried.` : ''];
  },
  rabbit(x) {
    const { winners: [p] } = x.after.holes[x.i];
    const had = x.before.holder;
    const { holder } = x.after;
    const main = holder < 0 ? 'Nobody catches the rabbit' : holder === had ? `${x.names[holder]} keeps the rabbit` : `${x.names[holder]} takes the rabbit${had >= 0 ? ` from ${x.names[had]}` : ''}`;
    const pays = x.i % 9 === 8;
    return [main, p === undefined ? best(x) : `${x.named(p)} is the best score, and nobody shares it.`, !pays ? '' : holder < 0 ? 'Nobody gets the point for this nine.' : `That is ${x.own ? count(x.i < 9 ? x.pay.nine : x.pay.eighteen, 'point') : 'a point'} for ${x.names[holder]}.`];
  },
  stableford(x) {
    const { points } = x.after.holes[x.i];
    const own = x.all.map((p) => stablefordPoints(x.netFor(p), x.par, x.card.format));
    return [x.card.format.sides ? x.groups.map((g, k) => `${x.team(g)} ${k ? number(points[g[0]]) : count(points[g[0]], 'point')}`).join(', ') : paid(x, points), ...x.all.map((p) => `${x.named(p)} is ${REL(x.netFor(p) - x.par)}: ${count(own[p], 'point')}.`)];
  },
  par(x) {
    const { points } = x.after.holes[x.i];
    return [x.all.map((p) => `${x.names[p]} ${signed(points[p])}`).join(', '), ...x.all.map((p) => `${x.named(p)} is ${REL(x.netFor(p) - x.par)}: ${signed(points[p])}.`)];
  },
  stroke(x) {
    const low = x.lowest(x.all);
    const main = low.length === x.all.length ? 'Nobody gains a stroke' : `${x.team(low)} ${verb(low, 'has', 'have')} the best score`;
    return [main, `${everybody(x)}.`, low.length === x.all.length ? '' : `Gained: ${x.all.filter((p) => !low.includes(p)).map((p) => `${x.netFor(p) - x.netFor(low[0])} on ${x.names[p]}`).join(', ')}.`];
  },
  bestball(x) {
    const { a, b, pa, pb } = twoSides(x);
    const won = pa < pb ? a : b;
    const counts = [a, b].map((g) => { const low = x.lowest(g); return `${x.list(low)} ${verb(low, 'counts', 'count')}`; });
    return [pa === pb ? 'Nobody gains a stroke' : `${x.team(won)} gain ${count(Math.abs(pa - pb), 'stroke')}`, `${counts.join(', ')}.`];
  },
  scramble(x) {
    const used = shotsUsed(x.card, x.i);
    const shots = x.groups.map((g, t) => {
      const list = used[t];
      if (!list) return '';
      const said = [list[0] >= 0 ? `tee shot ${x.names[list[0]]}` : '', list.length > 1 && list.at(-1) >= 0 ? `holed by ${x.names[list.at(-1)]}` : ''].filter(Boolean).join(', ');
      return !said ? '' : x.groups.length > 1 ? `${x.team(g)}: ${said}.` : `${said[0].toUpperCase()}${said.slice(1)}.`;
    });
    if (x.groups.length < 2) {
      const gross = x.card.players[0].strokes[x.i];
      return [resultName(gross, x.par) || count(gross, 'stroke'), x.shotsFor(0) ? `N${x.score(0).slice(1)}.` : '', ...shots];
    }
    const { a, b, pa, pb } = twoSides(x);
    return [pa === pb ? 'Nobody gains a stroke' : `${x.team(pa < pb ? a : b)} gain ${count(Math.abs(pa - pb), 'stroke')}`, `${x.team(a)} ${x.score(a[0])}, ${x.team(b)} ${x.score(b[0])}.`, ...shots];
  },
  highlow(x) {
    const { a, b, pa, pb } = twoSides(x);
    const by = (g) => [...g].sort((p, q) => x.netFor(p) - x.netFor(q));
    const [ga, gb] = [by(a), by(b)];
    const point = (k, name) => {
      const d = x.netFor(ga[k]) - x.netFor(gb[k]);
      const [w, l] = d < 0 ? [ga, gb] : [gb, ga];
      return `${name}: ${d ? `${x.named(w[k])} beats ${x.named(l[k])}` : `${x.named(ga[k])} ties ${x.named(gb[k])}, no point`}.`;
    };
    const [most, least] = [Math.max(pa, pb), Math.min(pa, pb)];
    const main = pa === pb ? (pa ? `${count(pa, 'point')} each` : 'No points') : `${x.team(pa > pb ? a : b)} take ${!x.own && most === 2 ? 'both points' : count(most, 'point')}${least ? ` to ${least}` : ''}`;
    return [main, point(0, 'Best scores'), point(1, 'Worst scores')];
  },
  vegas(x) {
    const { a, b, pa, pb } = twoSides(x);
    const number = (g) => vegasNumber(g.map(x.netFor));
    const [won, lost] = pb > pa ? [b, a] : [a, b];
    return [pa === pb ? 'Same number, no points' : `${x.team(won)} win ${count(pa || pb, 'point')}`,
      pa === pb ? `Both sides make ${number(a)}.` : `${number(won)} against ${number(lost)}, a difference of ${pa || pb}.`, `${everybody(x)}.`];
  },
  wolf(x) {
    const { points, winners: got } = x.after.holes[x.i];
    const mark = x.card.format.marks[x.i];
    const wolf = wolfOn(x.card, x.i);
    const solo = wolfAlone(mark);
    const pack = solo ? [wolf] : [wolf, Number(mark)];
    const others = x.all.filter((p) => !pack.includes(p));
    if (!got.length) return ['Tied, no points', `${x.list(x.lowest(pack))} for the wolf’s side, ${x.list(x.lowest(others))} for the others.`];
    const won = got.includes(wolf);
    const n = count(points[got[0]], 'point');
    const way = mark === BLIND ? 'blind' : 'alone';
    const main = solo ? (won ? `${x.names[wolf]} beats ${others.length > 2 ? 'all three' : 'both'} ${way}, ${n}` : `${x.names[wolf]} loses ${way}, ${n} each to the others`) : won ? `${x.team(pack)} win, ${n} each` : `${x.team(others)} ${verb(others, 'beats', 'beat')} the wolf, ${n}${others.length > 1 ? ' each' : ''}`;
    return [main, won ? beats(x, pack, others) : beats(x, others, pack)];
  },
  nines(x) {
    const { points } = x.after.holes[x.i];
    const same = x.all.filter((p) => x.all.some((q) => q !== p && x.netFor(q) === x.netFor(p)));
    const why = !same.length ? `All different: ${placesOf(x)}.` : same.length === 3 ? `All three tie, so everybody gets ${number(points[0])}.` : x.lowest(x.all).length === 2 ? `${x.team(same)} tie for best and share ${x.pay.first} and ${x.pay.second}: ${number(points[same[0]])} each.` : `${x.team(same)} tie for last and share ${x.pay.second} and ${x.pay.third}: ${number(points[same[0]])} each.`;
    return [paid(x, points), `${everybody(x)}.`, why];
  },
  bingo(x) {
    const { points } = x.after.holes[x.i];
    const mark = x.card.format.marks[x.i];
    return [paid(x, points), `${['First on the green', 'Nearest the pin', 'First in the hole'].map((what, k) => `${what}: ${x.names[Number(mark[k])]}`).join('. ')}.`];
  },
};

const LACKS = {
  par: () => 'Enter the par to see what this hole counts',
  index: () => 'Enter the stroke index to see what this hole counts',
  wolf: () => 'Mark the wolf’s pick to see what this hole pays',
  bingo(x) {
    const mark = x.card.format.marks[x.i] || '---';
    return `Still to mark: ${listed(['first on the green', 'nearest the pin', 'first in the hole'].filter((_, k) => mark[k] === '-'))}`;
  },
};

function afterHole(x) {
  if (x.after.holes[x.i]) {
    const [main, ...lines] = AFTER[x.type](x);
    return told(main, lines);
  }
  if (!x.ready) return { main: `This hole counts once hole ${x.waits} is complete`, lines: [] };
  const needs = x.after.at === x.i && standing({ ...cardBefore(x.card, x.i + 1), status: 'finished' }).waiting?.needs;
  return LACKS[needs] ? { main: LACKS[needs](x), lines: [] } : null; // null: a match that was over before this hole
}

/**
 * The help for hole `i`, or null for a card without a game:
 *   tee      { main, lines, table, heads }: from the holes before it only, so it does not change while the hole is scored
 *   now      null, or { main, lines } while some scores are missing
 *   result   null, or { main, lines } once everybody has a score
 */
export function gameHelp(card, i) {
  if (!card.format) return null;
  const x = look(card, i);
  const [main, ...more] = TEE[x.type](x);
  const over = BY_WINNER.includes(x.type) && x.ready && !live(x).length;
  const facts = over ? '' : [shotsHere(x), teeOrder(card, i)].filter(Boolean).join(' ');
  const previous = i && x.before.holes[i - 1] ? lastResult(card, i - 1) : null;
  const open = x.all.filter((p) => card.players[p].strokes[i] === null);
  const pairs = card.format.sides && (x.type === 'bestball' || (x.type === 'stableford' && x.par !== null));
  return {
    tee: { ...told(main, [...more, facts, previous ? `Hole ${x.no - 1}: ${previous.main}.` : '']), ...(x.type === 'stableford' ? { table: pointsNeeded(x), heads: pointsHeads(x) } : { table: null }) },
    now: !open.length || open.length === x.all.length ? null : pairs ? partnerToScore(x, open) : open.length === 1 ? lastToScore(x, open[0]) : null,
    result: open.length ? null : afterHole(x),
  };
}

/** What hole `i` paid and why: { main, lines }, or null when it does not count (yet). */
export function lastResult(card, i) {
  const x = look(card, i);
  return x.after.holes[i] ? afterHole(x) : null;
}
