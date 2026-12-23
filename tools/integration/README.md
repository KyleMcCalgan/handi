# Emulator checks

Four checks that run against the Firebase Firestore **emulator**, so they exercise the real `firestore.rules`
and the real app code. They are not part of `npm test` (which needs no setup); run them whenever you change
`firestore.rules`, `js/course-data.js`, `js/round-sheet.js`, the live round (`js/live*.js`, `js/format*.js`, `js/scorecards-*.js`, `js/join*.js`), `js/course-library.js`, `js/course-page.js`, `js/course-tees.js`, `js/shot-panel.js`, `js/admin.js` or the round and
course parts of `js/app.js`. Run the offline check when you change `sw.js`, `js/offline.js`, `js/firebase.js` or how the app starts.

| Check | What it proves |
| --- | --- |
| `tools/course-rules-check.mjs` | The security rules: who can create what, that nobody can forge `official` or a role, that only official users can replace a shared rating, that rounds, settings and checks are validated. |
| `tools/integration/data-check.mjs` | `js/course-data.js` against the emulator as different users: round + course saved in one batch, search, replace with history, confirm/flag, roles, merge, imports. |
| `tools/integration/app-check.mjs` | The real `js/app.js` and `index.html` in a simulated browser (jsdom), driven like a person: Add Round, the Courses page, Settings, Help, first run, admin, backup import, live rounds with and without a game, scorecards and joining them as different players. Only sign-in and the Play/Friends pages are stubbed. |
| `tools/integration/offline-check.mjs` | The real site in an installed browser (Edge, or `BROWSER=chrome`) at phone and desktop widths: opens with its rounds with the network cut, keeps an offline edit and sends it later, scores a live round with no signal and hands one over to a second phone, joins a card as a friend and from a link with three real accounts, signs in again beside a tab that is signed out, frozen or of an older version, plays a game with no signal and shows every game with the longest names, shows putts and fairways in Statistics and on a course's page without anything clipped at 320, 360 and 412 wide, and updates without touching the open page. Needs `playwright-core` and the Auth emulator. |

## Run

You need Java (for the emulator). From the repository root:

```sh
npm install --no-save firebase@10.14.1 @firebase/rules-unit-testing@3 firebase-tools jsdom
printf '{ "firestore": { "rules": "firestore.rules" }, "emulators": { "firestore": { "port": 8080 }, "ui": { "enabled": false } } }' > firebase.emulator.json

npx firebase emulators:exec --config firebase.emulator.json --only firestore --project demo-handi "node tools/course-rules-check.mjs"
npx firebase emulators:exec --config firebase.emulator.json --only firestore --project demo-handi "node tools/integration/data-check.mjs"
npx firebase emulators:exec --config firebase.emulator.json --only firestore --project demo-handi "node tools/integration/app-check.mjs"
```

For the offline check, also `npm install --no-save playwright-core`, add `"auth": { "port": 9099 }` to `emulators`, and run:

```sh
npx firebase emulators:exec --config firebase.emulator.json --only firestore,auth --project demo-handi "node tools/integration/offline-check.mjs"
```

`SCREEN=phone` or `SCREEN=desktop` runs only that half of the offline check, and `PART=joining`, `PART=games`, `PART=stats`, `PART=home`, `PART=pages`, `PART=tabs` or `PART=offline` only the joining checks, the checks of games on a live round, the putts and fairways checks, the Home checks, the checks of Account, Settings, Help and the legal pages (also signed out), the checks of signing in again while another tab is open, or the others. `CASE=text` runs only the checks with that text in their name. Run `PART=tabs` by itself: beside two other checks the answers can take so long that it fails.

`PART=games` runs only the games in the app check, and `PART=rest` everything else in it.

To run checks at the same time, give each its own config file with different ports for `firestore` (`port` and `websocketPort`), `auth`, `hub` and `logging`.

Each prints `N checks passed, M failed` and exits non-zero on a failure. `firebase.emulator.json` is only for the emulator
(the repository's own `firebase.json` is for deploying rules and indexes) and can be deleted afterwards (`--no-save` keeps `package.json` clean; `node_modules/` is ignored by git).
