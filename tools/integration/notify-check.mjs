// The Worker in notifier/ against the Firestore emulator: the app's own writes through the real rules, then a run of it
// with a stand-in for Cloud Messaging. See README.md in this folder.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { contextOf, run, CLAIM_MS, GIVE_UP_MS, DEVICES } from '../../notifier/src/index.js';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const env = await initializeTestEnvironment({
  projectId: 'demo-handi',
  firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'), host, port: Number(port) },
});
const as = (uid) => env.authenticatedContext(uid).firestore();
const seed = (fn) => env.withSecurityRulesDisabled((c) => fn(c.firestore()));
const at = async (path) => {
  let found;
  await seed(async (db) => (found = await getDoc(doc(db, path))));
  return found.exists() ? found.data() : null;
};

let passed = 0;
const failures = [];
let sent = [];
let reply = () => Response.json({ name: 'ok' });
let requests = 0;
/** One run, `later` ms from now. */
const work = (later = 0) => {
  requests = 0;
  return run(contextOf({ PROJECT_ID: 'demo-handi' }, {
    firestore: `http://${host}:${port}/v1`,
    token: async () => 'owner', // the emulator's word for "no rules"
    now: () => Date.now() + later,
    fetch: async (url, init) => {
      requests++;
      if (!url.startsWith('https://fcm.googleapis.com/v1/projects/demo-handi/messages:send')) return fetch(url, init);
      const { message } = JSON.parse(init.body);
      sent.push(message);
      return reply(message.token);
    },
  }));
};
const today = new Date().toISOString().slice(0, 10);
const token = (name) => name.padEnd(30, '-');
const device = (uid, name) => setDoc(doc(as(uid), 'users', uid, 'devices', name), { token: token(name), at: serverTimestamp() });
const note = (card = 's1', to = 'u2') => setDoc(doc(as('u1'), 'outbox', `${card}_${to}`), { kind: 'invite', from: 'u1', to, card, at: serverTimestamp() });
const entry = (card = 's1', extra = {}, to = 'u2') => seed((db) => setDoc(doc(db, 'users', to, 'scorecards', card), { ownerUid: 'u1', ownerName: 'Kyle', courseName: 'Royal Durban', date: today, player: 1, joined: false, ...extra }));

async function t(name, fn) {
  await env.clearFirestore();
  sent = [];
  reply = () => Response.json({ name: 'ok' });
  await seed((db) => setDoc(doc(db, 'friendships/u1_u2'), { users: ['u1', 'u2'], requestedBy: 'u1', status: 'accepted', names: {} }));
  const say = console.error;
  console.error = () => {}; // it reports what it could not send, which is what some of these are about
  try {
    await fn();
    passed++;
  } catch (e) {
    failures.push(`${name}\n      ${String(e.stack || e).split('\n').slice(0, 5).join('\n      ')}`);
  }
  console.error = say;
}

await t('nothing to do is one request', async () => {
  assert.deepEqual(await work(), []);
  assert.equal(requests, 1);
});
await t('an invite reaches every device of the friend, once', async () => {
  await entry();
  await device('u2', 'phone');
  await device('u2', 'tablet');
  await note();
  assert.deepEqual(await work(), ['sent']);
  assert.deepEqual(sent.map((m) => m.token).sort(), [token('phone'), token('tablet')]);
  assert.deepEqual(sent[0].data, { title: 'Kyle invited you to a round', body: 'Royal Durban · Tap to join', url: '#scorecards/s1', tag: 'invite-s1' });
  assert.equal(await at('outbox/s1_u2'), null);
  assert.deepEqual(await work(), []);
});
await t('two runs at once send it once', async () => {
  await entry();
  await device('u2', 'phone');
  await note();
  await Promise.all([work(), work(), work()]);
  assert.equal(sent.length, 1);
});
await t('an invite that was answered, taken back or is days old is not sent', async () => {
  await device('u2', 'phone');
  for (const change of [{ joined: true }, { date: '2020-01-01' }, null]) {
    await entry();
    await note();
    if (change) await entry('s1', change);
    else await seed((db) => deleteDoc(doc(db, 'users/u2/scorecards/s1')));
    assert.deepEqual(await work(), ['nobody']);
    assert.equal(await at('outbox/s1_u2'), null);
  }
  assert.equal(sent.length, 0);
});
await t('somebody without notifications gets none, and the note goes', async () => {
  await entry();
  await note();
  assert.deepEqual(await work(), ['nobody']);
  assert.equal(await at('outbox/s1_u2'), null);
});
await t('a device that no longer listens is forgotten, and the others still get it', async () => {
  await entry();
  await device('u2', 'old');
  await device('u2', 'phone');
  await note();
  reply = (to) => (to === token('old') ? Response.json({ error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } }, { status: 404 }) : Response.json({}));
  assert.deepEqual(await work(), ['sent']);
  assert.equal(await at('users/u2/devices/old'), null);
  assert.ok(await at('users/u2/devices/phone'));
});
await t('when sending fails it is tried again after a while, and not for ever', async () => {
  await entry();
  await device('u2', 'phone');
  await note();
  reply = () => new Response('busy', { status: 503 });
  assert.deepEqual(await work(), ['later']);
  assert.deepEqual(await work(), [], 'claimed for now');
  assert.deepEqual(await work(CLAIM_MS + 1000), ['later']);
  assert.ok(await at('users/u2/devices/phone'), 'the device is not to blame');
  assert.deepEqual(await work(GIVE_UP_MS + 1000), ['nobody']);
  assert.equal(sent.length, 2);
});
await t('one run stays within the 50 requests of a free Worker, and the next does the rest', async () => {
  for (let i = 0; i < DEVICES + 2; i++) await device('u2', 'device' + i);
  for (const card of ['a', 'b', 'c', 'd']) {
    await entry(card);
    await note(card);
  }
  reply = () => Response.json({ error: { details: [{ errorCode: 'UNREGISTERED' }] } }, { status: 404 }); // the most requests
  assert.equal((await work()).length, 3);
  assert.ok(requests <= 48, `${requests} requests`); // two more to sign in
  assert.equal((await work()).length, 1);
});
await t('a note that was written while an older one was being sent is not lost', async () => {
  await entry();
  await device('u2', 'phone');
  await note();
  let again;
  reply = async () => ((again ||= note()), await again, Response.json({}));
  await work();
  assert.ok(await at('outbox/s1_u2'));
  await work();
  assert.equal(sent.length, 2);
});

await env.cleanup();
console.log(`\n${passed} notification checks passed, ${failures.length} failed.`);
if (failures.length) {
  console.log('\nFailures:\n  - ' + failures.join('\n  - '));
  process.exit(1);
}
