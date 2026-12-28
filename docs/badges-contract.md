# Contract: badges

What every part of the badges must do, so that they can be built side by side. The plan is [`badges-plan.md`](badges-plan.md).
Names, grades and numbers are **code** already: `js/badge-list.js`. Where this file and the plan differ in detail, this file wins.

## 1. Files and who writes them

| File | What | Written by |
| --- | --- | --- |
| `js/badge-list.js` | The 57 badges and shared helpers. No imports. **Do not change it: ask the lead** | Lead (done) |
| `tests/badges-sample.js` | Sample data, also for the browser | Lead (done) |
| `js/badge-art.js`, `css/badges.css` | Every picture, frame and look, and the CSS of every class in section 6 and 7 | Artwork |
| `js/badges.js`, `tests/badges.test.js`, `tools/badge-trial.mjs` | The rules, and the trial run | Rules engine |
| `js/badges-view.js`, `js/badges-moment.js`, `js/sound.js`, `tests/badges-view.test.js`, `tests/badges-moment.test.js` | Pages and the moment after a round | Screens |
| `js/played.js`, `js/played-keeper.js`, `js/played-firebase.js`, `tests/played.test.js`, `firestore.rules`, `tools/course-rules-check.mjs`, and the note's part in `js/live-view.js`, `js/live.js`, `js/join-view.js`, `js/round-sheet.js`, `js/course-data.js`, `js/scorecards-firebase.js`, `js/profile.js`, `js/social.js` and their tests | The `played` note and what friends read | Data |
| Everything else (`app.js`, `index.html`, `friends.js`, `friends-list.js`, `round-detail.js`, `celebrate-view.js`, `help.js`, `legal.js`, docs) | Connecting it | Later, one agent |

House style: ES modules, no build step, no dependencies, two spaces, single quotes, long lines are fine. A file starts with a comment
saying what it is. Plain English in every text a player sees, British spelling. Every import of a local file ends in the current
`?v=` stamp (copy it from another file). **Never run `npm run bump`**, the lead does. Any text from a person is escaped.

## 2. Words

- **Grade**: 1 Common, 2 Rare, 3 Epic, 4 Legendary; 0 not earned.
- **Counts**: `[common, rare, epic, legendary]`. **All counts**: `{ greens: [24, 11, 3, 0], … }`, only badges earned at least once.
- **Round**: the shape of `rebuild()` in `js/app.js`, `{ id, date, course, courseId, tee, teeId, holes, score, par, rating, slope,
  qualifying, holeScores, putts, fairways, lost | lostTotal, scorecardId, counted, played }`. `holeScores` are **against par**.
  Missing lists are null. `played` is the stored note or null.
- Rounds are always given **oldest first**, by date and then id. That order is the truth; do not sort again.

## 3. The note `played` on a round

`users/{uid}/rounds/{id}.played`, a map. Every key is optional, but it is never empty.

| Key | Value | Meaning |
| --- | --- | --- |
| `mode` | `'differential'` or `'overPar'` | how the three numbers below were worked out |
| `best`, `of` | whole numbers 1 to 20 | only with custom selection: best X of the latest Y |
| `before`, `after` | number with one decimal | the handicap going into the round and just after it. Left out when there was none |
| `value` | number with one decimal | what the round counted as in that mode (`valueOf` with `counted`). Left out when it has none |
| `players` | 1 to 4 | players on the card |
| `scored` | 0 to 3 | others whose score this player kept: for the card's owner, the other players with a full 18 or 9 (`scoreFields` not null); 0 for anybody who joined |
| `handi` | 0 to 3 | others on the card with their own Handi: claimed places, and for a joined player also the owner. Left out while unknown |
| `game` | a `type` of `FORMATS` | only when the game was finished: `standing({ ...card, status: 'finished' })?.done` |
| `won` | bool | with `game`: this player is in the **only** leading row, and there is more than one row. A shared lead, a halved match and a game played alone are not a win. In pairs both win |
| `minutes` | 45 to 720 | how long the round took: `roundMinutes(card)` in `js/live.js`, from making the card to the first score on the last open hole. Left out when it is not known, when it is not believable (under 5 or over 40 minutes a hole: filled in afterwards, or left open), and when the player saves only one nine of 18 |
| `sections` | text such as `'52,41,,45,47,39'` | how long every three holes took, in whole minutes, by their place on the card: 6 parts for 18 holes, 3 for nine, each 12 to 120 or empty when it is not known, and never all empty. `sectionMinutes(card)` in `js/live.js`, from `times` on the card. Only together with `minutes`. No badge uses it: it is for Analysis → Pace |

`mode`, `best`, `of`, `before`, `after` and `value` are the **handicap part**, for qualifying 18-hole rounds only. It is there (at least `mode`) on every
one of them. `players`, `scored`, `handi`, `game`, `won`, `minutes` and `sections` are the **card part**, only for rounds from a scorecard. A round with neither
has no note.

**When it is written**

1. *A new round from a card* is saved with the card part, by the scorer (`live-view.js`) and by somebody who joined (`join-view.js`).
2. *Correcting a card* replaces the card part of the owner's round, but `handi` never goes down.
3. *Editing a round* in the app keeps its note (`round-sheet.js`). `roundData()` writes a valid note and drops an invalid one.
4. *Filling in*: the keeper adds what is missing: the handicap part with the settings of today, and the card part while the card
   exists. It writes with `updateDoc` of the field `played` only, and touches nothing else. **A value that is there is never changed**
   by filling in, so doing it twice, or on two phones, changes nothing. The one exception is `handi`, which may go **up** for rounds
   of the last 14 days, because friends often join a finished card.
5. *Following a correction*: when a round is added, edited, deleted or restored, later rounds went in with another handicap. The keeper
   works out the handicap part again for the changed round and every later one, each **with its own stored settings**
   (`mode`, `best`, `of`), and writes only the ones that differ. Never at start-up, only when a change is seen while the app is open.
   A change to nothing but `played` is not a change. So changing the settings moves nothing, and correcting a round corrects the badges.

**An old version drops the note** when it edits a round, because it writes the whole round. So the card part is also kept in
`users/{uid}/game/badges`, field `kept`, a map from round id to card part. Filling in takes it from the card, else from `kept`.
The handicap part is worked out again.

**Nothing waits for these writes.** `completeNotes()` gives every round its whole note in memory, stored or not, and the badges use that. So
badges are right offline, on the first visit and in the moment after a round.

### `users/{uid}/game/badges`

`{ pins: [up to 3 ids], seen: true, kept: { [roundId]: card part } }`, always written with `{ merge: true }`. An old version never writes it, so pins are
safe there. `seen`: the first-visit summary was shown. It is deleted with the account already (`game` in `delete-account.js`).

### `js/played.js` (pure)

```
validPlayed(v) -> bool                         exactly the table above
cardPart(card, player, claimed) -> part        claimed: places (0–3) held by an account, or null when unknown. The owner's place 0 counts
handicapParts(rounds, settings, strokeIndexOf, own = null) -> Map id -> part      own: Map id -> { mode, best?, of? } to use instead of settings
completeNotes(rounds, { settings, strokeIndexOf, cardOf, kept }) -> Map id -> note     cardOf(round) -> { card, player, claimed } | null
missingNotes(rounds, sources, { now }) -> [{ id, played }]    the rounds whose stored note lacks something, with the whole note to store
followingNotes(before, after, { strokeIndexOf }) -> [{ id, played }]   point 5; before and after are lists of rounds
toKeep(rounds, kept) -> { [id]: card part }        what `kept` lacks or has wrong
```

When every stored note is complete, `completeNotes` must not work out a single handicap (it runs when the app opens).

### `js/played-firebase.js`

`watchBadges(uid, changed, failed)` gives `{ pins, seen, kept }` with defaults, through `listenAgain`. `saveBadges(uid, patch)`. `writeNotes(uid, list)`: batches of 100,
and if a batch is refused, one by one, so one bad old round never holds up the rest. `claimedOn(cardId)` -> places.

### `js/played-keeper.js`

```
createKeeper(host) -> { start(uid), stop(), changed(), notes(), pins(), seen(), loaded(), setPins(ids), markSeen(), forget(roundId), flush() }
host: rounds() oldest first · settings() · strokeIndexOf(round) · ownCards() | null · joinedCards() | null · ready() · changed()
```

- `changed()` is called by the app after every change to rounds, settings, cards or courses. It is cheap: the work is put off until the browser is idle.
- `notes()` -> Map id -> note. Kept until something changes, worked out only when asked for.
- `ready()`: signed in, rounds and settings confirmed by the server, status `online`, and the courses (stroke indexes) loaded. Filling in waits for it, and for
  both lists of cards; following a correction does not wait.
- `ownCards()` and `joinedCards()` are the lists of `live.cards()` and `joining.cards()` (a joined card has `entry.player`).
- `host.changed()`: pins, `seen` or the notes changed, draw again.
- Until `watchBadges` has answered, `loaded()` is false and nothing is filled in from `kept` or written.

### What friends read: `sharedStats/{uid}`

Two new fields, both optional: `badges`, the text of `encodeCounts()` (at most 2500 characters, left out when empty), and `pins`, the list the player picked (left
out when empty). `buildShared({ …, badges, pins })` in `js/profile.js` adds them; `updateRounds({ …, badges })` in `js/social.js` gets `badges` as a
**function** returning `{ badges, pins }` and calls it only when publishing.

### `firestore.rules`

- `validRound`: `played` allowed, optional, checked by `validPlayedNote`: only the known keys, right types and ranges, `mode` when any of the handicap part is there,
  `won` only with `game`, not empty. A round without it stays valid (old phones).
- `game/{docId}`: also `badges`.
- `validShared`: `badges` is a string, at most 2500, that matches `^[a-z]{2,12}( [0-9]{1,5}){4}(,[a-z]{2,12}( [0-9]{1,5}){4})*$`; `pins` a list of 1 to 3, each entry a string
  matching `^[a-z]{2,12}$`. Without them stays valid. Mind the 1,000 steps: check the largest summary.

## 4. The rules engine, `js/badges.js` (pure)

```
evaluate(rounds, { parsOf, venueOf, notes }) -> { byRound, badges, counts }
  parsOf(round)   the course's pars or null. 9 pars on an 18-hole round are played twice; any other length is null
  venueOf(round)  the course's id. Without one, the course's name in lower case
  notes           Map id -> note (completeNotes). Missing: round.played
  byRound         Map round id -> [{ id, grade, n, detail }], only rounds that earned something, hardest first, then the plan's order
  badges          Map badge id -> { counts, grade, count, first, last, grades: [{ count, first, last } | null × 4], rounds: [{ id, date, grade, n }] newest first }
                  first and last are { id, date } of rounds; grade and count are topGrade and topCount
  counts          all counts, for encodeCounts
```

`n` is how many times this round earned that grade: 1, except for `each` badges. An `each` badge can be in a round once **per grade** (Bounce Back). All others once, at
the highest grade. `detail` is a short fact for the round's page, such as `9 greens`, `34 putts`, `holes 4 and 11` (`each` badges: the holes), or `''`.

One pass, no quadratic work: 500 rounds well under 30 ms on a laptop. It never throws on odd data: a list of the wrong length counts as missing.

### Conditions

**Golf badges** (groups scoring, holes, greens, fun) only look at **qualifying 18-hole rounds**. "Earlier" and "the last round" mean among those.
`h` are the 18 hole scores against par, `strokes = par + h`. `U`: putts known on **all** 18. A badge whose needs are missing is not earned, and does not count as a miss.
`at` is in `badge-list.js`; a grade is reached with `value >= at`, unless it says otherwise.

| Badge | Condition |
| --- | --- |
| barrier | par ≥ 68 and `score < at` |
| under | note has `before` and `value`: `before − value ≥ at`, rounded to one decimal |
| club | note has both: `before > at` and `after ≤ at`. The hardest one crossed. A first handicap (no `before`) earns nothing |
| newlow | note has `before` and `after`, and `after` is lower than every handicap (`before` and `after`) of earlier rounds with the same `mode`, and than its own `before` |
| best | at least 5 earlier rounds, `score − par` lower than all of them |
| coursebest | at least 2 earlier rounds on the same course and tees, `score − par` lower than all of them |
| ontheup | a run of rounds with `score − par` lower than the round before. **The first round of the run counts**, so 3 means three rounds, two improvements |
| red | `score < par` |
| ace | `strokes = 1` (needs pars). Such a hole is not also an eagle, albatross or chip-in |
| birdie, eagle, albatross | `h = −1`; `h = −2`; `h ≤ −3`. An ace is left out when pars are known |
| haul, streak, set | holes with `h ≤ −1`: how many; the longest run; at least one on a par 3, a par 4 and a par 5 |
| pars, train | holes with `h ≤ 0`: how many; the longest run |
| clean | the worst `h` is `≤ at` |
| bounce | `h ≤ −1` on a hole right after one with `h = 1` (Common), `2` (Rare), `≥ 3` (Epic). Hole 10 follows hole 9 |
| start, finish | every hole of the first / last `at` has `h ≤ 0` |
| wind | sum of `h` on the front − sum on the back `≥ at` |
| short | par 3s with `h ≤ 0`: 2, 3; Epic: at least 4 par 3s and all of them |
| big | par 5s with `h ≤ −1` |
| greens, scrambler | `greensHit()` true: how many; false and `h ≤ 0`: how many |
| fairway | `'centre'` on holes that are not par 3. Not every hole has to be recorded |
| putter, silky, threeputt | holes with `putts ≤ 1`; total `≤ at`; holes with `putts ≥ 3` |
| nothree | no hole with 3 or more on a whole nine; on all 18 |
| chipin | `putts = 0`, not an ace. **Without pars, a hole with `h ≤ −2` is left out**, because it could be an ace |
| ball | run of rounds with 0 lost (`lostOf`). A round that was not counted is passed over |
| snowman | holes with `strokes = 8` |
| donor | balls lost in the round |
| bogeys | longest run of `h = 1` exactly |
| coaster | some `h ≤ −1` and some `h ≥ 3` |
| mirror | the same strokes on both nines |
| again | the same `score` as the last round |

**Handi badges** look at **every round**, 9 holes and not qualifying too, unless it says 18.

| Badge | Condition |
| --- | --- |
| keeper, company | note `scored`; note `handi` |
| detail | 18 holes; putts on all 18; `lost` by hole; a fairway on every hole that is not a par 3. Without pars every hole needs a fairway |
| pace | 18 holes; note `minutes` `< at` (270, 240, 210, 180) |
| game | note has `game` |
| bragging | run of won games. A round without a game is passed over; a game not won breaks it |
| collector | different `game`s so far reaches 5, 10, 14. After 14 it starts again with none |
| explorer | the first round on a course; the grade is by how many courses that makes: 1–9, 10–24, 25–49, 50 and up |
| home | the number of rounds on this course is exactly 10, 25, 50, 100. Nothing after that |
| regular | the number of all rounds: a multiple of 100, else 50, else 25, else 10 |
| trot | run of weeks (Monday to Sunday) with a round, earned by the first round of the week that reaches it. A week without one breaks it |
| bug | rounds in a calendar month. **One badge a month**: the round that reaches the next grade has it, and the earlier round no longer does |
| weekender | the round that completes a Saturday and its Sunday. Once a weekend |
| double | the second round on a date. Once a date |
| opener | the first round of a calendar year |
| festive | the first round from 24 December to 1 January. Once a winter |
| months | the round that completes all 12 months of a calendar year |
| full | 18 holes, note `players` = 4, `won`, and the condition of `detail` |

**Runs** (ontheup, ball, bragging, trot): earned when the run is exactly 3, 4, 5… as in `at`, not by the rounds in between. After the last grade the run starts
again at 0, so the next round is its first. For ontheup the next round is then number 1, whatever its score.

Dates are plain text `YYYY-MM-DD`; work with them in UTC so no time zone moves a day.

### Trial run, `tools/badge-trial.mjs`

Made-up players with a seeded generator: handicaps about 5, 15 and 28, 40 players of each, 60 rounds in two years, hole by hole, with believable greens, putts, fairways, lost balls,
courses (par 70 to 73, real mixes of par 3, 4 and 5), some 9-hole rounds, and scorecards with others and games on a third of them. First check that the made-up golf looks real (score, spread,
greens, putts, birdies, doubles per round for that handicap) and print that too. Then for each badge and grade: the share of rounds, and how often in 30 rounds. Goals for the
player of 15: Common in most rounds **taken together** (not every badge), Rare about one round in five, Epic a few times a year, Legendary something to tell people about. Report what clearly misses.
It is kept as a tool, like `tools/balance.mjs`.

## 5. Sample data

`tests/badges-sample.js`: `ROUNDS` (oldest first), `PARS`, `PARS_OF`, `VENUE_OF`, `RESULT` (what `evaluate` gives, in its shape, written by hand and not matching `ROUNDS` in every number), `FRIEND_BADGES` and `FRIEND_PINS`.

## 6. The artwork, `js/badge-art.js` and `css/badges.css`

Pure strings, works in Node without a DOM. All ids inside an SVG are unique per call, because many are on one page.

```
badgeHTML(id, { grade, count = 0, ring = false, size = 'm', plate = true, quiet = false, moves = false })
tierArtHTML(id, { grade, count = 0, locked = false })     the big badge of one tier's card, for a <button>
TICK, LOCK                                              the two marks, as SVG
MOMENT = { 1: { sound, closes }, 2: …, 3: …, 4: … }       ms from the start
momentHTML({ best, beside, more, still })
```

- `badgeHTML` gives `<span class="bdg g0…g4 s|m|l|xl" role="img" aria-label="Greens, Epic, 3 times">…</span>`; the label is `spokenBadge()`. `quiet`: `aria-hidden="true"` in place of role and label, where the name stands beside it.
  Sizes: `s` 28 px (beside a name), `m` 72, `l` 104, `xl` 176. An unknown id gives `''`.
- Grade 0 is grey, still recognisable. Frames differ in **shape**, not only colour: Common a flat enamel disc, Rare a silver rim and two colours, Epic a gold rim with a slow shine, Legendary dark with moving gold light.
- The plate shows `×3` from 2 up, on the lower edge. Its look is `plateOf(count)`. With `ring`, a ring outside the frame is filled by `ringPart(count)`. At size `s`: plate, no ring.
- Badges of the group `handi` are green in every grade and carry Handi's flag, so they read as a set.
- Each of the 57 pictures says what the badge is, at 72 px, and can still be told apart at 28 px. No letters that a screen reader or translator would miss, numbers are fine.
- No filter or blur that is slow on a phone; at most transforms and opacity are animated. On the overview only the shine of Epic and Legendary moves; on one badge's page only the open card does (its entrance, the picture's movement, then one faint one: a float, or that shine). With `prefers-reduced-motion`, or inside `.still`, nothing moves.
- **Movement inside a picture.** Every picture has parts marked with `mv(kind, vars, inside)` in `js/badge-art.js`: `<g class="pm pm-<kind>" style="--x --y --r --d --t --o">`. `badgeHTML` takes the classes off again unless `moves` is true, so at rest every badge is the same drawing and carries no animation class. Each part ends where it is drawn. They run on the big badge of the open card (`.bd-slide.play`) and on the best badge of the moment (`.bm-show .bm-face`), once, in about a second and a half. A transform of the drawing itself stays on a group of its own: CSS moves only the `pm` wrapper.
- **Nothing is cut.** A picture stays inside its `viewBox` through its movement, and what stands round a big badge (rays, beams, halo, stars, flecks) fits inside its card at 320 px.
- Colours: the theme in `css/styles.css` (`--green`, `--gold`, `--panel`, …). The app has only a light theme.

### Classes

`css/badges.css` has the looks of all of these. Screens writes exactly this markup.

```
Badges page
<div class="bp">
  <section class="panel bp-first">                   first visit, once
    <h2>Your 86 rounds earned 41 badges</h2> <p>…</p>
    <div class="bp-row">{badge l} × up to 5</div> <button class="btn primary">See them all</button></section>
  <section class="panel bp-pins"> <h2>Beside your name</h2> <p>…</p> <div class="bp-row">{badge m} × up to 3</div></section>
  <p class="bp-sum">…</p>
  <section class="panel bp-group"> <h2>Scoring <span>5 of 8</span></h2>
    <ul class="bp-grid"> <li><a class="bp-badge [off]" href="#badges/greens">{badge m, ring}<strong>Greens</strong><span class="bp-top">9+</span><span class="bp-lower">6+ ×11 · 3+ ×24</span></a></li> </ul></section></div>
       `off`: not earned; then .bp-top is left out and .bp-lower says what the first grade takes

One badge
<div class="bd"><a class="link-btn back-link" href="#badges">‹ Badges</a>
  <section class="panel bd-hero"><h2>Greens</h2><p>line</p><p class="hint">needs</p>
    <div class="bd-tiers [one]" role="group" aria-roledescription="carousel" aria-label="Greens tiers">
      <div class="bd-view"><div class="bd-track">                        native scroll-snap; one slide for each grade the badge has
        <div class="bd-slide g1 [locked] [skipped] [on]" role="group" aria-roledescription="slide" aria-label="Common, 1 of 4, unlocked">
          <span class="bd-worn">Your badge</span>                        the highest grade only
          <button class="bd-press" data-bp="press" data-grade="1">{tierArtHTML}</button>   tabindex -1 unless `on`
          <strong class="bd-tier">Common</strong><span class="bd-takes">3 greens in regulation</span>
          <span class="bd-state">Unlocked<b class="bd-times">×24</b></span><span class="bd-note">First … · last …</span></div>
      </div><button class="bd-arrow prev">‹</button><button class="bd-arrow next">›</button></div>    for a mouse only
      <div class="bd-rail"><button class="bd-tab g1 [off]" data-bp="tier" data-grade="1" [aria-current]>{badge s}<span>Common</span><i class="bd-mark">tick or padlock</i></button></div>
      <p class="bd-sum">2 of 4 tiers unlocked</p><p class="sr-only bd-said" role="status"></p></div>
    <p class="bd-next">Next: Legendary, 12 greens in regulation</p> <button class="btn">Show beside my name</button></section>
  <section class="panel bd-list"><h2>Epic rounds</h2>[<label class="toggle bd-others"><input type="checkbox" data-bp="others"> Include non-qualifying rounds</label>]<ul class="bd-rounds"> <li><a href="#rounds/{id}"><span>course</span><span class="hint">date</span>[<b>×2</b>]</a></li> </ul><button class="btn" >Show more</button></section></div>
       A badge with one grade: one card, no arrows, rail or summary, and the list is called Rounds.
       The list has the rounds of the open tier only. The switch is there when one of them does not qualify, and starts off.

Earned in this round
<section class="panel rb"><h2>Earned in this round</h2><ul class="rb-list"> <li><a href="#badges/greens">{badge m, count = n}<strong>Greens</strong><span class="rb-grade g3">Epic</span><span class="hint">9 greens</span></a></li> </ul></section>

A friend's badges
<section class="panel fb"><h2>Badges</h2><p>…</p><ul class="fb-list"> <li>{badge m}<div><strong>Greens</strong><span>Epic</span></div><span class="fb-mine">You: Rare ×4</span></li> </ul></section>
Beside a name
<span class="pins" role="group" aria-label="Badges">{badge s} × up to 3</span>
```

### The moment

The layer and its timing are of Screens; everything inside comes from `momentHTML`. Screens: `<div class="bm-layer g3 [still] [leave]"><div class="bm" role="dialog" aria-modal="true" aria-label="Badges"> <div aria-hidden="true">{momentHTML}</div> <p class="sr-only" role="status"></p> <div class="bm-acts"><a class="link-btn" href="#rounds/{id}">All 9 badges</a><button class="btn bm-done">Done</button></div></div></div>`

- `best` and each of `beside` (up to 3): `{ id, grade, count, kind, ring }`. `kind`: `'new'` · `'upgrade'` · `'ring'` (it filled its ring: `ring` is the number) · `'again'`. `more`: a number.
- Words by kind, above the best badge: "New badge", "Now Epic", "Birdie, 50 times", "Again, 4 times now". Below: the name, the grade and what it took. Beside: small, with name. Then "and 6 more".
- Common: in a row, no wait. Rare: flips over. Epic: a card of its own with gold flecks. Legendary: the full screen, dark, with a scene of its own.
- `closes`: 4000, 5000, 7000, 9000 ms. `sound`: when the sound starts, to match the picture. Both may be tuned by Artwork.

## 7. Screens

```
js/badges-view.js
  createBadgesPage(root, host) -> { show(id = ''), render(), leave(), reset() }
      host: result() (evaluate) · rounds() · pins() · setPins(ids) · seen() · markSeen() · loaded() · dateShort · toast(text)
  roundBadgesHTML(items)                              items of byRound; '' when there are none
  friendBadgesHTML({ name, theirs, pins, mine })      theirs and mine are all counts; '' when they have none
  pinsHTML(pins, all, { quiet = false })              pinsToShow() at size s
js/badges-moment.js
  momentFor(after, before, id, sameDay = []) -> { best, beside, more } | null      after and before are results of evaluate, with and without the round
  createBadgeMoment(host) -> { adding(id), check(), close(), reset() }
      host: rounds() · resultWith(rounds) -> evaluate · after(fn): runs fn when no handicap celebration is on screen, at once if there is none
```

- **The page** has the address `#badges`, one badge `#badges/{id}`; an unknown id shows the page. The first-visit summary shows while `seen()` is false and `loaded()` is true, the button or leaving the page
  calls `markSeen()`. With no rounds: a friendly empty page that still shows every badge in grey.
- **The tiers of one badge**: a card each, swiped (CSS scroll-snap, no script needed) or gone to by the rail, the arrows or Left and Right. It opens on the highest unlocked grade, else the first. A card is
  *unlocked* (×count with the ring, first and last date), *locked* (its real frame, dimmed, with a padlock and what it takes) or, for a lower grade passed over, *not earned on its own* ("You already have a higher one.").
  The open card's badge moves once when the card becomes open and again on each press (with `playBadge(grade)`, only when unlocked); a locked one only shakes its padlock. A redraw keeps the open card, and replays nothing; another badge starts afresh.
- **Pins**: "Show beside my name" / "Stop showing beside my name" on an earned badge. With three picked the button says "Show beside my name", is `aria-disabled`, and explains "You have three already. Stop showing one first."
- **Order on a friend's page**: hardest first. The viewer's own grade and count beside each; "You: not yet" without one. Badges that only the viewer has are not listed.
- **The moment** plays only for a **new** round (`adding(id)`, the same three pages as the handicap celebration) with `isRecent()` of `js/notify.js`. Not for edits. It waits for the round to appear at most 10 seconds,
  and is not shown over an open window (`.dlg-backdrop, .modal-backdrop.show`). Model it on `js/celebrate-view.js`: focus, Escape, a tap anywhere closes after 300 ms, the focus goes back.
- **What it shows**: items of the round, with their kind. `new`: no count of the badge in `before`. `upgrade`: a higher grade than its top grade in `before`. `ring`: the count of its **top** grade reached a round number (`isRing`), when the round earned
  that top grade; for `each` badges when it passed one. Else `again`. **Common `again` items are never on the screen, and are not counted in `more`**. Order: new and upgrade together, then ring, then again; within these the higher grade first, then the plan's order. None left: null, nothing plays. Badges that other rounds of the same date have with the new round and did not have without it count as its own (rounds of one day have no known order), and no badge is listed twice.
- `count` in a moment is how often that grade has been earned now.
- **Sound**: `playBadge(grade)` in `js/sound.js`, made like `playDrop`: nothing for Common, a short one for Rare, longer for Epic, the longest for Legendary. It follows `soundOn()`. `check()` runs outside a tap; the existing `wake()` on the save buttons covers that.
- **Reduced motion**: class `still`, everything at once, `momentHTML({ still: true })`.

## 8. Privacy

Hole scores stay private. Friends see the badges with their counts, joke ones too. They do not see from which round a badge came. Help and the privacy page say this.

## 9. Speed and offline

Nothing about badges runs before the app is on screen. `evaluate` runs when something asks for it: a page with badges, publishing (2 seconds after a change), a new round. Its result is kept until the rounds change. Everything works without a connection.
