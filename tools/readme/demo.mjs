// The made-up golfers in the README's pictures: seeds the Firebase emulators and serves the real site against them. Nobody in
// it is real. Keeps running until it is stopped; capture.mjs takes the pictures. See README.md in this folder.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, Timestamp } from 'firebase/firestore';
import { ROOT } from '../bump-version.mjs';
import { toDocument, playerRound } from '../../js/live.js';
import { newFormat } from '../../js/formats.js';
import { buildShared, buildSharedRounds } from '../../js/profile.js';
import { calculate, valueOf } from '../../js/handicap.js';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const SITE_PORT = Number(process.env.SITE_PORT || 8123);

let state = 20;
const rand = () => {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (a) => a[Math.floor(rand() * a.length)];

const env = await initializeTestEnvironment({ projectId: 'demo-handi', firestore: { rules: readFileSync(join(ROOT, 'firestore.rules'), 'utf8'), host, port: Number(port) } });
await env.clearFirestore();
await fetch(`http://${authHost}/emulator/v1/projects/demo-handi/accounts`, { method: 'DELETE', headers: { authorization: 'Bearer owner' } });
const signUp = async (email, displayName) => {
  const r = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'secret1', displayName, returnSecureToken: true }),
  });
  return (await r.json()).localId;
};
const ME = { name: 'Alex Morgan', skill: 15.5 };
const FRIENDS = [{ name: 'Sam Okafor', skill: 17 }, { name: 'Priya Naidoo', skill: 25 }, { name: 'Jonah Berg', skill: 30 }, { name: 'Mia Laurent', skill: 19 }];
for (const p of [ME, ...FRIENDS]) p.uid = await signUp(p.name.toLowerCase().replace(' ', '.') + '@example.com', p.name);

const SI = [7, 3, 15, 11, 1, 17, 9, 13, 5, 8, 4, 16, 12, 2, 18, 10, 14, 6];
const COURSES = [
  { id: 'kestrellinks', name: 'Kestrel Links', town: 'Port Alder', pars: [4, 5, 3, 4, 4, 3, 5, 4, 4, 4, 4, 3, 5, 4, 3, 4, 5, 4], rating: 71.4, slope: 129 },
  { id: 'harbourpines', name: 'Harbour Pines', town: 'Port Alder', pars: [4, 4, 3, 5, 4, 4, 3, 5, 4, 4, 5, 3, 4, 4, 4, 3, 5, 4], rating: 70.8, slope: 124 },
  { id: 'oldmillgolfclub', name: 'Old Mill Golf Club', town: 'Millbrook', pars: [5, 4, 4, 3, 4, 4, 3, 4, 5, 4, 3, 4, 5, 4, 4, 3, 4, 5], rating: 72.1, slope: 133 },
  { id: 'redkitevalley', name: 'Red Kite Valley', town: 'Ashgrove', pars: [4, 3, 4, 5, 4, 4, 5, 3, 4, 4, 4, 5, 3, 4, 4, 3, 5, 4], rating: 70.2, slope: 121 },
];
const par = (c) => c.pars.reduce((a, b) => a + b, 0);

/** One hole: strokes against par, putts, where the tee shot went, balls lost. */
function hole(p, i, skill) {
  const hard = (9.5 - SI[i]) / 30;
  const x = rand() * 1.0 - (skill - 12) / 38 - hard * 0.5;
  const over = x > 0.93 ? -1 : x > 0.5 ? 0 : x > 0.08 ? 1 : x > -0.22 ? 2 : 3;
  const putts = over < 0 ? 1 : over === 0 ? (rand() < 0.3 ? 1 : 2) : over === 1 ? (rand() < 0.2 ? 3 : 2) : rand() < 0.45 ? 3 : 2;
  const side = rand();
  return { over, putts, fairway: p === 3 ? null : side < 0.56 ? 'centre' : side < 0.84 ? 'right' : 'left', lost: over >= 2 && rand() < 0.4 ? 1 : 0 };
}
const play = (c, skill) => c.pars.map((p, i) => hole(p, i, skill));

const DAY = 86400000;
const LAST = Date.UTC(2027, 0, 1);
const iso = (back) => new Date(LAST - back * DAY).toISOString().slice(0, 10);

const admin = (fn) => env.withSecurityRulesDisabled((c) => fn(c.firestore()));
const rounds = [];
const jobs = [];
const put = (...a) => jobs.push(setDoc(...a)); // all at once: one after the other takes far longer
await admin(async (db) => {
  const by = { source: 'official', createdBy: 'admin1', createdAt: new Date() };
  for (const c of COURSES) {
    put(doc(db, 'courses', c.id), {
      name: c.name, nameLower: c.name.toLowerCase(), nameTokens: [], town: c.town, country: '', ...by,
      card: { pars: c.pars, strokeIndex: SI, addedBy: 'admin1', addedByName: 'Handi', addedAt: new Date() },
    });
    for (const [tee, off] of [['Blue', 1.6], ['White', 0], ['Red', -2.1]]) {
      const side = (d, s) => ({ par: par(c), rating: Math.round((c.rating + off + d) * 10) / 10, slope: c.slope + Math.round(off * 2) + s, source: 'official', addedBy: 'admin1', addedByName: 'Handi', addedAt: new Date() });
      put(doc(db, 'courses', c.id, 'tees', tee.toLowerCase()), { name: tee, holes: 18, men: side(0, 0), women: side(4.8, 5), ...by });
    }
  }
  put(doc(db, 'users', ME.uid), { useCourseRatings: true, useCustomSelection: false, customBestCount: 8, customWindowCount: 20, ratingSet: 'men', distanceUnit: 'm', goals: { rating: { target: 12, from: 21.4 } } });
  for (const c of COURSES.slice(0, 3)) put(doc(db, 'users', ME.uid, 'myCourses', c.id), { addedAt: new Date() });

  // rounds on their own, and every third one from a scorecard with friends and a game
  const GAMES = ['match', 'skins', 'stableford', 'wolf', 'nassau', 'bestball', 'bingo', 'sixes', 'match', 'skins', 'wolf', 'stableford', 'vegas', 'match', 'nassau', 'skins', 'stableford', 'wolf'];
  const TOTAL = 54;
  let g = 0;
  for (let n = 0; n < TOTAL; n++) {
    const back = Math.round((TOTAL - 1 - n) * 10.2 + (n === TOTAL - 1 ? 0 : rand() * 5)) + 2;
    const c = rand() < 0.45 ? COURSES[0] : pick(COURSES);
    const skill = 28 - (n / TOTAL) * 9.5 + (rand() - 0.5) * 5;
    const mine = play(c, skill);
    const date = iso(back);
    if (n % 3 === 2) {
      const type = GAMES[g % GAMES.length];
      const four = !['stableford', 'skins'].includes(type) || g % 2;
      const mates = four ? FRIENDS.slice(0, 3) : FRIENDS.slice(0, 2);
      const all = [mine, ...mates.map((f) => play(c, f.skill))];
      const names = [ME, ...mates];
      const start = Date.parse(date + 'T07:40:00Z');
      let at = 0;
      const times = c.pars.map((p) => (at += p * 3 + Math.round(rand() * 4)));
      const shots = [20, 11, 20, 24].slice(0, all.length);
      const format = { ...newFormat(type, { players: all.length }), ...(type === 'bingo' ? {} : { shots }) };
      if (type === 'bingo') format.marks = c.pars.map(() => [0, 1, 2].map(() => Math.floor(rand() * all.length)).join(''));
      if (type === 'wolf') format.marks = c.pars.map((_, i) => (i > 15 ? 'x' : rand() < 0.2 ? 'x' : String((i + 1 + Math.floor(rand() * 3)) % 4)));
      const card = {
        ownerUid: ME.uid, courseId: c.id, courseName: c.name, date, startedAt: start, endedAt: start + at * 60000, times: times.join(','), status: 'finished', holes: 18, first: 1, pars: c.pars, strokeIndex: SI,
        typed: '', extras: true, hole: 17, turn: 1, device: 'demo', format,
        players: all.map((h, p) => ({
          name: names[p].name.split(' ')[0], ...(p ? {} : { uid: ME.uid }), teeId: 'white', teeName: 'White', handicap: [16.2, 10.4, 18.1, 22.6][p], mode: 'differential',
          strokes: h.map((x, i) => c.pars[i] + x.over), putts: h.map((x) => x.putts), fairways: h.map((x) => x.fairway), lost: h.map((x) => x.lost),
        })),
      };
      const id = 'demo' + String(g).padStart(2, '0');
      put(doc(db, 'scorecards', id), { ...toDocument(card), updatedAt: new Date(start) });
      for (const [k, f] of mates.entries()) {
        put(doc(db, 'scorecards', id, 'claimed', String(k + 1)), { uid: f.uid });
        put(doc(db, 'scorecards', id, 'people', f.uid), { name: f.name, player: k + 1 });
      }
      rounds.push(playerRound(id, card, 0, { ratingSet: 'men', rating: { rating: c.rating, slope: c.slope, source: 'official' } }));
      g++;
    } else {
      rounds.push({
        id: 'r' + n, date, courseId: c.id, courseName: c.name, teeId: 'white', teeName: 'White', holes: 18, ratingSet: 'men', qualifying: true, notes: '',
        score: par(c) + mine.reduce((s, x) => s + x.over, 0), par: par(c), rating: c.rating, slope: c.slope, ratingSource: 'official',
        holeScores: mine.map((x) => x.over), putts: mine.map((x) => x.putts), fairways: mine.map((x) => x.fairway), lost: mine.map((x) => x.lost),
      });
    }
  }
  for (const { id, ...r } of rounds) put(doc(db, 'users', ME.uid, 'rounds', id), r);

  // the bag: 50%, 75%, full and with the roll, in metres
  const BAG = [['Driver', 10.5, 0, 0, 214, 232, 'right'], ['3 wood', 15, 0, 168, 196, 211, 'right'], ['4 hybrid', 21, 0, 155, 178, 189, 'left'], ['5 iron', 26, 0, 139, 162, 170, 'short'], ['6 iron', 29, 104, 129, 151, 158, 'right'], ['7 iron', 33, 97, 120, 140, 146, 'right'], ['8 iron', 37, 88, 109, 128, 132, 'short'], ['9 iron', 42, 79, 99, 116, 119, ''], ['Pitching wedge', 46, 71, 88, 104, 106, 'left'], ['Gap wedge', 50, 62, 77, 91, 92, ''], ['Sand wedge', 56, 50, 63, 75, 76, 'short'], ['Lob wedge', 60, 38, 49, 59, 59, 'short']];
  for (const [i, [name, loft, half, threeQuarter, full, total, miss]] of BAG.entries()) {
    put(doc(db, 'users', ME.uid, 'clubs', 'club' + i), { name, loft, notes: '', miss, full, total, ...(half ? { half } : {}), ...(threeQuarter ? { threeQuarter } : {}) });
  }

  // friends: accepted, with rounds and badges of their own; one is waiting to be accepted
  const BADGES = ['barrier 24 11 2 0,birdie 61 12 1 0,greens 14 20 6 0,pars 22 14 5 0,eagle 0 0 2 0,club 1 1 1 0,game 31 0 0 0,keeper 6 9 3 0', 'barrier 18 2 0 0,birdie 17 1 0 0,greens 21 4 0 0,game 31 0 0 0,ball 4 1 0 0', 'barrier 6 0 0 0,birdie 5 0 0 0,snowman 19 3 0 0,game 24 0 0 0', 'barrier 30 9 1 0,birdie 38 6 0 0,greens 19 12 2 0,pars 20 9 1 0'];
  put(doc(db, 'users', ME.uid, 'game/profile'), { name: ME.name, code: 'K7QM4XPA' });
  put(doc(db, 'friendCodes/K7QM4XPA'), { uid: ME.uid, name: ME.name });
  put(doc(db, 'playerDirectory', ME.uid), { name: ME.name, nameLower: ME.name.toLowerCase() });
  for (const [k, f] of FRIENDS.entries()) {
    const pair = [ME.uid, f.uid].sort();
    put(doc(db, 'friendships', pair.join('_')), { users: pair, requestedBy: ME.uid, status: 'accepted', names: { [f.uid]: f.name, [ME.uid]: ME.name } });
    put(doc(db, 'playerDirectory', f.uid), { name: f.name, nameLower: f.name.toLowerCase() });
    const settings = { useCourseRatings: true, useCustomSelection: false };
    const own = [];
    for (let n = 0; n < 26; n++) {
      const c = pick(COURSES);
      const score = par(c) + play(c, f.skill + 1.5 - n * 0.07).reduce((s, x) => s + x.over, 0);
      const r = { id: `f${k}-${n}`, date: iso((25 - n) * 13 + 4 + k), course: c.name, courseId: c.id, tee: 'White', teeId: 'white', holes: 18, score, par: par(c), qualifying: true, rating: c.rating, slope: c.slope, ratingSource: 'official', ratingSet: 'men' };
      own.push(r);
      Object.assign(r, { value: valueOf(r, settings), after: calculate(own, settings).handicap, counts: n > 16 && n % 2 === 0 });
    }
    const lifetime = { holes: 212 - k * 40, strokes: 880 - k * 160, par: 810 - k * 150, bestStreak: 7 - k, birdies: 31 - k * 6, eagles: 2, holesInOne: k ? 0 : 1 };
    put(doc(db, 'sharedStats', f.uid), { ...buildShared({ name: f.name, handicap: own.at(-1).after, mode: 'differential', rounds: own, lifetime, badges: BADGES[k], pins: [] }), updatedAt: new Date() });
    put(doc(db, 'sharedRounds', f.uid), { rounds: buildSharedRounds(own), updatedAt: new Date() });
  }
  put(doc(db, 'users', ME.uid, 'game/playing'), { on: true });
  put(doc(db, 'users', ME.uid, 'game/lifetime'), { holes: 168, strokes: 702, par: 655, streak: 2, bestStreak: 6, birdies: 22, eagles: 3, holesInOne: 0, ob: 4, water: 9, pickups: 0 });
  await Promise.all([...jobs, playing(db)]);
});
/** Sam and Mia are on the course now, together. */
async function playing(db) {
  const now = Timestamp.fromMillis(Date.now() - 4 * 60000);
  const base = { group: 'demogroupdemogroup12', courseName: 'Harbour Pines', holes: 18, others: 2, lastHoles: [9, 10, 11], lastPars: [4, 4, 5], asOf: now };
  await setDoc(doc(db, 'playing', FRIENDS[0].uid), { ...base, played: 11, toPar: 4, lastStrokes: [4, 3, 5] });
  await setDoc(doc(db, 'playing', FRIENDS[3].uid), { ...base, played: 11, toPar: 7, lastStrokes: [5, 4, 6] });
}
setInterval(() => admin(playing).catch(() => {}), 120000).unref();

/* ---------------------------------------------------------------- server */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.startsWith('/handi/') ? join(ROOT, path.slice(7) + (path.endsWith('/') ? 'index.html' : '')) : '';
  if (!file.startsWith(ROOT) || !existsSync(file)) return res.writeHead(404).end();
  let body = readFileSync(file);
  if (path.endsWith('/js/firebase-config.js')) body = `export const firebaseConfig = { apiKey: 'fake', authDomain: 'demo-handi.firebaseapp.com', projectId: 'demo-handi', appId: 'x' };`;
  if (path.endsWith('/js/firebase.js')) {
    body += `\nimport { connectAuthEmulator } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
      import { connectFirestoreEmulator } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
      connectAuthEmulator(auth, 'http://${authHost}', { disableWarnings: true });
      connectFirestoreEmulator(db, '${host}', ${port});`;
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
}).listen(SITE_PORT, '127.0.0.1');
const settings = { useCourseRatings: true, useCustomSelection: false };
console.log('READY', `http://handi.localhost:${SITE_PORT}/handi/`, 'rounds', rounds.length, 'handicap', calculate(rounds, settings).handicap, 'last scores', rounds.slice(-10).map((r) => r.score).join());
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify({ friends: FRIENDS.map((f) => f.uid) }));
setInterval(() => {}, 1e6);
