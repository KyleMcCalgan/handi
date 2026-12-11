# Seed data for the course library

`courses-seed.json` has every rated tee set, men's and women's, for the clubs in **greater Durban** and **greater
Pretoria**, taken from the official **GolfRSA course rating lists (February 2023)**:

- <https://www.golfrsa.com/wp-content/uploads/2023/02/SA-Courses-A-L.pdf>
- <https://www.golfrsa.com/wp-content/uploads/2023/02/SA-Courses-M-Z.pdf>

Each list row gives the union, club, tee, gender, slope, course rating and par. Everything in the seed carries the
**AI found** tag: an AI read it from that list, and nobody has reviewed it yet. It shows in the app with an amber
"AI found" tag, and each rating links back to the list it came from.

## Which clubs

- **Greater Durban:** Durban and its suburbs, Hillcrest/Kloof/Cato Ridge, the Dolphin Coast out to Mandini, and the
  South Coast to Margate and Port Shepstone.
- **Greater Pretoria:** every club the list files under the Gauteng North Golf Union (Pretoria, Centurion, Tshwane).

The table is in `areas.mjs`; add a line to cover another club. Left out on purpose: Amanzimtoti (the list only has a
temporary layout for it), and Central Durban and Greater Durban (clubs that play Windsor Park, with identical
ratings), and one par-3 rating (48.9) that is below the 50 the app can store.

## Rebuild it

```sh
node tools/seed/build-seed.mjs                  # downloads the two PDFs and reads them (needs `pdftotext`)
node tools/seed/build-seed.mjs --text-dir DIR   # or use text you already extracted
```

`pdftotext` comes with [Poppler](https://poppler.freedesktop.org). The PDFs are untrusted downloads, so they go in a
temporary folder, never the repository. A few rows in the lists have overlapping text (for example `CLUBBlue`); the
parser repairs them and `tests/golfrsa-seed.test.js` covers each case.

## Load it

Either of these; both only **add** what is missing and never overwrite an existing course, tee set or rating:

- **In the app (admin):** Course admin → Import courses → choose `courses-seed.json`. The preview shows what will be
  added and that it is tagged AI found.
- **From a terminal** (same result, plus a list of where the official list disagrees with a value already in your
  library):

  ```sh
  npm install --no-save firebase-admin
  GOOGLE_APPLICATION_CREDENTIALS=<credentials file> \
  node tools/seed/import-seed.mjs --project <projectId> --admin-uid <your uid> --admin-name "Your name"           # preview
  GOOGLE_APPLICATION_CREDENTIALS=<credentials file> \
  node tools/seed/import-seed.mjs --project <projectId> --admin-uid <your uid> --admin-name "Your name" --apply   # write
  ```

## Review it in the app

Courses → **Find courses** → filter **AI found (needs review)** lists everything waiting. Open a course and check the
values against the club's scorecard, then either:

- **Edit values → Approve as official** for one rating (or correct it with *Replace shared value*), or
- **Approve all as official** on the course, which approves every AI found rating and retags the course.

Approving rewrites the rating as Handi official in your name, and the AI found value stays in the history. Players can
use AI found ratings straight away; a round scored with one shows "(AI found)" in its preview.
