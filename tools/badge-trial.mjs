// Trial run for the badges (docs/badges-contract.md 4): how often would each grade be earned? Made-up players only, from a
// seeded generator, hole by hole, for handicaps of about 5, 15 and 28. No real player's data is read.
//
//   node tools/badge-trial.mjs                    40 players each, 60 rounds in two years
//   node tools/badge-trial.mjs --seed 2 --players 200

import { evaluate } from '../js/badges.js';
import { BADGES, GRADES } from '../js/badge-list.js';
import { calculate, valueOf } from '../js/handicap.js';
import { countedScores } from '../js/hole-limit.js';
import { FORMATS } from '../js/formats.js';

const arg = (name, or) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : or;
};
const PLAYERS = arg('players', 40);
const ROUNDS = 60;
const HANDICAPS = [5, 15, 28];
// A handicap comes from the better rounds, so the skill a player is made with sits a little above it.
const SKILL_FOR = { 5: 5.9, 15: 16, 28: 29.4 };

let state = arg('seed', 1) >>> 0;
const rand = () => {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const chance = (p) => rand() < p;
const pick = (a) => a[Math.floor(rand() * a.length)];
const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/* ---------------------------------------------------------------- courses */

const MIXES = [[5, 3], [4, 3], [4, 4], [4, 4], [4, 4], [4, 5]]; // par 3s and par 5s: par 70, 71, 72, 73
const COURSES = new Map(Array.from({ length: 40 }, (_, i) => {
  const [threes, fives] = pick(MIXES);
  const pars = shuffle([...Array(threes).fill(3), ...Array(fives).fill(5), ...Array(18 - threes - fives).fill(4)]);
  const par = pars.reduce((a, b) => a + b, 0);
  return [`c${i}`, { id: `c${i}`, pars, par, strokeIndex: shuffle(pars.map((_, h) => h + 1)), rating: Math.round((par - 0.5 + gauss()) * 10) / 10, slope: Math.round(122 + 7 * gauss()) }];
}));

/* ------------------------------------------------------------------ golf */

// How a golfer of each handicap plays, in between by straight lines. gir: greens in regulation. more: strokes lost on a
// missed green before it is reached (1 is one chip). The putts are the chance of one, three and none.
const SKILL = {
  at: [0, 5, 15, 28, 36],
  gir: [0.64, 0.47, 0.235, 0.085, 0.045],
  more: [1.07, 1.13, 1.33, 1.77, 2.15],
  lost: [0.5, 1.0, 2.4, 4.3, 5.8],
  fairway: [0.66, 0.61, 0.55, 0.48, 0.43],
  girOne: [0.19, 0.16, 0.11, 0.07, 0.05],
  girThree: [0.08, 0.11, 0.19, 0.28, 0.34],
  missOne: [0.52, 0.43, 0.29, 0.19, 0.15],
  missThree: [0.05, 0.07, 0.13, 0.22, 0.27],
  chipIn: [0.02, 0.015, 0.009, 0.004, 0.002],
};
function skill(key, h) {
  const { at } = SKILL;
  const i = Math.max(0, Math.min(at.length - 2, at.findLastIndex((x) => x <= h)));
  const t = Math.max(0, Math.min(1, (h - at[i]) / (at[i + 1] - at[i])));
  return SKILL[key][i] + t * (SKILL[key][i + 1] - SKILL[key][i]);
}

function playHole(course, i, h, form) {
  const par = course.pars[i];
  const hard = (9.5 - course.strokeIndex[i]) / 8.5; // 1 the hardest, -1 the easiest
  const lost = chance((skill('lost', h) / 18) * Math.exp(0.35 * form) * (par === 3 ? 0.6 : 1.15)) ? (chance(0.12) ? 2 : 1) : 0;
  const drive = chance(skill('fairway', h) * (1 - 0.14 * form)) && !lost ? 'centre' : chance(0.5) ? 'left' : 'right';
  const fairway = par === 3 ? null : drive;
  const gir = skill('gir', h) * Math.exp(-0.22 * form) * (1 - 0.35 * hard) * (par === 5 ? 1.15 : 0.95) * (fairway && fairway !== 'centre' ? 0.75 : 1.15);
  let extra; // strokes to the green over regulation
  let putts;
  const two = (one, three) => {
    const x = rand();
    return x < one ? 1 : x < one + three ? 3 : 2;
  };
  if (!lost && chance(gir)) {
    extra = 0;
    putts = two(skill('girOne', h), skill('girThree', h) * (1 + 0.15 * form));
    if (par === 3 && chance(skill('gir', h) * 0.0005)) [extra, putts] = [-1, 0];
    else if (par === 5 && chance(skill('gir', h) * 0.14)) extra = -1; // on in two
  } else {
    const more = Math.max(1.02, skill('more', h) * (1 + 0.11 * form + 0.1 * hard));
    extra = 1 + lost;
    while (extra < 5 && chance((more - 1) / more)) extra++;
    putts = chance(skill('chipIn', h)) ? 0 : two(skill('missOne', h), skill('missThree', h) * (1 + 0.15 * form));
  }
  return { vsPar: extra + putts - 2, putts, fairway, lost };
}

/* --------------------------------------------------------------- players */

const DAY = 86400000;
const START = Date.UTC(2025, 0, 1); // a Wednesday
const iso = (day) => new Date(START + day * DAY).toISOString().slice(0, 10);

/** The days of the rounds: mostly weekends, more in the summer, now and then twice a day or a whole weekend. */
function days(n) {
  const out = [];
  while (out.length < n) {
    let d = Math.floor(rand() * 730);
    const summer = 0.7 + 0.3 * Math.cos(((d - 190) / 365) * 2 * Math.PI);
    if (!chance(summer)) continue;
    const weekday = (d + 3) % 7; // 0 Sunday
    if (chance(0.65) && weekday !== 0 && weekday !== 6) d += 6 - weekday; // to the Saturday
    out.push(d);
    if (chance(0.03)) out.push(d);
    else if ((d + 3) % 7 === 6 && chance(0.12)) out.push(d + 1);
  }
  return out.slice(0, n).sort((a, b) => a - b);
}

// The games people mostly play.
const GAME_ODDS = { stableford: 30, match: 20, skins: 12, stroke: 12, bestball: 8, nassau: 4, wolf: 3, bingo: 2 };
const games = FORMATS.filter((f) => f.type !== 'scramble').flatMap( // a scramble is nobody's round(f) => Array(GAME_ODDS[f.type] || 1).fill(f));

function cardNote() {
  const x = rand();
  const players = x < 0.04 ? 1 : x < 0.34 ? 2 : x < 0.52 ? 3 : 4;
  const note = { players, scored: chance(0.4) ? players - 1 : 0, handi: 0 };
  for (let i = 1; i < players; i++) if (chance(0.45)) note.handi++;
  const fitting = games.filter((f) => f.players.includes(players) && f.holes.includes(18));
  if (players > 1 && fitting.length && chance(0.75)) {
    note.game = pick(fitting).type;
    note.won = chance(players === 4 ? 0.4 : 0.9 / players);
  }
  return note;
}

function player(target) {
  const level = SKILL_FOR[target] + 1.2 * gauss();
  const trend = 1.2 + 1.5 * gauss(); // strokes better after two years
  const known = shuffle([...COURSES.values()]).slice(0, 3 + Math.floor(rand() * rand() * 22));
  const habit = () => (chance(0.7) ? 0.95 : 0.15); // some people write everything down, others never do
  const records = { putts: habit(), fairways: habit(), lost: habit() };
  const rounds = days(ROUNDS).map((day, n) => {
    const course = chance(0.55) ? known[0] : pick(known);
    const h = Math.max(0, level + trend * (0.5 - day / 730));
    const form = 0.45 * gauss(); // a good or a bad day
    const holes = chance(0.08) ? 9 : 18;
    const played = Array.from({ length: holes }, (_, i) => playHole(course, i, h, form));
    const vsPar = played.reduce((s, x) => s + x.vsPar, 0);
    const par = course.pars.slice(0, holes).reduce((a, b) => a + b, 0);
    const card = chance(1 / 3);
    const base = {
      id: `r${String(n).padStart(3, '0')}`, date: iso(day), course: course.id, courseId: course.id, teeId: 'white', holes, par, score: par + vsPar,
      rating: holes === 18 ? course.rating : null, slope: holes === 18 ? course.slope : null, qualifying: holes === 18 && chance(0.95),
      holeScores: null, putts: null, fairways: null, scorecardId: card ? `s${n}` : '', played: card ? cardNote() : null,
    };
    if (holes === 9) return base;
    if (card || chance(0.9)) base.holeScores = played.map((x) => x.vsPar);
    if (chance(records.putts)) base.putts = played.map((x) => x.putts);
    if (chance(records.fairways)) base.fairways = played.map((x) => x.fairway);
    if (chance(records.lost)) base.lost = played.map((x) => x.lost);
    return { ...base, truth: played };
  });
  return rounds;
}

/** The handicap part of the notes, worked out as the app does: WHS, with course ratings and the limit on a hole. */
function addHandicaps(rounds) {
  const settings = { useCourseRatings: true, useCustomSelection: false };
  const limited = countedScores(rounds, settings, (r) => COURSES.get(r.courseId).strokeIndex);
  const counting = [];
  const one = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : undefined);
  for (const r of rounds) {
    if (!r.qualifying) continue;
    const own = { ...r, counted: limited.get(r.id) };
    const before = one(calculate(counting, settings).handicap);
    counting.push(own);
    const after = one(calculate(counting, settings).handicap);
    r.played = { ...r.played, mode: 'differential', before, after, value: one(valueOf(own, settings)) };
  }
}

/* --------------------------------------------------------------- the run */

const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const sd = (a) => Math.sqrt(mean(a.map((v) => (v - mean(a)) ** 2)));

const options = { parsOf: (r) => COURSES.get(r.courseId).pars, venueOf: (r) => r.courseId };
const results = HANDICAPS.map((target) => {
  const golf = { rounds: 0, over: [], spreads: [], gir: 0, putts: 0, birdies: 0, pars: 0, doubles: 0, fairways: 0, drives: 0, lost: 0, threes: 0, handicaps: [], beat: 0, compared: 0 };
  const rows = new Map(); // 'id grade' -> { rounds, times }
  const share = [0, 0, 0, 0, 0];
  const golfShare = [0, 0, 0, 0, 0];
  let all = 0;
  let badges = 0;
  for (let p = 0; p < PLAYERS; p++) {
    const rounds = player(target);
    addHandicaps(rounds);
    for (const r of rounds) {
      if (!r.truth) continue;
      golf.rounds++;
      golf.over.push(r.score - r.par);
      for (const x of r.truth) {
        golf.gir += x.vsPar - x.putts <= -2;
        golf.putts += x.putts;
        golf.birdies += x.vsPar < 0;
        golf.pars += x.vsPar === 0;
        golf.doubles += x.vsPar >= 2;
        golf.fairways += x.fairway === 'centre';
        golf.drives += x.fairway !== null;
        golf.lost += x.lost;
        golf.threes += x.putts >= 3;
      }
      const { before, value } = r.played || {};
      if (before !== undefined && value !== undefined) {
        golf.compared++;
        golf.beat += value < before;
      }
    }
    golf.spreads.push(sd(rounds.filter((r) => r.truth).map((r) => r.score - r.par)));
    golf.handicaps.push(rounds.findLast((r) => r.played?.after !== undefined).played.after);

    const { byRound } = evaluate(rounds, options);
    all += rounds.length;
    for (const items of byRound.values()) {
      badges += items.length;
      for (let g = 1; g <= 4; g++) {
        share[g] += items.some((e) => e.grade === g);
        golfShare[g] += items.some((e) => e.grade === g && BADGES.find((b) => b.id === e.id).group !== 'handi');
      }
      for (const e of items) {
        const key = `${e.id} ${e.grade}`;
        const row = rows.get(key) || { rounds: 0, times: 0 };
        row.rounds++;
        row.times += e.n;
        rows.set(key, row);
      }
    }
  }
  return { target, golf, rows, share, golfShare, all, badges };
});

const pct = (n, of) => {
  const v = (100 * n) / of;
  return v === 0 ? '0' : v < 1 ? v.toFixed(2) : v < 10 ? v.toFixed(1) : v.toFixed(0);
};
const line = (label, list) => console.log(label.padEnd(34) + list.map((v) => String(v).padStart(8)).join(''));

line('The made-up golf, per 18 holes', HANDICAPS.map((h) => `hcp ${h}`));
const stat = (label, f) => line(label, results.map(({ golf }) => f(golf)));
stat('handicap at the end', (g) => mean(g.handicaps).toFixed(1));
stat('score against par', (g) => mean(g.over).toFixed(1));
stat('spread of one player’s score (sd)', (g) => mean(g.spreads).toFixed(1));
for (const [label, key] of [['greens in regulation', 'gir'], ['putts', 'putts'], ['birdies or better', 'birdies'], ['pars', 'pars'], ['double bogeys or worse', 'doubles'], ['balls lost', 'lost'], ['three-putts', 'threes']]) {
  stat(label, (g) => (g[key] / g.rounds).toFixed(2));
}
stat('fairways hit, %', (g) => pct(g.fairways, g.drives));
stat('rounds beating the handicap, %', (g) => pct(g.beat, g.compared));

console.log('');
line('Share of rounds, %', HANDICAPS.map((h) => `hcp ${h}`));
for (let g = 1; g <= 4; g++) line(`at least one ${GRADES[g]}`, results.map((r) => pct(r.share[g], r.all)));
for (let g = 1; g <= 4; g++) line(`at least one ${GRADES[g]}, golf only`, results.map((r) => pct(r.golfShare[g], r.all)));
line('badges a round', results.map((r) => (r.badges / r.all).toFixed(1)));

console.log('');
console.log('Badge and grade'.padEnd(26) + '  % of rounds: 5 / 15 / 28'.padEnd(34) + 'times in 30 rounds: 5 / 15 / 28');
for (const b of BADGES) {
  b.at.forEach((at, i) => {
    if (at === null) return;
    const rows = results.map((r) => r.rows.get(`${b.id} ${i + 1}`) || { rounds: 0, times: 0 });
    const share = rows.map((row, k) => pct(row.rounds, results[k].all).padStart(6)).join(' /');
    const often = rows.map((row, k) => ((30 * row.times) / results[k].all).toFixed(2).padStart(6)).join(' /');
    console.log(`${b.name} ${GRADES[i + 1][0]}${at === true ? '' : ` ${at}`}`.padEnd(26) + share.padEnd(34) + often);
  });
}
