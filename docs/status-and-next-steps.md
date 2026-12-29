# Status and next steps

Last updated 29 December 2026. The live site is version `20261229-6`. The published Firestore rules match `firestore.rules`.

## Done

### Scramble, and stats for six more games (29 December 2026)

Published 29 December 2026, version 20261229-6, the Firestore rules before the site: `validFormat` has the type `scramble`, with longer `marks`.

| Area | What exists now |
| --- | --- |
| Scramble | Two to four players as one team against the course, or two against two. One score for the team, on the card as the same strokes for each of its players. Rules, allowances and marks: `game-formats-plan.md`. |
| Whose shots | After the score the hole screen asks for each stroke whose it was, one tap each. Always optional: a hole counts without it. `js/scramble.js`, `js/scramble-view.js`. |
| Nobody's round | A scramble is never saved or offered as a round, and never counts for a handicap, badges, hole stats, or strokes and holes in Head to head. Friends who follow see how far it is, not a score. Two against two does count as a game won. Once a score is in, a game cannot change to or from a scramble. |
| Older versions | A phone that has not updated yet does not know the game: it shows an ordinary card, and could offer the team's score as a round. |
| Stats of a game | Stableford, strokeplay, Nassau, best ball, sixes, bingo bango bongo and scramble have a file each in `js/stats/`, for the scorecard and the Games tab. `js/stats/index.js` says what a file has: another game needs one file and one line there. Without stats: high-low, vegas, nines, rabbit, against par. |
| Choosing a game | The Games tab has one button that says which game is shown, and opens a list of those you played, most rounds first. |

### Stats of the games (29 December 2026)

Published 29 December 2026, version 20261229-4.

No new data, no extra reading and no new Firestore rules: everything is worked out from the scorecards.

| Area | What exists now |
| --- | --- |
| The facts | `gameFacts()` in `js/game-facts.js`: what happened in a game of wolf, skins or matchplay, hole by hole. Everything below counts it up. To add a game: its facts there (`TOLD`), then the two below. |
| On a scorecard | Under the holes of the game, from three holes on, during a round too. Wolf: where the points came from, who picked whom, the record as the wolf. Skins: the pots, and the scores that won them. Matchplay: the lead hole by hole, runs, and whose score counted in pairs. `js/game-card-stats.js`, `js/game-card-stats-view.js`. |
| The Games tab | Analysis -> Games (`analysis/games`): Overview over every kind of game, and a part each for Wolf, Skins and Matchplay. `js/games-record.js`, `js/games-record-view.js`. |
| What counts | Finished scorecards you played on, with the game played out. A game with a hole missing is left out, and Overview says how many. |
| Who is who | You by your place on the card, everybody else by the name on it, because most never link an account. "Jamie" and "Jamie S" are two people. |
| Points | Wolf points are only added up over rounds played for the same points. Who won never comes from points, because a group can make a win worth nothing. |
| Best and most | Only from three games or eight holes on, and not when it is shared. |

### Sharing at any time (29 December 2026)

Published 29 December 2026, version 20261229-3. No new data and no new Firestore rules.

| Area | What exists now |
| --- | --- |
| The button | **Share** at the top of every scorecard, during a round and after it, for its owner and everybody who joined (`shareButton` in `js/join-view.js`). Not while correcting a card. |
| The window | Both pictures, and a box for each: the scorecard, the game, and for the owner **Show the join code**. Without the code there is no link in the message either. That last choice is kept on the device (`handi-share-code`). A tap on a picture shows it larger. On a computer the pictures are downloaded and the text is copied. |
| The game's picture | `js/game-image.js`: a line for each hole, for all 14 games. It says that a game has handicap shots, never how many; a net score is left out of strokeplay and best ball. |
| Drawing | Every picture is drawn before the window opens, because a phone only opens its share menu straight after a tap. `js/picture-draw.js` has what the two have in common. |

### The wolf of the last two holes (29 December 2026)

Published 29 December 2026, version 20261229-1, the Firestore rules before the site: `lastWolf` is a new field in `validFormat`.

On the last two holes the wolf is whoever is last on points at that moment; of players level in last place, the one whose turn would come first (`wolfOn` in `js/formats.js`). Every new game has `lastWolf`; cards without it keep the old order. It was added by hand to the scorecard of 29 December 2026. If a corrected score makes the chosen partner the wolf, the game asks for the pick again.

### Own points for a game (29 December 2026)

Published 29 December 2026, version 20261229-1, the Firestore rules before the site: `points` is a new field in `validFormat`.

| Area | What exists now |
| --- | --- |
| Choosing | **Customise points** under Game on the start screen, and with the game in the window to choose one (also during a round). For Stableford, Nassau, sixes, high-low, wolf, nines, bingo, rabbit and against par. `js/format-picker.js`. |
| Seeing | What was changed is on the start screen and the Game panel, and **Rules** opened from the round has a table of all of them. |
| The sums | `OUTCOMES` and `pointsOf()` in `js/formats.js`. A card without `format.points` is as before (`game-formats-plan.md`, section 5). |

### Head to head (28 December 2026)

| Area | What exists now |
| --- | --- |
| Where | **Analysis → Head to head**: the friends you share finished scorecards with, most often first. **A friend's page**: "You and Jamie", with the last five rounds. |
| Who counts | Friends, by account: the owner of the card, and whoever holds a place on it (`claimed`). A typed name never counts until somebody joins as that player. People who are not friends are left out. |
| What it compares | Gross strokes over a full 18 or the same full nine; holes won, by gross score; finished games, by who stands higher; games as partners, apart. Net only over 18, on a card whose game had handicap shots: a card does not have the ratings to work out anything else. |
| What stands out | Most played with, best record and toughest opponent, from two friends and three rounds up. |
| Reading | One small query a card (`scorecards/{id}/claimed`), at most four at once and only while one of the two pages is open. Kept on the device under `versus:{uid}`. A card with a free place is asked about again: after ten minutes in the first two days, after a day in the first two weeks, then monthly. |
| Files | `js/versus.js` (sums), `js/versus-claims.js` (asking and keeping), `js/versus-firebase.js`, `js/versus-view.js`. No new data and no new Firestore rules. |

### Pace of play (28 December 2026)

| Area | What exists now |
| --- | --- |
| The Pace tab | Analysis → Pace (`js/pace.js`, `js/pace-view.js`): the average round, the quickest, lately against before, a chart, every three holes with the quickest and slowest named, by course and by group size. All courses or one, 18 or 9 holes, never mixed. Nothing is named or compared before it rests on two rounds. |
| How it is kept | The card notes the minute each hole got its first score (`times`, `'13,27,,41…'`, by `timed()` in `js/live.js`). `sectionMinutes()` makes the three-hole times from that, and `cardPart()` puts them in the note `played` as `sections`, for every player who joined. |
| What is not known | A part whose last hole was filled in later, or together with the next one, has no time; the other parts keep theirs. Begun on another hole, the three holes it began in are left out. Holes 1–3 count from making the card, so they have the wait on the first tee in them and are never named the slowest. |
| Also shown | On the finished scorecard and on your own round. Not on friends' pages. |
| Firestore rules | `times` on scorecards, `sections` in `played`. Published 28 December 2026. The largest card has more steps to spare than before (7 instead of 3), by leaving out checks that other lines already make. |

- [ ] A whole round on the course: are the times of every three holes right, and is a score put in at the next tee good enough?
- [ ] Rounds from before this have no three-hole times, and cannot get them.

### Round time and the Pace Setter badge (28 December 2026)

| Area | What exists now |
| --- | --- |
| Round time | From making the scorecard to the first score on the last open hole (`endedAt` on the card, `timed()` in `js/live.js`). Shown on Check and finish, on the finished scorecard and on your own round. Later putts and corrections do not change it. Cards from before this have none. |
| Badge | **Pace Setter**: 18 holes in under 4½, 4, 3½ and 3 hours. It needs `minutes` in the note `played`. Under 90 minutes for 18 counts as filled in afterwards, and over 12 hours as left open: no time and no badge. |
| Firestore rules | `endedAt` on scorecards, `minutes` in `played`. Published 28 December 2026. |

### The live scorecard, made again (26 December 2026)

| Area | What exists now |
| --- | --- |
| Entering scores | One tap on the score itself, for all fourteen games and for just scoring. **One by one** (the default) shows one player and goes on to the next; **Everyone** shows a list for the scores, then the putts, fairways and lost balls. The choice is in Settings, **Scoring a round**, kept on each device (`handi-entry`). Putts go up to 10. `js/hole-view.js`. |
| The buttons | With one player to go, each score says what it does to the game: win, halve, take 3 skins. |
| After the hole | The result takes the place of the buttons, with a line for each player that opens them again. |
| Matchplay, strokeplay, skins, wolf | A rope, a field, a pot of coins, and the choices of the wolf in the order of the tee. The other games have the same screen without a picture. |
| Wolf | **Go blind**: 8 points, or 2 to each of the others. Kept as `'xx'`, which the published rules already allow. |
| The scorecard | Two halves: the game, told hole by hole, and **All scores**. `js/format-view.js`. |
| Finishing | A banner with who won, and one more thing about the round. |
| Firestore rules | Not changed. |

A phone that still has an older version leaves a game with a blind wolf off the card until it is updated; the scores are not affected.

**To try on real phones**

- [ ] A whole round one by one, and one with Everyone: which one is quicker?
- [ ] Wolf, with a partner, alone, blind, and a pick that is made after the scores.
- [ ] The smallest phone in the group, in the sun.

### Badges (25 December 2026, `badges-plan.md` steps 1 to 5, `badges-contract.md`)

| Area | What exists now |
| --- | --- |
| For players | **Badges** in the menu (under More on a phone): all 57, earned ones with their grade and count, the rest in grey with what they take; a page for each with its grades and rounds; "Earned in this round" on a round's own page; the badges of a new round after the handicap celebration (only for a new round of the last 7 days); up to three pinned beside your name; a friend's page shows all of theirs beside yours. |
| How | `js/badges.js` works them out from the rounds, so past rounds count and a correction corrects them. A small `played` note on each round (`js/played.js`, `js/played-keeper.js`) keeps what a round does not say: players, game, handicap before and after. Past rounds are filled in quietly; only that field is written. Friends read `sharedStats.badges` and `.pins`. |
| Firestore rules | `played` on rounds, `users/{uid}/game/badges`, `badges` and `pins` in `sharedStats`. Published 25 December 2026. |
| Checks | `tests/badges*.test.js`, `tests/played.test.js`, `tests/social.test.js`, and badge checks in the `app`, `layout`, `offline` and `rules` parts. |

- [ ] To try on real phones: the Badges page on the first visit ("Your … rounds earned …"), a badge's page and "Show beside my name", a new round and its moment with sound (an Epic or Legendary one needs a very good round; reduced motion shows it still), an edit (nothing plays), a friend's page and the pins in the friends list, the same after closing Handi with no signal.
- [ ] A friend's badges appear only after they have opened the new version once.

### Marks on scores (25 December 2026)

Score entry, the full scorecard, a round's own table and the shared picture mark each score: one circle for each shot under par, one square for each shot over, a gold star for an albatross or a hole in one, and a red stop sign from four over. The rule is in `js/marks.js`, the looks are `.mk` in `css/styles.css`, and the picture has its own copy of the colours in `js/scorecard-image.js`.

### Notifications (25 December 2026)

| Area | What exists now |
| --- | --- |
| For players | Settings → Notifications, off until turned on, for each device. A friend's invite to a scorecard arrives also while Handi is closed, and a tap opens it. An iPhone needs iOS 16.4 and Handi on the Home Screen. |
| How | The app writes to `outbox`; the Cloudflare Worker in `notifier/` sends through Firebase Cloud Messaging; `sw.js` shows it. See `notifier/README.md`. No card is linked to Firebase or Cloudflare. |
| Firestore rules | `outbox` and `users/{uid}/devices`. Published. |
| Checks | `npm run check notify`, `tests/notify.test.js`, `tests/notifier.test.js`. |

- [x] An invite arrived on a real phone.
- [ ] A friend starts a round: once for each round, only when they show friends that they play, and not to anybody on the card. To try on a real phone.
- [ ] To try on real phones: a friend adds a round (typed in or from a scorecard, played in the last 7 days; never for an edit, a correction or an import), your score on a card you joined is ready to add, a friend request and its answer. The kinds are listed in `js/notify-firebase.js`, and each has a switch.
- [ ] Known: the app check "a course opens on my numbers" fails on the focus of a tab with jsdom 31.3.0, also before this change.

### Earlier phases (see `ui-rework-plan.md`)

- Six pages with one home for each feature, a single place for the calculation settings, the phone layout with a bottom bar, and the wording and empty-state clean-up.
- Round lines show a label only when a round does **not** count (done in this phase's round cards).

### This phase (see `round-pages-friends-admin-plan.md` for the reasons)

| Area | What exists now |
| --- | --- |
| Delete dialogs | `js/dialog.js`: one in-app dialog for every confirm, alert and prompt (no browser popups left). Undo toast (about 6 s) after deleting a round and after removing a course adder. |
| Rounds page | Month blocks, one card per round, search and filters behind a Filter button (with a count of active filters). |
| Round page | `#rounds/<id>`: what it counted as and why, rating used, handicap after, comparison at that course and tees, notes, earlier / later round, Edit, Delete, "Add a rating" when one is missing. |
| Add round | `#add/course`, `#add/score`, `#add/review` with dots; recent courses jump to the score; rating asked only on the last step and only if missing; "More options" holds par, counting and notes; lands on the new round's page. Edit is one page at `#rounds/<id>/edit`. |
| Friends | None / Mixed / Full on the Friends page (removed from Settings). Full friends see every round, a course breakdown with tees, a handicap trend and each round on its own page. Default Mixed; old switches map to None or Mixed. |
| Course search | Cached course list searched in the browser: inside words, town, typos, short forms (`pmb`), initials (`rdgc`). Used by Add round, the Courses page and admin. |
| Admin editor | Browse or search all courses, edit the course, tee sets (name, holes, tag) and each rating (par, rating, slope, tag) with history, add tee sets, approve AI values, merge. |
| Firestore rules | Published: sharing `level`, `sharedRounds/{uid}`, admin edits of tee `holes`, admin may keep any tag when replacing a rating. |
| Checks | `npm test` 119 pass; emulator checks: rules 69, data layer 16, app flows 44 (all pass). |

### Prince of Wales score (20 December 2026)

| Area | What exists now |
| --- | --- |
| Score | `js/prince.js` (pure, `tests/prince.test.js`) and `js/prince-view.js`. Analysis has a third tab, `#analysis/prince`. Best strokes-against-par on each hole across the chosen rounds; the headline is that total against par, with the gross equivalent on the latest round's par. Checked against the spreadsheet example (four rounds, 86 on a par 72). |
| Choosing rounds | Latest n (4 to start with), the latest n at one course, or tick any rounds (starts from what was on screen). The choice lives in the page, not in Firestore, so it resets on reload. |
| Entering holes | Add round (score step) and Edit round have an optional "Hole by hole" section: 18 cells with − and +, "Fill empty holes with par", Clear. The score fills in from the holes when it is empty and follows them until typed over. Saving refuses holes that are part filled or do not add up to the score. 18-hole rounds only. |
| Existing rounds | Rounds with no hole scores are listed under the tab; each button opens that round's edit page with the holes open and returns to the tab afterwards. |
| Data | Optional `holeScores` on `users/{uid}/rounds/{id}`. Included in the JSON backup; on import they are kept only if they add up to the score. Not shared with friends. |
| Firestore rules | `validRound` accepts `holeScores`: a list of 18 integers from -4 to 12, only on an 18-hole round. Published to `handi-golf`. |
| Checks | `npm test` plus 9 new unit tests; rules check 70 (one new), app check 48 (four new: entering holes, refusing bad holes, the tab's three modes, the missing-rounds list; backup import extended). |

Known limits: 9-hole rounds cannot take part; hole pars are not stored, only strokes against par; hole scores are not shown on the round's own page or to friends yet.

### Course scorecards (22 December 2026)

`courses/{venueId}.card` holds `{ pars, strokeIndex?, addedBy, addedByName, addedAt }`. See `js/scorecard.js`, `js/scorecard-import.js`, `validCard` in `firestore.rules`. Checks: `npm test` 133, rules 73, data layer 16, app 50. Publish the rules before pushing the site.

### Yardage book (22 December 2026)

| Area | What exists now |
| --- | --- |
| Page | `#yardage`, in the menu under Courses (under More on a phone). `js/yardage.js` (pure, `tests/yardage.test.js`) and `js/yardage-view.js`. |
| Clubs | Name, note, usual miss, carry at 50%, 75% and full, and total with the roll, each optional. The whole bag is one form; "Start with a standard set" fills in 13 names. |
| What do I hit? | The closest club and swing to a distance, then the next three. `js/club-finder.js` draws it on the page and in the pop-up behind the button on Home. Wind and height are rules of thumb (`WINDS` and `playsLike`). |
| Calculate carry | Averages 3 to 30 typed shots. From 5 shots, any more than 15% from the middle one is left out as a mishit. Only the answer is saved, on purpose: there is no shot log. |
| Gaps | Between neighbouring full swings: over 20 m is marked as a big gap, under 5 m as very close. |
| Data | `users/{uid}/clubs/{clubId}`, always in metres; `distanceUnit` (`m` or `yd`, metres until chosen) in the settings. In the JSON backup, removed with the account, not shared with friends. |
| Firestore rules | `validClub`, and `distanceUnit` in `validSettings`. The first version is live; `miss` and `total` were added after it, so **publish the rules before pushing them**. |

### Offline app (22 December 2026, step 1 of `live-round-plan.md`)

Deployed for testing on real phones. No Firestore rules changed.

| Area | What exists now |
| --- | --- |
| Opening with no signal | `sw.js` keeps the site's files and the three Firebase files. Paths are relative, so it works under `/handi/` and on localhost. |
| Updates | A version is saved whole or not at all; a half-finished deploy is refused and tried again. An open page keeps its own version, and the next start or reload uses the new one. `npm run bump` writes the version and file list; `tests/offline.test.js` fails if a file is missing. **A push without a bump does not reach anyone who has opened Handi before.** |
| Installing | `manifest.webmanifest`, `icons/`, and "Install Handi" in Settings (`js/install.js`, `js/install-view.js`), which also shows the version and whether it is saved on the device. |
| Start-up | The role is read from the device first (`watchMyRole`), so it no longer holds up opening the app. |
| Checks | `npm test` 159; rules 75, data layer 16, app 59, and the new offline check in a real browser. |

**A weak signal.** With no signal Handi opens in under a second. With bars but nothing getting through, Firebase's sign-in start-up used to hold it for 30 seconds on a computer and over two minutes with an iPhone's browser identity. When somebody was signed in last time, `startAuth` in `js/firebase.js` now leaves the Google pop-up helper until it is needed and gives the account check 4 seconds, so it opens in about 4.5 seconds.

**Google sign-in in an installed iPhone app** is untested on a real phone, and reports about it disagree. The pop-up stays, with email sign-in as the backup (decided 22 December 2026). `signInWithRedirect` is not a way out while the site is on GitHub Pages: Safari blocks the storage it needs unless the site and the sign-in page share a domain.

**To try on real phones**

- [ ] iPhone: install from Safari, sign in with email, then with Google. Android: install with the button in Settings.
- [ ] Wait for "Handi is saved on this device", close the app fully, flight mode on, open it: rounds are there.
- [ ] Edit a round in flight mode, close and reopen, flight mode off: the change reaches another device.
- [ ] Turn the phone: both directions work.
- [ ] After the next deploy: the version in Settings changes after closing and opening again.

### Putts and fairways (22 December 2026, step 2 of `live-round-plan.md`)

| Area | What exists now |
| --- | --- |
| Entering | "Hole by hole" on Add and Edit round has a switch: Score, Putts, Fairways. Each is optional and holes can be left empty, except that scores are all 18 or none, as before. A par 3 has no fairway when the course has a scorecard. 18-hole rounds only. |
| Checks | Putts can never be more than the strokes on a hole (when the par is known) or than the round's score. |
| Seeing | The round's page shows total putts, fairways hit (and misses left and right) and greens in regulation, and a row for each in the table. |
| Data | Optional `putts` and `fairways` on `users/{uid}/rounds/{id}`: 18 entries, null where not recorded. Greens are worked out (`js/hole-stats.js`), not stored. In the JSON backup, not shared with friends. |
| Firestore rules | `validPutts` and `validFairways`. **Publish the rules before the site.** |

### Offline messages and the Add round swipe (22 December 2026)

- `js/connection.js` decides between online, offline and syncing. It goes by the database as well as the browser, so a signal that carries nothing counts as offline after about 5 seconds.
- A bar shows while offline or syncing, saving says "Round added offline. It will sync when you are connected.", unsent rounds carry "Waiting to sync", and "Back online. 1 round synced." closes it. A deleted round has no mark, as it is no longer in the list.
- The course list in Add round could not be swiped on Android: styles left from when it was a pop-up (`overscroll-behavior: contain`) held the swipe. Removed; the offline check now swipes it.
- Checks: `npm test` 169; rules 76, data layer 16, app 60, offline 23.

### Live round and Scorecards (22 December 2026, step 3 of `live-round-plan.md`)

| Area | What exists now |
| --- | --- |
| Starting | "Score it live" on Home, Rounds and the first page of Add round. The course picker is shared with Add round (`js/course-picker.js`). |
| Playing | One screen per hole, the whole card, and Check and finish (`js/live-view.js`, sums in `js/live.js`). Swipe between holes; a phone on its side shows all 18. |
| No scorecard | Par is entered on the way round and the stroke index is optional. Check offers to save the card to the library, without stroke indexes unless all are there. |
| Keeping it safe | Every tap in IndexedDB (`js/live-store.js`); a copy to `scorecards/{id}` at the start, every three holes and at the end. A finished card also stays on the phone until the server has it. |
| Another phone | Carrying on adds one to the card's `turn`. The rules then refuse the first phone, which says the round has moved. Holes it had not sent are left out. |
| Finishing | The card and the owner's round (`sc-{cardId}`, with `scorecardId`) are written together or not at all. A new course or tee set is added afterwards. |
| Corrections | On the Scorecards page. The owner's round follows, keeping notes, qualifying and rating. A deleted round stays deleted. |
| Firestore rules | `validScorecard`, and `scorecardId` on a round. **Publish the rules before the site.** The largest card uses 700 to 800 of the 1,000 steps a write may take, so step 4 has to add checks sparingly. |
| Checks | `npm test` 180; rules 80, data layer 16, app 70, offline 27. |
| Redesign after the first phone test | Start: course banner, coloured tee tiles, a list of players with names from earlier cards one tap away. Hole: banner with progress, a card per player, birdie / bogey marks, and the next hole at the bottom. Handi's own bar is hidden while scoring. A row with a tee list used to be wider than the phone; the offline check now measures every live screen at 320, 360 and 412 wide, with several tee sets. |

**To try on real phones**

- [ ] Score a few holes, close the app fully, open it: Home offers to continue on the same hole.
- [ ] Flight mode from the first tee to Finish, then signal back: the round and the card appear on another device.
- [ ] Turn the phone on a hole: the whole card opens, and turning back returns to the hole. Rotation must be unlocked.
- [ ] Continue on a second phone: the first one says the round has moved.
- [ ] Swipe between holes, including near the edges where the phone's own Back gesture starts.

### Joining a scorecard (22 December 2026, step 4 of `live-round-plan.md`)

| Area | What exists now |
| --- | --- |
| Friends | **Add a player** opens a window (`js/player-picker.js`): friends on one tab, someone else by name on the other. Friends are invited at the start, or when signal returns, and their place is held for them. Later: **Invite** beside a player on the scorecard opens the same window, with the link and code on the second tab. |
| Link and code | Made at the start of a round with more than one player. Shown on the first hole, on the whole card and on the scorecard's page. The owner can change it or turn it off. A card from before this step has none until **Turn on** is tapped. |
| Joining | An invite on Home and Scorecards (with a badge), *Got a code?* on Scorecards, or `#join/<code>`. An address opened while signed out is kept through signing in. Signing up from the link is step 5. |
| Following | Joined cards are on the Scorecards page and update with every copy the owner's phone sends. |
| Add to my rounds | On Home and the scorecard once the card is finished. Own score, tees and rating table; asks for the table first if there is none, and warns about a round there that day. The id is `sc-{cardId}`, so doing it twice changes nothing. **Not now** takes it off Home only. |
| Who can see it | The owner sees who joined and removes people. Deleting a card takes everybody off it; rounds stay. Anyone the owner's phone missed tidies up their own entry (`follow` in `js/join-view.js`). |
| Check and finish | Every player with an unfinished card can be saved as nine holes or left without a round, and every par that a player's score needs is asked for. |
| Firestore rules | The "Joining" part. An entry, the name in `people` and the claim on a player are written in one batch, and each rule checks for the others. `validScorecard` did not change. **Publish the rules before the site.** |
| Checks | `npm test` 186; rules 92, data layer 16, app 79, offline and joining 39. |

**To try on real phones, with two accounts**

- [ ] Start a round with a friend and a typed name. The friend gets the invite, joins, and sees scores after the third hole.
- [ ] Send the link by WhatsApp to somebody who is not a friend. They sign in, pick their name and see the card.
- [ ] Finish: both are offered their own score, and adding it changes their handicap and not yours.
- [ ] Change the code, then try the old link. Remove somebody and check their card goes.

### Picture and sign-up from the link (22 December 2026, step 5 of `live-round-plan.md`)

| Area | What exists now |
| --- | --- |
| Share | See "Sharing at any time" above. |
| On the picture | Course, date, short names, totals against par, strokes per hole with birdie and bogey marks, the code and Handi's address. With the link turned off it goes without a code. |
| Signing up | A link opened while signed out says a scorecard is waiting and starts on Create account. Somebody who has an account is moved to Sign in. The link is also kept on the device for a day (`handi.join`), for somebody who closes the page on the way. |
| Firestore rules | Not changed. |
| Checks | `npm test` 191; rules 92, data layer 16, app 81, offline and joining 43. |

**To try on real phones**

- [ ] Share the picture to WhatsApp: is it sharp in the chat, and does the text with the link come along?
- [ ] Open the link on a phone with no account: sign up, pick a name, add the score.
- [ ] The same with Continue with Google. Google refuses to work inside some chat apps' own browsers; the email form does work there.

### Putting and fairway statistics (22 December 2026)

Built, checked and deployed. No new stored data and no Firestore rules changed.

| Area | What exists now |
| --- | --- |
| Statistics | A panel, **Putts, fairways and greens**: putting, off the tee, greens, and a chart of each (every round or a 5-round average). `js/shot-panel.js`. |
| A course's page | `#courses/<id>`, from the Courses list and **Your stats here** under By course: your record, putts, fairways and greens beside your usual ones, hardest and easiest holes, and every hole. Tee sets can be picked. `js/course-page.js`. |
| The sums | `js/hole-totals.js` (pure, `tests/hole-totals.test.js`). Holes not recorded are left out. Putts a round use only rounds with all 18. |
| Enough data | Better or worse needs three rounds here and three elsewhere; hardest and easiest need three rounds with hole scores; a usual miss needs three on one side and more than on the other. |
| Which rounds | Qualifying 18-hole rounds, with a box to include the others. |
| Merged courses | By course and "At these tees" now match rounds through `cd.getVenue`, so a merged course is one course. The Prince of Wales tab's "At a course" list still goes by the raw id. |
| Checks | `npm test` 203; app 84; the browser check has a new `PART=stats`. |

**To try on a real phone**

- [ ] Analysis, Statistics: open the panel, change the chart, tap a point and open the round.
- [ ] A course's My stats: tap a hard hole, then change the tee set. Back returns to Courses.
- [ ] A course with no scorecard: Add the pars opens the form.

### Courses as pages (23 December 2026)

Built and checked. No new stored data and no Firestore rules changed.

| Area | What exists now |
| --- | --- |
| The list | One row per course: name, rounds, average and best. No buttons. My courses is starred first, then A to Z; the order can be changed and is remembered on the device. `js/course-library.js`. |
| A course's page | `#courses/<id>` with the star and Add round at the top and three tabs: My stats, Tees, Scorecard. It opens on My stats, or on Tees before the first round there. `js/course-page.js`. |
| A tee set's page | `#courses/<id>/tees/<tee>`: men's or women's values, change them, confirm or flag, history. `js/course-tees.js`. |

**To try on a real phone**

- [ ] Open a course far down the list, then Back: the list is where it was.
- [ ] Open a tee set and type in Rating: the number keyboard shows and nothing jumps.

### Home (23 December 2026)

Built and checked. Adds `goals` to a player's settings: **publish the Firestore rules before pushing the site.**

| Area | What exists now |
| --- | --- |
| Handicap card | The Over par / Rating + slope switch is inside it, and each side shows its own handicap. With no rounds yet there is no card, so the switch is above the page. `js/home.js`. |
| Goal | One per way of calculating, with a progress bar and a dashed line on the trend. `goals.{rating,overPar}` is `{ target, from }`; `from` is the handicap when it was set, and it stays when a goal under way is changed. In the JSON backup. |
| Shortcuts | Score it live, What do I hit?, What if I shoot? and Daily hole (with the streak). They replace the three buttons beside the title. |
| What do I need to shoot? | Type a handicap (it starts on the goal, or 0.5 lower) and pick the next round, 3 or 5. Shows the score at the three courses most played in the last 20 rounds, on the tees played last; **Another course** adds any in the library until Handi is closed. `js/home-target.js`. |
| Live stats | Recent form, Your low and Next to drop off (open Analysis). `js/home-stats.js` (pure, `tests/home-stats.test.js`). |
| Moved | "Since your last round" is gone: the change is on the card and the newest qualifying round says whether it is in your best scores. The number of qualifying rounds is in the Scoring summary; lowest differential and average over par were already there. |
| Firestore rules | `validGoals` in `validSettings`. |

**To try on a real phone**

- [ ] Set a goal, switch to Over par and back: each has its own.
- [ ] Tap Your low: Statistics opens with Handicap history unfolded.
- [ ] Play the Daily, then go to Home: the tile says it is played.

### Account, Settings, Help and legal pages (23 December 2026)

Built and checked. No change to the Firestore rules.

| Area | What exists now |
| --- | --- |
| Account | `#account`, first in the account menu and under More. Profile and friend code, signing in and password, backup, sign out, and Delete account last. `js/account.js` (was `js/settings.js`). |
| Settings | Handicap calculation, rating table, which scores count, distances (also still on the Yardage book) and Install, then links to Account, Help and the legal pages. |
| Help | Questions in six groups, each folded, with a search. Text in `index.html`, search in `js/help-page.js`; `data-words` holds extra words to find an answer by. |
| Privacy notice and terms | `#privacy` and `#terms`, also while signed out. Text in `js/legal.js`; `tests/legal.test.js` fails when some of the code it describes changes. |

**Before relying on the legal pages**

- [ ] Fill in the rest of `js/legal-details.js`: who is responsible, a contact address and the information officer. (The database is in `africa-south1`, Johannesburg; South African law applies; there is no minimum age, and under 18 a parent or guardian has to agree.)
- [ ] Decide whether accepting the terms should be recorded on the server. Now it is a tick box on Create account and a notice on Home, remembered on the device (`js/legal-view.js`).
- [x] Full account deletion (`js/delete-account.js`). Daily results go. In shared courses, on other people's scorecards and in nine-hole rounds set up for others, the name becomes "Deleted player" or the title "Nine-hole round", and the account number goes. Publish the indexes and the rules before the site: `npx firebase deploy --only firestore:indexes,firestore:rules --project handi-golf`, then wait until the indexes are built.
- [ ] Known gaps: a scorer whose phone had no signal at the time can send a card with the old name again; a name on a card the player never joined, or left, stays; an admin's account number stays on the roles they granted.
- [ ] Have both pages reviewed by a legal professional. They are drafts.
- [ ] Change `UPDATED` in `js/legal-details.js` whenever the text changes.

**Known gaps in how data is handled** (the notice says so where it matters)

- The first display name is the Google account name or the part of the email address before the @, and it is searchable by every signed-in player before anybody has seen it.
- "None" on the Friends page says friends see only a name, but accepted friends can still read Daily results.
- Signing out, and deleting an account, leaves the offline copy in the browser. (Deleting an account removes it only from the server.)
- Deleting an account leaves the name on shared courses and other people's cards, and leaves Daily results and the documents of nine-hole rounds the player set up.
- The backup leaves out scorecards, starred courses, friends and Handi Golf.

### Game formats (23 December 2026, `game-formats-plan.md`)

Built, checked and published, version `20261223-14`. The Firestore rules were published first.

| Area | What exists now |
| --- | --- |
| Choosing | A **Game** section on the start screen: Just score or one of fourteen games, with the sides for pairs and a switch for handicap shots. `js/format-picker.js`. |
| Playing | One line on the hole screen with how it stands, a dot for each shot, and buttons for wolf and bingo bango bongo. A Game panel on the scorecard, where it can be changed or removed. `js/format-view.js`. |
| Afterwards | The result on the Finish page, the finished card, the list, and the shared picture and its caption. |
| The sums | `js/formats.js` (pure, `tests/formats.test.js`). Results are never stored: they are worked out from the card. |
| Data | Optional `format` on `scorecards/{id}`. No names, account numbers or handicaps in it, only the shots. |
| Firestore rules | `format` in `validScorecard`. |

**To try on real phones**

- [ ] Play matchplay with shots against a friend: their handicap is filled in, and they see the same standing on their phone.
- [ ] Play a few holes of wolf, and miss one pick: the line says which hole.
- [ ] Change the game after six holes, then remove it.

### Help for every game on the hole screen (25 December 2026, `game-helpers-plan.md`)

Built and checked, published with the rules window and the badge grades below. The Firestore rules were published before the site (the new `wolfFirst` field).

| Area | What exists now |
| --- | --- |
| Hole screen | A card above the scores for the tee (folds to one line) and one under them: what the last score would do, and what the hole paid and why. `js/game-helper.js` (the texts, pure) and `js/game-helper-view.js`. |
| Wolf | The wolf tees off last, unless the group chooses **First** when setting up the game. |
| Followers | The Game panel of a round being played shows the last hole and why. |
| Firestore rules | `wolfFirst` in `validFormat`. The three `is list` checks on strokes, putts and fairways went, to make room: `hasOnly()` refuses anything but a list. |

**To try on real phones**

- [ ] A few holes of wolf and of Stableford: is the card above the scores in the way?
- [ ] Fold it, close Handi, open it again.

### The rules of every game, and the grades of a badge (25 December 2026)

| Area | What exists now |
| --- | --- |
| Rules of the games | **Rules** beside each game opens a window with how it works and scored examples. Help has every game under **Games and their rules**. The texts and example cards are in `js/games-guide.js`, drawn by `js/games-view.js`; `tests/games-guide.test.js` works the examples out with `js/formats.js`. |
| Badges | A badge opens on a row of its grades to swipe through, with what is unlocked and what the locked ones take. Each picture has its own small movement (`badges-contract.md`, sections 6 and 7). |

### Signing back in, and a friend's handicap (23 December 2026, `joining-and-handicaps-plan.md`)

Built, checked and published, version `20261223-16`. The Firestore rules did not change.

| Area | What exists now |
| --- | --- |
| Signing back in | A scorecard link opened after signing out opens the card, also with an old Handi tab still open. Signing out reloads every tab, and a refusal just after signing in is tried again. `js/connection.js`. |
| Error screen | "Close other Handi tabs and try again", with a *Try again* button. The Join page says "Joining needs signal" only when there is none. |
| A friend's handicap | Fills in as soon as they are picked for a game with handicap shots, joined or not. The scorer can type over it. |

### Faster checks (23 December 2026)

`npm run check` runs only what a change needs, and `npm run check all` every part once, in about 5 minutes instead of 13 to 15. See "How to run the checks" below.

**Not run yet:** `npm run check full`.

### Friends always see each other's statistics (23 December 2026, `joining-and-handicaps-plan.md`)

Version `20261223-17`. The Firestore rules did not change.

| Area | What exists now |
| --- | --- |
| Sharing | None, Mixed and Full are gone. Friends see each other's handicap and trend, every round, courses and Handi Golf statistics. An old saved choice holds nothing back. |
| Kept private | Notes, hole scores, putts, fairways, yardage book, email address, and now also a rating kept "for me only", which Full used to send with a round. |
| Pages | Friends says what accepting shares, with an "i" circle for the rest. The row on Account is gone. Help, the privacy notice and the README say the same. |

### Joining before the start (23 December 2026, `joining-and-handicaps-plan.md`)

Version `20261223-18`. The Firestore rules changed and were published first.

| Area | What exists now |
| --- | --- |
| Inviting | **Invite players** on the start screen gives a code and link. Whoever joins gets their Handi name and handicap in the list. The scorer can type over the handicap. Closing the screen, or Handi, keeps it until the end of the day. *Cancel invite* ends it. |
| Joining | The Join page shows the names, a free place and "I am not playing", and says "Your handicap (15.2) goes on the card". Then it waits, and the card opens by itself at the start. |
| Handicaps on the card | Every new live round keeps the handicap each player had at the start. Everybody on the card sees it, also on the finished card. Older cards are unchanged, and the shared picture leaves it out. |
| No signal | Starting works as before. The others' cards open when the scorer's phone has signal again. |
| Data | `lobbies/{code}` and `lobbies/{code}/people/{uid}`, removed at the start. `js/lobby.js`. |
| Checks | Unit 273, rules 144, data layer 19, app 109, and a browser check with a scorer and three other real accounts. |

**To try on two real phones**

- [ ] Phone A: Score it live, choose a course, Invite players, Send link. Phone B: open the link and join. Its name and handicap appear on A.
- [ ] A: flight mode on, Start round. B goes on waiting. Flight mode off: the card opens on B by itself.
- [ ] A: Invite players, close Handi fully, open it again: the code and the players are still there.
- [ ] Lock phone B while it waits, start on A, unlock B: the card opens.
- [ ] On an iPhone, open the link from WhatsApp with Handi installed: it opens in Safari, which may ask to sign in.

### Balls lost and the Holes tab (24 December 2026)

- Balls lost: `lost` or `lostTotal` on a round, `lost` on a live card once somebody counts one. Sums in `js/lost-balls.js`, the panel in `js/lost-panel.js`. The check on a finished live card offers "No balls lost", because nobody taps in a clean round.
- Analysis → Holes: sums in `js/hole-form.js`, the page in `js/holes-view.js`.
- **Publish `firestore.rules` before the site.** Until then a round or card with balls lost is refused.
- [ ] On a phone: count balls on a live round with four players and check the hole screen is still comfortable.

### Net double bogey (24 December 2026)

- `js/hole-limit.js`: the handicap limits each hole to par + 2 + the shots you get there, in both modes. It works through the rounds in date order with the handicap going into each, on the device. Nothing is stored, so there is no rules change, and the score itself never changes.
- Without hole scores a round counts in full. Without a stroke index every hole gets the extra shot, so the limit is never too strict. Before there is a handicap it is par + 5.
- The round page shows "104 counts as 95" and which holes were over. Friends see the same from the value they already receive.
- What if and What do I need to shoot take a score without holes, so they count it in full.

### Splash screen (24 December 2026)

- `#splash` and the small script beside it in `index.html` draw and time it, so it needs no other script: 1.2 s from the first paint plus a 0.2 s fade, longer only while the app loads, and never more than about 3.2 s. Then the loading or error screen shows as before. `js/splash.js` is the app's side.
- Only on a fresh start (once for each tab, in `sessionStorage`), signed in, on Home, with no live round on this phone and no scorecard link waiting.
- The lines are worked out in `js/splash-lines.js` each time the data changes, and kept in `localStorage` (`handi.splash`) for the next start. Lines about a month or year stop when it is over. Another kind of line shows each time. Signing out or deleting the account removes them.
- A handicap that went up is shown without the change. "Best round" is the lowest score of the rounds that qualify, as on the statistics page. A score about to drop out is named within 5 rounds.
- Not tried on a real iPhone or Android phone yet: look at the change from the phone's own launch screen to this one.

### Celebration when the handicap drops (24 December 2026)

- `js/celebrate.js` decides, `js/celebrate-view.js` shows it, `js/sound.js` makes the sounds with the Web Audio API (no files). No rules change: the Sound switch is in `localStorage` (`handi.sound`).
- It plays for a new round from Add round, a finished live card or Add to my rounds, when the handicap in use drops by 0.1 or more as shown. The page that saves calls `adding(id)` just before the write, and it is checked when that round appears, so edits, deletes, imports and rounds from another device never play it.
- The handicap with the round is compared with the handicap without it, both at that moment, so a mode change or a stroke index that loads in between makes no difference.
- It closes itself after 3 seconds (3.5 for a personal low).
- [ ] On an iPhone and an Android phone: the sound plays after Save, keeps quiet with the silent switch on, and does not stop music that is playing.

### Friends who are playing now (24 December 2026, `friends-playing-plan.md`)

- After each hole the scorer's phone sends a small summary for each player on the card who has an account and shares it, to `playing/{uid}`. Friends and Home read it; it has no names, accounts or card id. It ends with the round, or after 3 hours without an update.
- The player's own note, `users/{uid}/game/playing`, says whether they share it and which scorer may write it (12 hours). Handi asks once, at the first live round; the switch is on Friends. The rules enforce both.
- The Friends page is new: who is playing, friends, requests, adding a friend, your code and the switch. In two columns on a desktop.
- **Publish `firestore.rules` before the site.** With the old rules nobody shows as playing, and deleting an account is refused.
- [ ] On two phones, on a course: one scores, the other joins; check with a third that both show, and that it follows after each hole.

## Still to do

Events are set aside, with their decisions and open questions in [`ideas.md`](ideas.md).

### 1. Josh's handicap against 18Birdies

- Needs from you: Josh's rounds (a Handi backup export, a pasted list, or screenshots) and his 18Birdies Handicap Index with the date it was read. A per-round differential list from 18Birdies is best.
- Plan: run his rounds through `js/handicap.js` locally, compare round by round, then import the same file on the alt account on the live site.
- Expect some difference even with perfect data. The app limits holes to net double bogey only in rounds with hole scores, and leaves out the daily playing-conditions adjustment and caps (see Help → "What the app leaves out").

### 2. Testing to do by hand next session

Everything below was only covered by simulated-browser checks or stub data, not on a real device.

**Real phone (iPhone and Android)**

- [ ] Rounds page: cards read well, Filter button opens and closes, month headings are clear.
- [ ] Tap a round: its page opens, Back works, Earlier / Later work, Edit and Delete work.
- [ ] Add round end to end: dots update, the keyboard does not hide Next / Save, the footer stays pinned, the browser Back button steps between pages.
- [ ] Add round from a recent course skips to the score; a brand-new course and tee set saves correctly.
- [ ] Delete dialog fits the screen; Undo toast is tappable and sits above the bottom bar.
- [ ] Reload on `#add/score` and `#rounds/<id>`: it should return to the rounds list or the round, not a blank page.

**Two phones (signing back in, version `20261223-16`)**

- [ ] Close every Handi tab on both phones and open Handi again.
- [ ] Phone A starts a live round, picks the other player as a friend and turns handicap shots on: their handicap fills in.
- [ ] Phone B joins with the link, signs out and leaves that tab open, taps the link again and signs in: the card opens.
- [ ] Score three holes on A: they appear on B. Finish on A, and add the score to your rounds on B.

**Friends (needs two real accounts that are friends)**

- [ ] Open Handi on both phones, then look at each other on Friends: the round list, trend chart, course breakdown and a round page all load; "Show more rounds" works with more than 20 rounds.
- [ ] A round scored with a rating kept "for me only" shows no rating to the friend.
- [ ] Removing a friend stops them reading your data.
- [ ] A new player's friend list and profile before either has opened Handi again.

**Course search**

- [ ] "maritzburg", "pmb", "durbn", "rdgc", a town name and a two-letter query on a phone.
- [ ] A course added a moment ago shows up in search straight away, and after a reload.
- [ ] Offline or slow network: search still works from the saved list.
- [ ] Watch Firestore usage for a few days to confirm reads stay small (one read per course per device per 12 hours).

**Admin editor (as admin)**

- [ ] Open a course, change its name / town / country / tag and save; check the Courses page and Add round show the change.
- [ ] Change a tee set's name, holes and tag; check saved rounds keep their own names.
- [ ] Replace a rating and keep a non-official tag; open History and confirm the old value is listed.
- [ ] Add a tee set, then give it men's and women's ratings.
- [ ] Filters: AI found, Community, Official, Flagged; paging past 20 courses.
- [ ] Merge two courses and confirm the surviving one has both tee sets.
- [ ] Revoke a course adder, then Undo.
- [ ] Try saving a course with the same name as another and confirm it is refused.

**Dialogs and Undo**

- [ ] Undo after deleting a round restores it exactly (date, tees, rating, notes).
- [ ] Escape and tapping outside cancel; Enter confirms; focus returns where it was.
- [ ] Re-scoring earlier rounds after changing rating table, and "Apply these values" after saving your own rating, both show the new dialog.

### 3. Known limits and things to watch

- Removing a friend, merging courses, replacing a shared rating and deleting an account have no Undo, by design.
- Admin edits wait for the server to confirm (no offline saving); a slow connection shows "Saving…".
- A saved shared rating cannot be blanked in the admin editor, only replaced. There is no way to delete a course or tee set (merge only), because other people's rounds point at them.
- The course list is re-read in full every 12 hours per device. At about 1,500 courses, switch `loadVenueIndex` in `js/course-data.js` to an incremental refresh (courses carrying `updatedAt`).
- A friend's trend chart and round pages depend on the owner's browser publishing; changes appear a couple of seconds after the owner changes anything and the friend reloads (shared data is cached for a minute).
- Accepting a friend, their profile and a round page have a browser check with real accounts (`PART=pages`). Searching, adding by code and removing a friend do not.
- Somebody who is removed can join again if they still have the code. Removing says so; change the code to keep them out.
- The last version bump (`npm run bump`) changed the `?v=` stamp in every site file, including the game. Run it again before the next deploy.

### 4. Ideas still on the list (from `ui-rework-plan.md`)

The full list, with the three ideas to plan first (game formats, now built, head to head, and events, now set aside), is in [`ideas.md`](ideas.md).

In the order agreed earlier:

1. Target score on the estimator: "what do I need to shoot to reach 14.0?"
2. Course passport, milestones, shareable round cards.
3. Goal tracker, records board, year in review, calendar view.
4. The rest of section 6 of the plan: automated checks on push (GitHub Action), friends comparison features ("you've both played here"), Play round status and auto-refresh, library filters (region, "no rating yet"), admin review queue by region, saving / offline indicator, 9-hole scoring, importing from other apps (needs a sample export), accessibility pass, splitting up `app.js`, library backup.

## How to run the checks

```sh
npm test                       # the unit tests, about 8 seconds, no setup
npm run check                  # when a change is finished: the unit tests and only the parts that the changed files need
npm run check joining tabs     # the parts you name
npm run check all              # once before publishing: every part, about 5 minutes
npm run check full             # rarely: phone and desktop, with every repeat
```

All but `npm test` need Java and the packages listed in [`tools/integration/README.md`](../tools/integration/README.md), which also says how to run one check by hand. A part that passed is done until its files change.

Set `SNAP_DIR=some-folder` for the app check to save the page's HTML at key screens, which can be screenshotted with headless Chrome.

## How to deploy

- Site: push to `main`; GitHub Pages builds it. Run `npm run bump` first: without it, devices that have opened Handi before keep the old version.
- Rules: `firebase deploy --only firestore:rules --project handi-golf` (publish rules before pushing a site change that depends on them).
