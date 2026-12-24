import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { splashLines, inTurn } from '../js/splash-lines.js';

const par = { useCourseRatings: false, useCustomSelection: false, customBestCount: 8, customWindowCount: 20 };
const round = (date, score, more = {}) => ({ id: date + score, date, holes: 18, score, par: 72, ...more });
const day = (month, i) => `${month}-${String(i + 1).padStart(2, '0')}`;
const texts = (rounds, today, settings = par) => splashLines(rounds, settings, today).map((x) => x.text);

test('nothing is said without rounds, or about a single one', () => {
  assert.deepEqual(splashLines([], par, '2026-12-24'), []);
  assert.deepEqual(splashLines([round('2026-12-01', 90)], par, '2026-12-24'), []);
  assert.deepEqual(texts([round('2026-12-01', 90), round('2026-12-02', 88)], '2026-12-24'), ['Best round this year: 88', 'Best round so far: 88']);
});

test('the handicap says how far it came down this month, and only then', () => {
  const before = [92, 90, 91, 93, 90].map((s, i) => round(day('2026-11', i), s)); // 90 - 72 = 18
  const better = [...before, round('2026-12-03', 86)]; // the best 2 of 6: 14 and 18
  assert.deepEqual(splashLines(better, par, '2026-12-24').slice(0, 2), [
    { kind: 'handicap', text: 'Handicap 16.0, down 2.0 this month', until: '2026-12-31' },
    { kind: 'handicap', text: 'Handicap 16.0' },
  ]);
  assert.equal(texts(better, '2027-01-02')[0], 'Handicap 16.0', 'another month');
  assert.equal(texts(before, '2026-12-24')[0], 'Handicap 18.0', 'no change');
  assert.equal(texts([...before, round('2026-12-03', 99)], '2026-12-24')[0], 'Handicap 18.0', 'it went up');
  assert.equal(texts(before, '2026-11-24')[0], 'Handicap 18.0', 'there was none before this month');
  assert.equal(texts([71.98, 90, 91, 93, 90].map((s, i) => round(day('2026-11', i), s)), '2026-12-24')[0], 'Handicap 0.0', 'never -0.0');
});

test('the best round is the score itself, this year or ever', () => {
  const rounds = [round('2025-06-01', 79), round('2026-02-01', 90, { counted: { overPar: { score: 80 } } }), round('2026-03-01', 92)];
  const best = splashLines(rounds, par, '2026-12-24').filter((x) => x.kind === 'best');
  assert.deepEqual(best, [{ kind: 'best', text: 'Best round this year: 90', until: '2026-12-31' }, { kind: 'best', text: 'Best round so far: 79' }]);
  assert.deepEqual(splashLines(rounds, par, '2027-01-01').filter((x) => x.kind === 'best').map((x) => x.text), ['Best round so far: 79']);
});

test('a counted score about to drop out is named, with the rounds still to play', () => {
  const twenty = (good) => Array.from({ length: 20 }, (_, i) => round(day('2026-10', i), i === good ? 79 : 100 - (i > 12 ? 5 : 0)));
  const drop = (good) => splashLines(twenty(good), par, '2026-12-24').find((x) => x.kind === 'drop')?.text;
  assert.equal(drop(2), '3 rounds to go before your 79 drops out');
  assert.equal(drop(0), '1 round to go before your 79 drops out');
  assert.equal(drop(8), undefined, 'too far away');
});

test('each start gets the next kind of line', () => {
  const lines = ['handicap', 'handicap', 'best', 'drop'].map((kind, i) => ({ kind, text: kind + i }));
  const order = (last) => inTurn(lines, last).map((x) => x.text);
  assert.deepEqual(order(''), ['handicap0', 'handicap1', 'best2', 'drop3']);
  assert.deepEqual(order('handicap'), ['best2', 'drop3', 'handicap0', 'handicap1']);
  assert.deepEqual(order('drop'), ['handicap0', 'handicap1', 'best2', 'drop3']);
  assert.deepEqual(inTurn(lines.slice(0, 1), 'handicap').length, 1, 'the only one shows again');
  assert.deepEqual(inTurn([], 'best'), []);
});

/* The script in index.html itself, with stand-ins for the browser and a clock that is moved by hand. */
const script = readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function open({ kept = {}, session = {}, hash = '', today = '2026-12-24', blocked = false } = {}) {
  let now = 0;
  const timers = new Map();
  const storage = (data) => ({
    getItem(key) { if (blocked) throw new Error('blocked'); return data[key] ?? null; },
    setItem(key, value) { data[key] = value; },
  });
  const element = () => ({ hidden: true, gone: false, classList: { add() {} }, on: {}, remove() { this.gone = true; }, addEventListener(name, fn) { this.on[name] = fn; } });
  const elements = { splash: element(), splashLine: element() };
  const keys = [];
  const window = {};
  class Today extends Date { constructor() { super(today + 'T12:00:00'); } }
  vm.runInNewContext(script, {
    window, location: { hash }, document: { getElementById: (id) => elements[id] }, Date: Today,
    localStorage: storage({ 'handi.signedIn': '1', ...kept }), sessionStorage: storage(session),
    performance: { now: () => now }, requestAnimationFrame: (fn) => fn(),
    setTimeout: (fn, ms) => { const id = timers.size + 1; timers.set(id, { fn, at: now + ms }); return id; },
    clearTimeout: (id) => timers.delete(id),
    addEventListener: (name, fn) => keys.push(fn), removeEventListener: (name, fn) => keys.splice(keys.indexOf(fn), 1),
  });
  return {
    app: window.handiSplash, tap: () => elements.splash.on.click(), key: () => keys.forEach((fn) => fn()), session,
    shows: () => !elements.splash.hidden && !elements.splash.gone,
    line: () => elements.splashLine.textContent,
    wait(ms) {
      now += ms;
      for (const [id, t] of [...timers]) if (t.at <= now && timers.delete(id)) t.fn();
      for (const [id, t] of [...timers]) if (t.at <= now && timers.delete(id)) t.fn();
    },
  };
}
const lines = { 'handi.splash': JSON.stringify({ uid: 'a', lines: [{ kind: 'handicap', text: 'Handicap 14.2, down 0.8 this month', until: '2026-12-31' }, { kind: 'handicap', text: 'Handicap 14.2' }] }) };

test('it shows once in a tab, only on a plain start of somebody signed in', () => {
  const first = open();
  assert.ok(first.shows());
  assert.ok(open({ hash: '#home' }).shows());
  assert.ok(!open({ session: first.session }).shows(), 'a reload');
  assert.ok(!open({ kept: { 'handi.signedIn': null } }).shows(), 'signed out');
  assert.ok(!open({ kept: { 'handi.live': '1' } }).shows(), 'a live round');
  assert.ok(!open({ kept: { 'handi.join': '{}' } }).shows(), 'a scorecard is waiting');
  for (const hash of ['#join/ABC', '#rounds/r1', '#live', '#privacy']) assert.ok(!open({ hash }).shows(), hash);
  assert.ok(!open({ blocked: true }).shows(), 'storage blocked');
});

test('it says the first line that is still true, or nothing', () => {
  assert.equal(open({ kept: lines }).line(), 'Handicap 14.2, down 0.8 this month');
  assert.equal(open({ kept: lines, today: '2027-01-01' }).line(), 'Handicap 14.2');
  for (const value of ['not json', 'null', '{"lines":[]}', '{}']) {
    const s = open({ kept: { 'handi.splash': value } });
    assert.ok(s.shows());
    assert.equal(s.line(), '');
  }
});

test('it leaves when its time has passed and the app is ready, and always at the limit', () => {
  const quick = open();
  quick.app.ready();
  quick.wait(1100);
  assert.ok(quick.shows());
  quick.wait(100);
  quick.wait(220);
  assert.ok(!quick.shows(), 'within 1.6 s');

  const slow = open();
  slow.wait(2000);
  assert.ok(slow.shows());
  slow.app.ready();
  slow.wait(0);
  slow.wait(220);
  assert.ok(!slow.shows());

  const never = open();
  never.wait(3000);
  never.wait(220);
  assert.ok(!never.shows());

  const failed = open();
  failed.app.leave();
  failed.wait(220);
  assert.ok(!failed.shows());
});

test('a tap or a key skips it, as soon as the app is ready', () => {
  for (const by of ['tap', 'key']) {
    const s = open();
    s[by]();
    s.wait(300);
    assert.ok(s.shows(), 'not ready yet');
    s.app.ready();
    s.wait(220);
    assert.ok(!s.shows(), by);
    const later = open();
    later.app.ready();
    later.wait(300);
    later[by]();
    later.wait(220);
    assert.ok(!later.shows());
  }
});
