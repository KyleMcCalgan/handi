import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// The database of js/social.js is Firebase: in its place, one that records what friends are sent.
const stub = 'export const createGameBackend = (...a) => globalThis.__game(...a);';
const hook = `export const resolve = (s, c, next) => (s.startsWith('./game-firebase.js') ? { url: 'data:text/javascript,${encodeURIComponent(stub)}', shortCircuit: true } : next(s, c));`;
register('data:text/javascript,' + encodeURIComponent(hook));
const social = await import('../js/social.js');

const sent = [];
globalThis.__game = (user) => ({
  uid: user.uid,
  loadProfile: async () => ({ name: 'Ann', code: null }),
  watchLifetime: (next) => (next(null), () => {}),
  watchFriends: (next) => (next([]), () => {}),
  publishShared: async (data) => void sent.push(data),
  publishSharedRounds: async () => {},
});
const tick = async (ms) => {
  mock.timers.tick(ms);
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
};
const publishing = async (badges) => {
  sent.length = 0;
  social.startSocial({ uid: 'u1' });
  social.updateRounds({ rounds: [], handicap: 12, mode: 'overPar', detailedRounds: () => [], badges });
  await tick(0);
  await tick(2000);
};

test('what friends see of you waits for your badges, and is sent once they are known', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  try {
    let known = false;
    await publishing(() => (known ? { badges: 'ace 0 0 0 1', pins: ['ace'] } : null));
    assert.equal(sent.length, 0);
    await tick(5000);
    assert.equal(sent.length, 0);
    known = true;
    social.updateRounds({ rounds: [], handicap: 12, mode: 'overPar', detailedRounds: () => [], badges: () => ({ badges: 'ace 0 0 0 1', pins: ['ace'] }) });
    await tick(2000);
    assert.deepEqual([sent.length, sent[0].badges, sent[0].pins], [1, 'ace 0 0 0 1', ['ace']]);
    social.stopSocial();

    // never known: after 15 seconds it goes with the best there is, or without the two
    await publishing((late) => (late ? { badges: 'ace 0 0 0 1', pins: [] } : null));
    await tick(14000);
    assert.equal(sent.length, 0);
    await tick(1500);
    assert.deepEqual([sent.length, sent[0].badges, 'pins' in sent[0]], [1, 'ace 0 0 0 1', false]);
    social.stopSocial();

    await publishing(() => null);
    await tick(16000);
    assert.deepEqual([sent.length, 'badges' in sent[0], sent[0].handicap], [1, false, 12]);
    social.stopSocial();
  } finally {
    mock.timers.reset();
  }
});

test('badges that cannot be worked out are never sent as none: the summary stays as friends have it', async (t) => {
  t.mock.method(console, 'warn', () => {});
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  try {
    for (const badges of [() => false, () => { throw new Error('no'); }]) {
      await publishing(badges);
      await tick(20000);
      assert.equal(sent.length, 0);
      social.stopSocial();
    }
  } finally {
    mock.timers.reset();
  }
});
