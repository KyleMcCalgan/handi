// How a score on a hole is marked, as on a paper card: circles are under par and squares are over, one for each shot.
// Pure, tests/marks.test.js. The looks are `.mk` in css/styles.css, and drawn by js/scorecard-image.js for the picture.
//   'u1' 'u2'         birdie, eagle: one circle, two circles
//   'star'            an albatross or better, or a hole in one
//   'o1' 'o2' 'o3'    bogey, double, triple: one, two and three squares
//   'stop'            four over or worse
//   ''                par, or either number missing

export function markOf(strokes, par) {
  if (!Number.isFinite(strokes) || !Number.isFinite(par)) return '';
  const over = strokes - par;
  if (strokes === 1 || over <= -3) return 'star';
  if (!over) return '';
  if (over < 0) return `u${-over}`;
  return over > 3 ? 'stop' : `o${over}`;
}

const NAMES = { u1: 'birdie', u2: 'eagle', star: 'albatross', o1: 'bogey', o2: 'double bogey', o3: 'triple bogey' };

/** The score in its mark, for a table's cell. The mark's name is read out with it. */
export function markHTML(strokes, par) {
  const mark = markOf(strokes, par);
  if (!mark) return String(strokes);
  const name = strokes === 1 ? 'hole in one' : mark === 'stop' ? `${strokes - par} over` : NAMES[mark];
  return `<span class="mk ${mark}" role="img" aria-label="${strokes}, ${name}">${strokes}</span>`;
}
