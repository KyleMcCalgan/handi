import test from 'node:test';
import assert from 'node:assert/strict';
import { roundBadgesHTML, friendBadgesHTML, pinsHTML, createBadgesPage } from '../js/badges-view.js';
import { BADGES, decodeCounts } from '../js/badge-list.js';
import { RESULT, ROUNDS, FRIEND_BADGES, FRIEND_PINS } from './badges-sample.js';

const count = (html, what) => html.split(what).length - 1;
const theirs = decodeCounts(FRIEND_BADGES);

test('what a round earned: name, grade, detail, one link each', () => {
  const html = roundBadgesHTML(RESULT.byRound.get('sc-3'));
  assert.match(html, /<section class="panel rb"><h2>Earned in this round<\/h2><ul class="rb-list">/);
  assert.equal(count(html, '<li>'), 10);
  assert.match(html, /href="#badges\/birdie" aria-label="Birdie, Common, 2 times in this round, holes 2 and 8"/);
  assert.match(html, /<strong>Eagle<\/strong><span class="rb-grade g3">Epic<\/span><span class="hint">hole 12<\/span>/);
  assert.doesNotMatch(html.match(/<a href="#badges\/full".*?<\/a>/s)[0], /class="hint"/, 'no detail, no line for it');
});

test('nothing earned, and badges nobody knows, give nothing', () => {
  assert.equal(roundBadgesHTML([]), '');
  assert.equal(roundBadgesHTML(undefined), '');
  assert.equal(roundBadgesHTML([{ id: 'future', grade: 2, n: 1, detail: '' }]), '');
  assert.match(roundBadgesHTML([{ id: 'greens', grade: 1, n: 1, detail: '<img src=x>' }]), /&lt;img src=x&gt;/);
});

test('a friend’s badges: hardest first, with yours beside, and the name escaped', () => {
  const html = friendBadgesHTML({ name: '<b>Sam "S"</b>', theirs, pins: FRIEND_PINS, mine: RESULT.counts, all: true });
  assert.doesNotMatch(html, /<b>Sam/);
  assert.match(html, /&lt;b&gt;Sam &quot;S&quot;&lt;\/b&gt; has 6 badges\./);
  const names = [...html.matchAll(/<strong>(.*?)<\/strong>/g)].map((m) => m[1]);
  assert.equal(names[0], 'Ace');
  assert.equal(names.length, 6);
  assert.match(html, /You: not yet/);
  assert.match(html, /<strong>Greens<\/strong><span>Epic<span class="sr-only">, 3 times<\/span><\/span><\/div><span class="fb-mine">You: Epic ×3<\/span>/);
  assert.doesNotMatch(html, /Full Handi/, 'only yours is not listed');
  assert.match(html, /<p><span class="pins"/);
  assert.doesNotMatch(friendBadgesHTML({ name: 'Sam', theirs, pins: [], mine: {} }), /class="pins"/, 'none picked');
});

test('a friend’s badges: only a few until the rest are asked for', () => {
  const few = friendBadgesHTML({ name: 'Sam', theirs });
  assert.equal([...few.matchAll(/<li>/g)].length, 3);
  assert.match(few, /has 6 badges\./);
  assert.match(few, /aria-expanded="false">Show all 6 badges</);
  const all = friendBadgesHTML({ name: 'Sam', theirs, all: true });
  assert.equal([...all.matchAll(/<li>/g)].length, 6);
  assert.match(all, /aria-expanded="true">Show fewer badges</);
  assert.doesNotMatch(friendBadgesHTML({ name: 'Sam', theirs: { ace: [0, 0, 0, 1] } }), /more-badges/);
});

test('a friend without badges, or with ones from a newer version only', () => {
  assert.equal(friendBadgesHTML({ name: 'Sam', theirs: {}, pins: [], mine: {} }), '');
  assert.equal(friendBadgesHTML({ name: 'Sam', theirs: { future: [1, 0, 0, 0] } }), '');
  assert.equal(friendBadgesHTML(), '');
  assert.match(friendBadgesHTML({ name: 'Sam', theirs: { ace: [0, 0, 0, 1] }, pins: ['future'] }), /has 1 badge\./);
});

test('pins: the picked ones, or the hardest three, never more, nothing unknown', () => {
  assert.equal(pinsHTML([], {}), '');
  assert.equal(pinsHTML(['ace'], undefined), '');
  const picked = pinsHTML(['snowman', 'future', 'albatross'], theirs);
  assert.match(picked, /^<span class="pins" role="group" aria-label="Badges">/);
  assert.equal(count(picked, 'class="bdg '), 1);
  assert.equal(count(pinsHTML([], theirs), 'class="bdg '), 3);
  const quiet = pinsHTML([], theirs, { quiet: true });
  assert.match(quiet, /^<span class="pins" aria-hidden="true">/);
  assert.doesNotMatch(quiet, /aria-label/);
});

/* The page, with just enough of an element to draw on. */
function page(over = {}) {
  const state = { pins: [], seen: false, loaded: true, rounds: ROUNDS, result: RESULT, marked: 0, toasts: [], ...over };
  const on = {};
  const root = {
    innerHTML: '',
    firstElementChild: null,
    ownerDocument: null,
    addEventListener: (type, fn) => (on[type] ||= fn),
    querySelector: () => null,
    querySelectorAll: () => [],
    contains: () => false,
  };
  const view = createBadgesPage(root, {
    result: () => state.result,
    rounds: () => state.rounds,
    pins: () => state.pins,
    setPins: (ids) => (state.pins = ids),
    seen: () => state.seen,
    markSeen: () => ((state.seen = true), state.marked++),
    loaded: () => state.loaded,
    dateShort: (d) => `on ${d}`,
    toast: (t) => state.toasts.push(t),
  });
  const press = (act, grade) => on.click({ target: { closest: () => ({ dataset: { bp: act, grade } }) } });
  const key = (name, more = {}) => on.keydown({ key: name, preventDefault: () => (state.stopped = name), target: { closest: (s) => (s === '.bd-tiers' ? {} : null) }, ...more });
  return { view, root, state, press, key };
}
const NONE = { badges: new Map(), counts: {}, byRound: new Map() };

test('the page shows all the badges in five groups, each link named once', () => {
  const { view, root } = page({ seen: true });
  view.show();
  const html = root.innerHTML;
  assert.equal(count(html, 'class="bp-badge'), BADGES.length);
  assert.equal(count(html, 'class="panel bp-group"'), 5);
  assert.match(html, /<h2>Scoring <span>4 of 8<\/span><\/h2>/);
  assert.match(html, /14 of 56 badges earned\./);
  assert.match(html, /href="#badges\/greens" aria-label="Greens, Epic, 3 times, Rare 11 times, Common 24 times"/);
  assert.match(html, /<strong>Greens<\/strong><span class="bp-top">9\+<\/span><span class="bp-lower">6\+ ×11 · 3\+ ×24<\/span>/);
  assert.match(html, /class="bp-badge off" href="#badges\/ace" aria-label="Ace, not earned yet\. A hole in one\. Every one counts"/);
  assert.doesNotMatch(html, /bp-first/);
});

test('the first visit says it once: the button or leaving marks it seen', () => {
  const a = page();
  a.view.show();
  assert.match(a.root.innerHTML, /<h2>Your 4 rounds earned 14 badges<\/h2>/);
  a.press('all');
  assert.equal(a.state.marked, 1);
  assert.doesNotMatch(a.root.innerHTML, /bp-first/);
  const b = page();
  b.view.show();
  b.view.leave();
  b.view.leave();
  assert.equal(b.state.marked, 1);
  const c = page({ loaded: false });
  c.view.show();
  c.view.leave();
  assert.doesNotMatch(c.root.innerHTML, /bp-first/);
  assert.equal(c.state.marked, 0, 'what was never shown is not marked');
});

test('no rounds: every badge in grey and a friendly line, no summary', () => {
  const { view, root, state } = page({ rounds: [], result: NONE });
  view.show();
  assert.equal(count(root.innerHTML, 'class="bp-badge off"'), BADGES.length);
  assert.match(root.innerHTML, /No rounds yet\./);
  assert.doesNotMatch(root.innerHTML, /bp-first|class="bp-row"/);
  view.leave();
  assert.equal(state.marked, 0);
});

/** One tier's card, by its grade. */
const slide = (html, grade) => html.match(new RegExp(`<div class="bd-slide g${grade}[ "].*?</div>`, 's'))[0];
const open = (id, over) => {
  const p = page({ seen: true, ...over });
  p.view.show(id);
  return p;
};
const openTier = (html) => Number(html.match(/class="bd-slide[^"]* on" [^>]*data-grade="(\d)"/)[1]);

test('a card for each tier the badge has, and a rail to them', () => {
  for (const b of BADGES) {
    const tiers = b.takes.filter((t) => t !== null).length;
    const html = open(b.id).root.innerHTML;
    assert.equal(count(html, 'aria-roledescription="slide"'), tiers, b.id);
    assert.equal(count(html, 'data-bp="tier"'), tiers > 1 ? tiers : 0, b.id);
    assert.equal(count(html, 'class="bd-arrow'), tiers > 1 ? 2 : 0, b.id);
    assert.doesNotMatch(html, /undefined|NaN|bd-grades/, b.id);
  }
});

test('a badge with one tier: one card, no swipe controls, no summary', () => {
  const html = open('birdie').root.innerHTML;
  assert.doesNotMatch(html, /bd-rail|bd-arrow|bd-sum|carousel|data-bp="tier"/);
  assert.match(html, /aria-label="Common, 1 of 1, unlocked"/);
  assert.match(html, /aria-label="Play the Common badge">/);
});

test('unlocked: the count, the ring, the dates, and the top one is yours', () => {
  const html = open('greens').root.innerHTML;
  const common = slide(html, 1);
  assert.match(common, /<span class="bd-state">Unlocked<b class="bd-times"><span aria-hidden="true">×24<\/span><span class="sr-only">24 times<\/span>/);
  assert.match(common, /<strong class="bd-tier">Common<\/strong><span class="bd-takes">3 greens in regulation<\/span>/);
  assert.match(common, /First on 2026-10-10 · last on 2026-12-19/);
  assert.match(common, /bdg g1 xl ringed.*bdg-track/s);
  assert.doesNotMatch(common, /Your badge|bd-lock/);
  assert.match(slide(html, 3), /<span class="bd-worn">Your badge<\/span>/);
  assert.match(slide(open('newlow').root.innerHTML, 2), />Earned |First on/);
});

test('locked: its own frame with a padlock, and what it takes, with no fanfare to draw', () => {
  const html = open('greens').root.innerHTML;
  const top = slide(html, 4);
  assert.match(top, /class="bd-slide g4 locked" role="group" aria-roledescription="slide" aria-label="Legendary, 4 of 4, locked"/);
  assert.match(top, /aria-label="Legendary badge, locked" tabindex="-1"/);
  assert.match(top, /bdg g4 xl.*class="bd-lock".*<span class="bd-state">Locked<\/span>/s);
  assert.match(top, /12 greens in regulation/);
  assert.doesNotMatch(top, /bm-bits|bd-beams|bd-halo|bd-times|bd-note|bdg-n/);
});

test('a lower tier that was passed over is not a failure', () => {
  const html = open('eagle').root.innerHTML; // one tier only, earned
  assert.doesNotMatch(html, /Not earned on its own/);
  const full = open('full').root.innerHTML;
  assert.doesNotMatch(full, /Not earned on its own/);
  const badges = new Map([...RESULT.badges, ['greens', { ...RESULT.badges.get('greens'), counts: [2, 0, 1, 0], grades: [RESULT.badges.get('greens').grades[0], null, RESULT.badges.get('greens').grades[2], null] }]]);
  const skipped = open('greens', { result: { ...RESULT, badges } }).root.innerHTML;
  const rare = slide(skipped, 2);
  assert.match(rare, /class="bd-slide g2 locked skipped"/);
  assert.match(rare, /aria-label="Rare, 2 of 4, not earned on its own"/);
  assert.match(rare, /<span class="bd-state">Not earned on its own<\/span><span class="bd-note">You already have a higher one\.<\/span>/);
  assert.doesNotMatch(rare, />Locked</);
  assert.match(slide(skipped, 4), />Locked</);
  assert.match(skipped, /2 of 4 tiers unlocked/);
});

test('it opens on your highest tier, or the first one', () => {
  assert.equal(openTier(open('greens').root.innerHTML), 3);
  assert.equal(openTier(open('birdie').root.innerHTML), 1);
  assert.equal(openTier(open('streak').root.innerHTML), 2, 'no Common of this one, nothing unlocked');
  assert.equal(openTier(open('greens', { rounds: [], result: NONE }).root.innerHTML), 1);
  for (const id of ['greens', 'streak']) {
    const html = open(id).root.innerHTML;
    assert.equal(count(html, 'tabindex="-1" aria-label') + count(html, ' tabindex="-1">'), count(html, 'class="bd-slide ') - 1, 'only the open card can be reached');
  }
});

test('the summary and the labels of the rail', () => {
  const html = open('greens').root.innerHTML;
  assert.match(html, /<p class="bd-sum">3 of 4 tiers unlocked<\/p><p class="sr-only bd-said" role="status"><\/p>/);
  assert.match(html, /role="group" aria-roledescription="carousel" aria-label="Greens tiers"/);
  assert.match(html, /data-bp="tier" data-grade="3" aria-current="true">/);
  assert.equal(count(html, 'aria-current="true"'), 1);
  assert.match(html, /<span>Epic<\/span><i class="bd-mark">.*?<\/i><span class="sr-only">, unlocked<\/span>/);
  assert.match(html, /<span>Legendary<\/span><i class="bd-mark">.*?<\/i><span class="sr-only">, locked<\/span>/);
  assert.match(html, /aria-label="Previous tier"><span/);
  assert.match(html, /aria-label="Next tier"><span/);
});

test('the tier gone to stays through a redraw, and another badge starts afresh', () => {
  const p = open('greens');
  p.press('tier', '1');
  assert.equal(openTier(p.root.innerHTML), 3, 'going to a tier draws nothing again');
  p.state.pins = ['greens'];
  p.view.render();
  assert.equal(openTier(p.root.innerHTML), 1);
  p.press('next');
  p.key('ArrowRight');
  assert.equal(p.state.stopped, 'ArrowRight');
  p.key('ArrowLeft', { altKey: true });
  p.state.pins = [];
  p.view.render();
  assert.equal(openTier(p.root.innerHTML), 3);
  assert.match(p.root.innerHTML, /data-bp="next" aria-label="Next tier"|class="bd-arrow next"/);
  p.press('prev');
  p.view.show('pars');
  assert.equal(openTier(p.root.innerHTML), 3);
  p.view.show('greens');
  assert.equal(openTier(p.root.innerHTML), 3);
});

test('a badge is pressed, and a locked one, with nowhere to play', () => {
  const p = open('greens');
  p.press('press', '3');
  p.press('press', '4');
  p.press('press', '4');
  p.view.leave();
  p.view.reset();
  assert.equal(p.root.innerHTML, '');
});

test('one badge: tiers, next, rounds with names escaped', () => {
  const rounds = ROUNDS.map((r) => ({ ...r, course: '<i>Oak</i>' }));
  const { view, root } = page({ rounds, seen: true });
  view.show('greens');
  const html = root.innerHTML;
  assert.match(html, /<a class="link-btn back-link" href="#badges">‹ Badges<\/a>/);
  assert.match(html, /<p class="bd-next">Next: Legendary, 12 greens in regulation<\/p>/);
  assert.match(html, /Needs a score on every hole and putts on all 18 holes\./);
  assert.match(html, /First on 2026-10-10 · last on 2026-12-19/);
  assert.match(html, /href="#rounds\/sc-3"><span>&lt;i&gt;Oak&lt;\/i&gt;<\/span>/);
  assert.doesNotMatch(html, /Show more|<i>Oak/);
  view.show('nothing-like-it');
  assert.match(root.innerHTML, /class="bp"/, 'an unknown badge shows the page');
});

test('an unearned badge: what it takes, no button, no rounds', () => {
  const { view, root } = page({ seen: true });
  view.show('hole');
  view.show('ace');
  assert.match(root.innerHTML, /Next: Legendary, a hole in one\. Every one counts/);
  assert.match(root.innerHTML, /No round has earned it yet\./);
  assert.equal(count(root.innerHTML, 'aria-roledescription="slide"'), 1);
  assert.doesNotMatch(root.innerHTML, /data-bp="pin"/);
});

test('a long list of rounds shows ten, then more', () => {
  const badge = { ...RESULT.badges.get('greens'), rounds: Array.from({ length: 23 }, (_, i) => ({ id: `x${i}`, date: '2026-01-01', grade: 3, n: 1 })) };
  const result = { ...RESULT, badges: new Map([...RESULT.badges, ['greens', badge]]) };
  const { view, root, press } = page({ result, seen: true });
  view.show('greens');
  assert.equal(count(root.innerHTML, 'href="#rounds/'), 10);
  press('more');
  assert.equal(count(root.innerHTML, 'href="#rounds/'), 20);
  press('more');
  assert.equal(count(root.innerHTML, 'href="#rounds/'), 23);
  assert.doesNotMatch(root.innerHTML, /Show more/);
});

test('the rounds are those of the open tier only', () => {
  const p = open('greens');
  assert.match(p.root.innerHTML, /<h2>Epic rounds<\/h2>/);
  assert.equal(count(p.root.innerHTML, 'href="#rounds/'), 1);
  assert.match(p.root.innerHTML, /href="#rounds\/sc-3"/);
  for (const [grade, title, id] of [['2', 'Rare', 'r-2'], ['4', 'Legendary', '']]) {
    p.press('tier', grade);
    p.state.pins = p.state.pins.length ? [] : ['greens']; // so that the page is drawn again
    p.view.render();
    assert.match(p.root.innerHTML, new RegExp(`<h2>${title} rounds</h2>`));
    assert.equal(count(p.root.innerHTML, 'href="#rounds/'), id ? 1 : 0);
    if (id) assert.ok(p.root.innerHTML.includes(`#rounds/${id}"`));
    else assert.match(p.root.innerHTML, /No round has earned Legendary yet\./);
  }
  assert.match(open('birdie').root.innerHTML, /<h2>Rounds<\/h2>.*<b>×2<\/b>/s, 'one tier: no need to name it');
});

test('non-qualifying rounds are left out until asked for, and only offered where there are any', () => {
  const at = (id) => ({ id, date: '2026-12-20', grade: 1, n: 1 });
  const game = { ...RESULT.badges.get('game'), rounds: [at('r-4'), at('sc-3')] };
  const p = open('game', { result: { ...RESULT, badges: new Map([...RESULT.badges, ['game', game]]) } });
  assert.equal(count(p.root.innerHTML, 'href="#rounds/'), 1);
  assert.match(p.root.innerHTML, /data-bp="others" \/><span>Include non-qualifying rounds/);
  p.press('others');
  assert.equal(count(p.root.innerHTML, 'href="#rounds/'), 2);
  assert.match(p.root.innerHTML, /data-bp="others" checked/);
  p.press('others');
  assert.equal(count(p.root.innerHTML, 'href="#rounds/'), 1);
  const only = open('game', { result: { ...RESULT, badges: new Map([['game', { ...game, rounds: [at('r-4')] }]]) } });
  assert.match(only.root.innerHTML, /Only non-qualifying rounds have earned it\./);
  assert.doesNotMatch(open('greens').root.innerHTML, /data-bp="others"/);
});

test('pins: put on, take off, and no fourth one', () => {
  const { view, root, state, press } = page({ seen: true });
  view.show('greens');
  assert.match(root.innerHTML, />Show beside my name</);
  press('pin');
  assert.deepEqual(state.pins, ['greens']);
  assert.match(root.innerHTML, />Stop showing beside my name</);
  press('pin');
  assert.deepEqual(state.pins, []);
  state.pins = ['full', 'under', 'birdie'];
  view.render();
  assert.match(root.innerHTML, /aria-disabled="true"[^>]*>Show beside my name<\/button><p class="hint" id="bdWhy">You have three already\. Stop showing one first\./);
  press('pin');
  assert.deepEqual(state.pins, ['full', 'under', 'birdie']);
  assert.equal(state.toasts.at(-1), 'You have three already. Stop showing one first.');
});

test('pins cannot be changed before they have loaded', () => {
  const { view, state, press } = page({ loaded: false, pins: [] });
  view.show('greens');
  press('pin');
  assert.deepEqual(state.pins, []);
});
