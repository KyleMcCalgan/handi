// Reads the official GolfRSA course rating lists (after `pdftotext -layout`) and turns the rows for a set of clubs
// into the seed file format used by the course library import. Pure functions, covered by tests/golfrsa-seed.test.js.
//
// A row of the list looks like (columns separated by spaces):
//   Gauteng North Golf Union   AKASIA COUNTRY CLUB   Blue   Male   121 126 124   34.4 35.8 70.2   72
//   union                      course                tee    gender slope F9/B9/total  CR F9/B9/total  par

import { validRating, validSlope, validPar } from '../../js/courses.js';

const UNIONS = ['Border', 'Boland', 'Central Gauteng', 'Eastern Province', 'Ekurhuleni', 'Free State', 'Gauteng North', 'KwaZulu-Natal', 'Limpopo', 'Mpumalanga', 'North West', 'Northern Cape', 'Southern Cape', 'Western Province'];
const UNION_RE = new RegExp(`^(${UNIONS.join('|')}) Golf Union\\s+(.*)$`);
const ROW_RE = /^(?<left>.+?)\s+(?<gender>Male|Female)\s+(?<s9a>\d+)\s+(?<s9b>\d+)\s+(?<slope>\d+)\s+(?<c9a>[\d.]+)\s+(?<c9b>[\d.]+)\s+(?<cr>[\d.]+)\s+(?<par>\d+)\s*$/;

/** Tee names that appear in the lists, longest first so "John Vorster" wins over shorter matches. */
const TEE_NAMES = ['John Vorster', 'Hennops', 'Yellow', 'Bronze', 'Silver', 'Orange', 'Black', 'Green', 'White', 'Front', 'Women', 'Blue', 'Gold', 'Pink', 'Back', 'Red', 'Men'];

/** Where the garbled text of a few rows put the end of the course name. */
const COURSE_SUFFIXES = ['COURSE', 'CLUB', 'CC'];

/**
 * Parses extracted PDF text into structured rows. Rows that cannot be read are returned in `unparsed`
 * (a few rows in the source overlap their own columns).
 */
export function parseGolfRsaText(text, file = '') {
  const rows = [];
  const unparsed = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('Union')) continue;
    const m = ROW_RE.exec(line);
    const u = m && UNION_RE.exec(m.groups.left.trim());
    if (!m || !u) {
      unparsed.push(line);
      continue;
    }
    const parts = u[2].trim().split(/\s{2,}/);
    let course;
    let tee;
    if (parts.length >= 2) {
      course = parts.slice(0, -1).join(' ').trim();
      tee = parts[parts.length - 1].trim();
    } else {
      const mm = /^(.*)\s+(\S+)$/.exec(u[2].trim());
      [course, tee] = mm ? [mm[1], mm[2]] : [u[2].trim(), ''];
    }
    rows.push({
      file,
      union: u[1],
      course,
      tee,
      gender: m.groups.gender === 'Female' ? 'women' : 'men',
      slope: Number(m.groups.slope),
      rating: Number(m.groups.cr),
      par: Number(m.groups.par),
    });
  }
  return { rows, unparsed };
}

/**
 * Works out the real tee name of a row whose course and tee text overlap ("CLUBBlue", "COURSBElack", "lue").
 * Returns { tee, course } where `course` has any lost suffix put back, or null if it cannot be worked out.
 */
export function cleanTee(rawTee, rawCourse) {
  if (TEE_NAMES.includes(rawTee)) return { tee: rawTee, course: rawCourse };
  // "CENTURION CC - PAR 71 (HOLE 16B)" + "lue": the colour's first letter ended up in the course name.
  const hole = /\(HOLE 16([BGRWY])\)$/.exec(rawCourse);
  if (hole) {
    const colour = { B: 'Blue', G: 'Green', R: 'Red', W: 'White', Y: 'Yellow' }[hole[1]];
    if (colour && colour.slice(1) === rawTee) return { tee: colour, course: rawCourse };
  }
  for (const name of TEE_NAMES) {
    // the tee name is the tail ("CLUBBlue", "CCRed") ...
    if (rawTee.endsWith(name) && rawTee.length > name.length) return { tee: name, course: fixSuffix(rawCourse, rawTee.slice(0, rawTee.length - name.length)) };
    // ... or its letters are interleaved with the end of the course name ("COURSBElack" is "COURSE" + "Black")
    for (const s of COURSE_SUFFIXES) {
      for (let j = 1; j <= s.length; j++) {
        if (rawTee.length === name.length + j && interleaves(name, s.slice(0, j), rawTee)) return { tee: name, course: fixSuffix(rawCourse, s.slice(0, j)) };
      }
    }
  }
  return null;
}

/** True if `c` can be formed by weaving the letters of `a` and `b` together, keeping each one's order. */
function interleaves(a, b, c) {
  const memo = new Map();
  const go = (i, j) => {
    if (i === a.length && j === b.length) return true;
    const key = i * 100 + j;
    if (memo.has(key)) return memo.get(key);
    const ch = c[i + j];
    const ok = (i < a.length && a[i] === ch && go(i + 1, j)) || (j < b.length && b[j] === ch && go(i, j + 1));
    memo.set(key, ok);
    return ok;
  };
  return go(0, 0);
}
function fixSuffix(course, lost) {
  const suffix = COURSE_SUFFIXES.find((s) => s.startsWith(lost) || lost.startsWith(s));
  return suffix ? `${course} ${suffix}` : course;
}

/**
 * Builds the seed venues for a list of areas.
 *   areas: [{ match, name, town, id?, variant?, teeName?, notes? }]  `match` is the course text as printed, or a
 *          prefix of it; several entries may point at one venue (they are merged, first value wins).
 *   skip:  [{ match, reason }]  courses to leave out, with the reason to report.
 * Returns { venues, report }.
 */
export function buildSeed(rows, areas, { union, skip = [], sourceUrl }) {
  const report = { rows: 0, ratings: 0, skippedRatings: [], skippedCourses: [], unmatched: [], duplicates: [], missingTees: [] };
  const byName = new Map();
  const wanted = rows.filter((r) => !union || r.union === union);
  const claimed = new Set();

  const names = areas.flatMap((a) => (Array.isArray(a.match) ? a.match : [a.match])).map((m) => m.toUpperCase());
  for (const row of wanted) {
    const rawUpper = row.course.toUpperCase();
    const skipped = skip.find((s) => rawUpper.startsWith(s.match.toUpperCase()));
    if (skipped) {
      if (!report.skippedCourses.some((x) => x.course === row.course)) report.skippedCourses.push({ course: row.course, reason: skipped.reason });
      continue;
    }
    const fixed = cleanTee(row.tee, row.course);
    if (!fixed) {
      if (names.some((n) => n.startsWith(rawUpper) || rawUpper.startsWith(n))) report.unmatched.push(`${row.course} / ${row.tee}`);
      continue;
    }
    const course = fixed.course.trim();
    const upper = course.toUpperCase();
    const area = areas.find((a) => (Array.isArray(a.match) ? a.match : [a.match]).some((m) => upper === m.toUpperCase() || (a.prefix && upper.startsWith(m.toUpperCase()))));
    if (!area) continue;
    claimed.add(area);
    report.rows++;

    if (!byName.has(area.name)) byName.set(area.name, { id: area.id, name: area.name, town: area.town || '', country: 'South Africa', tees: new Map() });
    const venue = byName.get(area.name);
    let teeName = area.teeName || fixed.tee;
    if (teeName === 'Men' || teeName === 'Women') teeName = 'Standard';
    if (area.variant) teeName = `${teeName} (${area.variant})`;
    if (!venue.tees.has(teeName)) venue.tees.set(teeName, { name: teeName, holes: 18 });
    const tee = venue.tees.get(teeName);

    if (!validRating(row.rating) || !validSlope(row.slope) || !validPar(row.par)) {
      report.skippedRatings.push(`${area.name} ${teeName} ${row.gender === 'men' ? "men's" : "women's"}: rating ${row.rating}, slope ${row.slope}, par ${row.par} is outside what the app can store`);
      continue;
    }
    if (tee[row.gender]) {
      const same = tee[row.gender].rating === row.rating && tee[row.gender].slope === row.slope && tee[row.gender].par === row.par;
      if (!same) report.duplicates.push(`${area.name} ${teeName} ${row.gender}: two different values in the list, kept the first`);
      continue;
    }
    tee[row.gender] = { par: row.par, rating: row.rating, slope: row.slope, sourceUrl: row.file ? `${sourceUrl}${row.file}` : sourceUrl };
    report.ratings++;
  }

  for (const a of areas) if (!claimed.has(a)) report.missingTees.push(`${a.name}: no rows found for "${Array.isArray(a.match) ? a.match[0] : a.match}"`);

  const venues = [...byName.values()]
    .map((v) => ({ ...v, tees: [...v.tees.values()].filter((t) => t.men || t.women) }))
    .filter((v) => v.tees.length)
    .map((v) => (v.id ? v : (({ id, ...rest }) => rest)(v)))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { venues, report };
}
