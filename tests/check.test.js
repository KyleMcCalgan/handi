// Which checks a change needs (tools/check.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTS, partsFor, realChanges } from '../tools/check.mjs';

test('a change runs the checks it needs and no others', () => {
  assert.deepEqual(partsFor(['docs/ideas.md', 'js/game/water.js']), []);
  assert.deepEqual(partsFor(['js/help.js']), ['app', 'layout']);
  assert.deepEqual(partsFor(['js/friends.js']), ['app', 'layout', 'friends']);
  assert.deepEqual(partsFor(['js/playing-share.js']), ['app', 'friends']);
  assert.deepEqual(partsFor(['js/join-view.js']), ['app', 'joining']);
  assert.deepEqual(partsFor(['js/social.js', 'firestore.rules']), ['rules', 'notify', 'data', 'app', 'joining', 'offline', 'tabs']);
  assert.ok(partsFor(['js/something-new.js']).includes('app'));
  assert.ok(Object.keys(PARTS).every((p) => /^[a-z]+$/.test(p)));
});

test('a new version stamp is not a change', () => {
  const diff = (file, ...lines) => [`diff --git a/${file} b/${file}`, `--- a/${file}`, `+++ b/${file}`, '@@ -1 +1 @@', ...lines].join('\n');
  const all = [
    diff('js/home.js', "-import { x } from './x.js?v=20260101-1';", "+import { x } from './x.js?v=20260101-2';"),
    diff('sw.js', "-const VERSION = '20260101-1';", "+const VERSION = '20260101-2';"),
    diff('js/live.js', '-const a = 1;', '+const a = 2;'),
  ].join('\n');
  assert.deepEqual(realChanges(all), ['js/live.js']);
});
