// What the two pictures of a scorecard have in common (js/scorecard-image.js and js/game-image.js): the size, the colours, the
// lettering and the green band at the top.

export const WIDE = 1080;
export const EDGE = 48;
export const HEAD = 224; // the band at the top
export const INK = { text: '#16261f', soft: '#566a5e', faint: '#718178', green: '#215a42', mint: '#e7f2e9', won: '#d3e9d9', line: '#e4ebe5' };
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
// the colours of .lv-avatar in css/styles.css
const FACES = [['#215a42', '#fff'], ['#f6dfb4', '#6f4a10'], ['#cfdff3', '#28507f'], ['#f3d2cb', '#863526']];

/** A canvas of this height with its background, and what is needed to draw on it. */
export function newPicture(height) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDE;
  canvas.height = height;
  const g = canvas.getContext('2d');
  g.fillStyle = '#f5f7f4';
  g.fillRect(0, 0, WIDE, height);

  /** The outline of a box with round corners, to fill, draw or clip with. */
  const box = (x, y, w, h, r) => {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  };
  /** Text on its middle line, made smaller until it fits `most`. Returns how wide it is. */
  const text = (value, x, y, { size = 30, weight = 400, colour = INK.text, align = 'left', most = 0 } = {}) => {
    g.fillStyle = colour;
    g.textAlign = align;
    g.textBaseline = 'middle';
    let at = size;
    do g.font = `${weight} ${at}px ${FONT}`;
    while (most && at > 16 && g.measureText(value).width > most && (at -= 2));
    g.fillText(value, x, y);
    return g.measureText(value).width;
  };
  /** How wide a text would be. */
  const width = (value, size, weight = 400) => {
    g.font = `${weight} ${size}px ${FONT}`;
    return g.measureText(value).width;
  };
  const green = (x, y, w, h) => {
    const fill = g.createLinearGradient(x, y, x + w, y + h);
    fill.addColorStop(0, '#123e2d');
    fill.addColorStop(1, '#2b7955');
    return fill;
  };
  /** A player's round badge around a middle point, in the colour of their place. */
  const face = (name, place, x, y, r) => {
    const [fill, ink] = FACES[place];
    g.fillStyle = fill;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    text([...name.trim()][0]?.toUpperCase() || '?', x, y + 1, { size: r - 2, weight: 800, colour: ink, align: 'center' });
  };
  /** The band at the top: Handi's flag, the date, a title and something smaller on its right. */
  const head = (title, date, aside = '') => {
    g.fillStyle = green(0, 0, WIDE, HEAD);
    g.fillRect(0, 0, WIDE, HEAD);
    g.fillStyle = '#d6edcc';
    box(EDGE, 34, 48, 48, 12);
    g.fill();
    g.strokeStyle = '#20533c';
    g.lineWidth = 4;
    g.lineJoin = g.lineCap = 'round';
    g.beginPath();
    g.moveTo(EDGE + 16, 72);
    g.lineTo(EDGE + 16, 44);
    g.lineTo(EDGE + 35, 44);
    g.lineTo(EDGE + 29, 51);
    g.lineTo(EDGE + 35, 58);
    g.lineTo(EDGE + 16, 58);
    g.stroke();
    text('Handi', EDGE + 62, 59, { size: 32, weight: 800, colour: '#fff' });
    text(date, WIDE - EDGE, 59, { size: 28, colour: '#cfe5d5', align: 'right' });
    const wide = text(title, EDGE, 150, { size: 64, weight: 800, colour: '#fff', most: WIDE - 2 * EDGE });
    if (aside) text(aside, WIDE - EDGE, 155, { size: 32, colour: '#cfe5d5', align: 'right', most: WIDE - 2 * EDGE - wide - 40 });
  };
  const png = () => new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be drawn.'))), 'image/png'));
  return { g, box, text, width, green, face, head, png };
}

/** '22 December 2026', from a card's date. */
export const longDate = (date) => new Date(date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
