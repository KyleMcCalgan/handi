# Plan: friends who are playing now, and a new Friends page

24 December 2026. Built. This describes what was built; section 14 lists where that differs from the first plan. `firestore.rules` has the rules of section 3.

**In one paragraph.** Each player has one small document, `playing/{uid}`, that accepted friends may read. The phone that scores writes it for
itself and for everybody who joined with their account. It may do that only while the player's own private note says so, and only the player
can write that note: it is both their switch and their permission for one scorer. The document holds no name, account or card id. It has a
random `group` that is the same for everybody on the card, so a viewer's own phone sees that two *of their own friends* are together. Everybody
else is only a number.

## 1. Decisions taken here

| Question | Decision |
| --- | --- |
| How often | The summary goes after **every hole**, not every three. Every three would make it up to 45 minutes old. The whole card still goes every three |
| Time limit | A summary older than **3 hours** is no longer "playing". The reader and the rules both check |
| Permission for a scorer | Given by the player's phone when they join, for **12 hours**, to one scorer at a time. Joining another round, leaving, or the switch ends it |
| The notice | A dialog, once, just after the first start or join. Nothing is shared before it is answered |
| The switch | One place: the Friends page |
| Reading | `getDocFromServer` for each friend, only while the page is open and visible. No listeners: the rules end a listener for good when a summary gets too old |
| Card id | **Never** in `playing`. Anybody signed in who knows a card's id can read `claimed`, which has the accounts of everybody on it |

## 2. Data

### `playing/{uid}`: what friends see. One for each player, about 400 bytes

| Field | Type | Contents |
| --- | --- | --- |
| `group` | string, 20 of `a-z0-9` | Random, made on the scorer's phone for this round. Never made from the card id or code |
| `courseName` | string, 2 to 80 | From the card |
| `holes` | 9 or 18 | |
| `played` | int, 0 to `holes` | Holes on which **this player** has a score |
| `toPar` | int -90 to 220, or null | Over the holes with both a score and a par (`totals()`); null when there are none |
| `others` | 0 to 3 | Everybody else on the card, typed names included |
| `lastHoles`, `lastPars`, `lastStrokes` | lists of the same length, 0 to 3 | The latest holes, oldest first: hole number 1 to 18, par 3 to 6 or null, strokes 1 to 15 |
| `asOf` | timestamp | The scorer's **phone** time when the summary was made. Not the server's time: a write that waited without signal must not look new |

All ten fields are always there. Nothing else is allowed.

### `users/{uid}/game/playing`: the player's private note

| Field | Type | Contents |
| --- | --- | --- |
| `on` | bool | Missing (or no document): not told yet, so nothing is shared. `true`: told, sharing. `false`: turned off |
| `by` | string, optional | The account that may write `playing/{uid}` for them |
| `round` | string, optional | The card id or lobby code this is for. Only their own app uses it |
| `at` | server timestamp, optional | When `by` was given |

Only the player's own answer (the dialog and the switch) writes `on`: `setDoc` with `{on:true}` or `{on:false}`. Everything the app changes by itself is an
`updateDoc` of `by`, `round` and `at` only, so a device with an old copy cannot turn sharing on again, nor bring back the note of a deleted account.

## 3. Rules

Add `'playing'` to the ids allowed in `users/{uid}/game/{docId}`, two lines to the list at the top of the file, and before the `sharedRounds` block:

```
    // Friends who are playing now (js/playing.js). The player's own note, users/{uid}/game/playing, says whether they
    // share it and which scorer may write it for them. Only the player can write that note.
    function playingNote(uid) {
      return get(/databases/$(database)/documents/users/$(uid)/game/playing).data;
    }

    function maySharePlaying(uid) {
      return signedIn()
        && playingNote(uid).on == true
        && (request.auth.uid == uid
            || (playingNote(uid).by == request.auth.uid
                && playingNote(uid).at > request.time - duration.value(12, 'h')));
    }

    function validPlaying(d) {
      return d.keys().hasOnly(['group', 'courseName', 'holes', 'played', 'toPar', 'others', 'lastHoles', 'lastPars', 'lastStrokes', 'asOf'])
        && d.group.matches('^[a-z0-9]{20}$')
        && validName2(d.courseName, 2, 80)
        && d.holes in [9, 18]
        && d.played is int && d.played >= 0 && d.played <= d.holes
        && (d.toPar == null || (d.toPar is int && d.toPar >= -90 && d.toPar <= 220))
        && d.others in [0, 1, 2, 3]
        && d.lastHoles is list && d.lastHoles.size() <= 3
        && d.lastHoles.hasOnly([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18])
        && d.lastPars is list && d.lastPars.size() == d.lastHoles.size()
        && d.lastPars.hasOnly([null, 3, 4, 5, 6])
        && d.lastStrokes is list && d.lastStrokes.size() == d.lastHoles.size()
        && d.lastStrokes.hasOnly([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])
        && d.asOf is timestamp
        && d.asOf > request.time - duration.value(3, 'h')
        && d.asOf < request.time + duration.value(15, 'm');
    }

    match /playing/{uid} {
      allow get: if isOwner(uid)
        || (areFriends(uid) && (resource == null || resource.data.asOf > request.time - duration.value(3, 'h')));
      allow create: if maySharePlaying(uid) && validPlaying(request.resource.data);
      allow update: if maySharePlaying(uid) && validPlaying(request.resource.data)
        && request.resource.data.asOf >= resource.data.asOf;
      allow delete: if isOwner(uid) || (signedIn() && playingNote(uid).by == request.auth.uid);
    }
```

| Attack | What stops it |
| --- | --- |
| A stranger, or a pending or former friend, reads it | `areFriends` is looked up on every read. No `list`, so nothing can be searched by course or `group` |
| Somebody on the card who is not a friend | Refused here. They still see the card itself, as today |
| A friend looks in the raw document for the others | Only a random `group` and a number. The `group` leads nowhere: they can only compare it with other documents they may read, which belong to their own friends |
| Somebody pretends to be the scorer | Only the player's phone can put an account in `by`. Being on a card, or owning one, is not enough |
| A scorer writes nonsense | During those 12 hours they can, as they can on the card. It is limited to a course name and small numbers, the player sees on the Friends page what friends see, and the switch stops it at once |
| A scorer goes on after the player turned it off or left | The same batch changes the note and deletes the summary. Every later write is refused. This also holds for the player's own old phone |
| An old copy arrives late | `asOf` over 3 hours old is refused, and so is one older than what is there |
| A friend copies another friend's `group`, to seem to play with them | Possible, seen only by friends of both, and harmless. Accepted |

**Limits.** One `get()` for a write (the note) and one for a friend's read (the friendship; `exists` and `get` of the same document count once): far
below 10. A create takes less than half of the 1,000 steps: checking the largest document twice still passes. Each player's summary is a write **of
its own**, never in a batch with another player's or with the card, because one refusal would take the rest with it.

## 4. Who writes what, and when

**The player's own phone** writes the note.

- *Joining before the start:* once they wait in a lobby as a player, `by: lobby.ownerUid, round: code, at`. Then their phone can
  stay in the pocket. Leaving the lobby clears them if `round` is that code.
- *On a card:* after every change of entries or cards, `noteChange()` (section 8) compares the note with the cards they joined, and says what to
  write. This one place covers accepting, joining late, two phones, being removed, the finish, and an update of Handi during a round.
- *Starting their own round:* clears `by`, `round` and `at` if there is a `by`, before the first summary.
- Each device does this by itself at most **5 times in 10 minutes**, then waits. The switch has no such limit.
- A friend who was invited but has not opened Handi and joined does not show. That cannot be helped, and is right.

**The scorer's phone** writes summaries for: itself (if its note is on, it has no `by`, and it has at least one friend), everybody in the card's
`people` with `player > 0`, and everybody who was on the start screen from a lobby (`guests`, whose phone may still be asleep). It cannot see who has
sharing off; those writes are refused, quietly, and tried again after the next hole.

- *When:* after the start, on leaving a hole (`goTo`), on closing the live page, when somebody joins, and on taking over from another phone. Never just because the
  app opened.
- *Only if* that player's summary, without `asOf`, differs from the last one sent; the card is `playing`; and it started under 10 hours ago.
- *No signal:* at most one write for each player waits. When it resolves, the newest summary is sent if it differs.
  So a round without signal does not put 72 writes in front of the finished card.

| Full round of four, all with accounts and sharing | Writes |
| --- | --- |
| At the start, after each hole, and the deletes at the end: 4 x (1 + 18 + 1) | 80 |
| Notes: three players join, and clear it at the end | 6 |
| The card, codes and invites, as now | about 25 |

About 110 writes of the 20,000 free ones a day, so 180 such rounds a day. Each of the 80 also costs one read for the rule. If it ever gets tight, sending with
the card (`copyDue`) brings 80 down to about 32, by changing one condition.

## 5. Reading

- One check asks for `playing/{friend}` of every accepted friend, and your own. With 10 friends that is about 21 reads (10 friendships are looked up by the rules).
- *Friends page and a friend's page:* on opening (unless checked in the last 30 seconds), then every **3 minutes** while the page is on screen and visible, on coming
  back to it, when the network returns, and with **Check again**. Your own summary is asked for first. About 420 reads an hour with 10 friends, of 50,000 free a day.
- *Home:* on opening Home or coming back to it, at most every **10 minutes**.
- A refusal is an answer: not playing. Any other error, or no answer in 10 seconds, means offline: keep the last list, whose ages go on counting, and drop
  what passes 3 hours. Nothing about friends is stored on the phone by this feature. A check runs once at a time; a result that arrives after signing out, or for
  somebody who is no longer a friend, is thrown away.

## 6. How each state ends

| What happens | What ends it |
| --- | --- |
| Finished, or discarded | The scorer's phone deletes the summaries of everybody it sent one for. Without signal the deletes wait in the queue, and the 3 hours end it |
| Discarded on a phone that is not scoring | The same, for the accounts `deleteCard` finds. Each joined phone also deletes its own when its entry goes |
| Abandoned | 3 hours after the last hole, by the rules and the reader |
| Opened again the next day | Nothing is sent for a round that started over 10 hours ago |
| Moved to another phone | The new phone sends everybody again with a new `group`. The old phone stops without deleting. If it finished the round offline meanwhile, its delete can hide players until the next hole |
| A player leaves, or is removed | Leaving: their phone clears the note and deletes the summary. Removed: the scorer's phone deletes it, and theirs clears the note |
| Switch off | One batch, `{on:false}` and the delete. Without signal it only takes effect when there is some, and the page says so |
| Unfriended | The next read is refused; the page drops them as soon as the friendship goes |
| Account deleted | `deletePlayerData` deletes `playing/{uid}` **and** the note in its first batch, so no scorer can write it again |
| The scorer deletes their account mid-round | The others' summaries have nothing about the scorer, and end after 3 hours. Their private notes keep the scorer's account number in `by` until their own Handi opens again, at the latest the first time after 12 hours (`noteChange` clears it). The privacy notice says so |
| Signed out mid-round | The 3 hours. After signing in again it goes on |

## 7. Old versions, with the rules published first

- Old site, new rules: nothing changes. The rules only add things.
- Old scorer, new player: no summaries, so the player does not show. Old player, new scorer: no note, so refused. Both are safe.
- Old friend: does not see the feature. Everything they had stays.
- New site with old rules (should not happen): all reads and writes are refused, which the code takes as "not playing". Nothing else may break.

## 8. Code

New files. Header comments and style as elsewhere.

**`js/playing.js`**: pure, no DOM or Firebase.
```
FRESH_MS = 3 h, QUIET_MS = 60 min, ROUND_MS = 10 h, PERMIT_MS = 12 h
newGroup()                        20 of a-z0-9, from crypto.getRandomValues
latestHoles(strokes, most = 3)    indexes, oldest first: see below
summaryOf(card, p, group)         the document without asOf
maySend(card, now)                status 'playing' and now - startedAt < ROUND_MS
readPlaying(uid, raw, now)        { uid, ...fields, asOf: ms }, or null when malformed or older than FRESH_MS
company(row, rows, names, me)     { you, friends: [{ uid, name }], rest }
noteChange(note, { entries, own, waited, now })   null | { permit, end }. permit: { by, round }, or null for nobody
scoreText(toPar), scoreSpoken(toPar), progressText(row), companyText(c), updatedText(ms, now)
rowHTML, friendHTML, homeHTML, switchHTML            strings; every name and course escaped
```
- `latestHoles`: of the holes with a score that are followed (going round, 18 to 1) by one without, take the one before the longest gap; on a tie the later hole. From there
  go back over holes with a score. With every hole scored, the last hole. So a missed hole 5 does not matter and a start on 10 works.
- `company`: `rows` with the same `group` and `courseName`, other than `row` itself. The viewer's own row is `you`. `rest = max(0, others - friends - you)`.
- `noteChange`. `entries` is `[{ id, ownerUid, date, player, joined, card | null }]`. In this order:
  1. `on` is `false` with a `by` (another device gave it meanwhile): permit null, `end: true`. Otherwise, `on` is not `true`: null.
  2. `own` (when the round they score themselves started, on any of their phones; 0 for none) is newer than every joined round and under ROUND_MS old: permit null if there is a `by`, `end: false`; else null.
  3. `current` is the newest (`startedAt`) entry that is joined, or an invite whose code they were waiting for or whose code or id is `round`, with `player > 0`, and a card with status `playing` that started under ROUND_MS ago. If there is one and its id
     is not `round`: `{by: ownerUid, round: id}`, `end: false`.
  4. There is a `by`, and either `at` is over PERMIT_MS old, or `round` is not an 8-character code and its entry is gone or its card is finished:
     permit null, `end: true`.
  5. null.

  Every device must come to the same answer from the same note and cards.

**`js/playing-firebase.js`**
```
watchNote(uid, changed, failed)   with listenAgain and metadata. changed(note | null), and not at all for "missing" from the cache alone
saveAnswer(uid, on)               the whole note, {on}. With `false` also deletes playing/{uid}, in one batch
savePermit(uid, permit, { end })  an update of by, round and at (server time), or deletes the three; never `on`. With `end` also deletes playing/{uid}
sendPlaying(uid, summary, asOf)   setDoc, asOf as a Timestamp
endPlaying(uid)                   deleteDoc
fetchPlaying(uid, mine)           raw | null (missing or permission-denied); throws otherwise. Your own is asked again when refused
```

**`js/playing-share.js`**: `createSharing(host)` for the player's and the scorer's phone. `host`: `friends()`, `entries()`, `own()`.
```
start(uid), stop()
pause(), resume()                 pause: before deleting the account, nothing is written any more; resume: it was not deleted
changed()                         runs noteChange; not before both the note and the entries are known
waiting(ownerUid, code), notWaiting(code)
scoring(id, card, guests)         sends what differs; `guests` ([{ uid, player }], also empty) only at the start
ended(id, uids = [])              deletes for everybody in `sent`, `uids`, and yourself if your note has no `by`; forgets the round
handedOver(id)                    forgets the round, deletes nothing
removed(id, uid)                  endPlaying(uid), and no longer sends for them, although `people` and `claimed` do not both say so at once
state()                           { known, asked, on }
setOn(on), subscribe(fn)
```
- Keeps `{ id, group, takenOver, guests, sent: { uid: text } }` with `js/live-store.js` under `share:{uid}`, so a restart neither resends nor changes `group`. The calls wait for it to load.
- `watchPeople` of `js/scorecards-firebase.js` (who joined, and whose place is held) runs while there is a round; when refused (the card is not on the server yet) it starts again after 2.5 s, like `watch()` in `join-view.js`. A held place counts only on a phone that took the round over (`takenOver`). A new person: send. Somebody gone: drop them from `guests` and
  `sent`, delete nothing.
- After a write resolves and the newest summary differs, send again. After a refusal, a newer summary that differs is sent once; otherwise wait for the next `scoring()`. A note the server refused is not saved again for 10 minutes.
- The dialog (`ask()`): when the note is known without an `on`, there is an accepted friend, and it was not asked since the app opened. Called
  from `scoring()`, from `waiting()`, and from `changed()` when step 3 of `noteChange` would give a permission if `on` were true. It waits until nothing else lies over the page: a dialog, a sheet, or anything the app shows by itself for a moment.
- The note is always sent before a summary that needs it, as separate writes. The rules look at the note as it was before a batch.

**`js/playing-now.js`**: `createPlayingNow({ friends, fetch, me, now, later })`, the reader. Plain functions passed in, so it is unit tested.
`refresh({ maxAge })`, `watch(on)` (the 3 minutes), `state()` -> `{ rows, mine, checkedAt, loading, offline }`, `of(uid)`, `subscribe(fn)`, `reset()`. `subscribe` also fires once a minute while watching, so that the
ages change.

**Changed files**

| File | Change |
| --- | --- |
| `js/live-view.js` | Four new functions on `host`, with these calls. `begin`: after `host.go`, `host.scoring(id, card, guests)` from the `form.players` with a `guest`. `carryOn` (taking over): after `copy()`. `goTo`, and `close` when not correcting: `if (!fix && live) host.scoring(...)`. `finish` when not correcting: `host.ended(id)`. `compare` when moved: `host.handedOver(id)`. `discard` of a playing card: `host.ended(id)` if it is the one here; otherwise, if no other round is live here, the `uids` that `deleteCard` found |
| `js/scorecards-firebase.js` | `deleteCard(uid, id, found = () => {})` calls `found([...uids])` before it commits |
| `js/join-view.js` | `waitNow` that worked, unless only looking: `host.waiting(lobby.ownerUid, code)`. `waitNoMore`: `host.notWaiting(code)`. `removePerson`: `host.removed(id, person)`. New `entries()`: all entries with their `card`, or null while they load |
| `js/app.js` | One block: create `sharing` and `playingNow`; start and stop them with the session; `sharing.changed()` in `scorecardsChanged`; `homeHTML` last in `renderLiveHome`; `watch(true)` only on `friends`; a check on Home, `visibilitychange` and `online`; `pause()` in `beforeDelete`; pass both to `initFriends` |
| `js/friends.js` | The new page (section 9). The pieces of the list are in `js/friends-list.js` |
| `js/dialog.js` | `confirmDialog({ dismissValue = false })`: what Escape and a tap outside resolve to |
| `js/delete-account.js` | Both documents in the first `send` |
| `firestore.rules`, `js/legal.js`, `js/help.js`, `index.html`, `css/styles.css`, `README.md`, `docs/status-and-next-steps.md`, `tools/check.mjs` | See the other sections. CSS prefix `pn-` (free now) |

## 9. Screens

Dots are static, nothing moves. Real minus signs and curly apostrophes, as elsewhere. *Josh*, *Royal Durban* and so on are examples.

### The dialog, once

> **Show friends that you are playing?**
> While you play, your friends in Handi see the course, how many holes you have played, your score against par and your last three holes. They also see which of their own friends you are with. You can turn this off on the Friends page.
> [ Do not show me ] [ Show friends ]

*Do not show me* saves `on: false`, with the toast "Friends will not see when you play". *Show friends* saves `on: true`. Escape or a tap outside saves nothing, and it asks
again the next time the app is open during a round. The round has already started or been joined behind it, so nobody is held up.

### Friends page

On a phone one column, in this order. From 960 px two: left (1.6 parts) **Playing now** and **Friends**, right (1 part) **Requests**, **Add a friend**, **Your friend
code** and **When you play**. The order in the page is the same, so Tab follows it. Each is a `.panel` with an `h2`.

0. *With requests to answer:* above everything, one line "2 friend requests" (or "1 friend request") with the button **Answer**, which moves the focus to Requests.
   In the two-column layout it is hidden.
1. **Playing now**, with the link button **Check again** on the right (it does nothing while a check runs, but keeps the focus). Not shown without friends. For each friend, latest update first, one button the
   width of the panel that opens their page:
   ```
   (J)  Josh                                  +5   ›
        Royal Durban
        After 12 of 18 holes
        Playing with Ann and 1 other
        Updated 10 minutes ago
   ```
   - Score: "+5", "−2", "Level"; without a par or a score "–". Spoken: "5 over par", "2 under par", "level par", "no score against par yet".
   - Progress: "After 12 of 18 holes", or "Just started" at 0.
   - Company: "Playing with you, Ann and 1 other", "Playing with Ann", "Playing with 2 others", "Playing alone" for `others` 0. "1 other", "2 others".
   - Updated: "just now" under 1 minute, "1 minute ago", "10 minutes ago", "1 hour ago", "2 hours ago".
   - Not heard for 60 minutes: the green dot on the avatar turns grey, and the last line is "Updated 1 hour ago. There may be no signal there."
   - The button's name is everything on it, with the spoken score: "Josh, Royal Durban, 5 over par after 12 of 18 holes, playing with Ann and 1 other, updated 10 minutes ago".
   - *First check:* "Checking who is playing…"  *Nobody:* "None of your friends are playing now."
   - *Offline with a list:* the list, and above it "No connection. This is what Handi last heard."  *Offline without:* "Handi needs signal to see who is playing."
2. **Friends (5)** with the "i". Cards as now (`data-open` stays), in columns on a desktop. A friend who is playing comes first, with the pill "Playing now" in place of the second line. No friends: "No friends yet. Search
   for a name or enter a code. Once they accept, you see each other here.", and *Add a friend* comes straight after it, above *Requests*.
3. **Requests**, only when there are any: first those to answer, with the present sentence, **Accept** and **Decline**; then, under "Sent", yours, with "Waiting" and **Cancel**. An `h3` for "Sent".
4. **Add a friend**: a field labelled "Search by name" with **Search**, its results, then a field labelled "Or enter a friend code" with **Send request**, and the message. The ids, texts and behaviour stay as they are.
5. **Your friend code**: as now, with **Copy**, the link to Account, and who can find you.
6. **When you play**: a `.toggle` checkbox "Show friends when I am playing", with the hint "They see the course, holes played, your score against par, your last three holes, and which of
   their own friends you are with. Somebody who scores for you sends it from their phone." Below it, while your own summary is there and at most 3 hours old:
   "Friends see now: Royal Durban, +5 after 12 of 18 holes."
   - Unknown: disabled. Not asked yet: on, plus "Handi asks you before the first time." Turning it off then saves `on: false`.
   - Off, toast: "Friends no longer see when you play". Offline: "Saved. It takes effect when this phone has signal". On: "Friends see when you play".

A check redraws only the parts about playing (`[data-pn]`), only when they differ, and gives the focus back to the same button. It never touches the search or code field.

### A friend's page

The address stays `#friends/<uid>`. Under the name, above the statistics (also when they have none yet), while they are playing:

```
 PLAYING NOW                       Updated 10 minutes ago
 Royal Durban
 +5   After 12 of 18 holes
 Hole 10        Hole 11        Hole 12
 5  Bogey       3  Par         6  Double bogey
 Playing with Ann and 1 other
```
An `h2` "Playing now", in the dark green of `.lv-hero`. The holes are a list (`ol`, label "Last holes"), three columns at 320 px too; each has the strokes and `resultName()`, or without a par only the
strokes. "Ann" is a link button (`data-act="open-friend"`); "you" and the numbers are plain text. After it goes to Ann, the browser's Back returns. Below: "Only Josh’s own score shows here." when `others` is above 0.
The first check shows nothing here. If it was on screen and is gone at the next check: "Josh is no longer playing. A finished round shows under Rounds once Josh has added it." until the page is left.
*Remove friend* now asks: "You will stop seeing each other’s stats and rounds in progress. You can send a new request later."

### Home

Last in `#liveHome`, a flat row, only when somebody is playing and was heard from in the last 60 minutes: one friend "**Josh is playing** Royal Durban · +5 after 12 of 18 holes ›" opens their page; two "**Josh and Ann
are playing**"; more "**Josh and 2 other friends are playing**", which open Friends. Nothing while loading, offline or when nobody plays. No number in the menu: that stays for requests.

### Accessibility

Targets of at least 44 px; the visible focus ring of `.friend-card`; never colour alone (the pill and the text say it). The result of **Check again** goes in a `role="status"` line: "2 friends are playing", "None of
your friends are playing now", "Could not check. No connection". Checks nobody asked for are not announced. Long names and courses wrap at most to two lines, then "…"; the full text is in the button's name.

## 10. Privacy and help texts

`js/legal.js` (the date in `legal-details.js` is already 24 December 2026):

- First list, new second-last item: "While you play a live round, friends can see how you are doing. {app} tells you before the first time, and you can turn it off."
- What is kept, *Friends*: add "While you are playing a live round and sharing is on: the course, how many holes you have played, your score against par, your last three holes and how many others play with you. Also whether sharing
  is on, and which scorer may send it for you."
- Who can see it, *Friends you accepted*: add "While you are playing: the course, holes played, your score against par, your last three holes, when it was updated, and how many people you are with. If somebody
  you are with is also their friend and shares it too, {app} shows them that you play together. Nobody else is named. If another person scores for you, that person’s phone sends it."
- How long it is kept: "What friends see while you play is deleted when the round is finished or discarded. If that does not happen, friends can no longer see it three hours after the last update, and the next round replaces it."
  Add "what friends could see while you play" to the list of what deleting the account removes. Under "These are not changed": "If you scored a round for somebody shortly before, a private note on their account with your account number, until they open {app} again, at the latest the first time after 12 hours."
- Your rights, *Stop sharing*: "Remove a friend on the Friends page, or turn off showing when you play there. The rest of your statistics cannot be shared only in part with somebody who is your friend."

`js/help.js`, *friends*, second paragraph: "While you play a live round they also see the course, holes played, your score against par and your last three holes, unless you turn that off below."

`index.html`, Help, "Friends and Handi Golf": the same sentence in *What can friends see?*, with "on Friends" for "below". A new fold *See when a friend is playing*
(`data-words="live now course round watch follow"`):
"**Friends** and Home show which friends are playing a live round. Tap one for their score against par and last three holes. It is updated after each hole while the phone that scores has signal, and
goes away when the round is finished, or after three hours without an update. / You show to your friends in the same way, also when somebody else scores and you joined the card with your account. A name that was typed in does not show. Turn it
off under **When you play** on Friends."

README: one line under Features, and rows for `playing/{uid}` ("How a live round is going, for friends" / "You and accepted friends, for three hours; written by you or the scorer you joined") and the note.

## 11. Checks

**Seed first.** The dialog would cover existing checks that have friends. Give each test account a note: in `offline-check.mjs` the main user and `person()`, in `app-check.mjs` the
accounts whose `__friends` is set, all `{ on: true }`.

- `tests/playing.test.js`: `summaryOf` (exact fields, second player, no par, 9 holes from 10, typed names in `others`); no name, account or card id anywhere in its JSON; `latestHoles` (gap, start on 10, all, none); `maySend`; `readPlaying`
  (malformed, 2 h 59 and 3 h 01, a clock that is ahead); `company` (mutual friend, viewer on the card, other group, somebody with sharing off counted in `rest`); every line of `noteChange`; all texts; escaping.
- `tests/playing-now.test.js`: one check at a time, `maxAge`, refusal against no connection, ageing out while offline, reset during a check, a removed friend.
- `tests/legal.test.js`: the notice has the switch, the three hours and that another person's phone sends it. `tests/check.test.js`: the new part, which `js/friends.js` now needs as well.
- `tools/course-rules-check.mjs`, for each: no note; `on` false; only the player writes the note; the right scorer, another scorer, the card's owner without `by`; permission of 13 hours; own write with sharing off; older `asOf`, over 3 hours
  old, an hour ahead; each field wrong; an extra `uid` or `cardId`; reads by the player, a friend, pending, former, stranger, somebody on the card, signed out; `list` refused; a missing document; expired for a friend; deletes by
  the player, scorer, stranger; off and delete in one batch, then the scorer is refused; the largest document fits.
- `tools/integration/data-check.mjs`: add `playing/{uid}` and `game/playing` to `twoPlayers()` (with a `by` that is not `zed`: section 6) and `playing` to `everything()`. Both of zed's go, pal's stay, and pal's scorer cannot write zed's again.
- `tools/integration/app-check.mjs`, PART=rest: summaries after the start and after each hole; one player's correction writes one document; a refused player does not stop the others or the card; finish and discard delete; a correction afterwards
  writes nothing; the dialog and its three answers; no dialog without friends.
- `tools/integration/offline-check.mjs`, new `PART=friends` (add to the regular expression in `t()`, the header, and `PARTS` in `tools/check.mjs` with `[/^js\/(playing|friends)[^/]*\.js$/, 'friends']` in `NEEDS`). A scorer, Ann (joined, friend of the viewer), Guy
  (joined, not a friend) and a typed name; the viewer is a friend of the scorer and Ann:
  1. Ann joins in the lobby and closes Handi; she still shows after the start.
  2. The viewer sees both; "Playing with Ann and 2 others"; the link goes to Ann's page, which links back. Neither Guy's name nor account is on the page or in the documents the viewer can read.
  3. Three holes with no signal, then signal: the newest score, and one write for each player waited.
  4. Ann turns it off on her own page: gone for the viewer, and the scorer's next hole does not bring her back.
  5. Finish: gone, with the text on the friend's page. Taking over on a second phone: still there.
  6. Stale (`asOf` 70 minutes and 4 hours, seeded), empty, offline, first check, unfriending. Typing in the search field survives a check.
  7. `tooWide` at 320, 390, 760, 960 and 1280, and screenshots of the list, a friend, Home, the dialog and the empty page. Look at them.
- The present friends check in `PART=pages` must still pass; change it only for the texts and order above.

## 12. Build order

1. Rules with their checks. 2. `playing.js` and its tests. 3. `playing-firebase.js`, `playing-share.js`, the calls in the live and join views, the dialog, account deletion; app-check and data-check. 4. `playing-now.js`, the Friends
page, a friend's page, Home. 5. Privacy, help, README, status. 6. `PART=friends`, screenshots, then `rules`, `data`, `app`, `games`, `joining`, `layout`, `offline`, `tabs` once.

When publishing: rules first, then the site.

## 13. Left as it is, on purpose

- A modified app of somebody you joined today could show nonsense about you for up to 12 hours, until you turn sharing off. The rules could look
  up the card in the note's `round`, but somebody who joined before the start and pocketed their phone has no card id there yet, only the lobby code.
- After taking a round over on another phone, somebody who was invited to it and has not answered can show, if they had joined an earlier round of the same scorer in the last 12 hours
  and that permission is still there. The new phone cannot tell them from somebody who joined before the start and has not opened Handi since.
- A phone whose clock is over 15 minutes ahead or 3 hours behind does not share. No message.
- Friends see the course name. That is a place at this moment, which is why the notice comes first. There is no per-friend choice.
- No push messages, no live listeners, no history of rounds in progress.

## 14. What changed while building

- **The newest round wins, not the one on this phone.** The first plan let any round scored on this phone win. A player with an old own card on one phone and a joined round on another would
  have had the two phones undo each other's note without end. Now both compare start times and agree. The 10 hours of ROUND_MS replace "date today", which failed around midnight.
- **An invite that was never opened counts, if they were waiting for it.** Somebody who joined before the start, put the phone away, and turned the switch off and on later got no permission again.
  Their phone keeps the code they waited with (`waited:{uid}`). While they wait, an older round does not take its place.
- **Who joined is read from `people` and `claimed`.** After taking over on another phone, players who had not opened Handi since the start were otherwise lost.
  `claimed` also has invites nobody answered, so it counts only after taking over.
- **Only the player's answer writes `on`.** At first every change saved the whole note, so a second device without signal could turn sharing on again.
- **Two devices of one player agree, or stop.** An unopened invite that `round` names counts on every device; a lobby takes its place in the note when they join it or turn sharing on, not at every
  change of the note. In case something else makes them disagree, there is the limit of 5 changes in 10 minutes.
- `waiting` is also called when the Join page is opened again, and `notWaiting` also when the scorer takes them off the list or the round never starts.
- The friend's page has two columns from 701 px. Home and the switch leave the score out when there is no par.
- Section 7, "new site with old rules": nobody shows as playing, but **deleting an account is refused**, because its first batch has `playing/{uid}`. So the rules must go first.
