// The Prince of Wales score: pure helpers, no DOM and no Firebase (unit-tested in tests/prince.test.js).
//
// Take several 18-hole rounds, and for each hole number keep your best score against par from any of them.
// Add those 18 bests up and you have the score you would have shot if every best hole had come in one round.
// Holes are compared as "strokes against par" (birdie = -1, par = 0, bogey = 1), so it does not matter what
// the par of each hole is, and rounds from different courses can be mixed.
//
// A round carries `holeScores`: 18 whole numbers, each one hole's strokes against par, hole 1 first.

export const HOLE_COUNT = 18;
export const DEFAULT_COUNT = 4; // "the last four rounds" is where the score starts
export const LOWEST_HOLE = -4; // a hole in one on a par 5
export const HIGHEST_HOLE = 12;

export const validHoleScore = (v) => Number.isInteger(v) && v >= LOWEST_HOLE && v <= HIGHEST_HOLE;

export const validHoleScores = (a) => Array.isArray(a) && a.length === HOLE_COUNT && a.every(validHoleScore);

/** Only 18-hole rounds with all 18 holes recorded can take part. */
export const hasHoleScores = (r) => Boolean(r) && r.holes !== 9 && validHoleScores(r.holeScores);

const byDate = (a, b) => String(a.date).localeCompare(String(b.date)) || String(a.id).localeCompare(String(b.id));

/** The rounds that can take part, oldest first. */
export const usableRounds = (rounds) => rounds.filter(hasHoleScores).sort(byDate);

/** Strokes against par over the whole round. */
export const roundToPar = (r) => r.holeScores.reduce((s, v) => s + v, 0);

/** Do the holes add up to the round's score? (They must, or one of them is a typing slip.) */
export const holesMatchScore = (holeScores, score, par) =>
  validHoleScores(holeScores) && holeScores.reduce((s, v) => s + v, 0) === Number(score) - Number(par);

/**
 * Picks the rounds to use.
 *   { mode: 'latest', count }                 the most recent `count` rounds
 *   { mode: 'course', courseId, count, teeId? } the most recent `count` rounds at one course (and tee set, when given)
 *   { mode: 'pick', ids }                     exactly these rounds
 * Returns them oldest first. Rounds without hole scores are never picked.
 */
export function selectRounds(rounds, sel) {
  const usable = usableRounds(rounds);
  const count = Math.max(1, Math.floor(Number(sel && sel.count)) || DEFAULT_COUNT);
  if (!sel || sel.mode === 'latest') return usable.slice(-count);
  if (sel.mode === 'course') {
    const here = usable.filter((r) => r.courseId === sel.courseId && (!sel.teeId || r.teeId === sel.teeId));
    return here.slice(-count);
  }
  if (sel.mode === 'pick') {
    const ids = new Set(sel.ids || []);
    return usable.filter((r) => ids.has(r.id));
  }
  return [];
}

/**
 * The Prince of Wales score for these rounds. Returns null when there are none.
 *   holes      per hole: { best, round (the round that supplied it, the most recent one on a tie) }
 *   toPar      the 18 bests added up
 *   par        the par of the most recent round, used to turn toPar into a gross score
 *   score      par + toPar
 *   mixedPar   true when the rounds do not all share one par, so `score` is only an equivalent
 *   bestRound  the single best round in the set, { round, toPar }
 *   saved      strokes better than that best round (0 when one round already had every best hole)
 */
export function princeOfWales(rounds) {
  const set = rounds.filter(hasHoleScores).sort(byDate);
  if (!set.length) return null;
  const holes = [];
  for (let i = 0; i < HOLE_COUNT; i++) {
    let best = Infinity;
    let from = null;
    for (const r of set) {
      if (r.holeScores[i] <= best) {
        best = r.holeScores[i];
        from = r;
      }
    }
    holes.push({ best, round: from });
  }
  const toPar = holes.reduce((s, h) => s + h.best, 0);
  const latest = set[set.length - 1];
  const par = Number(latest.par);
  let bestRound = null;
  for (const r of set) {
    const t = roundToPar(r);
    if (!bestRound || t < bestRound.toPar) bestRound = { round: r, toPar: t };
  }
  return {
    count: set.length,
    rounds: set,
    holes,
    toPar,
    par,
    score: par + toPar,
    mixedPar: set.some((r) => Number(r.par) !== par),
    bestRound,
    saved: bestRound.toPar - toPar,
  };
}

/** Courses that have at least one usable round, for the course picker: [{ id, name, rounds }], most rounds first. */
export function coursesWithHoles(rounds) {
  const map = new Map();
  for (const r of usableRounds(rounds)) {
    const key = r.courseId || r.course;
    if (!key) continue;
    const row = map.get(key) || { id: r.courseId, name: r.course || 'Unknown course', rounds: 0 };
    row.rounds++;
    row.name = r.course || row.name;
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => b.rounds - a.rounds || a.name.localeCompare(b.name));
}

/** 18-hole rounds that have no hole scores yet, most recent first. */
export const missingHoleScores = (rounds) =>
  rounds.filter((r) => r.holes !== 9 && !hasHoleScores(r)).sort((a, b) => byDate(b, a));
