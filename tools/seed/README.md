# Seed data for the course library

`courses-seed.review.json` is a **review file**, not verified data. It lists common courses around Durban and Pretoria so
they can be imported (as `Handi official`) from **Course admin → Import courses**, but it deliberately contains no
ratings that you can import yet.

## Why there are no ratings in it

There is no authoritative public ratings database for South African courses that I could find. The only figures
available are on third-party sites (GolfPass, Golf Advisor, Hole19), and they disagree with each other (for example
Royal Durban's White tees show a slope of 128 on two sites and 119 on a third). Importing them as official would make
every golfer's differential depend on a guess. They are kept under each venue's `candidates`, with sources and the
disagreement noted; the importer ignores `candidates`.

The courses you have already played are covered a better way: `tools/migrate-courses.mjs` turns your existing
White-tee men's ratings into Handi official tee sets.

## Turning a candidate into real data

1. Check the value against the club's own scorecard or the SAGA/GolfRSA record.
2. Add it to that tee in `tees`, for example:
   `{ "name": "White", "holes": 18, "men": { "par": 72, "rating": 71.2, "slope": 128, "sourceUrl": "https://..." } }`
   (`women` works the same way; a rating block needs par, rating and a whole slope).
3. In the app: **Course admin → Import courses → Choose a file…**, check the preview, then **Import**.

## Import rules

- Everything imported is tagged **Handi official** and attributed to you.
- Anything already in the library is left untouched: existing courses, tee sets and ratings are never overwritten. To
  correct an existing rating use **Courses → Edit values → Replace shared value** (the old value is kept in history).
- Rows with a bad name or an out-of-range par, rating or slope are skipped, and the page lists each problem.
