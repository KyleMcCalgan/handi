# UI rework plan

Status: **steps 1 to 5 of section 7 are built (12 December 2026); the extras in step 6 are not.** What was decided and
what is left is in [section 9](#9-what-was-built-and-what-comes-next). This records the changes asked for after the course library work, what the
app does today (found by walking through it, with screenshots at desktop and phone width), a proposed direction for each,
and extra items that came up along the way. Each section ends with the decisions needed before building.

Contents
1. The sidebar
2. Calculation settings in more places
3. Repeated features: one home for each
4. Mobile walkthrough and redesign
5. Removing the "AI" look
6. Other things worth adding to the list
7. Suggested order
8. Decisions needed

---

## 1. The sidebar feels cluttered

**What is there today.** Ten destinations in four labelled groups, plus a status line:

| Group | Items |
|---|---|
| WORKSPACE | Overview, All rounds, Handicap forecast, Courses, Statistics, Play, Friends |
| ADMIN (admins only) | Course admin |
| GUIDE | How this app works |
| ACCOUNT | Settings, Sign out, and a "Signed in as … Your rounds and courses are saved to your account" note |

On top of that, the header of **every** page repeats two buttons (Score estimator, Add round), including Settings and
Course admin where neither makes sense. Seven of the ten items sit in one undifferentiated list, so nothing says which
are daily-use (Overview, Rounds) and which are occasional (Forecast, Statistics, Guide).

**Proposal.**

- **Six main destinations:** Home (today's Overview), Rounds, Courses, Analysis, Play, Friends.
- **Analysis** merges Handicap forecast and Statistics as two tabs of one page (Forecast | Statistics). They answer the
  same question ("how is my handicap moving, and why"), and today they share panels (see section 3).
- **Account menu** at the bottom, opened from a name/avatar button: Settings, Course admin (admins only), Help, Sign out.
  This removes three group headings and the signed-in note (the email moves into the menu header).
- **Drop the group captions** ("WORKSPACE", "GUIDE", "ACCOUNT"); with six items they add noise, not structure.
- **Page actions:** show Add round only where adding a round makes sense (Home, Rounds, Courses); never on Settings,
  Admin, Friends or Play. On phones it becomes a floating action button (section 4).
- Keep the Friends request badge.

**Done when:** a new user can name every destination at a glance; no page shows an action that does nothing there; the
sidebar fits a 700px-tall window without scrolling (it now scrolls inside itself when it does not; that fix is already
live).

---

## 2. Calculation settings in more places

**What is there today.** The mode switch ("Use Course Rating and Slope Rating") exists in exactly one place: a panel in the
middle of Overview. Yet it decides what every other page shows:

- the handicap number, the best/worst round, the charts and the "scores used" lists;
- which column the round history shows (Over par or Differential) and whether "Rate this tee" appears;
- whether the Add Round sheet asks for ratings at all;
- what the what-if estimators ask for (a gross score and a course, or an over-par number);
- what is sent to friends (and whether two friends' handicaps are comparable).

A banner explaining the mode is repeated on three pages (Overview, Forecast, Statistics) but none of them has the switch.
Related settings are also scattered: the rating table (men's/women's) is in Settings, the score-count rule (WHS table vs
custom "best X of Y") is on the Forecast page, and the mode is on Overview.

**Proposal.** Treat "how my handicap is calculated" as one concept with one shared component.

1. **One settings group** in Settings, "Handicap calculation": mode (segmented control, with a one-line explanation of each
   option), rating table, and score selection (WHS schedule or custom best X of Y). The Forecast page's selection panel
   and the Overview mode panel are replaced by a link to it, or by the same component shown inline.
2. **A compact status chip** in the header of Home, Rounds, Analysis and Courses, e.g. `Rating + slope · Men's · WHS`.
   Tapping it opens a small popover with the three controls, so the mode can be changed from the page that depends on it.
3. **Add Round sheet:** show the mode as a quiet line ("Scoring with Men's ratings") with a change link, since the sheet
   already asks for the rating table on first use.
4. **Courses page:** state at the top whether ratings currently affect the handicap ("Ratings are used" / "Ratings are
   not used while you are in Over par mode"), with the same chip.
5. **Replace the three banners** with one inline notice component that only appears when something is actually omitted
   (for example "1 round has no rating, so it is left out"), with a direct fix link ("Rate this tee").
6. **First run:** ask for mode and rating table together, once, instead of the rating table appearing mid-sheet.

**Done when:** the mode can be changed from every page it affects; there is exactly one definition of each control in the
code; the banner text exists once.

---

## 3. Repeated features: one home for each

I went through every page's panels (Overview 6, Rounds 1, Forecast 5, Statistics 13, Courses 1, Settings 6, Guide 8) and
the action buttons. These are the repeats:

| Feature | Where it appears now | Proposed single home |
|---|---|---|
| "What if I shoot…" estimator | Overview panel, the header "Score estimator" modal, Forecast "Scenario simulator" (three implementations of one idea) | **One estimator**: a single panel on Analysis → Forecast, opened as a modal from the header button anywhere. Overview shows only a small "What if?" link. |
| Counted scores / what drops off | Overview "Scores used in current estimate" and "Next rounds to exit"; Forecast "Counted scores — retirement watch" and "Current window exit order" | **Analysis → Forecast** owns the full lists. Overview keeps one short line: "Next score to drop off: 15 Oct (in 17 rounds)". |
| Handicap over time | Overview "Handicap trend"; Statistics "Handicap history" and "Scores across all qualifying rounds"; "Score differentials across rated rounds" | **One handicap chart** on Home; Analysis → Statistics holds the score charts, each chart defined once. |
| Summary cards (KPIs) | Overview: 4 cards. Statistics: 4 more cards, partly the same numbers (lowest differential) | One KPI row on Home. Statistics starts straight with charts and a single "Scoring summary". |
| Course statistics | Statistics: "Course breakdown", "Rounds by course", "Best and toughest courses"; plus the Courses page | **One "By course" section** (a sortable list), linking each row to its course in the library. |
| Mode explanation banner | Overview, Forecast, Statistics | One shared notice (section 2) |
| Add round | Header of every page, plus each course in the library | Header only on Home, Rounds, Courses; plus the per-course button (already one per course) |
| Help "i" buttons | Added automatically to almost every panel (`setupPanelInfo`) | Remove from panels; use a plain one-line description under the heading, and one "How is this calculated?" link per page |
| "Where to find things" | Guide page, duplicating the sidebar | Delete; replaced by clear navigation |
| Rating table / mode / score rule | Settings, Forecast, Overview | Section 2 |

**Method for finishing the audit before building:** make a table of every panel and button (page, name, data it shows, the
user question it answers). Any two rows that answer the same question get merged; any row that answers no question is
cut. The table above is the first pass; Statistics (13 panels) deserves the closest look and probably becomes 6–7.

**Done when:** each question in the app is answered in one place, and every other page links to it instead of redrawing it.

---

## 4. Mobile walkthrough and redesign

**Method (to do properly, with a real device):** walk every page at 360, 390 and 430 px wide and at 768 px, in portrait,
doing the real tasks: add a round, find a course, check the handicap, change the mode, send a friend request, play a
hole. Note taps that miss, text that is hard to read, anything that needs sideways scrolling, and how long each page is.
Record it as a checklist per page so it can be re-run after changes.

**Findings so far** (from screenshots; a real-device pass will add more):

- **Pages are very long.** Overview is about 2,500px of seven stacked cards; Statistics has 13 panels in one scroll.
  The most important thing (the handicap and what changed) is the first card, then it is a long list of equal-weight cards.
- **Tables clip on phones.** On Overview the "Scores used" table loses its last column ("Expires in"); on Statistics the
  course breakdown loses "Best". Users have to know to scroll sideways.
- **Charts are small.** Axis text is tiny, and the y-axis can repeat labels (13, 13, 12, 12; see section 6).
- **Empty states take whole panels** (for example "Recent form" shows a large blank card for one sentence).
- **Chrome is heavy:** every card has a heading, a badge and a circled "i"; the top bar plus page header takes the first
  ~200px before any content.
- **Tap targets** such as the tee-set chips, small buttons and the "i" circles are ~30px; 44px is the comfortable minimum.
- **Navigation** is a hamburger that opens a full menu; the main action (Add round) sits in the page header, not within
  thumb reach.

**Proposal.**

- **Bottom tab bar** on phones: Home, Rounds, **+** (Add round), Courses, More (opens Analysis, Play, Friends, Settings,
  Help). Replaces the hamburger menu.
- **Progressive disclosure:** each page shows one headline answer first (Home: handicap, what changed, last round and the
  next thing to do), then collapsible sections ("Trend", "Scores counted", "What if?"). Long pages (Statistics) become tabs
  or accordions with the first section open.
- **Cards instead of tables:** the round history becomes a list of round cards (course, tee, date, score, differential);
  "Scores used" and the course breakdown become compact rows with the extra columns in an expandable detail line.
- **Charts:** taller on phones, larger labels, fewer ticks, and a tap-to-inspect that shows the value in a readable strip
  under the chart.
- **Empty states:** one short line plus a direct action, not a full card.
- **Forms:** keep the Add Round sheet but make it a full-height sheet with the Save bar pinned to the bottom, number
  keyboards for scores, and larger radio rows for tee sets.
- **Creative touches that suit golf** (to choose from, not all): round cards styled like a scorecard line; a "course
  passport" view of the courses you have played; a short "since your last round" summary on Home; milestone moments
  (first round under a target, a new low differential); a shareable round card.

**Done when:** every page passes the checklist at 360px with no sideways scroll, no content below 14px, tap targets of 44px,
and Home answers "what is my handicap and what changed?" without scrolling.

---

## 5. Removing the "AI" look

The visual style has recognisable generic patterns. None is wrong on its own; together they read as templated. What to
change, with the specific instances in the app:

| Pattern | Examples now | Direction |
|---|---|---|
| Slogan-style taglines in matching rhythm | "Track every round. Understand every stroke." · "Know what drops off and what comes next." · "Golf by the numbers" · "Patterns and performance trends." · "Your performance at a glance" | Plain page names and, only where useful, one factual sentence ("Your last 20 qualifying rounds, newest first"). Often nothing. |
| Small spaced-out capital captions on everything | "PERSONAL GOLF ANALYTICS" above every page title; "WORKSPACE", "GUIDE", "ACCOUNT" in the sidebar | Remove from page headers; use captions only where a group genuinely needs a label. |
| Every section is a white, rounded, softly shadowed card | Nearly all panels on every page | Use cards for things you act on or compare (KPIs, a round, a course). Let charts, tables and text sit on the page with dividers. Vary radius and elevation by role. |
| A pill and a circled "i" on each heading | "Rating + slope", "Estimated index", the "i" next to every title | Cut the pills that restate the heading; remove the "i" circles (section 3). |
| Em-dash and jargon headings | "Counted scores — retirement watch", "Next rounds to exit", "Outside current count", "Replacement candidates" | Plain words: "Scores that will drop off", "Counted / not counted", "Scores that would replace them". |
| One green, tinted everywhere, with a gradient hero card | Sidebar, highlight card, pills, buttons, selected states all in the same green family | Keep green as the brand, add a second accent used sparingly (for warnings and the single primary action), and let neutrals do more of the work. |
| Heavy numerals and uniform icon-in-circle nav | Bold 800-weight KPIs; the same thin icon style for all items | One typeface scale with fewer weights; text-led nav with icons only where they help. |
| Symmetrical boilerplate microcopy | "Needs at least 6 rounds for a 5-round average.", "Nothing is deleted; rounds keep working." | Rewrite in the app's own voice, shorter and more specific, and say what to do next. |

The new library UI (source tags, chips, "Handi official / Community / AI found" pills) follows the same pill-and-card look
and should go through the same pass, keeping the tags since they carry meaning.

**Method:** a copy pass (read every string on every page; cut or rewrite anything generic or that restates its heading) and
a visual pass done together with the sidebar and mobile work, so the screens are only restyled once.

**Done when:** you cannot tell from the headings and captions alone that the screens were generated; each page has one
clear focal point.

---

## 6. Other things worth adding to the list

**Bugs and accuracy (small, should go first)**

1. **Chart axis labels repeat** (for example 14, 13, 13, 12, 12): tick values are printed with `toFixed(0)` in `lineChart`,
   so fractional ticks round to the same number. Choose "nice" integer or one-decimal ticks.
2. **The handicap can look lower than every score it is built from.** With three scores the estimate is 12.8 while the
   lowest differential is 14.8, because of the early-record adjustment (−2.0). The card should say so ("includes a −2.0
   early-record adjustment") instead of leaving it unexplained.
3. **"Qualifying rounds" counts rounds that cannot contribute** (a qualifying round with no rating counts in the number but
   not in the handicap). Show "4 qualifying · 3 scored".
4. **Round "course" in statistics ignores the tee**, so two different tee sets at one course are averaged together.

**Product gaps now possible because of the library**

5. **Course / playing handicap per tee.** With ratings and slopes stored per tee and gender, "how many shots do I get here?"
   (index × slope ÷ 113 + (rating − par)) can be shown on each tee in the library and in Add Round. Not an official course
   handicap (the app is an estimate), but very useful on the course.
6. **9-hole rounds.** Currently recorded but excluded. Support a 9-hole rating (or combining two 9-hole scores the way WHS
   does) so they count.
7. **Friends view consistency** (from the earlier review, not built): show best round in the same unit as the handicap, say
   whether a friend's handicap is on shared or custom ratings, and use course ids for "you've both played here".
8. **Play → Rounds list:** show your status (not started / in progress / finished) and how many have finished; refresh the
   leaderboard automatically instead of the manual button.
9. **Importing rounds from other apps.** Your screenshot had 18Birdies export tabs open, so if that is a plan: an importer
   (CSV/JSON → course, tee, date, score) matched against the library would make this much easier than it was before the
   library existed.
10. **Filters for Find courses** you mentioned wanting later: region or town, "has women's ratings", "has no rating yet",
    tee count. The browse list was built paginated so these slot in as extra query filters (each new combination needs an
    index).

**The AI found data**

11. **Review queue:** sort by region, show the source row from the GolfRSA list next to the value, approve a whole region at
    once, and record "reviewed by / on" so it is clear what has been checked.
12. **Resolve the known differences:** San Lameer (yours 71.6/130, list 72.0/143) and Waterkloof (yours 72.8/136, list
    72.8/132). Add the normal Amanzimtoti layout (the list only had a temporary one). Decide what to do with Central Durban
    and Greater Durban GC, which play Windsor Park.

**Quality and engineering**

13. **Automated checks on every push.** `npm test` and the emulator checks (rules, data layer, app flows) are run by hand
    today; a GitHub Action would run them for each push and block a broken deploy.
14. **Cache-busting by hand.** The `?v=` strings are bumped manually and were nearly out of step twice; generate them (or a
    content hash) at deploy time.
15. **`app.js` is ~1,700 lines and redraws every page on any data change.** Split it per page and render only the visible
    page; this also helps battery and speed on phones.
16. **Replace `alert`, `confirm` and `prompt`** (errors, "apply to earlier rounds?", the flag note) with in-app dialogs that
    match the design and work well on phones.
17. **Show saving / offline state.** Writes are fire-and-forget; if one is rejected the user only sees a pop-up. A small
    "Saving… / Offline / Could not save, retry" indicator would be more honest.
18. **Accessibility pass:** contrast of the grey hint text, focus traps in dialogs, keyboard use of chips and list rows, text
    alternatives for charts (a data table behind each chart), respecting reduced motion.
19. **Refresh the Guide** for the library, tags and tee sets, and fold its content into contextual help where possible
    (section 3).

**Operations and trust**

20. **Sign-in hygiene:** the Firebase CLI sign-in used for the migration and deployment is still saved on the development
    machine; run `firebase logout` when it is not needed.
21. **Abuse limits for the shared library:** anyone can add unlimited courses and fill empty ratings. Fine for now; if the
    user base grows, consider rate limits and automatic promotion of trusted contributors (both need Cloud Functions on a
    paid plan).
22. **Back up the library** (export courses, tees and history) alongside the existing personal backup.

---

## 7. Suggested order

| Step | Contents | Size |
|---|---|---|
| 1. Quick fixes | Chart axis labels, early-record explanation, "4 qualifying · 3 scored", per-tee course stats; remove the "i" buttons; copy pass on headings and taglines | S |
| 2. Calculation settings | Section 2: one component, Settings group, header chip, shared notice | M |
| 3. Consolidation and navigation | Section 3 audit table, merge Forecast + Statistics into Analysis, six-item sidebar and account menu, one estimator | L |
| 4. Mobile | Bottom tab bar, round and table cards, progressive disclosure, pinned Save bar, real-device walkthrough | L |
| 5. Visual refresh | Section 5 (cards, captions, accent, type) applied once on top of the new structure | M |
| 6. Extras | Section 6 product items as separate small projects (course handicap, 9-hole, importer, review queue, CI) | each S–M |

Doing steps 3, 4 and 5 in this order means each screen is redesigned once, not three times.

---

## 8. Decisions needed

1. **Analysis page:** merge Forecast and Statistics into one page with tabs (my recommendation), or keep two pages and just
   trim them?
2. **Play and Friends:** keep them as main destinations, or move Play under "More" on phones?
3. **Phone navigation:** bottom tab bar with a central Add round button (my recommendation), or keep a menu button?
4. **Mode wording:** keep "Over par" / "Rating + slope", or use plainer names such as "Simple" / "Course-rated"?
5. **Statistics depth:** how many of the 13 panels do you actually use? Anything you never open is a candidate to remove.
6. **Visual direction:** stay with green and soften the generic patterns (my recommendation), or explore a different
   palette and typography?
7. **Priority:** which of the section 6 product items (course handicap, 9-hole, importer, friends consistency) should come
   before the UI rework, if any?

---

## 9. What was built and what comes next

**Decisions** (they override the proposals above):

- Analysis merges Forecast and Statistics. Statistics went from 13 panels to 7.
- Phones have a bottom bar (Home, Rounds, +, Courses, More) that hides on scroll. The desktop menu stays.
- Mode names are unchanged. The mode is a two-option switch at the top of every page it affects.
- The look is kept (green, cards, highlight card, font). Only filler was removed: captions, slogans, headings in
  jargon, repeated pills and banners. The "i" circles stay, smaller, opening a short pop-up.
- Course handicap was added from the extras list, and "since your last round" and scorecard-style round lines.

**Next, in this order:**

1. Small changes to the new screens:
   - Target score on the estimator: "what do I need to shoot to reach 14.0?"
   - Round lines show a label only when a round does **not** count, instead of "Qualifying" on nearly every one.
2. Course passport, milestones, shareable round cards (chosen with the phone extras).
3. The other ideas raised afterwards: goal tracker, records board, year in review, calendar view.
4. The rest of section 6: automated checks on push, friends consistency (needs a rules change), Play round status,
   library filters, admin review queue, in-app dialogs, saving/offline indicator, 9-hole scoring, importing from
   other apps (needs a sample export), accessibility pass, splitting up `app.js` further, library backup.

**Still to check by hand:** a walkthrough on a real phone.
