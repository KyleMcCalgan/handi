# Plan: friends' statistics, and joining before the start

Updated 23 December 2026. This file first held two jobs, signing back in and a handicap popup. The first is built. The second was
dropped before anything of it was built, and the two steps below replace it. The old text is in git, in commit `39d460a`.

| Job | State |
| --- | --- |
| Signing back in to a scorecard | **Published**, `39d460a`, version `20261223-16` |
| A friend's handicap fills in as soon as they are picked | **Published**, same commit |
| Faster checks (`npm run check`) | **Done** |
| **Step 1: friends always see each other's statistics** | **Published**, version `20261223-17` |
| **Step 2: joining before the start** | **Published**, version `20261223-18` |
| Events | Set aside. Everything about them is in [`ideas.md`](ideas.md). Do not build |

## Decided by the owner

**The shots in a game**

- They are settled when the scorer taps Start. Somebody who joins later never changes them, and nothing is suggested or asked.
- A friend's Handi handicap fills in when they are picked, joined or not. The scorer can type over it.
- Somebody who is not a friend can join before the start. Nobody is asked about their handicap: it is used, and the Join page says so. For
  somebody who joins later, what the scorer typed counts. (This replaced an earlier plan to ask.)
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

## Step 1: friends always see each other's statistics (built)

Everybody shares what **Full** shared, and there is nothing left to choose: handicap and trend, every round, the courses played and Handi
Golf statistics. Notes, hole scores, putts, fairways, ratings kept for yourself and email addresses stay out.

- Full used to send the rating of every round, also one kept "for me only". That rating is now left out. The round still shows its
  differential, and its page says "Their own, kept private".
- `sharedStats.level` is still written, always as `full`, so `firestore.rules` did not change. Its comments were corrected
  in step 2.
- A choice saved earlier (`users/{uid}/game/privacy`) is no longer read. It goes when the account is deleted.
- Until a player opens the new version, friends see what they last shared, and their profile says that the rest shows when they open Handi.
- The Requests panel says what accepting shares, and an "i" circle on the Friends page says what friends do and do not see.
- The new browser check is in `PART=pages` of `tools/integration/offline-check.mjs`, with two real accounts.

## Step 2: joining before the start (built)

Somebody who is not a friend can be on the card before the first shot, so their own handicap is used.

### What the owner decided

| Question | Answer |
| --- | --- |
| Where is the code? | On the start screen, behind **Invite players** |
| Who does a joiner become? | A name on the list if one is theirs, otherwise a free place. Their Handi name fills the row |
| Is anybody asked about their handicap? | No. It is used, and the Join page says "Your handicap (15.2) goes on the card" |
| No handicap yet? | Nothing is said, and the scorer types one |
| Can the scorer type over it? | Yes |
| What does the joiner see while waiting? | The course, who is in, and "Waiting for … to start". The card opens by itself |
| The round starts before they have joined? | The typed name and number count, and they join as before |
| Every place is taken? | They can still join to look |
| Somebody who joins makes the game impossible? | It goes back to "Just score", with the reason |
| The scorer closes the start screen? | It is kept until the end of the day. After that, or after *Cancel invite*, the others read "This round did not start" |
| A game with shots after the start? | Uses the handicaps on the card |
| How long is a handicap kept? | On the card for good, as it was at the start, so an old card shows it. Every live round records it, and everybody on the card sees it |

### How it works

- `lobbies/{code}` exists only before the start. At the start the scorer's phone sends the card, its code (the same one), the invites and
  the end of the lobby, in that order, so all of it can wait for signal. `js/lobby.js` is the scorer's side, `js/join-view.js` the others'.
- An invite with the `code` somebody was waiting with is accepted by their phone without asking. The rules let the scorer invite somebody
  who is not a friend only while that person waits in the lobby.
- The start screen, with its tees, is kept on the phone while there is an invite, so it starts at once after a restart without signal.
- `users/{uid}/game/waiting` holds the code somebody waits with, so that deleting an account finds it.
- A friend the scorer picked is offered their own name on the Join page. Otherwise, with four names, they could only look.

### Limits that stay

- Saved rounds, old cards and players' handicaps never change.
- No names, account numbers or handicaps in the game data on a card, only the shots. The handicap is beside the player's name.
- Starting a round with no signal works exactly as before. An unstarted round is not on Home or Scorecards.
- The shared picture does not show handicaps.
- A phone on an older version cannot open a code before the start. It can once the round has started.

### Checks

Rules, account deletion, the app check ("before the start") and `PART=joining`: a friend and two others join before the start, one of them to look, a fourth
name never joins, the scorer restarts Handi and starts without signal, at 320 px wide.

## Publishing

The rules first, then the site, and only after every check has passed (`npm run check all`, once) and the owner has said yes.

## What was learned about signing back in

- All open Handi tabs share one database connection (`persistentMultipleTabManager`), and one tab runs it for all of them. A
  signed-out tab running it makes the database refuse what a newly signed-in tab asks.
- So every sign-out reloads every tab (`js/firebase.js`), and what is refused just after signing in is asked again for 10 seconds, with
  at most one reload (`js/connection.js`).
- It is a race, so one good run proves little. The case is in `PART=tabs` of `tools/integration/offline-check.mjs`.
- Not tried: real phones, Safari, or Google sign-in beside an old tab. "Close other Handi tabs and try again" also shows when the rules
  rightly refuse something.
