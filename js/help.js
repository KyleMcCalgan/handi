// What each "i" circle says. `state` is { settings, method } so the text can follow the player's choices.

import { STATS } from './stats/index.js?v=20261229-5';

const value = (s) => (s.settings.useCourseRatings ? 'differential' : 'score over par');

const HELP = {
  handicap: (s) => ({
    title: 'Estimated handicap',
    text:
      `The average of your best ${value(s)} values from your latest qualifying rounds.\n\n${s.method}\n\n` +
      'It is an estimate, not an official Handicap Index: daily playing conditions are not included, and very high holes are only limited in rounds with hole scores.',
  }),
  mode: () => ({
    title: 'Over par or Rating + slope',
    text:
      'Over par compares your gross score with the par of the course.\n\n' +
      'Rating + slope adjusts for how hard the tees are: (gross score − Course Rating) × 113 ÷ Slope Rating.\n\n' +
      'For example, a 90 on a par 72 is +18 over par. On tees rated 72.0 with a slope of 120 it is a differential of 17.0.\n\n' +
      'Both limit very high holes first, if the round has hole scores.',
  }),
  target: (s) => ({
    title: 'What do I need to shoot?',
    text:
      'Set a handicap to reach, and see the score that gets you there at each course: that score or better. It starts on your goal, if you have one, or half a stroke lower.\n\n' +
      'One round only moves a handicap so far, so a bigger drop is easier over the next 3 or 5 rounds, each that good. Old scores that drop out on the way are allowed for.\n\n' +
      `The courses are the three you played most in your last 20 rounds, on the tees you played last${s.settings.useCourseRatings ? '. Harder tees allow a higher score' : ''}. Another course adds any course in the library.`,
  }),
  form: (s) => ({
    title: 'Recent form',
    text:
      `The ${value(s)} of your last five qualifying rounds, oldest first. The line in the middle is the handicap you held going into each round: a green bar below it is a round that beat your handicap.\n\n` +
      'Most rounds land above the line, because your handicap is built from your best ones. The words underneath compare these five with the rounds before them.',
  }),
  low: () => ({
    title: 'Your low',
    text: 'The lowest your estimate has been after a qualifying round, and how far you are from it now. Tap the card for your handicap history.',
  }),
  drop: () => ({
    title: 'Next to drop off',
    text: 'The counted score that leaves first, and how many more qualifying rounds until it does. When it goes, your next best score takes its place. Tap the card to see them all.',
  }),
  trend: () => ({
    title: 'Handicap trend',
    text: 'Your estimate as it stood after each qualifying round. Tap or click the line to read a point. A dashed line shows your goal, if you have set one.',
  }),
  counted: () => ({
    title: 'Scores that count',
    text: 'The scores your estimate is built from, and how many more qualifying rounds until each one is too old to count.\n\nRounds that do not qualify never push a score out.',
  }),
  next: () => ({
    title: 'Next best scores',
    text: 'Recent scores that are not counted yet, best first. One moves up when a counted score drops out, unless a newer round is better.',
  }),
  estimator: () => ({
    title: 'What if I shoot…?',
    text: 'A preview of your estimate after one more qualifying round. Nothing is saved until you add a round.',
  }),
  scoreHistory: (s) => ({
    title: 'Score history',
    text: `Each qualifying round's ${value(s)}, oldest first. Choose 5, 10 or 20 to see a rolling average instead: a falling line means you are improving.`,
  }),
  summary: () => ({
    title: 'Scoring summary',
    text: 'Across your qualifying rounds. Consistency is the typical swing between rounds, so lower is steadier.\n\nQualifying rounds are the 18-hole rounds you marked to count. In Rating + slope mode, one with no rating cannot be scored.',
  }),
  distribution: () => ({
    title: 'Score distribution',
    text: 'How often your qualifying rounds land in each range of strokes over par. Select a bar to see those rounds.',
  }),
  shots: () => ({
    title: 'Putts, fairways and greens',
    text:
      'From the rounds where you recorded them. A hole you left empty is left out, never counted as zero, and each number says what it is based on.\n\n' +
      'Putts a round uses only rounds with putts on all 18 holes. A green in regulation is reached in par minus two or better, worked out from the score and the putts, so it needs both.\n\n' +
      'The chart leaves out rounds with fewer than 7 fairways or 9 greens recorded. 9-hole rounds have no hole detail.',
  }),
  lostBalls: () => ({
    title: 'Balls lost',
    text:
      'From every round where you counted them, qualifying or not. A round you left empty is not counted as zero, so enter 0 for a round without a lost ball.\n\n' +
      'The average, the rounds without losing one and the chart use 18-hole rounds. Which holes take your balls, your longest run and what a lost ball costs need them counted hole by hole.',
  }),
  holes: () => ({
    title: 'Hole by hole',
    text:
      'Your average against par on each hole number, over your last rounds or at one course. Hole 1 is compared with hole 1 of every round, so different courses can be mixed.\n\n' +
      'Green holes are better than your usual hole and gold ones worse. Tap two to compare them, and see which course each score came from.\n\n' +
      'Only 18-hole rounds with every hole filled in take part.',
  }),
  holeFacts: () => ({
    title: 'What stands out',
    text: 'From the same rounds as above. Your hardest and easiest holes are single holes at one course, played at least twice. By par needs the course to have a scorecard.',
  }),
  versus: () => ({
    title: 'Head to head',
    text:
      'From the finished scorecards you and a friend were both on. Friends count by their account, so a name that was only typed on a card does not count until they join it.\n\n' +
      'Strokes are gross: every stroke, with no handicap taken off. The lower score wins, when you both have a full 18 or the same full nine. The average uses rounds of 18, or nines while there are no others. With shots takes off the handicap shots of a game that was played with them.\n\n' +
      'Holes compares your gross scores on every hole you both have a score on. Games counts finished games: whoever stands higher in the game wins, also among three or four players, and equal is halved. When you were on the same side it counts under As partners.',
    }),
  games: () => ({
    title: 'Your games',
    text:
      'Every game on a finished scorecard that you played on, also when somebody else scored it. A game with a hole missing does not count.\n\n' +
      'You win when you, or your side, are in front alone. An even share is what you would win if everybody in your games won as often: one in four with four players, one in two in pairs.\n\n' +
      'Other players go by the name on the scorecard, because most of them never link an account. Two people with the same name count as one, and one person under two names as two.\n\n' +
      'Nobody is named the best or the toughest before three games, or when two are level.',
  }),
  gamesWolf: () => ({
    title: 'Wolf',
    text:
      'A hole is won as the wolf when the wolf, or the wolf and partner, have the lower score. A tied hole is not won.\n\n' +
      'You have a chance to be picked on every hole where somebody else is the wolf and takes a partner. With four players an even share is one in three of those.\n\n' +
      'Points are only added up over rounds played for the same points. If your group changed them, the points most of your rounds were played for are used. Everything else counts every round.',
  }),
  gamesSkins: () => ({
    title: 'Skins',
    text:
      'Your part of all the skins that were won in your rounds, so skins left over after the last hole are not in it. Skins a round uses rounds of 18, or of nine while there are no others.\n\n' +
      'A carried pot is a hole won with skins from tied holes before it. Your best holes are single holes at one course that you won more than once.',
  }),
  gamesMatch: () => ({
    title: 'Matchplay',
    text:
      'Holes count until the match was decided. A comeback is a match you won after being behind at any point.\n\n' +
      'Nassau and sixes are also made of matches, but they have their own rules and only count under Overview.',
  }),
  gamesBoard: () => ({
    title: 'The whole group',
    text:
      'Everybody who was in these games with you, best first. Only games you played in are known here, so the others may have played more.\n\n' +
      'A place in the order takes three games, or enough holes. Until then somebody is listed below it.',
  }),
  pace: () => ({
    title: 'How long a round takes',
    text:
      'The time runs from making the scorecard to the first score on the last hole, so the wait on the first tee is in it. Only rounds scored live have one, and only if they took 5 to 40 minutes a hole.\n\n' +
      '9 and 18 holes are never mixed. Your last five rounds are held against the ones before once there are at least two of those.',
  }),
  paceParts: () => ({
    title: 'Every three holes',
    text:
      'How long holes 1 to 3 took, 4 to 6 and so on, from the first score anybody put in on the last of the three. Put in each score as you finish the hole: a part that ends with a hole filled in later has no time, and is left out.\n\n' +
      'Holes 1–3 count from making the scorecard, with the wait on the first tee. If you begin on another hole, the three you begin in are left out for that reason. A stop at the halfway house is in holes 10–12.\n\n' +
      'Green parts are quicker than your usual three holes and gold ones slower. A part is named only after two rounds.',
  }),
  paceCourses: () => ({
    title: 'Time by course',
    text: 'Your average time at each course, over the rounds that have one. Tap a course to see only its rounds, and which of its holes take the time.',
  }),
  paceGroup: () => ({
    title: 'By group size',
    text: 'By how many players were on the scorecard, whoever else you played with. Two sizes are compared once each has two rounds. Your courses differ in length, so the comparison says most at one course.',
  }),
  history: () => ({
    title: 'Handicap history',
    text: 'Your estimate now, the lowest and highest it has been, and each round that set a new personal best.',
  }),
  beat: () => ({
    title: 'Against your handicap',
    text: 'How often a round beat the estimate you held going into it, and your runs of doing so.',
  }),
  byCourse: (s) => ({
    title: 'By course',
    text: `Your average and best ${value(s)} at each course. Open a course to see each tee set on its own, or for your stats there.\n\n9-hole rounds are counted in the number of rounds but not in the averages.`,
  }),
  when: (s) => ({
    title: 'When you play',
    text: `Average ${value(s)} by day of the week or month of the year, and how often you have played over the last twelve months.`,
  }),
  prince: () => ({
    title: 'Prince of Wales score',
    text:
      'Your best score on each hole, taken from several rounds and added up: the round you would have played if every best hole had come together.\n\n' +
      'Holes are compared as strokes against par, so it does not matter what each hole\'s par is, and rounds from different courses can be mixed.\n\n' +
      'It starts with your latest four rounds. Choose how many rounds, the latest rounds at one course, or tick any rounds you like. Only 18-hole rounds with every hole filled in take part; add the holes when you add or edit a round.',
  }),
  whatToHit: () => ({
    title: 'What do I hit?',
    text:
      'The club and swing in your book that carries closest to the distance, with the next closest below it.\n\n' +
      'Wind and height use rules of thumb. Into the wind adds about 6% for every 10 km/h, and a wind behind you takes off half as much. An uphill target plays longer by its height, a downhill one shorter.\n\n' +
      'It matches on carry, and does not know about the lie or the temperature.',
  }),
  yardages: () => ({
    title: 'My clubs',
    text:
      'How far the ball carries in the air with each club, at half, three-quarter and full swing. Use your normal shot, not your best one.\n\n' +
      'Total is where a full swing stops after the roll. Not sure of a number? Calculate carry averages a few shots, leaving out mishits, and saves only the answer.\n\n' +
      'Clubs are listed longest first. You can add each club’s loft in degrees and a note for anything worth remembering.',
  }),
  gaps: () => ({
    title: 'Gaps between clubs',
    text:
      'The step from each full swing to the next club down. A big gap (more than 20 m, about 22 yd) is a distance you may have to manufacture a shot for.\n\n' +
      'Two clubs less than 5 m apart do nearly the same job, so one of them could make room for another.',
  }),
  library: () => ({
    title: 'Course library',
    text:
      'The courses you play, and a shared library of courses golfers have added. Every tee set has its own rating and slope for men and women.\n\n' +
      'Handi official values come from the app’s admin or a trusted course adder. Community values come from other golfers. AI found values were read from published lists and are waiting to be checked.',
  }),
  courseHandicap: () => ({
    title: 'Course handicap',
    text:
      'Roughly how many shots you get on these tees: your estimate × slope ÷ 113 + (course rating − par).\n\n' +
      'Based on the app’s estimate, so it is a guide rather than an official course handicap.',
  }),
  friends: () => ({
    title: 'What friends see',
    text:
      'Your handicap and its trend, every round with its course, tees, score and rating, the courses you play, your badges with how often you earned each, and your Handi Golf statistics. You see the same of theirs.\n\n' +
      'While you play a live round they also see the course, holes played, your score against par and your last three holes, unless you turn that off below.\n\n' +
      'They do not see your notes, hole scores, putts, fairways, yardage book, email address, or a rating you kept for yourself. Your badges give away a little about hole scores, the joke ones too.',
  }),
  badges: () => ({
    title: 'Badges',
    text:
      'Worked out from your rounds, so past rounds count, and correcting or deleting a round corrects them. The grades are Common, Rare, Epic and Legendary. A number such as ×3 is how often you earned the grade shown, and the ring fills up to 5, 10, 25, 50 and 100.\n\n' +
      'Friends see all of yours with their counts, and up to three you pick beside your name. Tap a badge to swipe through its grades and see what each takes, or to pick it.',
  }),
};

// games with stats in a file of their own bring their text along
for (const [type, { help }] of Object.entries(STATS)) HELP[`games-${type}`] = () => help;

export function helpFor(key, state) {
  return HELP[key] ? HELP[key](state) : null;
}
