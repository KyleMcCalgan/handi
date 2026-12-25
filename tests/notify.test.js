import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { ROOT } from '../tools/bump-version.mjs';
import { notifyHelp, openedBy, wantsOf, isRecent, KINDS } from '../js/notify.js';
import { VAPID_KEY, NOTIFIER_URL } from '../js/notify-config.js';

const read = (file) => readFileSync(join(ROOT, file), 'utf8');
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)';

test('the panel says what this device can do', () => {
  const state = (x) => notifyHelp(x).state;
  assert.equal(state({ supported: true }), 'off');
  assert.equal(state({ supported: true, permission: 'granted' }), 'off');
  assert.equal(state({ supported: true, permission: 'granted', on: true }), 'on');
  assert.equal(state({ supported: true, permission: 'default', on: true }), 'off', 'the permission was taken away');
  assert.equal(state({ supported: true, permission: 'denied', on: true }), 'blocked');
  assert.equal(state({ ua: IPHONE }), 'install');
  assert.match(notifyHelp({ ua: IPHONE, installed: true }).note, /iOS 16\.4/);
  assert.equal(state({ ua: 'something old' }), 'none');
});

test('a device wants everything it did not turn off', () => {
  assert.ok(Object.values(wantsOf(undefined)).every((x) => x === true));
  assert.deepEqual({ ...wantsOf({ started: false }) }, { ...wantsOf({}), started: false });
  // the rules know every switch
  const allowed = read('firestore.rules').match(/hasOnly\(\[('token'[^\]]*)\]/)[1];
  for (const [key] of KINDS) assert.ok(allowed.includes(`'${key}'`), key);
});

test('only a round of the last week is news', () => {
  const now = Date.parse('2026-12-25T20:00:00Z');
  assert.ok(isRecent('2026-12-25', now) && isRecent('2026-12-18', now));
  assert.ok(!isRecent('2026-12-16', now) && !isRecent('', now));
});

test('a notification can only open a scorecard or a friend', () => {
  for (const x of ['#friends', '#friends/u1', '#friends/u1/sc-abc']) assert.equal(openedBy(x), x);
  assert.equal(openedBy('#friends/a/b/c'), '');
  assert.equal(openedBy('#scorecards/abc_1'), '#scorecards/abc_1');
  for (const x of ['', undefined, '#admin', 'https://example.com/#scorecards/a', '#scorecards/a/b', '#scorecards/']) assert.equal(openedBy(x), '');
});

test('the public key is a point on the curve, and the address is https or nothing', () => {
  const key = Buffer.from(VAPID_KEY, 'base64url');
  assert.deepEqual([key.length, key[0]], [65, 4]);
  assert.match(NOTIFIER_URL, /^$|^https:\/\/[a-z0-9.-]+\/?$/);
});

function worker(pages = []) {
  const handlers = {};
  const seen = { shown: [], opened: [], told: [] };
  const self = {
    location: new URL('https://example.com/handi/sw.js'),
    addEventListener: (name, fn) => (handlers[name] = fn),
    registration: { showNotification: async (title, options) => void seen.shown.push({ title, ...options }) },
    clients: {
      matchAll: async () => pages.map((url) => ({ url, focus: async () => {}, postMessage: (m) => seen.told.push(m) })),
      openWindow: async (url) => void seen.opened.push(url),
    },
  };
  vm.runInNewContext(read('sw.js'), { self, caches: {}, fetch, URL, Response, Set });
  const fire = async (name, event) => {
    let work;
    handlers[name]({ ...event, waitUntil: (p) => (work = p) });
    await work;
  };
  return { seen, push: (data) => fire('push', { data: { json: () => JSON.parse(data) } }), empty: () => fire('push', { data: null }), tap: (url) => fire('notificationclick', { notification: { close() {}, data: { url } } }) };
}

test('sw.js shows what the Worker sent, and something when it cannot be read', async () => {
  const w = worker();
  await w.push(JSON.stringify({ data: { title: 'Kyle invited you to a round', body: 'Royal Durban', url: '#scorecards/a', tag: 'invite-a' } }));
  assert.equal(w.seen.shown[0].title, 'Kyle invited you to a round');
  assert.equal(w.seen.shown[0].tag, 'invite-a');
  assert.equal(w.seen.shown[0].icon, 'https://example.com/handi/icons/icon-192.png');
  await w.push('not json');
  await w.empty();
  assert.deepEqual(w.seen.shown.slice(1).map((x) => x.title), ['Handi', 'Handi']);
});

test('a tap uses the page that is open, or opens one, and never leaves Handi', async () => {
  const closed = worker(['https://example.com/other/', 'https://example.com/handi/game/']);
  await closed.tap('#scorecards/a');
  await closed.tap('https://evil.example/');
  assert.deepEqual(closed.seen.opened, ['https://example.com/handi/#scorecards/a', 'https://example.com/handi/']);
  const open = worker(['https://example.com/handi/#rounds']);
  await open.tap('#scorecards/a');
  assert.equal(open.seen.told[0].open, '#scorecards/a');
  assert.equal(open.seen.opened.length, 0);
});

test('nothing secret is in the repository’s notification files', () => {
  for (const f of ['notifier/wrangler.jsonc', 'notifier/src/index.js', 'notifier/src/google.js', 'js/notify-config.js']) assert.doesNotMatch(read(f), /BEGIN PRIVATE KEY|private_key_id/);
});
