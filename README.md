# Handi

A personal handicap tracker that runs entirely in the browser. It is a static site (no build step) hosted on GitHub Pages, with Firebase providing sign-in and storage, so your rounds and courses are there whenever you log in, on any device.

**Live site:** https://kylemccalgan.github.io/handi/

## Features

- Accounts: email + password or Google, with password reset. The **Account** page has your name, friend code, sign-in, password, backup, sign out and account deletion; **Settings** has how the app works (calculation, rating table, distances, install).
- **Help** is searchable, with each answer folded under its question. A **privacy notice** and **terms of use** (`#privacy`, `#terms`) are linked from Account, Settings, Help and the sign-in screen, and open while signed out. **Both are drafts that no legal professional has reviewed.** The owner's details go in `js/legal-details.js`; anything left empty there is left out of the pages.
- Friends: find players by display name or add by code, accept or decline requests. Friends always see all of each other's statistics: badges, handicap and trend, every round with its tees, score, differential and rating, a course-by-course view, and Handi Golf stats, each round on a page of its own. Notes, hole scores, putts, fairways and ratings kept for yourself are never shared. Display names are searchable by signed-in players; existing players appear after they next sign in.
- **Badges** (in the menu): 57 of them, most with four grades, earned by rounds and worked out from them, so past rounds count and a corrected round corrects them. A new round shows what it earned, the round's page lists it, and friends see every badge with its count and the three you picked. See `docs/badges-plan.md`.
- **Friends who are playing now**: Friends and Home show which friends are on a live round. Tap one for their score against par, their last three holes and which of your own friends they are with. Handi asks before the first time, and a switch on the Friends page turns it off.
- Rounds: grouped by month as separate cards, with search and filters behind a Filter button; tap one to open its own page (what it counted as, the rating that scored it, how it compares at that course, the handicap after it) with Edit and Delete there. Adding a round is a short run of pages with dots showing where you are (course and tees, score, check and save), each with its own address; editing is one page. Deleting asks in the app's own dialog and offers Undo for a few seconds. Mark rounds as qualifying or not. Each round records the course, the tee set you played, 9 or 18 holes, and the rating it was scored with (9-hole rounds are recorded but not counted yet).
- **Putts and fairways** (optional): next to the hole-by-hole scores on Add round and Edit round, record putts and where each tee shot finished (left, centre or right) on 18-hole rounds. The round's page shows the totals and greens in regulation, worked out from the strokes and putts. Private to you, and part of the JSON backup.
- **Score it live**: score a round hole by hole for up to four players, with putts and fairways if you want them. Scores go in with one tap on a number, one player at a time or everybody in one list (Settings → Scoring a round). Every tap is saved on the phone, a copy goes to your account after every three holes, and another phone can carry on from it. Turn the phone on its side for the whole card. If the course has no scorecard, enter each hole's par (and optionally its stroke index) as you reach it, and save it for everybody at the end. Finishing adds your score to your rounds and works without signal. Cards are kept on the **Scorecards** page, where correcting one updates your round.
- **Join a scorecard**: **Add a player** opens a window with your friends on one tab, who are invited, and anybody else by name on the other; anybody else joins with the card's link or code (Scorecards → *Got a code?*), as one of the players or only to look. Everyone who joined sees the whole card, up to the last copy while it is being played, and adds their own score to their own rounds when it is finished. The owner sees who joined, can remove them, and can change or turn off the code. **Invite players** on the start screen gives the code before the round: whoever joins then is filled in by name and Handi handicap, and their card opens by itself at the start. The card keeps the handicap each player had at the start, for everybody on it to see. See `docs/live-round-plan.md` and `docs/joining-and-handicaps-plan.md`.
- **Games**: a live round can also be one of fifteen games, such as matchplay, Stableford, skins, wolf or scramble, with or without handicap shots. The hole screen says how it stands, what each score would do and what the hole paid, and the scorecard tells the game hole by hole; the finished card and the shared picture show the result. It never changes anybody's strokes, rounds or handicap. A scramble has one score for the team, so it is nobody's round. With shots on, everybody on the card sees each player's shots. **Rules** beside each game explains it with examples, and Help has them all. See `docs/game-formats-plan.md`.
- **Share**: at any point in a round, or after it, the scorecard and its game, hole by hole, become pictures to send. The scorer can leave out the code and the link. They are drawn on the phone and not uploaded. Somebody without an account signs up from the link and goes straight to the scorecard.
- Handicap estimate in two modes: over par, or course differential `(score − Course Rating) × 113 / Slope Rating`.
- Very high holes are limited to net double bogey (par + 2 + the shots you get there) when a round has hole scores; other rounds count in full.
- WHS score-count schedule, or a custom "best X of latest Y" window.
- Home shows the handicap with the Over par / Rating + slope switch in the same card (each side with its own number), an optional **goal** with a progress bar, shortcuts to Score it live, What do I hit?, What if I shoot? and the Daily hole, **What do I need to shoot?** (the score that reaches a handicap you choose, over your next round, 3 or 5, at your three most played courses or any other), and three live stats that open the page behind them: recent form, your low, and the next score to drop off. The trend and recent rounds are below.
- Analysis: which scores count and when they drop out, a "what if I shoot…" estimator, and statistics (history, spread, handicap records, per course and tee, when you play).
- **Prince of Wales score** (Analysis → Prince of Wales): your best score on each hole taken from several rounds and added up, the round you would have played if every best hole had come together. Holes are compared as strokes against par, so the par of each hole does not matter and rounds from different courses can be mixed. It starts with your latest four rounds; choose any number of latest rounds, the latest rounds at one course, or tick the rounds you want. It needs each 18-hole round's hole-by-hole scores, which are optional on Add round and Edit round (each hole against par, with − and + buttons); rounds without them are listed on the tab with a button to fill them in. Hole scores must add up to the round's score, and are kept in the JSON backup.
- **Yardage book**: how far you carry each club with a 50%, 75% and full swing, with the total after the roll, usual miss and a note per club, in metres or yards. **What do I hit?** (also a button on Home) gives the closest club and swing for a distance, allowing for wind and height with rules of thumb; **Calculate carry** averages a few shots, leaving out mishits, and saves only the answer; **Gaps between clubs** points out big steps and clubs that do the same job. Edit the whole bag as one form, start from a standard set, and print the table for your bag. Private to you, and part of the JSON backup.
- **Putts, fairways and greens** (Analysis → Statistics): putts a round and on greens hit, one-putts and three-putts, fairways hit and the side you miss, greens in regulation after a hit and a missed fairway, and a chart of each over time. **My stats** on a course's page (from Courses, or By course in Statistics) has your record there, those numbers beside your usual ones, your hardest and easiest holes, and every hole. Only holes you recorded are used, and each number says how many it is based on.
- **Balls lost** (optional): one number for a round, or hole by hole on Add round, Edit round and the live card. Analysis → Statistics has the average a round, rounds without losing one, the longest run with the same ball, what a lost ball costs you, the holes that take the most, and a chart. A round left empty is not counted as zero. Private to you, seen by the others on a live card, and part of the JSON backup.
- **Holes** (Analysis → Holes): your average against par on each hole number over your last 5, 10, 20 or all rounds, or at one course, coloured against your usual hole. Tap two holes to compare them, with the results, the courses and the rounds the scores came from. **What stands out** has your hardest and easiest hole at one course, the nines, start against finish, par 3s, 4s and 5s, and the hole after a double bogey.
- **Head to head** (Analysis → Head to head, and on a friend's page): your record against each friend from the finished scorecards you were both on: strokes, holes and games won and lost, games as partners, the average difference and the last rounds. Friends count once they joined the card with their account; a typed name does not.
- **Pace of play** (Analysis → Pace): how long your rounds take, from making the scorecard to the last score, with the average, the quickest and a chart, how long every three holes take and which are your quickest and slowest, and the time by course and by group size. The times come by themselves when a round is scored live with each score put in as the hole is finished; the scorecard and the round's page show them too. Private to you and the others on the card.
- **Celebration**: a new round that lowers the handicap rolls a ball into the hole while the number counts down, with short sounds, and more for a personal low. It works offline and follows the phone's reduced motion setting; Settings → Sound turns the sound off on that device.
- Course handicap (how many shots you get) on each rated tee set.
- **Course scorecards**: each course can hold the par and stroke index of every hole, shared by all its tee sets and all players (Courses page, or Course admin). Anyone can add a missing one; only official users can change it. It shows beside the hole-by-hole entry and on a round's page.
- **Scorecard files**: Account → Import backup also takes a `handi-scorecards` file (see `js/scorecard-import.js`), which adds hole scores to rounds you already have.
- **Splash screen**: on a fresh start a ball rolls into the hole and one line about your golf shows for about a second while the app loads, such as *Handicap 14.2, down 0.8 this month*. A tap skips it.
- Phone layout with a bottom bar (Home, Rounds, +, Analysis, More), where + offers a new scorecard or adding a finished round; each page has its own address, so Back works.
- Shared course library: courses have tee sets, and each tee set has its own Course Rating, Slope Rating and par for men and for women. Search for a course when adding a round, or add it yourself. Search runs in the browser over a cached list of every course (name and town), so it finds a word from inside a name ("maritzburg" finds Pietermaritzburg), the town, a slip in spelling ("durbn"), short forms such as "pmb" and initials such as "rdgc". The Courses page is a plain list: My courses (starred first, then A to Z, or another order) and Find courses, which browses the whole library A-Z a page at a time and can be narrowed by source. Every course and rating is tagged **Handi official**, **Community** or **AI found** (read by an AI from the official GolfRSA lists, waiting for an admin to review) and shows who added it. Anyone can fill a missing rating and confirm or flag one; only official users can replace one (the old value is kept in history). Tap a course for its own page, with **My stats**, **Tees** and **Scorecard**; tap a tee set there to change, confirm or flag its rating. If a value is wrong for you, save your own: it applies only to your account.
- Rating table: choose men's or women's ratings in Settings; it decides which published rating scores your rounds.
- Course admin (admins only): find or browse every course (filter by tag or flagged), then edit everything about one in a single place: its name, town, country and tag, each tee set's name, 9 or 18 holes and tag, and every men's and women's par, rating and slope with who added it and its history. Add tee sets, approve AI found values, merge duplicates, review flagged ratings, make other players course adders and import official courses from a file. A rating that is replaced keeps its old value in the history.
- **Notifications**: turned on in Settings for each device, a phone tells its player when a friend invites them to a round, starts or adds one, when their score on a joined scorecard is ready, and about friend requests, also while Handi is closed. A small Worker at Cloudflare sends them: see [`notifier/`](notifier/README.md).
- **Works without signal**: once opened with signal, Handi opens with your rounds in flight mode, and rounds you add are sent when the signal returns. A bar says when you are offline, rounds that have not been sent are marked **Waiting to sync**, and a message says when they have. Settings → **Install Handi** puts it on a phone or computer with its own icon: a button where the browser has one, short steps for Share → Add to Home Screen on an iPhone.
- JSON backup export and import.
- **Daily** (in the menu): Handi Golf, a small golf minigame. Endless mode lets friends share a seed to play the same sequence of holes; Daily is the same three holes for everyone each day (UTC), one attempt, with a friends leaderboard and a global "better than X% of players" score. Invited rounds let any number of friends play the same nine holes in their own time, with a leaderboard and scorecards. See `docs/game.md`.

The result is an **estimate**, not an official Handicap Index. See the in-app guide for what is left out.

## Nine-hole rounds with friends

In **Daily → Rounds**, create a round, give it a name, and select the friends to invite. The host can invite more friends later. Everyone invited sees the round in the same tab and can play its nine holes at their own pace. Shots are saved to the player's account so they can leave and resume; a finished scorecard appears on the round leaderboard. Use **Refresh leaderboard** to see new results. Selecting a player's name opens their profile if you are friends, or offers a friend request if you are not.

The scorecard is shared with everyone invited to that round; shot-by-shot progress is private. Like the Daily game, scores are based on an honour system. If the hole generator or shot rules change in a future game version, existing unfinished rounds cannot safely be resumed without preserving that older version.

## How the data is stored

| Path (Firestore)                   | Contents                                                          | Who can access          |
| ---------------------------------- | ----------------------------------------------------------------- | ----------------------- |
| `roles/{uid}`                      | `admin` (set by hand) or `adder` (granted by an admin)            | You, and admins         |
| `courses/{venueId}`                | Shared library: course name, town, source tag, who added it       | Any signed-in user      |
| `courses/{venueId}/tees/{teeId}`   | A tee set with its men's and women's rating, slope and par        | Any signed-in user      |
| `courses/{venueId}/tees/{teeId}/history/{id}` | What a rating used to be before an official user replaced it | Any signed-in user |
| `courseChecks/{id}`                | "This rating is right" / "looks wrong"                            | Any signed-in user      |
| `users/{uid}`                      | Your settings                                                     | Only you                |
| `users/{uid}/rounds/{roundId}`     | Your rounds: course, tee set, holes, the rating used, and (optional) `holeScores`: 18 whole numbers, each hole against par; `putts` and `fairways` (`left`, `centre` or `right`): 18 entries, null where not recorded; `lost` (balls lost on each of 18 holes) or `lostTotal` (only the round's total); `scorecardId` when it came from a live round | Only you |
| `scorecards/{id}`                  | A live round's card: course, pars, players and every score, and the game with each player's handicap shots (its shape is in `js/live.js`) | The player who scored it (its owner), who alone can write it, and everybody with an entry for it |
| `users/{uid}/scorecards/{id}`      | Your entry for somebody else's card: an invite, or made with its code | You; the owner of the card can create it for a friend and remove it |
| `scorecards/{id}/people/{uid}`     | The name of somebody who joined, and which player they are       | The owner of the card, and that person |
| `scorecards/{id}/claimed/{1-3}`    | Which account a player on the card belongs to                    | Signed-in players who know the card's id |
| `lobbies/{code}`                   | A round that has not started, open to whoever has its code: course, date and names | Signed-in users with the code |
| `lobbies/{code}/people/{uid}`      | Who joined before the start, and their handicap                   | That player and the scorer |
| `scorecardCodes/{code}`            | The card a code opens, with its course, date and player names    | Signed-in players with the exact code |
| `users/{uid}/myCourses/{venueId}`  | Courses you have starred                                          | Only you                |
| `users/{uid}/myRatings/{id}`       | Your own rating and slope for a tee set (overrides the shared one) | Only you               |
| `users/{uid}/clubs/{clubId}`      | Your yardage book: a club's name, note, usual `miss`, `half`, `threeQuarter` and `full` carry, and `total`, in metres | Only you |
| `users/{uid}/game/{docId}`         | Game stats, settings and profile                                  | Only you                |
| `users/{uid}/game/playing`         | Whether friends see when you play, and which scorer may send it for you | Only you          |
| `users/{uid}/game/badges`          | The badges you picked, and a copy of what your rounds keep from their scorecards | Only you |
| `friendCodes/{code}`               | Friend code lookup and display name                               | Signed-in users with the code |
| `friendships/{pair}`               | Friend requests and accepted friendships                          | The two players         |
| `playerDirectory/{uid}`           | Searchable display name                                           | Any signed-in user      |
| `sharedStats/{uid}`                | Your handicap, best and last rounds, badges and game stats, for friends | You and accepted friends |
| `sharedRounds/{uid}`               | Every round, for friends (no notes or own ratings)                | You and accepted friends |
| `playing/{uid}`                    | How a live round is going, for friends: course, holes played, score against par, last three holes. No names or account numbers (`js/playing.js`) | You and accepted friends, for three hours; written by you or the scorer you joined |
| `dailyScores/{date_uid}`           | Daily game result                                                 | You and accepted friends |
| `dailyStats/{date}`                | Daily score histogram                                             | Any signed-in user      |
| `users/{uid}/gameRounds/{roundId}` | Invitations to nine-hole game rounds                              | Only you                |
| `gameRounds/{roundId}`             | Nine-hole game round metadata and participants                    | Invited players         |
| `gameRounds/{roundId}/progress/{uid}` | Saved shot progress                                            | Only the player         |
| `gameRounds/{roundId}/scores/{uid}` | Finished game scorecard                                         | Invited players         |

A course (or tee set) id is the name lower-cased with everything except letters and digits removed, so the same course can only exist once. Rules are in [`firestore.rules`](firestore.rules); they are what stop anyone giving themselves a role or an `official` tag.

### Roles and source tags

| Who | Can add as | Shared ratings |
| --- | --- | --- |
| Admin (you) | Handi official, community, or AI found (imports only) | Can replace any value; renames, retags and merges courses; grants the course-adder role; approves AI found data |
| Course adder | Handi official, or community | Can replace any value, and approve AI found values (the old one goes to history) |
| Everyone else | Community | Can fill an empty rating, never replace one |

`tools/seed/` holds the Durban and Pretoria seed (tagged AI found) and how to rebuild, load and review it.

The first admin is set by hand: in the Firebase console open **Firestore Database**, create the document `roles/YOUR_UID` with a field `role` = `admin` (your UID is under **Authentication → Users**). After that, use **Course admin** in the app to make others course adders.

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

**Firestore Database → Rules** → replace everything with the contents of [`firestore.rules`](firestore.rules) → **Publish**.

### 4. Connect the app to your project

1. **Project settings** (gear icon) → **General** → **Your apps** → add a **Web** app (`</>`).
2. Copy the `firebaseConfig` values it shows.
3. Paste them into [`js/firebase-config.js`](js/firebase-config.js), replacing each `PASTE_...` placeholder.
4. Commit and push. GitHub Pages republishes within a minute or two.

The config only identifies your project and is safe to commit. Access is enforced by sign-in and the Firestore rules.

### 5. Move existing data to the course library model (once)

If you used a version before tee sets existed, your courses, ratings and rounds need converting. Your existing ratings become White tees, men's ratings, tagged Handi official.

1. **Run the migration first**, before publishing the new rules or deploying (see [`tools/migrate-courses.mjs`](tools/migrate-courses.mjs) for the steps; it needs a service-account key kept outside the repository, and it does nothing without `--apply`).
2. Publish the new `firestore.rules`.
3. Deploy the site.
4. Run the migration again with `--cleanup` to remove the old fields.

### 6. GitHub Pages

**Settings → Pages → Build and deployment → Deploy from a branch → `main` / `/ (root)`.**

## Tests

`npm test` runs the unit tests and needs nothing installed. `npm run check` adds the emulator and browser checks that your changes need, and `npm run check all` runs every one of them once, before publishing.

Before pushing a change to the site, run `npm run bump`: it gives every script and stylesheet reference a new `?v=` stamp so browsers do not mix old and new files, and writes that version and the list of files into the service worker, `sw.js` (`npm test` checks they all agree). **Without a bump, nobody who has opened Handi before gets the change**, because their device keeps the version it saved. The security rules, the data layer and the app's main flows are also checked against the Firebase emulator; see [`tools/integration/README.md`](tools/integration/README.md).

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

## Project structure

```
.
├── index.html            Page markup
├── manifest.webmanifest, icons/   What an installed Handi is called and looks like
├── sw.js                 Keeps the site's files on the device (its file list is written by `npm run bump`)
├── notifier/             The Cloudflare Worker that sends notifications
├── css/
│   └── styles.css        All styling
├── js/
│   ├── app.js            Data, navigation, Rounds and Forecast
│   ├── home.js           The Home page
│   ├── home-stats.js     Its sums: the score you need, recent form, goals (unit-tested)
│   ├── home-target.js    What do I need to shoot?
│   ├── handicap.js       The handicap calculation (pure, unit-tested)
│   ├── insights.js       The Statistics tab; stats.js holds its sums
│   ├── prince-view.js    The Prince of Wales tab; prince.js holds its sums
│   ├── yardage-view.js   The Yardage book page; yardage.js holds its sums
│   ├── club-finder.js    "What do I hit?", on that page and in the Home pop-up
│   ├── charts.js, round-list.js, estimator.js, mobile.js, popover.js, help.js   Shared screen parts
│   ├── connection.js     Online, offline or syncing, and the words for it (pure)
│   ├── hole-stats.js     Putts, fairways and greens on a round (pure)
│   ├── hole-totals.js    The same over many rounds, and hole by hole at a course (pure)
│   ├── shot-panel.js     Putts, fairways and greens on the Statistics tab
│   ├── course-page.js    One course's page: My stats, Tees, Scorecard
│   ├── course-tees.js    Its tees and scorecard tabs, and the page of one tee set
│   ├── course-forms.js   Course form pieces the list and that page share
│   ├── account.js        The Account page
│   ├── delete-account.js Deletes everything kept about a player, and takes their name out of what others still need
│   ├── help-page.js      Searching the Help page (its text is in index.html)
│   ├── import-guide.js   The page #help/import: the format of an import file, and the text to give to an AI
│   ├── legal.js          The privacy notice and terms (draft); legal-details.js holds what only the owner can supply
│   ├── legal-view.js     Shows them in the app and while signed out
│   ├── offline.js        Registers sw.js and looks for new versions
│   ├── install-view.js   "Install Handi" in Settings; install.js picks the help for the device
│   ├── update-view.js    "Updates" in Settings: looks for a new version and starts it
│   ├── notify-view.js    Notifications: the panel in Settings; notify.js, notify-firebase.js and notify-config.js belong to it
│   ├── firebase.js       Sign-in and the player's own Firestore data
│   ├── courses.js        Course library logic (ids, search, source tags, rating resolution)
│   ├── course-data.js    Course library reads and writes
│   ├── round-sheet.js    The Add / Edit round sheet
│   ├── course-picker.js Choosing a course and tees, for Add round and a live round
│   ├── live.js          A live round: totals, changes to a card, turning it into a round (pure)
│   ├── live-store.js    The live round's copy on the phone
│   ├── live-start.js    Starting a live round
│   ├── lobby.js         Inviting players before the start, for the scorer
│   ├── live-view.js     Scoring, checking, finishing and correcting it
│   ├── formats.js       The games and handicap shots on a live round (pure)
│   ├── format-picker.js The window to choose and set up a game, and the one for its points
│   ├── format-view.js   How the game stands, on every page that shows it
│   ├── scramble.js      Whose shots a team used, and its handicap shots (pure); scramble-view.js asks for them
│   ├── game-facts.js    What happened in a game, hole by hole (pure)
│   ├── game-card-stats.js The stats of the game on one scorecard; game-card-stats-view.js shows them
│   ├── games-record.js  All your games added up; games-record-view.js is the Games tab of Analysis
│   ├── stats/           The stats of one game each, on the scorecard and in the Games tab; index.js says what a file has
│   ├── scorecards-firebase.js Firestore for scorecards and joining them
│   ├── joining.js       Who may join as whom, codes and links (pure)
│   ├── join-view.js     Invites, the Join page, the link and code, Add to my rounds
│   ├── player-picker.js The window for adding players: friends, or someone else
│   ├── scorecard-image.js The picture of a scorecard
│   ├── game-image.js    The picture of its game, hole by hole; picture-draw.js has what both share
│   ├── codes.js         Eight-character codes, for friends and scorecards
│   ├── scorecards-view.js The Scorecards page and the full card
│   ├── course-library.js The Courses list: My courses, Find courses
│   ├── admin.js          The Course admin page
│   ├── firebase-config.js  Your Firebase project settings (the one file to edit)
│   ├── play.js           The Play view and Friends dialog
│   ├── friends-list.js   The pieces of the Friends page
│   ├── playing.js        Friends who are playing now: what is shared, and its texts (pure)
│   ├── playing-firebase.js Firestore for it
│   ├── playing-share.js  Sharing it, on the scorer's phone and the players' phones
│   ├── playing-now.js    Reading who is playing
│   ├── versus.js         Head to head: you against a friend, from shared scorecards (pure)
│   ├── versus-claims.js  Who was on a card: asked once, kept on the device
│   ├── versus-firebase.js Firestore for it
│   ├── versus-view.js    The Head to head tab, and the panel on a friend's page
│   ├── game-firebase.js  Firestore adapters and friends logic for the game
│   └── game/             Handi Golf itself (no Firebase, no app imports)
├── game/                 Standalone game page, game styles, local adapters
├── tools/  tests/        Hole gallery, balance bot, migration and import tools, emulator checks (`npm run check`); `node --test`
├── docs/game.md          How the game works
├── firestore.rules       Firestore security rules (publish after every change)
└── README.md
```
