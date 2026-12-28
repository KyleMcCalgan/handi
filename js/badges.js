// The rules that give the badges: pure, no DOM, no Firebase and no clock (tests/badges.test.js).
// The exact conditions are section 4 of docs/badges-contract.md, and every number comes from `at` in js/badge-list.js.
//
// evaluate() goes through the rounds once, oldest first, because runs, records and totals need the order. It keeps what
// each round earned, and only then adds everything up: Golf Bug takes a badge back from an earlier round.

import { BADGES, badgeOf, orderOf, topGrade, topCount } from './badge-list.js?v=20261228-3';
import { validHoleScores, HOLE_COUNT } from './prince.js?v=20261228-3';
import { validPutts, validFairways, greensHit } from './hole-stats.js?v=20261228-3';
import { lostOf, validLost } from './lost-balls.js?v=20261228-3';
import { durationText } from './live.js?v=20261228-3';
import { formatOf } from './formats.js?v=20261228-3';

const EARLIER_FOR_BEST = 5; // rounds before Personal Best can be earned
const EARLIER_FOR_COURSE_BEST = 2;
const DAY = 86400000;

/* ------------------------------------------------------------ small tools */

const atOf = (id) => badgeOf(id).at;
/** The highest grade whose number passes `ok`, or 0. */
const top = (id, ok) => atOf(id).reduce((g, at, i) => (at !== null && ok(at) ? i + 1 : g), 0);
const reach = (id, value) => top(id, (at) => value >= at);
/** The one grade of a badge that has only one. */
const onlyGrade = (id) => atOf(id).indexOf(true) + 1;
/** A run is earned only when it is exactly at a grade, and starts again after the last one. */
const exact = (id, run) => atOf(id).indexOf(run) + 1;
const lastOf = (id) => Math.max(...atOf(id).filter((at) => at !== null));

const num = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v));
const oneDecimal = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
const sum = (a) => a.reduce((s, v) => s + v, 0);
const howMany = (a, ok) => a.reduce((n, v, i) => n + (ok(v, i) ? 1 : 0), 0);
const longest = (a, ok) => {
  let run = 0;
  let most = 0;
  for (let i = 0; i < a.length; i++) {
    run = ok(a[i], i) ? run + 1 : 0;
    if (run > most) most = run;
  }
  return most;
};
/** [1-based hole numbers] that pass. */
const holesWhere = (a, ok) => a.flatMap((v, i) => (ok(v, i) ? [i + 1] : []));
const holesText = (list) =>
  list.length === 1 ? `hole ${list[0]}` : `holes ${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;

/** { day (days since 1970), year, month, date of month, week (Monday to Sunday), weekday (0 Sunday) } or null. */
function dateOf(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text));
  if (!m) return null;
  const [year, month, date] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const day = Date.UTC(year, month - 1, date) / DAY;
  return { day, year, month, date, week: Math.floor((day + 3) / 7), weekday: (((day + 4) % 7) + 7) % 7 };
}

/** The course's pars for this round, 18 of them, or null. A nine-hole card is played twice. */
function parsFor(round, parsOf) {
  const pars = parsOf?.(round);
  if (!Array.isArray(pars) || !pars.every((p) => Number.isInteger(p) && p > 0)) return null;
  if (pars.length === HOLE_COUNT) return pars;
  return pars.length === HOLE_COUNT / 2 ? [...pars, ...pars] : null;
}

/** Everything about a round that more than one rule looks at. */
function read(round, parsOf, venueOf, notes) {
  const full = round.holes !== 9;
  const note = notes?.get?.(round.id) ?? round.played;
  const h = full && validHoleScores(round.holeScores) ? round.holeScores : null;
  const pars = full ? parsFor(round, parsOf) : null;
  const putts = full && validPutts(round.putts) && round.putts.every((v) => v !== null) ? round.putts : null;
  return {
    r: round,
    full,
    note: note && typeof note === 'object' ? note : {},
    h,
    pars,
    strokes: h && pars ? h.map((v, i) => pars[i] + v) : null,
    putts,
    fairways: full && validFairways(round.fairways) ? round.fairways : null,
    lost: lostOf(round),
    score: num(round.score),
    par: num(round.par),
    venue: String((venueOf ? venueOf(round) : round.courseId) || String(round.course || '').toLowerCase()),
    date: dateOf(round.date),
  };
}

/** Putts, fairways and balls lost on every hole. Without pars every hole needs a fairway. */
const everyDetail = (x) =>
  Boolean(x.full && x.putts && validLost(x.r.lost) && x.fairways && x.fairways.every((v, i) => v !== null || x.pars?.[i] === 3));

/* ----------------------------------------------------------- golf badges */

/** The badges of one qualifying 18-hole round. `past` is what the earlier ones left behind, and is brought up to date. */
function golf(x, past, give) {
  const { r, note, h, pars, strokes, putts, fairways, lost, score, par } = x;
  const only = (id, detail = '', n = 1) => give(id, onlyGrade(id), detail, n);

  if (par >= 68 && Number.isFinite(score)) give('barrier', top('barrier', (at) => score < at), String(score));

  const before = oneDecimal(note.before);
  const after = oneDecimal(note.after);
  const value = oneDecimal(note.value);
  const better = Math.round((before - value) * 10) / 10;
  give('under', reach('under', better), `${better.toFixed(1)} better`);
  give('club', top('club', (at) => before > at && after <= at), after.toFixed(1));
  const lowest = past.lowest.get(note.mode) ?? Infinity;
  if (after < before && after < lowest) only('newlow', after.toFixed(1));
  for (const v of [before, after]) {
    if (v < (past.lowest.get(note.mode) ?? Infinity)) past.lowest.set(note.mode, v);
  }

  const vsPar = score - par;
  if (Number.isFinite(vsPar)) {
    if (past.scored >= EARLIER_FOR_BEST && vsPar < past.best) only('best', String(score));
    past.scored++;
    past.best = Math.min(past.best, vsPar);

    if (x.venue) {
      const key = `${x.venue}|${r.teeId || r.tee || ''}`;
      const course = past.tees.get(key) || { n: 0, best: Infinity };
      if (course.n >= EARLIER_FOR_COURSE_BEST && vsPar < course.best) only('coursebest', String(score));
      past.tees.set(key, { n: course.n + 1, best: Math.min(course.best, vsPar) });
    }

    past.up = past.up && vsPar < past.previous ? past.up + 1 : 1;
    past.previous = vsPar;
    give('ontheup', exact('ontheup', past.up), `${past.up} rounds`);
    if (past.up >= lastOf('ontheup')) past.up = 0;

    if (vsPar < 0) only('red', `${-vsPar} under par`);
  }

  if (Number.isFinite(score)) {
    if (score === past.score) only('again', String(score));
    past.score = score;
  }

  if (h) holeBadges(x, give, only);

  if (strokes) {
    const front = sum(strokes.slice(0, 9));
    const back = sum(strokes.slice(9));
    if (front === back) only('mirror', `${front} and ${back}`);
    const eights = holesWhere(strokes, (s) => s === 8);
    if (eights.length) give('snowman', reach('snowman', eights.length), holesText(eights));
  }

  if (putts) {
    const ones = howMany(putts, (p) => p <= 1);
    give('putter', reach('putter', ones), `${ones} holes`);
    const total = sum(putts);
    give('silky', top('silky', (at) => total <= at), `${total} putts`);
    const threes = howMany(putts, (p) => p >= 3);
    give('threeputt', reach('threeputt', threes), `${threes} holes`);
    const clear = (from, to) => putts.slice(from, to).every((p) => p < 3);
    const holes = !threes ? HOLE_COUNT : clear(0, 9) || clear(9, 18) ? HOLE_COUNT / 2 : 0;
    give('nothree', reach('nothree', holes));
  }

  if (h && putts) {
    const greens = greensHit(h, putts);
    const hit = howMany(greens, (g) => g === true);
    give('greens', reach('greens', hit), `${hit} greens`);
    const saved = howMany(greens, (g, i) => g === false && h[i] <= 0);
    give('scrambler', reach('scrambler', saved), `${saved} holes`);
    // Without pars a hole two or more under could be an ace, so it is left out.
    const chips = holesWhere(putts, (p, i) => p === 0 && (strokes ? strokes[i] !== 1 : h[i] > -2));
    if (chips.length) only('chipin', holesText(chips), chips.length);
  }

  if (pars && fairways) {
    const hit = howMany(fairways, (f, i) => f === 'centre' && pars[i] !== 3);
    give('fairway', reach('fairway', hit), `${hit} fairways`);
  }

  if (lost) {
    give('donor', reach('donor', lost.total), `${lost.total} balls`);
    past.clean = lost.total ? 0 : past.clean + 1;
    give('ball', exact('ball', past.clean), past.clean > 1 ? `${past.clean} rounds in a row` : '');
    if (past.clean >= lastOf('ball')) past.clean = 0;
  }
}

/** The badges that come from the scores on the holes. */
function holeBadges({ h, pars, strokes }, give, only) {
  const ace = (i) => strokes?.[i] === 1;
  const each = (id, list) => list.length && only(id, holesText(list), list.length);
  each('birdie', holesWhere(h, (v, i) => v === -1 && !ace(i)));
  each('eagle', holesWhere(h, (v, i) => v === -2 && !ace(i)));
  each('albatross', holesWhere(h, (v, i) => v <= -3 && !ace(i)));
  if (strokes) each('ace', holesWhere(strokes, (s) => s === 1));

  const birdie = (v) => v <= -1;
  const parred = (v) => v <= 0;
  const birdies = howMany(h, birdie);
  give('haul', reach('haul', birdies), `${birdies} birdies or better`);
  const row = longest(h, birdie);
  give('streak', reach('streak', row), `${row} in a row`);
  const pairs = howMany(h, parred);
  give('pars', reach('pars', pairs), `${pairs} pars or better`);
  const train = longest(h, parred);
  give('train', reach('train', train), `${train} in a row`);
  const worst = Math.max(...h);
  give('clean', top('clean', (at) => worst <= at));

  // A birdie straight after a bad hole, in the grade of how bad it was.
  const bounces = [[], [], [], []];
  for (let i = 1; i < h.length; i++) {
    if (!birdie(h[i]) || h[i - 1] < 1) continue;
    const grade = reach('bounce', h[i - 1]);
    if (grade) bounces[grade - 1].push(i + 1);
  }
  bounces.forEach((list, i) => list.length && give('bounce', i + 1, holesText(list), list.length));

  const firstBad = h.findIndex((v) => !parred(v));
  const opening = firstBad < 0 ? h.length : firstBad;
  give('start', reach('start', opening), `first ${opening} holes`);
  const closing = h.length - 1 - h.findLastIndex((v) => !parred(v));
  give('finish', reach('finish', closing), `last ${closing} holes`);
  const wind = sum(h.slice(0, 9)) - sum(h.slice(9));
  give('wind', reach('wind', wind), `${wind} better`);

  const bogeys = longest(h, (v) => v === 1);
  give('bogeys', reach('bogeys', bogeys), `${bogeys} in a row`);
  if (birdies && worst >= 3) only('coaster');

  if (!pars) return;
  const kinds = new Set(pars.filter((_, i) => birdie(h[i])));
  if ([3, 4, 5].every((p) => kinds.has(p))) only('set');
  const threes = howMany(pars, (p) => p === 3);
  const good = howMany(h, (v, i) => pars[i] === 3 && parred(v));
  // The top grade is every par 3, with at least that many of them.
  const all = atOf('short').findLastIndex((at) => at !== null);
  const short = threes >= atOf('short')[all] && good === threes ? all + 1 : Math.min(all, reach('short', good));
  give('short', short, `${good} par 3s`);
  const big = howMany(h, (v, i) => pars[i] === 5 && birdie(v));
  give('big', reach('big', big), `${big} par ${big === 1 ? '5' : '5s'}`);
}

/* ---------------------------------------------------------- Handi badges */

/** The badges any round can earn, 9 holes and not qualifying too. `hits` is the list of what this round earned. */
function handi(x, past, give, hits) {
  const { note, date, venue } = x;
  const only = (id, detail = '') => give(id, onlyGrade(id), detail);
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  give('keeper', reach('keeper', note.scored));
  give('company', reach('company', note.handi));
  const detail = everyDetail(x);
  if (detail) only('detail');

  if (x.full && Number.isInteger(note.minutes)) give('pace', top('pace', (at) => note.minutes < at), durationText(note.minutes));

  const game = formatOf(note.game);
  if (game) {
    only('game', game.name);
    past.wins = note.won === true ? past.wins + 1 : 0;
    give('bragging', exact('bragging', past.wins), past.wins > 1 ? `${past.wins} in a row` : '');
    if (past.wins >= lastOf('bragging')) past.wins = 0;
    if (!past.games.has(note.game)) {
      past.games.add(note.game);
      give('collector', exact('collector', past.games.size), `${past.games.size} games`);
      if (past.games.size >= lastOf('collector')) past.games.clear();
    }
  }

  past.rounds++;
  const every = top('regular', (at) => past.rounds % at === 0);
  give('regular', every, `${past.rounds} rounds`);

  if (venue) {
    const count = (past.venues.get(venue) || 0) + 1;
    past.venues.set(venue, count);
    if (count === 1) {
      const courses = past.venues.size;
      give('explorer', reach('explorer', courses), plural(courses, 'course'));
    }
    give('home', exact('home', count), `${count} rounds`);
  }

  if (x.full && note.players === 4 && note.won === true && detail) only('full');

  if (!date) return;
  if (date.week !== past.week) {
    past.weeks = date.week === past.week + 1 ? past.weeks + 1 : 1;
    past.week = date.week;
    give('trot', exact('trot', past.weeks), `${past.weeks} weeks`);
    if (past.weeks >= lastOf('trot')) past.weeks = 0;
  }

  // One Golf Bug badge a month: a higher grade takes the place of the one an earlier round had.
  const month = date.year * 12 + date.month;
  if (month !== past.month) Object.assign(past, { month, inMonth: 0, bug: null });
  past.inMonth++;
  const bug = reach('bug', past.inMonth);
  if (bug && bug !== past.bug?.hit.grade) {
    past.bug?.hits.splice(past.bug.hits.indexOf(past.bug.hit), 1);
    give('bug', bug, `${past.inMonth} rounds`);
    past.bug = { hits, hit: hits.at(-1) };
  }

  const onDay = date.day === past.day ? past.onDay + 1 : 1;
  if (onDay === 2) only('double');
  // Sunday, with the Saturday before it played: the dates are in order, so it is the last day before this one.
  if (date.weekday === 0 && onDay === 1 && past.day === date.day - 1) only('weekender');
  past.day = date.day;
  past.onDay = onDay;

  if (date.year !== past.year) {
    past.year = date.year;
    past.months = new Set();
    only('opener');
  }
  if (!past.months.has(date.month)) {
    past.months.add(date.month);
    if (past.months.size === 12) only('months', String(date.year));
  }

  if ((date.month === 12 && date.date >= 24) || (date.month === 1 && date.date === 1)) {
    const winter = date.month === 12 ? date.year : date.year - 1;
    if (winter !== past.winter) {
      past.winter = winter;
      only('festive');
    }
  }
}

/* -------------------------------------------------------------- together */

const newBadge = () => ({ counts: [0, 0, 0, 0], grades: [null, null, null, null], first: null, last: null, rounds: [] });

/**
 * rounds oldest first -> { byRound, badges, counts }, see the contract.
 *   parsOf(round) the course's pars or null · venueOf(round) the course's id · notes: Map id -> note
 */
export function evaluate(rounds, { parsOf, venueOf, notes } = {}) {
  const past = {
    // golf
    lowest: new Map(), scored: 0, best: Infinity, tees: new Map(), up: 0, previous: Infinity, score: null, clean: 0,
    // Handi
    wins: 0, games: new Set(), rounds: 0, venues: new Map(), week: -Infinity, weeks: 0, month: 0, inMonth: 0, bug: null,
    day: -Infinity, onDay: 0, year: 0, months: new Set(), winter: 0,
  };

  const earned = [];
  for (const round of Array.isArray(rounds) ? rounds : []) {
    if (!round || typeof round !== 'object') continue;
    const x = read(round, parsOf, venueOf, notes);
    const hits = [];
    const give = (id, grade, detail = '', n = 1) => {
      if (grade) hits.push({ id, grade, n, detail });
    };
    if (round.qualifying && x.full) golf(x, past, give);
    handi(x, past, give, hits);
    earned.push({ round, hits });
  }

  const byRound = new Map();
  const found = new Map();
  for (const { round, hits } of earned) {
    if (!hits.length) continue;
    hits.sort((a, b) => b.grade - a.grade || orderOf(a.id) - orderOf(b.id));
    byRound.set(round.id, hits);
    const here = { id: round.id, date: round.date };
    for (const { id, grade, n } of hits) {
      let badge = found.get(id);
      if (!badge) found.set(id, (badge = newBadge()));
      badge.counts[grade - 1] += n;
      badge.first ||= here;
      badge.last = here;
      const of = (badge.grades[grade - 1] ||= { count: 0, first: here, last: here });
      of.count += n;
      of.last = here;
      badge.rounds.push({ ...here, grade, n });
    }
  }

  const badges = new Map();
  const counts = {};
  for (const { id } of BADGES) {
    const b = found.get(id);
    if (!b) continue;
    // Newest first; two grades from one round stay hardest first.
    const order = new Map();
    for (const e of b.rounds) if (!order.has(e.id)) order.set(e.id, order.size);
    b.rounds.sort((a, z) => order.get(z.id) - order.get(a.id));
    counts[id] = b.counts;
    badges.set(id, {
      counts: b.counts, grade: topGrade(b.counts), count: topCount(b.counts), first: b.first, last: b.last, grades: b.grades, rounds: b.rounds,
    });
  }
  return { byRound, badges, counts };
}

/**
 * evaluate() for the app, where a fault in here must not stop anything else: it gives no badges, with `failed` set, so
 * that the app can also tell this apart from a player who has none. `notes` is a function; a Map it marks `failed` counts.
 */
export function evaluateSafely(rounds, { notes, ...options } = {}) {
  try {
    const map = notes?.();
    const result = evaluate(rounds, { ...options, notes: map });
    if (map?.failed) result.failed = true;
    return result;
  } catch (error) {
    console.warn('could not work out your badges', error);
    return { byRound: new Map(), badges: new Map(), counts: {}, failed: true };
  }
}
