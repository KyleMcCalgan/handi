import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../tools/bump-version.mjs';
import { legalHTML } from '../js/legal.js';
import { GONE } from '../js/live.js';

const EMPTY = { legalName: '', address: '', contact: '', informationOfficer: '', dataLocation: '', minimumAge: 0, governingLaw: '' };
const read = (file) => readFileSync(join(ROOT, file), 'utf8');
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('with none of the owner’s details, both pages read without gaps', () => {
  for (const page of ['privacy', 'terms']) {
    const html = legalHTML(page, { owner: EMPTY });
    assert.doesNotMatch(plain(html), /undefined|null|NaN|\bfalse\b|\[|TODO|: \.|\(\)/);
    assert.doesNotMatch(html, /mailto:|<li><\/li>|<section><h3>[^<]*<\/h3><\/section>/);
  }
  assert.match(plain(legalHTML('privacy', { owner: EMPTY })), /still have to be added/);
  assert.doesNotMatch(legalHTML('terms', { owner: EMPTY }), /<h3>Law<\/h3>/);
});

test('the owner’s details show where they belong, escaped', () => {
  const owner = { legalName: 'A & B <Golf>', address: '1 Example Road', contact: 'privacy@example.com', informationOfficer: 'C', dataLocation: 'in Exampleland', minimumAge: 18, governingLaw: 'Exampleland' };
  const privacy = legalHTML('privacy', { owner });
  assert.match(privacy, /A &amp; B &lt;Golf&gt; runs/);
  assert.match(privacy, /href="mailto:privacy@example\.com"/);
  assert.match(plain(privacy), /The database is in Exampleland/);
  assert.match(plain(privacy), /at least 18/);
  assert.doesNotMatch(plain(privacy), /still have to be added/);
  assert.match(plain(legalHTML('terms', { owner })), /The law of Exampleland applies/);
});

test('the app’s name comes from one place', () => {
  for (const page of ['privacy', 'terms']) {
    const text = plain(legalHTML(page, { owner: EMPTY, app: 'Another' })).replaceAll('Handi Golf', '');
    assert.doesNotMatch(text, /Handi\b(?!cap)/);
  }
});

test('without a minimum age, both pages say what somebody under 18 needs', () => {
  for (const page of ['privacy', 'terms']) assert.match(plain(legalHTML(page, { owner: EMPTY })), /under 18, a parent or guardian/);
});

test('an account cannot be created before the terms are accepted', () => {
  const auth = read('js/auth-ui.js');
  assert.match(auth, /if \(!okTerms\) return/);
  assert.match(auth, /validTerms\(\) \? run\(\(\) => fb\.signInWithGoogle/);
});

test('the notice says who sees handicap shots on a scorecard', () => {
  const text = plain(legalHTML('privacy', { owner: EMPTY }));
  assert.match(text, /handicap shots on, how many each player gets/);
  assert.match(text, /everybody on the card sees how many each player gets/);
  assert.match(text, /Everybody on the card also sees the handicap each player had at the start/);
  assert.match(text, /only the scorer sees the handicaps/);
});

test('the notice says what friends see during a live round, and how to stop it', () => {
  const text = plain(legalHTML('privacy', { owner: EMPTY }));
  assert.match(text, /tells you before the first time, and you can turn it off/);
  assert.match(text, /no longer see it three hours after the last update/);
  assert.match(text, /If another person scores for you, that person’s phone sends it/);
  assert.match(text, /with your account number, until they open Handi again, at the latest the first time after 12 hours/);
  assert.match(text, /turn off showing when you play there/);
  assert.doesNotMatch(text, /\$\{/);
  // and it is so: the rules and the app use the same three hours, and deleting an account removes it
  assert.match(read('js/playing.js'), /FRESH_MS = 3 \* /);
  assert.match(read('firestore.rules'), /resource\.data\.asOf > request\.time - duration\.value\(3, 'h'\)/);
  assert.match(read('js/delete-account.js'), /'playing'/);
});

test('the notice says what is kept for badges and what friends see of them', () => {
  const text = plain(legalHTML('privacy', { owner: EMPTY }));
  assert.match(text, /your handicap before and after the round/);
  assert.match(text, /which game was played, whether you won and how long the round and every three holes of it took/);
  assert.match(text, /when the card was made and each hole was first scored/);
  assert.match(text, /Your badges with how often you earned each one, the joke ones too/);
  assert.match(text, /badges tell a little about them/);
  assert.match(read('js/profile.js'), /doc\.badges = badges/);
});

test('the terms say the handicap is an estimate', () => {
  assert.match(plain(legalHTML('terms')), /not an official Handicap Index/);
});

// The notice says these things about the code. If one of these fails, the notice has to change as well.
test('what the notice says about the code is still true', () => {
  const firebase = read('js/firebase.js');
  const app = read('js/app.js');
  const everything = read('index.html') + firebase + app + read('js/game-firebase.js') + read('js/course-data.js');
  assert.doesNotMatch(everything, /firebase-analytics|googletagmanager|google-analytics|document\.cookie/);
  // friends see every round, but not a rating kept for yourself
  assert.match(read('js/profile.js'), /level: 'full'/);
  assert.match(read('js/profile.js'), /ratingSource === 'mine' \? null/);
  // signing out leaves the copy on the device
  assert.doesNotMatch(everything, /clearIndexedDbPersistence/);
  // everything that deleting an account has to look at
  const deleting = read('js/delete-account.js');
  for (const name of ['rounds', 'myCourses', 'myRatings', 'clubs', 'game', 'devices', 'courseChecks', 'dailyScores', 'friendships', 'gameRounds', 'scorecards', 'scorecardCodes', 'lobbies', 'friendCodes', 'playerDirectory', 'sharedStats', 'sharedRounds', 'roles', 'courses', 'tees', 'history'])
    assert.ok(deleting.includes(`'${name}'`), name);
  // the words in place of a name and a title are written down in the rules as well
  const rules = read('firestore.rules');
  assert.ok(rules.includes(`return '${GONE}'`) && rules.includes("title == '" + deleting.match(/ROUND_TITLE = '(.+?)'/)[1] + "'"));
  // not in a backup
  const backup = app.slice(app.indexOf('function currentBackup'), app.indexOf('const legacyKey'));
  assert.doesNotMatch(backup, /friends|lifetime|myCourses|cards/);
});

test('the legal pages are linked from the sign-in screen, Account, Settings and Help', () => {
  const html = read('index.html');
  const part = (start, end) => html.slice(html.indexOf(start), html.indexOf(end, html.indexOf(start)));
  for (const where of [part('id="authForms"', 'id="authStatus"'), part('id="account"', 'id="settings"'), part('id="settings"', 'id="guide"'), part('id="guide"', 'id="legal"')])
    for (const page of ['privacy', 'terms']) assert.match(where, new RegExp(`href="#${page}"`));
});
