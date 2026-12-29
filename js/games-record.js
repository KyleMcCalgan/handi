// The games you played on your scorecards, all of them added up: the Games tab of Analysis (js/games-record-view.js). Pure, no
// DOM and no Firebase (tests/games-record.test.js). What happened on one card comes from js/game-facts.js.
//
// Only finished cards that you played on, and only games that were played out: with a hole missing nobody knows who won.
//   you      your place on the card, whatever name is on it
//   others   go by the name on the card, because most of them never link an account. "Kyle " and "kyle" are one person, shown
//            as it was written last. The second of two players with the same name on one card is somebody else: "Kyle (2)"
//   won      in front alone, or your side alone. Never told from points: a group can make winning worth nothing
//   even     what you would win if every player or side in a game won as often as the others
// Points of wolf are only added up over rounds that were played for the same points.

import { placeOf, ENOUGH } from './versus.js?v=20261229-4';
import { GONE } from './live.js?v=20261229-4';
import { FORMATS, pointsOf, hasOwnPoints } from './formats.js?v=20261229-4';
import { gameFacts } from './game-facts.js?v=20261229-4';

export { ENOUGH };
export const ENOUGH_HOLES = 8; // holes before a rate per hole is ranked or named
export const YOU = 'you';

const range = (n) => Array.from({ length: n }, (_, i) => i);
const sum = (a) => a.reduce((s, v) => s + v, 0);
const tidy = (name) => String(name ?? '').trim().replace(/\s+/g, ' ');
const at = (map, key, make) => map.get(key) || map.set(key, make()).get(key);

/* ------------------------------------------------------------- one card */

const known = new WeakMap(); // a card never changes, a corrected one is a new object
function factsOf(card) {
  if (!known.has(card)) known.set(card, gameFacts(card));
  return known.get(card);
}

/** Who is on every place: YOU, a key for a name, or null for somebody who is nobody any more. */
function peopleOn(card, me) {
  const seen = new Map();
  return card.players.map((x, p) => {
    if (p === me) return { key: YOU, name: tidy(x.name) };
    const name = tidy(x.name);
    if (!name || name === GONE) return null;
    const key = `name:${name.toLowerCase()}`;
    const times = (seen.get(key) || 0) + 1;
    seen.set(key, times);
    return times > 1 ? { key: `${key} (${times})`, name: `${name} (${times})` } : { key, name };
  });
}

function gameOn(card) {
  const me = placeOf(card);
  if (card.status !== 'finished' || me < 0 || !card.format || !card.players[me] || card.players[me].name === GONE) return null;
  const told = factsOf(card);
  if (!told?.done) return { unfinished: true };
  const people = peopleOn(card, me);
  const places = range(people.length);
  const side = card.format.sides || places;
  return {
    id: card.id, date: card.date || '', startedAt: card.startedAt || 0, course: tidy(card.courseName), courseId: card.courseId || '',
    type: told.type, name: told.name, result: told.result, holes: card.holes, facts: told.facts, card, me, people, side,
    even: 1 / new Set(side).size,
    results: places.map((p) => (people.length < 2 ? '' : told.leaders.includes(p) ? (told.alone ? 'won' : 'tied') : told.leaders.length ? 'lost' : 'tied')),
  };
}

/** Every game that counts, newest first, and what everybody is called: { games, names: Map key -> name, unfinished }. */
export function readGames(cards) {
  const games = [];
  let unfinished = 0;
  for (const card of cards) {
    try {
      const game = gameOn(card);
      if (game?.unfinished) unfinished++;
      else if (game) games.push(game);
    } catch {
      /* a game that cannot be worked out is none */
    }
  }
  games.sort((a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt);
  const names = new Map();
  for (const { people } of games) for (const x of people) if (x && !names.has(x.key)) names.set(x.key, x.name);
  return { games, names, unfinished };
}

/* --------------------------------------------------------- small helpers */

const none = () => ({ games: 0, won: 0, tied: 0, lost: 0 });
function add(tally, result) {
  tally.games++;
  tally[result]++;
  return tally;
}
export const tallyOf = (results) => results.reduce(add, none());
const rate = (x) => x.won / x.games;

/** The one with the highest `value`, or null when it is shared or there is nobody to compare with. */
export function sole(list, value) {
  if (list.length < 2) return null;
  const [first, second] = [...list].sort((a, b) => value(b) - value(a));
  return value(first) > value(second) ? first : null;
}

/** The people of a board, best first, with the same `rank` for the same value. Whoever has too few games or holes for it comes after, by how many they have. */
export function ranked(list, { value, sample, enough }) {
  const rows = list.filter((x) => sample(x) > 0).map((x) => ({ ...x, value: value(x), sample: sample(x), enough: sample(x) >= enough }));
  rows.sort((a, b) => b.enough - a.enough || (a.enough ? b.value - a.value || b.sample - a.sample : b.sample - a.sample) || (a.key === YOU ? -1 : b.key === YOU ? 1 : a.key.localeCompare(b.key)));
  return rows.map((x) => ({ ...x, rank: x.enough ? 1 + rows.filter((o) => o.enough && o.value > x.value).length : 0 }));
}

const values = (map) => [...map].map(([key, x]) => ({ key, ...x }));

/* ------------------------------------------------------------- all games */

/** Games in a row with the same result, from the newest: { result, games }, and the most you ever won in a row. */
function runsOf(results) {
  const other = results.findIndex((r) => r !== results[0]);
  let best = 0;
  let now = 0;
  for (const r of results) best = Math.max(best, (now = r === 'won' ? now + 1 : 0));
  return { now: { result: results[0] || '', games: other < 0 ? results.length : other }, best };
}

/** You with somebody and against somebody: { partners, opponents } as [{ key, games, won, tied, lost, theirs }], most games first. */
function company(games) {
  const partners = new Map();
  const opponents = new Map();
  for (const { people, side, me, results } of games) {
    people.forEach((x, p) => {
      if (!x || p === me) return;
      const together = side[p] === side[me];
      const tally = add(at(together ? partners : opponents, x.key, () => ({ ...none(), theirs: 0 })), results[me]);
      if (!together && results[p] === 'won') tally.theirs++;
    });
  }
  const often = (a, b) => b.games - a.games || b.won - a.won || a.key.localeCompare(b.key);
  return { partners: values(partners).sort(often), opponents: values(opponents).sort(often) };
}

/** Games won by everybody, you too. */
function everybody(games) {
  const all = new Map();
  for (const { people, results } of games) people.forEach((x, p) => x && add(at(all, x.key, none), results[p]));
  return values(all);
}

const enoughOf = (list) => list.filter((x) => x.games >= ENOUGH);

/** What can be said about whom you play with: whoever wins more against you than you do, the other way round, and your best partner. */
function standouts({ partners, opponents }) {
  const ahead = (x) => (x.won - x.theirs) / x.games;
  const list = enoughOf(opponents);
  const [toughest, easiest] = [sole(list, (x) => -ahead(x)), sole(list, ahead)];
  const partner = sole(enoughOf(partners), rate);
  return { toughest: toughest && ahead(toughest) < 0 ? toughest : null, easiest: easiest && ahead(easiest) > 0 ? easiest : null, partner: partner?.won ? partner : null };
}

/** Everything of every game. Games on your own (Stableford can be) are counted, but have no winner. */
export function overall(games) {
  const versus = games.filter((x) => x.results[x.me]);
  const mine = versus.map((x) => x.results[x.me]);
  const withTally = (list) => {
    const met = list.filter((x) => x.results[x.me]);
    return { count: list.length, ...tallyOf(met.map((x) => x.results[x.me])), even: sum(met.map((x) => x.even)) };
  };
  const types = FORMATS.map(({ type, name }) => ({ type, name, ...withTally(games.filter((x) => x.type === type)) })).filter((x) => x.count).sort((a, b) => b.count - a.count);
  const courses = new Map();
  for (const x of versus) if (x.course) at(courses, x.courseId || x.course.toLowerCase(), () => ({ name: x.course, list: [] })).list.push(x);
  const places = values(courses).map(({ key, name, list }) => ({ key, name, ...withTally(list) }));
  const above = (x) => (x.won - x.even) / x.games;
  const strongest = sole(enoughOf(types), above);
  const course = sole(enoughOf(places), above);
  const favourite = sole(types, (x) => x.count);
  const met = company(versus);
  return {
    ...withTally(games), alone: games.length - versus.length, runs: runsOf(mine), form: mine.slice(0, 10), types,
    favourite: favourite?.count >= ENOUGH ? favourite : null,
    strongest: strongest && above(strongest) > 0 ? strongest : null,
    course: course && above(course) > 0 ? course : null,
    ...met, ...standouts(met), people: everybody(versus),
  };
}

const ofType = (games, type) => games.filter((x) => x.type === type && x.facts);

/* ------------------------------------------------------------------ wolf */

export const HOWS = ['pair', 'alone', 'blind'];
export const SOURCES = ['pair', 'alone', 'partner', 'against'];
const asWolf = () => ({ games: 0, won: 0, tied: 0, lost: 0, points: 0, counted: 0 });
const wolfPerson = () => ({
  rounds: none(), holes: 0, as: { pair: asWolf(), alone: asWolf(), blind: asWolf() }, wolf: 0, chances: 0, picked: 0, even: 0,
  points: 0, counted: 0, from: Object.fromEntries(SOURCES.map((k) => [k, 0])), last: { points: 0, holes: 0, wolf: 0 }, picks: new Map(), pickers: new Map(),
});

/** The rounds with the points that most of them were played for, the usual ones when it is even: only those can be added up. */
function samePoints(games) {
  const sets = new Map();
  for (const x of games) at(sets, Object.values(pointsOf(x.card.format)).join(), () => []).push(x);
  const [most = []] = [...sets.values()].sort((a, b) => b.length - a.length || hasOwnPoints(a[0].card.format) - hasOwnPoints(b[0].card.format));
  return { list: new Set(most), rounds: most.length, own: Boolean(most.length && hasOwnPoints(most[0].card.format)) };
}

function wolfRound(all, { people, facts, results, holes }, adds) {
  const n = people.length;
  const get = (p) => (people[p] ? at(all, people[p].key, wolfPerson) : wolfPerson()); // what a deleted player did goes nowhere
  people.forEach((_, p) => add(get(p).rounds, results[p]));
  for (const { i, wolf, how, partner, won, points } of facts.holes) {
    const result = won === null ? 'tied' : won ? 'won' : 'lost';
    const last = i >= holes - 2;
    for (const p of range(n)) {
      const x = get(p);
      x.holes++;
      if (adds) {
        x.points += points[p];
        x.counted++;
        x.from[p === wolf ? (how === 'pair' ? 'pair' : 'alone') : p === partner ? 'partner' : 'against'] += points[p];
        if (last) x.last.points += points[p];
        if (last) x.last.holes++;
      }
      if (p === wolf || how !== 'pair') continue;
      x.chances++;
      x.even += 1 / (n - 1);
      if (p === partner) x.picked++;
    }
    const w = get(wolf);
    w.wolf++;
    add(w.as[how], result);
    if (adds) {
      w.as[how].points += points[wolf];
      w.as[how].counted++;
      if (last) w.last.wolf++;
    }
    if (partner < 0) continue;
    if (people[partner]) add(at(w.picks, people[partner].key, none), result);
    if (people[wolf]) add(at(get(partner).pickers, people[wolf].key, none), result);
  }
}

/** Rounds of wolf that turned on the last two holes: behind before them and still won, or ahead alone and not. */
function lateTurns(games) {
  const out = { back: 0, slipped: 0 };
  for (const { facts, me, results, people, holes } of games) {
    const before = people.map((_, p) => sum(facts.holes.filter((h) => h.i < holes - 2).map((h) => h.points[p])));
    const others = Math.max(...before.filter((_, p) => p !== me));
    if (before[me] < others && results[me] === 'won') out.back++;
    if (before[me] > others && results[me] !== 'won') out.slipped++;
  }
  return out;
}

/** Wolf, or null when you never played it. `people` has everybody, `you` is one of them. */
export function wolfRecord(all) {
  const games = ofType(all, 'wolf');
  if (!games.length) return null;
  const same = samePoints(games);
  const map = new Map();
  for (const x of games) wolfRound(map, x, same.list.has(x));
  const people = values(map).map((x) => ({ ...x, picks: values(x.picks).sort((a, b) => b.games - a.games), pickers: values(x.pickers).sort((a, b) => b.games - a.games) }));
  const you = people.find((x) => x.key === YOU);
  const enough = (list) => list.filter((x) => x.games >= ENOUGH_HOLES);
  const named = (x) => (games.length >= ENOUGH ? x : null); // one round says nothing about who picks whom
  const favourite = (list) => (list.length > 1 ? sole(list, (x) => x.games) : list[0]?.games >= ENOUGH ? list[0] : null); // if you only ever pick one, that is the one
  const others = people.filter((x) => x.key !== YOU);
  return {
    rounds: games.length, even: sum(games.map((x) => x.even)), usual: { rounds: same.rounds, own: same.own }, people, you, late: lateTurns(games),
    othersAlone: { wolf: sum(others.map((x) => x.wolf)), lone: sum(others.map((x) => x.as.alone.games + x.as.blind.games)) },
    mostPicked: named(sole(people, (x) => x.picked)),
    youPick: named(favourite(you.picks)),
    picksYou: named(favourite(you.pickers)),
    bestWith: named(sole(enough(you.picks), rate)),
  };
}

/* ----------------------------------------------------------------- skins */

export const SCORES = ['eagle', 'birdie', 'par', 'bogey', 'double'];
const scoreName = (over) => SCORES[Math.min(2, Math.max(-2, over)) + 2];
const skinsPerson = () => ({
  rounds: none(), skins: 0, offer: 0, even: 0, holes: 0, biggest: null, carried: { holes: 0, skins: 0 }, best: null,
  by: { 18: { rounds: 0, skins: 0 }, 9: { rounds: 0, skins: 0 } }, scores: Object.fromEntries(SCORES.map((k) => [k, 0])), spots: new Map(),
});

/** Skins, or null when you never played them. `biggest` is the biggest pot anybody won, `left` the skins nobody did. */
export function skinsRecord(all) {
  const games = ofType(all, 'skins');
  if (!games.length) return null;
  const map = new Map();
  const total = { biggest: null, same: 0, left: 0, holes: 0, tied: 0 };
  for (const game of games) {
    const { people, facts, results, holes, card } = game;
    const get = (p) => (people[p] ? at(map, people[p].key, skinsPerson) : skinsPerson());
    const offer = sum(facts.holes.map((h) => h.size));
    total.left += facts.left;
    total.holes += facts.holes.length;
    total.tied += facts.holes.filter((h) => h.winner < 0).length;
    people.forEach((_, p) => {
      const x = get(p);
      const skins = sum(facts.holes.filter((h) => h.winner === p).map((h) => h.size));
      add(x.rounds, results[p]);
      x.skins += skins;
      x.offer += offer;
      x.even += offer / people.length;
      x.by[holes].rounds++;
      x.by[holes].skins += skins;
      if (skins > (x.best?.skins || 0)) x.best = { skins, game };
    });
    for (const { i, hole, winner, size } of facts.holes) {
      if (winner < 0) continue;
      const x = get(winner);
      const pot = { size, hole, game, key: people[winner]?.key || '' };
      x.holes++;
      if (size > (x.biggest?.size || 0)) x.biggest = pot;
      if (size > 1) x.carried.holes++;
      if (size > 1) x.carried.skins += size;
      if (size === total.biggest?.size) total.same++;
      else if (size > (total.biggest?.size || 0)) Object.assign(total, { biggest: pot, same: 0 });
      const par = card.pars[i];
      if (Number.isFinite(par)) x.scores[scoreName(card.players[winner].strokes[i] - par)]++;
      const spot = at(x.spots, `${game.courseId || game.course.toLowerCase()}|${hole}`, () => ({ course: game.course, hole, holes: 0, skins: 0 }));
      spot.holes++;
      spot.skins += size;
    }
  }
  const people = values(map);
  const you = people.find((x) => x.key === YOU);
  return {
    count: games.length, even: sum(games.map((x) => x.even)), ...total, people, you,
    // a hole is one hole at one course, and once is luck
    spots: [...you.spots.values()].filter((x) => x.holes > 1).sort((a, b) => b.holes - a.holes || b.skins - a.skins).slice(0, 3),
  };
}

/* ------------------------------------------------------------- matchplay */

const nine = () => ({ won: 0, tied: 0, lost: 0 });

/** Matchplay, or null when you never played it. `matches` are told from your side: { game, result, up, left, low, high, turn }. */
export function matchRecord(all) {
  const games = ofType(all, 'match');
  if (!games.length) return null;
  const holes = nine();
  const nines = { rounds: 0, front: nine(), back: nine() };
  const people = new Map();
  const matches = games.map((game) => {
    const { facts, me, results, people: on, side } = game;
    const mine = facts.sides.findIndex((s) => s.includes(me));
    const sign = mine ? -1 : 1;
    if (game.holes === 18) nines.rounds++;
    for (const h of facts.holes) {
      const result = h.winner < 0 ? 'tied' : h.winner === mine ? 'won' : 'lost';
      holes[result]++;
      if (game.holes === 18) nines[h.i < 9 ? 'front' : 'back'][result]++;
    }
    on.forEach((x, p) => {
      if (!x) return;
      const row = at(people, x.key, () => ({ ...none(), holes: 0, holesWon: 0 }));
      add(row, results[p]);
      row.holes += facts.holes.length;
      row.holesWon += facts.won[facts.sides.findIndex((s) => s.includes(p))];
    });
    const stood = facts.holes.map((h) => h.up * sign);
    return { game, result: results[me], up: facts.up, left: facts.left, low: Math.min(0, ...stood), high: Math.max(0, ...stood), turn: game.holes === 18 ? stood[8] : null, pairs: new Set(side).size < on.length };
  });
  const most = (list, by) => list.reduce((x, m) => (!x || by(m) > by(x) ? m : x), null);
  const margin = (m) => m.up * 20 + m.left; // 5 & 4 before 5 & 3
  const [won, lost] = ['won', 'lost'].map((r) => matches.filter((m) => m.result === r));
  const average = (list) => (list.length ? sum(list.map((m) => m.up)) / list.length : null);
  const back = won.filter((m) => m.low < 0);
  const slipped = lost.filter((m) => m.high > 0);
  const turned = matches.filter((m) => m.turn !== null);
  const met = company(games);
  return {
    ...tallyOf(matches.map((m) => m.result)), matches, holes, nines, people: values(people),
    margins: { won: average(won), lost: average(lost) }, best: most(won, margin), worst: most(lost, margin),
    back: { games: back.length, most: most(back, (m) => -m.low) }, slipped: { games: slipped.length, most: most(slipped, (m) => m.high) },
    turn: { ahead: tallyOf(turned.filter((m) => m.turn > 0).map((m) => m.result)), behind: tallyOf(turned.filter((m) => m.turn < 0).map((m) => m.result)) },
    close: tallyOf(matches.filter((m) => !m.left).map((m) => m.result)),
    ...met, ...standouts(met),
  };
}
