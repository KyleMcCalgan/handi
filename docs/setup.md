# Run your own copy

Handi is a static site (no build step). It runs on GitHub Pages, with Firebase providing sign-in and storage.

## Setup

You need a free Firebase project. Do this once.

### 1. Create the project

1. Open the [Firebase console](https://console.firebase.google.com) → **Add project**. Analytics is not needed.
2. **Build → Firestore Database → Create database**. Choose **production mode** and the region closest to you (it cannot be changed later).

### 2. Turn on sign-in

1. **Build → Authentication → Get started → Sign-in method**.
2. Enable **Email/Password** and **Google**.
3. **Authentication → Settings → Authorized domains → Add domain**: `kylemccalgan.github.io` (and any other domain you serve the app from). `localhost` is already allowed for local testing.

### 3. Publish the security rules

**Firestore Database → Rules** → replace everything with the contents of [`firestore.rules`](../firestore.rules) → **Publish**.

### 4. Connect the app to your project

1. **Project settings** (gear icon) → **General** → **Your apps** → add a **Web** app (`</>`).
2. Copy the `firebaseConfig` values it shows.
3. Paste them into [`js/firebase-config.js`](../js/firebase-config.js), replacing each `PASTE_...` placeholder.
4. Commit and push. GitHub Pages republishes within a minute or two.

The config only identifies your project and is safe to commit. Access is enforced by sign-in and the Firestore rules.

### 5. Move existing data to the course library model (once)

If you used a version before tee sets existed, your courses, ratings and rounds need converting. Your existing ratings become White tees, men's ratings, tagged Handi official.

1. **Run the migration first**, before publishing the new rules or deploying (see [`tools/migrate-courses.mjs`](../tools/migrate-courses.mjs) for the steps; it needs a service-account key kept outside the repository, and it does nothing without `--apply`).
2. Publish the new `firestore.rules`.
3. Deploy the site.
4. Run the migration again with `--cleanup` to remove the old fields.

### 6. GitHub Pages

**Settings → Pages → Build and deployment → Deploy from a branch → `main` / `/ (root)`.**

## Run locally

The app uses ES modules, so it must be served over HTTP rather than opened as a file:

```sh
npx serve .
# or: python -m http.server 8000
```

On `localhost` the service worker asks the network first, so edits show on reload. To see what players get, open `http://handi.localhost:8000` instead (Chrome or Edge).

### How the offline app updates

`sw.js` saves a version whole or not at all. The page you have open is never changed; a new version is saved in the background and used the next time Handi is opened or reloaded. Settings → Install Handi shows the version and whether it is saved on the device.

## Moving existing data in

1. In the old version of the app, use **Export backup** (this includes your saved course ratings).
2. Sign in here, then use **Import backup** and pick that file.

Importing adds courses to the shared catalogue when they are new, reuses ones that already exist, and keeps your own rating and slope as personal values if they differ from the shared ones. Importing the same file again overwrites rather than duplicates.
