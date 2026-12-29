// The picture of a scorecard, during a round or after it, drawn on the phone and never uploaded. It has to be readable in a chat, so it
// holds only the course, date, pars, short names, strokes and totals, the game and its result, and the code to join with
// and where. Never the handicap shots.
//   pictureOf(card, code, site)   what goes on it (pure, tests/scorecard-image.test.js)
//   drawPicture(picture)          a Promise of a PNG Blob
//   captionFor(card, link)        the text sent with it
// The picture of the game, hole by hole, is in js/game-image.js.

import { totals, holeNumber } from './live.js?v=20261229-4';
import { markOf } from './marks.js?v=20261229-4';
import { codeText } from './codes.js?v=20261229-4';
import { shortNames, standing } from './formats.js?v=20261229-4';
import { WIDE, EDGE, HEAD, newPicture, longDate } from './picture-draw.js?v=20261229-4';

export { shortNames };

const signed = (n) => (n === 0 ? 'level' : n > 0 ? '+' + n : String(n));
const range = (from, to) => Array.from({ length: to - from }, (_, i) => from + i);
const known = (list) => (list.some((v) => v !== null) ? list.reduce((s, v) => s + (v ?? 0), 0) : null);

/** The game's name and how it ended, or how it stands if the holes did not all count. Both '' without one to tell. */
function gameOf(card) {
  const game = standing({ ...card, status: 'finished' });
  const result = game ? (game.done ? game.result : game.headline) : '';
  return { name: result ? game.name : '', result };
}

export function pictureOf(card, code = '', site = '') {
  const names = shortNames(card.players.map((x) => x.name));
  const nines = card.holes === 18 ? [range(0, 9), range(9, 18)] : [range(0, 9)];
  return {
    course: card.courseName,
    date: longDate(card.date),
    players: names.map((name, p) => {
      const t = totals(card, p);
      const part = t.holes && t.holes < card.holes ? `${t.holes} holes` : '';
      return { name, total: t.holes ? String(t.strokes) : '–', note: [t.toPar === null ? '' : signed(t.toPar), part].filter(Boolean).join(' · ') };
    }),
    game: gameOf(card),
    nines: nines.map((holes, n) => ({
      end: card.holes === 18 ? ['Out', 'In'][n] : 'Total',
      holes: holes.map((i) => holeNumber(card, i)),
      pars: holes.map((i) => card.pars[i]),
      par: known(holes.map((i) => card.pars[i])),
      rows: card.players.map((x, p) => ({ name: names[p], strokes: holes.map((i) => x.strokes[i]), sum: known(holes.map((i) => x.strokes[i])) })),
    })),
    code: code ? codeText(code) : '',
    site,
  };
}

export function captionFor(card, link) {
  const { name, result } = gameOf(card);
  const said = result ? ` ${name}: ${result}${/[.…]$/.test(result) ? '' : '.'}` : '';
  return `${card.players.length > 1 ? 'Our' : 'My'} round at ${card.courseName}.${said}${link ? ` Join Handi to see the full scorecard and add your score to your rounds: ${link}` : ''}`;
}

export const pictureName = (card) => `${card.courseName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'scorecard'}-${card.date}.png`;

/* ------------------------------------------------------------- drawing */

// the colours of .mk in css/styles.css
const MARKS = {
  u1: { fill: '#e3f3e8', line: '#2b7955', ink: '#215a42' },
  u2: { fill: '#e2ecf9', line: '#3d6cab', ink: '#28507f' },
  star: { fill: '#f0bd45', ink: '#4a2f00' },
  o1: { fill: '#fdf3df', line: '#c08a35', ink: '#6f4a10' },
  o2: { fill: '#fdeadf', line: '#c96a35', ink: '#8a3f14' },
  o3: { fill: '#fae3e0', line: '#b5483a', ink: '#8a2c20' },
  stop: { fill: '#96281d', ink: '#fff' },
};
const ROW = 64;
const PLAYER = 92;
const BAND = 136;
const FOOT = 196;

export function drawPicture(picture) {
  const { players, game, nines, code } = picture;
  const table = ROW * (2 + players.length);
  const { g, box, text, green, face, head, png } = newPicture(HEAD + 32 + PLAYER * players.length + 24 + (game.result ? BAND + 32 : 0) + nines.length * (table + 32) + (code ? FOOT : 72));
  /** A score's mark (js/marks.js): circles under par, squares over, one for each shot. */
  const badge = (mark, x, y) => {
    const { fill, line } = MARKS[mark];
    g.fillStyle = fill;
    if (!line) {
      const [points, inner, turn] = mark === 'star' ? [24, 0.84, 0] : [8, 1, Math.PI / 8];
      g.beginPath();
      for (let k = 0; k < points; k++) {
        const far = 28 * (k % 2 ? inner : 1);
        const angle = (k * 2 * Math.PI) / points + turn;
        g.lineTo(x + far * Math.sin(angle), y - far * Math.cos(angle));
      }
      g.closePath();
      g.fill();
      return;
    }
    g.strokeStyle = line;
    g.lineWidth = 2.5;
    for (let k = 0; k < Number(mark[1]); k++) {
      const far = 26 - k * 5;
      if (mark[0] === 'u') {
        g.beginPath();
        g.arc(x, y, far, 0, Math.PI * 2);
      } else box(x - far, y - far, far * 2, far * 2, 7 - k * 2);
      if (!k) g.fill();
      g.stroke();
    }
  };
  head(picture.course, picture.date);

  // the totals
  let y = HEAD + 32;
  players.forEach((x, p) => {
    const middle = y + PLAYER / 2;
    face(x.name, p, EDGE + 34, middle, 34);
    text(x.name, EDGE + 90, middle, { size: 40, weight: 700, most: 420 });
    text(x.note, WIDE - EDGE - 140, middle, { size: 30, colour: '#566a5e', align: 'right' });
    text(x.total, WIDE - EDGE, middle, { size: 60, weight: 800, align: 'right' });
    y += PLAYER;
  });
  y += 24;

  if (game.result) {
    g.fillStyle = '#e7f2e9';
    box(EDGE, y, WIDE - 2 * EDGE, BAND, 20);
    g.fill();
    text(game.name, EDGE + 32, y + 40, { size: 28, weight: 700, colour: '#215a42' });
    text(game.result, EDGE + 32, y + 90, { size: 44, weight: 800, most: WIDE - 2 * EDGE - 64 });
    y += BAND + 32;
  }

  // a table per nine
  const first = 236;
  const last = 104;
  const inner = WIDE - 2 * EDGE;
  const each = (inner - first - last) / 9;
  for (const nine of nines) {
    g.save();
    box(EDGE, y, inner, table, 20);
    g.fillStyle = '#fff';
    g.fill();
    g.clip();
    g.fillStyle = '#e7f2e9';
    g.fillRect(EDGE, y, inner, ROW);
    g.fillStyle = 'rgba(231, 242, 233, 0.55)';
    g.fillRect(EDGE + inner - last, y, last, table);
    const line = (label, cells, end, style, at) => {
      const middle = y + ROW * at + ROW / 2;
      if (at > 1) {
        g.fillStyle = '#e4ebe5';
        g.fillRect(EDGE, y + ROW * at, inner, 2);
      }
      text(label, EDGE + 20, middle, { ...style, most: first - 28 });
      cells.forEach((v, i) => {
        const x = EDGE + first + each * (i + 0.5);
        const mark = at > 1 ? markOf(v, nine.pars[i]) : '';
        if (mark) badge(mark, x, middle);
        text(v === null ? '–' : String(v), x, middle + 1, { ...style, ...(mark && { colour: MARKS[mark].ink, size: 28 }), align: 'center' });
      });
      text(end === null ? '–' : String(end), EDGE + inner - last / 2, middle + 1, { ...style, weight: 800, align: 'center' });
    };
    line('Hole', nine.holes, nine.end, { size: 28, weight: 700, colour: '#215a42' }, 0);
    line('Par', nine.pars, nine.par, { size: 28, colour: '#566a5e' }, 1);
    nine.rows.forEach((x, p) => line(x.name, x.strokes, x.sum, { size: 32, weight: 700 }, p + 2));
    g.restore();
    y += table + 32;
  }

  if (code) {
    g.fillStyle = green(EDGE, y, inner, 124);
    box(EDGE, y, inner, 124, 24);
    g.fill();
    text('Add your score to your rounds', EDGE + 32, y + 42, { size: 30, weight: 700, colour: '#fff', most: 540 });
    text(`Use this code at ${picture.site}`, EDGE + 32, y + 84, { size: 26, colour: '#cfe5d5', most: 540 });
    text(code, EDGE + inner - 32, y + 63, { size: 54, weight: 800, colour: '#fff', align: 'right', most: 360 });
  } else text('Scored with Handi', WIDE / 2, y + 12, { size: 26, colour: '#718178', align: 'center' });

  return png();
}
