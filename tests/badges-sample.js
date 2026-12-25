// Sample data for building the badges against (docs/badges-contract.md). Also loads in a browser. Nobody real is in it.

export const PARS = [4, 5, 3, 4, 4, 5, 4, 3, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4]; // 72
export const PARS_OF = (r) => (r.courseId === 'oak-hill' ? PARS : null);
export const VENUE_OF = (r) => r.courseId;

const round = (id, date, h, more = {}) => ({
  id, date, course: 'Oak Hill', courseId: 'oak-hill', tee: 'White', teeId: 'white', holes: 18, par: 72,
  score: 72 + h.reduce((a, b) => a + b, 0), rating: 71.2, slope: 128, qualifying: true, holeScores: h, putts: null, fairways: null, scorecardId: '', played: null, ...more,
});
const C = 'centre';
const L = 'left';
const R = 'right';

export const ROUNDS = [
  round('r-1', '2026-10-03', [1, 2, 0, 1, 1, 3, 0, 1, 1, 2, 0, 1, 1, 0, 2, 1, 1, 0], { played: { mode: 'differential', value: 14.8 } }),
  round('r-2', '2026-10-10', [0, 1, 1, 0, -1, 3, 0, 1, 1, 0, 0, 1, 1, 0, 2, 1, 0, 0], {
    putts: [2, 2, 3, 2, 1, 3, 2, 2, 2, 2, 1, 2, 2, 2, 3, 2, 2, 1],
    fairways: [C, L, null, C, C, R, C, null, L, C, null, R, C, C, L, null, C, C],
    lost: [0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    played: { mode: 'differential', before: 15.2, after: 14.1, value: 9.9 },
  }),
  round('sc-3', '2026-12-19', [0, -1, 0, 0, 1, 0, 0, -1, 1, 0, 0, -2, 0, 1, 0, 0, 0, 0], {
    scorecardId: '3',
    putts: [2, 1, 2, 2, 2, 2, 2, 1, 2, 2, 2, 1, 2, 2, 1, 2, 2, 2],
    fairways: [C, C, null, C, C, R, C, null, L, C, null, C, C, C, L, null, C, C],
    lost: Array(18).fill(0),
    played: { mode: 'differential', before: 14.1, after: 12.0, value: -0.2, players: 4, scored: 3, handi: 2, game: 'match', won: true },
  }),
  { id: 'r-4', date: '2026-12-20', course: 'River Nine', courseId: 'river-nine', tee: 'Red', teeId: 'red', holes: 9, par: 35, score: 41, rating: null, slope: null, qualifying: false, holeScores: null, putts: null, fairways: null, lostTotal: 1, scorecardId: '', played: null },
];

const at = (i) => ({ id: ROUNDS[i].id, date: ROUNDS[i].date });
/** [id, counts, first round, last round] as evaluate() gives a badge. */
const earned = (id, counts, first, last, rounds) => {
  const grade = counts.findLastIndex((n) => n > 0) + 1;
  return [id, { counts, grade, count: counts[grade - 1], first: at(first), last: at(last), grades: counts.map((count) => (count ? { count, first: at(first), last: at(last) } : null)), rounds }];
};

const badges = new Map([
  earned('barrier', [38, 21, 1, 0], 0, 2, [{ ...at(2), grade: 3, n: 1 }, { ...at(1), grade: 2, n: 1 }]),
  earned('under', [9, 4, 2, 1], 1, 2, [{ ...at(2), grade: 4, n: 1 }, { ...at(1), grade: 3, n: 1 }]),
  earned('club', [1, 1, 1, 0], 2, 2, [{ ...at(2), grade: 3, n: 1 }]),
  earned('newlow', [0, 7, 0, 0], 1, 2, [{ ...at(2), grade: 2, n: 1 }]),
  earned('birdie', [52, 0, 0, 0], 1, 2, [{ ...at(2), grade: 1, n: 2 }, { ...at(1), grade: 1, n: 1 }]),
  earned('eagle', [0, 0, 1, 0], 2, 2, [{ ...at(2), grade: 3, n: 1 }]),
  earned('pars', [30, 12, 2, 0], 0, 2, [{ ...at(2), grade: 3, n: 1 }]),
  earned('greens', [24, 11, 3, 0], 1, 2, [{ ...at(2), grade: 3, n: 1 }, { ...at(1), grade: 2, n: 1 }]),
  earned('ball', [10, 3, 1, 0], 2, 2, [{ ...at(2), grade: 1, n: 1 }]),
  earned('snowman', [12, 2, 0, 0], 0, 1, [{ ...at(1), grade: 1, n: 1 }]),
  earned('keeper', [2, 5, 4, 0], 2, 2, [{ ...at(2), grade: 3, n: 1 }]),
  earned('game', [104, 0, 0, 0], 2, 2, [{ ...at(2), grade: 1, n: 1 }]),
  earned('festive', [0, 2, 0, 0], 2, 2, [{ ...at(2), grade: 2, n: 1 }]),
  earned('full', [0, 0, 0, 1], 2, 2, [{ ...at(2), grade: 4, n: 1 }]),
]);

export const RESULT = {
  badges,
  counts: Object.fromEntries([...badges].map(([id, b]) => [id, b.counts])),
  byRound: new Map([
    ['r-1', [{ id: 'barrier', grade: 1, n: 1, detail: '90' }, { id: 'snowman', grade: 1, n: 1, detail: 'hole 6' }]],
    ['r-2', [{ id: 'under', grade: 3, n: 1, detail: '5.3 better' }, { id: 'barrier', grade: 2, n: 1, detail: '83' }, { id: 'greens', grade: 2, n: 1, detail: '7 greens' }, { id: 'birdie', grade: 1, n: 1, detail: 'hole 5' }]],
    ['sc-3', [
      { id: 'under', grade: 4, n: 1, detail: '14.3 better' }, { id: 'full', grade: 4, n: 1, detail: '' },
      { id: 'club', grade: 3, n: 1, detail: '12.0' }, { id: 'eagle', grade: 3, n: 1, detail: 'hole 12' }, { id: 'pars', grade: 3, n: 1, detail: '15 pars or better' }, { id: 'keeper', grade: 3, n: 1, detail: '' },
      { id: 'newlow', grade: 2, n: 1, detail: '12.0' }, { id: 'birdie', grade: 1, n: 2, detail: 'holes 2 and 8' }, { id: 'ball', grade: 1, n: 1, detail: '' }, { id: 'game', grade: 1, n: 1, detail: 'Matchplay' },
    ]],
  ]),
};

export const FRIEND_BADGES = 'barrier 3 0 0 0,birdie 12 0 0 0,ace 0 0 0 1,greens 24 11 3 0,snowman 40 9 1 0,explorer 9 4 0 0';
export const FRIEND_PINS = ['ace', 'snowman'];
