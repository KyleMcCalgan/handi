# Game formats on the live scorecard

Status: **built and published on 23 December 2026 (site version `20261223-14`).** Planned at commit `3cad2f6`, site version `20261223-13`.

A group scoring a round live can also play a game: matchplay, Stableford, skins and others. The owner enters strokes as now,
and Handi works out how the game stands. The game never changes anybody's strokes, saved round or handicap.

The live scorecard itself is described in `live-round-plan.md`.

**Built differently from the text below:**

- Strokeplay never compares against par: the game stops at the first hole without everybody's score, so all totals cover the same holes.
- The holes in the Game panel are folded under "Hole by hole".
- Ratings are always for 18 holes in Handi, also on tees of nine. Only a par for nine is doubled.
- `standing()` and the other functions are described in `js/formats.js`, which is more exact than section 5.

## 1. Decided with the owner

| Question | Decision |
| --- | --- |
| Which games | As many as possible, in a clear list with the common ones at the top |
| Handicap shots | One switch for the game, off or on. A friend on Handi has their handicap filled in. For anybody else there is a place to type one |
| How many shots | The full handicap for every game. Allowances (95%, 90% and so on) come later, see `ideas.md` |
| No stroke index on the course | Typed in hole by hole on the way round, as Handi already allows |
| Games at once | One. Store it so that a second could be added later |
| What is counted | Points, holes and skins. Never money |
| Changing the game | It can be added, changed or removed at any time, and is worked out again from the scores so far |

The details below fill in what those decisions leave open. Change one only for a good reason, and say so in the hand-over.

## 2. The games

Fifteen, in this order. Players 1 to 4 are the places on the card. "Pairs" means two sides of two.

| Group | `type` | Name | Players | Holes |
| --- | --- | --- | --- | --- |
| **Popular** | `match` | Matchplay | 2, or 4 in pairs | 9, 18 |
| | `stableford` | Stableford | 1 to 4, or 4 in pairs | 9, 18 |
| | `skins` | Skins | 2 to 4 | 9, 18 |
| | `stroke` | Strokeplay | 2 to 4 | 9, 18 |
| | `nassau` | Nassau | 2, or 4 in pairs | 18 |
| **In pairs** | `bestball` | Best ball | 4 in pairs | 9, 18 |
| | `scramble` | Scramble (since 29 December 2026) | 2 to 4 as one team, or 4 in pairs | 9, 18 |
| | `sixes` | Sixes | 4 | 18 |
| | `highlow` | High-low | 4 in pairs | 9, 18 |
| | `vegas` | Vegas | 4 in pairs | 9, 18 |
| **Something different** | `wolf` | Wolf | 3 or 4 | 9, 18 |
| | `nines` | Nines | 3 | 9, 18 |
| | `bingo` | Bingo bango bongo | 2 to 4 | 9, 18 |
| | `rabbit` | Rabbit | 2 to 4 | 9, 18 |
| | `par` | Against par | 1 to 4 | 9, 18 |

**Not included: foursomes and greensomes.** The team plays one ball. They could work as scramble does, with the score of the team on
every player of it, but who hit which shot follows other rules there.

### Rules of each game

"Net" is strokes minus shots received on that hole. With the switch off, net is the strokes. In pairs, a side's score on a
hole is the lower net of the two, unless it says otherwise.

| Game | How a hole counts | Result |
| --- | --- | --- |
| Matchplay | Lower net wins the hole; the same halves it | "Ann 2 up, 5 to play", then "Ann won 3 & 2", "Ann won 1 up" or "Halved". Decided once a side is up by more holes than are left; later holes do not change it |
| Nassau | Three separate matches: front nine, back nine and all 18 | A line for each match. One point for each match won, none for a halved one |
| Stableford | 2 points for a net par, 1 more for each stroke better, 1 fewer for each worse, never below 0. Pairs: the better score of the two | Most points |
| Skins | The lowest net alone wins a skin and all that were carried. A tie carries one to the next hole | Most skins. Skins still carried after the last hole are not won by anybody; say how many |
| Strokeplay | Net strokes added up | Lowest total. While players have played different numbers of holes, compare net against par |
| Best ball | The side's lower net, added up | Lowest total |
| Scramble | One score for the team, after the team's shots. See below | One team: against par, and nobody wins ("4 under par"; strokes while a par is missing). Two against two: lowest total, a tie is possible |
| Sixes | Three matches of six holes: players 1+2 v 3+4, then 1+3 v 2+4, then 1+4 v 2+3 | One point to each player of the side that wins a match, half a point each if halved |
| High-low | Two points a hole: the lower nets compared, and the higher nets compared. A tie gives nobody that point | Most points |
| Vegas | A side's two nets make a number, lower digit first (4 and 5 is 45). If either net is 10 or more, the higher goes first (4 and 10 is 104). The lower number wins the difference in points. A net below 1 counts as 1 | Most points |
| Wolf | See below | Most points |
| Nines | Nine points a hole. No ties: 5, 3, 1. Two tie for best: 4, 4, 1. Two tie for worst: 5, 2, 2. All tie: 3, 3, 3 | Most points |
| Bingo bango bongo | One point each for: first on the green, nearest the pin once all are on, first in the hole. Handicap shots have no effect, so the switch is not offered | Most points |
| Rabbit | Winning a hole alone, by net, takes the rabbit from whoever has it. A tie changes nothing | Holding it after 9 and after 18 is worth a point each. A 9-hole round has one |
| Against par | Net below par +1, net par 0, net above par -1 | Highest total |

**Wolf.** The wolf changes every hole, in the order of the card, from the first hole played. On the last two holes
(since 29 December 2026, `lastWolf`) it is whoever is last on points at that moment; of players level in last place, the one whose
turn would come first. Cards from before keep the old order. After the tee shots, the wolf picks a partner or plays alone. The wolf's side against the
others, lower net of each side:

- Wolf and partner win: 2 points each. The others win: 3 points each.
- The wolf wins alone: 4 points. The wolf loses alone: 1 point to each of the others.
- **Blind** (since 26 December 2026): the wolf says so before anyone tees off, tees off first and plays alone. Winning is worth 8 points,
  losing 2 to each of the others.
- A tie gives nobody points.

### Scramble

Everybody hits, the team picks the best shot, and everybody plays the next one from there. The owner's idea: enter one score, and also see
whose shots were used where.

- **One score for a team.** The card keeps it as the same `strokes` (and `putts`) for every player of the team, and every change in
  `js/live.js` is one for all of them, so older parts that read `strokes` still work. `teamScore(card)` says that they are the team's, and
  `teamsOn(card)` who play together. The hole screen asks each team once, in both ways to enter scores. No fairways and no lost balls.
- **Whose shots** is asked right after the score, one tap for each stroke: the tee shot, the ones between, and who holed it. "Nobody" is for a
  penalty stroke or not known. It is always optional: Skip, or just go to the next hole. It can be told or changed later. A new score keeps
  the tee shot and the holed one; the ones between go, or become not told.
- **It is nobody's round.** `saveChoices` gives only `none`, so it is never added to rounds, not offered to players who joined, and never in a
  handicap, a badge, the hole stats or the strokes and holes of head to head. Friends who follow see how far the round is, not a score. The
  result of two against two does count in head to head and in the Games tab.
- **No way in or out once a score is in** (`mayBecome`): a team's score would become a player's, or the other way round. The two teams cannot
  change then either. Handicap shots can.

### Holes that cannot be worked out yet

A hole counts once every player in the game has a score on it, plus whatever else the game needs: par (Stableford, Against
par), the stroke index when shots depend on it, the wolf's pick, the three bingo marks.

**The game is worked out hole by hole from the first hole, and stops at the first one that cannot be worked out.** It says which hole
and what is missing, in one line that opens that hole. That way carried skins and match scores are never wrong. The holes
nobody has reached yet are not "missing". Nor is the hole being played.

Rounds that start on another hole, such as the tenth of 18, are not known to the card today: `first` is only for nine holes.
Leave that as it is.

A player who picks up needs a number too: the score they would most likely have made. Say so once, in Help. Do not add a
"no score" mark: a missing score also stops that player's round from being saved.

## 3. Handicap shots

### Where the number comes from

1. **You:** your handicap in Handi. `courseContext()` in `js/app.js` gives `handicap: null` in Over par mode, so it also needs
   the value and the mode.
2. **A friend who was picked from the friends list:** `social.fetchShared(uid)` gives `handicap` and `mode`, unless they share at
   level None. Ask as soon as the friend is picked. With no signal, or nothing shared, the field is empty and can be typed.
3. **Anybody else:** typed, whole or with one decimal.

### From handicap to shots

- Mode `differential`, or typed: `courseHandicap(handicap, rating, slope, par)` in `js/courses.js`, on that player's own tees. With no
  rating for those tees, the handicap rounded. A friend's or typed player's rating table (men's or women's) is not known: use the
  only one the tees have, or else yours. The number can be changed, so this does not have to be asked.
- Mode `overPar`: the handicap rounded. It is already strokes over par.
- Limits: -10 to 54. Below 0 gives shots back.
- Always the number for 18 holes, also for nine. Shots fall on the holes whose stroke index they reach, so a nine gets its share.

### Which holes

With `n` shots, a hole gets `floor(n / 18)`, and one more if its stroke index is at most `n mod 18`. A player with -2 gives a shot
back on the two highest stroke indexes, 18 and 17.

- **Against each other** (matchplay, Nassau, sixes, skins, high-low, vegas, wolf, nines, rabbit): the lowest player plays with none,
  and the others get the difference.
- **Against the course** (Stableford, strokeplay, best ball, against par): everybody gets their own.
- **Scramble:** a team gets a part of its players' shots, from the lowest to the highest: 35% and 15% for two, 30%, 20% and 10% for
  three, 25%, 20%, 15% and 10% for four. A half goes up. Shots of 4, 10, 16 and 20 give 1 + 2 + 2.4 + 2 = 7.4, so 7. The card has the
  players' own shots, and `teamShots()` in `js/scramble.js` works out the rest. Two teams each play with all of theirs.
- A course of nine holes has stroke indexes 1 to 9. For shots, count index `k` as `2k - 1`. The start screen knows this (`courseHoles`), the card does not,
  so it is stored in the game as `nineIndex: true`.
- When a player's shots divide evenly by 18, no stroke index is needed.
- An 18-hole round on a nine-hole course has no stroke indexes on the card now. They are typed, or the game is played without shots.

### Privacy

Handicaps have never been on a shared card. With the switch on, the **shots** of each player are, and everybody on the card can see
them, including people who are not friends. So:

- Store the shots only. Never store the handicap, where it came from, or anybody's account number.
- The start screen says it in one short sentence under the switch.
- The Join page (`js/join-view.js`, "Your handicap and notes never do"), `js/legal.js` and `live-round-plan.md` all say handicaps are never shown.
  Change each to say what is now true.
- The shared picture shows the result, not the shots.

## 4. What the players see

Keep the look: green, rounded cards, the same segments, pills and "i" circles as now. No filler text. Everything has to fit at 320 wide.
Say **game** on screen. (`js/game/` and "Handi Golf" are the mini golf game and have nothing to do with this.)

### Choosing a game

- On the start screen, a **Game** section between Players and What to record, showing one row: "Just score" and Change.
- Change opens a window like the one for players (`js/player-picker.js`). At the top is "Just score", then the three groups. Each game
  is a tile with its name, one line saying how it is won, and an "i" for the full rules (about three sentences).
- Only games for this number of players and holes can be chosen. The rest are folded under "With other numbers of players", each
  saying what it needs: "3 players".
- Below the chosen game, only what it needs: the two sides for pairs (tap a player to move them across), and the handicap switch.
- With the switch on, a row for each player: name, handicap field (filled in or empty) and the shots, with minus and plus. Typing a handicap works
  out the shots; the shots can also be changed directly.
- Changing the players, tees or holes afterwards keeps the choice while it still fits. If it no longer does, it goes back to Just score and says why.

### While playing

(The hole screen also has help for every hole, above and under the scores: see `game-helpers-plan.md`.)

- On the hole screen, **one line** with how the game stands, under the hole strip. It never pushes the score buttons off a small phone.
- A dot for each shot a player receives, beside their name.
- Wolf: who is the wolf, and a button for each possible partner and "Alone". Bingo bango bongo: three rows of player buttons. Only on these games.
- Tapping the line opens the scorecard page, which has a **Game** panel: the standing, then a row per hole with who won it or the points.
  From there the game can be changed or removed.
- Changing to a game that needs marks for earlier holes (wolf, bingo) lists those holes, each opening that hole.

### Afterwards

- **Finish page:** the result above the players, and a line for anything missing. An unfinished game never stops the round from being finished.
- **Finished card** (`js/scorecards-view.js`): the same Game panel, for everybody on the card, also while the round is played.
- **Correcting scores** works the game out again. The game can be changed there too.
- **Picture:** one band with the name of the game and the result. **Caption:** the result in words.
- **Scorecards list:** the name of the game among the facts of the card.

## 5. How it is built

### Stored on the card

One optional field in `scorecards/{id}`. A card without it is Just score, so every existing card stays valid.

```js
format: {
  type: 'wolf',              // a `type` from section 2
  sides: [0, 1, 0, 1],       // only for games in pairs: the side of each player, two of each
  shots: [0, 12, 18, 5],     // only with the switch on: one whole number per player, for 18 holes
  nineIndex: true,           // only when the course's stroke indexes go from 1 to 9
  wolfFirst: true,           // only for wolf, when the group chose that the wolf tees off first. Absent: the wolf tees off last
  lastWolf: true,            // only for wolf: the last two holes go by points. Absent on cards from before 29 December 2026
  marks: ['1', 'x', '', …],  // only for wolf and bingo: one text per hole
  points: '2,3,6,1,12,2',    // only when the group chose its own points: a number for each outcome, in the order of OUTCOMES
}
```

- `marks` for wolf: the partner's place on the card (`'0'` to `'3'`), `'x'` for alone, `'xx'` for blind, `''` for not picked. For bingo: three characters, a place or
  `'-'` for each of the three points, such as `'02-'`.
- `marks` for scramble (`js/scramble.js`): whose shots, with one character for every stroke of the hole: a place, or `'-'` for not told or
  nobody. The tee shot is first and the shot that was holed last. `'201-3'` is a five: Cat's tee shot, then Ann's, Ben's, one not told, and Dan
  holed it. Two teams have a `/` between them, side 0 first: `'02-0/133'`, and `'/133'` when the first told nothing. `''` is nothing told.
  A mark with more or fewer characters than the score is not used. An older version of the site cannot read this game and shows the card
  as one without a game.
- `points`: `OUTCOMES` in `js/formats.js` has the outcomes of each game, their order and their usual points, and is the only place with them. The
  order may never change, and an outcome can only be added at the end. Everything that pays or tells points asks `pointsOf(format)`. A text that is not
  right is left out, so the game goes on with the usual points. An older version of the site ignores the field and shows the usual points.
  Stableford's usual points have no most (4 under par is 6); a group's own stop at "Albatross or better". Matchplay, skins, strokeplay, best
  ball, scramble and Vegas have none to choose.
- **No names and no account numbers in here.** Deleting an account (`js/delete-account.js`) takes the name out of `players` and nothing else.
- Results are never stored. They are always worked out from the card, so they cannot disagree with the scores.
- `toDocument` and `readCard` in `js/live.js` already pass unknown fields through, so a phone with an older version of the site keeps the
  game. `readCard` has to check the field: a card can come from somebody else's phone. Anything wrong with it means no game, never an error.

### Security rules

- `validScorecard` in `firestore.rules` gets `format` in its list of keys, and as few checks as possible. A write may take 1,000 steps and
  the largest card is now within a few steps of that limit, so anything added to the
  rules has to make room (see `game-helpers-plan.md`).
- Check: only these keys, a known `type`, `sides` and `shots` as long as `players`, `shots` within limits, `marks` as long as `holes` with little text in all.
  Use whole-list checks (`hasOnly`, `size`, `join('').size()`), not one per player.
- `tools/course-rules-check.mjs` has "the largest card, sent with the owner's round". Add the largest game to it. It has to pass with room to spare: also
  check it with the longest names. If it does not fit, drop checks before dropping features, because the reader checks everything again.
- **The rules have to be published before the site.** Until then, a card with a game would be refused.

### The interface between the parts

`js/formats.js` is pure: no DOM, no Firebase. The screens use only this, so both can be built at the same time.

```js
FORMATS       // [{ type, name, group, line, rules, needs }] in the order of section 2. `line` is the one-liner, `rules` the text behind the "i"
fits(type, { players, holes })          // true, or a short text saying what it needs: '3 players'
hasShots(type), inPairs(type, players)  // is the switch offered; does it have two fixed sides
newFormat(type, { players })            // a format with its default sides and empty marks
readFormat(value, { players, holes })   // the checked format, or null
wolfOn(card, i)                         // the place of the wolf on hole i (index from 0)
shotsOn(card, p, i)                     // whole number, or null while the stroke index is missing
toShots({ handicap, mode, rating, slope, par })   // the number of section 3, or null

standing(card) // null without a game, otherwise:
{
  type, name,
  headline,    // 'Ann 2 up, 5 to play': the one line on the hole screen
  done,        // decided, or every hole counted
  result,      // when done: 'Ann won 3 & 2', otherwise ''
  counted,     // how many holes have been worked out
  waiting,     // null, or { hole: index, needs: 'score' | 'par' | 'index' | 'wolf' | 'bingo' }
  rows,        // [{ players: [0, 2], score: '12', detail: '…', lead: true }] best first. Ties share the lead
  parts,       // for Nassau and sixes: [{ name: 'Front nine', text: 'Ann 1 up' }], otherwise []
  holes,       // one per hole: null, or { winners: [0], text: '3 skins', points: [3, 0, 0, 0] | null }
}
```

Names come from `card.players`, so texts are not escaped: the screens escape them. Two players can have the same name, or be "Deleted player".

### Files

| File | Change | Part |
| --- | --- | --- |
| `js/formats.js`, `tests/formats.test.js` | New: all games and the shots | Core |
| `js/live.js`, `tests/live.test.js` | `readCard` checks the format; `setFormat`, `setMark` | Core |
| `firestore.rules`, `tools/course-rules-check.mjs` | The `format` field | Core |
| `js/format-picker.js` | New: the window to choose and set up a game | Screens |
| `js/format-view.js` | New: the line, the Game panel, the wolf and bingo buttons, shared by all pages | Screens |
| `js/live-start.js`, `js/live-view.js`, `js/scorecards-view.js` | Use the two above | Screens |
| `js/app.js`, `index.html`, `css/styles.css` | Wiring, the window, styles | Screens |
| `js/scorecard-image.js`, `tests/scorecard-image.test.js` | The band and the caption | Light |
| Help in `index.html`, `js/join-view.js`, `js/legal.js`, `tests/legal.test.js` | Texts | Light |
| `README.md`, `docs/status-and-next-steps.md`, `docs/live-round-plan.md`, `docs/ideas.md` | Documentation | Light |
| `tools/integration/app-check.mjs`, `tools/integration/offline-check.mjs` | Checks of the whole | Lead |

`index.html` is needed by two parts: Screens first, then the Help text.

## 6. Order of work

| Step | What | Who |
| --- | --- | --- |
| 1 | Write `js/formats.js` with the full interface, `FORMATS` complete, `fits`, `hasShots`, `inPairs`, `newFormat`, `readFormat`, and a `standing` that works for strokeplay only | Lead |
| 2a | All games, the shots, their tests; `js/live.js`; the rules and their checks | Core agent, Opus |
| 2b | The screens | Screens agent, Opus |
| 2c | Picture, texts and documentation | Light agent, Sonnet |
| 3 | Put it together, write the checks of the whole, look at screenshots | Lead |
| 4 | Review of the finished change by somebody who did not write it | Review agent, Opus |
| 5 | Fix what was found, run every check, ask before publishing | Lead |

## 7. Done when

**Sums** (unit tests)

- Every game: a full round worked out by hand, a tie, a missing score in the middle, a corrected early hole, and every number of players and holes it allows.
- Matchplay: won 3 & 2, won on the last hole, halved, level with one to play.
- Skins: carried over several holes, and left over at the end.
- Shots: 0, 5, 18, 23, 54 and -2; different tees; nine holes; a nine-hole course; one stroke index missing.
- Properties on many random cards: nines always hands out nine points a hole, skins won and left over add up to the holes counted, putting the
  players in another order gives the same result (except wolf and sixes, whose order matters), and working it out never changes the card.
- `readFormat` with rubbish gives null and never throws.

**The app** (`app-check`, `offline-check`)

- A round with matchplay and shots, with a friend's handicap filled in and a typed player.
- Wolf from start to finish, including a hole whose pick was forgotten.
- Changing the game after six holes, and removing it.
- All of it with no signal, then the friend sees the same standing on their phone.
- Continuing on a second phone, and correcting a finished card, keep the game.
- Old cards without a game look exactly as before, and saved rounds are the same with and without a game.
- The longest names, four players and every game at 320, 360, 412 and 1280 wide: nothing cut off, and the score buttons in reach.

**Publishing**

1. Every check passes, and the owner has said yes.
2. Rules first: `npx firebase deploy --only firestore:rules --project handi-golf`.
3. `npm run bump`, commit, push to `main`, and check that the new version is live.

## 8. Later

- Allowances for each game, and house rules: carry-over on or off, points for each result, wolf's last holes. See `ideas.md`.
- A second game at the same time, such as skins beside a match.
- Foursomes and greensomes, built on what scramble has.
- Head to head and golf day (`ideas.md`), which can use `standing()` and the shots.
