// The Worker in notifier/: signing in to Google, and who may wake it. What it does with the database is checked against
// the emulator, in tools/integration/notify-check.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createSign, createVerify } from 'node:crypto';
import { accessToken, readUser, forget } from '../notifier/src/google.js';
import { answer } from '../notifier/src/index.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
const NOW = Date.parse('2026-12-25T10:00:00Z');
const now = () => NOW;
const encode = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
const claims = { aud: 'handi-golf', iss: 'https://securetoken.google.com/handi-golf', sub: 'u1', exp: NOW / 1000 + 60 };
function idToken(change = {}, { key = privateKey, head = {} } = {}) {
  const text = `${encode({ alg: 'RS256', kid: 'k1', ...head })}.${encode({ ...claims, ...change })}`;
  return `${text}.${createSign('RSA-SHA256').update(text).sign(key).toString('base64url')}`;
}
const google = async () => Response.json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }] });
const env = { PROJECT_ID: 'handi-golf', SITE: 'https://example.com' };

test('only a valid token of this project says who somebody is', async () => {
  forget();
  const who = (token) => readUser(token, 'handi-golf', google, now);
  assert.equal(await who(idToken()), 'u1');
  const [head, , signature] = idToken().split('.');
  const bad = [
    '', 'x.y.z', idToken({ exp: NOW / 1000 - 1 }), idToken({ aud: 'another' }), idToken({ iss: 'https://example.com' }), idToken({ sub: '' }), idToken({ exp: undefined }),
    idToken({}, { key: other.privateKey }), idToken({}, { head: { alg: 'none' } }), idToken({}, { head: { kid: 'k2' } }),
    `${head}.${encode({ ...claims, sub: 'u2' })}.${signature}`,
  ];
  for (const token of bad) assert.equal(await who(token), '', token.slice(0, 40));
});

test('the service account signs in once and keeps the token until it nearly ends', async () => {
  forget();
  let asked = 0;
  let time = NOW;
  const account = { client_email: 'a@example.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
  const get = async (url, { body }) => {
    asked++;
    const [head, claim, signature] = new URLSearchParams(body).get('assertion').split('.');
    assert.ok(createVerify('RSA-SHA256').update(`${head}.${claim}`).verify(publicKey, Buffer.from(signature, 'base64url')));
    return Response.json({ access_token: 't' + asked, expires_in: 3600 });
  };
  assert.equal(await accessToken(account, get, () => time), 't1');
  assert.equal(await accessToken(account, get, () => time), 't1');
  time += 56 * 60 * 1000;
  assert.equal(await accessToken(account, get, () => time), 't2');
  forget();
  await assert.rejects(accessToken(account, async () => new Response('no', { status: 400 }), now), /did not accept/);
});

test('a stranger cannot wake it, and the site’s browser may ask', async () => {
  forget();
  const work = [];
  const ask = (method, token) => answer(new Request('https://w.example/', { method, headers: token ? { authorization: 'Bearer ' + token } : {} }), env, (p) => work.push(p), { fetch: google, now, token: async () => 't', firestore: 'https://db.example' });
  assert.equal((await ask('POST')).status, 401);
  assert.equal((await ask('GET')).status, 405);
  assert.equal(work.length, 0);
  const before = await ask('OPTIONS');
  assert.equal(before.status, 204);
  assert.equal(before.headers.get('access-control-allow-origin'), 'https://example.com');
  assert.equal((await ask('POST', idToken())).status, 202);
  assert.equal(work.length, 1);
  await Promise.allSettled(work);
});
