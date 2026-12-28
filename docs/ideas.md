# Ideas

Noted 23 December 2026, after commit `b24c0c4`. Nothing here has been started or designed. Features already in the app
are left out; see `status-and-next-steps.md` for those.

Sizes: **S** small, **M** medium, **L** large. **★** marks the top picks from the first review of the app. Sizes for the
three ideas in section 1 are still to be worked out.

## 1. Next up: three ideas to plan first

### Game formats on the live scorecard

**Built and published on 23 December 2026; see [`game-formats-plan.md`](game-formats-plan.md).** The original notes:

- Matchplay, Stableford, skins, wolf and any other good ones (Nassau, fourball), for 2, 3 and 4 players, singles and pairs.
- Pick a format when starting a round, see how the game stands on the hole screen, and see the result on the finished card
  and the shared picture.
- To work out: which format suits which group size, and which need handicap shots or stroke indexes.

### Head to head

**Built on 28 December 2026; see `status-and-next-steps.md`.** Averages at courses both have played were left out. The original notes:

- My record against each friend, worked out from the scorecards we have shared.
- The earlier version of this idea also had averages at courses both have played. ★ M

### Events (was: Golf day)

Set aside on 23 December 2026, to get the scorecards themselves working first. An event joins several scorecards, over one or
more days, so groups can follow each other and share one leaderboard and statistics. Size: L.

**Decided by the owner**

- Event → days → scorecards. Another day of golf is another day in the same event.
- Whoever creates the event is its organiser.
- Players join the event once and accept its conditions, such as sharing scorecards with members who are not friends. They then
  see every scorecard as soon as it is created, without an invite. To be on an event's scorecard you have to be in the event.
- The scorer picks players from the event's list. The organiser adds people without Handi to that list, so they are picked
  too and not typed in. This is what lets the statistics follow each person through the event.
- One scorer per card. Copies go up every three holes, as on any card.
- A player's handicap can change from day to day.
- One screen lists everybody in the event with their handicap, and members can all see it. For people without Handi the handicap
  is entered by hand, and marked as possibly not official.
- The leaderboard and the statistics are the main reason to use events. They have to work when each day has another format.
- After a round, players can keep its card on their Scorecards page, marked as from an event, and add it to their rounds from there.

**Suggested, not decided**

- Results of different games cannot be added up, but every card has the strokes. So each day has two layers: an event table worked
  out from the strokes, and the game each group played, with its own result. Strokes are then needed on every hole, even one that
  was conceded, and each course needs its pars and stroke indexes.
- Statistics from the strokes: most birdies, best round, best nine, hardest hole, best against handicap, player against player.
  Putts and fairways only where they were recorded.
- Two teams, as in the Ryder Cup, with a point for each match. A separate competition, for after the event table.
- Plan for about eight groups a day.

**Open questions** (with the suggestion so far)

1. What is the event table scored in? (Stableford points with handicap shots; or total strokes)
2. What if somebody misses a day? (The organiser chooses: every day counts, or each player's best few)
3. Can a day have two rounds? (Yes)
4. Who takes over when a scorer's phone dies? (The organiser moves the card to another member's phone)
5. Can somebody without Handi claim their place later, with their statistics and rounds? (Yes, linked by the organiser)
6. Do the event cards you played on appear on your Scorecards page by themselves, or only if you choose? (By themselves; the
   cards of other groups stay inside the event)
7. Who can create a scorecard in an event, and can somebody be on two cards in the same round? (Any member, who then scores it; no)
8. What does a member who joins on day 2 see, and what happens when somebody leaves? (They see the earlier days; scores stay and
   access ends)
9. When is the day's handicap read? (When that day's card starts)

### Things to think through

- **Handicaps** are never on a shared card, on purpose. A game with handicap shots puts only the shots on it. In an event
  its members see each other's handicaps, because they accept that on joining, but the cards still have only the shots.
- **Stroke index** is optional and many courses have none. Decide what each format does without it.
- **A card** has at most four players, and only its owner scores it. It has to keep working with no signal.
- **Firestore rules** may take 1,000 steps per write, and the largest card already uses 700 to 800.
- **Players** can be typed names with no account, and friends can join late. Decide how head to head treats them.
- **Shared parts:** work out what the three have in common, so it is built once, and the order to build them in.

Suggested order, not decided: game formats first. Events need the same scoring and handicap sharing, and head to head
could then count game results as well as scores.

### When picking this up

1. Read `live-round-plan.md`, `js/live.js`, `js/join-view.js` and the scorecards part of `firestore.rules`.
2. Fill in each idea above: how it works for the players, what it needs that we do not have, what it depends on, and its size.
3. Propose 6 to 8 more ideas in the chat, spread across the whole app, with at least two in a completely new area. For each:
   what it is, why my friends and I would use it, what it builds on, and its size. Check the docs for things we already have
   or decided against, be honest about anything that needs a server, money or outside data, and finish with a top three.
   Add only the ones that are picked to this file.

No feature code until the plan is agreed.

## 2. Asked for on 24 December 2026

**All three were built and published on 24 December 2026.** See `status-and-next-steps.md`, and [`friends-playing-plan.md`](friends-playing-plan.md)
for the Friends page. The original notes:

### Friends page, with friends who are playing now (L)

**Wanted**

- A revamped Friends page that shows which friends are playing a round at the moment.
- Tapping one shows how that friend is doing, but not the whole scorecard when they are playing with others.
- If somebody they are playing with is also your friend, it says "Playing with …", and goes to that person's round too.

**Suggested**

- A "Playing now" strip at the top of Friends: picture, course, hole and score, such as "Thru 9, +5". Tapping it opens the
  friend's page with their round on top: score so far, the last few holes, and who of your friends is with them.
- Only name the players who are also your friend. Anybody else is "and 2 others".

**To work out**

- Only people on a card can read it, and that should stay so. This needs a small live summary for each player, readable by
  their friends only, so new Firestore rules.
- One person scores for the group, so the scorer's phone has to send the summary of everybody who joined. Typed-in players have no
  account and do not show.
- Copies go up every three holes, and later without signal. So say "Updated 10 minutes ago" and do not promise live scores. Sending
  every hole is possible, but costs more writes.
- An abandoned round must stop showing as playing, for example after a few hours without an update.
- Privacy: friends see finished rounds now, not that somebody is on a course at this moment. Suggested: a setting to turn it off,
  and a line in the privacy notice.
- Which players on the card are your friends has to be worked out without giving away the accounts of the others.

### Splash screen (S)

**Wanted:** a simple animation when the app opens, with something about your statistics.

**Suggested**

- The ball rolls into the hole and the logo appears, with one line that changes: "Handicap 14.2, down 0.8 this month", "Best
  round this year: 84", or "3 rounds to go before your 79 drops out".
- Show it while the app loads anyway, for about a second, and let a tap skip it. It must never make opening the app slower.
- Only on a fresh start, not each time you come back to the app, and never over a round that is being scored.

**To work out:** the statistic has to be ready before the rounds load, so keep the last one on the device, and clear it on signing out.

### Celebration when the handicap drops (S to M)

**Wanted:** an animation with simple sounds when a round is entered and the handicap goes down.

**Suggested**

- The number counts down from the old handicap to the new one, with a short chime. More for a new personal low, and little for 0.1.
- Nothing when it goes up or stays the same.
- A sound setting. No motion when the phone asks for less motion, and the sounds are kept on the device so they work without signal.

**To work out**

- Which rounds count: a new one only, not an edit, an import or an old round. A round from a live scorecard should count too.
- Web apps can only play sound after a tap. Saving the round is one, but iPhones and the silent switch need testing.
- It could share its look with Milestones, below.

**Suggested order:** the celebration, then the splash screen, then the Friends page, which needs a plan of its own first.

## 3. Everything else

### Scoring and games

- ★ Playing handicap with allowances for each format, such as 95% strokeplay or 85% fourball (S). Net games would probably
  need this.
- ★ Net score and Stableford points on rounds, from the par and stroke index on course scorecards (S). Overlaps with game formats.
- Tournaments: one event over several rounds, with net and gross results (L). See Events.

- Game formats, second version (M):
  - Handicap shots that can be set up fully: a percentage for each game or player, the most shots a hole, the usual allowances as a
    starting point. The first version always gives the full handicap.
  - House rules: skins with or without carry-over, points for each Stableford result, wolf points and last holes.
  - Two games at once, such as matchplay and skins.
- Team games with one ball: scramble, foursomes and greensomes (L). Needs a card that scores teams.

### Friends and groups

- Groups or societies: a season leaderboard for a regular fourball (L)
- Activity feed: "Josh shot 84 at Royal Durban" (M)
- Friends' handicap leaderboard (S)
- Tee time planner: suggest a date and course, and friends accept or decline (M)

### Handicap and Analysis

- ★ 9-hole rounds that count; they are recorded but not counted now (L)
- Year in review (M)

### Home and Rounds

- Milestones: first round under 90, new low, 50 rounds (S). Now part of [`badges-plan.md`](badges-plan.md)
- Weather, playing partners and tags such as "competition" or "scramble" on a round (S)
- Calendar view (M)

### Prince of Wales

- Allow 9-hole rounds (M)
- A "worst holes" version, showing where shots are being lost (S)
- Compare your score with a friend's (M)

### Courses

- Filters for region, "no rating yet" and "no scorecard yet" (M)
- Course passport: courses played and still to play (S)
- Hole lengths for each tee set (M)
- GPS distances to the green (L). Needs green locations for every course, so it is the most work.

### Yardage book

- Suggest a club for each hole (M). Needs hole lengths first.
- Notes for each hole of a course (L)
- Temperature and altitude adjustment (S)
- Optional sharing of distances with friends (M)

### Handi Golf

- Show who has finished in invited rounds, and refresh the leaderboard automatically (S)
- Weekly leaderboard for the Daily (M)
- Use your own yardage book distances for the clubs (M)

### General and admin

- Dark mode (M)
- Import rounds from 18Birdies or a spreadsheet (M). Needs a sample export.
- Practice log: range and putting sessions, set against the handicap trend (M)
- Review queue sorted by region, with bulk approval for AI found ratings (M)
- Backup of the whole course library (S)
