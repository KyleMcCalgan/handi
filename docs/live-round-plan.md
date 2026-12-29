# Live round and shared scorecards: draft plan

Status: **steps 1 to 5 built** (22 December 2026; see `status-and-next-steps.md`). Step 6 is a list of ideas for later; its games are built (23 December 2026; see `game-formats-plan.md`). Joining before the round starts is planned next, in `joining-and-handicaps-plan.md`.

One person, the **owner**, creates a scorecard and scores the round on their phone for up to four players. Everyone who
joins sees the same full scorecard on a new Scorecards page and can add their own score to their rounds.

## 1. The idea in short

1. **Create.** The owner picks the course and adds up to three other players.
2. **They join**, in one of three ways:

| Way in | Who it is for | When |
| --- | --- | --- |
| **Friend invite**, accepted in the app | Handi friends | Before, during or after the round |
| **Link or code** | People with Handi who are not friends | Before, during or after the round |
| **Picture with a link** | People without Handi, who sign up first | After the round |

3. **Play.** The owner scores everybody, whether or not they have joined yet.
4. **Save.** The owner's score goes into their rounds. Everybody else who played is offered **Add to my rounds**.

**However somebody joins, they get the same thing:** the whole scorecard, and their own score to add to their rounds. Joining
by link, code or picture never makes anyone friends.

| Question | Decision |
| --- | --- |
| Who can see a scorecard? | Only people who joined it. They see everybody's scores. |
| Adding the score to your rounds | Offered once the owner has saved the card. One tap, and only your own score. |
| Correcting a saved card | Changes the card and the owner's own round. Never anybody else's round. |
| While playing | Kept on the owner's phone, and copied to the database every three holes when there is internet. |
| What is recorded? | Strokes, putts and the fairway (left, centre, right), for every player. |

## 2. Playing the round

### Start

"Score it live" on Home, and next to the normal Add round.

1. **Course and tees**, using the same picker as Add round, and 9 or 18 holes.
2. **Who is playing:** up to three more. Pick a friend, or type a name, and choose their tees (the owner's by default). A typed
   name can be anybody: they join later with the link, code or picture, or never.
3. **What to record:** strokes always; "Putts and fairways" is one switch, on by default.

If the course has no scorecard, the owner enters each hole's par on reaching it, and its stroke index if they know it. When
every hole has a par, Check offers to save the scorecard to the shared library. A round of nine at an 18-hole course cannot.

Pars, stroke indexes and tee names are copied into the round, so nothing is looked up later. Friends are invited straight
away, or when signal returns. The card's link and code are shown here and stay on the scorecard, so somebody can join on
the first tee.

### One screen per hole

```
 ‹   Hole 7 · Par 4 · SI 3    ›
 ---------------------------------
 Kyle            +4    [−]  5  [+]
   Putts [−] 2 [+]     [ L | C | R ]
 Josh            +7    [−]  4  [+]
   Putts [−] 1 [+]     [ L | C | R ]
 Dave            +2    [−]  –  [+]
   Putts [−] – [+]     [ L | C | R ]
 ---------------------------------
 What do I hit?         Scorecard
```

- The first tap on + or − fills in par, so most holes take one or two taps.
- Fairway: **C** is a hit, **L** and **R** are misses. Hidden on par 3s. Tap again to clear.
- Putts and fairways are optional. Putts can never be more than the strokes.
- Swipe or use the arrows to change hole. A missing score is marked but never blocks you.
- While the group plays a game there is a card above the scores with help for the tee, which folds to one line, and a card under them
  that says what the last score would do and what the hole paid and why (`game-helpers-plan.md`).

### The whole scorecard

- Opens from any hole. Tapping a hole goes to it.
- **Landscape:** all 18 holes across, with par, stroke index, every player, and out, in and total. Turning the phone opens
  it; turning back returns to the hole.
- **Portrait:** the front nine above the back nine, which also covers phones with rotation locked.
- A switch shows strokes, putts or fairways.

### Finish

1. **Check** the full card, with missing holes pointed out. Fill them in, save a player's front nine as 9 holes, or leave
   that player without a round.
2. **Finish** works with no signal: "Ready to submit". It goes up the next time Handi is open with internet.
3. The owner's score is added to their rounds, everyone else who joined is offered theirs, and the owner sees the finished
   scorecard with **Share picture**.

## 3. Keeping the round safe

- Every tap is saved on the phone at once, so closing the app or a flat battery loses nothing.
- After every third hole the whole card is sent to the database, if there is internet. If there was none, it is sent as
  soon as there is, and again at the end.
- **If the phone is lost,** signing in on another one offers "Continue your round" from the last copy. At most the holes
  since then are gone. Only a round with no internet from start to finish can be lost completely.
- Continuing on another phone takes the round over. If the old phone comes back it is told so, and cannot overwrite it.
- A bonus: friends who have joined can follow the scores, up to the last copy ("After hole 6").

## 4. Scorecards

### The page

A new menu item, **Scorecards**, under Rounds (under More on a phone). It lists every card you own or have joined, newest
first, with course, date and players. Friend invites sit at the top, with **Join** and **No thanks**, and there is an **Enter
a code** box. Opening a card shows the same full view as during the round.

### Adding your score to your rounds

- Once the owner saves the card, everyone who played and joined sees **Add to my rounds** on the scorecard and on Home. One
  tap adds it. Ignoring it is fine: the button stays on the scorecard.
- Only your own score is added. Nobody, including the owner, can write into another player's rounds.
- It counts as qualifying to start with, as a normal new round does, and can be edited or deleted like any other.
- Your own rating table and own values score it. A new player is asked for men's or women's ratings first.
- If you already have a round at that course on that date, Handi says so before adding another.

### Links both ways

A round added from a scorecard has a **View scorecard** button on its page in Rounds. The scorecard has **My round**.

### Corrections

- Only the owner can correct a card. Everyone on it then sees the corrected card.
- If the owner corrects **their own** score, their saved round is updated too: score, holes, putts and fairways. Their notes,
  qualifying choice and rating stay as they were. If they deleted that round, it stays deleted.
- If the owner corrects **somebody else's** score, a round that player has already added does not change.
- Editing a round never changes the card.

### The owner's controls

Correct a score, share, see who has joined and remove them, change or turn off the link and code, delete the card. Deleting
it leaves everyone's rounds alone, and their button then says the card is no longer available.

## 5. Joining

### A friend invite

The friend gets a badge and a card on Home: "Kyle added you to a scorecard". **Join** puts it on their Scorecards page, as
the player the owner picked for them.

### The link or code

Each card has **one** link and one code, which are the same thing: 8 letters and digits, like a friend code.

1. Open the link, or type the code on the Scorecards page.
2. Handi shows the course, the date and the players nobody has claimed: **Which player are you?** Dave / Sam / I did not play.
3. That is all. They have the same card, and the same button to add their score, as a friend would.

- A player can be claimed once, so two people can never both be Dave. If the wrong person does, the owner removes them and
  the name is free again.
- "I did not play" shows the scorecard with no score to add. This is also how the owner lets somebody see an old card later.
- The four-player limit is on players. Looking at a card has no limit.
- The code works once the card has reached the database, so a round started with no signal has to get signal first.

### The picture, for people without Handi

(Since 29 December 2026: **Share**, at any time and with a second picture of the game; see `status-and-next-steps.md`.)

After the round, **Share picture** opens the phone's own share menu (WhatsApp and so on) with a picture and this caption:

> Our round at Royal Durban. Join Handi to see the full scorecard and add your score to your rounds: *link*

- It is the same link as above. Somebody with no account signs up first, and the link is remembered through sign-up.
- If they do nothing, they still have the picture.
- The picture is a PNG drawn on the phone, so it is not uploaded anywhere. To stay readable in a chat it holds only the
  course, date, pars, names (shortened to about 12 letters), strokes per hole, and out, in and total. Putts, fairways,
  stroke indexes, tees and handicap shots are left out. With a game it also has the game's name and result, and the caption
  says the result. It also has each player's score against par, the code and Handi's address.
- On a computer it downloads the picture and copies the caption. Some apps drop the caption when a picture is attached, so
  there is also a **Send link** button, and the code is printed on the picture itself.
- On an iPhone links open in Safari, not the installed app. Joining there still works, because it is saved to the account.

Anyone who joined without being a friend sees an ordinary **Add friend** button for the owner. Nothing is sent unless they
tap it.

## 6. Offline: Handi as an installed app (PWA)

Firebase already keeps your rounds, friends and sign-in on the device, and the course list is saved. What is missing is
that **the page itself cannot open without signal**.

| Piece | What it does |
| --- | --- |
| `manifest.webmanifest` and icons | Lets a phone install Handi, full screen, in portrait or landscape |
| `sw.js` (service worker) | Keeps the site's files (about 0.8 MB) and the three Firebase files on the phone |
| IndexedDB store | Holds the live round |
| `navigator.storage.persist()` | Asks the phone not to clear it |
| Update handling | A new version is used only at the next start, never during a live round |

- `npm run bump` also writes the file list and version into `sw.js`, and a test checks no file is missing.
- iPhone installs with Share → Add to Home Screen, so Handi shows short instructions. The installed app has its own storage,
  so players sign in once more. Starting a round suggests installing first.
- Google sign-in uses a pop-up, which can misbehave in installed iPhone apps. **Test this first.**
- A course needs to have been opened with signal once for its tees and pars to be there offline. Otherwise the owner types
  them in.

## 7. Data

| Path | Contents | Who |
| --- | --- | --- |
| `scorecards/{id}` | Owner, course, date, pars, stroke indexes, `playing` or `finished`, last hole, and up to four players with name, tees, strokes, putts and fairways. Optional `format`: the game and, with handicap shots, each player's shots | Owner writes; anyone holding an entry below reads |
| `users/{uid}/scorecards/{id}` | Your access to a card: owner, course, date, which player you are (or none), and whether you have joined | Created by the owner for a friend invite, or by you with the code. The owner can remove it |
| `scorecards/{id}/people/{uid}` | Name of somebody who joined, and which player they are | Added in the same step as joining; the owner reads it and removes people |
| `scorecards/{id}/claimed/{player}` | Who has claimed a player, so it can happen only once | Added in the same step, or by the owner with an invite, so a friend's place is held until they answer; removed by the owner to free it |
| `scorecardCodes/{code}` | Which card a code opens, with its course, date and player names | Owner creates and removes it; looked up by exact code, never listed |
| `users/{uid}/rounds/{id}` | New optional fields: `putts`, `fairways`, `scorecardId` | Only that player, as now |

- Giving access through an entry in the player's own area is how invited Handi Golf rounds already work.
- Strokes, putts and fairways are one entry per hole. In a round, strokes are kept against par (`holeScores`), as now.
- **Greens in regulation come free:** strokes minus putts, compared with par minus two.
- In the document, strokes, putts and fairways are one list each for all players, player after player. A list inside every
  player took the security rules past the 1,000 steps they may use for a four-player card.
- 9-hole rounds save only the total to your rounds, as now. The scorecard keeps every hole.
- Putts and fairways can also be typed on Add and Edit round, show on the round's page, and go in the JSON backup.

### Rules

- Only the owner can write a card, and only within limits: four players, sensible strokes and putts, no unknown fields.
- The owner can invite only **accepted friends** directly. Anyone else needs the exact code of a card, while it is turned on.
- A player can be claimed only when nobody else has them.
- Nobody can write to anybody else's rounds.
- Rounds take their id from the scorecard, so retrying after a lost connection never adds a second one.

### Privacy

- Joining a card shows your name and scores to everybody on it, including people who are not your friends. The Join screen
  says so. Handicaps and round notes are never on a card. In a game with handicap shots, each player's shots are, and
  everybody on the card sees them.
- Anybody given the link can open the card, so the owner can change it or turn it off. People who have joined stay.
- "No thanks" adds nothing. The card keeps the scores the owner entered.
- Deleting an account deletes the cards that person owned. On other people's cards their name becomes "Deleted player" and the scores stay.

### Writes

| For a full 18 holes with four players | Writes |
| --- | --- |
| Creating the card, its code and three invites | 5 |
| A copy every three holes, the last being the finished card | 6 |
| Each player joining | 1 to 3 |
| Each player adding their round | 1 |

About **25** at most in all, against a free allowance of 20,000 a day. Every tap would have been 100 to 300.

## 8. How it fits the code

| File | Job |
| --- | --- |
| `js/live.js` | Pure sums: totals, missing holes, greens, when to copy, turning a card into a round. Unit-tested |
| `js/live-store.js` | The copy on the phone (IndexedDB) |
| `js/live-view.js` | Start, hole, check and finish screens |
| `js/scorecards-firebase.js` | Copies, invites, codes, joining, adding your round |
| `js/scorecards-view.js` | The Scorecards page and the full card, also used while playing |
| `js/scorecard-image.js` | The picture |
| `sw.js`, `manifest.webmanifest` | Offline opening and installing |

- The course and tee picker is separated out of `round-sheet.js` so both use one copy.
- `js/scorecard.js` is already a course's pars and stroke indexes. The page names stay different: "Scorecards" for played
  rounds, "Course scorecard" for that.
- Addresses: `#live`, `#live/7`, `#live/card`, `#live/finish`, `#scorecards`, `#scorecards/<id>`, `#join/<code>`.

## 9. Order of work

| Step | What | Done when |
| --- | --- | --- |
| 1 | **Offline app:** manifest, service worker, install help, updates | Handi opens in flight mode on a real iPhone and Android |
| 2 | **Putts and fairways** on rounds | They can be entered and seen without a live round |
| 3 | **Live round and Scorecards page**, owner only: holes, landscape card, copies, continue on another phone, linked round | A round scored in flight mode is submitted later, and one can be continued on a second phone |
| 4 | **Joining:** friend invites, link and code, Add to my rounds | A friend and somebody who is not a friend both join late, see the same card and add their rounds |
| 5 | **Picture:** drawing, sharing, sign-up from the link | Someone with no account goes from the picture to having the round |
| 6 | **Later:** putting and fairway statistics, net score, Stableford, matchplay and skins (the games: built, see `game-formats-plan.md`) | |

Each step can go live by itself, with rules published before the site.

**Checks:** unit tests for the sums; rules checks that strangers, removed players, switched-off codes and claiming a player twice
are refused; an app check that scores as one user and joins as another, including
no signal, joining late and submitting twice. Flight mode, rotation,
installing, sharing and iPhone sign-in need real phones.
