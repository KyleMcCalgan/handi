import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseGolfRsaText, cleanTee, buildSeed } from '../tools/seed/golfrsa.mjs';
import { validateLibraryRows } from '../js/courses.js';

const sample = `Union                  Course Name                Tee Name  Tee Gender     Slope F9  Slope B9  Slope  CR F9  CR B9  CR    Par

Gauteng North Golf Union AKASIA COUNTRY CLUB      Blue      Male           121       126       124    34.4   35.8   70.2  72

Gauteng North Golf Union AKASIA COUNTRY CLUB      Blue      Female         142       153       148    36.8   38.3   75.1  72

KwaZulu-Natal Golf Union BLUFF NATIONAL PARK GOLF CLUBWhite     Male        125       125       125    34.1   35.7   69.8  72

KwaZulu-Natal Golf Union COTSWOLD DOWNS GOLF   COURSREed     Female         141       141       141    36     36.9   72.9  72

Gauteng North Golf Union CENTURION CC - PAR 71 (HOLE 16B)   lue       Male  125  129  127  34.3  35.4  69.7  71

Gauteng North Golf Union PAR 3 - BLUE VALLEY GOLF ESTATE   Orange    Male  70  78  74  24.0  24.9  48.9  54

Gauteng North Golf Union SANDONIA GOLF CLUB       Men       Male           108       114       111    33     33.6   66.6  69
`;

test('parses rows, splitting off union, course, tee, gender and the totals', () => {
  const { rows } = parseGolfRsaText(sample, 'A-L.pdf');
  assert.equal(rows.length >= 6, true);
  const first = rows[0];
  assert.deepEqual([first.union, first.course, first.tee, first.gender, first.slope, first.rating, first.par, first.file], ['Gauteng North', 'AKASIA COUNTRY CLUB', 'Blue', 'men', 124, 70.2, 72, 'A-L.pdf']);
  assert.equal(rows[1].gender, 'women');
  assert.equal(rows[1].slope, 148);
});

test('cleanTee repairs the overlaps in the source text', () => {
  assert.deepEqual(cleanTee('Blue', 'X'), { tee: 'Blue', course: 'X' });
  assert.deepEqual(cleanTee('CLUBBlue', 'BRONKHORSTSPRUIT GOLF'), { tee: 'Blue', course: 'BRONKHORSTSPRUIT GOLF CLUB' });
  assert.deepEqual(cleanTee('CLUBlue', 'BLUFF NATIONAL PARK GOLF'), { tee: 'Blue', course: 'BLUFF NATIONAL PARK GOLF CLUB' });
  assert.deepEqual(cleanTee('CCRed', 'THE WOODS AT MOUNT EDGECOMBE'), { tee: 'Red', course: 'THE WOODS AT MOUNT EDGECOMBE CC' });
  assert.deepEqual(cleanTee('COURSBElack', 'COTSWOLD DOWNS GOLF'), { tee: 'Black', course: 'COTSWOLD DOWNS GOLF COURSE' });
  assert.deepEqual(cleanTee('COURSREed', 'COTSWOLD DOWNS GOLF'), { tee: 'Red', course: 'COTSWOLD DOWNS GOLF COURSE' });
  assert.deepEqual(cleanTee('COURSYEellow', 'COTSWOLD DOWNS GOLF'), { tee: 'Yellow', course: 'COTSWOLD DOWNS GOLF COURSE' });
  assert.deepEqual(cleanTee('lue', 'CENTURION CC - PAR 71 (HOLE 16B)'), { tee: 'Blue', course: 'CENTURION CC - PAR 71 (HOLE 16B)' });
  assert.equal(cleanTee('(TERMePdORARY)', 'AMANZIMTOTI COUNTRY CLUB'), null);
});

test('buildSeed groups tees, pairs men and women, and reports what it cannot store', () => {
  const { rows } = parseGolfRsaText(sample, 'A-L.pdf');
  const areas = [
    { match: 'AKASIA COUNTRY CLUB', name: 'Akasia Country Club', town: 'Pretoria' },
    { match: 'BLUFF NATIONAL PARK GOLF CLUB', name: 'Bluff National Park Golf Club', town: 'Durban', id: 'bluff' },
    { match: 'CENTURION CC - PAR 71', prefix: true, variant: 'Par 71', name: 'Centurion Country Club', town: 'Centurion' },
    { match: 'PAR 3 - BLUE VALLEY GOLF ESTATE', name: 'Blue Valley (Par 3)', town: 'Centurion' },
    { match: 'SANDONIA GOLF CLUB', name: 'Sandonia Golf Club', town: 'Pretoria' },
    { match: 'NOWHERE GOLF CLUB', name: 'Nowhere', town: '' },
  ];
  const { venues, report } = buildSeed(rows, areas, { sourceUrl: 'https://example.com/' });
  const akasia = venues.find((v) => v.name === 'Akasia Country Club');
  assert.equal(akasia.tees.length, 1);
  assert.deepEqual([akasia.tees[0].men.rating, akasia.tees[0].women.slope, akasia.tees[0].men.sourceUrl], [70.2, 148, 'https://example.com/A-L.pdf']);
  assert.equal(venues.find((v) => v.name === 'Bluff National Park Golf Club').id, 'bluff');
  assert.equal(venues.find((v) => v.name === 'Centurion Country Club').tees[0].name, 'Blue (Par 71)');
  assert.equal(venues.find((v) => v.name === 'Sandonia Golf Club').tees[0].name, 'Standard');
  assert.ok(!venues.some((v) => v.name === 'Blue Valley (Par 3)'), 'a tee set with nothing storable is left out');
  assert.match(report.skippedRatings[0], /48\.9/);
  assert.match(report.missingTees.join(' '), /Nowhere/);
});

test('the generated seed file is valid, tagged AI found, and covers both regions', () => {
  const seed = JSON.parse(readFileSync(new URL('../tools/seed/courses-seed.json', import.meta.url), 'utf8'));
  const { rows, problems, source } = validateLibraryRows(seed);
  assert.deepEqual(problems, []);
  assert.equal(source, 'ai');
  assert.ok(rows.length >= 50);
  const names = rows.map((r) => r.name);
  for (const n of ['Royal Durban Golf Club', 'Durban Country Club', 'Pretoria Country Club', 'Centurion Country Club', 'Zimbali Country Club', 'Waterkloof Golf Club']) assert.ok(names.includes(n), n);
  // courses already in the library are matched by id, not by name
  const byId = Object.fromEntries(rows.map((r) => [r.name, r.id]));
  assert.equal(byId['San Lameer Country Club'], 'sanlameer');
  assert.equal(byId['Pebble Rock Country Club'], 'pebblerock');
  assert.equal(byId['Windsor Park Municipal Golf Course'], 'windsorparkmunicipalgolfcourse');
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length, 'no two rows share an id');
  // every tee has at least one rating and every block carries its source
  for (const r of rows) for (const t of r.tees) {
    assert.ok(t.men || t.women, `${r.name} ${t.name}`);
    for (const set of ['men', 'women']) if (t[set]) assert.match(t[set].sourceUrl, /golfrsa\.com/);
  }
  // spot checks against the official list
  const rd = rows.find((r) => r.name === 'Royal Durban Golf Club').tees.find((t) => t.name === 'White');
  assert.deepEqual([rd.men.rating, rd.men.slope, rd.women.rating, rd.women.slope], [71.6, 119, 77.7, 137]);
});
