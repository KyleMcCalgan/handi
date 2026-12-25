import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { badgeHTML, momentHTML, tierArtHTML, MOMENT, DRAWN } from '../js/badge-art.js';
import { BADGES } from '../js/badge-list.js';

const css = readFileSync(new URL('../css/badges.css', import.meta.url), 'utf8');
/** Every tag that is opened is closed, in the right order. */
function wellFormed(html) {
  const open = [];
  for (const [, end, name, self] of html.matchAll(/<(\/?)([a-zA-Z]+)[^<>]*?(\/?)>/g)) {
    if (self) continue;
    if (end) assert.equal(open.pop(), name, html.slice(0, 200));
    else open.push(name);
  }
  assert.deepEqual(open, []);
}
const gradesOf = (b) => [0, ...b.at.map((n, i) => (n === null ? 0 : i + 1)).filter(Boolean)];

test('every badge has a picture of its own, in every grade it has', () => {
  assert.deepEqual(DRAWN, BADGES.map((b) => b.id));
  const seen = new Set();
  for (const b of BADGES) {
    for (const grade of gradesOf(b)) {
      const html = badgeHTML(b.id, { grade, count: 3, ring: true });
      wellFormed(html);
      assert.doesNotMatch(html, /undefined|NaN|~|null|<text|filter/, `${b.id} ${grade}`);
      assert.match(html, new RegExp(`class="bdg g${grade} m ringed"`));
    }
    seen.add(badgeHTML(b.id, { grade: 1 }).replace(/aria-label="[^"]*"/, ''));
  }
  assert.equal(seen.size, BADGES.length);
});

test('ids are unique, also for the same badge twice', () => {
  const html = [3, 3, 4, 4, 2, 2].map((grade) => badgeHTML('greens', { grade })).join('');
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, used] of html.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(used));
});

test('what is read out, the plate and the ring', () => {
  assert.match(badgeHTML('greens', { grade: 3, count: 3 }), /^<span class="bdg g3 m" role="img" aria-label="Greens, Epic, 3 times">/);
  assert.match(badgeHTML('greens', {}), /aria-label="Greens, not earned yet"/);
  assert.match(badgeHTML('greens', { grade: 1, quiet: true }), /^<span class="bdg g1 m" aria-hidden="true">/);
  assert.doesNotMatch(badgeHTML('greens', { grade: 1, count: 1 }), /bdg-n/);
  assert.doesNotMatch(badgeHTML('greens', { grade: 1, count: 9, plate: false }), /bdg-n/);
  for (const [count, look] of [[2, ''], [12, 'silver'], [57, 'gold'], [340, 'black']]) assert.match(badgeHTML('birdie', { grade: 1, count }), new RegExp(`<b class="bdg-n ${look}">×${count}</b>`));
  assert.match(badgeHTML('birdie', { grade: 1, count: 3, ring: true }), /stroke-dasharray="60 100"/);
  assert.match(badgeHTML('birdie', { grade: 1, count: 50, ring: true }), /bdg-ring full/);
  assert.doesNotMatch(badgeHTML('birdie', { ring: true }), /bdg-ring/);
  assert.doesNotMatch(badgeHTML('birdie', { grade: 4, count: 3, ring: true, size: 's' }), /bdg-track|bdg-glint|ringed/);
  assert.equal(badgeHTML('future', { grade: 1 }), '');
});

test('the moment: words, what stands beside, and nothing that moves when still', () => {
  const item = (id, grade, kind = 'new', count = 1, ring = 0) => ({ id, grade, count, kind, ring });
  for (const grade of [1, 2, 3, 4]) {
    assert.ok(MOMENT[grade].sound < MOMENT[grade].closes);
    const html = momentHTML({ best: item('greens', grade), beside: [item('ace', 4), item('snowman', 1)], more: 6 });
    wellFormed(html);
    assert.match(html, /New badge/);
    assert.match(html, /and 6 more/);
    assert.match(html, />Snowman</);
    assert.doesNotMatch(html, /undefined|NaN/);
    assert.doesNotMatch(momentHTML({ best: item('greens', grade), beside: [], more: 0, still: true }), /bm-bits|bm-wave|bm-comet|bm-dust|bm-back|bm-more|bm-side/);
  }
  assert.match(momentHTML({ best: item('greens', 3, 'upgrade'), beside: [], more: 0 }), /Now Epic/);
  assert.match(momentHTML({ best: item('birdie', 1, 'ring', 52, 50), beside: [], more: 0 }), /Birdie, 50 times<.*bdg-ring full/s);
  assert.match(momentHTML({ best: item('ace', 4, 'again', 4), beside: [], more: 0 }), /Again, 4 times now/);
  assert.equal(momentHTML({ best: item('future', 1), beside: [], more: 0 }), '');
});

test('the art of a tier’s card: each grade its own, and nothing round a locked one', () => {
  for (const grade of [1, 2, 3, 4]) {
    const html = tierArtHTML('greens', { grade, count: 3 });
    wellFormed(html);
    assert.doesNotMatch(html, /<div|undefined|NaN/, 'it stands inside a button');
    const locked = tierArtHTML('greens', { grade, locked: true });
    wellFormed(locked);
    assert.match(locked, /bd-lock/);
    assert.doesNotMatch(locked, /bd-rays|bd-beams|bd-halo|bd-stars|bd-gleam|bm-bits|bdg-n/);
  }
  assert.match(tierArtHTML('greens', { grade: 2, count: 3 }), /bd-gleam/);
  assert.match(tierArtHTML('greens', { grade: 3, count: 3 }), /bd-rays.*bm-bits/s);
  assert.match(tierArtHTML('greens', { grade: 4, count: 3 }), /bd-beams.*bd-halo.*bd-stars/s);
  assert.equal(tierArtHTML('future', { grade: 1 }), '');
});

test('every picture has a movement of its own, and a badge at rest carries none', () => {
  for (const b of BADGES) {
    for (const grade of gradesOf(b)) {
      for (const more of [{}, { size: 's' }, { size: 'l', ring: true, count: 9 }, { size: 'xl' }]) {
        assert.doesNotMatch(badgeHTML(b.id, { grade, ...more }), /class="pm|--[a-z]:/, `${b.id} ${grade}`);
      }
    }
    const top = gradesOf(b).at(-1);
    const moving = badgeHTML(b.id, { grade: top, size: 'xl', moves: true });
    wellFormed(moving);
    assert.match(moving, /<g class="pm pm-[a-z]+" style="[^"]*">/, `${b.id} moves`);
    assert.equal(moving.replace(/<g class="pm [^>]*>/g, '<g>').replace(/ba[0-9a-z]+/g, ''), badgeHTML(b.id, { grade: top, size: 'xl' }).replace(/ba[0-9a-z]+/g, ''), 'at rest it is the same drawing');
    for (const [, kind] of moving.matchAll(/class="pm pm-([a-z]+)"/g)) {
      assert.ok(css.includes(`.bd-slide.play .pm-${kind},`) && css.includes(`@keyframes pm-${kind} {`), kind);
    }
    assert.doesNotMatch(badgeHTML(b.id, { size: 'xl', moves: true }), /class="pm/, 'not earned: still');
    assert.doesNotMatch(tierArtHTML(b.id, { grade: top, locked: true }), /class="pm/, 'locked: still');
  }
});

test('every class has a look, and only transform and opacity move', () => {
  const tiers = BADGES.flatMap((b) => gradesOf(b).slice(1).flatMap((grade) => [tierArtHTML(b.id, { grade, count: 60 }), tierArtHTML(b.id, { grade, locked: true })])).join('');
  const html = tiers + BADGES.flatMap((b) => gradesOf(b).map((grade) => badgeHTML(b.id, { grade, count: 60, ring: true }))).join('') + [1, 2, 3, 4].map((grade) => momentHTML({ best: { id: 'ace', grade, count: 5, kind: 'ring', ring: 5 }, beside: [{ id: 'ace', grade: 4, count: 1, kind: 'new' }], more: 2 })).join('');
  const plain = new Set(['g0', 'm', 'ringed', 'k0', 'is-ring', 'full', 'bm-text']);
  for (const [, names] of html.matchAll(/class="([^"]*)"/g)) for (const name of names.split(' ').filter(Boolean)) assert.ok(plain.has(name) || css.includes(`.${name}`), name);
  for (const [, body] of css.matchAll(/@keyframes [\w-]+ \{(.*?)\n\}/gs)) for (const [, what] of body.matchAll(/^\s+([\w-]+):/gm)) assert.match(what, /^(transform|opacity)$/);
});
