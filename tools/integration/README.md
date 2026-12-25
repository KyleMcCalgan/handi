# Emulator checks

Five checks that run against the Firebase **emulators**, so they exercise the real `firestore.rules` and the real app code.
They are not part of `npm test`, which needs no setup and takes about 8 seconds.

## Which checks to run

| Command | When | What it runs |
| --- | --- | --- |
| `npm test` | All the time | The unit tests |
| `npm run check` | When a change is finished | The unit tests, and only the parts that the changed files need (`NEEDS` in `tools/check.mjs`) |
| `npm run check joining tabs` | While working on something | The unit tests and the parts you name: `rules`, `notify`, `data`, `app`, `games`, `joining`, `offline`, `layout`, `tabs` |
| `npm run check all` | Once, before publishing | Every part once, at phone size |
| `npm run check full` | Rarely: a new Firebase version, or a fault that comes and goes | Phone and desktop, every repeat, and all 10,000 golf holes |

**Run a part once.** When it passes, it is done until its files change. When it fails, run only that part again, not everything.
The command starts and stops the emulators itself, on free ports, runs two parts at a time and keeps the computer awake.
More than two browsers at once makes a laptop with 8 GB so slow that checks fail for that reason alone.

| Check | What it proves |
| --- | --- |
| `tools/course-rules-check.mjs` | The security rules: who can create what, that nobody can forge `official` or a role, that only official users can replace a shared rating, that rounds, settings and checks are validated. |
| `tools/integration/notify-check.mjs` | The Worker in `notifier/`: an invite written through the real rules is sent once to each device of the friend, with a stand-in for Firebase Cloud Messaging. |
| `tools/integration/data-check.mjs` | `js/course-data.js` against the emulator as different users: round + course saved in one batch, search, replace with history, confirm/flag, roles, merge, imports. |
| `tools/integration/app-check.mjs` | The real `js/app.js` and `index.html` in a simulated browser (jsdom), driven like a person: Add Round, the Courses page, Settings, Help, first run, admin, backup import, live rounds with and without a game, scorecards and joining them as different players. Only sign-in, the Play and Account pages and the friends' data are stubbed. |
| `tools/integration/offline-check.mjs` | The real site in an installed browser (Edge, or `BROWSER=chrome`) at phone and desktop widths: opens with its rounds with the network cut, keeps an offline edit and sends it later, scores a live round with no signal and hands one over to a second phone, joins a card as a friend and from a link with three real accounts, shows friends who is playing now with a scorer, a player who joined and a viewer, signs in again beside a tab that is signed out, frozen or of an older version, plays a game with no signal and shows every game with the longest names, shows putts and fairways in Statistics and on a course's page without anything clipped at 320, 360 and 412 wide, and updates without touching the open page. Needs `playwright-core` and the Auth emulator. |

## Setting up, and running one by hand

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

`SCREEN=phone` or `SCREEN=desktop` runs only that half of the offline check, and `PART=joining`, `PART=games`, `PART=stats`, `PART=home`, `PART=pages`, `PART=friends`, `PART=tabs` or `PART=offline` only the joining checks, the checks of games on a live round, the putts and fairways checks, the Home checks, the checks of Account, Settings, Help, Friends and the legal pages (also signed out), the checks of friends who are playing now, the checks of signing in again while another tab is open, or the others. `CASE=text` runs only the checks with that text in their name. Run `PART=tabs` by itself: beside two other checks the answers can take so long that it fails.

`PART=games` runs only the games in the app check, and `PART=rest` everything else in it.

To run checks at the same time, give each its own config file with different ports for `firestore` (`port` and `websocketPort`), `auth`, `hub` and `logging`.

Each prints `N checks passed, M failed` and exits non-zero on a failure. `firebase.emulator.json` is only for the emulator
(the repository's own `firebase.json` is for deploying rules and indexes) and can be deleted afterwards (`--no-save` keeps `package.json` clean; `node_modules/` is ignored by git).
