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

- My record against each friend, worked out from the scorecards we have shared.
- The earlier version of this idea also had averages at courses both have played. ★ M

### Golf day

- Link several scorecards, so 8, 12 or more players in separate groups share one leaderboard.

### Things to think through

- **Handicaps** are never on a shared card, on purpose. A game with handicap shots puts only the shots on it. Golf day
  has to keep to that.
- **Stroke index** is optional and many courses have none. Decide what each format does without it.
- **A card** has at most four players, and only its owner scores it. It has to keep working with no signal.
- **Firestore rules** may take 1,000 steps per write, and the largest card already uses 700 to 800.
- **Players** can be typed names with no account, and friends can join late. Decide how head to head treats them.
- **Shared parts:** work out what the three have in common, so it is built once, and the order to build them in.

Suggested order, not decided: game formats first. Golf day needs the same scoring and handicap sharing, and head to head
could then count game results as well as scores.

### When picking this up

1. Read `live-round-plan.md`, `js/live.js`, `js/join-view.js` and the scorecards part of `firestore.rules`.
2. Fill in each idea above: how it works for the players, what it needs that we do not have, what it depends on, and its size.
3. Propose 6 to 8 more ideas in the chat, spread across the whole app, with at least two in a completely new area. For each:
   what it is, why my friends and I would use it, what it builds on, and its size. Check the docs for things we already have
   or decided against, be honest about anything that needs a server, money or outside data, and finish with a top three.
   Add only the ones that are picked to this file.

No feature code until the plan is agreed.

## 2. Everything else

### Scoring and games

- ★ Playing handicap with allowances for each format, such as 95% strokeplay or 85% fourball (S). Net games would probably
  need this.
- ★ Net score and Stableford points on rounds, from the par and stroke index on course scorecards (S). Overlaps with game formats.
- Tournaments: one event over several rounds, with net and gross results (L). Related to golf day.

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
- Net double bogey limits on hole scores, to get closer to an official handicap (M)
- Scoring by par 3s, 4s and 5s (M)
- Year in review (M)

### Home and Rounds

- Milestones: first round under 90, new low, 50 rounds (S)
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
