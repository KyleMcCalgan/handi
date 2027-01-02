# How Handi is built

To run it yourself, see [Run your own copy](setup.md).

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

A course (or tee set) id is the name lower-cased with everything except letters and digits removed, so the same course can only exist once. Rules are in [`firestore.rules`](../firestore.rules); they are what stop anyone giving themselves a role or an `official` tag.

### Roles and source tags

| Who | Can add as | Shared ratings |
| --- | --- | --- |
| Admin (you) | Handi official, community, or AI found (imports only) | Can replace any value; renames, retags and merges courses; grants the course-adder role; approves AI found data |
| Course adder | Handi official, or community | Can replace any value, and approve AI found values (the old one goes to history) |
| Everyone else | Community | Can fill an empty rating, never replace one |

`tools/seed/` holds the Durban and Pretoria seed (tagged AI found) and how to rebuild, load and review it.

The first admin is set by hand: in the Firebase console open **Firestore Database**, create the document `roles/YOUR_UID` with a field `role` = `admin` (your UID is under **Authentication → Users**). After that, use **Course admin** in the app to make others course adders.

## Tests

`npm test` runs the unit tests and needs nothing installed. `npm run check` adds the emulator and browser checks that your changes need, and `npm run check all` runs every one of them once, before publishing.

Before pushing a change to the site, run `npm run bump`: it gives every script and stylesheet reference a new `?v=` stamp so browsers do not mix old and new files, and writes that version and the list of files into the service worker, `sw.js` (`npm test` checks they all agree). **Without a bump, nobody who has opened Handi before gets the change**, because their device keeps the version it saved. The security rules, the data layer and the app's main flows are also checked against the Firebase emulator; see [`tools/integration/README.md`](../tools/integration/README.md).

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
├── tools/  tests/        Hole gallery, balance bot, migration and import tools, emulator checks (`npm run check`), the README's pictures (`tools/readme/`); `node --test`
├── docs/                 features.md, setup.md, how-it-is-built.md (this page), game.md (how the game works), the plans, and media/ for the README
├── firestore.rules       Firestore security rules (publish after every change)
└── README.md
```
