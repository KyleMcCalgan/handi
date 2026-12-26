# Help for every game on the hole screen

Status: **built on 25 December 2026 and published, version `20261225-10`.** Written against the working tree of branch `games-guide-and-badge-tiers`.

**The hole screen was made again on 26 December 2026** (`js/hole-view.js`): the help is folded behind the “i”, and what the hole paid takes the
place of the score buttons. The texts still come from `js/game-helper.js`. See `status-and-next-steps.md`.

Built differently from the text below:

- **Wolf** (owner’s change): the wolf tees off last by default, with a choice when the game is set up (`format.wolfFirst`,
  `wolfOrder()` in `js/formats.js`). So there is one new stored field, and `firestore.rules` changed.
- **Rules:** the largest card was at the limit of 1,000 steps. The three `is list` checks on strokes, putts and fairways were taken
  out to make room; `hasOnly()` refuses anything but a list, and `tools/course-rules-check.mjs` checks that.
- **Folding** toggles what is on screen, not `helpOpen()`: the default follows the window height, which can change after the card
  was drawn, and the first tap then did nothing.
- **The line under the hole strip** is now always two lines high on a phone, and cut after two: a shorter result made it shrink and
  moved the score buttons.
- Sixes: no space at the end of “Win this hole to go 1 up.”.

The hole screen gets two cards while a group plays a game. **Above the scores**, on the tee: what this hole can do, whose turn it is,
who gets a shot, who tees off first, and what the last hole paid. **Under the scores**: what the last score would do, and once
everybody has one, what the hole paid and why. The sums stay in `js/formats.js`.

The module, view and styles in sections 7 to 9 are not sketches. They were run against the real engine (with the changes of
section 6) and measured in a browser with the longest names. All example texts were printed by that code. Copy them, then do the rest.

## 1. For the owner: choices already made

Each can be changed later without touching stored cards.

| Choice | Default | Why, and the alternative |
| --- | --- | --- |
| Wolf's tee order | **The wolf tees off last**, after the others in the order of the card. The group can choose **First** when the game is set up | The owner's choice (25 December): the wolf sees the other shots first. The setting is the card's `format.wolfFirst`, stored only when the wolf goes first, so every phone on the round agrees |
| Who tees off first in other games | Matchplay, Nassau and sixes: whoever last won a hole (after shots). All others: fewest strokes taken on the last hole, before shots. Ties keep the order of the tee before | The common convention. It is a help, nothing depends on it. Where the card cannot know (first tee, or a tie all the way back) it says nothing |
| Open or folded | **Open** on normal phones, **folded to its first line** when the window is 720 or less high, until somebody taps it. Remembered on the device | Keeps the first score button in reach. A phone browser with its bars showing often counts as short, and then starts folded |
| Turning it off | Not offered. Folded is one line | A second switch for one line is not worth it |
| Offline bar while scoring | One line on a phone, cut with "…" | It takes three lines at 320 wide now, and with wolf that would push the first score button under the bar |
| Friends who follow the round | See the last hole and its explanation, not the help for the tee | Their copy is up to three holes old, so "3 skins on this hole" could be wrong |

## 2. The help for each game

"Tee" is the first line, always visible. The exact words for these and all edge cases are in section 10.

| Game | On the tee | While scoring | After the hole |
| --- | --- | --- | --- |
| Matchplay | What winning or losing this hole leads to: "Ann can go 2 up here. Ben can get level." Says when it can be won, and when a side cannot lose (dormie) | "Ben still to score, with a shot. 4 or better wins the hole, 5 halves it, 6 or more loses it." | "Ben wins the hole. Ben net 3 (4 with a shot) beats Ann 4." |
| Stableford | A table: the strokes each player needs for 3, 2 and 1 points, and when to pick up | In pairs: "Ann 5 is in, so Ben counts with 4 or better." | Each score against par after shots, and its points |
| Skins | How many skins are on the hole, and what a tie does | "3 or better takes 2 skins, 4 ties and carries, 5 or more leaves them to Ben." | Who takes how many and why, or who tied and what the next hole is worth |
| Strokeplay | Strokes to make up and holes left, and the **shots still to come** for each player. Last hole: by how much to win it | Nothing: every stroke counts | The best score, and what it gained on each of the others |
| Nassau | As matchplay for the nine being played, and the same for all 18 | As matchplay | Who won the hole, and where both matches stand |
| Best ball | Strokes to make up, and how often each player's score counted | "Cat 4 is in, so Dan counts with 3 or better." | Which scores counted, and the strokes gained |
| Sixes | **Who is with whom now**, what the hole can do, and from the fourth hole of a six the partners after it | As matchplay | Who won, how this six stands, and the points when it ends |
| High-low | Points to make up, and when a side cannot be caught any more | "4 wins it 1–0, 5 or 6 shares it 1–1, 7 loses it 0–1." | Both points one by one: best against best, worst against worst |
| Vegas | The numbers for the par of this hole: "Two pars make 44 here. One birdie makes it 34, one bogey 45, two bogeys 55." | What each likely score of the last player would swing | Both numbers, the difference, and all scores |
| Wolf | **Tee order (the wolf last, or first if chosen), the next wolf**, and what a partner and going alone are worth | "3 or better wins 2, 4 ties, 5 or more loses." | Who won how much and which score did it |
| Nines | Points to make up; the most one hole can gain on somebody is 4; when somebody is out of reach | "3 or better gets 5, 4 gets 3, 5 or more gets 1." | The points and how a tie was shared |
| Bingo bango bongo | Points to make up, furthest from the hole plays first, when somebody is out of reach | "Still to mark: nearest the pin and first in the hole" once all scores are in | Who got each of the three |
| Rabbit | **Who holds it and in how many holes it pays** | "3 or better takes the rabbit" | Who took or kept it and why, and the point after 9 and 18 |
| Against par | The strokes with which each player beats par here | Nothing | Everybody's +1, 0 or −1 and why |

Shared lines when opened: the shots on this hole, who tees off first, and "Hole 6: …", the result of the hole before.

### Rules for the edge cases

- **An earlier hole is missing something.** What depends on it is replaced by "The game goes on once hole 4 is complete." What does not
  depend on it stays: the Stableford table, the partners in sixes, the wolf and tee order, the vegas numbers, against par.
- **This hole is missing something.** With all scores in, the card below says what: par, stroke index, the wolf's pick, or which bingo points.
- **A match that is over** says so and explains nothing on later holes. A six that is over also says who plays with whom next.
- **Correcting an earlier hole.** The help on the tee uses only the holes before it. Everything is worked out again on every draw.
- **Shots.** Always "net 4 (5 with a shot)". Shots given back: "net 6 (5, giving back a shot)". Without shots just "4".
- **"Still to score"** shows once exactly one score is missing (in best ball and Stableford pairs: once a partner is in). The numbers are
  strokes as entered, before shots. It leaves out scores that are not likely, says "or better" and "or more" only where that is true all the way, and stays away when no likely score changes anything.
- **Names** are `gameNames()`: at most 12 letters, and numbered when the same.
- **"must beat … to tie"** on the last hole names the closest chaser only. With three or more players it is needed, not always enough.

## 3. The screen

Order in `holePage`: missing scores, share banner, waiting line, typed par and index, **tee card**, wolf's pick, players, bingo, **result card**, links.

1. **Nothing moves under a thumb.** The tee card must not change height while a hole is scored, or a second tap on + would hit another button.
   That is why it uses only earlier holes (tested), and why the explanation comes under the scores and does not replace the tee card.
2. **One tap on the first line** folds or opens it: 38 px or more high, `aria-expanded`, a chevron. Kept in `localStorage` as `handi-game-help`.
3. **Next** shows the next hole's tee card. Its last line repeats what the hole before paid, for whoever tapped Next without scrolling.
4. **While correcting a finished card** there is no tee card, only the result card.
5. **On a very short screen (600 or less)** wolf's folded line is cut to one line, and a folded card makes way while a score or pick is missing.
6. **A screen reader** hears the explanation once, 0.9 seconds after the last tap that completed the hole. The page is drawn anew on every tap, so
   the live region stands outside it. Moving to another hole says nothing extra.
7. **Others.** Card pages (`js/scorecards-view.js`) get the last hole and its explanation in the Game panel, only while the round is being played.
   The finished card, the shared picture and Home do not change.

Measured with four players and the longest names. "Room" is from the end of the first + button to the bar at the bottom:

| Screen | State | Room, wolf | Room, tightest other game |
| --- | --- | --- | --- |
| 320 × 568 | folded | 59 px | 144 px (Nassau) |
| 320 × 568, offline | folded | 17 px | 102 px (Nassau) |
| 360 × 740, offline | open | 8 px | 74 px (Stableford) |

## 4. What it does not need

- **One new stored field since the owner’s change: `format.wolfFirst`**, with its line in `firestore.rules`. Nothing else is stored.
- **Nothing new is shared.** Everybody on the card already sees the scores, the shots and the game. No handicap appears in a text.
- **Speed:** 0.02 ms a hole on average over 83,000 random holes on a computer, so nothing needs to be kept between draws.

## 5. Steps

Another agent is editing the badge files. Do not touch `js/badge*`, `css/badges.css`, `docs/badges-*` or their tests. Do not commit or push, and
do not run `npm run bump`: the lead does that once, at the end. Until then a test that compares `sw.js` with the files may fail on the new files. Say so if it does.
Use the same `?v=` stamp in new imports as the files around them.

1. **`js/formats.js`**: the changes of section 6. `standing()` keeps exactly its keys (a test checks them). Run `node --test tests/formats.test.js tests/games-guide.test.js tests/played.test.js`.
2. **`js/game-helper.js`**: new, section 7.
3. **`tests/game-helper.test.js`**: new, see below. Finish this before the screen.
4. **`js/game-helper-view.js`**: new, section 8. **`css/games.css`**: add section 9 at the end.
5. **`index.html`**: in `<section id="live">`, before `#livePage`: `<p class="rs-hidden" id="gameSaid" role="status"></p>`.
6. **`js/live-view.js`**:
   - Import `gameHelp` from `./game-helper.js`, and `teeHTML`, `underHTML`, `spoken`, `helpOpen`, `setHelpOpen` from `./game-helper-view.js`.
   - In `holePage`: `const help = gameHelp(card, i);`. Put `${fix ? '' : teeHTML(help)}` right before `${wolfHTML(card, i)}`, with nothing between them, and
     `${help ? `<div class="gh-under">${underHTML(help)}</div>` : ''}` right after `${bingoHTML(card, i)}`.
   - In `paintGame` (a stroke index was typed): replace the `outerHTML` of `.gh-tee` when it is there, and the `innerHTML` of `.gh-under`. The field keeps the focus.
   - In `onClick`: `else if (hit('helper'))` calls `setHelpOpen(!helpOpen())`, then `render()`, then focuses `[data-live-helper]` with `preventScroll`.
   - `say(before, now)`, called at the end of `redraw` with the texts of `spoken(gameHelp(…))` for the card before and after the tap. When the new one is not empty and
     differs, put it in `#gameSaid` after 900 ms. A next tap restarts that timer. Clear the timer and empty the element in `goTo`, `hide` and `stop`.
7. **`js/format-view.js`**: in `gameHTML`, after `partsHTML(now)`: `${!edit && card.status === 'playing' ? lastHoleHTML(card) : ''}`. Import it from `./game-helper-view.js`.
8. **Help** in `index.html`, in "Play a game", a new paragraph after the first:
   > While you play, a card above the scores helps with each hole: what it can change, who gets a shot and who tees off first. Tap it to fold or open it.
   > Once everybody has a score, a card below them explains what the hole paid and why.

   And in "Handicap shots in a game" nothing. In `js/games-guide.js`, add to `know` of wolf: "The wolf tees off last, to see the other shots first. If your group plays it the other way, choose “First” when you set up the game."
   Add to `BASICS`: title "Who tees off first", text "In matchplay, Nassau and sixes, whoever won the last hole. In the other games, the fewest strokes on the last hole, before
   shots. A tie keeps the order of the tee before. On the first tee you decide. In wolf, the wolf goes last, unless you chose first." `tests/games-guide.test.js` expects four basics: make it five.
   Add `honour dormie tee order` to the `data-words` of "Play a game".
9. **`tools/integration`**: the checks below.
10. **Docs**: README (the Games line: "and helps with every hole"), `docs/status-and-next-steps.md`, `docs/game-formats-plan.md` (a pointer in "While playing"),
    `docs/live-round-plan.md` (the hole screen), and the status line of this file with what was built differently.
11. `npm run check`, then `npm run check games layout`.

### Unit tests (`tests/game-helper.test.js`)

- **Every case of section 10, with its exact text** for main and lines. The inputs are there too. Check each against the rules by hand as you type it, not only against the output.
- For every game: a plain hole, with a tie, with shots, the last hole.
- For every hole of random cards of every game, size and length (fixed seed):
  - the tee help is the same with and without scores on that hole, and with another pick or bingo mark on it;
  - no text has `undefined`, `null`, `NaN`, an empty name, two spaces or two full stops in a row;
  - the card is not changed, and the result is null exactly when a score is missing or the match was over before.
- Numbers against the engine: every band of "still to score" is true when that score is filled in and `standing()` asked; Stableford strokes give those points; "to tie" and "to win" on the last hole do so with two players.
- `teeOrder`: the first hole, a tie all the way back, a tie broken two holes back, a hole without a score in between, a side of two, and the first hole of a new six (nothing).
- The view: a player named `<img src=x onerror=1>` is escaped in all cards; folded has `hidden` and `aria-expanded="false"`; blocked storage keeps the choice until reload.
- `playGame().totals` equals the rows of `standing()`; `carried` and `holder` agree with its headline.

### App check (`games:` in `app-check.mjs`)

1. Skins without shots, three players: hole 1 has "1 skin on this hole". After a tie, `.gh-under` says it is worth 2 next. Next: "2 skins on this hole".
2. Fold it, go to the next hole: still folded, also after opening the round again. The focus stays on it.
3. Wolf: the tee order starts with the wolf of the hole; scoring without a pick asks for it; picking explains the hole.
4. Typing a stroke index updates both cards and keeps the focus in the field.
5. Two taps within 900 ms are announced once in `#gameSaid`; Next empties it.
6. While correcting there is a result card and no tee card. A round without a game has neither.
7. A friend with a card being played sees "Hole 3: …"; on the finished card it is gone.

### Offline check (`games:` in `offline-check.mjs`)

- The existing check of every game opens finished cards, so it only covers the result card. Add one **round in progress per game** with the longest names, four players
  (nines three) and shots: for folded and open, `fits` at 320, 360 and 412, folded `inReach` at 320 × 568, also offline and also for wolf.
- At 360 × 740, open, the first score button is above the bar for every game.
- The top of `[data-live-strokes="0"]` is the same before and after the last score of a hole is entered.
- Screenshots of the four most different: wolf, Stableford, Nassau, sixes.

### For the reviewer

- [ ] `git diff js/formats.js` is section 6 and nothing else, and no rule is worked out again in the new files
- [ ] Every text read aloud once: true, short, no money words, curly apostrophes, no "he" or "she"
- [ ] The scores do not move while a hole is entered
- [ ] Wolf at 320 × 568 with no signal: the first + is above the bar
- [ ] A skipped hole, then filled in; a corrected early hole; the game changed after six holes
- [ ] Names are escaped, also in the friend's Game panel
- [ ] No new field on the saved card; `firestore.rules` unchanged
- [ ] No badge file changed by this work

### Left out, and why

- **Asking the group for the wolf's place or the honour, or a stored tee order**: needs a stored field or lives on one phone. Later, if the owner wants it.
- **Pressing, "lone wolf" before the tee shot, wolf's last holes, vegas flips**: other rules, not help. See `ideas.md`.
- **Predictions and chances of winning**: a guess, not something Handi knows.
- **Help for the green in bingo** (who is furthest away): the app cannot know where the balls are.
- **Tee help for people who follow**: their copy is not up to date.
- **Opening the explanation as a window after each hole**: one more tap on eighteen holes.

## 6. Changes in `js/formats.js`

A diff without context, against the working tree. Also describe the new exports in the comment at the top if it lists any.

```diff
@@ -229 +229 @@
-const listed = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
+export const listed = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
@@ -281 +281 @@
-  const { at, ...stands } = playGame(card);
+  const { at, matches, totals, carried, holder, ...stands } = playGame(card);
@@ -287,2 +287,6 @@
-/** The game as far as it can be worked out: `at` is the hole it stops at, or the number of holes. */
-function playGame(card) {
+/**
+ * The game as far as it can be worked out: `at` is the hole it stops at, or the number of holes. Besides what standing() gives,
+ * for js/game-helper.js: `matches` (matchplay, Nassau, sixes), `totals` for each player (games of points or strokes),
+ * `carried` skins, and `holder` of the rabbit, or -1.
+ */
+export function playGame(card) {
@@ -294 +298,2 @@
-const net = (card, p, i) => card.players[p].strokes[i] - (card.format.shots ? shotsOn(card, p, i) : 0);
+/** The score that counts for player `p` on hole `i`. Only for a hole with a score, and with a stroke index where shots need one. */
+export const net = (card, p, i) => card.players[p].strokes[i] - (card.format.shots ? shotsOn(card, p, i) : 0);
@@ -359 +364 @@
-      m.over = !m.left || Math.abs(m.won[0] - m.won[1]) > m.left;
+      m.over = decided(Math.abs(m.won[0] - m.won[1]), m.left);
@@ -379 +384 @@
-    return { at, counted, holes, headline: !started ? '' : m.over ? m.score : `${m.score}, ${m.left} to play`, rows: m.best === m.sides[1] ? rows.reverse() : rows };
+    return { at, counted, holes, matches, headline: !started ? '' : m.over ? m.score : `${m.score}, ${m.left} to play`, rows: m.best === m.sides[1] ? rows.reverse() : rows };
@@ -387 +392 @@
-  return { at, counted, holes, headline, rows: t.rows, parts };
+  return { at, counted, holes, matches, headline, rows: t.rows, parts };
@@ -408,0 +414,7 @@
+/** Is a match over for a side `up` holes ahead with `left` to play? */
+export const decided = (up, left) => !left || up > left;
+/** The points of a net score on a hole. */
+export const stablefordPoints = (score, par) => Math.max(0, 2 + par - score);
+/** What each player of the side that wins a hole of wolf gets. */
+export const WOLF_POINTS = { pair: 2, againstPair: 3, alone: 4, againstAlone: 1 };
+
@@ -410 +422 @@
-function vegasNumber(scores) {
+export function vegasNumber(scores) {
@@ -417 +429 @@
-  stableford: (nets, { par, groups }) => together(nets.map((n) => Math.max(0, 2 + par - n)), groups, Math.max),
+  stableford: (nets, { par, groups }) => together(nets.map((n) => stablefordPoints(n, par)), groups, Math.max),
@@ -435 +447 @@
-    const prize = (p) => (a === b || pack.includes(p) !== (a < b) ? 0 : a < b ? (alone ? 4 : 2) : alone ? 1 : 3);
+    const prize = (p) => (a === b || pack.includes(p) !== (a < b) ? 0 : WOLF_POINTS[a < b ? (alone ? 'alone' : 'pair') : alone ? 'againstAlone' : 'againstPair']);
@@ -463 +475 @@
-  return { at, counted: at, holes, rows: t.rows, headline: at ? pointsLine(type, t, at, at === card.holes, groups.length === 1) : '' };
+  return { at, counted: at, holes, totals: card.players.map((_, p) => totals[groups.findIndex((g) => g.includes(p))]), rows: t.rows, headline: at ? pointsLine(type, t, at, at === card.holes, groups.length === 1) : '' };
@@ -507 +519 @@
-  return { at, counted: at, holes, rows: t.rows, headline: at ? lead + rest : '' };
+  return { at, counted: at, holes, carried, rows: t.rows, headline: at ? lead + rest : '' };
@@ -529 +541 @@
-  return { at, counted: at, holes, rows: t.rows, headline };
+  return { at, counted: at, holes, holder, rows: t.rows, headline };
```

## 7. `js/game-helper.js`

```js
// What the hole screen says to help a group with its game: on the tee, while the last scores come in, and what the hole paid
// and why. Pure, no DOM (tests/game-helper.test.js); js/game-helper-view.js draws it. Every number comes from js/formats.js.
// The texts hold the players' names and are NOT escaped. The plan is docs/game-helpers-plan.md.

import { playGame, standing, shotsOn, net, wolfOn, gameNames, listed, vegasNumber, stablefordPoints, decided, WOLF_POINTS } from './formats.js?v=20261225-9';

const MOST_STROKES = 15; // as in live.js, which this file does not need otherwise
const range = (n) => Array.from({ length: n }, (_, i) => i);
const sum = (a) => a.reduce((s, v) => s + v, 0);
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const signed = (n) => (n > 0 ? `+${n}` : String(n).replace('-', '−'));
const holeNo = (card, i) => card.first + i;
/** 'wins' for one player or side, 'win' for two. */
const verb = (group, one, more) => (group.length > 1 ? more : one);
const last = (list) => list.at(-1);
/** A cut name at the end of a sentence: 'Christopher…' and not 'Christopher….'. Empty lines go. */
const told = (main, lines) => ({ main: main.replaceAll('….', '…'), lines: lines.filter(Boolean).map((v) => v.replaceAll('….', '…')) });

/** The card as it was on the tee of hole `from`: no scores from there on. */
export const cardBefore = (card, from) => ({
  ...card, status: 'playing', hole: Math.min(from, card.holes - 1),
  players: card.players.map((x) => ({ ...x, strokes: x.strokes.map((v, h) => (h >= from ? null : v)) })),
});

/** Everything the texts of one hole need, worked out once. */
function look(card, i) {
  const { type, shots, sides } = card.format;
  const names = gameNames(card);
  const team = (group) => listed(group.map((p) => names[p]));
  const all = range(card.players.length);
  const before = playGame(cardBefore(card, i));
  const after = playGame(cardBefore(card, i + 1));
  const shotsFor = (p, h = i) => (shots ? shotsOn(card, p, h) : 0);
  return {
    card, i, type, names, team, all, before, after, shotsFor,
    no: holeNo(card, i), par: card.pars[i], left: card.holes - i,
    ready: before.at >= i, // the game is known up to this hole
    waits: holeNo(card, before.at),
    groups: sides ? [0, 1].map((s) => all.filter((p) => sides[p] === s)) : all.map((p) => [p]),
    netFor: (p) => net(card, p, i),
    /** 'net 4 (5 with a shot)', or just '4'. */
    score(p) {
      const gross = card.players[p].strokes[i];
      const n = shotsFor(p);
      return !n ? String(gross) : `net ${gross - n} (${gross}${n > 0 ? ` with ${n === 1 ? 'a shot' : `${n} shots`}` : `, giving back ${n === -1 ? 'a shot' : `${-n} shots`}`})`;
    },
    named(p) { return `${names[p]} ${this.score(p)}`; },
    /** The players of a group with its lowest net score, with that score. */
    lowest(group) {
      const low = Math.min(...group.map(this.netFor));
      return group.filter((p) => this.netFor(p) === low);
    },
    list(group) { return listed(group.map((p) => this.named(p))); },
  };
}

/* ---------------------------------------------------------- on the tee */

const NEEDS_HOLE = (x) => `The game goes on once hole ${x.waits} is complete.`;

/** What this hole can do to match `m`: [short, the rest]. `won` is how winning it is said: 'the match', 'the front nine'. */
function stakes(x, m, won) {
  if (!m.best) {
    if (m.left === 1) return ['All square with 1 to play.', `Whoever wins this hole wins ${won}. A half halves it.`];
    return ['Win this hole to go 1 up.', m.begun || m.sides[0].length < 2 ? '' : `${x.team(m.sides[0])} against ${x.team(m.sides[1])}.`];
  }
  const lead = m.best;
  const other = m.sides.find((side) => side !== lead);
  const [a, b] = [x.team(lead), x.team(other)];
  if (m.up === m.left) {
    return [`${a} cannot lose: ${m.up} up with ${m.left} to play (dormie).`, `A half here wins ${won}. ${b} must win ${m.left === 1 ? 'this hole' : 'every hole left'} to halve it.`];
  }
  const back = m.up === 1 ? 'get level' : `get back to ${m.up - 1} down`;
  if (decided(m.up + 1, m.left - 1)) return [`${a} can win ${won} here.`, `Winning the hole is enough. ${b} can ${back}.`];
  return [`${a} can go ${m.up + 1} up here.`, `${b} can ${back}.`];
}

const NASSAU = ['the front nine', 'the back nine', 'all 18'];
const live = (x) => x.before.matches.filter((m) => m.from <= x.i && x.i < m.to && !m.over);

/** Who is behind and by how much, for the games of totals. */
function chase(x, one, low = false) {
  const totals = x.groups.map(([p]) => x.before.totals[p]);
  const best = low ? Math.min(...totals) : Math.max(...totals);
  const behind = x.groups.map((group, g) => ({ group, gap: Math.abs(totals[g] - best) })).sort((a, b) => a.gap - b.gap);
  const chasing = behind.filter((b) => b.gap);
  const front = `${count(x.left, 'hole')} left`;
  if (!chasing.length) return { text: `${front} and all level.`, chasing };
  const gaps = chasing.map((b, n) => `${x.team(b.group)} ${n ? '' : `${verb(b.group, 'has', 'have')} `}${n ? b.gap : `${count(b.gap, one)} to make up`}`);
  return { text: `${front}: ${gaps.join(', ')}.`, chasing, leaders: behind.filter((b) => !b.gap).flatMap((b) => b.group) };
}

/** 'Ben cannot catch up any more', where a hole can only make up `most`. */
function outOfReach(x, chasing, most) {
  const out = chasing.filter((b) => b.gap > most * x.left);
  return out.length ? `${x.team(out.flatMap((b) => b.group))} cannot catch up any more: a hole makes up at most ${most}.` : '';
}

/** The strokes with which a player gets `points` on this hole. */
const strokesFor = (x, p, points) => x.par + x.shotsFor(p) + 2 - points;

const TEE = {
  match(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const [m] = x.before.matches;
    return m.over ? [`${m.score === 'Halved' ? 'The match was halved' : m.score}.`, 'The holes left do not change the match.'] : stakes(x, m, 'the match');
  },
  nassau(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const { matches } = x.before;
    const open = live(x);
    if (!open.length) return ['All three matches are decided.', 'The holes left do not change them.'];
    const [main, ...lines] = stakes(x, open[0], NASSAU[matches.indexOf(open[0])]);
    const said = `${open[0].name}: ${main}`;
    const nine = matches[x.i < 9 ? 0 : 1];
    if (nine.over) return [said, ...lines, `This hole counts for all 18 only: the ${nine.name.toLowerCase()} is decided.`];
    return [said, ...lines, open.length > 1 ? `All 18: ${stakes(x, matches[2], NASSAU[2])[0]}` : 'All 18 is decided, so this hole counts for the back nine only.'];
  },
  sixes(x) {
    const m = x.before.matches[Math.floor(x.i / 6)];
    const versus = `${x.team(m.sides[0])} against ${x.team(m.sides[1])}`;
    const main = `${x.i % 6 ? '' : x.i ? 'New partners: ' : ''}${versus}.`;
    const next = x.before.matches[Math.floor(x.i / 6) + 1];
    const change = next && x.i % 6 > 2 ? `From hole ${holeNo(x.card, next.from)}: ${x.team(next.sides[0])} against ${x.team(next.sides[1])}.` : '';
    if (!x.ready) return [main, NEEDS_HOLE(x), change];
    if (m.over) return [main, `This six is decided: ${m.best ? m.score : 'halved'}. Holes up to ${m.to} do not count.`, change];
    return [main, m.begun ? stakes(x, m, 'this six').join(' ') : 'Win this hole to go 1 up.', change];
  },
  skins(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const n = x.before.carried + 1;
    const tie = x.left === 1 ? `a tie leaves ${n === 1 ? 'it' : 'them'} with nobody` : `a tie makes the next hole worth ${n + 1}`;
    return [n === 1 ? '1 skin on this hole.' : `${n} skins on this hole: this one and ${n - 1} carried.`, `Win it alone to take ${n === 1 ? 'it' : 'them all'}; ${tie}.`];
  },
  rabbit(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const { holder } = x.before;
    const pays = 9 - (x.i % 9);
    const main = holder < 0 ? 'Nobody has the rabbit.' : `${x.names[holder]} has the rabbit.`;
    const how = holder < 0 ? 'Win a hole alone to catch it.' : 'Only winning a hole alone takes it; a tie changes nothing.';
    return [`${main} ${pays === 1 ? 'It pays after this hole.' : `It pays in ${pays} holes.`}`, how];
  },
  stableford(x) {
    const table = pointsNeeded(x);
    return table ? [`For 2 points: ${table.map((r) => `${x.names[r.p]} ${r.strokes[1]}`).join(', ')}.`] : [x.par === null ? 'Enter the par to see what each player needs.' : 'Enter the stroke index to see what each player needs.'];
  },
  par(x) {
    if (x.par === null) return ['Enter the par to see what each player needs.'];
    if (x.all.some((p) => x.shotsFor(p) === null)) return ['Enter the stroke index to see what each player needs.'];
    const target = x.all.map((p) => strokesFor(x, p, 3));
    return [target.every((v) => v === target[0]) ? `${target[0]} beats par here.` : `To beat par: ${x.all.map((p) => `${x.names[p]} ${target[p]}`).join(', ')}.`, 'One stroke more halves the hole. Any more than that loses it.'];
  },
  stroke(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const { text, chasing, leaders } = chase(x, 'stroke', true);
    return [text, chasing.length ? lastHole(x, chasing[0], leaders) : '', shotsToCome(x)];
  },
  bestball(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const { text, chasing, leaders } = chase(x, 'stroke', true);
    const used = x.all.map((p) => range(x.i).filter((h) => net(x.card, p, h) === Math.min(...x.groups.find((g) => g.includes(p)).map((q) => net(x.card, q, h)))).length);
    return [text, chasing.length ? lastHole(x, chasing[0], leaders) : '', x.i ? `Scores that counted so far: ${x.groups.map((g) => g.map((p) => `${x.names[p]} ${used[p]}`).join(', ')).join('; ')}.` : 'Only the better score of each side counts.'];
  },
  highlow(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const { text, chasing } = chase(x, 'point');
    return [text, '1 point for the best score, 1 for the lower of the worst scores.', outOfReach(x, chasing, 2)];
  },
  nines(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const { text, chasing } = chase(x, 'point');
    return [text, '5, 3 and 1 points, and ties share. The most you can gain on somebody is 4.', outOfReach(x, chasing, 4)];
  },
  bingo(x) {
    if (!x.ready) return [NEEDS_HOLE(x)];
    const { text, chasing } = chase(x, 'point');
    return [text, 'Furthest from the hole plays first, to keep the three points fair.', outOfReach(x, chasing, 3)];
  },
  vegas(x) {
    const at = (a, b) => vegasNumber([a, b]);
    if (x.par === null) return ['The lower score goes first: 4 and 5 make 45.', 'So a stroke on the better score is worth 10, and on the other 1.'];
    return [`Two pars make ${at(x.par, x.par)} here.`, `One birdie makes it ${at(x.par - 1, x.par)}, one bogey ${at(x.par, x.par + 1)}, two bogeys ${at(x.par + 1, x.par + 1)}.`];
  },
  wolf(x) {
    const n = x.all.length;
    const order = x.all.map((k) => (x.i + k) % n);
    const { pair, againstPair, alone, againstAlone } = WOLF_POINTS;
    return [
      `Tee order: ${order.map((p) => x.names[p]).join(', ')}.`,
      `Partner: ${pair} points each if you win, ${againstPair} ${n === 3 ? 'to the other player' : 'to each of the others'} if you lose. Alone: ${alone}, or ${againstAlone} to each of the others.`,
      x.left > 1 ? `Next wolf: ${x.names[wolfOn(x.card, x.i + 1)]}, on hole ${x.no + 1}.` : 'This is the last hole.',
    ];
  },
};

/** What the closest side has to do on the last hole. */
function lastHole(x, { group, gap }, leaders) {
  if (x.left > 1) return '';
  return `${x.team(group)} must beat ${x.team(leaders)} by ${gap} here to tie, or by ${gap + 1} to win${x.card.format.shots ? ', after shots' : ''}.`;
}

/** Shots each player still gets, from this hole on: '' without shots, or while a stroke index is missing. */
function shotsToCome(x) {
  if (!x.card.format.shots) return '';
  const rest = x.all.map((p) => range(x.left).map((k) => x.shotsFor(p, x.i + k)));
  if (rest.flat().includes(null)) return '';
  return `Shots still to come, with this hole: ${x.all.map((p) => `${x.names[p]} ${signed(sum(rest[p])).replace('+', '')}`).join(', ')}.`;
}

/** Stableford: the strokes for 3, 2 and 1 points and none, for each player, or null while the par or an index is missing. */
function pointsNeeded(x) {
  if (x.par === null || x.all.some((p) => x.shotsFor(p) === null)) return null;
  return x.all.map((p) => ({ p, name: x.names[p], strokes: [3, 2, 1, 0].map((n) => strokesFor(x, p, n)) }));
}

/** Who gets a shot here, in the games where it is not in the text already. */
function shotsHere(x) {
  if (!x.card.format.shots || ['stableford', 'par'].includes(x.type)) return '';
  const got = x.all.map((p) => x.shotsFor(p));
  if (got.includes(null)) return '';
  const some = x.all.filter((p) => got[p]);
  return some.length ? `Shots here: ${some.map((p) => (got[p] < 0 ? `${x.names[p]} gives back ${-got[p]}` : `${x.names[p]} ${got[p]}`)).join(', ')}.` : 'Nobody gets a shot here.';
}

/** Games of holes won: whoever won the last one goes first. In the others the lowest strokes on the last hole do. */
const BY_WINNER = ['match', 'nassau', 'sixes'];

/**
 * Who tees off first, as far as the card can tell, or ''. Ties keep the order of the tee before, so it looks further back;
 * the order on the first tee is not known, so a tie all the way back says nothing.
 */
export function teeOrder(card, i) {
  const { type } = card.format;
  if (type === 'wolf' || card.players.length < 2) return '';
  const names = gameNames(card);
  if (BY_WINNER.includes(type)) {
    const from = type === 'sixes' ? i - (i % 6) : 0;
    const { holes } = playGame(cardBefore(card, i));
    for (let h = i - 1; h >= from && holes[h]; h--) {
      const w = holes[h].winners;
      if (w.length) return `${listed(w.map((p) => names[p]))} ${verb(w, 'tees', 'tee')} off first.`;
    }
    return '';
  }
  const back = [];
  for (let h = i - 1; h >= 0 && card.players.every((x) => x.strokes[h] !== null); h--) back.push(h);
  const compare = (a, b) => { const h = back.find((k) => card.players[a].strokes[k] !== card.players[b].strokes[k]); return h === undefined ? 0 : card.players[a].strokes[h] - card.players[b].strokes[h]; };
  const order = range(card.players.length).sort(compare);
  const clear = order.slice(1).map((p, k) => compare(order[k], p) !== 0);
  if (clear.every(Boolean)) return `Tee order: ${order.map((p) => names[p]).join(', ')}.`;
  return clear[0] ? `${names[order[0]]} tees off first.` : '';
}

/* ------------------------------------------------- while scores come in */

/** What the hole would be for player `p`, in words, on a card where everybody has a score. '' when it does not count. */
const OUTCOME = {
  match: (x, p) => { const h = x.after.holes[x.i]; return !h ? '' : !h.winners.length ? 'halves it' : h.winners.includes(p) ? 'wins the hole' : 'loses it'; },
  skins(x, p) {
    const w = x.after.holes[x.i].winners;
    const n = x.before.carried + 1;
    return !w.length ? (x.left === 1 ? 'ties, so nobody takes it' : 'ties and carries') : w[0] === p ? `takes ${count(n, 'skin')}` : `leaves ${n === 1 ? 'it' : 'them'} to ${x.names[w[0]]}`;
  },
  rabbit(x, p) {
    const { holder } = x.after;
    return holder < 0 ? 'catches nothing' : holder === p ? (x.before.holder === p ? 'keeps the rabbit' : 'takes the rabbit') : x.before.holder === holder ? `leaves it with ${x.names[holder]}` : `gives it to ${x.names[holder]}`;
  },
  vegas(x, p) { const [a, b] = mineAndTheirs(x, p); return a ? `wins ${a}` : b ? `loses ${b}` : 'gives nobody points'; },
  highlow(x, p) { const [a, b] = mineAndTheirs(x, p); return a === b ? `shares it ${a}–${b}` : `${a > b ? 'wins' : 'loses'} it ${a}–${b}`; },
  wolf(x, p) { const { points } = x.after.holes[x.i]; return points[p] ? `wins ${points[p]}` : points.some(Boolean) ? 'loses' : 'ties'; },
  nines: (x, p) => `gets ${x.after.holes[x.i].points[p]}`,
};
OUTCOME.nassau = OUTCOME.sixes = OUTCOME.match;
const mineAndTheirs = (x, p) => { const { points } = x.after.holes[x.i]; return [points[p], points[x.groups.find((g) => !g.includes(p))[0]]]; };

const withStrokes = (card, p, i, v) => ({ ...card, players: card.players.map((x, q) => (q === p ? { ...x, strokes: x.strokes.map((s, h) => (h === i ? v : s)) } : x)) });

/** One player still to score: what each score would do. The strokes are as taken, before any shot. */
function lastToScore(x, p) {
  const say = OUTCOME[x.type];
  const n = x.shotsFor(p);
  if (!say || !x.ready || n === null) return null;
  const around = (x.par ?? 4) + n;
  const from = Math.max(1, around - (x.type === 'vegas' ? 1 : 2));
  const to = Math.min(MOST_STROKES, around + (x.type === 'vegas' ? 2 : 3));
  const outcome = (v) => {
    const card = withStrokes(x.card, p, x.i, v);
    const after = playGame(cardBefore(card, x.i + 1));
    return after.holes[x.i] ? say({ ...x, card, after }, p) : '';
  };
  const results = range(to - from + 1).map((k) => outcome(from + k));
  if (results.includes('')) return null;
  const bands = [];
  results.forEach((text, k) => (last(bands)?.text === text ? (last(bands).to = from + k) : bands.push({ text, from: from + k, to: from + k })));
  if (bands.length < 2) return null; // no score that is likely changes anything
  // 'or better' and 'or more' only where they are true all the way
  const best = outcome(1) === bands[0].text;
  const worst = outcome(MOST_STROKES) === last(bands).text;
  const said = bands.map((b, k) => `${best && !k && b.to > b.from ? `${b.to} or better` : worst && k === bands.length - 1 ? `${b.from} or more` : b.to === b.from ? b.from : `${b.from} ${b.to - b.from > 1 ? 'to' : 'or'} ${b.to}`} ${b.text}`);
  return told(`${x.names[p]} still to score${n ? `, ${n > 0 ? `with ${n === 1 ? 'a shot' : `${n} shots`}` : `giving back ${-n}`}` : ''}`, [`${said.join(', ')}.`]);
}

/** In pairs where only the better score counts: what the partner of somebody who is in still needs. */
function partnerToScore(x, open) {
  const lines = [];
  for (const group of x.groups) {
    const p = group.find((q) => open.includes(q));
    const mate = group.find((q) => !open.includes(q));
    if (p === undefined || mate === undefined || x.shotsFor(p) === null || x.shotsFor(mate) === null) continue;
    const points = (q, v) => stablefordPoints(v - x.shotsFor(q), x.par);
    const better = x.type === 'bestball' ? (v) => v - x.shotsFor(p) < x.netFor(mate) : (v) => points(p, v) > points(mate, x.card.players[mate].strokes[x.i]);
    const most = Math.max(0, ...range(MOST_STROKES).map((k) => k + 1).filter(better));
    lines.push(`${x.named(mate)} is in, so ${x.names[p]} ${most ? `counts with ${most} or better` : 'cannot improve it'}.`);
  }
  return lines.length ? told('Only the better score counts', lines) : null;
}

/* ------------------------------------------------------ after the hole */

const REL = (n) => (n === 0 ? 'par' : `${Math.abs(n)} ${n < 0 ? 'under' : 'over'} par`);
/** 'Ann 4 beats Ben 5', for the best scores of two sides. */
const beats = (x, won, lost) => { const a = x.lowest(won); return `${x.list(a)} ${verb(a, 'beats', 'beat')} ${x.list(x.lowest(lost))}.`; };
/** The points of a hole, best first: 'Ben 3 points, Ann 2, Cat 0'. */
const paid = (x, points) => x.all.slice().sort((a, b) => points[b] - points[a]).map((p, k) => `${x.names[p]} ${k ? points[p] : count(points[p], 'point')}`).join(', ');
const everybody = (x) => x.all.map((p) => x.named(p)).join(', ');

function afterMatch(x) {
  const m = x.after.matches.find((y) => y.from <= x.i && x.i < y.to);
  const { winners } = x.after.holes[x.i];
  const lost = m.sides.find((side) => side !== winners);
  if (!winners.length) return ['Halved', `${m.sides.map((side) => x.list(x.lowest(side))).join(' against ')}.`];
  return [`${x.team(winners)} ${verb(winners, 'wins', 'win')} the hole`, beats(x, winners, lost)];
}

/** The best score alone, or who share it. */
function best(x) {
  const low = x.lowest(x.all);
  const rest = x.all.filter((p) => !low.includes(p));
  return low.length > 1 ? `${x.list(low)} share the best score.` : `${x.named(low[0])} beats ${x.list(rest)}.`;
}

/** A game of two sides: both numbers of points. */
const twoSides = (x) => { const { points } = x.after.holes[x.i]; const [a, b] = x.groups; return { a, b, pa: points[a[0]], pb: points[b[0]] }; };

const AFTER = {
  match: afterMatch,
  nassau: (x) => [...afterMatch(x), `${x.after.parts.filter((_, k) => { const m = x.after.matches[k]; return m.from <= x.i && x.i < m.to; }).map((q) => `${q.name}: ${q.text}`).join('. ')}.`],
  sixes(x) {
    const m = x.after.matches[Math.floor(x.i / 6)];
    const state = m.over ? (m.best ? `${m.score}: 1 point each.` : 'This six is halved: half a point each.') : `This six: ${m.score}, ${m.left} to play.`;
    return [...afterMatch(x), state];
  },
  skins(x) {
    const { winners: [p] } = x.after.holes[x.i];
    const n = x.before.carried + 1;
    if (p === undefined) return [x.left === 1 ? `${count(n, 'skin')} left over` : `Tied, so the next hole is worth ${count(n + 1, 'skin')}`, best(x)];
    return [`${x.names[p]} takes ${count(n, 'skin')}`, best(x), n > 1 ? `1 for this hole and ${n - 1} carried.` : ''];
  },
  rabbit(x) {
    const { winners: [p] } = x.after.holes[x.i];
    const had = x.before.holder;
    const { holder } = x.after;
    const main = holder < 0 ? 'Nobody catches the rabbit' : holder === had ? `${x.names[holder]} keeps the rabbit` : `${x.names[holder]} takes the rabbit${had >= 0 ? ` from ${x.names[had]}` : ''}`;
    const pays = x.i % 9 === 8;
    return [main, p === undefined ? best(x) : `${x.named(p)} is the best score, and nobody shares it.`, !pays ? '' : holder < 0 ? 'Nobody gets the point for this nine.' : `That is a point for ${x.names[holder]}.`];
  },
  stableford(x) {
    const { points } = x.after.holes[x.i];
    const own = x.all.map((p) => stablefordPoints(x.netFor(p), x.par));
    return [x.card.format.sides ? x.groups.map((g, k) => `${x.team(g)} ${k ? points[g[0]] : count(points[g[0]], 'point')}`).join(', ') : paid(x, points), ...x.all.map((p) => `${x.named(p)} is ${REL(x.netFor(p) - x.par)}: ${count(own[p], 'point')}.`)];
  },
  par(x) {
    const { points } = x.after.holes[x.i];
    return [x.all.map((p) => `${x.names[p]} ${signed(points[p])}`).join(', '), ...x.all.map((p) => `${x.named(p)} is ${REL(x.netFor(p) - x.par)}: ${signed(points[p])}.`)];
  },
  stroke(x) {
    const low = x.lowest(x.all);
    const main = low.length === x.all.length ? 'Nobody gains a stroke' : `${x.team(low)} ${verb(low, 'has', 'have')} the best score`;
    return [main, `${everybody(x)}.`, low.length === x.all.length ? '' : `Gained: ${x.all.filter((p) => !low.includes(p)).map((p) => `${x.netFor(p) - x.netFor(low[0])} on ${x.names[p]}`).join(', ')}.`];
  },
  bestball(x) {
    const { a, b, pa, pb } = twoSides(x);
    const won = pa < pb ? a : b;
    const counts = [a, b].map((g) => { const low = x.lowest(g); return `${x.list(low)} ${verb(low, 'counts', 'count')}`; });
    return [pa === pb ? 'Nobody gains a stroke' : `${x.team(won)} gain ${count(Math.abs(pa - pb), 'stroke')}`, `${counts.join(', ')}.`];
  },
  highlow(x) {
    const { a, b, pa, pb } = twoSides(x);
    const by = (g) => [...g].sort((p, q) => x.netFor(p) - x.netFor(q));
    const [ga, gb] = [by(a), by(b)];
    const point = (k, name) => {
      const d = x.netFor(ga[k]) - x.netFor(gb[k]);
      const [w, l] = d < 0 ? [ga, gb] : [gb, ga];
      return `${name}: ${d ? `${x.named(w[k])} beats ${x.named(l[k])}` : `${x.named(ga[k])} ties ${x.named(gb[k])}, no point`}.`;
    };
    const main = pa === pb ? (pa ? '1 point each' : 'No points') : `${x.team(pa > pb ? a : b)} ${Math.max(pa, pb) === 2 ? 'take both points' : 'take 1 point'}`;
    return [main, point(0, 'Best scores'), point(1, 'Worst scores')];
  },
  vegas(x) {
    const { a, b, pa, pb } = twoSides(x);
    const number = (g) => vegasNumber(g.map(x.netFor));
    const [won, lost] = pb > pa ? [b, a] : [a, b];
    return [pa === pb ? 'Same number, no points' : `${x.team(won)} win ${count(pa || pb, 'point')}`,
      pa === pb ? `Both sides make ${number(a)}.` : `${number(won)} against ${number(lost)}, a difference of ${pa || pb}.`, `${everybody(x)}.`];
  },
  wolf(x) {
    const { points } = x.after.holes[x.i];
    const mark = x.card.format.marks[x.i];
    const wolf = wolfOn(x.card, x.i);
    const pack = mark === 'x' ? [wolf] : [wolf, Number(mark)];
    const others = x.all.filter((p) => !pack.includes(p));
    const got = x.all.filter((p) => points[p]);
    const alone = mark === 'x' ? ' alone' : '';
    if (!got.length) return ['Tied, no points', `${x.list(x.lowest(pack))} for the wolf’s side, ${x.list(x.lowest(others))} for the others.`];
    const won = got.includes(wolf);
    const main = won ? `${x.team(pack)} ${verb(pack, 'wins', 'win')}${alone}, ${count(points[got[0]], 'point')}${pack.length > 1 ? ' each' : ''}` : `${x.team(others)} ${verb(others, 'beats', 'beat')} the wolf, ${count(points[got[0]], 'point')}${others.length > 1 ? ' each' : ''}`;
    return [main, won ? beats(x, pack, others) : beats(x, others, pack)];
  },
  nines(x) {
    const { points } = x.after.holes[x.i];
    const same = x.all.filter((p) => x.all.some((q) => q !== p && x.netFor(q) === x.netFor(p)));
    const why = !same.length ? 'All different: 5, 3 and 1.' : same.length === 3 ? 'All three tie, so everybody gets 3.' : points[same[0]] === 4 ? `${x.team(same)} tie for best and share 5 and 3: 4 each.` : `${x.team(same)} tie for last and share 3 and 1: 2 each.`;
    return [paid(x, points), `${everybody(x)}.`, why];
  },
  bingo(x) {
    const { points } = x.after.holes[x.i];
    const mark = x.card.format.marks[x.i];
    return [paid(x, points), `${['First on the green', 'Nearest the pin', 'First in the hole'].map((what, k) => `${what}: ${x.names[Number(mark[k])]}`).join('. ')}.`];
  },
};

const LACKS = {
  par: () => 'Enter the par to see what this hole counts',
  index: () => 'Enter the stroke index to see what this hole counts',
  wolf: () => 'Mark the wolf’s pick to see what this hole pays',
  bingo(x) {
    const mark = x.card.format.marks[x.i] || '---';
    return `Still to mark: ${listed(['first on the green', 'nearest the pin', 'first in the hole'].filter((_, k) => mark[k] === '-'))}`;
  },
};

function afterHole(x) {
  if (x.after.holes[x.i]) {
    const [main, ...lines] = AFTER[x.type](x);
    return told(main, lines);
  }
  if (!x.ready) return { main: `This hole counts once hole ${x.waits} is complete`, lines: [] };
  const needs = x.after.at === x.i && standing({ ...cardBefore(x.card, x.i + 1), status: 'finished' }).waiting?.needs;
  return LACKS[needs] ? { main: LACKS[needs](x), lines: [] } : null; // null: a match that was over before this hole
}

/**
 * The help for hole `i`, or null for a card without a game:
 *   tee      { main, lines, table }: from the holes before it only, so it does not change while the hole is scored
 *   now      null, or { main, lines } while some scores are missing
 *   result   null, or { main, lines } once everybody has a score
 */
export function gameHelp(card, i) {
  if (!card.format) return null;
  const x = look(card, i);
  const [main, ...more] = TEE[x.type](x);
  const over = BY_WINNER.includes(x.type) && x.ready && !live(x).length;
  const facts = over ? '' : [shotsHere(x), teeOrder(card, i)].filter(Boolean).join(' ');
  const previous = i && x.before.holes[i - 1] ? lastResult(card, i - 1) : null;
  const open = x.all.filter((p) => card.players[p].strokes[i] === null);
  const pairs = card.format.sides && (x.type === 'bestball' || (x.type === 'stableford' && x.par !== null));
  return {
    tee: { ...told(main, [...more, facts, previous ? `Hole ${x.no - 1}: ${previous.main}.` : '']), table: x.type === 'stableford' ? pointsNeeded(x) : null },
    now: !open.length || open.length === x.all.length ? null : pairs ? partnerToScore(x, open) : open.length === 1 ? lastToScore(x, open[0]) : null,
    result: open.length ? null : afterHole(x),
  };
}

/** What hole `i` paid and why: { main, lines }, or null when it does not count (yet). */
export function lastResult(card, i) {
  const x = look(card, i);
  return x.after.holes[i] ? afterHole(x) : null;
}
```

## 8. `js/game-helper-view.js`

```js
// How the help for a game (js/game-helper.js) looks on the hole screen: a card above the scores for the tee, which folds to one
// line, and one under them for the last scores and for what the hole paid. The looks are in css/games.css (.gh-*).
// js/live-view.js hears data-live-helper.

import { playGame } from './formats.js?v=20261225-9';
import { gameHelp, lastResult } from './game-helper.js?v=20261225-9';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEY = 'handi-game-help'; // 'open' or 'folded', on this device

let chosen = null; // for a browser that stores nothing
const kept = () => { try { return localStorage.getItem(KEY) || chosen; } catch { return chosen; } };
/** Until somebody chooses, it is folded on a short phone: the score buttons come first. */
export const helpOpen = () => { const way = kept(); return way ? way === 'open' : (globalThis.innerHeight ?? 800) > 720 || (globalThis.innerWidth ?? 0) > 700; };
export function setHelpOpen(open) {
  chosen = open ? 'open' : 'folded';
  try { localStorage.setItem(KEY, chosen); } catch { /* no localStorage */ }
}

const lines = (list) => list.map((x) => `<p>${esc(x)}</p>`).join('');

function tableHTML(rows) {
  return `<table class="gh-table"><caption class="rs-hidden">Strokes each player needs on this hole</caption><thead><tr><td></td>${['3 pts', '2 pts', '1 pt', 'Pick up'].map((x) => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${esc(r.name)}</th>${r.strokes.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

/** Above the scores. Its height does not change while the hole is scored, so no button moves under a thumb. */
export function teeHTML(help) {
  if (!help) return '';
  const { main, lines: more, table } = help.tee;
  const open = helpOpen();
  return `<section class="gh-tee" aria-label="Help for this hole"><button type="button" data-live-helper aria-expanded="${open}" aria-controls="ghMore"><span>${esc(table && open ? 'Strokes each player needs' : main)}</span><i aria-hidden="true"></i></button><div id="ghMore" class="gh-more"${open ? '' : ' hidden'}>${table ? tableHTML(table) : ''}${lines(more)}</div></section>`;
}

/** Under the scores: what the last scores would do, then what the hole paid and why. */
export function underHTML(help) {
  const said = help?.result || help?.now;
  if (!said) return '';
  return `<section class="gh-result${help.result ? ' done' : ''}" aria-label="${help.result ? 'What this hole paid' : 'Still to score'}"><strong>${esc(said.main)}</strong>${lines(said.lines)}</section>`;
}

/** What a screen reader hears once a hole counts. */
export const spoken = (help) => (help?.result ? [help.result.main, ...help.result.lines].map((x) => x.replace(/\.?$/, '.')).join(' ') : '');

/** The last hole that counts, for people who follow the round on another phone. '' before the first. */
export function lastHoleHTML(card) {
  const { holes } = playGame(card);
  const i = holes.findLastIndex(Boolean);
  const said = i < 0 ? null : lastResult(card, i);
  return said ? `<div class="gh-result done"><strong>Hole ${card.first + i}: ${esc(said.main)}</strong>${lines(said.lines)}</div>` : '';
}
```

## 9. Added to `css/games.css`

```css
/* ---- the help for a game on the hole screen (js/game-helper-view.js) */
.gh-tee {
  border: 1px solid #cfe0d3;
  border-radius: 14px;
  background: #f1f8f2;
}
.gh-tee > button {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 44px;
  padding: 6px 12px;
  border: 0;
  background: none;
  color: var(--green);
  font-size: 14.5px;
  font-weight: 700;
  line-height: 1.3;
  text-align: left;
  touch-action: manipulation;
}
.gh-tee > button:focus-visible {
  outline: 2px solid var(--green2);
  outline-offset: 2px;
  border-radius: 14px;
}
.gh-tee > button span {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
/* folded: never more than two lines */
.gh-tee > button[aria-expanded='false'] span {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.gh-tee > button i {
  flex: none;
  width: 8px;
  height: 8px;
  margin-right: 4px;
  border: solid #6d8575;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}
.gh-tee > button[aria-expanded='true'] i {
  transform: translateY(3px) rotate(-135deg);
}
.gh-more {
  display: grid;
  gap: 4px;
  padding: 0 12px 10px;
}
.gh-more[hidden] {
  display: none;
}
.gh-more p,
.gh-result p {
  margin: 0;
  color: #43544b;
  font-size: 13.5px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.gh-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  font-size: 13.5px;
  font-variant-numeric: tabular-nums;
}
.gh-table th,
.gh-table td {
  padding: 3px 2px;
  text-align: center;
}
.gh-table thead th {
  color: #566a5e;
  font-size: 12px;
  font-weight: 650;
}
.gh-table thead td {
  width: 32%;
}
.gh-table tbody th {
  overflow: hidden;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gh-table tbody tr {
  border-top: 1px solid #dbe8dd;
}
.gh-under:empty {
  display: none;
}
.gh-result {
  display: grid;
  gap: 3px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: #fff;
}
.gh-result.done {
  border-color: #cfe0d3;
  background: #f1f8f2;
}
.gh-result strong {
  color: var(--green);
  font-size: 15px;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
@media (max-width: 700px) {
  /* one line while scoring, so that the score buttons stay in reach */
  body.on-live .offline-bar {
    margin-bottom: 8px;
    padding: 6px 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
@media (max-height: 600px) {
  .gh-tee > button {
    min-height: 38px;
    padding: 4px 12px;
  }
  /* the wolf's buttons need the room, and a missing score or pick comes first */
  .gh-tee:has(+ .gm-wolf) > button[aria-expanded='false'] span {
    -webkit-line-clamp: 1;
  }
  :is(.lv-missing, .gm-waiting:not(:empty)) ~ .gh-tee:has(> button[aria-expanded='false']) {
    display: none;
  }
}
```

## 10. Expected texts

Printed by the code above. The number of the hole is as people say it, from 1.

### The example cards of the games guide

`match/1` is `GUIDE.match.examples[1].card`. NOW is the same card without the score of the last player on that hole. A Stableford table has the strokes for 3, 2, 1 and 0 points; for that game the first line reads "Strokes each player needs" while the card is open.

```text
--- match/0 hole 12
TEE: Ann can go 2 up here.
   Ben can get level.
   Ann tees off first.
   Hole 11: Halved.
RESULT: Ann wins the hole
   Ann 2 beats Ben 3.
--- match/0 hole 16
TEE: Ann can win the match here.
   Winning the hole is enough. Ben can get back to 1 down.
   Ann tees off first.
   Hole 15: Ann wins the hole.
RESULT: Ann wins the hole
   Ann 2 beats Ben 3.
NOW hole 12: Ben still to score | 1 wins the hole, 2 halves it, 3 or more loses it.
--- match/1 hole 1
TEE: Win this hole to go 1 up.
   Nobody gets a shot here.
RESULT: Ann wins the hole
   Ann 4 beats Ben 5.
--- match/1 hole 2
TEE: Ann can go 2 up here.
   Ben can get level.
   Shots here: Ben 1. Ann tees off first.
   Hole 1: Ann wins the hole.
RESULT: Ben wins the hole
   Ben net 3 (4 with a shot) beats Ann 4.
--- match/1 hole 3
TEE: Win this hole to go 1 up.
   Nobody gets a shot here. Ben tees off first.
   Hole 2: Ben wins the hole.
RESULT: Ann wins the hole
   Ann 3 beats Ben 4.
NOW hole 2: Ben still to score, with a shot | 4 or better wins the hole, 5 halves it, 6 or more loses it.
--- stableford/0 hole 1
TEE: For 2 points: Ann 4, Ben 4.
   [[3,4,5,6],[3,4,5,6]]
RESULT: Ann 2 points, Ben 1
   Ann 4 is par: 2 points.
   Ben 5 is 1 over par: 1 point.
--- stableford/0 hole 2
TEE: For 2 points: Ann 4, Ben 4.
   Tee order: Ann, Ben.
   Hole 1: Ann 2 points, Ben 1.
   [[3,4,5,6],[3,4,5,6]]
RESULT: Ann 3 points, Ben 0
   Ann 3 is 1 under par: 3 points.
   Ben 6 is 2 over par: 0 points.
--- stableford/0 hole 3
TEE: For 2 points: Ann 3, Ben 3.
   Tee order: Ann, Ben.
   Hole 2: Ann 3 points, Ben 0.
   [[2,3,4,5],[2,3,4,5]]
RESULT: Ben 3 points, Ann 2
   Ann 3 is par: 2 points.
   Ben 2 is 1 under par: 3 points.
--- stableford/1 hole 1
TEE: For 2 points: Ann 5, Ben 5.
   [[4,5,6,7],[4,5,6,7]]
RESULT: Ann 2 points, Ben 2
   Ann net 4 (5 with a shot) is par: 2 points.
   Ben net 4 (5 with a shot) is par: 2 points.
--- stableford/1 hole 2
TEE: For 2 points: Ann 5, Ben 5.
   Hole 1: Ann 2 points, Ben 2.
   [[4,5,6,7],[4,5,6,7]]
RESULT: Ann 2 points, Ben 2
   Ann net 4 (5 with a shot) is par: 2 points.
   Ben net 4 (5 with a shot) is par: 2 points.
--- stableford/1 hole 3
TEE: For 2 points: Ann 3, Ben 3.
   Hole 2: Ann 2 points, Ben 2.
   [[2,3,4,5],[2,3,4,5]]
RESULT: Ann 2 points, Ben 1
   Ann 3 is par: 2 points.
   Ben 4 is 1 over par: 1 point.
--- skins/0 hole 1
TEE: 1 skin on this hole.
   Win it alone to take it; a tie makes the next hole worth 2.
RESULT: Tied, so the next hole is worth 2 skins
   Ann 4 and Ben 4 share the best score.
--- skins/0 hole 2
TEE: 2 skins on this hole: this one and 1 carried.
   Win it alone to take them all; a tie makes the next hole worth 3.
   Hole 1: Tied, so the next hole is worth 2 skins.
RESULT: Tied, so the next hole is worth 3 skins
   Ben 4 and Cat 4 share the best score.
--- skins/0 hole 3
TEE: 3 skins on this hole: this one and 2 carried.
   Win it alone to take them all; a tie makes the next hole worth 4.
   Tee order: Ben, Cat, Ann.
   Hole 2: Tied, so the next hole is worth 3 skins.
RESULT: Ann takes 3 skins
   Ann 2 beats Ben 3 and Cat 3.
   1 for this hole and 2 carried.
NOW hole 2: Cat still to score | 3 or better takes 2 skins, 4 ties and carries, 5 or more leaves them to Ben.
--- skins/1 hole 1
TEE: 1 skin on this hole.
   Win it alone to take it; a tie makes the next hole worth 2.
RESULT: Ann takes 1 skin
   Ann 3 beats Ben 4 and Cat 5.
--- skins/1 hole 2
TEE: 1 skin on this hole.
   Win it alone to take it; a tie makes the next hole worth 2.
   Tee order: Ann, Ben, Cat.
   Hole 1: Ann takes 1 skin.
RESULT: Tied, so the next hole is worth 2 skins
   Ann 4 and Ben 4 share the best score.
--- skins/1 hole 3
TEE: 2 skins on this hole: this one and 1 carried.
   Win it alone to take them all; a tie makes the next hole worth 3.
   Tee order: Ann, Ben, Cat.
   Hole 2: Tied, so the next hole is worth 2 skins.
RESULT: Ben takes 2 skins
   Ben 3 beats Ann 4 and Cat 4.
   1 for this hole and 1 carried.
NOW hole 2: Cat still to score | 3 or better takes 1 skin, 4 or more ties and carries.
--- stroke/0 hole 1
TEE: 9 holes left and all level.
   Shots still to come, with this hole: Ann 5, Ben 8, Cat 2.
   Shots here: Ann 1, Ben 1.
RESULT: Nobody gains a stroke
   Ann net 4 (5 with a shot), Ben net 4 (5 with a shot), Cat 4.
--- stroke/0 hole 2
TEE: 8 holes left and all level.
   Shots still to come, with this hole: Ann 4, Ben 7, Cat 2.
   Shots here: Ann 1, Ben 1, Cat 1. Cat tees off first.
   Hole 1: Nobody gains a stroke.
RESULT: Ann and Cat have the best score
   Ann net 4 (5 with a shot), Ben net 5 (6 with a shot), Cat net 4 (5 with a shot).
   Gained: 1 on Ben.
--- stroke/0 hole 3
TEE: 7 holes left: Ben has 1 stroke to make up.
   Shots still to come, with this hole: Ann 3, Ben 6, Cat 1.
   Nobody gets a shot here. Tee order: Cat, Ann, Ben.
   Hole 2: Ann and Cat have the best score.
RESULT: Ann and Cat have the best score
   Ann 3, Ben 4, Cat 3.
   Gained: 1 on Ben.
--- nassau/0 hole 2
TEE: Front nine: Win this hole to go 1 up.
   All 18: Win this hole to go 1 up.
   Hole 1: Halved.
RESULT: Ann wins the hole
   Ann 3 beats Ben 4.
   Front nine: Ann 1 up. All 18: Ann 1 up.
--- nassau/0 hole 15
TEE: Back nine: Ben can go 2 up here.
   Ann can get level.
   All 18: Win this hole to go 1 up.
   Ben tees off first.
   Hole 14: Halved.
RESULT: Ben wins the hole
   Ben 3 beats Ann 4.
   Back nine: Ben 2 up. All 18: Ben 1 up.
NOW hole 2: Ben still to score | 2 wins the hole, 3 halves it, 4 or more loses it.
--- bestball/0 hole 1
TEE: 18 holes left and all level.
   Only the better score of each side counts.
RESULT: Ann and Ben gain 1 stroke
   Ann 4 counts, Cat 5 and Dan 5 count.
--- bestball/0 hole 2
TEE: 17 holes left: Cat and Dan have 1 stroke to make up.
   Scores that counted so far: Ann 1, Ben 0; Cat 1, Dan 1.
   Ann tees off first.
   Hole 1: Ann and Ben gain 1 stroke.
RESULT: Nobody gains a stroke
   Ben 4 counts, Cat 4 counts.
--- bestball/0 hole 3
TEE: 16 holes left: Cat and Dan have 1 stroke to make up.
   Scores that counted so far: Ann 1, Ben 1; Cat 2, Dan 1.
   Tee order: Cat, Ben, Ann, Dan.
   Hole 2: Nobody gains a stroke.
RESULT: Cat and Dan gain 1 stroke
   Ann 4 and Ben 4 count, Cat 3 counts.
NOW hole 2: Only the better score counts | Cat 4 is in, so Dan counts with 3 or better.
--- sixes/0 hole 3
TEE: Ann and Ben against Cat and Dan.
   Win this hole to go 1 up.
   Hole 2: Halved.
RESULT: Ann and Ben win the hole
   Ann 2 beats Cat 3 and Dan 3.
   This six: Ann and Ben 1 up, 3 to play.
--- sixes/0 hole 14
TEE: Ann and Dan against Ben and Cat.
   Win this hole to go 1 up.
   Hole 13: Halved.
RESULT: Ben and Cat win the hole
   Cat 3 beats Ann 4 and Dan 4.
   This six: Ben and Cat 1 up, 4 to play.
NOW hole 3: Dan still to score | 1 wins the hole, 2 halves it, 3 or more loses it.
--- highlow/0 hole 1
TEE: 18 holes left and all level.
   1 point for the best score, 1 for the lower of the worst scores.
RESULT: Ann and Ben take both points
   Best scores: Ann 4 beats Cat 5.
   Worst scores: Ben 5 beats Dan 6.
--- highlow/0 hole 2
TEE: 17 holes left: Cat and Dan have 2 points to make up.
   1 point for the best score, 1 for the lower of the worst scores.
   Ann tees off first.
   Hole 1: Ann and Ben take both points.
RESULT: 1 point each
   Best scores: Ann 4 beats Cat 5.
   Worst scores: Dan 5 beats Ben 7.
--- highlow/0 hole 3
TEE: 16 holes left: Cat and Dan have 2 points to make up.
   1 point for the best score, 1 for the lower of the worst scores.
   Tee order: Ann, Cat, Dan, Ben.
   Hole 2: 1 point each.
RESULT: Cat and Dan take both points
   Best scores: Cat 3 beats Ann 4.
   Worst scores: Dan 4 beats Ben 5.
NOW hole 2: Dan still to score | 3 or better wins it 2–0, 4 wins it 1–0, 5 or 6 shares it 1–1, 7 loses it 0–1.
--- vegas/0 hole 1
TEE: Two pars make 44 here.
   One birdie makes it 34, one bogey 45, two bogeys 55.
RESULT: Ann and Ben win 12 points
   45 against 57, a difference of 12.
   Ann 4, Ben 5, Cat 5, Dan 7.
--- vegas/0 hole 2
TEE: Two pars make 44 here.
   One birdie makes it 34, one bogey 45, two bogeys 55.
   Ann tees off first.
   Hole 1: Ann and Ben win 12 points.
RESULT: Cat and Dan win 11 points
   35 against 46, a difference of 11.
   Ann 6, Ben 4, Cat 3, Dan 5.
--- vegas/0 hole 3
TEE: Two pars make 33 here.
   One birdie makes it 23, one bogey 34, two bogeys 44.
   Tee order: Cat, Ben, Dan, Ann.
   Hole 2: Cat and Dan win 11 points.
RESULT: Same number, no points
   Both sides make 34.
   Ann 3, Ben 4, Cat 4, Dan 3.
NOW hole 2: Dan still to score | 3 wins 13, 4 wins 12, 5 wins 11, 6 wins 10.
--- vegas/1 hole 1
TEE: Two pars make 44 here.
   One birdie makes it 34, one bogey 45, two bogeys 55.
RESULT: Cat and Dan win 48 points
   56 against 104, a difference of 48.
   Ann 4, Ben 10, Cat 5, Dan 6.
--- vegas/1 hole 2
TEE: Two pars make 44 here.
   One birdie makes it 34, one bogey 45, two bogeys 55.
   Tee order: Ann, Cat, Dan, Ben.
   Hole 1: Cat and Dan win 48 points.
RESULT: Ann and Ben win 69 points
   45 against 114, a difference of 69.
   Ann 4, Ben 5, Cat 4, Dan 11.
NOW hole 2: Dan still to score | 3 wins 11, 4 wins 1, 5 gives nobody points, 6 loses 1.
--- wolf/0 hole 1
TEE: Tee order: Ben, Cat, Dan, Ann.
   Partner: 2 points each if you win, 3 to each of the others if you lose. Alone: 4, or 1 to each of the others.
   Next wolf: Ben, on hole 2.
RESULT: Ann and Cat win, 2 points each
   Ann 4 beats Ben 5 and Dan 5.
--- wolf/0 hole 2
TEE: Tee order: Cat, Dan, Ann, Ben.
   Partner: 2 points each if you win, 3 to each of the others if you lose. Alone: 4, or 1 to each of the others.
   Next wolf: Cat, on hole 3.
   Hole 1: Ann and Cat win, 2 points each.
RESULT: Ann and Cat beat the wolf, 3 points each
   Ann 4 beats Ben 5 and Dan 5.
--- wolf/0 hole 3
TEE: Tee order: Dan, Ann, Ben, Cat.
   Partner: 2 points each if you win, 3 to each of the others if you lose. Alone: 4, or 1 to each of the others.
   Next wolf: Dan, on hole 4.
   Hole 2: Ann and Cat beat the wolf, 3 points each.
RESULT: Tied, no points
   Ann 3 for the wolf’s side, Ben 3 for the others.
NOW hole 2: Dan still to score | 3 or better wins 2, 4 ties, 5 or more loses.
--- wolf/1 hole 1
TEE: Tee order: Ben, Cat, Dan, Ann.
   Partner: 2 points each if you win, 3 to each of the others if you lose. Alone: 4, or 1 to each of the others.
   Next wolf: Ben, on hole 2.
RESULT: Ann wins alone, 4 points
   Ann 3 beats Ben 4 and Dan 4.
--- wolf/1 hole 2
TEE: Tee order: Cat, Dan, Ann, Ben.
   Partner: 2 points each if you win, 3 to each of the others if you lose. Alone: 4, or 1 to each of the others.
   Next wolf: Cat, on hole 3.
   Hole 1: Ann wins alone, 4 points.
RESULT: Ann, Cat and Dan beat the wolf, 1 point each
   Cat 4 beats Ben 5.
--- wolf/1 hole 3
TEE: Tee order: Dan, Ann, Ben, Cat.
   Partner: 2 points each if you win, 3 to each of the others if you lose. Alone: 4, or 1 to each of the others.
   Next wolf: Dan, on hole 4.
   Hole 2: Ann, Cat and Dan beat the wolf, 1 point each.
RESULT: Tied, no points
   Cat 3 for the wolf’s side, Ann 3 for the others.
--- nines/0 hole 1
TEE: 18 holes left and all level.
   5, 3 and 1 points, and ties share. The most you can gain on somebody is 4.
RESULT: Ann 5 points, Ben 3, Cat 1
   Ann 4, Ben 5, Cat 6.
   All different: 5, 3 and 1.
--- nines/0 hole 2
TEE: 17 holes left: Ben has 2 points to make up, Cat 4.
   5, 3 and 1 points, and ties share. The most you can gain on somebody is 4.
   Tee order: Ann, Ben, Cat.
   Hole 1: Ann 5 points, Ben 3, Cat 1.
RESULT: Ann 4 points, Ben 4, Cat 1
   Ann 4, Ben 4, Cat 5.
   Ann and Ben tie for best and share 5 and 3: 4 each.
--- nines/0 hole 3
TEE: 16 holes left: Ben has 2 points to make up, Cat 7.
   5, 3 and 1 points, and ties share. The most you can gain on somebody is 4.
   Tee order: Ann, Ben, Cat.
   Hole 2: Ann 4 points, Ben 4, Cat 1.
RESULT: Ann 5 points, Ben 2, Cat 2
   Ann 3, Ben 4, Cat 4.
   Ben and Cat tie for last and share 3 and 1: 2 each.
NOW hole 2: Cat still to score | 3 or better gets 5, 4 gets 3, 5 or more gets 1.
--- nines/1 hole 1
TEE: 18 holes left and all level.
   5, 3 and 1 points, and ties share. The most you can gain on somebody is 4.
   Nobody gets a shot here.
RESULT: Ann 4 points, Ben 4, Cat 1
   Ann 4, Ben 4, Cat 5.
   Ann and Ben tie for best and share 5 and 3: 4 each.
--- nines/1 hole 2
TEE: 17 holes left: Cat has 3 points to make up.
   5, 3 and 1 points, and ties share. The most you can gain on somebody is 4.
   Shots here: Ben 1, Cat 1.
   Hole 1: Ann 4 points, Ben 4, Cat 1.
RESULT: Ann 3 points, Ben 3, Cat 3
   Ann 4, Ben net 4 (5 with a shot), Cat net 4 (5 with a shot).
   All three tie, so everybody gets 3.
--- nines/1 hole 3
TEE: 16 holes left: Cat has 3 points to make up.
   5, 3 and 1 points, and ties share. The most you can gain on somebody is 4.
   Nobody gets a shot here. Tee order: Ann, Ben, Cat.
   Hole 2: Ann 3 points, Ben 3, Cat 3.
RESULT: Ann 5 points, Ben 3, Cat 1
   Ann 3, Ben 4, Cat 5.
   All different: 5, 3 and 1.
NOW hole 2: Cat still to score, with a shot | 4 or better gets 5, 5 gets 3, 6 or more gets 1.
--- bingo/0 hole 1
TEE: 18 holes left and all level.
   Furthest from the hole plays first, to keep the three points fair.
RESULT: Ann 2 points, Ben 1, Cat 0
   First on the green: Ann. Nearest the pin: Ben. First in the hole: Ann.
--- bingo/0 hole 2
TEE: 17 holes left: Ben has 1 point to make up, Cat 2.
   Furthest from the hole plays first, to keep the three points fair.
   Tee order: Ann, Ben, Cat.
   Hole 1: Ann 2 points, Ben 1, Cat 0.
RESULT: Cat 2 points, Ben 1, Ann 0
   First on the green: Cat. Nearest the pin: Ben. First in the hole: Cat.
--- bingo/0 hole 3
TEE: 16 holes left and all level.
   Furthest from the hole plays first, to keep the three points fair.
   Tee order: Ben, Cat, Ann.
   Hole 2: Cat 2 points, Ben 1, Ann 0.
RESULT: Ben 3 points, Ann 0, Cat 0
   First on the green: Ben. Nearest the pin: Ben. First in the hole: Ben.
--- rabbit/0 hole 2
TEE: Nobody has the rabbit. It pays in 8 holes.
   Win a hole alone to catch it.
   Hole 1: Nobody catches the rabbit.
RESULT: Cat takes the rabbit
   Cat 3 is the best score, and nobody shares it.
--- rabbit/0 hole 18
TEE: Ann has the rabbit. It pays after this hole.
   Only winning a hole alone takes it; a tie changes nothing.
   Tee order: Ann, Ben, Cat.
   Hole 17: Ann keeps the rabbit.
RESULT: Cat takes the rabbit from Ann
   Cat 4 is the best score, and nobody shares it.
   That is a point for Cat.
NOW hole 2: Cat still to score | 3 or better takes the rabbit, 4 or more catches nothing.
--- par/0 hole 1
TEE: 4 beats par here.
   One stroke more halves the hole. Any more than that loses it.
RESULT: Ann +1, Ben 0
   Ann net 3 (4 with a shot) is 1 under par: +1.
   Ben net 4 (5 with a shot) is par: 0.
--- par/0 hole 2
TEE: 4 beats par here.
   One stroke more halves the hole. Any more than that loses it.
   Tee order: Ann, Ben.
   Hole 1: Ann +1, Ben 0.
RESULT: Ann +1, Ben 0
   Ann net 3 (4 with a shot) is 1 under par: +1.
   Ben net 4 (5 with a shot) is par: 0.
--- par/0 hole 3
TEE: 2 beats par here.
   One stroke more halves the hole. Any more than that loses it.
   Tee order: Ann, Ben.
   Hole 2: Ann +1, Ben 0.
RESULT: Ann 0, Ben −1
   Ann 3 is par: 0.
   Ben 4 is 1 over par: −1.
```

### Edge cases

Pars are all 4. `show(name, card, i)` counts holes from 0.

```js
const INDEX=[7,3,17,1,11,9,15,5,13,8,2,18,6,12,4,16,10,14]; const N=['Ann','Ben','Cat','Dan'];
const H=(s,n)=>{const l=Array.isArray(s)?s:[...s.replaceAll(' ','')].map(c=>c==='-'?null:Number(c));return[...l,...Array(n-l.length).fill(null)]};
const game=(type,str,{holes=18,names=N,format={},...e}={})=>({holes,first:1,status:'playing',hole:0,pars:Array(holes).fill(4),strokeIndex:INDEX.slice(0,holes),players:str.map((s,p)=>({name:names[p],strokes:H(s,holes)})),format:{...fm.newFormat(type,{players:str.length,holes}),...format},...e});
const show=(t,card,i)=>{const h=gameHelp(card,i);console.log(`--- ${t} | hole ${card.first+i}`);for(const k of ['tee','now','result'])if(h[k])console.log(k.toUpperCase()+': '+h[k].main+(h[k].lines.length?'\n   '+h[k].lines.join('\n   '):''))};
const f=(n,c='4')=>c.repeat(n);
show('dormie 2',game('match',['33'+f(14),f(16)]),16);
show('dormie 1',game('match',['3'+f(16),f(17)]),17);
show('last AS',game('match',[f(17),f(17)]),17);
show('decided',game('match',['333'+f(14),f(17)]),16);
show('won on hole',game('match',['333'+f(13),f(16)]),15);
show('pairs start shots',game('match',['','','',''],{format:{shots:[5,23,40,-2]}}),3);
show('pairs tie low',game('match',['4','4','5','6']),0);
show('missing index',game('match',['4','4'],{format:{shots:[0,5]},strokeIndex:Array(18).fill(null)}),0);
show('skipped',game('skins',['4-5','4-4','5-5']),2);
show('skipped, after next',game('skins',['4-54','4-44','5-55']),3);
show('gives back',game('skins',[f(9),f(9),f(9)],{format:{shots:[-2,0,20]}}),0);
show('skins last tie',game('skins',[f(9),f(9)],{holes:9}),8);
show('course neg',game('stableford',['5','5','5'],{format:{shots:[-10,0,54]},strokeIndex:Array.from({length:18},(_,i)=>18-i)}),0);
show('stab pairs',game('stableford',['5','-','4','-'],{format:{sides:[0,0,1,1]}}),0);
show('stab pairs done',game('stableford',['5','3','4','7'],{format:{sides:[0,0,1,1]}}),0);
show('stab no par',game('stableford',['5','4'],{pars:Array(18).fill(null)}),0);
show('stab one player',game('stableford',['5']),0);
show('stroke last',game('stroke',['5'+f(16),'3'+f(16),f(17)]),17);
show('stroke level3',game('stroke',['45','54','66']),2);
show('bestball last',game('bestball',['3'+f(17),f(18),f(18),f(17)+'-']),17);
show('bestball mate cannot',game('bestball',['1','-','4','4'],{pars:Array(18).fill(3)}),0);
show('nassau 9',game('nassau',['3'+f(8),f(9)]),8);
show('nassau 10',game('nassau',['3'+f(9),f(10)]),9);
show('nassau front over',game('nassau',['33333'+f(3),f(8)]),7);
show('sixes 6',game('sixes',['3'+f(5),f(6),f(6),f(6)]),5);
show('sixes 7',game('sixes',['3'+f(5),f(6),f(6),f(6)]),6);
show('sixes decided',game('sixes',['3333'+f(1),f(5),f(5),f(5)]),4);
show('highlow end',game('highlow',['3333'+f(3),'3333'+f(3),f(7),f(7)],{holes:9}),6);
show('highlow',game('highlow',['4','5','5','5']),0);
show('vegas last',game('vegas',['4','5','5','-'],{format:{shots:[5,23,40,0]}}),0);
show('wolf3 no pick',game('wolf',['4','5','5']),0);
show('wolf first',game('wolf',['','',''],{format:{wolfFirst:true}}),0);
show('wolf3 lost',game('wolf',['5','5','4'],{format:{marks:['1',...Array(17).fill('')]}}),0);
show('wolf last hole',game('wolf',[f(17),f(17),f(17)],{format:{marks:Array(18).fill('x')}}),17);
show('nines last',game('nines',['3'+f(8),f(8)+'5','55'+f(6)+'4'],{holes:9}),8);
show('bingo half',game('bingo',['4','4'],{format:{marks:['0--',...Array(17).fill('')]}}),0);
show('rabbit 9',game('rabbit',['3'+f(8),f(9)]),8);
show('rabbit nobody',game('rabbit',[f(9),f(9)],{holes:9}),8);
show('back nine first 10',game('rabbit',['3','4'],{holes:9,first:10}),1);
show('par shots',game('par',['4','5','6'],{format:{shots:[0,18,36]}}),0);
show('long, dup',game('match',['4','5'],{names:['Christopher Maximilian','Christopher Maximilian']}),0);
```

```text
--- dormie 2 | hole 17
TEE: Ann cannot lose: 2 up with 2 to play (dormie).
   A half here wins the match. Ben must win every hole left to halve it.
   Ann tees off first.
   Hole 16: Halved.
--- dormie 1 | hole 18
TEE: Ann cannot lose: 1 up with 1 to play (dormie).
   A half here wins the match. Ben must win this hole to halve it.
   Ann tees off first.
   Hole 17: Halved.
--- last AS | hole 18
TEE: All square with 1 to play.
   Whoever wins this hole wins the match. A half halves it.
   Hole 17: Halved.
--- decided | hole 17
TEE: Ann won 3 & 2.
   The holes left do not change the match.
   Hole 16: Halved.
--- won on hole | hole 16
TEE: Ann cannot lose: 3 up with 3 to play (dormie).
   A half here wins the match. Ben must win every hole left to halve it.
   Ann tees off first.
   Hole 15: Halved.
RESULT: Halved
   Ann 4 against Ben 4.
--- pairs start shots | hole 4
TEE: The game goes on once hole 1 is complete.
   Shots here: Ann 1, Ben 2, Cat 3.
--- pairs tie low | hole 1
TEE: Win this hole to go 1 up.
   Ann and Ben against Cat and Dan.
RESULT: Ann and Ben win the hole
   Ann 4 and Ben 4 beat Cat 5.
--- missing index | hole 1
TEE: Win this hole to go 1 up.
RESULT: Enter the stroke index to see what this hole counts
--- skipped | hole 3
TEE: The game goes on once hole 2 is complete.
RESULT: This hole counts once hole 2 is complete
--- skipped, after next | hole 4
TEE: The game goes on once hole 2 is complete.
   Ben tees off first.
RESULT: This hole counts once hole 2 is complete
--- gives back | hole 1
TEE: 1 skin on this hole.
   Win it alone to take it; a tie makes the next hole worth 2.
   Shots here: Cat 1.
RESULT: Cat takes 1 skin
   Cat net 3 (4 with a shot) beats Ann 4 and Ben 4.
--- skins last tie | hole 9
TEE: 9 skins on this hole: this one and 8 carried.
   Win it alone to take them all; a tie leaves them with nobody.
   Hole 8: Tied, so the next hole is worth 9 skins.
RESULT: 9 skins left over
   Ann 4 and Ben 4 share the best score.
--- course neg | hole 1
TEE: For 2 points: Ann 3, Ben 4, Cat 7.
RESULT: Cat 4 points, Ben 1, Ann 0
   Ann net 6 (5, giving back a shot) is 2 over par: 0 points.
   Ben 5 is 1 over par: 1 point.
   Cat net 2 (5 with 3 shots) is 2 under par: 4 points.
--- stab pairs | hole 1
TEE: For 2 points: Ann 4, Ben 4, Cat 4, Dan 4.
NOW: Only the better score counts
   Ann 5 is in, so Ben counts with 4 or better.
   Cat 4 is in, so Dan counts with 3 or better.
--- stab pairs done | hole 1
TEE: For 2 points: Ann 4, Ben 4, Cat 4, Dan 4.
RESULT: Ann and Ben 3 points, Cat and Dan 2
   Ann 5 is 1 over par: 1 point.
   Ben 3 is 1 under par: 3 points.
   Cat 4 is par: 2 points.
   Dan 7 is 3 over par: 0 points.
--- stab no par | hole 1
TEE: Enter the par to see what each player needs.
RESULT: Enter the par to see what this hole counts
--- stab one player | hole 1
TEE: For 2 points: Ann 4.
RESULT: Ann 1 point
   Ann 5 is 1 over par: 1 point.
--- stroke last | hole 18
TEE: 1 hole left: Cat has 1 stroke to make up, Ann 2.
   Cat must beat Ben by 1 here to tie, or by 2 to win.
   Tee order: Ben, Cat, Ann.
   Hole 17: Nobody gains a stroke.
--- stroke level3 | hole 3
TEE: 16 holes left: Cat has 3 strokes to make up.
   Tee order: Ben, Ann, Cat.
   Hole 2: Ben has the best score.
--- bestball last | hole 18
TEE: 1 hole left: Cat and Dan have 1 stroke to make up.
   Cat and Dan must beat Ann and Ben by 1 here to tie, or by 2 to win.
   Scores that counted so far: Ann 17, Ben 16; Cat 17, Dan 17.
   Ann tees off first.
   Hole 17: Nobody gains a stroke.
NOW: Only the better score counts
   Cat 4 is in, so Dan counts with 3 or better.
--- bestball mate cannot | hole 1
TEE: 18 holes left and all level.
   Only the better score of each side counts.
NOW: Only the better score counts
   Ann 1 is in, so Ben cannot improve it.
--- nassau 9 | hole 9
TEE: Front nine: Ann cannot lose: 1 up with 1 to play (dormie).
   A half here wins the front nine. Ben must win this hole to halve it.
   All 18: Ann can go 2 up here.
   Ann tees off first.
   Hole 8: Halved.
RESULT: Halved
   Ann 4 against Ben 4.
   Front nine: Ann won 1 up. All 18: Ann 1 up.
--- nassau 10 | hole 10
TEE: Back nine: Win this hole to go 1 up.
   All 18: Ann can go 2 up here.
   Ann tees off first.
   Hole 9: Halved.
RESULT: Halved
   Ann 4 against Ben 4.
   Back nine: All square. All 18: Ann 1 up.
--- nassau front over | hole 8
TEE: All 18: Ann can go 6 up here.
   Ben can get back to 4 down.
   This hole counts for all 18 only: the front nine is decided.
   Ann tees off first.
   Hole 7: Halved.
RESULT: Halved
   Ann 4 against Ben 4.
   Front nine: Ann won 5 & 4. All 18: Ann 5 up.
--- sixes 6 | hole 6
TEE: Ann and Ben against Cat and Dan.
   Ann and Ben cannot lose: 1 up with 1 to play (dormie). A half here wins this six. Cat and Dan must win this hole to halve it.
   From hole 7: Ann and Cat against Ben and Dan.
   Ann and Ben tee off first.
   Hole 5: Halved.
RESULT: Halved
   Ann 4 and Ben 4 against Cat 4 and Dan 4.
   Ann and Ben won 1 up: 1 point each.
--- sixes 7 | hole 7
TEE: New partners: Ann and Cat against Ben and Dan.
   Win this hole to go 1 up.
   Hole 6: Halved.
--- sixes decided | hole 5
TEE: Ann and Ben against Cat and Dan.
   This six is decided: Ann and Ben won 4 & 2. Holes up to 6 do not count.
   From hole 7: Ann and Cat against Ben and Dan.
   Hole 4: Ann and Ben win the hole.
--- highlow end | hole 7
TEE: 3 holes left: Cat and Dan have 8 points to make up.
   1 point for the best score, 1 for the lower of the worst scores.
   Cat and Dan cannot catch up any more: a hole makes up at most 2.
   Hole 6: No points.
RESULT: No points
   Best scores: Ann 4 ties Cat 4, no point.
   Worst scores: Ben 4 ties Dan 4, no point.
--- highlow | hole 1
TEE: 18 holes left and all level.
   1 point for the best score, 1 for the lower of the worst scores.
RESULT: Ann and Ben take 1 point
   Best scores: Ann 4 beats Cat 5.
   Worst scores: Ben 5 ties Dan 5, no point.
--- vegas last | hole 1
TEE: Two pars make 44 here.
   One birdie makes it 34, one bogey 45, two bogeys 55.
   Shots here: Ben 1, Cat 2.
NOW: Dan still to score
   3 wins 11, 4 wins 10, 5 wins 9, 6 wins 8.
--- wolf3 no pick | hole 1
TEE: Tee order: Ben, Cat, Ann.
   Partner: 2 points each if you win, 3 to the other player if you lose. Alone: 4, or 1 to each of the others.
   Next wolf: Ben, on hole 2.
RESULT: Mark the wolf’s pick to see what this hole pays
--- wolf first | hole 1
TEE: Tee order: Ann, Ben, Cat.
   Partner: 2 points each if you win, 3 to the other player if you lose. Alone: 4, or 1 to each of the others.
   Next wolf: Ben, on hole 2.
--- wolf3 lost | hole 1
TEE: Tee order: Ben, Cat, Ann.
   Partner: 2 points each if you win, 3 to the other player if you lose. Alone: 4, or 1 to each of the others.
   Next wolf: Ben, on hole 2.
RESULT: Cat beats the wolf, 3 points
   Cat 4 beats Ann 5 and Ben 5.
--- wolf last hole | hole 18
TEE: Tee order: Ann, Ben, Cat.
   Partner: 2 points each if you win, 3 to the other player if you lose. Alone: 4, or 1 to each of the others.
   This is the last hole.
   Hole 17: Tied, no points.
--- nines last | hole 9
TEE: 1 hole left: Ben has 2 points to make up, Cat 7.
   5, 3 and 1 points, and ties share. The most you can gain on somebody is 4.
   Cat cannot catch up any more: a hole makes up at most 4.
   Tee order: Ann, Ben, Cat.
   Hole 8: Ann 3 points, Ben 3, Cat 3.
RESULT: Ann 4 points, Cat 4, Ben 1
   Ann 4, Ben 5, Cat 4.
   Ann and Cat tie for best and share 5 and 3: 4 each.
--- bingo half | hole 1
TEE: 18 holes left and all level.
   Furthest from the hole plays first, to keep the three points fair.
RESULT: Still to mark: nearest the pin and first in the hole
--- rabbit 9 | hole 9
TEE: Ann has the rabbit. It pays after this hole.
   Only winning a hole alone takes it; a tie changes nothing.
   Tee order: Ann, Ben.
   Hole 8: Ann keeps the rabbit.
RESULT: Ann keeps the rabbit
   Ann 4 and Ben 4 share the best score.
   That is a point for Ann.
--- rabbit nobody | hole 9
TEE: Nobody has the rabbit. It pays after this hole.
   Win a hole alone to catch it.
   Hole 8: Nobody catches the rabbit.
RESULT: Nobody catches the rabbit
   Ann 4 and Ben 4 share the best score.
   Nobody gets the point for this nine.
--- back nine first 10 | hole 11
TEE: Ann has the rabbit. It pays in 8 holes.
   Only winning a hole alone takes it; a tie changes nothing.
   Tee order: Ann, Ben.
   Hole 10: Ann takes the rabbit.
--- par shots | hole 1
TEE: To beat par: Ann 3, Ben 4, Cat 5.
   One stroke more halves the hole. Any more than that loses it.
RESULT: Ann 0, Ben 0, Cat 0
   Ann 4 is par: 0.
   Ben net 4 (5 with a shot) is par: 0.
   Cat net 4 (6 with 2 shots) is par: 0.
--- long, dup | hole 1
TEE: Win this hole to go 1 up.
RESULT: Christopher… wins the hole
   Christopher… 4 beats Christopher… (2) 5.
```
