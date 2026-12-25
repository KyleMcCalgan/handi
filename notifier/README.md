# The notifications Worker

A small program on Cloudflare's free plan that sends Handi's notifications. GitHub Pages only serves files, and sending needs a private key that cannot be in the app.

1. The app writes a note to `outbox` in Firestore. `firestore.rules` allows it only for something that is so, such as an open invite of the writer's own (the kinds are listed in `js/notify-firebase.js`).
2. The app wakes the Worker, which also looks every minute by itself, for example for an invite that waited for signal.
3. The Worker looks up what the note is about, makes a note for each player when it is for several, sends it through Firebase Cloud Messaging to `users/{uid}/devices`, and removes the note. Devices that no longer listen are removed too.
4. `sw.js` shows it, and a tap opens the scorecard.

| File | What it does |
| --- | --- |
| `src/index.js` | One run, what a note says, and who may wake the Worker |
| `src/firestore.js` | Firestore over REST |
| `src/google.js` | Signing in to Google, and checking a player's Firebase token |

## Setting it up

1. In Google Cloud → Service Accounts, make `handi-notifier` with the roles **Cloud Datastore User** and **Firebase Cloud Messaging API Admin**, and a JSON key.
2. In this folder:

   ```sh
   npx wrangler login
   npx wrangler deploy
   npx wrangler secret put SERVICE_ACCOUNT < path/to/key.json
   ```

   Then delete the key file. **It can read and change the whole database: never commit it.**
3. Put the address that `deploy` shows in `js/notify-config.js` as `NOTIFIER_URL`.

When publishing a change: the Worker first, then `firestore.rules`, then the site.

`npx wrangler tail` shows what it is doing. The checks are `tests/notifier.test.js` and `npm run check notify`.

## Limits of the free plan

100,000 requests a day, 10 ms of computing and 50 outgoing requests in one run, so a run goes on until about 47 requests are used and leaves the rest to the next one. At most 5 devices for each player. Looking every minute takes about 1,440 of the 50,000 free Firestore reads a day.
