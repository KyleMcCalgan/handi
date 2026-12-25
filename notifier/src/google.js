// Signing in to Google as the Worker's own account, and checking who a player is. Both only with Web Crypto.

const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
const KEYS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const SCOPES = 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging';

const bytes = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const base64url = (data) => btoa(String.fromCharCode(...new Uint8Array(data))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const part = (value) => base64url(new TextEncoder().encode(JSON.stringify(value)));

// Kept while this copy of the Worker lives, which can be a few minutes or a few hours.
let access = null; // { token, until, email }
let keys = null; // { list, until }

/** A token for Firestore and Cloud Messaging, from a service account's key file. */
export async function accessToken(account, get, now) {
  if (access?.email === account.client_email && access.until > now()) return access.token;
  const at = Math.floor(now() / 1000);
  const claim = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iss: account.client_email, scope: SCOPES, aud: 'https://oauth2.googleapis.com/token', iat: at, exp: at + 3600 })}`;
  const key = await crypto.subtle.importKey('pkcs8', bytes(account.private_key.replace(/-----[^-]+-----|\s/g, '')), RS256, false, ['sign']);
  const signature = base64url(await crypto.subtle.sign(RS256.name, key, new TextEncoder().encode(claim)));
  const response = await get('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${claim}.${signature}`,
  });
  if (!response.ok) throw new Error(`Google did not accept the service account: ${response.status} ${(await response.text()).slice(0, 200)}`);
  const { access_token: token, expires_in: seconds } = await response.json();
  access = { token, until: now() + (seconds - 300) * 1000, email: account.client_email };
  return token;
}

async function publicKeys(get, now) {
  if (keys?.until > now()) return keys.list;
  const response = await get(KEYS);
  if (!response.ok) throw new Error('could not get the keys of Firebase: ' + response.status);
  keys = { list: (await response.json()).keys, until: now() + 60 * 60 * 1000 };
  return keys.list;
}

/** The account number in a Firebase ID token, or '' when it is not one of this project, or no longer valid. */
export async function readUser(token, project, get, now) {
  try {
    const [head, body, signature] = token.split('.');
    const { alg, kid } = JSON.parse(new TextDecoder().decode(bytes(head)));
    const { aud, iss, exp, sub } = JSON.parse(new TextDecoder().decode(bytes(body)));
    if (alg !== 'RS256' || aud !== project || iss !== `https://securetoken.google.com/${project}` || !(exp * 1000 > now()) || !sub) return '';
    const jwk = (await publicKeys(get, now)).find((k) => k.kid === kid);
    if (!jwk) return '';
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, RS256, false, ['verify']);
    return (await crypto.subtle.verify(RS256.name, key, bytes(signature), new TextEncoder().encode(`${head}.${body}`))) ? sub : '';
  } catch {
    return '';
  }
}

/** For the checks. */
export function forget() {
  access = keys = null;
}
