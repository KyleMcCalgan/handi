# Review: shared courses, ratings and the Add Round flow

Scope: how a player picks a course and enters a score when adding a round, how the shared course catalogue and personal rating overrides behave, and what a clearer version could look like. This covers the handicap side of the app (`js/app.js`, `js/firebase.js`, `firestore.rules`, `index.html`). Nothing has been changed in the code. Sections 1–3 are the findings; sections 4–9 are the design, revised to match the direction agreed afterwards (shared library, source/trust tags and roles, tee sets with men's and women's ratings, a per-round tee choice). The Play → Rounds (nine-hole game) flow is covered briefly at the end (section 10) because it also has "shared scores".

---

## Outcome: what was built, and where it differs from the proposal below

Sections 4 to 9 are the design as proposed. It was then built with these decisions, which override anything below that disagrees:

- **Two source tags, not three.** `official` and `community`. There is no separate "Verified" tier: course adders (granted by the admin inside the app) add as Handi official.
- **Any official user can replace any shared rating**, and every replacement keeps the previous value, who added it, and who replaced it in a history list.
- **Roles are granted in the app** (Course admin page). Only the first admin is set by hand in the Firebase console.
- **Existing data migrates as White tees, men's ratings, official**, using `tools/migrate-courses.mjs` (a service-account script). There is no "gender not specified" fallback.
- **9-hole rounds** are recorded with a Holes control but excluded from differentials and from the handicap estimate for now.
- **Confirm / flag** shared ratings is in; flagged ratings appear in Course admin.
- **Not built:** friends-view consistency (section 6.5) and the Play → Rounds fixes (section 10), which were left out of this change.
- **Seed data:** replaced by `tools/seed/courses-seed.json`, built from the official GolfRSA rating lists for greater Durban and Pretoria. Because an AI read it and nobody has reviewed it, it carries a third tag, **AI found**: only an admin can import it, any official user can approve it, and an approval keeps the AI found value in the history.

How it was checked: unit tests (`npm test`) and emulator checks of the security rules, the data layer and the app's main flows (`tools/integration/README.md`).

---

## 1. Summary

The data model is sound: one shared catalogue, with private personal overrides on top. The trouble is that the **screens expose the data model instead of the player's task**. To record "I shot 88 at Royal Durban" a player has to understand catalogue vs. "my courses" vs. personal override, and has to complete the job across up to three screens.

The five biggest problems, in order of impact:

1. **Saving a round can silently turn into creating a course, and the round isn't saved.** The user presses *Save round*, a second dialog opens, they create the course, land back on the first form, and have to press *Save round* again.
2. **Courses and shared ratings are written to the shared catalogue before the round exists.** Cancelling afterwards leaves a permanent catalogue entry that can never be edited or deleted.
3. **Rating and slope can't be set where they're needed.** The round form says "Save this course rating and slope to calculate a differential" but offers no way to do it. The player has to leave for the Courses page.
4. **A course is just a name.** Tee sets, par and 9 vs 18 holes are all squeezed into the name or typed again on every round.
5. **The course picker is a bare browser autocomplete** over the entire catalogue. It doesn't show ratings, doesn't put your own courses first, and the Courses page, which the help text says to check before creating a duplicate, can't browse the catalogue at all.

---

## 2. How it works today

### 2.1 Add a round (`#roundOverlay`)

Field order today: **Date → Golf course → Gross score → Course/round par → (over-par preview) → Include in handicap → Notes.**

- *Golf course* is free text with a native `<datalist>` of every course in the catalogue, A–Z (`app.js:1354`, `index.html:958-968`).
- *Par* defaults to `72` on every new round (`app.js:1408`) regardless of the course.
- The preview line shows over par, and in rating mode a differential, or "Save this course rating and slope to calculate a differential" (`app.js:1415-1430`).
- Below the course box: a link, "Can't find it? Find or add a course" (`index.html:968`).

### 2.2 What *Save round* does (`app.js:1431-1464`)

```
Save round
 ├─ course name resolves to a catalogue course?  ── yes ─► write round (+ add to my list) ─► close ✔
 └─ no ─► open the "Find or add a course" modal ON TOP of the round form (round NOT saved)
            ├─ similar course shown ─► "Use this"  ─► writes myCourses entry, copies name into round form, closes modal
            ├─ "Create course"      ─► writes shared course (+ optional rating/slope), copies name back, closes modal
            └─ either way: user is back in the round form and must press "Save round" again
```

### 2.3 The Courses page (`#courses`)

Lists `knownCourses()`: courses on *my list* plus any course one of my rounds points at (`app.js:119-137`). Each row has editable rating/slope, a status pill (*Ready / Custom / Needs values*), *Use shared*, *Remove* (only with zero rounds), *Save*. *Add course* opens the same "Find or add a course" modal.

### 2.4 Rules of the shared data (`firestore.rules:236-258`, `firebase.js:305-317`)

| Thing | Behaviour |
|---|---|
| Course name | Set once; the document id is derived from it. Never editable, never deletable. |
| Shared rating/slope | Can be set **once**, by whoever gets there first. Then frozen. |
| Personal values | Private override in `users/{uid}/myCourses/{id}`, applied to every round you have at that course, retroactively. |
| Typing values that equal the shared ones | Clears your override. |
| Typing values when none are shared | Silently becomes the shared value for everyone. |

### 2.5 The worst-case path today

A new player at a course nobody has added, in rating mode:

1. Rounds → **Add a round**, type date, course, score, par
2. **Save round** → course dialog appears (round not saved)
3. Fill name, rating, slope → **Create course** → back at round form
4. **Save round** again
5. (If they skipped the optional values in step 3) navigate to **Courses**, find the row, type rating and slope, **Save**. Toast says "shared with everyone".

That is two modals, a second submit, and a separate page, to enter one score.

---

## 3. Problems found

Severity: **High** = causes wrong data or blocks a normal task; **Med** = confusing or error-prone; **Low** = polish.

### 3.1 Flow and ordering

| # | Sev | Problem | Where |
|---|---|---|---|
| F1 | High | **Save becomes "create course", then needs a second Save.** The first submit never saves the round when the course isn't in the catalogue; the toast after creating says "X added" which reads like the round was added. | `app.js:1456-1459`, `1628-1635` |
| F2 | High | **Side-effects before commit.** *Create course* and *Use this* write to Firestore immediately. If the player then cancels the round, the course (and any rating they typed) is already in the shared catalogue forever. | `app.js:1636-1641, 1668-1672` |
| F3 | Med | **The thing that decides most of the form is asked second.** Course determines par, rating, slope, tee and hole count, yet it's the second field and the others don't react to it. | `index.html:956-976` |
| F4 | Med | **Par is re-typed every round**, defaults to 72, and is not tied to the course. The same course can end up with different pars across rounds, which also skews the "best round" friends see (it's measured over par). | `app.js:1408` |
| F5 | Med | **Two modals stacked.** Closing the course dialog calls `close()`, which resets `document.body.style.overflow = ''` while the round dialog is still open, so the page behind can scroll again. | `app.js:1392-1396, 1633` |
| F6 | Low | **Notes placeholder says "9 holes"** but there is no holes field. A 9-hole score of 44 is scored against an 18-hole Course Rating and produces a large negative differential. | `index.html:1000` |

### 3.2 Picking a course

| # | Sev | Problem | Where |
|---|---|---|---|
| C1 | High | **Preview and Save disagree about which course you typed.** Save resolves the course by `courseDocId` (punctuation and accents stripped); the preview looks up ratings by `courseKey` (lower-cased, whitespace-collapsed). Typing `St Andrews Golf Club` against a catalogue entry `St. Andrew's Golf Club` saves to the right course but the preview says there's no rating. I confirmed this with a quick Node check. | `app.js:45-50` vs `88-93`, `1424` |
| C2 | Med | **The picker is a native datalist.** No ratings, no tee, no "you played here", no ordering by relevance; it renders the *whole* catalogue A–Z. Behaviour differs by browser and is poor on mobile. | `app.js:1354` |
| C3 | Med | **Exact-match only.** `Royal Durban` and `Royal Durban Golf Club` are different ids, so the player gets pushed into the "create" dialog; only there do they see "Similar courses already added". Fuzzy matching should be in the picker, not hidden behind a failed save. | `app.js:1577-1597` |
| C4 | Med | **Help text and UI contradict each other.** The Guide says "check the Courses page before creating a duplicate", but the Courses page only lists *my* courses and has no search over the shared catalogue. | `index.html:928-929` vs `app.js:864` |
| C5 | Med | **"My courses" is a second concept that rarely matters.** Saving a round auto-adds the course to the list (`firebase.js:278`), so the list is effectively "courses I've played". The only extra thing it offers is "add without playing", which has little purpose and costs a whole screen of explanation. | `app.js:119-137` |

### 3.3 Ratings and shared data

| # | Sev | Problem | Where |
|---|---|---|---|
| R1 | High | **First entry wins forever, and the player isn't told at the moment it matters.** In the Courses table, pressing *Save* on a course with no shared values publishes it to everyone; the only warning is a toast *after* the write. A typo becomes the permanent default for every new user of that course. | `firebase.js:305-317`, `app.js:905-912`, rules `254-257` |
| R2 | High | **Rating/slope can't be added from the round form.** The preview tells the player to do something the form can't do. | `app.js:1426` |
| R3 | Med | **A course name is also the tee set.** The Guide tells players to create "Royal Durban – White tees" as separate courses. That works but means venue, tee and gender are one free-text string, duplicates are likely ("White", "Whites", "White tees"), and there's no way to see all tees for a venue. | `index.html:934-936` |
| R4 | Med | **Ratings aren't snapshotted on the round.** Rounds store only `courseId`; the differential is recomputed from whatever rating is current. Changing a personal override (or a future shared correction) rewrites your whole history for that course. | `firebase.js:220-227`, `app.js:144-160` |
| R5 | Med | **Concurrent first-entries fail with a misleading message.** If two players set the first shared values at once, the second batch is rejected by the rules and the player sees "Permission denied. The Firestore security rules may not be published yet." | `firebase.js:196-197` |
| R6 | Med | **No indication of which values are in use** in the round form (shared vs. custom, and who or how many back them). | `app.js:1415-1430` |
| R7 | Low | **No way to fix a bad name or merge duplicates**, and nobody can delete. Combined with F2 this is a one-way ratchet. | rules `240` |

### 3.4 Scores shared with friends

| # | Sev | Problem | Where |
|---|---|---|---|
| S1 | Med | **"Best round" is always lowest over par**, even when the player's handicap is a course differential, so the profile can show a handicap in one unit and a best round in another. The dashboard's own "best" switches with the mode. | `profile.js:52-64` vs `app.js:1023-1040` |
| S2 | Low | **Friends see a free-text course name**, not a course reference, so "friends who've played here" or "same course" comparisons are impossible. | `profile.js:61, 71` |
| S3 | Low | **Private overrides make friends' differentials not strictly comparable.** The handicap each friend publishes is computed from *their* effective ratings, and the profile doesn't say whether they're on shared or custom values. | `app.js:174-181` |

### 3.5 Smaller observations

- Rounds with no rating show only the text "Needs rating" in history, with no action to fix it (`app.js:1122`).
- Every signed-in client downloads the **whole** `courses` collection on login and keeps it live (`firebase.js:257`). Fine at a few hundred courses; it grows with total users and feeds the unbounded datalist.
- *Use this* on a similar course doesn't confirm the rating; the player picks "Similar" without ever seeing which tee it is.

---

## 4. Direction (agreed) and design principles

### 4.1 What has been decided

1. **A large shared library** of courses that anyone can add to. Adding a round offers, in this order: *your courses* → *the shared library* → *add it yourself*.
2. **Every course and rating carries provenance and a trust tag**: who added it, and what kind of user they are (official Handi, verified, community, or you).
3. **Courses have tee sets, and each tee set has its own rating and slope.** When adding a round you choose which tees you played, for that round.
4. **A men's / women's setting on the account**, so the right rating table is used for you.
5. The **Courses page becomes the library** (see 6.2).

### 4.2 Design principles

1. **Pick the course first, then the tees; everything else follows.** Par, rating and slope come from the tee you choose.
2. **One surface, one Save.** No stacked dialogs. Adding a new course or tee is a section inside the Add Round sheet.
3. **Nothing is written until Save.** The course, tee, rating contribution and round commit in one batch, or not at all.
4. **Provenance is visible everywhere a value appears.** The player always sees whether a rating is Official, Verified, Community or their own.
5. **A higher-trust source can replace a lower one; a lower one can never block a higher one.** This is what fixes "first entry wins forever" (R1, R7).
6. **A round remembers what it was scored with.** Tee, rating set, par, rating and slope are snapshotted on the round, so later corrections never rewrite history (R4).

---

## 5. Trust, tags and roles

Two different things need to be kept apart, because they behave differently:

- **Source tag**: a permanent *fact* about a value ("added by an admin account", "added by a user"). It never changes after the value is created.
- **Trust level**: what the app *does* with a value (which one is shown by default, which one can replace which). It is derived from the source tag, and later from confirmations.

### 5.1 Source tags

| Tag | Meaning | Shown as |
|---|---|---|
| `official` | Entered or imported by the Handi admin account (you), e.g. from club or federation data | **Handi official** (green) |
| `verified` | Entered by a user an admin has marked as verified (e.g. club staff, a trusted contributor) | **Verified** (blue) |
| `community` | Entered by any other signed-in user | **Community** (grey) |
| *mine* | Display-only: the value was created by the signed-in user, or is their personal override | **Added by you** / **Your values** |

The first three are stored on the data. *Mine* is computed in the browser (`createdBy == my uid`) and layered on top, so you will see both, for example "Community · added by you".

### 5.2 User roles

| Role | How a user gets it | Adds courses/tees as | Rating/slope |
|---|---|---|---|
| `admin` (you) | Set by hand once, in the Firebase console | `official` or `community` (your choice) | Can set or replace anything; can merge or rename courses |
| `verified` | An admin grants it, again by hand in the console | `verified` | Can replace a `community` value |
| *(none)* | Automatic for every account | `community` | Can set a value only where none exists yet |

Roles live in `roles/{uid}` documents with a single field, `role`. The security rules read this document to decide what tag a write is allowed to carry:

- A client can only create a venue/tee/rating with `source: 'official'` if their `roles/{uid}` is `admin`, and `'verified'` only if `verified` or `admin`. Anything else is rejected. This stops anyone faking a badge from the browser, which is the only thing protecting the tags, so it needs rules tests in the Firebase emulator before release.
- Players cannot write `roles/{uid}`; only admins (in practice, you in the console).

**What I'd deliberately not do yet: automatic promotion.** Earning a level (for example "5 of your ratings were confirmed by others") needs something to calculate it that a user can't tamper with. This app has no server, so that would need Cloud Functions and a paid Firebase plan. Starting with hand-granted roles covers your "official / verified / community" idea fully; automatic levels can be added later without changing the data model, because the tag is stored on each value.

### 5.3 How conflicts between sources are resolved

For a given tee and rating set (men's or women's) there is exactly one **shared value** at a time. A new write may replace the current one only if its source is **strictly higher**:

```
official  >  verified  >  community
```

| Current shared value | New write from | Allowed? |
|---|---|---|
| none | anyone | Yes (tagged by their role) |
| community | another community user | **No**: they store a personal override instead |
| community | verified user | Yes: replaces it |
| community / verified | admin | Yes: replaces it |
| official | anyone except admin | No |

Consequences:

- A typo from a new user can no longer become permanent: an official or verified value simply replaces it.
- Nobody can overwrite an official value by accident.
- Where a community user disagrees with a community value, they keep their own number (the existing "personal override"), and later can **confirm** or **flag** the shared one (phase 4).
- Replacing a shared value does not change anyone's past rounds, because rounds hold a snapshot (see 7).

### 5.4 Duplicates of the same course

With a big open library, "Royal Durban", "Royal Durban GC" and "Royal Durban Golf Club" will appear. Handling, in order of effect:

1. **Prevent at entry.** The picker does the fuzzy matching before offering "Add a new course", showing the closest existing venues (and the tee list of each).
2. **Merge afterwards.** An admin sets `mergedInto: <venueId>` on the duplicate. Clients follow the pointer, so rounds that reference the old id keep working and show the surviving course. No data is deleted.
3. **Rename.** Admin-only corrections to venue names; users can't rename.

---

## 6. Proposed screens

### 6.1 Add round: one sheet

Three steps in one scrolling sheet; each collapses to a summary row once done.

**Step 1: Where did you play?**

```
┌ Add a round ───────────────────────────────────────────────┐
│ Where did you play?                                        │
│ [ 🔍 Search courses…                                  ]    │
│                                                            │
│ MY COURSES                                                 │
│  Royal Durban · White      par 72   71.2 / 128             │
│  Maccauvlei · Blue         par 72   72.4 / 131             │
│                                                            │
│ SHARED LIBRARY (as you type)                               │
│  Royal Durban Golf Club   [Handi official]   3 tees   ›    │
│  Royal Durban GC          [Community]        1 tee    ›    │
│                                                            │
│  ＋ Add "Royal Dbn" as a new course                        │
└────────────────────────────────────────────────────────────┘
```

- **My courses** is the default list: tees you have played, most recent first (derived from your rounds, no new storage), plus ones you've starred.
- **Shared library** results are ranked: your courses first, then official/verified, then by how many golfers have rounds there. Each row carries its trust tag.
- Tapping a **tee row in My courses** skips Step 2 entirely.

**Step 2: Which tees?** (required, defaults to the tee you last used at that venue)

```
│ Royal Durban Golf Club  [Handi official]          [Change] │
│ Tees you played                                            │
│  ( ) Black   par 72   73.9 / 136                           │
│  (•) White   par 72   71.2 / 128   Handi official          │
│  ( ) Blue    par 72   —  no women's rating yet             │
│  ＋ Add a tee set                                          │
│ Showing women's ratings  (change in Settings)              │
```

- Ratings shown are for **your account's rating set** (men's or women's).
- If the chosen tee has no value for your set, the row says so and Step 3 offers "Add the rating" or "Save without a differential". It never silently falls back to the other set's numbers.

**Step 3: How did it go?**

```
│ Date [ today ]            Holes [ 18 | 9 ]                 │
│ Gross score [   ]         Par   [ 72 ]   (from tee)        │
│                                                            │
│ Over par +16  ·  Differential +14.6                        │
│ using White tees, women's 71.2 / 128 (Handi official)      │
│ ☑ Include in handicap          ▸ Notes                     │
│                                  [Cancel]  [Save round]    │
```

- Score field is focused as soon as tees are chosen.
- The preview names its source and set, with a one-tap **Use mine / Use shared** where you have an override.
- Par is read-only with an "Edit" link, so it stays consistent with the tee.

**Adding a new venue or tee inline** (never a second dialog):

```
│ New course                                                 │
│  Name [ Royal Durban Golf Club ]   Town [ Durban ]         │
│  Tee set [ White ▾ ]   Holes [ 18 ]                        │
│  Women's:  par [72]  rating [   ] slope [   ]              │
│  Men's:    par [72]  rating [   ] slope [   ]              │
│  Tagged "Community · added by you". Everyone will see it.  │
│  Ratings are optional. A verified or official value will   │
│  replace yours if one is added later.                      │
```

- Only the rating set(s) the player fills in are written. Skipping all of them is allowed (a course with no ratings); the round then saves without a differential.
- On Save: one `writeBatch` writes venue (if new), tee (if new), the rating block(s), `myCourses` and the round. Cancel writes nothing.
- A user with the `admin` role also gets a small "Add as: Official / Community" selector here. Nobody else sees it.

**Over-par mode** (rating toggle off): same sheet, but rating/slope inputs and "needs rating" prompts are hidden; the tee only supplies par.

### 6.2 Courses page → "Course library"

Two tabs:

- **My courses**: the tees from my rounds plus starred venues. Columns: course and tee, par, rating, slope for my set, **source tag**, rounds played, status (*Shared / Mine / Missing*).
  - Inline edit with two explicit buttons: **Save for me**, and (only when no shared value exists, or I outrank it) **Share with everyone**.
  - After changing my own values, a prompt: "Apply to your 6 earlier rounds at White tees?" (snapshots mean this is now an explicit choice).
- **Find courses**: search the whole shared library with filters *All / Handi official / Verified / Community / Added by me* and a country/town filter once there's enough data. Row actions: **Star**, **Add round here** (opens 6.1 with the course preselected), **Add a tee set**, **Flag a problem** (phase 4).
- **Admin tools** (only for the `admin` role, hidden otherwise): *Mark official*, *Merge into…*, *Rename*, *Replace rating*.

### 6.3 Settings: rating set

A new control in Settings, near the existing "Use Course Rating and Slope" toggle:

```
Rating table      (•) Women's   ( ) Men's
Which published rating applies to you. It decides the Course Rating, Slope and par used for your differentials.
```

- Stored on the account, applied to every round, and recorded on each round when it's saved.
- Changing it later does **not** rewrite old rounds (they keep the set they were saved with); the Settings page can offer "Recalculate my earlier rounds" as an explicit, confirmable action.
- First-run: asked once, in the Add Round sheet the first time ratings are needed, so players aren't sent to Settings. Wording is "Men's ratings / Women's ratings" (the rating table, not a statement about the person).

### 6.4 Round history

- A round with no rating shows a **Rate this tee** button instead of the text "Needs rating".
- Each row shows course and tee ("Royal Durban · White"); search matches both.
- **Edit round** opens the same sheet with course, tees and set already filled in.

### 6.5 Friends' view

- Show *best round* in the same unit as the handicap (S1).
- Add "rated on shared / custom ratings" next to a friend's handicap (S3).
- With a venue id in shared rounds, "You've both played here" becomes possible (S2).

---

## 7. Proposed data model

```
roles/{uid}                                   { role: 'admin' | 'verified' }       admin-write only
courses/{venueId}                             venue
    name, nameLower, nameTokens[], town?, country?,
    source: 'official'|'verified'|'community',     ← forced by rules from the creator's role
    createdBy, createdAt, mergedInto?              ← mergedInto: admin-only
courses/{venueId}/tees/{teeId}                one playable set of tees
    name ("White"), colour?, holes (18|9),
    source, createdBy, createdAt,
    men:   { par, rating, slope, source, addedBy, addedAt }?    ← the current shared value
    women: { par, rating, slope, source, addedBy, addedAt }?
users/{uid}                                   settings + ratingSet: 'men'|'women'
users/{uid}/rounds/{roundId}
    date, courseId, teeId, holes, ratingSet, score, par, qualifying, notes,
    rating?, slope?, ratingSource ('official'|'verified'|'community'|'mine')    ← snapshot at save
users/{uid}/myCourses/{venueId}               { starred?: true }
users/{uid}/myRatings/{venueId__teeId__set}   { rating, slope }                  ← personal override
```

Notes on the model:

- **Ratings live on the tee, per set**, because that is how they're published: the same tee has different Course Rating, Slope and often par for men and women. Keeping them in the tee document (not a sub-collection) means one read gets everything, and the rules can compare old and new values to enforce the "strictly higher source" rule in 5.3.
- **Personal overrides are separate**, keyed by tee and set, as `myCourses` is today. `myCourses` shrinks to a star; the "list" concept disappears.
- **Round snapshots** (`rating`, `slope`, `par`, `ratingSet`, `ratingSource`) are what the handicap maths reads. A shared correction or an edited override affects only future rounds unless the player chooses to apply it to earlier ones.
- **Differentials** continue to use the existing formula, now fed from the round's snapshot.

### 7.1 Migration

| Data | What happens | Who runs it |
|---|---|---|
| Existing `courses/{id}` | Becomes a venue; a single tee called "Standard" is created beneath it, with the old rating/slope in an `unspecified` block that either rating set can fall back to, labelled "Gender not specified". The first person to add a proper men's or women's value for that tee replaces it. | A one-off Node script run by you (admin SDK), checked in under `tools/` |
| Existing rounds | Lazily on load, by the owner's own browser (rounds are private): `teeId: 'standard'`, `holes: 18`, `ratingSet` from the account, snapshot filled from the current effective values | The app, per player |
| Existing `myCourses` | Course entries become stars; any personal rating becomes a `myRatings` doc on the Standard tee | The app, per player |
| Rules | Accept both old and new shapes for a transition period (older cached pages may still write the old shape), then tighten | You, publishing `firestore.rules` |

### 7.2 Rules changes needed (summary)

- `roles/{uid}`: read by the owner (and, for role badges, by signed-in users); no client writes.
- `courses/**`: forced `source` from role, immutable `createdBy`/`source`, rating blocks only replaceable by strictly higher source, `mergedInto` and renames admin-only, no deletes.
- `users/{uid}`: accept optional `ratingSet`.
- `users/{uid}/rounds`: accept the new fields; `rating`/`slope` within the existing 50–90 / 55–155 bounds.
- `users/{uid}/myRatings`: owner-only, same validation as today's `myCourses` values.

### 7.3 Scaling the library

Today every client downloads the whole `courses` collection on sign-in (`firebase.js:257`). With a "massive" library that stops working. The plan:

- Stop subscribing to the whole collection. Load **only the venues I've used** live (small), and **search on demand**.
- Search: query on a `nameTokens` array (lower-cased words, stop words removed, `array-contains` on the longest typed word), then rank in the browser by fuzzy match, source tag and popularity. Debounce at about 250 ms and cache results for the session.
- Fetch a venue's **tees only when the venue is opened**.
- If the library grows past what token search handles well, move search to a hosted index later; the venue schema doesn't need to change.

---

## 8. Suggested order of work

Ship the two small bugs first: they are independent of everything else.

**Now (no schema or rules change)**
- C1: make the preview use the same course resolution as Save.
- F5: stop `close()` re-enabling page scroll while the round sheet is still open.

**Phase A: model, rules, migration** (nothing visible changes yet)
1. Add `roles`, venue/tee/rating-block shape, `ratingSet`, round snapshot fields, `myRatings`.
2. Write the rules and test them in the Firebase emulator, especially "can't forge `official`", "can't replace a higher source" and "can't edit others' ratings".
3. Migration script for the catalogue; lazy per-user migration for rounds.

**Phase B: Add Round sheet** (the biggest visible win)
4. One-sheet flow: search, tees, inline new course/tee, one batch write.
5. Settings control for rating set, and first-run prompt.
6. Preview that names source and set; handicap maths read round snapshots.

**Phase C: Course library**
7. *My courses* and *Find courses* tabs, source tags and filters, "apply to earlier rounds" prompt.
8. Scaled search (7.3) once the library is big enough to need it.

**Phase D: trust and community tools**
9. Admin tools: mark official, merge, rename, bulk import of official data.
10. Confirm / flag on shared values; friends' view consistency (6.5).
11. Later, if wanted: automatic promotion to *verified* via Cloud Functions.

---

## 9. Open questions

1. **Legacy ratings have no gender.** Proposed: keep them as an `unspecified` fallback used by either set until a proper value is added. Alternative: treat them all as men's. The first is more honest, the second is simpler. Which do you prefer?
2. **Who counts as verified, and how many people is that?** The design assumes a short, hand-picked list that you edit in the Firebase console. If you want people to earn it, that needs a server (Cloud Functions on a paid plan).
3. **Is it OK for an official or verified value to replace a community one?** Players' past rounds are protected by snapshots, so only their future rounds change. I'd say yes, but check you're comfortable with it, since a community contributor's number is gone from the shared view.
4. **Should "official" be possible for tees you add yourself, or only for imports?** The admin selector in 6.1 assumes you can mark your own entries official as you add them.
5. **9-hole rounds.** The sheet has a `Holes [18 | 9]` control. How should 9-hole rounds count: excluded from differentials for now, doubled, or scored against a 9-hole rating?
6. **Required in over-par mode?** I'd keep course and tee required (they feed stats and friends' recent rounds), with rating prompts hidden.
7. **Wording for the rating set.** "Men's / Women's rating table" is accurate to how ratings are published. If you'd like an "Open / not specified" option as well, say so.

---

## 10. Play → Rounds (nine-hole game rounds)


Different feature, same word "round". The flow is Play → Rounds → **Create a round** (name, tick friends) → round page → **Play or resume** → **Leaderboard**. There are no courses here: all invitees get the same seeded nine holes. Issues worth noting (`js/game/modes/rounds.js`):

- **Leaderboard doesn't update by itself.** Needs a manual *Refresh leaderboard* press, which reloads the whole round (`rounds.js:158`).
- **The list tells you nothing about status.** Each row shows only the title and creation date (`rounds.js:33-38`). It doesn't show whether *you* have finished, are partway, or haven't started, or how many others have finished. An "Awaiting you" / "In progress" / "Finished" label plus "3 of 5 finished" would make the list a to-do list.
- **Hole count and par aren't shown before you start.** The round page says "Nine holes" but not the course par total or any preview.
- **Round and handicap data are disconnected.** A finished game round never appears in the Rounds history and there's no (intentional) link to the handicap. That's probably correct, but nothing in the UI says so; one line on the create screen ("These don't count toward your handicap") would prevent confusion with the two meanings of "round".
- **Create screen order is fine** (name → friends → create) but the host can't change the friend selection later except through a separate *Invite more friends* screen reached from the bottom of the round page.

These are minor next to Section 3; I'd treat them as a later pass.
