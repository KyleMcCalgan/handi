# Plan: badges

25 December 2026, second version. Steps 1 to 5 of section 9 were built on 25 December 2026; step 6 (notifications, the shared picture, 9-hole golf badges) is for later. Where this and [`badges-contract.md`](badges-contract.md) differ, the contract says what was built.

**In one paragraph.** After a round is saved, Handi shows the badges it earned. Most badges have upgrades: 3 greens in regulation is
the Common one, 6 is Rare, 9 is Epic and 12 is Legendary. Every upgrade can be earned again and again, and the badge shows how many
times. The harder it is, the better it looks and the bigger the moment. Friends see all of your badges, with the three you picked on
top. Badges are **worked out from your rounds**, so past rounds count, and correcting or deleting a round corrects the badges.

## 1. Decided by the owner

- Past rounds count.
- A badge shows how many times it was earned.
- Friends see every badge, the joke ones too.
- A generous list, with statistics as upgrades of one badge (3, 6, 9 greens).
- A badge for beating your own handicap.

## 2. How it works

- **Upgrades.** A badge has one to four grades: Common, Rare, Epic, Legendary. The tables below say what each takes.
- **A round earns the highest grade it reached,** once. Nine greens is one Epic, and not also a Rare and a Common.
- **Badges for a single hole** (Birdie, Eagle, Snowman and so on) can be earned more than once in a round where the table says so.
- **Your badge wears the highest grade you ever reached.** A worse round never takes it down.

### Showing how many times

```
      ╭───────╮
      │ flag  │      the badge, in its highest grade
      ╰─┬───┬─╯
        │×3 │        times you earned this grade
        ╰───╯
     Greens  9+
   6+ ×11 · 3+ ×24   the lower grades, on the badges page
```

- **A number plate** on the lower edge: `×3`. It is there from the second time on. It counts the grade that is shown, so a gold badge
  reached once never says ×38 because of easier rounds.
- **The lower grades** stand under it on the badges page, each with its own count.
- **A ring** round the badge fills up to the next round number: 5, 10, 25, 50, 100, then every 100. A full ring is a small moment of its
  own ("Birdie, 50 times"), and the plate then turns silver (10), gold (50) and black and gold (100).
- **Tapping a badge** shows every grade, its count, the first and last time, the rounds, and what the next grade takes.
- Small places, such as beside a name, have the badge and its plate without the ring.

### Looks and moments

| Grade | Look | After the round |
| --- | --- | --- |
| Common | Flat enamel, one colour | In a row, no wait |
| Rare | Silver rim, two colours | Flips over, with a short sound |
| Epic | Gold rim, slow shine | A card of its own, with flecks and a longer sound |
| Legendary | Dark badge, moving gold light | The full screen, with its own scene |

A good round could earn ten badges, so the screen after a round is limited: the best one large, the next three beside it, and "and 6
more". **New and upgraded badges go before repeats,** and then the harder before the easier. Repeated Common badges never open a screen.
They are only on the round's page.

## 3. The golf badges

These need a **qualifying 18-hole round**, so a scramble does not count. "Better" and "worse" are against par. "–" means there is no
such grade. The last column is what the round must have: **H** a score on every hole, **P** the course's pars, **U** putts on all
18, **F** fairways, **L** balls lost.

### Scoring

| Badge | Common | Rare | Epic | Legendary | Needs |
| --- | --- | --- | --- | --- | --- |
| Barrier Breaker (par 68 or more) | Under 100 | Under 90 | Under 80 | Under 70 | |
| Under My Handicap (beat it by) | 1 | 3 | 5 | 8 | |
| Handicap Club (come down to) | 24 | 18 | 12 | 5 | |
| New Low (lowest handicap so far) | – | Yes | – | – | |
| Personal Best (against par, after 5 rounds) | – | Yes | – | – | |
| Course Best (from those tees, after 2 rounds) | Yes | – | – | – | |
| On the Up (each round better than the last) | – | 3 rounds | 4 rounds | 5 rounds | |
| Red Numbers (a round under par) | – | – | – | Yes | |

### Holes

| Badge | Common | Rare | Epic | Legendary | Needs |
| --- | --- | --- | --- | --- | --- |
| Birdie (every one counts) | Yes | – | – | – | H |
| Eagle (every one counts) | – | – | Yes | – | H |
| Albatross (every one counts) | – | – | – | Yes | H |
| Ace, a hole in one (every one counts) | – | – | – | Yes | H P |
| Birdie Haul (in one round) | 2 | 3 | 4 | 6 | H |
| Hot Streak (birdies in a row) | – | 2 | 3 | 4 | H |
| Birdie Set (on a par 3, a par 4 and a par 5) | – | – | Yes | – | H P |
| Par Collector (pars or better) | 5 | 9 | 13 | 16 | H |
| Par Train (pars or better in a row) | 3 | 5 | 7 | 10 | H |
| Clean Card (nothing worse than) | Double | Bogey | – | Par | H |
| Bounce Back (a birdie straight after; every one counts) | Bogey | Double | Triple or worse | – | H |
| Flying Start (par or better on the first) | 3 | 6 | 9 | – | H |
| Strong Finish (par or better on the last) | 3 | 6 | 9 | – | H |
| Second Wind (back nine better than the front by) | 3 | 6 | 9 | – | H |
| Short Game (par or better on par 3s) | 2 | 3 | All, at least 4 | – | H P |
| Big Hitter (birdie or better on par 5s) | – | 1 | 2 | 3 | H P |

### Greens, putts and fairways

| Badge | Common | Rare | Epic | Legendary | Needs |
| --- | --- | --- | --- | --- | --- |
| Greens (in regulation) | 3 | 6 | 9 | 12 | H U |
| Scrambler (par or better after missing the green) | 2 | 4 | 6 | 8 | H U |
| Fairway Finder (fairways hit) | 4 | 7 | 10 | 12 | P F |
| Hot Putter (holes with one putt or none) | 3 | 5 | 7 | 10 | U |
| Silky Putter (putts in the round, at most) | 36 | 33 | 30 | 27 | U |
| No Three-Putts | On one nine | On all 18 | – | – | U |
| Chip-In (no putt needed, not an ace; every one counts) | – | Yes | – | – | H U |
| Same Ball (rounds in a row with none lost) | 1 | 2 | 3 | 5 | L |

### Just for fun

| Badge | Common | Rare | Epic | Legendary | Needs |
| --- | --- | --- | --- | --- | --- |
| Snowman (8s in one round) | 1 | 2 | 3 | – | H P |
| Ball Donor (balls lost) | 5 | 8 | 12 | – | L |
| Three-Putt Club (three putts or more) | 3 | 5 | 7 | – | U |
| Bogey Train (exact bogeys in a row) | 4 | 6 | 9 | – | H |
| Rollercoaster (a birdie and a triple or worse) | Yes | – | – | – | H |
| Mirror Image (the same score on both nines) | Yes | – | – | – | H P |
| Same Again (the same score as your last round) | Yes | – | – | – | |

## 4. The Handi badges

They are green and carry Handi's flag, so they read as a set. 9-hole rounds count too, except for Every Detail and Full Handi. None of
them depend on how well you play, apart from winning a game.

| Badge | Common | Rare | Epic | Legendary |
| --- | --- | --- | --- | --- |
| Scorekeeper (score a finished card for others) | 1 player | 2 players | 3 players | – |
| Good Company (others on the card with their own Handi) | 1 | 2 | 3 | – |
| Every Detail (putts, fairways and balls lost on every hole) | Yes | – | – | – |
| Game On (finish any of the 14 games) | Yes | – | – | – |
| Bragging Rights (win a game; wins in a row) | – | 1 | 3 | 5 |
| Games Collector (different games played) | – | 5 | 10 | All 14 |
| Explorer (a new course; courses so far) | 1 | 10 | 25 | 50 |
| Home Turf (rounds at one course) | 10 | 25 | 50 | 100 |
| Clubhouse Regular (every so many rounds) | 10 | 25 | 50 | 100 |
| On the Trot (weeks in a row with a round) | 4 | 8 | 12 | 26 |
| Golf Bug (rounds in one month) | 4 | 6 | 8 | 12 |
| Weekender (Saturday and Sunday of one weekend) | Yes | – | – | – |
| Double Header (two rounds in one day) | – | Yes | – | – |
| Season Opener (first round of the year) | Yes | – | – | – |
| Festive Golfer (24 December to 1 January, once a winter) | – | Yes | – | – |
| Twelve Months (a round in every month of a year) | – | – | Yes | – |
| Full Handi (four players, every detail, and you win the game) | – | – | – | Yes |

### Fine print

- **Runs** (On the Up, Same Ball, Bragging Rights, On the Trot): a badge is earned as the run reaches a grade. The run carries on to the
  next grade, and starts again after its last one or when it breaks. A round without the number, such as balls lost, does not break a run.
- **Handicap Club** is earned each time the handicap comes down to the number from above, so it can be earned again after going back up.
- **Games Collector** starts again after all 14.
- **Explorer** counts every new course, in the grade of how many there are so far. **Home Turf** counts for each course by itself.
- **Clubhouse Regular:** round 100 is a Legendary, round 110 a Common, round 125 a Rare, and so on.
- **Golf Bug** is one badge for a month, which moves up as the month goes on.
- **An Ace** is not also an Eagle or an Albatross. An Eagle counts as "birdie or better" in the other badges.
- **Red Numbers and Under 70** can come from the same round. They are different things where par is not 70.

## 5. Where badges appear

1. **After saving a round.** The handicap celebration plays first, as now, and then the badges.
2. **The round's page.** "Earned in this round", with everything.
3. **Your badges page.** In the same groups as here. Badges not earned yet are grey and say what they take.
4. **For friends.** Your three pinned badges beside your name, and all the others on your page with their counts, next to theirs. Until
   somebody picks three, their hardest three are shown.
5. **The shared scorecard picture.** Later: an Epic or Legendary badge from that round.

**Past rounds.** The first visit says once: "Your 86 rounds earned 41 badges", with the best few, and no run of celebrations.

**Edits are quiet.** Changing a round changes the counts and plays nothing. The big moment is only for a new round of the last 7 days, the
same limit as notifications.

## 6. How it is worked out

- One pure file, `js/badges.js`, with the list and the rules, and tests, like `js/marks.js`. It goes through the rounds from old to new
  once, because the runs need the order.
- What a round earned is kept beside it in that pass, so the round's page and the screen after a round use the same answer.

| Missing today | Plan |
| --- | --- |
| A round does not know how it was played: how many players, who scored, which game, who won | A small `played` note on the round, written when it is saved from a card. Then a deleted card takes no badge away. Past rounds get theirs from the card, where it still exists |
| The handicap depends on the settings, so changing them would move badges about | The same note keeps the handicap before and after the round. Past rounds get theirs with the settings of the day they are filled in |
| 9-hole rounds have no hole scores | No golf badges for 9 holes at first |
| Pars are only known for courses with a scorecard | Badges that need pars count by themselves once the course has one |

**What friends can read.** `sharedStats/{uid}` gets `badges` (a count for each grade) and `pins` (up to three). Friends already read that
document, so it costs no extra reads. Hole scores stay private, but badges give some of them away, the bad ones too ("Snowman ×12").
Help and the privacy page have to say so. The Firestore rules change for these and for the note, and are published before the site.

Badges are on trust, as handicaps are: everybody types in their own scores.

## 7. Notifications

No new kind. "Kyle added a round" gains the best badge when it is Epic or Legendary: "Kyle added a round, and made an Ace".

## 8. Design rules

- Drawn as SVG in code: one frame for each grade and one small picture for each badge. No image files, and they work offline.
- A grade is never only a colour: the frame's shape and the word say it too. The count is read out: "Greens, Epic, 3 times".
- With reduced motion everything appears at once. The sound follows the switch that the handicap celebration has.
- Any screen closes with a tap, and never holds up the page behind it.

## 9. Building it, when the plan is agreed

| Step | What | Size |
| --- | --- | --- |
| 1 | Trial run: the rules over real rounds, counting what each grade would have given, and adjusting the numbers | S |
| 2 | `js/badges.js` with the golf badges that need no note, and tests; the badges page with counts; "Earned in this round" | L |
| 3 | The moment after a round, in all four grades | M |
| 4 | Friends: pins, all badges on their page; rules; Help and privacy | M |
| 5 | The `played` note, the Handi and handicap badges, and filling in past rounds | L |
| 6 | Later: notifications, the shared picture, 9-hole rounds | S each |

The numbers were tried on made-up rounds (`tools/badge-trial.mjs`). Only Same Ball changed, from 1, 3, 5 and 10 rounds, because hardly anybody reached the higher grades. The aim, for a typical player among the friends: Common in most rounds, Rare
about one round in five, Epic a few times a year, Legendary something to tell people about.

**Left out on purpose:** points and a badge leaderboard, because they reward playing more over playing well; and badges for adding friends
or courses, because no round earns them.

## 10. Still open

1. Do a beginner and a good player see the same grades? (Suggested: yes. Under My Handicap and the Handi badges are the fair ones)
2. Are there badges to drop or rename?
