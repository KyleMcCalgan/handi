// The badges: their names, groups and grades, and the small helpers everything about badges shares. Pure, no imports.
// The rules that give them are in js/badges.js, the pictures in js/badge-art.js. The plan is docs/badges-plan.md and the
// exact conditions are in docs/badges-contract.md.
//
// A grade is a number: 1 Common, 2 Rare, 3 Epic, 4 Legendary. 0 is a badge that is not earned yet.
// Counts are [common, rare, epic, legendary]: how many times each grade was earned.

export const GRADES = ['', 'Common', 'Rare', 'Epic', 'Legendary'];

export const GROUPS = [
  ['scoring', 'Scoring'],
  ['holes', 'Holes'],
  ['greens', 'Greens, putts and fairways'],
  ['fun', 'Just for fun'],
  ['handi', 'The Handi badges'],
];

const NEEDS = { H: 'a score on every hole', P: 'the course’s pars', U: 'putts on all 18 holes', F: 'fairways', L: 'balls lost', T: 'all 18 holes scored live' };

/** What a round must have for this badge, in words, or ''. */
export const needsText = ({ needs }) => {
  const list = [...needs].map((k) => NEEDS[k]);
  return list.length ? `Needs ${list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]}.` : '';
};

/**
 * One badge: id, name, group, line (what it is for), needs (letters of NEEDS), each (every one in a round counts), and for
 * each grade, null where there is no such grade:
 *   at      the number it takes, or true where there is only one way
 *   takes   the same in words: '6 greens in regulation'
 *   short   the same in a few characters, for beside a count: '6+'
 */
const badge = (group, id, name, needs, line, at, takes, short = (n) => `${n}+`, more = {}) => ({
  id, name, group, line, needs, each: false, ...more,
  at,
  takes: at.map((n, i) => (n === null ? null : takes(n, i))),
  short: at.map((n) => (n === null ? null : n === true ? '' : short(n))),
});
const only = (grade) => [1, 2, 3, 4].map((g) => (g === grade ? true : null));
const EACH = { each: true };
const plain = (n) => String(n);

export const BADGES = [
  badge('scoring', 'barrier', 'Barrier Breaker', '', 'A low score on a course of par 68 or more', [100, 90, 80, 70], (n) => `A round under ${n}`, (n) => `Under ${n}`),
  badge('scoring', 'under', 'Under My Handicap', '', 'Better than the handicap you started the round with', [1, 3, 5, 8], (n) => `Beat your handicap by ${n} or more`),
  badge('scoring', 'club', 'Handicap Club', '', 'Your handicap comes down to a new level', [24, 18, 12, 5], (n) => `Come down to ${n} or lower`, plain),
  badge('scoring', 'newlow', 'New Low', '', 'Your lowest handicap so far', only(2), () => 'A handicap lower than ever before'),
  badge('scoring', 'best', 'Personal Best', '', 'Your best round against par', only(2), () => 'Beat every earlier round, once you have 5'),
  badge('scoring', 'coursebest', 'Course Best', '', 'Your best round from those tees', only(1), () => 'Beat every earlier round from the same tees, once you have 2'),
  badge('scoring', 'ontheup', 'On the Up', '', 'Each round better than the one before', [null, 3, 4, 5], (n) => `${n} rounds in a row, each better than the last`, plain),
  badge('scoring', 'red', 'Red Numbers', '', 'A round under par', only(4), () => 'Finish a round under par'),

  badge('holes', 'birdie', 'Birdie', 'H', 'One under par on a hole', only(1), () => 'A birdie. Every one counts', undefined, EACH),
  badge('holes', 'eagle', 'Eagle', 'H', 'Two under par on a hole', only(3), () => 'An eagle. Every one counts', undefined, EACH),
  badge('holes', 'albatross', 'Albatross', 'H', 'Three under par on a hole', only(4), () => 'An albatross. Every one counts', undefined, EACH),
  badge('holes', 'ace', 'Ace', 'HP', 'A hole in one', only(4), () => 'A hole in one. Every one counts', undefined, EACH),
  badge('holes', 'haul', 'Birdie Haul', 'H', 'Birdies or better in one round', [2, 3, 4, 6], (n) => `${n} birdies or better in one round`),
  badge('holes', 'streak', 'Hot Streak', 'H', 'Birdies or better in a row', [null, 2, 3, 4], (n) => `${n} birdies or better in a row`),
  badge('holes', 'set', 'Birdie Set', 'HP', 'A birdie on every kind of hole', only(3), () => 'A birdie or better on a par 3, a par 4 and a par 5 in one round'),
  badge('holes', 'pars', 'Par Collector', 'H', 'Pars or better in one round', [5, 9, 13, 16], (n) => `${n} pars or better in one round`),
  badge('holes', 'train', 'Par Train', 'H', 'Pars or better in a row', [3, 5, 7, 10], (n) => `${n} pars or better in a row`),
  badge('holes', 'clean', 'Clean Card', 'H', 'No bad holes', [2, 1, null, 0], (n) => `Nothing worse than a ${['par', 'bogey', 'double bogey'][n]}`, (n) => ['par', 'bogey', 'double'][n]),
  badge('holes', 'bounce', 'Bounce Back', 'H', 'A birdie or better straight after a bad hole', [1, 2, 3, null], (n) => `A birdie or better straight after a ${['', 'bogey', 'double bogey', 'triple bogey or worse'][n]}. Every one counts`, (n) => ['', 'bogey', 'double', 'triple+'][n], EACH),
  badge('holes', 'start', 'Flying Start', 'H', 'Pars or better from the first hole on', [3, 6, 9, null], (n) => `Par or better on the first ${n} holes`, plain),
  badge('holes', 'finish', 'Strong Finish', 'H', 'Pars or better to the last hole', [3, 6, 9, null], (n) => `Par or better on the last ${n} holes`, plain),
  badge('holes', 'wind', 'Second Wind', 'H', 'A back nine better than the front', [3, 6, 9, null], (n) => `The back nine ${n} or more better than the front, against par`),
  badge('holes', 'short', 'Short Game', 'HP', 'Pars or better on the par 3s', [2, 3, 4, null], (n) => (n === 4 ? 'Par or better on every par 3, with at least 4 of them' : `Par or better on ${n} par 3s`), (n) => (n === 4 ? 'all' : `${n}+`)),
  badge('holes', 'big', 'Big Hitter', 'HP', 'Birdies or better on the par 5s', [null, 1, 2, 3], (n) => `A birdie or better on ${n === 1 ? 'a par 5' : `${n} par 5s`}`),

  badge('greens', 'greens', 'Greens', 'HU', 'Greens in regulation', [3, 6, 9, 12], (n) => `${n} greens in regulation`),
  badge('greens', 'scrambler', 'Scrambler', 'HU', 'Par or better after missing the green', [2, 4, 6, 8], (n) => `Par or better on ${n} holes where you missed the green`),
  badge('greens', 'fairway', 'Fairway Finder', 'PF', 'Fairways hit', [4, 7, 10, 12], (n) => `${n} fairways hit`),
  badge('greens', 'putter', 'Hot Putter', 'U', 'Holes with one putt or none', [3, 5, 7, 10], (n) => `One putt or none on ${n} holes`),
  badge('greens', 'silky', 'Silky Putter', 'U', 'Few putts in a round', [36, 33, 30, 27], (n) => `${n} putts or fewer in the round`, (n) => `≤${n}`),
  badge('greens', 'nothree', 'No Three-Putts', 'U', 'Never three putts on a green', [9, 18, null, null], (n) => (n === 9 ? 'No three-putts on the front or the back nine' : 'No three-putts on all 18 holes'), plain),
  badge('greens', 'chipin', 'Chip-In', 'HU', 'In the hole without a putt', only(2), () => 'A hole without a putt that is not a hole in one. Every one counts', undefined, EACH),
  badge('greens', 'ball', 'Same Ball', 'L', 'Rounds without a lost ball', [1, 2, 3, 5], (n) => (n === 1 ? 'A round without a lost ball' : `${n} rounds in a row without a lost ball`), plain),

  badge('fun', 'snowman', 'Snowman', 'HP', 'An 8 on a hole', [1, 2, 3, null], (n) => (n === 1 ? 'An 8 on a hole' : `${n === 2 ? 'Two' : 'Three'} 8s in one round`)),
  badge('fun', 'donor', 'Ball Donor', 'L', 'Balls given to the course', [5, 8, 12, null], (n) => `${n} balls lost in one round`),
  badge('fun', 'threeputt', 'Three-Putt Club', 'U', 'Holes with three putts or more', [3, 5, 7, null], (n) => `Three putts or more on ${n} holes`),
  badge('fun', 'bogeys', 'Bogey Train', 'H', 'Bogeys in a row, no more and no less', [4, 6, 9, null], (n) => `${n} bogeys in a row`),
  badge('fun', 'coaster', 'Rollercoaster', 'H', 'The best and the worst in one round', only(1), () => 'A birdie or better and a triple bogey or worse in one round'),
  badge('fun', 'mirror', 'Mirror Image', 'HP', 'Two nines the same', only(1), () => 'The same score on both nines'),
  badge('fun', 'again', 'Same Again', '', 'Two rounds the same', only(1), () => 'The same score as your last round'),

  badge('handi', 'keeper', 'Scorekeeper', '', 'You kept the score for others', [1, 2, 3, null], (n) => `Score a finished card for ${n === 1 ? '1 other player' : `${n} other players`}`),
  badge('handi', 'company', 'Good Company', '', 'Others on the card who have Handi too', [1, 2, 3, null], (n) => `${n === 1 ? '1 other player' : `${n} other players`} on the card with their own Handi`),
  badge('handi', 'detail', 'Every Detail', '', 'Everything written down', only(1), () => 'Putts, fairways and balls lost on every hole of an 18-hole round'),
  badge('handi', 'pace', 'Pace Setter', 'T', 'A quick round of 18 holes, from making the card to the last score', [270, 240, 210, 180], (n) => `18 holes in under ${n / 60 === Math.floor(n / 60) ? n / 60 : `${Math.floor(n / 60)}½`} hours`, (n) => `Under ${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`),
  badge('handi', 'game', 'Game On', '', 'A game finished', only(1), () => 'Finish any game but a scramble'),
  badge('handi', 'bragging', 'Bragging Rights', '', 'Games won', [null, 1, 3, 5], (n) => (n === 1 ? 'Win a game' : `Win ${n} games in a row`), plain),
  badge('handi', 'collector', 'Games Collector', '', 'Different games played', [null, 5, 10, 14], (n) => (n === 14 ? 'Finish all 14 games other than scramble' : `Finish ${n} different games`), plain),
  badge('handi', 'explorer', 'Explorer', '', 'Every new course', [1, 10, 25, 50], (n) => (n === 1 ? 'Play a new course' : `A new course, once you have played ${n}`)),
  badge('handi', 'home', 'Home Turf', '', 'Rounds at one course', [10, 25, 50, 100], (n) => `${n} rounds at one course`, plain),
  badge('handi', 'regular', 'Clubhouse Regular', '', 'Rounds in Handi', [10, 25, 50, 100], (n) => `Every ${n} rounds`, plain),
  badge('handi', 'trot', 'On the Trot', '', 'Weeks in a row with a round', [4, 8, 12, 26], (n) => `A round in ${n} weeks in a row`, plain),
  badge('handi', 'bug', 'Golf Bug', '', 'Rounds in one month', [4, 6, 8, 12], (n) => `${n} rounds in one month`),
  badge('handi', 'weekender', 'Weekender', '', 'A whole weekend of golf', only(1), () => 'A round on the Saturday and the Sunday of one weekend'),
  badge('handi', 'double', 'Double Header', '', 'Twice in one day', only(2), () => 'Two rounds in one day'),
  badge('handi', 'opener', 'Season Opener', '', 'The first of the year', only(1), () => 'Your first round of the year'),
  badge('handi', 'festive', 'Festive Golfer', '', 'Golf in the holidays', only(2), () => 'A round from 24 December to 1 January, once a winter'),
  badge('handi', 'months', 'Twelve Months', '', 'All year round', only(3), () => 'A round in every month of one year'),
  badge('handi', 'full', 'Full Handi', '', 'Everything Handi can do, in one round', only(4), () => 'Four players, every detail on all 18 holes, and you win the game'),
];

const AT = new Map(BADGES.map((b, i) => [b.id, i]));
export const badgeOf = (id) => BADGES[AT.get(id)] || null;
/** The place in the plan's order, for sorting. */
export const orderOf = (id) => AT.get(id) ?? BADGES.length;

/* --------------------------------------------------------------- counts */

/** The highest grade ever earned, which is the one the badge wears, or 0. */
export const topGrade = (counts) => (counts ? counts.findLastIndex((n) => n > 0) + 1 : 0);
/** How many times that grade was earned: the number on the plate. */
export const topCount = (counts) => counts?.[topGrade(counts) - 1] || 0;

/** The next round number after `n`, which the ring fills up to: 5, 10, 25, 50, 100, then every 100. */
export const nextRing = (n) => [5, 10, 25, 50, 100].find((x) => x > n) ?? (Math.floor(n / 100) + 1) * 100;
/** Is `n` a full ring? */
export const isRing = (n) => [5, 10, 25, 50].includes(n) || (n > 0 && n % 100 === 0);
/** How full the ring is, from 0 to 1. Right on a round number it is full. */
export const ringPart = (n) => (isRing(n) ? 1 : n / nextRing(n));
/** The look of the number plate: '' | 'silver' | 'gold' | 'black'. */
export const plateOf = (n) => (n >= 100 ? 'black' : n >= 50 ? 'gold' : n >= 10 ? 'silver' : '');

const timesText = (n) => (n === 1 ? 'once' : `${n} times`);
/** How a badge is read out: 'Greens, Epic, 3 times', 'Greens, not earned yet'. */
export const spokenBadge = (id, grade, count = 0) => {
  const name = badgeOf(id)?.name || '';
  if (!grade) return `${name}, not earned yet`;
  return `${name}, ${GRADES[grade]}${count ? `, ${timesText(count)}` : ''}`;
};

/* -------------------------------------------------------- what friends get */

export const MAX_PINS = 3;

/** { greens: [24, 11, 3, 0] } as the text friends read: 'greens 24 11 3 0,birdie 12 0 0 0'. Only earned badges, in order. */
export const encodeCounts = (all) =>
  BADGES.filter((b) => topGrade(all[b.id]))
    .map((b) => [b.id, ...all[b.id].map((n) => Math.min(99999, n))].join(' '))
    .join(',');

/** The other way. It comes from another phone, perhaps a newer version: anything unknown or wrong is left out. */
export function decodeCounts(text) {
  const out = {};
  for (const part of String(text ?? '').split(',')) {
    const [id, ...rest] = part.split(' ');
    const counts = rest.map(Number);
    if (AT.has(id) && counts.length === 4 && rest.every((x) => /^\d{1,5}$/.test(x)) && topGrade(counts)) out[id] = counts;
  }
  return out;
}

/** The pins that can be shown: known, earned, no doubles, at most three. */
export const cleanPins = (pins, all) => [...new Set(Array.isArray(pins) ? pins : [])].filter((id) => AT.has(id) && topGrade(all[id])).slice(0, MAX_PINS);

/** Badges by how hard they are: the highest grade first, then the one earned fewest times, then the plan's order. */
export const hardestFirst = (all) =>
  Object.keys(all)
    .filter((id) => AT.has(id) && topGrade(all[id]))
    .sort((a, b) => topGrade(all[b]) - topGrade(all[a]) || topCount(all[a]) - topCount(all[b]) || orderOf(a) - orderOf(b));

/** The three beside a name: the ones that were picked, or the hardest three until somebody picks. */
export const pinsToShow = (pins, all) => {
  const picked = cleanPins(pins, all);
  return picked.length ? picked : hardestFirst(all).slice(0, MAX_PINS);
};
