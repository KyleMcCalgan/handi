// The words and example cards of the games guide, one entry for each game in js/formats.js. Pure, no DOM; js/games-view.js
// draws it. An example is a real card, and every result shown comes from standing(), so none is typed here. Numbers that
// the words do state are checked against the engine in tests/games-guide.test.js.
//
// An example: { title, text, card, show?, rest? }
//   show   the holes (counted from 0) in its table; without it, every hole that has a score
//   rest   said under the table about the holes left out: 'halved' | 'tied'. 'before' says how it stood before the first shown

import { newFormat } from './formats.js?v=20270102-1';

const NAMES = ['Ann', 'Ben', 'Cat', 'Dan'];
// one made-up course for every example
const PARS = [4, 4, 3, 5, 4, 4, 3, 4, 5, 4, 4, 3, 5, 4, 4, 3, 4, 5];
const INDEX = [7, 3, 17, 1, 11, 9, 15, 5, 13, 8, 2, 18, 6, 12, 4, 16, 10, 14];

/** A card from a row of scores per player. The holes after them are empty. */
function card(type, scores, { holes = 18, shots, marks, pairs = false } = {}) {
  const played = scores[0].length;
  const format = { ...newFormat(type, { players: scores.length, holes, pairs }), ...(shots ? { shots } : {}) };
  if (marks) format.marks = [...marks, ...Array(holes - marks.length).fill('')];
  return {
    holes, first: 1, status: played === holes ? 'finished' : 'playing', hole: played === holes ? 0 : played,
    pars: PARS.slice(0, holes), strokeIndex: INDEX.slice(0, holes),
    players: scores.map((s, p) => ({ name: NAMES[p], strokes: [...s, ...Array(holes - played).fill(null)] })),
    format,
  };
}

/** Level par for `players`, except where `won` says who had one stroke less: { hole: player }, holes counted from 1. */
const level = (players, won, played = 18) => Array.from({ length: players }, (_, p) => PARS.slice(0, played).map((par, i) => par - (won[i + 1] === p ? 1 : 0)));

const PICK_UP = 'Picked up? Enter the score you’d most likely have made. A hole only counts once everybody has a score.';
const OTHERS = 'The lowest player gets no shots. Everybody else gets the difference.';
const COURSE = 'Everybody gets their own shots.';
/** The same two players in every game's words: 10 shots and 16. */
const off = (extra) => `${OTHERS} With 10 and 16 shots, that is 0 and 6: the second player gets one shot on each hole with stroke index 1 to 6. ${extra}`;
const own = (extra) => `${COURSE} With 10 and 16 shots, one player gets a shot on stroke indexes 1 to 10 and the other on 1 to 16. ${extra}`;

export const GUIDE = {
  match: {
    idea: 'Win more holes than the other side. It does not matter by how much you win a hole.',
    scoring: [
      'On each hole, the lower score wins the hole.',
      'The same score halves it, and nothing changes.',
      'The score of the match is how many holes one side is ahead: “2 up”, or “All square”.',
      'The match is over once a side is up by more holes than are left to play.',
      'With four players it is two against two. Each side counts the lower score of its two players.',
    ],
    shots: off('Shots come off a score before the hole is compared.'),
    know: [
      '“3 & 2” means 3 holes up with only 2 to play, so the other side cannot catch up.',
      'A match that reaches the last hole ends as “won 1 up”, “won 2 up” or “Halved”.',
      'Once the match is decided, the holes after it do not change it, and Handi asks for nothing on them.',
      PICK_UP,
    ],
    tips: ['A disaster only costs one hole. When your opponent is in trouble, play safe.'],
    examples: [
      {
        title: 'Winning 3 & 2',
        text: 'Ann goes 3 up on hole 16. Only two holes are left, so Ben cannot catch her: Ann wins 3 & 2.',
        card: card('match', level(2, { 2: 0, 7: 1, 9: 0, 12: 0, 14: 1, 15: 0, 16: 0 }, 16)),
        show: [11, 12, 13, 14, 15], rest: 'before',
      },
      {
        title: 'Ben gets shots',
        text: 'Ann has 10 shots and Ben 16, so only Ben gets shots here: 6 of them. On hole 2 his 4 counts as 3, and on hole 4 his 5 counts as 4. Each shot turns a halved hole into a win.',
        card: card('match', [[4, 4, 3, 5, 5, 4], [5, 4, 4, 5, 5, 5]], { shots: [10, 16] }),
      },
    ],
  },
  stableford: {
    idea: 'Score points on every hole against par. The most points wins, so one bad hole cannot ruin your round.',
    scoring: [
      'Take off any handicap shot to get your net score.',
      'Compare the net score with the par of the hole and take the points from the table.',
      'Add up the points. The most points wins.',
      'With four players you can also play in pairs: each side counts the better score of its two players on every hole.',
    ],
    points: { head: ['Net score', 'Points'], rows: [['3 under par', '5'], ['2 under par (eagle)', '4'], ['1 under par (birdie)', '3'], ['Par', '2'], ['1 over par (bogey)', '1'], ['2 or more over par', '0']] },
    shots: own('Shots are what make a level game between different players.'),
    know: [
      'You need the par of every hole.',
      'You can play it on your own, to see your points.',
      'Once you can no longer score on a hole, you may pick up: two over par or worse, after your shots, is 0 points.',
      PICK_UP,
    ],
    tips: ['A blob (0 points) costs no more than 0. Attack the holes where you get a shot.'],
    examples: [
      {
        title: 'Five holes without shots',
        text: 'Ann has 10 points and Ben 9. Ben’s 6 on hole 2 scores nothing, but he wins it back with a birdie on hole 3 and another on hole 4.',
        card: card('stableford', [[4, 3, 3, 6, 4], [5, 6, 2, 4, 4]]),
      },
      {
        title: 'With handicap shots',
        text: 'Ann has 10 shots and Ben 16. The dots show where each gets one. Ben picks up on hole 6, enters 8 and scores 0. Ann has 12 points to Ben’s 9.',
        card: card('stableford', [[5, 5, 3, 6, 4, 5], [5, 5, 4, 6, 5, 8]], { shots: [10, 16] }),
      },
    ],
  },
  skins: {
    idea: 'Each hole is worth a prize called a skin. You only get it if you beat everybody else on that hole.',
    scoring: [
      'The lowest score on a hole wins a skin, but only if nobody else has that score.',
      'If the lowest score is shared, nobody wins. The skin carries over to the next hole.',
      'The next player to win a hole alone takes that hole’s skin and every skin carried.',
      'The most skins wins.',
    ],
    shots: off('A shot can turn a tie into a skin.'),
    know: [
      'Skins still carried after the last hole go to nobody. Handi says how many were left over.',
      'Two players sharing the lowest score is enough to carry the skin, however the others score.',
      'If two players finish with the same number of skins, they are tied.',
      PICK_UP,
    ],
    tips: ['When several skins are waiting, one good hole is worth more than all the steady ones before it.'],
    examples: [
      {
        title: 'Skins carrying over',
        text: 'Holes 1 and 2 are shared, so their skins carry. Ann wins hole 3 alone and takes 3 skins. Ben takes the next one.',
        card: card('skins', [[4, 5, 2, 6], [4, 4, 3, 4], [5, 4, 3, 5]]),
      },
      {
        title: 'Skins left over at the end',
        text: 'Cat ends with 4 skins. Holes 8 and 9 are shared, so there are 2 skins that nobody wins.',
        card: card('skins', [
          [3, 4, 4, 5, 4, 4, 4, 4, 5],
          [4, 4, 3, 6, 4, 4, 3, 4, 5],
          [5, 5, 4, 4, 5, 5, 2, 5, 6],
        ], { holes: 9 }),
      },
    ],
  },
  stroke: {
    idea: 'The ordinary game of golf: take as few strokes as you can.',
    scoring: ['Every stroke counts.', 'Add up each player’s strokes over the round.', 'With handicap shots, take them off to get the net total.', 'The lowest total wins.'],
    shots: own('Shots come off hole by hole, as the dots show, so the standing is fair all the way round.'),
    know: [
      'On nine holes you get only the shots that fall on those nine, going by stroke index.',
      'Equal totals are a tie.',
      'There is no limit on a bad hole: a 10 counts as 10.',
      PICK_UP,
    ],
    tips: ['Big numbers lose strokeplay. Take your medicine and get back into play.'],
    examples: [
      {
        title: 'Nine holes, three players',
        text: 'Ann has 10 shots, Ben 16 and Cat 4. On these nine that gives Ann 5, Ben 8 and Cat 2. Cat wins with a net 36, 2 strokes ahead of Ann.',
        card: card('stroke', [
          [5, 5, 3, 6, 5, 5, 4, 5, 5],
          [5, 6, 4, 7, 5, 5, 4, 5, 6],
          [4, 5, 3, 5, 4, 5, 3, 4, 5],
        ], { holes: 9, shots: [10, 16, 4] }),
      },
    ],
  },
  nassau: {
    idea: 'Three matches in one round, so a bad front nine does not end your day.',
    scoring: [
      'Match 1 is the front nine (holes 1 to 9).',
      'Match 2 is the back nine (holes 10 to 18). It starts again from all square.',
      'Match 3 is all 18 holes.',
      'Each is scored like matchplay: the lower score wins the hole, and the same score halves it.',
      'Each match won is 1 point. A halved match gives nobody a point.',
      'With four players it is two against two, counting the lower score of each side.',
    ],
    shots: off('The same shots are used for all three matches.'),
    know: [
      'It needs 18 holes.',
      'Each match can be decided early, like matchplay. The others carry on.',
      'The result is 3–0, 2–1, 1–0 and so on. It can also be a tie.',
      PICK_UP,
    ],
    tips: ['Lost the front nine? Two points are still there to be won.'],
    examples: [
      {
        title: 'One nine each',
        text: 'Ann takes the front nine by one hole. Ben takes the back nine 2 & 1, and that also gives him all 18, so he wins 2–1.',
        card: card('nassau', level(2, { 2: 0, 5: 0, 7: 1, 11: 1, 15: 1 })),
        show: [1, 4, 6, 10, 14], rest: 'halved',
      },
    ],
  },
  bestball: {
    idea: 'Two against two. On each hole only the better score of each pair counts.',
    scoring: [
      'Everybody plays their own ball on every hole.',
      'Each side takes the lower score of its two players.',
      'Add those up over the round.',
      'The side with the lowest total wins.',
    ],
    shots: own('Each player’s shots come off before the side picks its better score.'),
    know: [
      'Unlike matchplay in pairs, it is the total that counts, not holes won.',
      'All four scores are needed on every hole.',
      'Equal totals are a tie.',
      PICK_UP,
    ],
    tips: ['Once your partner is safely in play, you can be bold.'],
    examples: [
      {
        title: 'Five holes',
        text: 'Ann and Ben count 4, 4, 4, 5 and 4, which is 21. Cat and Dan have 23, so Ann and Ben lead by 2 strokes.',
        card: card('bestball', [[4, 5, 4, 7, 4], [6, 4, 4, 5, 5], [5, 4, 3, 6, 5], [5, 6, 5, 6, 5]]),
      },
    ],
  },
  scramble: {
    idea: 'Everybody hits, you pick the best ball, and everybody plays the next shot from there. The team has one score.',
    scoring: [
      'Everybody tees off. The team picks the shot it likes best.',
      'Everybody plays the next shot from that spot, and so on until a ball is in the hole.',
      'The strokes the team needed are its score on the hole. A penalty stroke on the ball you pick counts too.',
      'As one team you play against the course: how far under or over par can you go?',
      'Four players can also play two against two. The lowest total wins.',
    ],
    shots: 'The team gets a part of its players’ shots, counted from the lowest number up. Four players: 25%, 20%, 15% and 10%. Three: 30%, 20% and 10%. Two: 35% and 15%. With 4, 10, 16 and 20 shots, a team of four gets 1 + 2 + 2.4 + 2, which is 7.4 and rounds to 7. They fall on the hardest holes, by stroke index.',
    know: [
      'After the score you can tap whose shots you used, from the tee shot to the one that was holed. It is one tap for each shot, and you can skip it.',
      'Handi counts whose tee shots, shots between and holed putts you used, on the holes where you told it.',
      'It is a team score, so it is not added to anybody’s rounds or handicap, and the hole stats leave it out.',
      'Choose it before the first score. After that the game and the teams stay as they are.',
      'Some groups agree on a number of tee shots from everybody, such as three each. The hole screen says how many you have used.',
    ],
    tips: ['Let a steady player hit first. With one ball safe, the others can go for it.'],
    examples: [
      {
        title: 'Four players, one team',
        text: 'On hole 1 they use Cat’s tee shot, two of Ann’s shots, and Dan holes the putt: 4 strokes. On hole 5 the third stroke is a penalty, so it is nobody’s shot. After five holes they are 2 under par.',
        card: card('scramble', Array(4).fill([4, 3, 3, 4, 4]), { marks: ['2003', '122', '031', '2013', '30-1'] }),
      },
      {
        title: 'Two against two, with shots',
        text: 'Ann and Ben have 4 and 10 shots, so their team gets 3. Cat and Dan have 16 and 20, so theirs gets 9. Both teams took 20 strokes. Two shots fall on these holes for Ann and Ben, and three for Cat and Dan, who lead by 1.',
        card: card('scramble', [[4, 4, 3, 5, 4], [4, 4, 3, 5, 4], [5, 4, 3, 4, 4], [5, 4, 3, 4, 4]], { shots: [4, 10, 16, 20], pairs: true }),
      },
    ],
  },
  sixes: {
    idea: 'Three short matches of six holes. Partners change each time, so you play with everybody once.',
    scoring: [
      'Holes 1 to 6: players 1 and 2 against players 3 and 4, in the order of the card.',
      'Holes 7 to 12: players 1 and 3 against 2 and 4.',
      'Holes 13 to 18: players 1 and 4 against 2 and 3.',
      'Each six is a match. The lower score of each pair counts on every hole.',
      'Winning a match gives each player of the pair 1 point. A halved match gives all four half a point.',
      'The most points wins. Points are for you alone, not for a pair.',
    ],
    shots: off('With four players, everybody takes their difference from the lowest of the four.'),
    know: [
      'It needs four players and 18 holes.',
      'A six is over once a pair is up by more holes than are left in it. Handi asks for nothing on the holes after that.',
      PICK_UP,
    ],
    tips: ['The order of the players on the card decides who partners whom first.'],
    examples: [
      {
        title: 'A full round',
        text: 'Ann and Ben win the first six. The second is halved. Ben and Cat win the third. Ben was on the winning side twice, so he wins with 2½ points.',
        card: card('sixes', level(4, { 3: 0, 6: 1, 14: 2 })),
        show: [2, 5, 13], rest: 'halved',
      },
    ],
  },
  highlow: {
    idea: 'Two against two, with a point for the better ball and a point for the worse one. Both players matter.',
    scoring: [
      'Compare the best score of one side with the best score of the other. The lower wins 1 point.',
      'Then compare the worst score of each side. The lower wins 1 point.',
      'A tie gives nobody that point.',
      'The side with the most points wins.',
    ],
    shots: off('Shots come off before the best and worst scores are picked.'),
    know: ['Each hole has 2 points to play for.', 'All four scores are needed on every hole.', PICK_UP],
    tips: ['Do not pick up early: your score can still win the “worst ball” point.'],
    examples: [
      {
        title: 'Five holes',
        text: 'On hole 1 Ann and Ben take both points. On hole 2 the points are split. On hole 3 Cat and Dan take both, and nobody scores on hole 4. Ann and Ben lead 4 to 3.',
        card: card('highlow', [[4, 4, 4, 5, 4], [5, 7, 5, 6, 5], [5, 5, 3, 5, 5], [6, 5, 4, 6, 5]]),
      },
    ],
  },
  vegas: {
    idea: 'Two against two. Each pair’s two scores are written side by side to make one number, and the lower number wins.',
    scoring: [
      'Put each side’s two scores together, the lower one first: a 4 and a 5 make 45.',
      'If either score is 10 or more, the higher one goes first: a 4 and a 10 make 104.',
      'The side with the lower number wins the difference in points: 45 against 57 is 12 points.',
      'The same number on both sides gives no points.',
      'The side with the most points wins.',
    ],
    shots: off('Shots come off before the number is made, so a net 4 is written as 4.'),
    know: [
      'Points can swing a long way. One bad hole can be worth dozens.',
      'A net score below 1 counts as 1.',
      'All four scores are needed on every hole.',
      PICK_UP,
    ],
    tips: ['The lower score leads the number, so one good score on each hole protects your side.'],
    examples: [
      {
        title: 'Three holes',
        text: '45 beats 57 by 12 points. Then 35 beats 46 by 11. On hole 3 both sides make 34. Ann and Ben lead by 1 point.',
        card: card('vegas', [[4, 6, 3], [5, 4, 4], [5, 3, 4], [7, 5, 3]]),
      },
      {
        title: 'A score of 10 or more',
        text: 'Ben takes a 10 on hole 1, so his side’s number is 104, and Cat and Dan win 48 points. Then Dan takes 11, the number is 114, and Ann and Ben win 69.',
        card: card('vegas', [[4, 4], [10, 5], [5, 4], [6, 11]]),
      },
    ],
  },
  wolf: {
    idea: 'One player on each hole is the wolf. The wolf chooses whether to take a partner or take everybody on.',
    scoring: [
      'The wolf changes every hole, in the order of the card: player 1 on the first hole, player 2 on the next, and round again.',
      'On the last two holes the wolf is whoever is last on points at that moment. If players are level in last place, it is the one whose turn would come first.',
      'Before anyone tees off, the wolf can go blind: alone against everybody, and tee off first.',
      'If not, the others tee off, and the wolf picks a partner or says “alone”.',
      'The lower score on each side counts.',
      'Give the points from the table. A tie gives nobody points.',
      'The most points wins.',
    ],
    points: { head: ['What happens', 'Points'], rows: [['Wolf and partner win', '2 each'], ['The others win against the pair', '3 each'], ['Wolf alone wins', '4 to the wolf'], ['Wolf alone loses', '1 to each of the others'], ['Blind wolf wins', '8 to the wolf'], ['Blind wolf loses', '2 to each of the others']] },
    shots: off('Shots come off before the two sides are compared.'),
    know: [
      'Mark the wolf’s pick on every hole. The game waits at a hole with no pick.',
      'With three players the wolf and partner play against one.',
      'The wolf tees off last, to see the other shots first. If your group plays it the other way, choose “First” when you set up the game. A blind wolf always tees off first.',
      'If a score before the last two holes is corrected, the wolf there can change, and the game may ask for the pick again.',
      PICK_UP,
    ],
    tips: ['Going alone is worth double. Do it when your tee shot is good or theirs are in trouble.', 'Going blind is worth double again. Keep it for a hole you like, or when you are far behind.'],
    examples: [
      {
        title: 'With a partner',
        text: 'Ann picks Cat and they win: 2 points each. Ben picks Dan and they lose: Ann and Cat get 3 each. Hole 3 is tied.',
        card: card('wolf', [[4, 4, 3], [5, 5, 3], [5, 5, 4], [5, 5, 4]], { marks: ['2', '3', '0'] }),
      },
      {
        title: 'The wolf alone',
        text: 'Ann goes alone and wins 4 points. Ben goes alone and loses, so the other three get 1 each. Cat goes alone and ties.',
        card: card('wolf', [[3, 5, 3], [4, 5, 4], [5, 4, 3], [4, 6, 4]], { marks: ['x', 'x', 'x'] }),
      },
      {
        title: 'The blind wolf',
        text: 'Ann goes blind and wins 8 points. Ben goes blind and loses, so the other three get 2 each.',
        card: card('wolf', [[3, 5], [4, 5], [5, 4], [4, 6]], { marks: ['xx', 'xx'] }),
      },
    ],
  },
  nines: {
    idea: 'A game for three. Every hole shares nine points between you: the better you do, the bigger your share.',
    scoring: [
      'Rank the three scores on the hole.',
      'Share out 9 points as the table shows.',
      'Add up the points. The most points wins.',
    ],
    points: { head: ['Scores on the hole', 'Points'], rows: [['All different', '5, 3 and 1'], ['Two tie for best', '4, 4 and 1'], ['Two tie for worst', '5, 2 and 2'], ['All three tie', '3, 3 and 3']] },
    shots: off('Shots come off before the scores are ranked.'),
    know: ['It needs exactly three players.', 'Every hole is worth 9 points, so all the points add up to 9 times the holes played.', PICK_UP],
    tips: ['Beating just one player is worth something on every hole.'],
    examples: [
      {
        title: 'Every kind of tie',
        text: 'All different, then a tie for best, a tie for worst and a three-way tie. Ann has 17 points, Ben 12 and Cat 7.',
        card: card('nines', [[4, 4, 3, 5], [5, 4, 4, 5], [6, 5, 4, 5]]),
      },
      {
        title: 'With handicap shots',
        text: 'Shots of 10, 16 and 13 become 0, 6 and 3. On hole 2 the shots for Ben and Cat make a three-way tie.',
        card: card('nines', [[4, 4, 3, 5], [4, 5, 4, 6], [5, 5, 5, 7]], { shots: [10, 16, 13] }),
      },
    ],
  },
  bingo: {
    idea: 'Three little prizes on every hole. A high score can still win points.',
    scoring: [
      'Bingo: 1 point to the first ball on the green.',
      'Bango: 1 point to the ball nearest the pin once every ball is on the green.',
      'Bongo: 1 point to the first ball in the hole.',
      'The most points wins.',
    ],
    shots: 'There are none. Your score has no effect on the points, so neither does your handicap.',
    know: [
      'Mark all three points on every hole. The game waits at a hole with one missing.',
      'One player can take all three.',
      'Everybody still needs a score on the hole, both for the round and for the hole to count in the game.',
      PICK_UP,
    ],
    tips: ['Play in turn, furthest from the hole first. It keeps the race for the green and the cup fair.'],
    examples: [
      {
        title: 'Four holes',
        text: 'Ben takes all three points on hole 3. After four holes he has 6 points, and Ann and Cat have 3 each.',
        card: card('bingo', [[4, 5, 4, 5], [5, 4, 3, 6], [6, 4, 4, 5]], { marks: ['010', '212', '111', '201'] }),
      },
    ],
  },
  rabbit: {
    idea: 'There is one rabbit. Catch it by winning a hole, and still be holding it when it counts.',
    scoring: [
      'Win a hole alone and you take the rabbit, from whoever has it.',
      'A shared best score changes nothing: the rabbit stays where it is.',
      'Whoever holds it after hole 9 gets 1 point.',
      'Whoever holds it after hole 18 gets 1 point.',
      'The most points wins.',
    ],
    shots: off('Shots come off before the hole is won.'),
    know: [
      'The rabbit does not go back after hole 9. Its holder keeps it into the back nine.',
      'On 9 holes there is only one point.',
      'If nobody has won a hole alone by hole 9, nobody gets that point.',
      PICK_UP,
    ],
    tips: ['Holes 9 and 18 matter most. Leading in between is worth nothing.'],
    examples: [
      {
        title: 'A full round',
        text: 'Ben holds the rabbit after 9 and gets a point. Ann takes it on hole 12, but Cat takes it from her on hole 18 and gets the other point.',
        card: card('rabbit', level(3, { 2: 2, 5: 1, 12: 0, 18: 2 })),
        show: [1, 4, 8, 11, 17], rest: 'tied',
      },
    ],
  },
  par: {
    idea: 'You play against the course itself. Each hole is won, halved or lost against par.',
    scoring: [
      'Take off any handicap shot to get your net score.',
      'Under par is +1, par is 0, and over par is −1.',
      'Add them up. The highest total wins.',
    ],
    points: { head: ['Net score', 'Counts as'], rows: [['Under par', '+1'], ['Par', '0'], ['Over par', '−1']] },
    shots: own('A shot can turn a lost hole into a halved one.'),
    know: [
      'You need the par of every hole.',
      'It can be played on your own. Handi then says how many you are up or down on par.',
      'How far over or under makes no difference: a birdie and an eagle are both +1.',
      PICK_UP,
    ],
    tips: ['Once a hole is lost it cannot get worse, so try the bold shot.'],
    examples: [
      {
        title: 'Six holes with shots',
        text: 'Ann has 10 shots and Ben 16. Ann beats par on holes 1 and 2 and halves the rest: +2. Ben loses holes 3, 4 and 5: −3.',
        card: card('par', [[4, 4, 3, 6, 4, 5], [5, 5, 4, 7, 6, 5]], { shots: [10, 16] }),
      },
    ],
  },
};

/* ------------------------------------------------------------ the overview */

export const INTRO = [
  'A game is something your group plays on top of an ordinary live round. It never changes anybody’s strokes, rounds or handicap.',
  'To start one, tap Change under Game when you start a live round. During a round, open Scorecard and choose a game there.',
];

export const BASICS = [
  {
    title: 'Handicap shots and stroke index',
    text: [
      'Shots are extra strokes that even out players of different standards. Handi works them out from each handicap and tee, and you can change them when you set up the game. Everybody on the card can see them.',
      'Every hole has a stroke index from 1 (hardest) to 18 (easiest). With 6 shots you get one on the holes with stroke index 1 to 6. With more than 18, you get one on every hole and a second one from stroke index 1 up.',
      'The shots are always the number for 18 holes. On nine holes you get the ones that fall on those nine. A player with less than 0 gives shots back, starting at stroke index 18.',
    ],
  },
  {
    title: 'Net and gross',
    text: ['Gross is the strokes you took. Net is the gross score minus your shots on that hole. With shots switched off, the two are the same.', 'In the examples a dot marks a shot, with the net score underneath.'],
  },
  {
    title: 'Your own points',
    text: ['In a game of points, tap Customise points before you start to choose what each result is worth. Everybody on the card sees what you changed. You can still change it during the round, under Change game on the scorecard: every hole is then worked out again.'],
  },
  {
    title: 'Pairs',
    text: ['A pair is a side of two. When a game is played in pairs, you can tap a player to move them to the other side. In sixes the order of the card sets the partners.'],
  },
  {
    title: 'Picking up',
    text: [PICK_UP, 'The game is worked out hole by hole from the first hole. If something is missing, Handi stops there and tells you which hole and what.'],
  },
  {
    title: 'Who tees off first',
    text: ['In matchplay, Nassau and sixes, whoever won the last hole. In the other games, the fewest strokes on the last hole, before shots. A tie keeps the order of the tee before. On the first tee you decide. In wolf, the wolf goes last, unless you chose first. In a scramble the team chooses.'],
  },
];
