# Emulator checks

Three checks that run against the Firebase Firestore **emulator**, so they exercise the real `firestore.rules`
and the real app code. They are not part of `npm test` (which needs no setup); run them whenever you change
`firestore.rules`, `js/course-data.js`, `js/round-sheet.js`, `js/course-library.js`, `js/admin.js` or the round and
course parts of `js/app.js`.

| Check | What it proves |
| --- | --- |
| `tools/course-rules-check.mjs` | The security rules: who can create what, that nobody can forge `official` or a role, that only official users can replace a shared rating, that rounds, settings and checks are validated. |
| `tools/integration/data-check.mjs` | `js/course-data.js` against the emulator as different users: round + course saved in one batch, search, replace with history, confirm/flag, roles, merge, imports. |
| `tools/integration/app-check.mjs` | The real `js/app.js` and `index.html` in a simulated browser (jsdom), driven like a person: Add Round, the Courses page, Settings, first run, admin, backup import. Only sign-in and the Play/Friends pages are stubbed. |

## Run

You need Java (for the emulator). From the repository root:

```sh
npm install --no-save firebase@10.14.1 @firebase/rules-unit-testing@3 firebase-tools jsdom
printf '{ "firestore": { "rules": "firestore.rules" }, "emulators": { "firestore": { "port": 8080 }, "ui": { "enabled": false } } }' > firebase.emulator.json

npx firebase emulators:exec --config firebase.emulator.json --only firestore --project demo-handi "node tools/course-rules-check.mjs"
npx firebase emulators:exec --config firebase.emulator.json --only firestore --project demo-handi "node tools/integration/data-check.mjs"
npx firebase emulators:exec --config firebase.emulator.json --only firestore --project demo-handi "node tools/integration/app-check.mjs"
```

Each prints `N checks passed, M failed` and exits non-zero on a failure. `firebase.emulator.json` is only for the emulator
(the repository's own `firebase.json` is for deploying rules and indexes) and can be deleted afterwards (`--no-save` keeps `package.json` clean; `node_modules/` is ignored by git).
