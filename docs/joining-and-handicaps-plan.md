# Plan: friends' statistics, and joining before the start

Updated 23 December 2026. This file first held two jobs, signing back in and a handicap popup. The first is built. The second was
dropped before anything of it was built, and the two steps below replace it. The old text is in git, in commit `39d460a`.

| Job | State |
| --- | --- |
| Signing back in to a scorecard | **Published**, `39d460a`, version `20261223-16` |
| A friend's handicap fills in as soon as they are picked | **Published**, same commit |
| Faster checks (`npm run check`) | **Done** |
| **Step 1: friends always see each other's statistics** | Next. Decided, not built |
| **Step 2: joining before the start** | After step 1. Main rules decided, the waiting screen still has questions |
| Events | Set aside. Everything about them is in [`ideas.md`](ideas.md). Do not build |

## Decided by the owner

**The shots in a game**

- They are settled when the scorer taps Start. Somebody who joins later never changes them, and nothing is suggested or asked.
- A friend's Handi handicap fills in when they are picked, joined or not. The scorer can type over it.
- Somebody who is not a friend can join before the start, and is asked "Use your Handi handicap (15.2)?". If they say no, or join
  later, what the scorer typed counts.
- With no signal on the first tee, the scorer types names and handicaps, as now.
- Only the scorer can correct shots afterwards, by hand.
- It is called a "Handi handicap", never "official".

**The scorecard**

- One scorer for each card. Copies still go up every three holes.
- Looking at the card during the round, joining after it, keeping the card, adding the score to your rounds and sending the picture
  all stay as they are.
- A game can still be added or changed after the start, as today. The owner was asked and did not object.

**Friends**

- Friends always see all of each other's statistics. None, Mixed and Full go.
- Nobody has to be told first: only two people use Handi now. The privacy notice, Help and the Friends page must still say what is
  true afterwards.
- Notes stay private.

**Dropped:** the popup when somebody joins, Switch, Keep and Undo, the "would have been" results, and the From Handi and Custom labels.

## Step 1: friends always see each other's statistics

Everybody shares what **Full** shares today, and there is nothing left to choose. Notes, ratings kept for yourself and email addresses
stay out, as they do at Full.

| Where | What is there now |
| --- | --- |
| `js/profile.js` | `SHARE_LEVELS`, `DEFAULT_LEVEL`, `LEVEL_INFO`, `normalizePrivacy`, `buildShared`, `buildSharedRounds` (null unless full) |
| `js/social.js` | Loads and saves the choice, waits for it before publishing (`ready.privacy`), and removes the rounds below full |
| `js/game-firebase.js` | `loadPrivacy`, `savePrivacy`, `clearSharedRounds` |
| `js/friends.js` | The "What friends can see" panel with its three cards, and a friend's profile at None, Mixed and Full |
| `js/account.js`, `index.html` | The "What friends can see" row on Account, and the Help fold about sharing |
| `js/app.js` | `detailedRounds`, only asked for at full |
| `js/legal.js`, `js/legal-details.js` | "Friends you accepted", and the sentence about changing your level. Change `UPDATED` with them |
| `firestore.rules` | `sharedStats.level`, and `sharedRounds` readable by a friend only while that level is `full` |
| Tests | `tests/profile.test.js`, `tools/course-rules-check.mjs`, `tools/integration/offline-check.mjs` |
| Documents | `README.md` (the Friends line and the `sharedStats` row), `status-and-next-steps.md` |

Suggested, not decided: keep writing `level: 'full'`. The rules then need no change, and a phone still on an older version shows the
rounds too.

Watch for:

- A player's own phone publishes their statistics. Until each of them opens the new version, friends see what they last shared, so a
  profile without rounds must still read well.
- An old saved choice, None included, must not hold anything back once the new version opens.
- The rounds must still be removed when an account is deleted (`js/delete-account.js`).
- Accepting a friend now shows them everything. The place where you accept should say so in a few words.

## Step 2: joining before the start

Somebody who is not a friend can be on the card before the first shot, so their own handicap can be used. This needs a code before the
round and a screen to wait on. Neither exists: the card, its code and the invites are made when the scorer taps Start.

**First describe to the owner what the scorer and the players see, screen by screen, and ask every open question at once, each with a
recommendation. Build only after the answers.**

### Open questions, with a suggestion for each

| Question | Suggestion |
| --- | --- |
| Where does the scorer find the code? | On the start screen, behind an "Invite players" button that appears when a course is chosen |
| Does a joiner pick a name the scorer typed, or add their own? | Pick a typed name if there is one, otherwise take a free place under their own name |
| Who is asked about their handicap? | Everybody who joins before the start and is not the scorer's friend, also when shots are still off, because they may be turned on |
| And a friend? | Not asked. Friends already see it |
| What if the joiner has no handicap yet? | They are not asked, and the scorer types one |
| Can the scorer type over a number a joiner agreed to? | Yes, as with a friend's |
| What does the joiner see while waiting? | The course, who is in, and "Waiting for the scorer to start". The card opens by itself |
| The round starts before they have answered? | The typed number counts, and the question goes away |
| All four places are taken? | They can still look at the card, as now |
| The scorer closes the start screen without starting? | It is kept until the end of the day. After that the link says the round did not start |
| A game with shots is added after the start? | Fill in the handicap that friends and those who agreed had at the start. The scorer types the rest |
| How long is the agreed handicap kept? | Until the card is finished, then it is removed |

### Limits that stay

- Saved rounds, old cards and players' handicaps never change.
- No names, account numbers or handicaps in the game data on a card, only the shots. An agreed handicap goes where only the scorer and
  that player can read it, such as `scorecards/{id}/people/{uid}`.
- The Join page says "Your handicap and notes never do" (show). That is no longer true for somebody who agrees, so change it there, in
  `js/legal.js` (with its date) and in `js/help.js`.
- Starting a round with no signal must work exactly as now. The waiting screen is extra, never a step that everybody has to pass.
- An unstarted card must not appear as a round on Home or on Scorecards, or offer a score to add.
- Phones on an older version must still be able to join a card that has started.

### Where it touches

`js/live-start.js`, `js/live-view.js` (`begin` makes the card, `host.begun` the code and invites), `js/join-view.js`, `js/joining.js`,
`js/scorecards-firebase.js` (`setCode`, `inviteFriend`, `joinWithCode`), `js/format-picker.js`, `js/app.js`, `js/legal.js`, `js/help.js` and
the "Joining" part of `firestore.rules`. In the rules a code needs a card that exists, a card is only `playing` or `finished`, and a
`people` entry holds only a name and a player.

### Checks to add

- Rules: the agreed handicap can be written only by that player, before the start, within range, and read only by them and the scorer.
- App check: yes, no, no handicap, joining after the start, scorer types over it.
- Browser check, three real accounts: a friend and two others join before the start; one never answers; the scorer loses signal; 320 px
  wide with nothing cut off.

## Publishing

The rules first, then the site, and only after every check has passed (`npm run check all`, once) and the owner has said yes. Step 1 can be
published by itself before step 2 is started.

## What was learned about signing back in

- All open Handi tabs share one database connection (`persistentMultipleTabManager`), and one tab runs it for all of them. A
  signed-out tab running it makes the database refuse what a newly signed-in tab asks.
- So every sign-out reloads every tab (`js/firebase.js`), and what is refused just after signing in is asked again for 10 seconds, with
  at most one reload (`js/connection.js`).
- It is a race, so one good run proves little. The case is in `PART=tabs` of `tools/integration/offline-check.mjs`.
- Not tried: real phones, Safari, or Google sign-in beside an old tab. "Close other Handi tabs and try again" also shows when the rules
  rightly refuse something.
