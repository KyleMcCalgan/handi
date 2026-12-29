// The second picture of a scorecard: its game, hole by hole. Drawn on the phone and never uploaded.
//   gamePictureOf(card)      what goes on it, or null before the first hole counts (pure, tests/game-image.test.js)
//   drawGamePicture(picture) a Promise of a PNG Blob
// Matchplay has a side on each side of the hole numbers. Every other game is a table: a line for each hole, and a column for
// each player, each side or each match. How the game stands comes from js/formats.js, as on the scorecard itself. Never how
// many handicap shots anybody has, only that the game has them.

import { standing, playGame, gameNames, listed, wolfOn, wolfAlone, BLIND, decided, number, sixths, ownPointsLine, teamsOn, teamStrokes, shotsUsed } from './formats.js?v=20261229-6';
import { holeNumber } from './live.js?v=20261229-6';
import { toPar } from './hole-view.js?v=20261229-6';
import { WIDE, EDGE, HEAD, INK, newPicture, longDate } from './picture-draw.js?v=20261229-6';

const range = (n) => Array.from({ length: n }, (_, i) => i);
const signed = (n) => (n > 0 ? `+${number(n)}` : number(n).replace('-', '−'));
const holesText = (n) => `${n} ${n === 1 ? 'hole' : 'holes'}`;
const WANTS = { score: 'a score', par: 'the par', index: 'the stroke index', wolf: 'the wolf’s pick', bingo: 'the points' };

// In a scramble a face beside a score is whose tee shot was used, and one team has all its shots in a wide column of faces.

/* A cell: { text, gain, on, players, quiet }. `gain` is what the hole itself gave, `on` makes it green, `players` are faces before
   the text, and `quiet` is for what matters less. */

/** Up, level or won, after each hole of one match: a function to call for every hole in turn. */
function follow(match) {
  let up = 0;
  let left = match.to - match.from;
  let won = '';
  return (winners) => {
    if (!won) {
      if (winners.length) up += match.sides[0].includes(winners[0]) ? 1 : -1;
      left--;
      if (decided(Math.abs(up), left)) won = !up ? 'Halved' : `Won ${left ? `${Math.abs(up)} & ${left}` : `${Math.abs(up)} up`}`;
    }
    return { up, text: won || (up ? `${Math.abs(up)} up` : 'Level'), players: up ? match.sides[up > 0 ? 0 : 1] : [], quiet: !up };
  };
}

function matchplay(card, now, played) {
  const [match] = playGame(card).matches;
  const after = follow(match);
  const rows = played.map((i) => {
    const { winners } = now.holes[i];
    const { up } = after(winners);
    const cells = [up, -up].map((ahead, s) => {
      const on = match.sides[s].includes(winners[0]);
      return { on, quiet: !ahead, text: ahead > 0 ? `${ahead} up` : !ahead && (on || !winners.length) ? 'Level' : '' };
    });
    return { hole: holeNumber(card, i), cells };
  });
  return { kind: 'ladder', columns: match.sides.map((players) => ({ players })), rows, says: 'Green: won the hole' };
}

/** Nassau and sixes: who won the hole, and how the matches it counts for stand. */
function matches(card, now, played, names) {
  const list = playGame(card).matches.map((m) => ({ ...m, after: follow(m) }));
  const nassau = card.format.type === 'nassau';
  const said = new Set();
  const rows = played.flatMap((i) => {
    const { winners } = now.holes[i];
    const mine = list.filter((m) => m.from <= i && i < m.to);
    const cells = mine.map((m) => m.after(winners));
    const line = { hole: holeNumber(card, i), lead: winners.length ? { players: winners, text: '' } : { players: [], text: 'Halved', quiet: true }, cells };
    const [first] = mine;
    if (said.has(first)) return [line];
    said.add(first);
    return [{ band: nassau ? first.name : `${first.name}: ${first.sides.map((side) => listed(side.map((p) => names[p]))).join(' v ')}` }, line];
  });
  return { kind: 'table', lead: 'Won by', columns: (nassau ? ['This nine', 'All 18'] : ['The match']).map((name) => ({ players: [], name })), rows, says: '' };
}

/** Whoever has the rabbit after each hole. */
function rabbit(card, now, played) {
  let holder = -1;
  let before = card.players.map(() => 0);
  const rows = played.map((i) => {
    const [winner] = now.holes[i].winners;
    const takes = winner !== undefined && winner !== holder;
    if (takes) holder = winner;
    // the points after this hole: only 9 and 18 give any
    const counted = { ...card, players: card.players.map((x) => ({ ...x, strokes: x.strokes.map((v, h) => (h <= i ? v : null)) })) };
    const points = card.players.map(() => 0);
    if (i % 9 === 8) for (const x of standing(counted).rows) points[x.players[0]] = Number(x.score) || 0;
    const cells = card.players.map((_, p) => ({ text: p === holder ? (takes ? 'Takes it' : 'Has it') : '', on: p === holder, quiet: !takes, gain: i % 9 === 8 && points[p] !== before[p] ? signed(points[p] - before[p]) : '' }));
    if (i % 9 === 8) before = points;
    return { hole: holeNumber(card, i), cells };
  });
  return { kind: 'table', lead: '', rows, says: 'Green: has the rabbit' };
}

const HOW = 'Total after each hole, and the points from it.';
const SAYS = {
  wolf: 'Points after each hole. Green: earned on that hole',
  skins: 'Skins after each hole. Green: won the hole',
  bingo: `${HOW} Order: first on the green, nearest the pin, first in`,
};

/** The games with a number for each player or side on every hole. */
function numbers(card, now, played, names) {
  const { type, sides, marks } = card.format;
  const groups = sides ? [0, 1].map((s) => range(card.players.length).filter((p) => sides[p] === s)) : range(card.players.length).map((p) => [p]);
  const total = groups.map(() => 0);
  const stroke = type === 'stroke';
  const scramble = type === 'scramble';
  const tees = scramble && played.some((i) => shotsUsed(card, i).some((x) => x?.[0] >= 0));
  const low = stroke || scramble || type === 'bestball';
  const net = Boolean(card.format.shots?.some(Boolean)); // a score less its shots is not the one on the card, so it is left out
  const against = (stroke || scramble) && played.every((i) => card.pars[i] !== null);
  let carried = 0;
  const rows = played.map((i) => {
    const { winners, points, text } = now.holes[i];
    carried++;
    const gained = type === 'skins' ? card.players.map((_, p) => (winners.includes(p) ? carried : 0)) : points;
    groups.forEach(([p], k) => (total[k] = sixths(total[k] + gained[p] - (against ? card.pars[i] : 0))));
    const least = Math.min(...total);
    const cells = groups.map(([p], k) => ({
      text: against ? toPar(total[k]) : type === 'par' ? signed(total[k]) : number(total[k]),
      gain: low ? (net ? '' : number(gained[p])) : gained[p] ? signed(gained[p]) : '',
      on: stroke ? total[k] === least : winners.includes(p),
      ...(tees ? { players: [shotsUsed(card, i)[k]?.[0] ?? -1].filter((q) => q >= 0) } : {}),
    }));
    for (const x of cells) x.quiet = !x.on;
    let lead = null;
    if (type === 'wolf') {
      const wolf = wolfOn(card, i);
      lead = wolfAlone(marks[i]) ? { players: [wolf], text: marks[i] === BLIND ? 'Blind' : 'Alone' } : { players: [wolf, Number(marks[i])], text: '' };
    } else if (type === 'skins') lead = winners.length ? { players: winners, text: carried > 1 ? `Takes ${carried}` : '' } : { players: [], text, quiet: true };
    else if (type === 'bingo') lead = { players: [...marks[i]].map(Number), text: '' };
    else if (type === 'vegas') lead = { players: [], text };
    if (winners.length) carried = 0;
    return { hole: holeNumber(card, i), ...(lead && { lead }), cells };
  });
  const says = low ? `${against ? 'Against par' : 'Total'} after each hole${net ? '' : ', and the score on it'}. Green: ${stroke ? 'in the lead' : 'best score on the hole'}${tees ? '. Face: whose tee shot' : ''}` : SAYS[type] || `${HOW} Green: most on the hole`;
  return { kind: 'table', lead: { wolf: 'Wolf', skins: 'Won by', bingo: 'Order', vegas: 'Numbers' }[type] || '', columns: groups.map((players) => ({ players, name: players.length > 1 ? '' : names[players[0]] })), rows, says };
}

/** One team in a scramble: whose shots they were, the score of the hole and how the round stands. */
function oneTeam(card, now, played) {
  const [team] = teamsOn(card);
  const net = Boolean(card.format.shots?.some(Boolean));
  const against = played.every((i) => card.pars[i] !== null);
  const used = (i) => shotsUsed(card, i)[0];
  const told = played.some(used);
  let total = 0;
  const rows = played.map((i) => {
    total += now.holes[i].points[0] - (against ? card.pars[i] : 0);
    const score = teamStrokes(card, team, i);
    const under = card.pars[i] !== null && score < card.pars[i];
    return { hole: holeNumber(card, i), ...(told && { lead: { players: used(i) || [], text: '' } }), cells: [{ text: String(score), on: under, quiet: !under }, { text: against ? toPar(total) : String(total) }] };
  });
  return {
    kind: 'table', lead: told ? 'Whose shots' : '', wide: 500, rows,
    columns: ['Score', `${net ? 'Net ' : ''}${against ? 'to par' : 'total'}`].map((name) => ({ players: [], name: name[0].toUpperCase() + name.slice(1) })),
    says: `Green: under par${told ? '. Faces: the tee shot first, the holed one last' : ''}`,
    totals: [{ players: team, text: against ? toPar(total) : String(total) }],
  };
}

export function gamePictureOf(card) {
  const now = standing(card);
  const played = now ? range(card.holes).filter((i) => now.holes[i]) : [];
  if (!played.length) return null;
  const names = gameNames(card);
  const { type, shots } = card.format;
  const draw = { match: matchplay, nassau: matches, sixes: matches, rabbit, ...(card.format.sides ? {} : { scramble: oneTeam }) }[type] || numbers;
  const { says, ...table } = draw(card, now, played, names);
  const own = ownPointsLine(card.format);
  const wait = now.waiting;
  return {
    game: now.name,
    course: card.courseName,
    date: longDate(card.date),
    names,
    said: now.result || now.headline,
    state: now.done && !(playGame(card).matches || []).some((m) => m.left) ? holesText(card.holes) : `After ${holesText(played.at(-1) + 1)}`,
    // in the order of the columns
    totals: [...now.rows].sort((a, b) => a.players[0] - b.players[0]).map((x) => ({ players: x.players, text: type === 'match' ? x.detail : x.score })),
    columns: names.map((name, p) => ({ players: [p], name })),
    ...table,
    notes: [
      says,
      shots?.some(Boolean) && 'With handicap shots',
      own && `Custom points: ${own}`,
      wait && `Hole ${holeNumber(card, wait.hole)} still needs ${WANTS[wait.needs]}`,
    ].filter(Boolean),
  };
}

/* ------------------------------------------------------------- drawing */

const ROW = 62;
const TOP = 92; // the names above the columns
const SUM = 196;
const NOTE = 38;
const INNER = WIDE - 2 * EDGE;

/** A long text as lines of at most `most`, by `width(text)`. */
export function linesOf(value, most, width) {
  const lines = [''];
  for (const word of value.split(' ')) {
    const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (lines.at(-1) && width(longer) > most) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}

export function drawGamePicture(picture) {
  const { names, columns, rows, kind } = picture;
  // the notes are measured first: they decide how tall it is
  const ruler = newPicture(1);
  const notes = picture.notes.flatMap((x) => linesOf(x, INNER, (v) => ruler.width(v, 26)));
  const tall = TOP + rows.length * ROW;
  const { g, box, text, width, face, head, png } = newPicture(HEAD + 32 + SUM + 28 + tall + 28 + notes.length * NOTE + 24);
  /** Faces side by side from `x`, each over the edge of the one before. Returns where they end. */
  const faces = (players, x, y, r = 22) => {
    players.forEach((p, k) => {
      const at = x + r + k * r * 1.6;
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(at, y, r + 2.5, 0, Math.PI * 2);
      g.fill();
      face(names[p], p, at, y, r);
    });
    return players.length ? x + r * 2 + (players.length - 1) * r * 1.6 : x;
  };
  const green = (x, y, w) => {
    g.fillStyle = INK.won;
    box(x, y - 24, w, 48, 12);
    g.fill();
  };

  head(picture.game, picture.date, picture.course);

  // how it stands
  let y = HEAD + 32;
  g.fillStyle = INK.mint;
  box(EDGE, y, INNER, SUM, 20);
  g.fill();
  const state = text(picture.state, WIDE - EDGE - 32, y + 54, { size: 28, colour: INK.soft, align: 'right' });
  text(picture.said, EDGE + 32, y + 52, { size: 44, weight: 800, most: INNER - 64 - state - 28 });
  const share = (INNER - 64) / picture.totals.length;
  picture.totals.forEach((x, k) => {
    const left = EDGE + 32 + share * k;
    const end = faces(x.players, left, y + 134, 26);
    text(x.text, end + 16, y + 135, { size: kind === 'ladder' ? 32 : 42, weight: 800, most: left + share - end - 24 });
  });
  y += SUM + 28;

  g.save();
  box(EDGE, y, INNER, tall, 20);
  g.fillStyle = '#fff';
  g.fill();
  g.clip();
  g.fillStyle = INK.mint;
  g.fillRect(EDGE, y, INNER, TOP);
  const label = { size: 28, weight: 700, colour: INK.green };
  /** The top of a column: the name, or the faces of a side with a line for each name. */
  const title = ({ players, name }, middle, wide) => {
    if (name) return text(name, middle, y + TOP / 2, { ...label, align: 'center', most: wide - 14 });
    const row = 44 + (players.length - 1) * 35 + 14;
    const small = { ...label, size: players.length > 1 ? 25 : 28 };
    const most = wide - row - 16;
    const x = middle - (row + Math.min(most, Math.max(...players.map((p) => width(names[p], small.size, 700))))) / 2;
    const after = faces(players, x, y + TOP / 2) + 14;
    players.forEach((p, k) => text(names[p], after, y + TOP / 2 + (k - (players.length - 1) / 2) * 32, { ...small, most }));
  };
  /** The middle of line `k`, with the rule above it. */
  const line = (k) => {
    const top = y + TOP + ROW * k;
    if (k) {
      g.fillStyle = INK.line;
      g.fillRect(EDGE, top, INNER, 2);
    }
    return top + ROW / 2;
  };
  const number = { size: 30, weight: 700, colour: INK.soft };

  if (kind === 'ladder') {
    const middle = 120;
    const wide = (INNER - middle) / 2;
    const at = [EDGE + wide / 2, EDGE + wide + middle + wide / 2];
    text('Hole', WIDE / 2, y + TOP / 2, { ...label, align: 'center' });
    columns.forEach((x, k) => title(x, at[k], wide));
    rows.forEach((row, n) => {
      const m = line(n);
      text(String(row.hole), WIDE / 2, m, { ...number, align: 'center' });
      row.cells.forEach((x, k) => {
        if (x.on) green(at[k] - wide / 2 + 14, m, wide - 28);
        text(x.text, at[k], m + 1, { size: 30, weight: x.quiet ? 500 : 800, colour: x.quiet ? INK.soft : INK.text, align: 'center' });
      });
    });
  } else {
    const first = 96;
    const lead = picture.lead ? picture.wide || 236 : 0;
    const from = EDGE + first + lead;
    const wide = (INNER - first - lead) / columns.length;
    text('Hole', EDGE + 20, y + TOP / 2, label);
    if (lead) text(picture.lead, EDGE + first + 20, y + TOP / 2, label);
    columns.forEach((x, k) => title(x, from + wide * (k + 0.5), wide));
    rows.forEach((row, n) => {
      const m = line(n);
      if (row.band) {
        g.fillStyle = '#f3f8f4';
        g.fillRect(EDGE, m - ROW / 2, INNER, ROW);
        text(row.band, EDGE + 20, m, { size: 26, weight: 700, colour: INK.green, most: INNER - 40 });
        return;
      }
      text(String(row.hole), EDGE + 20, m, number);
      if (row.lead) {
        let x = EDGE + first + 20;
        // apart, because their order says something: the wolf first, or who won which point
        const step = Math.min(56, (lead - 30) / row.lead.players.length); // a hole of many strokes in a scramble
        for (const p of row.lead.players) {
          if (p < 0) text('–', x + 22, m, { size: 28, colour: INK.faint, align: 'center' }); // nobody told whose shot this was
          else faces([p], x, m);
          x += step;
        }
        text(row.lead.text, x + (row.lead.players.length ? 2 : 0), m + 1, { size: 28, weight: row.lead.quiet ? 400 : 600, colour: row.lead.quiet ? INK.soft : INK.text, most: from - x - 10 });
      }
      row.cells.forEach((x, k) => {
        const middle = from + wide * (k + 0.5);
        if (x.on) green(middle - wide / 2 + 8, m, wide - 16);
        const style = { size: 32, weight: x.quiet ? 400 : 800, colour: x.on || !x.quiet ? INK.text : INK.soft };
        const beside = x.gain ? width(x.gain, 25, 700) + 12 : 0;
        const before = x.players?.length ? 44 + (x.players.length - 1) * 35 + 12 : 0;
        const most = wide - 32 - beside - before;
        const whole = Math.min(most, width(x.text, style.size, style.weight)) + beside + before;
        const left = middle - whole / 2;
        if (before) faces(x.players, left, m);
        const said = text(x.text, left + before, m + 1, { ...style, most });
        if (x.gain) text(x.gain, left + before + said + 12, m + 2, { size: 25, weight: 700, colour: x.on ? INK.green : INK.faint });
      });
    });
  }
  g.restore();
  y += tall + 28;
  notes.forEach((x, k) => text(x, WIDE / 2, y + NOTE * (k + 0.5), { size: 26, colour: INK.soft, align: 'center' }));
  return png();
}
