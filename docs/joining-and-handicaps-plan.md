# Plan: signing back in to a scorecard, and whose handicap a game uses

Written 23 December 2026. Nothing here is built yet. Two separate jobs, for two agents and a lead:

- **Part A:** a scorecard link opened after signing out ends in "The Firestore security rules may not be published yet".
- **Part B:** when somebody joins, the scorer can choose between the handicap they set up and the player's own in Handi.

## Part A: signing back in

### What happened

Somebody joined from a link, signed out, tapped the link again and signed in to the same account. Handi said it could not load
their data because of the security rules.

### Cause (reproduced)

The rules are published and correct. All open Handi tabs share one database connection (`persistentMultipleTabManager` in
`js/firebase.js`), and one tab runs it for all of them.

1. After signing out, the old tab stays open, signed out, and still runs the connection.
2. The link opens a second tab. The player signs in there.
3. Until the old tab hears about it, it asks the database for the new tab's data as nobody. Everything is refused.
4. `watchUserData` reports the first refusal, and `startSession` in `js/app.js` puts the error screen over the app for good.
   `describeError` in `js/firebase.js` words every refusal as unpublished rules.

Tried in Edge at phone size, against the Auth and Firestore emulators:

| Case | Result |
| --- | --- |
| One tab; removed themselves, was removed by the owner, or only signed out (9 variants) | Always worked |
| Old signed-out tab still open, link in a new tab | Error screen in 4 of 8 runs |
| Same, with the old tab frozen for 5 seconds, as a phone may do in the background | Still loading after 4 seconds (2 of 2) |
| Same, with the old tab reloaded after signing out | Worked in 4 of 4 |
| Reloading the new tab once the error shows | Worked in 2 of 2 |

It was not reproduced on a real phone. Which tabs were open that day is not known, but the message and the steps match.

A tab that was already signed in when it opened reloads itself after signing out (`startAuth`). A tab where the player signed in
for the first time does not, and that is the case here.

### What to build

1. **Let go of the connection after signing out.** Reload the page after every sign-out, as `startAuth` already does in the
   other case. A signed-out page must not start Firestore. Changes that were not sent yet must survive (they are on the device
   and go up at the next sign-in), and `#privacy`, `#terms` and `#join/<code>` must still open signed out.
2. **Recover by itself.** The first fix cannot help with a tab that is frozen or on an older version. When the player's own data is
   refused just after signing in, keep the loading screen and listen again, for about 10 seconds. If it is still refused, reload once.
   Show the error only after that. Never reload in a loop. Everything that starts at sign-in needs this, not only the rounds:
   settings, course role, friends, game profile, entries and codes.
3. **Honest words.** Replace the text for `permission-denied` with something a player can act on, without rules or a README:
   "Handi could not open this. Close other Handi tabs and try again." The error screen gets a *Try again* button.
4. **The Join page.** `look()` in `js/join-view.js` says "Joining needs signal" for every failure. Say that only when there is no
   signal. A refusal is tried again, then shown as "Could not open the scorecard" with *Try again*.

### Checks

In `tools/integration/offline-check.mjs`, a new `PART=tabs`, with real accounts. Leave the old signed-out tab open, open the link in a new
tab and sign in to the same account, after: only signing out; removing the scorecard and signing out at once; being
removed by the owner. Also: a different account in the new tab; the old tab frozen; the old tab without fix 1 (to prove fix 2 by
itself). The failure is a race, so repeat each case at least five times. Every run must end on the card or on "Which player are you?".

## Part B: handicaps in a game

**Replaced on 23 December 2026, before anything of it was built.** The popup, Switch, Keep, Undo and the "would have been" results
are dropped. Agreed with the owner instead:

- The shots are settled when the scorer taps Start. Somebody who joins later never changes them, and nothing is suggested.
- A friend's Handi handicap fills in when they are picked, joined or not. The scorer can type over it.
- Somebody who is not a friend can join before the start, and is asked "Use your Handi handicap (15.2)?". If not, or if they join
  later, what the scorer typed counts. This needs a code and a screen to wait on before the round starts, which do not exist yet.
- Only the scorer can correct shots afterwards, by hand.
- Copies still go up every three holes. One scorer per card.
- Friends always see each other's statistics: the levels None, Mixed and Full go.
- Joining after the round, keeping the card, adding the score to your rounds and sending the picture stay as they are.

- The levels go without telling anybody first: only two people use Handi now (owner, 23 December 2026). The privacy notice, Help and
  the Friends page still have to say what is true afterwards.
- A game can still be added or changed after the start, as it can today. The owner was asked and did not object.

Order: Part A first, then the sharing levels, then joining before the start. They touch the same files.

The rest of Part B is the old plan, kept for its findings.

### How it works today

- A friend picked from the friends list should get their Handi handicap filled in (`askHandicap` in `js/live-start.js`). It stays
  empty if they share at None, have no handicap, or there is no signal. The window does not say where a number came from.
- A typed name gets a typed handicap.
- Only the resulting **shots** are on the card (`format.shots`). Joining never looks at them, so nobody finds out they are wrong.
- For other players the men's or women's table is a guess (`shotsOnTee` in `js/format-picker.js`).
- Changing the game during a round shows everybody else's handicap empty (`chooseGame` in `js/live-view.js`).

### How it should work

**Setting up**

1. A friend's Handi handicap fills in by itself, marked **From Handi**.
2. The scorer can type another. It is then marked **Custom**, with a button to go back: **Use Handi (12.4)**.
3. A typed name has only a typed handicap, as now.
4. Invites go out when the round starts, and can be accepted at any time.
5. With handicap shots on, the game window and the first hole (next to the code) advise: "Ask players to join before the first score, or
   enter an accurate handicap. Changing it later works the game out again from hole 1." It goes from the hole screen after the first score.

**Somebody joins while the round is being played**

6. This is for everybody with an account who joins as a player: friends, and people who used the link.
7. If the game has handicap shots and their Handi handicap gives a different number of shots, the scorer gets a popup:
   "Sam joined. Switch to their Handi handicap?" It shows both: "Handi: 15.2, 18 shots" and "On this card: 14 shots", with
   **Switch to 18 shots** and **Keep 14 shots**. The handicap set up at the start is shown too if this phone still has it.
8. Until the scorer chooses, the number on the card stays. Closing the popup changes nothing, and the choice stays available next to
   the player under "Who can see this card".
9. **Switch** works the whole game out again from the first hole. Once a hole has been scored the popup says so. There is an Undo.
10. **Keep** is remembered for that player and number, and is not asked again. It is asked once even when the scorer typed a
    custom number on purpose. If the shots are the same there is no popup.
11. The popup waits while another window or question is open, and never appears under a tap on a score button. Several people joining
    at once are asked about one at a time.

**Somebody joins after the round is finished**

12. The result does not change, and nobody is asked to switch. On the finished card the scorer can see what it would have been:
    "With Sam's Handi handicap (15.2, 18 shots): Kyle wins 2 and 1", next to the real result and clearly marked as not the result.
13. To change it for real, the scorer uses *Correct scores* and the game window, which offers the Handi number there.
14. Only the scorer sees this. The shared picture and everybody else's card show the real result.

**Saved rounds and handicaps never change.** Only the game's standings do.

### Decided by the owner (23 December 2026)

| Question | Answer |
| --- | --- |
| Who decides | The scorer |
| From which hole | The whole game is worked out again, with advice to join early or enter an accurate handicap |
| Scorer typed a custom number on purpose | Still asked, once |
| What the scorer sees of a joiner | Their handicap and the shots it gives, friend or not |
| Joining after the finish | Shows what could have been. The result only changes through *Correct scores* |
| Whose line shows on a finished card | People who joined after the finish, and people the scorer never answered about. Not after **Keep** |
| Several of them on one finished card | One line per player, each with only that player's number changed |
| Where the popup shows | Only in the live round (a hole, the card, or Check and finish). Elsewhere in Handi it waits |
| Sharing set to None after the number was sent | It stays on that card. None counts for cards from then on, and the privacy notice says so |

Not answered, so chosen here: a joiner who shares at **None** sends nothing, there is no popup, and the number on the card stays.

### How the number gets to the scorer

- The joiner's own phone works it out. It knows their handicap, mode and rating table, so it is right where the scorer's phone guesses.
  Use `toShots` with their own rating for the tees on the card.
- It adds `handicap`, `mode` and `shots` to `scorecards/{id}/people/{uid}`, which only the scorer and that player can read. It does so
  once the card, tees and rounds have loaded, and only when the game has handicap shots. If shots are turned on during the round, it is sent then.
- Somebody who joins a finished card sends it once, on joining, before the round is added to their own rounds: afterwards the
  handicap would include the round itself. Cards that were finished and joined before this is released send nothing.
- With no handicap, or sharing at None, it writes nothing.
- **Rules:** `people/{who}` gets an update by that player alone, of these three fields alone, while their entry is joined: `handicap` a number
  from -10 to 54, `mode` 'differential' or 'overPar', `shots` a whole number from -10 to 54. Creating it stays as it is, so older versions of the
  site keep working. The scorer cannot write it.
- `Keep` is stored on the scorer's phone, and still counts there after the finish. Another phone that takes over may ask once more.
- The card itself still has only shots. Handicaps and account numbers never go on it, because everybody on the card can read it.
- **Say so before they join.** The Join page and an invite now promise "Your handicap and notes never do" (show). In a game with
  handicap shots the scorer sees the handicap, so change that sentence there, in `js/legal.js` (with its date) and in `js/help.js`.
  The other players still see only the shots.

### First thing to find out

The owner's group was one friend picked from the friends list and two typed names who got the code over WhatsApp. For the typed names an empty
handicap is how it works today. The friend's should have filled in. The owner did not say which one was empty, so test it with two real
accounts in the browser check, because `app-check.mjs` stubs friends. If the friend shares at Mixed or Full, has a handicap and it still stays
empty, fix that first. Note that `fetchShared` in `js/social.js` keeps an empty answer for a minute, and a failed request looks like
an empty answer.

### Checks

- Unit tests: when to ask, Keep, equal numbers, a joiner who did not play, and what a finished game would have been, without changing the card.
- Rules: the new update, and refusals: another player, the scorer, other fields, out of range, not joined, after being removed.
- App check: From Handi, Custom and back; join before the first hole, half way, and after the finish; Switch, Undo, Keep, closing the popup; two joiners; a joiner at None.
- Browser check: one friend and two typed names who join with the code, all from their own accounts; the scorer has no signal when they join; 320 px wide with nothing cut off.

## Who changes which file

| File | Agent A | Agent B | Lead |
| --- | --- | --- | --- |
| `js/firebase.js`, `js/auth-ui.js`, `js/social.js`, `js/course-data.js` | yes | | |
| `js/app.js` | yes | | adds what B needs |
| `js/join-view.js`, `js/joining.js`, `js/scorecards-firebase.js` | | yes | adds A's part of `look()` |
| `js/live*.js`, `js/format*.js`, `firestore.rules`, `js/legal.js`, `js/help.js` | | yes | |
| `tools/integration/offline-check.mjs` | yes | | adds B's browser check |
| `tools/integration/app-check.mjs`, `tools/course-rules-check.mjs` | | yes | |
| `index.html`, `css/styles.css` | asks lead | yes | |
| `js/connection.js`, `js/game-firebase.js`, `js/legal-view.js` | yes | | |
| `js/scorecards-view.js`, `js/scorecard-image.js`, `js/legal-details.js`, `js/dialog.js`, `js/live-store.js`, `js/delete-account.js` | | yes | |
| `sw.js`, version stamps, `docs/` | | | yes |

Where a change is needed in a file that belongs to the other, the agent gives the lead the exact change. If B finds a fault in
`js/social.js`, it goes to A through the lead.

Publishing: the rules first, then the site. Part A does not need new rules.
