// The Worker in notifier/ against the Firestore emulator: the app's own writes through the real rules, then a run of it
// with a stand-in for Cloud Messaging. See README.md in this folder.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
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
await t('one run stays within the 50 requests of a free Worker, and the next ones do the rest', async () => {
  for (let i = 0; i < DEVICES + 2; i++) await device('u2', 'device' + i);
  for (const card of ['a', 'b', 'c', 'd']) {
    await entry(card);
    await note(card);
  }
  reply = () => Response.json({ error: { details: [{ errorCode: 'UNREGISTERED' }] } }, { status: 404 }); // the most requests
  for (let i = 0; i < 4 && (await at('outbox/d_u2')); i++) {
    await work();
    assert.ok(requests <= 47, `${requests} requests`); // the rest is for signing in
  }
  assert.equal(await at('outbox/d_u2'), null);
});
await t('a note that was written while an older one was being sent is not lost', async () => {
  await entry();
  await device('u2', 'phone');
  await note();
  let again;
  reply = async () => ((again ||= note()), await again, Response.json({}));
  await work(); // it goes on until there is nothing left
  assert.equal(sent.length, 2);
  assert.equal(await at('outbox/s1_u2'), null);
});

/* u1 plays, u2 to u4 are friends, u5 asked to be, u3 is on the card */
const playing = (extra = {}) => setDoc(doc(as('u1'), 'playing/u1'), { group: 'abcdefghij0123456789', courseName: 'Royal Durban', holes: 18, played: 0, toPar: null, others: 1, lastHoles: [], lastPars: [], lastStrokes: [], asOf: Timestamp.now(), ...extra });
const started = () => setDoc(doc(as('u1'), 'outbox/s1_started'), { kind: 'started', from: 'u1', card: 's1', at: serverTimestamp() });
async function round() {
  await seed(async (db) => {
    for (const [u, status] of [['u3', 'accepted'], ['u4', 'accepted'], ['u5', 'pending']]) await setDoc(doc(db, 'friendships/u1_' + u), { users: ['u1', u], requestedBy: 'u1', status, names: {} });
    await setDoc(doc(db, 'users/u1/game/playing'), { on: true });
    await setDoc(doc(db, 'playerDirectory/u1'), { name: 'Kyle', nameLower: 'kyle' });
    await setDoc(doc(db, 'scorecards/s1'), { ownerUid: 'u1', status: 'playing' });
    await setDoc(doc(db, 'scorecards/s1/claimed/1'), { uid: 'u3' });
  });
  for (const u of ['u1', 'u2', 'u3', 'u4', 'u5']) await device(u, u + 'phone');
}
await t('a round that starts reaches every friend who is not on the card, in one run', async () => {
  await round();
  await playing();
  await started();
  assert.deepEqual(await work(), ['spread', 'sent', 'sent']);
  assert.deepEqual(sent.map((m) => m.token).sort(), [token('u2phone'), token('u4phone')]);
  assert.deepEqual(sent[0].data, { title: 'Kyle started a round', body: 'Royal Durban · Tap to follow', url: '#friends/u1', tag: 'playing-u1' });
  assert.deepEqual(await work(), []);
});
await t('a round that was sent late says how far it is, and one that ended or was hidden is not sent', async () => {
  await round();
  await playing({ played: 5, toPar: 3 });
  await started();
  await work();
  assert.deepEqual([sent[0].data.title, sent[0].data.body], ['Kyle is playing a round', 'Royal Durban · After 5 holes']);
  sent = [];
  await started();
  await deleteDoc(doc(as('u1'), 'playing/u1'));
  await work();
  assert.equal(sent.length, 0);
  assert.equal(await at('outbox/s1_started'), null);
});
await t('a device gets only what it wants', async () => {
  await round();
  await setDoc(doc(as('u2'), 'users/u2/devices/u2phone'), { token: token('u2phone'), started: false, invite: true, at: serverTimestamp() });
  await setDoc(doc(as('u4'), 'users/u4/devices/u4phone'), { token: token('u4phone'), started: true, invite: false, at: serverTimestamp() });
  await playing();
  await started();
  await entry();
  await note();
  await work();
  assert.deepEqual(sent.map((m) => [m.token, m.data.tag]).sort(), [[token('u2phone'), 'invite-s1'], [token('u4phone'), 'playing-u1']]);
});

const tags = () => sent.map((m) => [m.token.replace(/-+$/, ''), m.data.title, m.data.body, m.data.url]).sort();
await t('a round that was saved reaches friends with its score, but not who was on the same card', async () => {
  await round();
  const save = (id, extra = {}) => seed((db) => setDoc(doc(db, 'users/u1/rounds', id), { courseName: 'Royal Durban', holes: 18, score: 86, par: 72, ...extra }));
  const tell = (id) => setDoc(doc(as('u1'), 'outbox', `u1_${id}_round`), { kind: 'round', from: 'u1', round: id, at: serverTimestamp() });
  await save('r1');
  await tell('r1');
  await work();
  assert.deepEqual(tags().map((x) => x[0]), ['u2phone', 'u3phone', 'u4phone']);
  assert.deepEqual(tags()[0].slice(1), ['Kyle added a round', 'Royal Durban · 86 (+14)', '#friends/u1/r1']);
  sent = [];
  await save('sc-s1', { scorecardId: 's1', holes: 9, score: 35, par: 36 });
  await tell('sc-s1');
  await work();
  assert.deepEqual(tags().map((x) => [x[0], x[2]]), [['u2phone', 'Royal Durban · 9 holes · 35 (−1)'], ['u4phone', 'Royal Durban · 9 holes · 35 (−1)']]);
  sent = [];
  await save('r2');
  await tell('r2');
  await seed((db) => deleteDoc(doc(db, 'users/u1/rounds/r2')));
  await work();
  assert.equal(sent.length, 0, 'deleted again');
});
await t('a finished card tells who joined it and has a score to add, and nobody else', async () => {
  await round();
  await entry('s1', { joined: true, player: 1 }, 'u3');
  await entry('s1', { joined: false, player: 2 }, 'u2');
  await entry('s1', { joined: true, player: 3 }, 'u4');
  await seed(async (db) => {
    await setDoc(doc(db, 'scorecards/s1/claimed/2'), { uid: 'u2' });
    await setDoc(doc(db, 'scorecards/s1/claimed/3'), { uid: 'u4' });
    await setDoc(doc(db, 'scorecards/s1'), { ownerUid: 'u1', status: 'finished' });
  });
  const ready = (players) => setDoc(doc(as('u1'), 'outbox/s1_ready'), { kind: 'ready', from: 'u1', card: 's1', players, at: serverTimestamp() });
  await ready([1, 2]); // the third has too few holes
  await work();
  assert.deepEqual(tags(), [['u3phone', 'Your round is ready to add', 'Royal Durban · Scored by Kyle', '#scorecards/s1']]);
  sent = [];
  await seed((db) => setDoc(doc(db, 'users/u3/rounds/sc-s1'), { score: 90 }));
  await ready([1, 2]);
  await work();
  assert.equal(sent.length, 0, 'added already');
  assert.equal(await at('outbox/s1_ready'), null);
});
await t('a friend request and its answer reach the other one, while they still count', async () => {
  await round();
  const tell = (from, to, kind) => setDoc(doc(as(from), 'outbox', `${from}_${to}_${kind}`), { kind, from, to, at: serverTimestamp() });
  await tell('u1', 'u5', 'request');
  await work();
  assert.deepEqual(tags(), [['u5phone', 'Kyle sent you a friend request', 'Tap to answer', '#friends']]);
  sent = [];
  await seed(async (db) => {
    await setDoc(doc(db, 'playerDirectory/u5'), { name: 'Sam', nameLower: 'sam' });
    await setDoc(doc(db, 'friendships/u1_u5'), { users: ['u1', 'u5'], requestedBy: 'u1', status: 'accepted', names: {} });
  });
  await tell('u5', 'u1', 'accepted');
  await work();
  assert.deepEqual(tags().map((x) => [x[0], x[1], x[3]]), [['u1phone', 'Sam accepted your friend request', '#friends/u5']]);
  sent = [];
  await tell('u5', 'u1', 'accepted');
  await seed((db) => deleteDoc(doc(db, 'friendships/u1_u5')));
  await work();
  assert.equal(sent.length, 0, 'taken back');
});

await env.cleanup();
console.log(`\n${passed} notification checks passed, ${failures.length} failed.`);
if (failures.length) {
  console.log('\nFailures:\n  - ' + failures.join('\n  - '));
  process.exit(1);
}
