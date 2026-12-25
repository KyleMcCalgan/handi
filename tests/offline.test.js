import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { newerThan } from '../js/offline.js';
import { ROOT, offlineFiles, libraries, workerBlock, WORKER_BLOCK } from '../tools/bump-version.mjs';

const read = (file) => readFileSync(join(ROOT, file), 'utf8').replaceAll('\r\n', '\n');
const source = read('sw.js');
const VERSION = source.match(/const VERSION = '([^']+)'/)[1];

/* Runs the real sw.js with stand-ins for the browser. `versions` maps a version to a pretend site. */
function startWorker({ base = 'https://example.com/handi/', version = VERSION, caches = new Map(), broken = () => null } = {}) {
  const handlers = {};
  const fetched = [];
  const state = { skipped: false, offline: false };
  const fetch = async (request) => {
    const url = typeof request === 'string' ? request : request.url;
    if (state.offline) throw new TypeError('Failed to fetch');
    fetched.push(url);
    const type = /\.js|gstatic/.test(url) ? 'text/javascript' : /\/$/.test(new URL(url).pathname) ? 'text/html' : 'text/css';
    return broken(url) || new Response(`${url} of ${version} from './x.js?v=${version}'`, { headers: { 'content-type': type } });
  };
  const store = {
    keys: async () => [...caches.keys()],
    delete: async (name) => caches.delete(name),
    open: async (name) => {
      if (!caches.has(name)) caches.set(name, new Map());
      const entries = caches.get(name);
      return { put: async (url, response) => void entries.set(url, await response.text()), match: async (url) => (entries.has(url) ? new Response(entries.get(url)) : undefined) };
    },
  };
  const self = { location: new URL('sw.js', base), addEventListener: (name, fn) => (handlers[name] = fn), skipWaiting: async () => (state.skipped = true) };
  vm.runInNewContext(source.replace(`const VERSION = '${VERSION}'`, `const VERSION = '${version}'`), { self, caches: store, fetch, URL, Response, Set, Error });
  const lifecycle = async (name) => {
    let work;
    handlers[name]({ waitUntil: (p) => (work = p) });
    await work;
  };
  const request = (url, { mode = 'cors', method = 'GET' } = {}) => {
    let work = null;
    handlers.fetch({ request: { url: new URL(url, base).href, mode, method }, respondWith: (p) => (work = p) });
    return work && work.then((r) => r.text());
  };
  return { caches, fetched, state, request, install: () => lifecycle('install'), activate: () => lifecycle('activate') };
}
const page = { mode: 'navigate' };

test('the service worker lists every site file, the Firebase files and the current version', () => {
  const stamp = read('index.html').match(/js\/app\.js\?v=([0-9-]+)/)[1];
  assert.equal(source.match(WORKER_BLOCK)[0], workerBlock(stamp), 'run `npm run bump`');
  assert.equal(libraries().length, 3);
});

test('every file the pages and the manifest point at is in the list', () => {
  const files = new Set(offlineFiles());
  const manifest = JSON.parse(read('manifest.webmanifest'));
  for (const icon of manifest.icons) assert.ok(files.has(icon.src), icon.src);
  for (const m of read('index.html').matchAll(/(?:href|src)="(?!https?:|data:|#)([^"?]+)/g)) {
    assert.ok(files.has(m[1]), m[1]);
    assert.ok(existsSync(join(ROOT, m[1])), m[1]);
  }
  assert.ok(files.has('js/firebase-config.js') && files.has('js/game/modes/daily.js'));
});

test('the manifest works from a folder and allows both orientations', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.orientation, 'any');
});

for (const base of ['https://example.com/handi/', 'http://localhost:8000/']) {
  test(`with no signal, pages, scripts and Firebase come from the device (${base})`, async () => {
    const w = startWorker({ base });
    await w.install();
    await w.activate();
    w.state.offline = true;
    assert.match(await w.request('./', page), /from/);
    assert.match(await w.request('./index.html?source=x#rounds/1', page), /from/);
    assert.match(await w.request('game/?seed=abc', page), /handi\/game|8000\/game/);
    assert.match(await w.request(`js/app.js?v=${VERSION}`), /app\.js/);
    for (const url of libraries()) assert.match(await w.request(url), /gstatic/);
  });
}

test('everything else is left alone', () => {
  const w = startWorker();
  assert.equal(w.request('https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen/channel'), null);
  assert.equal(w.request('https://identitytoolkit.googleapis.com/v1/accounts:lookup', { method: 'POST' }), null);
  assert.equal(w.request('https://example.com/another-project/', page), null);
  assert.equal(w.request('tools/gallery.html', page), null);
  assert.equal(w.request('./', { method: 'POST' }), null);
});

test('a version that is incomplete or half deployed is not kept', async () => {
  const missing = startWorker({ broken: (url) => (url.includes('charts.js') ? new Response('', { status: 404 }) : null) });
  await assert.rejects(missing.install(), /charts\.js.* answered 404/);
  const mixed = startWorker({
    broken: (url) => (url.endsWith('/handi/') ? new Response('src="js/app.js?v=20200101-1"', { headers: { 'content-type': 'text/html' } }) : null),
  });
  await assert.rejects(mixed.install(), /from version 20200101-1/);
  for (const w of [missing, mixed]) {
    assert.equal(w.caches.size, 0);
    assert.equal(w.state.skipped, false);
  }
});

test('after an update an open page keeps its own files and a new start gets the new ones', async () => {
  const caches = new Map([['another-app', new Map()]]);
  for (const version of ['1-1', '1-2', '1-3']) {
    const w = startWorker({ version, caches });
    await w.install();
    await w.activate();
    w.state.offline = true;
    assert.match(await w.request('./', page), new RegExp(`v=${version}'`), 'a start gets the newest version');
    if (version === '1-2') assert.match(await w.request('js/app.js?v=1-1'), /of 1-1/, 'a page still loading gets its own');
  }
  assert.deepEqual([...caches.keys()], ['another-app', 'handi-1-2', 'handi-1-3']);
});

test('a saved version is an update only when it is newer than the page', () => {
  assert.ok(newerThan('20261225-2', ['handi-20261225-2', 'handi-20261225-10']));
  assert.ok(newerThan('20261225-9', ['handi-20261226-1']));
  assert.ok(!newerThan('20261225-10', ['handi-20261225-9', 'handi-20261225-10', 'other-20990101-1', 'handi-x']));
  assert.ok(!newerThan('', ['handi-20261225-1']));
});

test('on localhost an edit shows at once', async () => {
  const w = startWorker({ base: 'http://localhost:8000/' });
  await w.install();
  const before = w.fetched.length;
  await w.request(`js/app.js?v=${VERSION}`);
  assert.equal(w.fetched.length, before + 1);
});
