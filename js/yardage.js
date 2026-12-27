// The yardage book's sums: clubs, units, gaps and "what do I hit?". Pure, unit-tested; js/yardage-view.js draws it.
//
// A club has an optional loft in degrees, distances, a name, notes and a usual miss.
// The distances describe how far it carries with a 50%, 75% and full
// swing, where a full swing finishes after the roll (`total`), and the usual miss. Any of them can be missing. Distances are kept in metres, whatever unit they were typed in, so switching between
// metres and yards never changes what was saved.

export const SWINGS = [
  { key: 'half', label: '50%', name: '50% swing' },
  { key: 'threeQuarter', label: '75%', name: '75% swing' },
  { key: 'full', label: 'Full', name: 'Full swing' },
];

export const DISTANCES = [...SWINGS.map((s) => s.key), 'total'];

export const MISSES = {
  short: 'Short', long: 'Long', left: 'Left', right: 'Right',
  shortLeft: 'Short left', shortRight: 'Short right', longLeft: 'Long left', longRight: 'Long right',
};

// In the order they sit in the bag, longest first. Also the order for clubs that have no distances yet.
export const CLUB_NAMES = [
  'Driver', '3 wood', '5 wood', '7 wood', '2 hybrid', '3 hybrid', '4 hybrid', '5 hybrid', '2 iron', '3 iron', '4 iron',
  '5 iron', '6 iron', '7 iron', '8 iron', '9 iron', 'Pitching wedge', 'Gap wedge', 'Sand wedge', 'Lob wedge',
];
export const STARTER_SET = [
  'Driver', '3 wood', '5 wood', '4 hybrid', '5 iron', '6 iron', '7 iron', '8 iron', '9 iron', 'Pitching wedge', 'Gap wedge',
  'Sand wedge', 'Lob wedge',
];

export const MAX_CLUBS = 30;
export const RULES_CLUBS = 13; // the Rules of Golf allow 14, and one of them is the putter
export const MAX_NAME = 24;
export const MAX_NOTES = 120;
export const MAX_DISTANCE = 400; // in either unit
export const MAX_LOFT = 90; // degrees
export const BIG_GAP = 20; // metres between two full swings
export const SMALL_GAP = 5;

const METRES_PER_YARD = 0.9144;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const validLoft = (v) => isNum(v) && v >= 0 && v <= MAX_LOFT;

/* ----------------------------------------------------------------- units */

export const UNIT_NAMES = { m: 'Metres', yd: 'Yards' };
export const validUnit = (unit) => (unit === 'm' || unit === 'yd' ? unit : null);
export const toMetres = (n, unit) => (unit === 'yd' ? Math.round(n * METRES_PER_YARD * 100) / 100 : n);
/** Metres as a whole number of the player's unit. */
export const fromMetres = (metres, unit) => Math.round(unit === 'yd' ? metres / METRES_PER_YARD : metres);

/* ----------------------------------------------------------------- clubs */

export const cleanText = (s) => String(s ?? '').trim().replace(/\s+/g, ' ');

/** A saved or imported club in the shape the app uses, or null when it is not a club. */
export function normalizeClub(raw) {
  const id = String(raw?.id ?? '').replace(/\//g, '_').slice(0, 100);
  const name = cleanText(raw?.name).slice(0, MAX_NAME);
  if (!id || !name) return null;
  const club = { id, name, notes: cleanText(raw.notes).slice(0, MAX_NOTES), miss: Object.hasOwn(MISSES, raw.miss) ? raw.miss : '' };
  club.loft = validLoft(raw.loft) ? raw.loft : null;
  for (const key of DISTANCES) club[key] = isNum(raw[key]) && raw[key] > 0 && raw[key] <= MAX_DISTANCE ? raw[key] : null;
  return club;
}

const longest = (club) => Math.max(...SWINGS.map(({ key }) => club[key] ?? 0));
const usualPlace = (club) => {
  const i = CLUB_NAMES.findIndex((n) => n.toLowerCase() === club.name.toLowerCase());
  return i < 0 ? CLUB_NAMES.length : i;
};

/** Longest club first; clubs with no distances follow in their usual order. */
export const sortClubs = (clubs) =>
  [...clubs].sort((a, b) => longest(b) - longest(a) || usualPlace(a) - usualPlace(b) || a.name.localeCompare(b.name));

/** What is wrong with a club's distances when a bigger swing goes less far, or '' when they are in order. */
function orderError(d) {
  let shorter = null;
  for (const { key, name } of SWINGS) {
    if (!isNum(d[key])) continue;
    if (shorter && d[key] < d[shorter.key]) return `the ${name.toLowerCase()} is shorter than the ${shorter.name.toLowerCase()}.`;
    shorter = { key, name };
  }
  return isNum(d.total) && isNum(d.full) && d.total < d.full ? 'the total distance is shorter than the full swing carry.' : '';
}

/**
 * Checks what was typed into the editor. rows: [{ id, name, notes, miss, loft, half, threeQuarter, full, total }] with the distances as
 * text in `unit`. Returns { clubs } in metres, or { error, row } naming the first row to fix.
 * `saved` holds the clubs as they were: a distance that still reads the same keeps its saved value.
 */
export function readClubs(rows, unit, saved = []) {
  const before = new Map(saved.map((c) => [c.id, c]));
  const seen = new Set();
  const clubs = [];
  for (const [row, r] of rows.entries()) {
    const name = cleanText(r.name);
    if (!name) return { row, error: 'Give every club a name, or remove it.' };
    if (seen.has(name.toLowerCase())) return { row, error: `${name} is in the list twice. Give each club its own name.` };
    seen.add(name.toLowerCase());
    const club = { id: r.id, name: name.slice(0, MAX_NAME), notes: cleanText(r.notes).slice(0, MAX_NOTES), miss: Object.hasOwn(MISSES, r.miss) ? r.miss : '' };
    const loft = String(r.loft ?? '').trim();
    club.loft = loft ? Number(loft) : null;
    if (loft && !validLoft(club.loft)) return { row, field: 'loft', error: `${name}: enter a loft from 0 to ${MAX_LOFT} degrees.` };
    const typed = {};
    for (const key of DISTANCES) {
      const text = String(r[key] ?? '').trim();
      club[key] = null;
      if (!text) continue;
      const n = Number(text);
      if (!Number.isInteger(n) || n < 1 || n > MAX_DISTANCE) return { row, error: `${name}: enter distances as whole numbers from 1 to ${MAX_DISTANCE}.` };
      typed[key] = n;
      const old = before.get(r.id)?.[key];
      club[key] = isNum(old) && fromMetres(old, unit) === n ? old : toMetres(n, unit);
    }
    const wrong = orderError(typed);
    if (wrong) return { row, error: `${name}: ${wrong}` };
    clubs.push(club);
  }
  return { clubs };
}

/** What has to be written to get from `before` to `after`: { set: [club], remove: [id] }. */
export function clubChanges(before, after) {
  const old = new Map(before.map((c) => [c.id, c]));
  const kept = new Set(after.map((c) => c.id));
  const same = (a, b) => (a.loft ?? null) === (b.loft ?? null) && ['name', 'notes', 'miss', ...DISTANCES].every((k) => a[k] === b[k]);
  return {
    set: after.filter((c) => !old.has(c.id) || !same(old.get(c.id), c)),
    remove: before.filter((c) => !kept.has(c.id)).map((c) => c.id),
  };
}

/* ------------------------------------------------------- calculate carry */

export const MIN_SHOTS = 3;
export const MAX_SHOTS = 30;
const MISHIT = 0.15; // this far from the middle shot is a mishit, once there are enough shots to tell
const ENOUGH_TO_TELL = 5;

/** The usual carry from a few shots: { carry, low, high, used: [bool per shot] }, or null when there are too few. */
export function carryFrom(shots) {
  if (shots.length < MIN_SHOTS) return null;
  const sorted = [...shots].sort((a, b) => a - b);
  const mid = sorted.length / 2;
  const median = sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2;
  let used = shots.map((s) => shots.length < ENOUGH_TO_TELL || Math.abs(s - median) <= median * MISHIT);
  if (used.filter(Boolean).length < MIN_SHOTS) used = shots.map(() => true); // too scattered to call any of them a mishit
  const kept = shots.filter((_, i) => used[i]);
  return { carry: kept.reduce((a, b) => a + b, 0) / kept.length, low: Math.min(...kept), high: Math.max(...kept), used };
}

/** The club with one carry replaced: { club }, or { error } when it would not fit with its other distances. */
export function withCarry(club, key, metres) {
  const next = { ...club, [key]: metres };
  const wrong = orderError(next);
  return wrong ? { error: `${club.name}: ${wrong}` } : { club: next };
}

/* ------------------------------------------------------------------ gaps */

/** The step from each full swing to the next one down, in metres: [{ from, to, gap, kind }]. */
export function fullGaps(clubs) {
  const full = clubs.filter((c) => isNum(c.full)).sort((a, b) => b.full - a.full);
  return full.slice(1).map((to, i) => {
    const gap = full[i].full - to.full;
    return { from: full[i], to, gap, kind: gap > BIG_GAP ? 'big' : gap < SMALL_GAP ? 'small' : 'even' };
  });
}

/* --------------------------------------------------------- what do I hit? */

// Rules of thumb: into the wind costs about 1% for every mile an hour, and a helping wind gives back half as much.
export const WINDS = [
  { key: 'none', label: 'No wind', factor: 1 },
  { key: 'into1', label: 'Into you, light (10 km/h)', factor: 1.06 },
  { key: 'into2', label: 'Into you, moderate (20 km/h)', factor: 1.12 },
  { key: 'into3', label: 'Into you, strong (30 km/h)', factor: 1.19 },
  { key: 'help1', label: 'Behind you, light (10 km/h)', factor: 0.97 },
  { key: 'help2', label: 'Behind you, moderate (20 km/h)', factor: 0.94 },
  { key: 'help3', label: 'Behind you, strong (30 km/h)', factor: 0.91 },
];

/** What a shot plays like once wind and height are allowed for. `rise` is how far the target is above you. */
export function playsLike(distance, { wind = 'none', rise = 0 } = {}) {
  const factor = WINDS.find((w) => w.key === wind)?.factor ?? 1;
  return Math.max(1, distance * factor + rise);
}

/** Every club and swing that has a distance, closest to `distance` first; a fuller swing wins a tie. */
export function shotsFor(clubs, distance) {
  return clubs
    .flatMap((club) => SWINGS.map((swing, i) => ({ club, swing, effort: i, carry: club[swing.key] })))
    .filter((s) => isNum(s.carry))
    .map((s) => ({ ...s, diff: s.carry - distance }))
    .sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff) || b.effort - a.effort || b.carry - a.carry);
}
