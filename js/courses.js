// Pure helpers for the shared course library: no DOM and no Firebase, so tests/courses.test.js
// covers them in Node.
//
// The model (see docs/course-and-round-flow-review.md and firestore.rules):
//   courses/{venueId}                      a venue: name, town, source, createdBy ...
//   courses/{venueId}/tees/{teeId}         one set of tees: name, holes, and per rating set
//                                          (men / women) one shared value { par, rating, slope, source, ... }
//   users/{uid}/myRatings/{venue__tee__set}  a player's own override of a shared value
//
// Source tags: 'official' (an admin, or a user an admin made a course adder), 'community', and 'ai' (found by an AI
// and not yet reviewed; only an admin can import these, and an official user can approve them).

export const RATING_SETS = ['men', 'women'];
export const SET_LABEL = { men: "Men's", women: "Women's" };
export const TEE_NAMES = ['White', 'Yellow', 'Blue', 'Red', 'Black', 'Green', 'Orange', 'Gold'];

export const RATING_MIN = 50;
export const RATING_MAX = 90;
export const SLOPE_MIN = 55;
export const SLOPE_MAX = 155;
export const PAR_MIN = 27;
export const PAR_MAX = 80;

const STOP_WORDS = new Set(['golf', 'club', 'course', 'country', 'park', 'estate', 'resort', 'links', 'the', 'and', 'gc', 'cc']);
const MAX_PREFIX = 10;

/* ------------------------------------------------------------------ names */

export const cleanName = (name) => String(name || '').trim().replace(/\s+/g, ' ');

const fold = (s) =>
  String(s || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** "Royal Durban Golf Club" -> "royaldurbangolfclub". Used for venue and tee ids. */
export const docId = (name) => fold(name).replace(/[^\p{L}\p{N}]+/gu, '');

const words = (text) => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * The strings stored in a venue's `nameTokens` so it can be found by a partial word:
 * every prefix (3 to 10 letters) of every word that is not a stop word.
 */
export function nameTokens(name) {
  const out = new Set();
  for (const w of words(name)) {
    if (w.length < 3 || STOP_WORDS.has(w)) continue;
    for (let n = 3; n <= Math.min(w.length, MAX_PREFIX); n++) out.add(w.slice(0, n));
  }
  return [...out].slice(0, 70);
}

/** The one token to ask Firestore for: the longest meaningful word typed so far, or null if there is none yet. */
export function searchToken(text) {
  const candidates = words(text).filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.length - a.length);
  return candidates[0].slice(0, MAX_PREFIX);
}

/** True when every word typed is the start of some word in the name ("durb rol" matches "Royal Durban"). */
export function matchesQuery(name, text) {
  const typed = words(text);
  if (!typed.length) return true;
  const have = words(name);
  return typed.every((t) => have.some((w) => w.startsWith(t)));
}

/* ------------------------------------------------------------ fuzzy search */
//
// The library is small enough to hold in the browser (a name and a town per course), so searching is done
// here instead of asking Firestore for one whole-word prefix. A query finds a course when every word typed
// matches the name or the town: from the start of a word, from inside a word ("maritzburg" finds
// "Pietermaritzburg"), a word with a slip or two in it ("durbn"), a known short form ("pmb"), or the
// first letters of the words ("rdgc"). Words like "golf" and "club" never exclude a course.

/** Short forms people type, and what they stand for. Add a line to teach the search another one. */
export const SEARCH_ALIASES = {
  pmb: ['pietermaritzburg'],
  maritzburg: ['pietermaritzburg'],
  jhb: ['johannesburg'],
  joburg: ['johannesburg'],
  cpt: ['cape town'],
  pta: ['pretoria'],
  pe: ['port elizabeth', 'gqeberha'],
  gqeberha: ['port elizabeth'],
  durbs: ['durban'],
  st: ['saint'],
  saint: ['st'],
  mt: ['mount'],
  mount: ['mt'],
  ft: ['fort'],
  cc: ['country club'],
  gc: ['golf club'],
};

/** Edit distance counting a swap of two neighbouring letters as one slip; gives up above `max`. */
export function editDistance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows = [];
  for (let i = 0; i <= a.length; i++) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j++) rows[i][j] = i === 0 ? j : 0;
  }
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

/** How well one typed word matches a list of words (0 = not at all, 100 = exactly). */
function wordScore(q, list) {
  let best = 0;
  for (const w of list) {
    let sc = 0;
    if (w === q) sc = 100;
    else if (w.startsWith(q)) sc = 85;
    else if (q.length >= 3 && w.includes(q)) sc = 65;
    else if (w.length >= 5 && q.length > w.length && q.includes(w)) sc = 55;
    else if (q.length >= 4) {
      const allowed = q.length >= 8 ? 2 : 1;
      const d = Math.min(editDistance(q, w, allowed), editDistance(q, w.slice(0, q.length), allowed));
      if (d <= allowed) sc = 50 - d * 10;
    }
    if (sc > best) best = sc;
  }
  return best;
}

/** What a venue needs to be searched: its words, its town's words and its run-together name. */
export function prepareVenue(v) {
  const nameWords = words(v.name);
  const townWords = words([v.town, v.country].filter(Boolean).join(' '));
  return {
    v,
    nameWords,
    townWords,
    compact: docId(v.name) + docId(v.town || ''),
    initials: nameWords.map((w) => w[0]).join(''),
    folded: fold(v.name).trim(),
  };
}

/** The words of a query, each with the other ways of writing it. */
function queryTerms(text) {
  return words(text).map((w) => ({
    word: w,
    stop: STOP_WORDS.has(w),
    options: [[w], ...(SEARCH_ALIASES[w] || []).map((alt) => words(alt))],
  }));
}

/** Scores one prepared venue against the typed words; 0 means it is not a match. */
export function scorePrepared(p, terms, whole) {
  const all = [...p.nameWords, ...p.townWords];
  let total = 0;
  let needed = 0;
  let allStop = terms.every((t) => t.stop);
  for (const t of terms) {
    let best = 0;
    for (const option of t.options) {
      // every word of an alternative ("country club") must be found
      const parts = option.map((w) => Math.max(wordScore(w, p.nameWords), wordScore(w, p.townWords) * 0.85));
      const sc = Math.min(...parts);
      if (sc > best) best = sc;
    }
    if (!best && t.word.length >= 3 && t.word.length <= 6 && p.initials.startsWith(t.word) && terms.length === 1) best = 55;
    if (t.stop && !allStop) {
      total += best ? 5 : 0; // "golf" and "club" help a little and never rule a course out
      continue;
    }
    needed++;
    if (!best) {
      total = -1;
      break;
    }
    total += best;
  }
  if (total < 0 || (needed === 0 && !allStop)) {
    // the words did not each match: the whole query run together might ("stfrancis", "royaldurban")
    if (whole.length >= 4 && p.compact.includes(whole)) return 60;
    return 0;
  }
  if (p.folded.startsWith(terms.map((t) => t.word).join(' '))) total += 25;
  if (needed > 1 || terms.length > 1) total = total / Math.max(1, needed || terms.length) + (needed - 1) * 10;
  return total;
}

/**
 * Searches prepared venues (see prepareVenue). Returns the matching venues, best first. Your own courses, official
 * ones and ones you added are nudged up, but a much better match still wins.
 */
export function searchPrepared(index, text, { mine = new Set(), uid = '', limit = 40 } = {}) {
  const terms = queryTerms(text);
  if (!terms.length) return [];
  const whole = docId(text);
  const out = [];
  for (const p of index) {
    if (p.v.mergedInto) continue;
    const sc = scorePrepared(p, terms, whole);
    if (!sc) continue;
    out.push({ v: p.v, score: sc + (mine.has(p.v.id) ? 30 : 0) + (p.v.source === 'official' ? 6 : 0) + (uid && p.v.createdBy === uid ? 3 : 0) });
  }
  out.sort((a, b) => b.score - a.score || String(a.v.name).localeCompare(String(b.v.name)));
  return out.slice(0, limit).map((x) => x.v);
}

/** Convenience for small lists: does `name` match what was typed? */
export const looseMatch = (name, text) => !words(text).length || searchPrepared([prepareVenue({ id: '_', name })], text).length > 0;

/** Venues that look like `name` but are not the same id, so duplicates are caught before they are made. */
export function similarVenues(venues, name, limit = 6) {
  const id = docId(name);
  if (id.length < 3) return [];
  const typed = words(name).filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return venues
    .filter((v) => docId(v.name) !== id && !v.mergedInto)
    .map((v) => {
      const key = docId(v.name);
      const have = words(v.name);
      const score =
        (key.includes(id) || id.includes(key) ? 10 : 0) +
        typed.filter((t) => have.some((w) => w.startsWith(t) || t.startsWith(w))).length;
      return { v, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.v.name.localeCompare(b.v.name))
    .slice(0, limit)
    .map((x) => x.v);
}

/** Ranks search results: your own courses, then official ones, then the rest A-Z. */
export function rankVenues(venues, text, { mine = new Set(), uid = '' } = {}) {
  const t = fold(text).trim();
  return venues
    .filter((v) => !v.mergedInto && matchesQuery(v.name, text))
    .map((v) => ({
      v,
      score:
        (mine.has(v.id) ? 100 : 0) +
        (fold(v.name).startsWith(t) && t ? 20 : 0) +
        (v.source === 'official' ? 10 : 0) +
        (uid && v.createdBy === uid ? 5 : 0),
    }))
    .sort((a, b) => b.score - a.score || a.v.name.localeCompare(b.v.name))
    .map((x) => x.v);
}

/* ---------------------------------------------------------------- numbers */

const finite = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));

export const validRating = (v) => finite(v) && Number(v) >= RATING_MIN && Number(v) <= RATING_MAX;
export const validSlope = (v) => finite(v) && Number(v) >= SLOPE_MIN && Number(v) <= SLOPE_MAX && Number.isInteger(Number(v));
export const validPar = (v) => finite(v) && Number.isInteger(Number(v)) && Number(v) >= PAR_MIN && Number(v) <= PAR_MAX;
export const validProfile = (rating, slope) => validRating(rating) && validSlope(slope);

export const RATING_ERROR = `Enter a Course Rating from ${RATING_MIN} to ${RATING_MAX} and a whole Slope Rating from ${SLOPE_MIN} to ${SLOPE_MAX}.`;

/** (score - Course Rating) x 113 / Slope Rating, rounded to one decimal; null when it cannot be worked out. */
export function differential(score, rating, slope) {
  const s = Number(score);
  const r = Number(rating);
  const sl = Number(slope);
  if (![s, r, sl].every(Number.isFinite) || sl <= 0 || s <= 0) return null;
  const raw = ((s - r) * 113) / sl;
  return (Math.sign(raw) * Math.round(Math.abs(raw) * 10 + 1e-9)) / 10;
}

/**
 * Roughly the shots a player gets on a set of tees: index x slope / 113 + (course rating - par), rounded.
 * The index is the app's estimate, so this is a guide, not an official course handicap. null when unknown.
 */
export function courseHandicap(index, rating, slope, par) {
  if (![index, rating, slope, par].every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
  const shots = Math.round((index * slope) / 113 + (rating - par));
  return shots === 0 ? 0 : shots; // never "-0"
}

export const shotsText = (shots) => (shots === null ? '' : shots < 0 ? `you give ${-shots}` : `you get ${shots} ${shots === 1 ? 'shot' : 'shots'}`);

/* -------------------------------------------------------------- my courses */

export const COURSE_ORDERS = { starred: 'Starred, then A to Z', az: 'A to Z', recent: 'Last played', most: 'Most played' };

/** The player's courses in one of COURSE_ORDERS. Each is { name, starred, rec? }, `rec` from courseRecord (js/hole-totals.js). */
export function sortMyCourses(list, order = 'starred') {
  const first = {
    starred: (a, b) => Number(b.starred) - Number(a.starred),
    recent: (a, b) => String(b.rec?.last || '').localeCompare(String(a.rec?.last || '')),
    most: (a, b) => (b.rec?.played || 0) - (a.rec?.played || 0),
  }[order];
  return [...list].sort((a, b) => (first && first(a, b)) || a.name.localeCompare(b.name));
}

/* --------------------------------------------------------------- scorecard */
// A venue may carry `card`: { pars: [18 or 9], strokeIndex?: [same length], addedBy, addedByName, addedAt },
// shared by every tee set and every player. The stroke index ("stroke") ranks the holes by difficulty.

export const HOLE_PARS = [3, 4, 5, 6];

export const validHolePars = (a) => Array.isArray(a) && (a.length === 18 || a.length === 9) && a.every((v) => HOLE_PARS.includes(v));

export const validStrokeIndex = (a, holes) =>
  Array.isArray(a) && a.length === holes && new Set(a).size === holes && a.every((v) => Number.isInteger(v) && v >= 1 && v <= 18);

/** The venue's scorecard, or null if it has none. `strokeIndex` is null when only the pars are known. */
export function cardFor(venue) {
  const c = venue && venue.card;
  if (!c || !validHolePars(c.pars)) return null;
  return { pars: c.pars, strokeIndex: validStrokeIndex(c.strokeIndex, c.pars.length) ? c.strokeIndex : null };
}

/** Anyone may add a card, or the stroke indexes it lacks; only official users may change what is there. */
export const canEditCard = (role, card) => !card || !card.strokeIndex || isOfficialRole(role);

/* ------------------------------------------------------------------- keys */

export const teeKey = (venueId, teeId) => `${venueId}__${teeId}`;
export const myRatingKey = (venueId, teeId, set) => `${venueId}__${teeId}__${set}`;
export const checkId = (venueId, teeId, set, uid) => `${venueId}__${teeId}__${set}__${uid}`;

/* ---------------------------------------------------------------- sources */

export const SOURCE_LABEL = { official: 'Handi official', community: 'Community', ai: 'AI found' };
export const sourceLabel = (source) => SOURCE_LABEL[source] || SOURCE_LABEL.community;
/** The CSS class and normal form of a source tag (anything unknown counts as community). */
export const sourceClass = (source) => (source === 'official' || source === 'ai' ? source : 'community');
export const isOfficialRole = (role) => role === 'admin' || role === 'adder';

/** Which source tags a signed-in user may attach to what they add. */
export const allowedSources = (role) => (isOfficialRole(role) ? ['official', 'community'] : ['community']);

/**
 * May this user put `values` into a shared slot that currently holds `existing`?
 * Anyone may fill an empty slot; only official users may replace a value.
 */
export function canWriteShared(role, existing) {
  return !existing || isOfficialRole(role);
}

/* ------------------------------------------------------- reading a tee set */

const millis = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : typeof t === 'number' ? t : null);

/** The shared value of a tee for one rating set, or null if it has none (or an invalid one). */
export function blockFor(tee, set) {
  const b = tee && tee[set];
  if (!b || !validProfile(b.rating, b.slope)) return null;
  return {
    rating: Number(b.rating),
    slope: Number(b.slope),
    par: validPar(b.par) ? Number(b.par) : null,
    source: sourceClass(b.source),
    addedBy: b.addedBy || '',
    addedByName: b.addedByName || '',
    addedAtMs: millis(b.addedAt),
    sourceUrl: b.sourceUrl || '',
  };
}

/**
 * The values a round at this tee is scored with: the player's own if they have set them,
 * otherwise the shared ones. `par` always comes from the shared value when there is one.
 * Returns { rating, slope, par, source: 'official'|'community'|'mine', shared, custom } or null.
 */
export function effectiveRating(tee, set, mine) {
  const shared = blockFor(tee, set);
  if (mine && validProfile(mine.rating, mine.slope)) {
    return { rating: Number(mine.rating), slope: Number(mine.slope), par: shared?.par ?? null, source: 'mine', shared, custom: true };
  }
  if (shared) return { rating: shared.rating, slope: shared.slope, par: shared.par, source: shared.source, shared, custom: false };
  return null;
}

/** "Handi official · added by Kyle · 11 Dec 2026" for display. */
export function describeBlock(block, uid = '') {
  if (!block) return 'No rating yet';
  const who = block.addedBy && block.addedBy === uid ? 'you' : block.addedByName;
  const when = block.addedAtMs ? new Date(block.addedAtMs).toISOString().slice(0, 10) : '';
  return [sourceLabel(block.source), who ? 'added by ' + who : '', when].filter(Boolean).join(' · ');
}

/** Confirm/flag documents for one tee and set, counted against the value currently shared. */
export function tallyChecks(checks, set, block) {
  let confirms = 0;
  let flags = 0;
  for (const c of checks) {
    if (c.set !== set) continue;
    const same = block && Number(c.rating) === block.rating && Number(c.slope) === block.slope;
    if (!same) continue;
    if (c.kind === 'confirm') confirms++;
    else if (c.kind === 'flag') flags++;
  }
  return { confirms, flags };
}

/* ------------------------------------------------------------ import file */

/**
 * Checks rows for the admin import: { source?: 'official' | 'ai', venues: [{ id?, name, town?, country?, tees: [{ name, holes?, men?, women? }] }] }
 * where each rating block is { par, rating, slope, sourceUrl? }. Returns the rows that are usable and a list
 * of plain-language problems for the ones (or parts) that are not.
 */
export function validateLibraryRows(data) {
  const source = data && !Array.isArray(data) && data.source === 'ai' ? 'ai' : 'official';
  const list = Array.isArray(data) ? data : data && Array.isArray(data.venues) ? data.venues : null;
  if (!list) return { rows: [], problems: ['The file must be a list of courses, or an object with a "venues" list.'], source };
  const rows = [];
  const problems = [];
  list.forEach((v, i) => {
    const label = `Course ${i + 1}${v && v.name ? ` (${v.name})` : ''}`;
    const name = cleanName(v && v.name);
    if (name.length < 2 || name.length > 80 || docId(name).length < 2) return problems.push(`${label}: needs a name of 2 to 80 characters.`);
    const tees = [];
    for (const t of Array.isArray(v.tees) ? v.tees : []) {
      const tname = cleanName(t && t.name);
      if (!tname || tname.length > 30) {
        problems.push(`${label}: a tee set has no usable name.`);
        continue;
      }
      const tee = { name: tname, holes: Number(t.holes) === 9 ? 9 : 18 };
      for (const set of RATING_SETS) {
        const b = t[set];
        if (b === undefined || b === null) continue;
        if (!validProfile(b.rating, b.slope) || !validPar(b.par)) {
          problems.push(`${label}, ${tname}, ${SET_LABEL[set]}: needs a par (27 to 80), a rating (50 to 90) and a whole slope (55 to 155). Skipped.`);
          continue;
        }
        tee[set] = { par: Number(b.par), rating: Number(b.rating), slope: Number(b.slope) };
        if (typeof b.sourceUrl === 'string' && /^https?:\/\//.test(b.sourceUrl)) tee[set].sourceUrl = b.sourceUrl.slice(0, 300);
      }
      tees.push(tee);
    }
    // An optional id points the row at an existing course whose id does not match its name.
    const id = typeof v.id === 'string' && /^[a-z0-9]{2,200}$/.test(v.id) ? v.id : docId(name);
    rows.push({ id, name, town: cleanName(v.town).slice(0, 60), country: cleanName(v.country).slice(0, 40), tees });
  });
  return { rows, problems, source };
}
