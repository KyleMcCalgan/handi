import test from 'node:test';
import assert from 'node:assert/strict';
import { momentFor, spokenMoment, layerHTML, createBadgeMoment } from '../js/badges-moment.js';

/** A result of evaluate(), from all counts and what round 'r' earned: [id, grade, n]. */
const result = (counts, items = []) => ({ counts, byRound: new Map(items.length ? [['r', items.map(([id, grade, n = 1]) => ({ id, grade, n, detail: '' }))]] : []) });
const brief = (m) => m && [m.best, ...m.beside].map((x) => `${x.id} ${x.grade} ${x.kind} ${x.count}${x.ring ? ` ring ${x.ring}` : ''}`);
const run = (now, then, items) => brief(momentFor(result(now, items), result(then), 'r'));

test('new, upgrade and again', () => {
  assert.deepEqual(run({ greens: [1, 0, 0, 0] }, {}, [['greens', 1]]), ['greens 1 new 1']);
  assert.deepEqual(run({ greens: [4, 1, 0, 0] }, { greens: [4, 0, 0, 0] }, [['greens', 2]]), ['greens 2 upgrade 1']);
  assert.deepEqual(run({ greens: [4, 3, 0, 0] }, { greens: [4, 2, 0, 0] }, [['greens', 2]]), ['greens 2 again 3']);
  // a grade below the best, never earned before, is not an upgrade
  assert.deepEqual(run({ greens: [0, 1, 2, 0] }, { greens: [0, 0, 2, 0] }, [['greens', 2]]), ['greens 2 again 1']);
});

test('a full ring, only on the grade the badge wears', () => {
  assert.deepEqual(run({ birdie: [50, 0, 0, 0] }, { birdie: [49, 0, 0, 0] }, [['birdie', 1]]), ['birdie 1 ring 50 ring 50']);
  assert.deepEqual(run({ greens: [1, 5, 0, 0] }, { greens: [1, 4, 0, 0] }, [['greens', 2]]), ['greens 2 ring 5 ring 5']);
  assert.equal(run({ greens: [5, 1, 0, 0] }, { greens: [4, 1, 0, 0] }, [['greens', 1]]), null, 'a Common repeat under a Rare');
  assert.deepEqual(run({ greens: [0, 5, 1, 0] }, { greens: [0, 4, 1, 0] }, [['greens', 2]]), ['greens 2 again 5']);
  assert.deepEqual(run({ game: [200, 0, 0, 0] }, { game: [199, 0, 0, 0] }, [['game', 1]]), ['game 1 ring 200 ring 200']);
});

test('badges that count every one can pass a ring by more than one', () => {
  assert.deepEqual(run({ birdie: [12, 0, 0, 0] }, { birdie: [8, 0, 0, 0] }, [['birdie', 1, 4]]), ['birdie 1 ring 12 ring 10']);
  assert.deepEqual(run({ birdie: [26, 0, 0, 0] }, { birdie: [4, 0, 0, 0] }, [['birdie', 1, 22]]), ['birdie 1 ring 26 ring 25']);
  assert.equal(run({ birdie: [14, 0, 0, 0] }, { birdie: [11, 0, 0, 0] }, [['birdie', 1, 3]]), null);
  // already on the ring before: it was celebrated then
  assert.equal(run({ birdie: [11, 0, 0, 0] }, { birdie: [10, 0, 0, 0] }, [['birdie', 1]]), null);
});

test('new and upgrades first, then rings, then repeats; harder first, then the plan’s order', () => {
  const now = { barrier: [1, 0, 0, 0], full: [0, 0, 0, 3], greens: [0, 5, 0, 0], eagle: [0, 0, 1, 0], pars: [9, 2, 0, 0], keeper: [0, 0, 4, 0] };
  const then = { full: [0, 0, 0, 2], greens: [0, 4, 0, 0], pars: [9, 1, 0, 0], keeper: [0, 0, 3, 0] };
  const items = [['full', 4], ['eagle', 3], ['keeper', 3], ['greens', 2], ['pars', 2], ['barrier', 1]];
  const m = momentFor(result(now, items), result(then), 'r');
  assert.deepEqual(brief(m), ['eagle 3 new 1', 'barrier 1 new 1', 'greens 2 ring 5 ring 5', 'full 4 again 3']);
  assert.equal(m.more, 2);
});

test('Common repeats are not shown and not counted', () => {
  const now = { birdie: [13, 0, 0, 0], game: [7, 0, 0, 0], eagle: [0, 0, 2, 0] };
  const then = { birdie: [12, 0, 0, 0], game: [6, 0, 0, 0], eagle: [0, 0, 1, 0] };
  const m = momentFor(result(now, [['eagle', 3], ['birdie', 1], ['game', 1]]), result(then), 'r');
  assert.deepEqual([brief(m), m.more], [['eagle 3 again 2'], 0]);
});

test('nothing to show', () => {
  assert.equal(momentFor(result({}), result({}), 'r'), null);
  assert.equal(momentFor(result({ birdie: [2, 0, 0, 0] }, [['birdie', 1]]), result({ birdie: [1, 0, 0, 0] }), 'r'), null);
  assert.equal(momentFor(result({ birdie: [1, 0, 0, 0] }, [['birdie', 1]]), result({}), 'other'), null);
  assert.equal(momentFor(result({}, [['future', 1]]), result({}), 'r'), null);
});

test('Golf Bug moves from an earlier round to this one', () => {
  // the month's badge was on an earlier round as Common; now this round has it as Rare
  assert.deepEqual(run({ bug: [0, 1, 0, 0] }, { bug: [1, 0, 0, 0] }, [['bug', 2]]), ['bug 2 upgrade 1']);
  assert.deepEqual(run({ bug: [2, 3, 0, 0] }, { bug: [3, 2, 0, 0] }, [['bug', 2]]), ['bug 2 again 3']);
});

test('what is read out', () => {
  const m = { best: { id: 'greens', grade: 3, count: 1, kind: 'upgrade', ring: 0 }, beside: [{ id: 'birdie', grade: 1, count: 50, kind: 'ring', ring: 50 }], more: 2 };
  assert.equal(spokenMoment(m), 'Greens is now Epic. Also Birdie, Common. And 2 more.');
  assert.equal(spokenMoment({ best: m.beside[0], beside: [], more: 0 }), 'Birdie, 50 times.');
  assert.equal(spokenMoment({ best: { ...m.best, kind: 'new' }, beside: [], more: 0 }), 'New badge: Greens, Epic.');
  assert.equal(spokenMoment({ best: { ...m.best, kind: 'again', count: 4 }, beside: [], more: 0 }), 'Greens, Epic again, 4 times now.');
});

test('the layer links to the round and says how many it has', () => {
  const m = { best: { id: 'greens', grade: 3, count: 1, kind: 'new', ring: 0 }, beside: [], more: 0 };
  const html = layerHTML(m, { id: 'a"b', total: 9 });
  assert.match(html, /role="dialog" aria-modal="true" aria-label="Badges"/);
  assert.match(html, /href="#rounds\/a%22b">All 9 badges<\/a><button type="button" class="btn bm-done">Done<\/button>/);
  assert.match(layerHTML(m, { id: 'r', total: 1 }), />See the round</);
});

/* The life of the moment, as far as it goes without a document: when it gets to host.after. */
const today = () => new Date().toISOString().slice(0, 10);
function life(rounds = []) {
  const queued = [];
  const state = { rounds, asked: 0 };
  const moment = createBadgeMoment({ rounds: () => state.rounds, resultWith: () => (state.asked++, result({})), after: (fn) => queued.push(fn) });
  return { moment, state, queued };
}

test('only a new, recent round waits for the handicap celebration', () => {
  const { moment, state, queued } = life([{ id: 'old', date: today() }]);
  moment.adding('old');
  moment.check();
  moment.adding('r');
  moment.check();
  assert.equal(queued.length, 0, 'an edit, and a round not there yet');
  state.rounds = [...state.rounds, { id: 'r', date: today() }];
  moment.check();
  moment.check();
  assert.equal(queued.length, 1);
  moment.adding('past');
  state.rounds = [...state.rounds, { id: 'past', date: '2001-01-01' }];
  moment.check();
  assert.equal(queued.length, 1);
});

test('a round that takes too long, or a sign-out, plays nothing', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-25T10:00:00Z') });
  const late = life();
  late.moment.adding('r');
  t.mock.timers.tick(10001);
  late.state.rounds = [{ id: 'r', date: today() }];
  late.moment.check();
  assert.equal(late.queued.length, 0);

  const out = life();
  out.moment.adding('r');
  out.state.rounds = [{ id: 'r', date: today() }];
  out.moment.check();
  out.moment.reset();
  out.queued[0]();
  assert.equal(out.state.asked, 0);
});

test('errors never reach the page', (t) => {
  t.mock.method(console, 'warn', () => {});
  const broken = createBadgeMoment({ rounds: () => { throw new Error('no'); }, after: () => {} });
  broken.adding('r');
  broken.check();
  const { moment, state, queued } = life();
  moment.adding('r');
  state.rounds = [{ id: 'r', date: today() }];
  moment.check();
  queued[0](); // there is no document here
  assert.equal(console.warn.mock.callCount(), 2);
});

/** Just enough of a document for the layer. `dialog`: a window is open. */
function screen(t, { dialog = false, still = false } = {}) {
  const layers = [];
  const listeners = new Set();
  const element = () => {
    const parts = new Map();
    const part = () => ({ textContent: '', focus() {} });
    const el = {
      className: '',
      innerHTML: '',
      classList: { add: (c) => (el.className += ` ${c}`) },
      querySelector: (q) => (parts.has(q) || parts.set(q, part()), parts.get(q)),
      addEventListener: (type, fn) => (el.click = fn),
      contains: () => false,
      remove: () => layers.splice(layers.indexOf(el), 1),
    };
    return el;
  };
  globalThis.window = { matchMedia: () => ({ matches: still }) };
  globalThis.document = {
    activeElement: null,
    body: { append: (el) => layers.push(el) },
    createElement: element,
    querySelector: () => (dialog ? {} : null),
    addEventListener: (type, fn) => listeners.add(fn),
    removeEventListener: (type, fn) => listeners.delete(fn),
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
  });
  return { layers, listeners };
}

/** A moment whose every new round is a first Eagle. */
function eagles() {
  const state = { rounds: [] };
  const moment = createBadgeMoment({
    rounds: () => state.rounds,
    resultWith: (rounds) => ({
      counts: rounds.length ? { eagle: [0, 0, rounds.length, 0] } : {},
      byRound: new Map(rounds.map((r) => [r.id, [{ id: 'eagle', grade: 3, n: 1, detail: '' }]])),
    }),
    after: (fn) => fn(),
  });
  const save = (id) => {
    moment.adding(id);
    state.rounds = [...state.rounds, { id, date: today() }];
    moment.check();
  };
  return { moment, save };
}

test('the layer: one at a time, closed by itself, by a later tap or by Escape', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.parse('2026-12-25T10:00:00Z') });
  const { layers, listeners } = screen(t);
  const { save } = eagles();
  save('a');
  assert.equal(layers.length, 1);
  assert.equal(layers[0].className, 'bm-layer g3');
  save('b');
  t.mock.timers.tick(200);
  assert.equal(layers.length, 1, 'the second takes the place of the first');
  assert.equal(listeners.size, 1);
  assert.match(layers[0].innerHTML, /#rounds\/b/);
  let kept = false;
  layers[0].click({ preventDefault: () => (kept = true) });
  assert.ok(kept, 'a tap this soon does nothing');
  assert.equal(listeners.size, 1);
  t.mock.timers.tick(200);
  layers[0].click({ preventDefault: () => assert.fail() });
  t.mock.timers.tick(200);
  assert.deepEqual([layers.length, listeners.size], [0, 0]);

  save('c');
  [...listeners][0]({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
  t.mock.timers.tick(200);
  assert.equal(layers.length, 0);

  save('d');
  t.mock.timers.tick(60000);
  t.mock.timers.tick(200);
  assert.equal(layers.length, 0);
});

test('not over an open window; reduced motion stands still', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.parse('2026-12-25T10:00:00Z') });
  const busy = screen(t, { dialog: true });
  eagles().save('a');
  assert.equal(busy.layers.length, 0);
  const calm = screen(t, { still: true });
  const { moment, save } = eagles();
  save('a');
  assert.equal(calm.layers[0].className, 'bm-layer g3 still');
  moment.reset();
  t.mock.timers.tick(1);
  assert.equal(calm.layers.length, 0);
});

test('a badge the new round completes on another round of its date is shown, and no badge twice', () => {
  const item = (id, grade) => ({ id, grade, n: 1, detail: '' });
  const after = { counts: { greens: [1, 1, 0, 0], opener: [1, 0, 0, 0] }, byRound: new Map([['r', [item('greens', 1)]], ['same', [item('opener', 1), item('greens', 2), item('detail', 1)]]]) };
  const before = { counts: { detail: [1, 0, 0, 0] }, byRound: new Map([['same', [item('detail', 1)]]]) };
  const m = momentFor(after, before, 'r', ['same']);
  assert.deepEqual(brief(m), ['greens 2 new 1', 'opener 1 new 1']);
  assert.equal(m.more, 0);
  // the new round itself earned nothing: what the day gained is still shown
  assert.deepEqual(brief(momentFor({ counts: after.counts, byRound: new Map([['same', [item('opener', 1)]]]) }, before, 'r', ['same'])), ['opener 1 new 1']);
  // other dates are not looked at
  assert.deepEqual(brief(momentFor(after, before, 'r')), ['greens 1 new 1']);
});
