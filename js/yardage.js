// The yardage book's sums: clubs, units, gaps and "what do I hit?". Pure, unit-tested; js/yardage-view.js draws it.
//
// A club is { id, name, notes, half, threeQuarter, full }: how far it carries with a 50%, 75% and full swing. Any of
// the three can be missing. Distances are kept in metres, whatever unit they were typed in, so switching between
// metres and yards never changes what was saved.

export const SWINGS = [
  { key: 'half', label: '50%', name: '50% swing' },
  { key: 'threeQuarter', label: '75%', name: '75% swing' },
  { key: 'full', label: 'Full', name: 'Full swing' },
];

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
export const BIG_GAP = 20; // metres between two full swings
export const SMALL_GAP = 5;

const METRES_PER_YARD = 0.9144;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/* ----------------------------------------------------------------- units */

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
  const club = { id, name, notes: cleanText(raw.notes).slice(0, MAX_NOTES) };
  for (const { key } of SWINGS) club[key] = isNum(raw[key]) && raw[key] > 0 && raw[key] <= MAX_DISTANCE ? raw[key] : null;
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

/**
 * Checks what was typed into the editor. rows: [{ id, name, notes, half, threeQuarter, full }] with the distances as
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
    const club = { id: r.id, name: name.slice(0, MAX_NAME), notes: cleanText(r.notes).slice(0, MAX_NOTES) };
    let shorter = null;
    for (const { key, name: swing } of SWINGS) {
      const text = String(r[key] ?? '').trim();
      club[key] = null;
      if (!text) continue;
      const n = Number(text);
      if (!Number.isInteger(n) || n < 1 || n > MAX_DISTANCE) return { row, error: `${name}: enter distances as whole numbers from 1 to ${MAX_DISTANCE}.` };
      if (shorter && n < shorter.n) return { row, error: `${name}: the ${swing.toLowerCase()} is shorter than the ${shorter.swing.toLowerCase()}.` };
      shorter = { n, swing };
      const old = before.get(r.id)?.[key];
      club[key] = isNum(old) && fromMetres(old, unit) === n ? old : toMetres(n, unit);
    }
    clubs.push(club);
  }
  return { clubs };
}

/** What has to be written to get from `before` to `after`: { set: [club], remove: [id] }. */
export function clubChanges(before, after) {
  const old = new Map(before.map((c) => [c.id, c]));
  const kept = new Set(after.map((c) => c.id));
  const same = (a, b) => ['name', 'notes', ...SWINGS.map((s) => s.key)].every((k) => a[k] === b[k]);
  return {
    set: after.filter((c) => !old.has(c.id) || !same(old.get(c.id), c)),
    remove: before.filter((c) => !kept.has(c.id)).map((c) => c.id),
  };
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
