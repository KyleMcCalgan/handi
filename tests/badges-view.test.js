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
  const html = friendBadgesHTML({ name: '<b>Sam "S"</b>', theirs, pins: FRIEND_PINS, mine: RESULT.counts });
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
  let click;
  const root = {
    innerHTML: '',
    firstElementChild: null,
    ownerDocument: null,
    addEventListener: (type, fn) => (click = fn),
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
  const press = (act) => click({ target: { closest: () => ({ dataset: { bp: act } }) } });
  return { view, root, state, press };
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

test('one badge: grades, next, rounds with names escaped', () => {
  const rounds = ROUNDS.map((r) => ({ ...r, course: '<i>Oak</i>' }));
  const { view, root } = page({ rounds, seen: true });
  view.show('greens');
  const html = root.innerHTML;
  assert.match(html, /<a class="link-btn back-link" href="#badges">‹ Badges<\/a>/);
  assert.match(html, /<p class="bd-next">Next: Legendary, 12 greens in regulation<\/p>/);
  assert.match(html, /Needs a score on every hole and putts on all 18 holes\./);
  assert.equal(count(html, '<li class="g'), 4);
  assert.match(html, /<li class="g4 off">/);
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
  assert.equal(count(root.innerHTML, '<li class="g'), 1);
  assert.doesNotMatch(root.innerHTML, /data-bp="pin"/);
});

test('a long list of rounds shows ten, then more', () => {
  const badge = { ...RESULT.badges.get('greens'), rounds: Array.from({ length: 23 }, (_, i) => ({ id: `x${i}`, date: '2026-01-01', grade: 1, n: 1 })) };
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
