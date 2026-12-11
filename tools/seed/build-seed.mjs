// Builds tools/seed/courses-seed.json from the official GolfRSA course rating lists (Feb 2023):
// every rated tee, men's and women's, for the clubs in tools/seed/areas.mjs.
//
//   node tools/seed/build-seed.mjs                  downloads the two PDFs and reads them (needs `pdftotext`)
//   node tools/seed/build-seed.mjs --text-dir DIR   uses SA-Courses-A-L.txt and SA-Courses-M-Z.txt already in DIR
//
// pdftotext comes with Poppler (https://poppler.freedesktop.org); the PDFs are untrusted downloads, so they are
// saved in a fresh temporary folder, never in the repository.
//
// Everything in the output is tagged "ai": found by an AI from that list, not yet reviewed. Review and approve it in
// the app (Courses -> Find courses -> filter "AI found").

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseGolfRsaText, buildSeed } from './golfrsa.mjs';
import { DURBAN, DURBAN_SKIP, PRETORIA } from './areas.mjs';

const BASE = 'https://www.golfrsa.com/wp-content/uploads/2023/02/';
const FILES = ['SA-Courses-A-L', 'SA-Courses-M-Z'];

const args = process.argv.slice(2);
const textDir = args.includes('--text-dir') ? args[args.indexOf('--text-dir') + 1] : null;

async function loadTexts() {
  if (textDir) return FILES.map((f) => ({ file: f + '.pdf', text: readFileSync(join(textDir, f + '.txt'), 'utf8') }));
  const dir = mkdtempSync(join(tmpdir(), 'golfrsa-'));
  const out = [];
  for (const f of FILES) {
    const res = await fetch(BASE + f + '.pdf');
    if (!res.ok) throw new Error(`Could not download ${f}.pdf (${res.status})`);
    const pdf = join(dir, f + '.pdf');
    writeFileSync(pdf, Buffer.from(await res.arrayBuffer()));
    execFileSync('pdftotext', ['-layout', pdf, join(dir, f + '.txt')]);
    out.push({ file: f + '.pdf', text: readFileSync(join(dir, f + '.txt'), 'utf8') });
  }
  return out;
}

const texts = await loadTexts();
const rows = [];
let unparsed = 0;
for (const { file, text } of texts) {
  const r = parseGolfRsaText(text, file);
  rows.push(...r.rows);
  unparsed += r.unparsed.length;
}

const durban = buildSeed(rows, DURBAN, { union: 'KwaZulu-Natal', skip: DURBAN_SKIP, sourceUrl: BASE });
const pretoria = buildSeed(rows, PRETORIA, { union: 'Gauteng North', sourceUrl: BASE });
const venues = [...durban.venues, ...pretoria.venues].sort((a, b) => a.name.localeCompare(b.name));

const seed = {
  _about:
    'Course ratings and slopes from the official GolfRSA course rating lists (February 2023), for clubs in greater Durban and greater Pretoria. Tagged "ai": found by an AI and not yet reviewed. Review and approve in the app. Rebuild with: node tools/seed/build-seed.mjs',
  source: 'ai',
  origin: FILES.map((f) => BASE + f + '.pdf'),
  venues,
  _skipped: {
    courses: [...durban.report.skippedCourses, ...pretoria.report.skippedCourses],
    ratings: [...durban.report.skippedRatings, ...pretoria.report.skippedRatings],
    differingDuplicates: [...durban.report.duplicates, ...pretoria.report.duplicates],
  },
};
writeFileSync(new URL('./courses-seed.json', import.meta.url), JSON.stringify(seed, null, 2) + '\n');

const count = (v) => v.tees.reduce((n, t) => n + (t.men ? 1 : 0) + (t.women ? 1 : 0), 0);
console.log(`Read ${rows.length} rows from the lists (${unparsed} unreadable rows elsewhere in the country).`);
console.log(`Greater Durban:   ${durban.venues.length} courses, ${durban.venues.reduce((n, v) => n + v.tees.length, 0)} tee sets, ${durban.venues.reduce((n, v) => n + count(v), 0)} ratings`);
console.log(`Greater Pretoria: ${pretoria.venues.length} courses, ${pretoria.venues.reduce((n, v) => n + v.tees.length, 0)} tee sets, ${pretoria.venues.reduce((n, v) => n + count(v), 0)} ratings`);
for (const [label, list] of [['Left out', [...durban.report.skippedCourses.map((s) => `${s.course}: ${s.reason}`)]], ['Ratings the app cannot store', seed._skipped.ratings], ['Differing duplicates', seed._skipped.differingDuplicates], ['Unmatched rows', [...durban.report.unmatched, ...pretoria.report.unmatched]], ['No rows found for', [...durban.report.missingTees, ...pretoria.report.missingTees]]]) {
  if (list.length) console.log(`\n${label}:\n  - ${list.join('\n  - ')}`);
}
console.log('\nWrote tools/seed/courses-seed.json');
