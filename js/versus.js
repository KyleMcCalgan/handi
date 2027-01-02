// Head to head: the sums of you against a friend, from the scorecards you shared. Pure, no DOM and no Firebase
// (tests/versus.test.js). What it shows is in js/versus-view.js.
//
// Only finished cards that both were on, and a person is their account, never a name: `claims` says which account is which
// player on a card, { 1: uid, 3: uid } (scorecards/{id}/claimed). Everything is told from your side:
//   strokes   the lower gross score, when both have a full 18, or else the same full nine
//   net       the same less the handicap shots, for a full 18 of a game that was played with them. The shots are those of
//             the game on the card: without its ratings a card cannot say what a handicap is worth on those tees
//   holes     the lower gross score on each hole both have a score on, also when the round is not complete
//   game      decided games only. Whoever stands higher in it did better, and the same score is halved. On one side in
//             pairs you play together, and it is that side which won or lost
// In a scramble the strokes are the team's, so only a game of two against two counts there.

import { GONE } from './live.js?v=20270102-1';
import { standing, teamScore } from './formats.js?v=20270102-1';

export const ENOUGH = 3; // rounds before anything is said about who is tough or who you play most with

const range = (n) => Array.from({ length: n }, (_, i) => i);
const sum = (a) => a.reduce((s, v) => s + v, 0);
const scored = (v) => Number.isFinite(v);
/** 'won' for less than nothing: fewer strokes than the other. */
const outcome = (diff) => (diff < 0 ? 'won' : diff > 0 ? 'lost' : 'level');

/* ------------------------------------------------------------- one card */

/** Your place on a card, or -1 when you only looked. */
export const placeOf = (card) => (!card.entry ? 0 : card.entry.joined !== false && card.players[card.entry.player] && card.entry.player ? card.entry.player : -1);

/** The account of every player, '' where that is not known. */
export function accountsOn(card, me, claims) {
  const mine = placeOf(card);
  return card.players.map((x, p) => (x.name === GONE ? '' : p === mine ? me : p === 0 ? card.entry?.ownerUid || me : claims?.[p] || ''));
}

/** The places whose account only the server knows: { id, date, open: [2, 3] }, or null when the card says it all. */
export function toAsk(card) {
  const mine = placeOf(card);
  if (card.status !== 'finished' || mine < 0) return null;
  const open = range(card.players.length).filter((p) => p && p !== mine && card.players[p].name !== GONE);
  return open.length ? { id: card.id, date: card.date, open } : null;
}

const NINES = [['front', 0], ['back', 9]];

/** Gross over the holes that count: { holes, part, mine, theirs, diff }, or null. */
function strokesOf(card, a, b) {
  const all = range(card.holes);
  const full = (holes) => holes.every((i) => scored(a[i]) && scored(b[i]));
  const nine = card.holes === 18 && !full(all) && NINES.find(([, from]) => full(range(9).map((i) => from + i)));
  if (!nine && !full(all)) return null;
  const holes = nine ? range(9).map((i) => nine[1] + i) : all;
  const [mine, theirs] = [a, b].map((x) => sum(holes.map((i) => x[i])));
  return { holes: holes.length, part: nine ? nine[0] : '', mine, theirs, diff: mine - theirs };
}

function netOf(card, strokes, p, q) {
  const shots = card.format?.shots;
  return shots && strokes?.holes === 18 ? { diff: strokes.diff - shots[p] + shots[q] } : null;
}

function gameOf(card, p, q) {
  let stands = null;
  try {
    stands = standing({ ...card, status: 'finished' });
  } catch {
    /* a game that cannot be worked out is none */
  }
  if (!stands?.done || stands.rows.length < 2) return null;
  const at = (x) => stands.rows.findIndex((row) => row.players.includes(x));
  const [i, j] = [at(p), at(q)];
  if (i < 0 || j < 0) return null;
  const { rows } = stands;
  const together = i === j;
  // a win as js/played.js has it: the only one in front
  const alone = rows.filter((row) => row.lead).length === 1;
  const result = together ? (!rows[i].lead ? 'lost' : alone ? 'won' : 'level') : rows[i].score === rows[j].score ? 'level' : i < j ? 'won' : 'lost';
  return { type: stands.type, name: stands.name, text: stands.result, together, result };
}

/** You (place `p`) and somebody else (place `q`) on a finished card, or null when either has no score at all. */
export function meetingOf(card, p, q) {
  const [a, b] = [p, q].map((x) => card.players[x].strokes);
  if (!a.some(scored) || !b.some(scored)) return null;
  const team = teamScore(card);
  const strokes = team ? null : strokesOf(card, a, b);
  const holes = { won: 0, lost: 0, level: 0 };
  for (const i of range(card.holes)) if (!team && scored(a[i]) && scored(b[i])) holes[outcome(a[i] - b[i])]++;
  return { id: card.id, date: card.date, startedAt: card.startedAt || 0, course: card.courseName, strokes, net: netOf(card, strokes, p, q), holes, team, game: gameOf(card, p, q) };
}

/* ----------------------------------------------------------- all of them */

const none = () => ({ rounds: 0, won: 0, lost: 0, level: 0 });
function tally(results) {
  const out = none();
  for (const r of results) {
    out.rounds++;
    out[r]++;
  }
  return out;
}

/** What `meetings` with one person, newest first, come to. */
export function recordOf(meetings) {
  const played = meetings.filter((m) => m.strokes);
  const results = played.map((m) => outcome(m.strokes.diff));
  // an average over rounds of 18, or of nines while there is nothing else: never the two mixed
  const holes = played.some((m) => m.strokes.holes === 18) ? 18 : 9;
  const like = played.filter((m) => m.strokes.holes === holes);
  const best = played.reduce((x, m) => (m.strokes.diff < (x?.strokes.diff ?? 0) ? m : x), null);
  const games = meetings.filter((m) => m.game && !m.game.together);
  const same = results.findIndex((r) => r !== results[0]);
  const withHoles = meetings.filter((m) => m.holes.won + m.holes.lost + m.holes.level);
  return {
    rounds: meetings.length,
    last: meetings[0]?.date || '',
    strokes: {
      ...tally(results),
      average: like.length ? { diff: sum(like.map((m) => m.strokes.diff)) / like.length, holes, rounds: like.length } : null,
      best,
      run: { result: results[0] || '', rounds: same < 0 ? results.length : same },
    },
    net: tally(meetings.filter((m) => m.net).map((m) => outcome(m.net.diff))),
    holes: { rounds: withHoles.length, ...Object.fromEntries(['won', 'lost', 'level'].map((k) => [k, sum(withHoles.map((m) => m.holes[k]))])) },
    games: {
      ...tally(games.map((m) => m.game.result)),
      types: [...new Set(games.map((m) => m.game.type))].map((type) => {
        const list = games.filter((m) => m.game.type === type);
        return { type, name: list[0].game.name, ...tally(list.map((m) => m.game.result)) };
      }).sort((x, y) => y.rounds - x.rounds),
    },
    together: tally(meetings.filter((m) => m.game?.together).map((m) => m.game.result)),
  };
}

/** Map account -> { meetings, record } of everybody you shared a finished card with. `claimsOf(cardId)` as above. */
export function versusAll(cards, me, claimsOf) {
  const met = new Map();
  for (const card of cards) {
    const mine = placeOf(card);
    if (card.status !== 'finished' || mine < 0 || card.players[mine].name === GONE) continue;
    const accounts = accountsOn(card, me, claimsOf(card.id));
    accounts.forEach((uid, q) => {
      if (!uid || uid === me || accounts.indexOf(uid) !== q) return;
      const meeting = meetingOf(card, mine, q);
      if (meeting) met.set(uid, [...(met.get(uid) || []), meeting]);
    });
  }
  const newest = (a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt;
  return new Map([...met].map(([uid, list]) => [uid, { meetings: list.sort(newest), record: recordOf(list) }]));
}

/** Who you play with most often first; the same number, whoever you played with last. `list` is [{ name, record }]. */
export const mostOften = (list) =>
  [...list].sort((a, b) => b.record.rounds - a.record.rounds || b.record.last.localeCompare(a.record.last) || a.name.localeCompare(b.name));

const share = ({ record: { strokes: s } }) => (s.won + s.level / 2) / s.rounds;

/** What can be said about the friends in `list`: { most, toughest, best }, each one of them or null. It takes two friends, and ENOUGH rounds. */
export function standouts(list) {
  if (list.length < 2) return { most: null, toughest: null, best: null };
  const [first, second] = mostOften(list);
  const known = list.filter((x) => x.record.strokes.rounds >= ENOUGH).sort((a, b) => share(b) - share(a) || b.record.strokes.rounds - a.record.strokes.rounds);
  const [best, toughest] = [known[0], known.at(-1)];
  return {
    most: first.record.rounds >= ENOUGH && first.record.rounds > second.record.rounds ? first : null,
    toughest: toughest && share(toughest) < 0.5 ? toughest : null,
    best: best && share(best) > 0.5 ? best : null,
  };
}
