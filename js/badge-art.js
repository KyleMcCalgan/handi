// The artwork of the badges: a frame for each grade, a picture for each of the 57 badges, the number plate and the ring,
// and what the moment after a round shows. Everything is drawn in code as SVG, so there are no files and it works offline.
// Pure strings, no DOM. The looks and the movement are in css/badges.css, the contract is docs/badges-contract.md, section 6.
//
// A picture is drawn round 0,0 and stays within about 31 of it. Its colours are letters (INKS), filled in for each grade:
// ivory and gold on the dark Legendary badge, greys on a badge that is not earned. Every shape has an ink outline, like an
// enamel pin (x: a bare ink line, gold on the dark one); the ones made with flat(), dot() and oval() have none.

import { BADGES, GRADES, badgeOf, plateOf, ringPart, spokenBadge } from './badge-list.js?v=20261229-6';

/* ---------------------------------------------------------------- colours */

const INKS = { w: '#fffdf5', s: '#cfdbe0', k: '#17241f', x: '#17241f', y: '#ffc93f', o: '#ee8f1e', r: '#e8463c', d: '#a92b2e', g: '#86cf5f', h: '#3b9150', b: '#63bdf0', n: '#2b62a3', m: '#99633a', t: '#e3b77c', p: '#f7b79a', v: '#a673dc', u: '#dcc2f7', c: '#a9b8bf', e: '#5b6b74' };
const GOLDEN = { ...INKS, w: '#fff6d9', s: '#e8c97f', k: '#140f0a', x: '#e8c97f', y: '#ffd45c', c: '#d9c08a', e: '#a2844c' };
const GREYS = { w: '#ffffff', s: '#dbe2dd', k: '#87948c', x: '#87948c', y: '#e3e8e4', o: '#c0cac4', r: '#b3beb7', d: '#9eaaa3', g: '#d3dbd6', h: '#b0bbb4', b: '#d3dbd6', n: '#a5b1aa', m: '#acb7b0', t: '#d6ded9', p: '#e6ebe7', v: '#b7c1bb', u: '#e0e6e2', c: '#cbd4ce', e: '#a0aca5' };

// for each group: the enamel, its second colour, and the dark of Legendary
const FIELDS = {
  scoring: ['#4569b4', '#2f4b8c', '#101a38'],
  holes: ['#dd6a45', '#bb4a2b', '#32130d'],
  greens: ['#3fa9c6', '#2484a3', '#06303c'],
  fun: ['#9163bd', '#704699', '#271238'],
  handi: ['#33935f', '#217046', '#0a2f1e'],
};

/* ------------------------------------------------------------ small tools */

const f = (n) => String(Math.round(n * 10) / 10);
const polar = (deg, r) => `${f(Math.cos((deg * Math.PI) / 180) * r)} ${f(Math.sin((deg * Math.PI) / 180) * r)}`;
/** The points of a star with n points. */
const points = (n, far, near) => Array.from({ length: n * 2 }, (_, i) => polar((i * 180) / n - 90, i % 2 ? near : far));
const P = (c, d) => `<path fill="~${c}" d="${d}"/>`;
const flat = (c, d) => `<path fill="~${c}" stroke="none" d="${d}"/>`;
const C = (c, x, y, r) => `<circle fill="~${c}" cx="${f(x)}" cy="${f(y)}" r="${f(r)}"/>`;
const dot = (c, x, y, r) => `<circle fill="~${c}" stroke="none" cx="${f(x)}" cy="${f(y)}" r="${f(r)}"/>`;
const E = (c, x, y, rx, ry) => `<ellipse fill="~${c}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`;
const oval = (c, x, y, rx, ry) => `<ellipse fill="~${c}" stroke="none" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`;
const R = (c, x, y, w, h, r = 0) => `<rect fill="~${c}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
const line = (c, w, d) => `<path fill="none" stroke="~${c}" stroke-width="${w}" d="${d}"/>`;
const rod = (c, w, d) => line('k', w + 3.2, d) + line(c, w, d); // a line with an outline
const at = (how, inside) => `<g transform="${how}">${inside}</g>`;
const turn = (deg, x, y, inside) => at(`rotate(${deg} ${x} ${y})`, inside);
const spokes = (n, x, y, each) => at(`translate(${x} ${y})`, Array.from({ length: n }, (_, i) => at(`rotate(${f((i * 360) / n)})`, each(i))).join(''));

const DIMPLES = [[-0.45, -0.35], [-0.05, -0.55], [-0.12, -0.08], [-0.55, 0.12], [-0.2, 0.42]];
const ball = (x, y, r, bare = false) =>
  C('w', x, y, r) + flat('s', `M${f(x + r * 0.71)} ${f(y - r * 0.71)}A${f(r)} ${f(r)} 0 0 1 ${f(x - r * 0.71)} ${f(y + r * 0.71)}A${f(r * 1.3)} ${f(r * 1.3)} 0 0 0 ${f(x + r * 0.71)} ${f(y - r * 0.71)}z`) +
  (bare ? '' : DIMPLES.map(([a, b]) => dot('s', x + a * r, y + b * r, r * 0.12)).join(''));
const eyes = (x, y, gap, r) => [x - gap, x + gap].map((e) => dot('k', e, y, r) + dot('w', e + r * 0.35, y - r * 0.35, r * 0.35)).join('');
const star = (c, x, y, r) => at(`translate(${x} ${y})`, P(c, `M${points(5, r, r * 0.48).join('L')}z`));
const spark = (c, x, y, r) => at(`translate(${x} ${y}) scale(${r / 10})`, P(c, 'M0-10Q1.6-1.6 10 0 1.6 1.6 0 10-1.6 1.6-10 0-1.6-1.6 0-10z'));
const cap = (c, x, y, s, dir = 1) => at(`translate(${f(x)} ${f(y)}) scale(${s * dir} ${s})`, P(c, 'M-10 0C-10-9 10-9 10 0L17 1.5Q18 4 14 4L-10 3z'));

// numbers, drawn so that they look the same on every phone; each is 6 wide and 10 high
const DIGITS = {
  1: 'M1 2.4L4 0V10', 3: 'M0 1.4C1-.7 5.7-.6 5.7 2.3 5.7 4.2 4 4.7 2.6 4.7 4.4 4.7 6.2 5.4 6.2 7.3 6.2 10.8 1 10.9 0 8.4', 4: 'M4.6 10V0L0 7H6.6',
  5: 'M5.6 0H1.1L.6 4.4C3 3.2 6.2 4 6.2 6.9 6.2 10.7 1.4 10.9 0 8.6', 8: 'M3 4.6A2.3 2.3 0 1 1 3 0 2.3 2.3 0 1 1 3 4.6 2.7 2.7 0 1 0 3 10 2.7 2.7 0 1 0 3 4.6', 9: 'M6 3.1A3 3.1 0 1 1 0 3.1 3 3.1 0 1 1 6 3.1C6 7 5 9.4 1.6 10', '-': 'M.4 5H5.6',
};
const digit = (n, c, x, y, high, w = 2) => at(`translate(${f(x - high * 0.3)} ${f(y - high / 2)}) scale(${high / 10})`, line(c, w, DIGITS[n]));

/**
 * A part of a picture that can move on its big badge: `kind` is one of the movements in css/badges.css (pm-…), `vars` how
 * far (--x, --y, --r), when (--d) and for how long (--t), and round which point of the part (--o). At rest the part is as
 * drawn: everywhere else these are plain groups with no class (see picture()).
 */
const mv = (kind, vars, inside) => `<g class="pm pm-${kind}" style="${vars}">${inside}</g>`;

/* ----------------------------------------------------------- the pictures */

const PICTURES = {
  // scoring
  barrier: () => // a road barrier, snapped by a ball: the two halves break open and the ball comes through
    R('e', -28, 0, 5, 27, 1) + R('e', 23, 0, 5, 27, 1) +
    mv('turn', '--r:24deg;--o:0% 50%;--t:.5s;--d:.15s', turn(-24, -26, 8, P('w', 'M-31 2H-5L-9 6-4 9-8 13H-31z') + flat('r', 'M-26 2h6l-4 11h-6zM-14 2h6l-3 11h-7z'))) +
    mv('turn', '--r:-24deg;--o:100% 50%;--t:.5s;--d:.15s', turn(24, 26, 8, P('w', 'M31 2H5L9 6 4 9 8 13H31z') + flat('r', 'M26 2h-6l4 11h6zM14 2h-6l3 11h7z'))) +
    mv('fade', '--d:.3s', line('w', 2.6, 'M-7 21L-4 8M7 21L4 8M0 23V9')) + mv('enter', '--y:20px;--t:.55s', ball(0, -13, 12)) + mv('pop', '--d:.3s', P('y', 'M-22-12l5 1-3 4zM22-12l-5 1 3 4zM-15-24l3 4-5 0zM15-24l-3 4 5 0z')),
  under: () => // your number, knocked out: the glove comes in and the number reels
    mv('swing', '--r:11deg;--d:.3s', turn(10, 6, -8, P('w', 'M-17-26H29V11H17L13 2 7 9 1 3-4 11H-17z') + digit(1, 'n', -5, -11, 20, 2.4) + digit(8, 'n', 16, -11, 20, 2.2) + line('k', 1.8, 'M13 2L9-4 12-10 7-15 9-20'))) +
    mv('pop', '--d:.3s', at('translate(-4 13)', P('y', 'M4-6L6-15 11-7 20-10 16-2 24 4 15 6 17 15 8 10-2 14z'))) +
    mv('enter', '--x:-6px;--y:5px;--t:.4s;--e:cubic-bezier(.5,0,.6,1.6)', at('translate(-12 15) rotate(12) scale(.8)', P('r', 'M-17 13C-20-1-20-16-3-17 11-19 20-12 19 0 18 9 11 13 4 14z') + P('r', 'M-16 4C-14-6-4-8 1-4 6 0 3 6-3 7-8 8-9 11-10 14z') + P('w', 'M-19 11H6V21H-19z') + line('r', 2.8, 'M-19 16H6'))),
  club: () => { // the crest of a club: two clubs swing into a cross
    const one = rod('c', 2.8, 'M-19-26L13 14') + rod('k', 3, 'M-20-27L-11-16') + P('c', 'M9 14C12 9 19 7 25 11 32 16 30 25 22 26 13 27 7 22 9 14z') + flat('w', 'M14 14C18 11 23 12 25 15 21 14 17 15 14 17z');
    return mv('turn', '--r:32deg;--t:.7s', one) + mv('turn', '--r:-32deg;--t:.7s', at('scale(-1 1)', one)) + mv('drop', '--y:10px;--d:.45s', ball(0, -17, 10));
  },
  newlow: () => // how low can you go: the bar comes down and the ball ducks under it
    rod('m', 4, 'M-25 27V-20M25 27V-20') + mv('drop', '--y:12px;--t:.6s', rod('y', 4.5, 'M-30-7H30')) + mv('drop', '--y:7px;--d:.25s', line('w', 2.6, 'M-10-23v9m-4-4l4 4 4-4M10-23v9m-4-4l4 4 4-4')) +
    mv('duck', '--o:50% 100%;--d:.2s;--t:.9s', rod('w', 2.4, 'M-3 18l-5 4 3 5h-5M5 18l7 2 0 7h5M-10 9l-10 5M10 9l10 3') + turn(-18, 0, 11, ball(0, 10, 10.5) + P('k', 'M-9 5H9V8.5Q5 12 1 7.5H-1Q-5 12-9 8.5z') + line('k', 1.6, 'M-3 15q4 2 6-1'))),
  best: () => // the cup: the ball drops in and the star turns up
    rod('y', 4, 'M-14-17H-24C-25-5-18 0-10 1M14-17H24C25-5 18 0 10 1') + mv('plop', '--y:9px;--o:50% 100%', ball(0, -20, 11)) + P('y', 'M-16-19H16C16 0 9 8 3 10V17H-3V10C-9 8-16 0-16-19z') + flat('o', 'M16-19C16 0 9 8 3 10V-1C7-5 9-12 9-19z') + P('m', 'M-12 17H12L14 27H-14z') + mv('star', '--d:.4s', star('w', -2, -8, 7.5)),
  coursebest: () => // the star flag on the hill, flying
    P('h', 'M-31 23C-26 8-14 2 0 2S26 8 31 23Q0 34-31 23z') + flat('g', 'M-14 26C-20 18 10 18 2 9 0 6 10 6 11 10 13 18-2 19 8 27z') + oval('k', 3, 7, 4, 1.5) + rod('w', 2.6, 'M3 7V-28') + mv('flutter', '--o:0% 50%;--t:1.2s', P('y', 'M4.5-29H30L24-19 30-9H4.5z') + star('r', 14.5, -18.5, 7)),
  ontheup: () => // up the stairs, one hop a step
    P('w', 'M-29 27V13H-14V3H1V-7H16V27z') + flat('s', 'M-29 27V23H16V27zM-14 13h3V23h-3zM1 3h3V23H1z') + P('y', 'M16 27V-7H30V27z') + flat('o', 'M16 23H30V27H16z') + mv('fade', '--d:.5s;--t:.6s', line('w', 2.6, 'M-22 6Q-18-10-9-3M-4-6Q2-24 10-14')) + mv('stairs', '--t:1.2s;--e:linear', ball(21, -18, 9.5)),
  red: () => // three under: the board swings on its nail
    mv('swing', '--r:9deg;--o:50% 0%;--t:1.3s', line('x', 2.6, 'M-16-13L0-28 16-13') + dot('x', 0, -28, 3) + R('m', -30, -15, 60, 40, 4) + R('w', -25, -10, 50, 30, 1.5) + mv('pop', '--d:.25s', digit('-', 'r', -10, 5, 22, 2.6)) + mv('pop', '--d:.45s', digit(3, 'r', 10, 5, 22, 2.6))),

  // holes
  birdie: () => // two little hops and a blink
    mv('hop', '--y:6px;--o:50% 100%', P('n', 'M-15 9L-31 4-29 14-22 17z') + rod('o', 2, 'M-3 22v7M5 22v7') + P('b', 'M-20 6C-20-9-10-21 5-21 17-21 23-12 23-3 23 14 13 24 0 24-12 24-20 17-20 6z') + flat('w', 'M22-6C24 14 13 24 1 23.5-6 18-1 2 10 1 16 0 20-2 22-6z') +
    mv('flap', '--r:-22deg;--o:85% 30%;--d:.15s', P('n', 'M-14 4C-8-2 3 0 6 7 2 17-10 19-17 13z')) + P('y', 'M21-11L32-6 21-2z') + mv('blink', '--d:.5s', dot('k', 12, -9, 3.2) + dot('w', 13, -10.2, 1.1)) + P('b', 'M3-20Q0-28-6-28-4-24-4-19z')),
  eagle: () => // lifts its head, then a slow blink
    mv('nudge', '--r:-7deg;--y:-2px;--o:50% 100%;--t:1.1s', P('m', 'M-26 28C-26 16-20 8-13 3L17 12C18 20 20 24 22 28z') + P('w', 'M-22 15C-24-10-12-27 6-26 16-25 21-18 21-10L12-3C11 3 14 8 18 13L11 12 10 19 3 14 0 22-5 15-11 22-13 14z') +
    P('y', 'M13-15C24-18 33-10 30 5 27-1 22-2 13-1 10-6 10-11 13-15z') + line('o', 1.8, 'M14-6Q21-8 25-5') + mv('blink', '--d:.4s;--t:.9s', flat('k', 'M-3-16L13-12 11-8.5C7-6 3-7 2-11z') + dot('y', 6.6, -10.2, 1.5)) + flat('s', 'M-19 9C-19-8-13-19-3-23-10-12-12 0-11 12z')),
  albatross: () => // two long wingbeats in front of the sun
    mv('enter', '--y:9px;--t:.7s', C('y', -1, -11, 13)) + mv('flap', '--r:-13deg;--o:8% 95%;--t:1.2s', P('s', 'M4 6C6-9 16-22 33-28 31-13 24 0 14 9z') + flat('k', 'M33-28C27-26 21-22 17-17L27-10C30-15 32-21 33-28z')) + P('w', 'M-15 14L-27 19-25 10C-12 4 0 0 10 2 15-3 25-1 25 5 24 13 6 22-8 20z') +
    mv('flap', '--r:15deg;--o:95% 100%;--t:1.2s', P('w', 'M-6 13C-10-4-19-18-34-24-34-9-26 5 4 15z') + flat('k', 'M-34-24C-28-21.5-23-18-19-14L-30-6C-33-12-34-18-34-24z')) + P('y', 'M24 1L35 5Q36 10 32 10L23 8z') + dot('k', 19, 3.5, 2) + mv('nudge', '--x:-4px;--t:1.2s', P('b', 'M-28 25q6-6 11 0t11 0 11 0 11 0 11 0l-7 7H-20z')),
  ace: () => // in the hole, from hole flag 1: the ball drops in and the flag flies
    mv('pop', '--d:.45s;--t:.6s', P('y', `M${points(12, 31, 19).join('L')}z`)) + E('w', 0, 14, 19, 9) + oval('k', 0, 14, 14.5, 6) + rod('w', 2.6, 'M-8 13V-28') + mv('flutter', '--o:0% 50%;--d:.5s', P('r', 'M-6.5-29H20L14-19.5 20-10H-6.5z') + digit(1, 'w', 3, -19.5, 12, 2.4)) + mv('plop', '--y:30px;--o:50% 100%;--t:.75s', ball(5, 10, 7.5)) + flat('k', 'M-6 17Q5 22 13 16L10 19Q2 22-6 18z'),
  haul: () => { // a full nest: the chicks peep up one after another
    const chick = (x, y, c) => at(`translate(${x} ${y})`, P(c, 'M-11 14V0C-11-8-7-12-1-12L1-18 4-12C8-11 11-7 11 0V14z') + eyes(0, -3, 5.5, 2.2) + P('y', 'M-4.5 2L0-2 4.5 2 0 7z') + line('k', 1.4, 'M-4 2H4'));
    return mv('peep', '--y:11px;--d:.1s', chick(-17, -4, 'b')) + mv('peep', '--y:11px;--d:.45s', chick(17, -4, 'r')) + mv('peep', '--y:13px;--d:.25s', chick(0, -10, 'g')) + P('m', 'M-30 5Q0 13 30 5C29 20 18 28 0 28S-29 20-30 5z') + line('t', 2, 'M-24 12L-10 17M-16 22L0 15M4 22L14 13M12 23L25 11M-4 25l10-1');
  },
  streak: () => // a ball on fire: it flares up behind the ball
    mv('flicker', '--o:80% 90%;--t:1.2s', P('r', 'M22 25C2 34-14 20-15 4-20 4-23 1-24-4-15-3-14-9-20-18-10-17-4-15-3-22-2-26-5-29-8-31 8-29 13-19 11-12 17-13 18-17 17-21 30-9 32 14 22 25z')) + mv('flicker', '--o:80% 90%;--t:1s;--d:.12s', P('y', 'M19 22C6 27-7 18-8 5-10 2-12 0-14-3-6-4-4-9-6-15 2-14 7-9 6-3 12-3 14-6 15-9 24 2 26 15 19 22z')) + mv('enter', '--x:7px;--y:6px;--t:.45s', ball(10, 13, 11.5)),
  set: () => { // a par 3, a par 4 and a par 5: they hop in turn
    const egg = (x, c, n) => at(`translate(${x} 0)`, P(c, 'M-9 6C-9-6-5-15 0-15S9-6 9 6 5 16 0 16-9 13-9 6z') + digit(n, 'k', 0, 0, 13, 2.3));
    return mv('hop', '--y:8px;--o:50% 100%;--t:.6s', egg(-19, 'b', 3)) + mv('hop', '--y:8px;--o:50% 100%;--t:.6s;--d:.4s', egg(19, 'g', 5)) + mv('hop', '--y:8px;--o:50% 100%;--t:.6s;--d:.2s', at('translate(0 -4)', egg(0, 'y', 4))) + P('t', 'M-31 9Q-26 14-19 11-14 9-9 11-4 14 0 12 4 10 9 11 14 14 19 11 25 9 31 9L26 26Q0 30-26 26z') + line('m', 2, 'M-9 16v7M9 16v7M-20 20h3M-2 20h4M17 20h3');
  },
  pars: () => // a jar of them, filled one ball at a time
    P('b', 'M-15-17H15C15-11 22-10 22-3V22C22 26 19 28 16 28H-16C-19 28-22 26-22 22V-3C-22-10-15-11-15-17z') + mv('drop', '--y:22px;--t:.5s', ball(-12, 19, 8)) + mv('drop', '--y:22px;--t:.5s;--d:.15s', ball(4, 20, 8)) + mv('drop', '--y:14px;--t:.5s;--d:.3s', ball(14, 9, 8)) + mv('drop', '--y:12px;--t:.5s;--d:.45s', ball(-3, 6, 8)) + mv('drop', '--y:11px;--t:.5s;--d:.6s', ball(-14, 3, 7)) + line('w', 3, 'M-17-3Q-16-7-12-10') + R('m', -18, -27, 36, 10, 3) + flat('t', 'M-15-25H15V-22H-15z'),
  train: () => { // rolls in on its balls, with a puff
    const wheel = (x, y, r) => mv('turn', '--r:-300deg;--t:.9s', ball(x, y, r, true));
    return mv('enter', '--x:-5px;--t:.9s', mv('puff', '--x:6px;--y:8px;--d:.55s', C('w', 1, -24, 6)) + mv('puff', '--x:10px;--y:10px;--d:.75s', C('w', -10, -27, 4.5)) + P('y', 'M13-3L11-17H22L20-3z') + R('r', -8, -4, 33, 18, 7) + P('r', 'M-28-16H-7V16H-28z') + P('b', 'M-23-10h11V0H-23z') + P('n', 'M-32-21H-3V-15H-32z') + P('y', 'M2-4C2-12 10-12 10-4z') + flat('d', 'M-26 11H22V14H-26z') + P('e', 'M22 12L31 24H16z') +
      wheel(-18, 19, 9) + wheel(2, 21, 7) + wheel(16, 21, 7) + rod('y', 2, 'M-18 19L16 21') + dot('y', 23, 3, 3));
  },
  clean: () => // a card on the washing line: it swings, gets its tick and sparkles
    line('x', 2.2, 'M-29-20Q0-13 29-20') + mv('swing', '--r:10deg;--o:50% 0%;--t:1.2s', turn(4, 0, 0, P('w', 'M-18-16H18V24H-18z') + flat('g', 'M-14-10H14V-4H-14z') + line('s', 2.4, 'M-14 3H14M-14 10H14M-14 17H14M-4-1V20M6-1V20') + P('y', 'M-15-23h6v11h-6zM9-23h6v11H9z') + mv('wipe', '--o:0% 50%;--d:.45s;--t:.45s', line('h', 5, 'M-8 9l6 7L12 1')))) +
    mv('enter', '--y:-6px;--d:.3s', C('b', -23, 13, 5.5) + C('b', -20, 24, 3.5) + dot('w', -24.5, 11, 1.6)) + mv('star', '--d:.7s', spark('y', 23, 0, 8)) + mv('star', '--d:.9s', spark('w', 24, 18, 5)),
  bounce: () => // boing: down into the spring and up again
    mv('fade', '--d:.45s', line('w', 2.6, 'M-17-6v-9M17-6v-9M-23 0v-6M23 0v-6')) + mv('bounce', '--t:1.1s', ball(0, -17, 12)) + mv('spring', '--o:50% 100%;--t:1.1s', rod('c', 4.6, 'M-12 0H12C18 4-18 5-13 9-8 12 16 9 13 15 9 19-17 16-13 22')) + P('e', 'M-19 21H19V28H-19z') + mv('plate', '--t:1.1s', rod('y', 4, 'M-15 0H15')),
  start: () => // a golf shoe with wings: they beat and it takes off
    mv('flap', '--r:20deg;--o:100% 100%;--t:1.1s', P('w', 'M-9-3C-20-3-28-11-32-22-22-19-14-19-4-10z') + line('s', 1.8, 'M-23-15q6 6 13 8')) + mv('flap', '--r:15deg;--o:100% 70%;--t:1.1s;--d:.06s', P('w', 'M-9 4C-18 5-26 1-30-7-22-6-16-7-6-4z') + line('s', 1.8, 'M-21-2q6 3 12 3')) +
    mv('hop', '--y:5px;--d:.2s;--o:50% 100%', P('r', 'M-15 15C-13 6-14-1-10-14 0-10 3-14 6-17 11-6 17 1 27 4 33 6 32 13 31 17H-15z') + flat('w', 'M9 17Q12 5 25 3.5 33 6 32 13L31 17z') + line('w', 2.4, 'M3-3L11-7M7 3L15-1') + P('w', 'M-16 16H32V21H-16z') + P('e', 'M-13 21h5l-1 5h-3zM0 21h5l-1 5H1zM13 21h5l-1 5h-3zM24 21h5l-1 5h-3z')),
  finish: () => { // the chequered flag waves and the ball rolls home
    const [top, end] = [[-23, -26.5, -26, -23], [-26.5, -26, -23, -23]];
    const check = Array.from({ length: 16 }, (_, i) => [i % 4, i >> 2]).filter(([x, y]) => (x + y) % 2 === 0)
      .map(([x, y]) => `M${x * 11 - 15} ${top[x] + y * 7.5}L${x * 11 - 4} ${end[x] + y * 7.5}v7.5L${x * 11 - 15} ${top[x] + y * 7.5 + 7.5}z`).join('');
    return P('h', 'M-31 22Q0 12 31 22 18 31 0 31T-31 22z') + mv('flutter', '--o:0% 50%;--t:1.3s', P('w', 'M-15-23L-4-26.5 7-26 18-23H29V7H18L7 4-4 3.5-15 7z') + flat('k', check)) + rod('y', 3, 'M-17 23V-28') + mv('roll', '--x:-20px;--r:-240deg;--d:.2s;--t:.9s', ball(10, 18, 7.5));
  },
  wind: () => // the cloud blows and the ball is sent off
    mv('beat', '--o:0% 50%;--t:.8s', P('w', 'M-29 8C-35-3-26-12-19-10-17-24 3-26 6-13 14-14 18-6 14 2 13 9 8 11 2 11H-20C-25 11-27 10-29 8z') + flat('s', 'M-29 8C-31 5-31 2-30 0-20 6 4 7 15-1 13 9 8 11 2 11H-20C-25 11-27 10-29 8z') + mv('blink', '--d:.3s', dot('k', -9, -5, 2.3) + dot('k', 4, -6, 2.3)) + line('k', 2, 'M-14-10l6 1M9-12l-6 2') + dot('p', -14, 1, 3) + E('d', 9, 1.5, 3.2, 2.6)) +
    mv('wipe', '--o:0% 50%;--d:.35s;--t:.5s', line('w', 2.8, 'M17 2H29M4 18H13M-20 18H-6M-10 25H8')) + mv('roll', '--x:-18px;--r:-300deg;--d:.4s;--t:.8s', ball(23, 18, 8)),
  short: () => // the flag flies in like a dart and quivers
    P('m', 'M-15 17l-6 12h6l5-9zM15 17l6 12h-6l-5-9z') + mv('beat', '--d:.4s;--t:.5s', C('w', 0, 4, 23) + dot('r', 0, 4, 18) + dot('w', 0, 4, 12.5) + dot('r', 0, 4, 7)) + mv('enter', '--x:3px;--y:-5px;--t:.4s;--e:ease-in', mv('swing', '--r:9deg;--o:0% 100%;--d:.4s;--t:.8s', rod('w', 2.6, 'M0 4L15-24') + P('y', 'M15.5-25L31-15 13-9 9-12z'))) + dot('k', 0, 4, 2.4),
  big: () => // a cannon: a kick back and the ball is away
    mv('pop', '--d:.2s', P('y', 'M10-12L13-24 18-16 28-20 24-10 33-5 23-3 25 6 17 0z')) + mv('enter', '--x:-13px;--y:7px;--d:.2s;--t:.45s', ball(20, -9, 9)) + mv('nudge', '--x:-5px;--y:2px;--d:.15s;--t:.7s', turn(-28, -4, 6, P('e', 'M-25 0C-25-9-18-12-8-11L16-8V10L-8 14C-19 14-25 9-25 0z') + flat('c', 'M-20-5Q-14-9-6-8L13-6V-3z') + R('k', 14, -11, 6, 24, 2) + rod('e', 3, 'M-25 0h-4'))) + P('r', 'M-22 26L-8 8 8 26z') + mv('turn', '--r:110deg;--d:.15s;--t:.7s', C('m', -7, 18, 10) + C('y', -7, 18, 3) + line('t', 2, 'M-7 10v4M-7 22v4M-15 18h4M-3 18h4')),

  // greens, putts and fairways
  greens: () => // the ball rolls up to the hole, the flag flies
    P('m', 'M-31 11C-30 24-14 30 0 30S30 24 31 11z') + E('h', 0, 10, 31, 14) + oval('g', 0, 9, 25, 10) + P('t', 'M-29 15C-24 11-15 15-17 19-19 23-25 21-29 15z') + oval('k', 5, 8, 5, 2) + rod('w', 2.4, 'M5 8V-28') + mv('flutter', '--o:0% 50%;--d:.3s;--t:1.1s', P('r', 'M6.5-28q10-4 20 3-7 4-20 13z')) + mv('roll', '--x:-14px;--r:-260deg;--t:.9s', ball(-8, 8, 5.5)),
  scrambler: () => // scrambled: the egg is tossed in the pan
    mv('nudge', '--r:5deg;--o:100% 0%;--t:.9s', turn(-42, 0, 0, R('m', 17, -4.5, 19, 9, 4) + C('e', -4, 0, 25) + dot('k', -4, 0, 20.5))) + mv('toss', '--y:10px;--d:.1s;--t:1s', flat('w', 'M-20 3C-25-6-17-15-9-13-4-21 7-18 9-10 16-7 15 3 11 6 11 15 0 18-5 14-11 20-21 14-20 3z') + dot('o', -3, 0.8, 9) + dot('y', -3, 0, 9) + DIMPLES.map(([x, y]) => dot('o', -3 + x * 9, y * 9, 1.1)).join('') + dot('w', 0, -5, 1.8)) + mv('puff', '--y:8px;--d:.6s;--t:.7s', line('w', 2.4, 'M13-23q-4-4 0-8M22-18q-4-4 0-8')),
  fairway: () => { // found it: the view comes into focus
    const lens = (x) => C('k', x, 11, 15) + mv('focus', '--t:.9s;--d:.1s', at(`translate(${x} 11)`, dot('b', 0, 0, 11.5) + flat('h', 'M-11.4-1.5Q0-4 11.4-1.5A11.5 11.5 0 0 1-11.4-1.5z') + flat('g', 'M-2.5-2.6L-7 9.2Q0 13.5 7 9.2L2.5-2.6z')));
    return mv('nudge', '--y:-4px;--r:-4deg;--t:.9s', P('e', 'M-25-20H-8V0H-27zM25-20H8V0H27z') + P('c', 'M-26-27H-7V-19H-26zM26-27H7V-19H26z') + R('e', -8, -10, 16, 12, 2) + C('y', 0, -4, 3.5) + lens(-15) + lens(15) + mv('star', '--d:.8s', dot('w', -20, 5, 2.2) + dot('w', 10, 5, 2.2)));
  },
  putter: () => // too hot to hold: the flames lick and the putter swings
    mv('flicker', '--o:50% 100%;--t:1.3s', P('r', 'M-22 20C-32 5-21-4-21-16-13-12-12-6-11-2-8-10-8-18-13-28 3-22 5-10 6-4 12-6 14-11 13-17 27-5 27 12 20 20z')) + mv('flicker', '--o:50% 100%;--t:1.1s;--d:.12s', P('y', 'M-15 20C-20 9-14 5-13-2-8 2-7 5-6 8-3 3-3-4-5-11 5-5 5 5 6 9 9 7 10 4 10 1 17 8 17 15 13 20z')) +
    mv('swing', '--r:-8deg;--o:100% 0%;--t:1.1s', rod('w', 3, 'M12-9L6 18') + rod('n', 6, 'M16-29L12-10') + P('c', 'M-24 17H10Q15 17 15 22V28H-19Q-26 27-24 17z') + flat('e', 'M-23.5 23H15V28H-19Q-23 27-23.5 23z') + line('w', 2.4, 'M-8 18V22')),
  silky: () => at('scale(.93)', // the ball settles on its cushion of silk
    mv('plop', '--y:13px;--o:50% 100%;--t:.8s', ball(0, -11, 14)) + mv('squash', '--o:50% 100%;--d:.35s', P('v', 'M-30-1Q-22 6 0 2 22 6 30-1 25 12 30 26 20 21 0 24-20 21-30 26-25 12-30-1z') + flat('u', 'M-24 5Q-14 9 0 6 14 9 23 5 12 14 0 11-14 14-24 5z') + line('n', 1.8, 'M-14 20Q-6 16-3 12M14 20Q6 16 3 12') + [[-29, -2], [29, -2], [-29, 26], [29, 26]].map(([x, y]) => C('y', x, y, 3)).join('')) + mv('star', '--d:.75s', spark('w', 22, -20, 6))),
  nothree: () => C('r', 0, 0, 30) + dot('w', 0, 0, 22.5) + mv('shake', '--x:4px;--d:.45s;--t:.6s', digit(3, 'k', 0, 0, 29, 2.3)) + mv('pop', '--t:.5s', line('r', 7, 'M-17-17L17 17')), // no: the line is struck and the 3 shakes
  chipin: () => { // chips, in: the chips jump as the ball lands
    const chip = (x, y, a, h, d) => mv('hop', `--y:5px;--d:${d}s;--t:.6s`, turn(a, x, 6, R('y', x - 3.5, y, 7, h, 1) + flat('o', `M${x + 1.5} ${y + 1.5}h2v${h - 2}h-2z`)));
    return rod('w', 2.4, 'M1 6V-30') + mv('flutter', '--o:0% 50%;--d:.4s', P('r', 'M2.5-31Q10-33 18-28 12-24 2.5-19z')) + chip(-13, -15, -14, 30, 0.45) + chip(13, -14, 14, 30, 0.55) + chip(-6, -20, -5, 30, 0.5) + chip(9, -19, 7, 28, 0.6) + chip(2, -11, 2, 22, 0.4) + P('w', 'M-20 1Q0 8 20 1L15 28Q0 32-15 28z') + flat('r', 'M-17.5 10Q0 17 17.5 10L16 19Q0 26-16 19z') + mv('plop', '--y:24px;--o:50% 100%;--t:.7s', ball(-20, 23, 7));
  },
  ball: () => // an old friend: the plaster goes on, a blink, a heartbeat
    ball(0, 0, 27, true) + [[-9, -19], [0, -21], [-20, -4], [22, 4], [-17, 13], [12, 20], [2, 22]].map(([x, y]) => dot('s', x, y, 2.2)).join('') + mv('blink', '--d:.5s', eyes(-1, -2, 8, 3.4)) + line('k', 2.6, 'M-9 8Q-1 17 8 8') + dot('p', -15, 6, 3.5) + dot('p', 14, 6, 3.5) +
    mv('pop', '--d:.1s;--t:.5s', turn(35, 13, -14, R('t', 1, -19, 24, 10, 5) + [[10.5, -15.5], [15, -15.5], [10.5, -12], [15, -12]].map(([x, y]) => dot('m', x, y, 1)).join(''))) + mv('beat', '--d:.55s', P('r', 'M-22 28C-32 21-27 12-22 17-17 12-12 21-22 28z')),

  // just for fun
  snowman: () => // lifts his club and blinks
    rod('m', 2.4, 'M-16 6L-30-4M-26-1l-1-7') + mv('nudge', '--r:-22deg;--o:0% 100%;--t:1s', rod('c', 2.4, 'M16 8L28-14') + P('c', 'M27-15l-8-4 1-5 11 5-1 6z')) + ball(0, 13, 17, true) + ball(0, -11, 13, true) + P('r', 'M-12-3Q0 5 12-3L13 3Q0 10-13 3z') + mv('swing', '--r:16deg;--o:50% 0%;--d:.3s', P('r', 'M4 4h7l1 12H6z')) + mv('hop', '--y:5px;--d:.45s;--t:.6s', cap('n', 0, -18, 1.2)) + mv('blink', '--d:.5s', dot('k', -4.5, -11, 2) + dot('k', 5, -11, 2)) + P('o', 'M0-8L15-5 0-3z') + dot('k', -5, 14, 1.9) + dot('k', -5, 22, 1.9),
  donor: () => // a ball drops in, and the fish has the other for its dinner
    mv('drop', '--y:8px;--t:.6s', ball(-4, -20, 8)) + mv('pop', '--d:.35s', line('w', 2.4, 'M-16-8q-2-6-7-8M8-8q2-6 7-8')) + P('b', 'M-32 0q5-6 11 0t11 0 11 0 11 0 11 0 9 0C32 20 18 31 0 31S-32 20-32 0z') + mv('nudge', '--x:-3px;--y:-2px;--d:.35s;--t:.9s', P('o', 'M16 14L30 5V25z') + P('o', 'M-20 14C-14 3 12 2 21 14 12 26-14 25-20 14z') + P('y', 'M-3 6Q4-3 11 7z') + line('d', 2, 'M3 8q5 6 0 12M10 9q4 5 0 10') + mv('blink', '--d:.7s', dot('w', -9, 10, 3.6) + dot('k', -9.6, 10, 1.9))) + mv('gulp', '--d:.4s;--t:1s', ball(-20, 16, 7)),
  threeputt: () => // round the hole and out again
    E('g', 0, 9, 32, 21) + E('k', 0, 13, 19, 12) + flat('w', 'M-15 6.5Q0 1 15 6.5L12 11Q0 7-12 11z') + mv('swing', '--r:12deg;--o:50% 0%;--d:.5s', P('r', 'M-6 15C-6 10 9 10 9 15L10 24C10 32-5 32-5 24z') + line('d', 1.8, 'M2 16v8')) + mv('blink', '--d:.8s', dot('w', -9, -5, 4.5) + dot('w', 9, -5, 4.5) + dot('k', -7, -5, 2.3) + dot('k', 11, -5, 2.3)) + line('k', 2.2, 'M-15-11l8 1M15-12l-8 2') + mv('lip', '--t:1.1s;--e:linear', ball(23, -8, 7)) + mv('fade', '--d:.7s', line('w', 2.4, 'M17-19q-5-9-12-3M0-24q-6-7-11 0M-16-20q-6-3-9 4')),
  bogeys: () => // a train in a bad mood: it fumes
    mv('puff', '--x:5px;--y:9px;--d:.45s', C('c', -12, -23, 6)) + mv('puff', '--x:12px;--y:12px;--d:.75s', C('c', -21, -28, 4)) + mv('puff', '--x:4px;--y:12px;--d:.6s', C('c', -4, -28, 4.5)) + mv('shake', '--x:2.5px;--t:.8s', P('k', 'M-7-14L-9-24H9L7-14z') + C('e', 0, 2, 20) + dot('c', 0, 2, 15.5) + mv('blink', '--d:.7s', dot('w', -6, -2, 4.5) + dot('w', 6, -2, 4.5) + dot('k', -5, -1, 2.2) + dot('k', 5, -1, 2.2)) + mv('nudge', '--y:2px;--d:.15s', line('k', 2.8, 'M-13-7L-2-4M13-7L2-4')) + line('k', 2.8, 'M-7 10Q0 3 7 10') + P('r', 'M-24 18H24V25H-24z') + P('y', 'M-15 25H15L20 32H-20z') + line('k', 2, 'M-6 26l-2 5M6 26l2 5M0 26v5') + C('y', -19, 21.5, 3.5) + C('y', 19, 21.5, 3.5)),
  coaster: () => { // all the way up, all the way down: the car rides in over the hump
    const track = 'M-32 21C-22 22-20 0-6 0S14 26 32 13';
    return line('n', 2.6, 'M-20 11V30M-6 2V30M8 9V30M22 18V30M-20 28L-6 12 8 28') + line('k', 8, track) + line('r', 4.8, track) + line('w', 1.4, track) +
      mv('ride', '--t:1.2s;--e:ease-in-out', turn(24, -2, -2, mv('flap', '--r:14deg;--o:50% 100%;--d:.6s', rod('w', 2.6, 'M-11-11l-10-7M5-12l10-8')) + ball(-3, -14, 10, true) + eyes(-2, -17, 4, 1.8) + oval('d', -2, -11, 2.8, 3.4) + P('y', 'M-17-9H13Q12 0 8 3H-13Q-17 0-17-9z') + flat('r', 'M-15.5-6H11.5L11-3H-15z') + C('e', -10, 4, 3) + C('e', 5, 4, 3)));
  },
  mirror: () => { // two nines, the same: they come out of the mirror
    const nine = (c) => digit(9, 'k', 0, 0, 33, 3.2) + digit(9, c, 0, 0, 33, 1.9);
    return P('b', 'M3-24H29V24H3z') + flat('w', 'M9-24h7L3-4V-14zM29-10V0L9 24H3V21z') + mv('enter', '--x:11px;--t:.7s', at('translate(-16 0)', nine('w'))) + mv('enter', '--x:-11px;--t:.7s', at('translate(16 0) scale(-1 1)', nine('y'))) + rod('y', 4, 'M0-29V29') + mv('star', '--d:.6s', C('y', 0, -28, 3.5)) + mv('star', '--d:.75s', C('y', 0, 28, 3.5));
  },
  again: () => { // the same again, please: clink
    const pint = P('y', 'M-10-11H10L8 20H-8z') + flat('o', 'M4-11H10L8 20H3z') + dot('w', -4, 12, 1.4) + dot('w', -1, 4, 1.4) + dot('w', -5, 0, 1.2) + P('w', 'M-12-10C-15-18-6-20-4-17-1-22 6-20 6-17 13-19 14-11 11-10 8-8 8-3 5-3S3-9-1-9-9-7-12-10z');
    return mv('clink', '--x:-6px;--r:-10deg;--o:50% 100%', at('translate(-15 8) rotate(9)', pint)) + mv('clink', '--x:6px;--r:10deg;--o:50% 100%', at('translate(15 8) rotate(-9) scale(-1 1)', pint)) + mv('star', '--d:.4s', line('w', 2.6, 'M0-17v-9M-7-18l-5-7M7-18l5-7'));
  },

  // the Handi badges
  keeper: () => // the pencil writes the score down
    turn(-8, 0, 0, R('m', -21, -22, 38, 48, 4) + R('w', -17, -16, 30, 38, 1) + P('c', 'M-9-26H5V-17H-9z') + flat('g', 'M-17-12H13V-5H-17z') + line('s', 2.2, 'M-17-1H13M-17 6H13M-17 13H13M-8-10V21M3-10V21') + mv('wipe', '--o:0% 50%;--d:.25s;--t:.8s', line('n', 2.4, 'M-14 3h3M-5 10h5M-14 10h3M-14 17h3'))) +
    mv('write', '--t:1.1s', turn(38, 14, 4, P('y', 'M9-24H19V15L14 25 9 15z') + flat('o', 'M15.5-24H19V15H15.5z') + flat('t', 'M9 15H19L14 25z') + flat('k', 'M12 21h4L14 26z') + P('p', 'M9-30H19V-23H9z'))),
  company: () => { // the others pop up beside you
    const pal = (x, y, r, c, dir) => ball(x, y, r, true) + mv('blink', '--d:.8s', eyes(x + 1, y, r * 0.35, r * 0.15)) + line('k', 2, `M${f(x - r * 0.35)} ${f(y + r * 0.38)}q${f(r * 0.4)} ${f(r * 0.4)} ${f(r * 0.8)} 0`) + cap(c, x, y - r * 0.5, r * 0.1, dir);
    return mv('peep', '--x:8px;--y:8px;--d:.25s', pal(-18, -9, 12, 'r', -1)) + mv('peep', '--x:-8px;--y:8px;--d:.4s', pal(18, -9, 12, 'b', 1)) + mv('hop', '--y:5px;--o:50% 100%', pal(0, 15, 15, 'y', 1));
  },
  detail: () => // every dimple: the glass goes looking
    mv('sweep', '--t:1.3s;--e:ease-in-out', rod('m', 7, 'M12 12L27 27') + C('y', -5, -5, 24) + dot('w', -5, -5, 19.5) + mv('focus', '--t:1.1s;--d:.2s', [[-14, -15], [-3, -18], [8, -13], [-19, -4], [-8, -6], [3, -5], [11, -2], [-14, 6], [-3, 7], [8, 7]].map(([x, y]) => dot('s', x, y, 3.7) + dot('c', x + 0.7, y + 0.8, 2.5)).join('')) + line('b', 3, 'M-21-9Q-18-18-10-20.5')),
  pace: () => // the stopwatch: the hand flies round
    mv('wipe', '--o:100% 50%;--d:.2s;--t:.5s', line('w', 2.8, 'M-30-6H-23M-31 4H-22M-29 14H-21')) + R('r', 0, -31, 10, 7, 2) + R('s', 2.5, -25, 5, 6) + turn(42, 5, 5, R('s', 2, -24, 6, 6, 1.5)) +
    C('y', 5, 5, 23) + dot('w', 5, 5, 17.5) + spokes(12, 5, 5, (i) => line('x', i % 3 ? 1.6 : 2.6, i % 3 ? 'M0-15V-13' : 'M0-15.5V-11.5')) + flat('g', 'M5 5V-6A11 11 0 0 1 16 5z') + mv('swing', '--r:-300deg;--o:0% 100%;--t:1.2s', P('r', 'M3.6 3.6L16.5-6.5 6.4 6.4z')) + dot('k', 5, 5, 2.6),
  game: () => // the dice are thrown
    mv('roll', '--x:8px;--y:-10px;--r:200deg;--d:.12s;--t:.8s', turn(16, 18, -10, R('r', 6, -24, 24, 24, 5) + dot('w', 12.5, -17.5, 2.6) + dot('w', 23.5, -6.5, 2.6) + dot('w', 18, -12, 2.6))) +
    mv('roll', '--x:-8px;--y:-10px;--r:-200deg;--t:.8s', turn(-14, -8, 4, R('w', -28, -10, 34, 34, 7) + flat('s', 'M-28 15H6V17A7 7 0 0 1-1 24H-21A7 7 0 0 1-28 17z') + dot('r', -11, 7, 4) + [[-20, -2], [-2, -2], [-20, 15], [-2, 15]].map(([x, y]) => dot('k', x, y, 3.2)).join(''))),
  bragging: () => // the crown lands, the shades glint
    ball(0, 8, 22, true) + dot('s', -13, 20, 2) + dot('s', 1, 25, 2) + dot('s', -17, 13, 1.8) + mv('drop', '--y:9px;--d:.4s;--t:.5s', P('k', 'M-20 0H20V4C19 12 5 13 2 4H-2C-5 13-19 12-20 4z') + mv('wipe', '--o:0% 100%;--d:.5s;--t:.4s', line('b', 2.6, 'M-14 7l4-5M6 7l4-5'))) + line('k', 2.6, 'M-5 18Q5 21 11 14') + mv('drop', '--y:11px;--t:.65s', P('y', 'M-18-6L-22-27-9-18 0-30 9-18 22-27 18-6Q0-12-18-6z') + dot('r', 0, -17, 3) + dot('b', -11.5, -13, 2.2) + dot('b', 11.5, -13, 2.2)),
  collector: () => { // the cards fan out
    const card = (inside) => R('w', -13, -20, 26, 38, 3.5) + inside;
    return mv('turn', '--r:24deg;--o:80% 90%;--d:.1s', at('translate(-14 3) rotate(-24)', card(P('r', 'M0 9C-14 0-9-12 0-5 9-12 14 0 0 9z')))) + mv('turn', '--r:-24deg;--o:20% 90%;--d:.1s', at('translate(14 3) rotate(24)', card(star('y', 0, -1, 9)))) + mv('hop', '--y:4px;--d:.45s', at('translate(0 -2)', card(flat('h', 'M-9 11Q0 5 9 11V14H-9z') + rod('w', 1.8, 'M-3 9V-13') + mv('flutter', '--o:0% 50%;--d:.5s', P('r', 'M-2-14H9L6-9.5 9-5H-2z')))));
  },
  explorer: () => // the needle swings and finds north
    C('y', 0, 2, 28) + dot('w', 0, 2, 22) + spokes(8, 0, 2, (i) => (i % 2 ? dot('c', 0, -17, 1.6) : line('e', 2.6, 'M0-20V-16'))) + mv('swing', '--r:-115deg;--t:1.4s', turn(38, 0, 2, P('r', 'M-6 2L0-17 6 2z') + P('n', 'M-6 2L0 21 6 2z') + dot('w', 0, 2, 2.6))),
  home: () => // the roof goes on and the lights come on
    P('m', 'M-30 15H30L25 28 17 25 9 31 0 26-9 31-17 25-25 28z') + P('g', 'M-32 10H32V18L28 15 24 20 19 16 13 21 8 16 2 20-3 16-9 21-14 16-20 20-25 16-32 19z') + mv('rise', '--o:50% 100%;--t:.6s', R('w', -18, -9, 36, 20)) + mv('drop', '--y:12px;--d:.25s;--t:.6s', P('r', 'M12-24H19V-11H12z') + P('r', 'M-26-7L0-28 26-7Q24-3 20-5L0-20-20-5Q-24-3-26-7z')) + mv('rise', '--o:50% 100%;--d:.5s;--t:.4s', P('m', 'M-5 11V0H5V11z') + dot('y', 3, 6, 1.2)) + mv('pop', '--d:.7s;--t:.45s', R('b', -14, -4, 6, 7)) + mv('pop', '--d:.85s;--t:.45s', R('b', 9, -4, 6, 7)),
  regular: () => // sinks into the usual chair
    P('e', 'M-18 24h6v6h-6zM12 24h6v6h-6z') + P('r', 'M-19 12V-14C-19-29 19-29 19-14V12z') + [[-9, -17], [0, -20], [9, -17]].map(([x, y]) => dot('d', x, y, 1.8)).join('') + mv('plop', '--y:14px;--o:50% 100%;--t:.8s', ball(0, -2, 11, true) + mv('blink', '--d:.6s', dot('k', -4, -4, 1.6) + dot('k', 4, -4, 1.6)) + line('k', 1.8, 'M-4 1q4 4 8 0')) + mv('squash', '--o:50% 100%;--d:.35s', P('d', 'M-18 7H18V21H-18z') + flat('r', 'M-16.5 8.5H16.5V13H-16.5z')) + P('r', 'M-29 0C-29-8-17-8-17 0V25H-29zM29 0C29-8 17-8 17 0V25H29z') + dot('d', -23, 1, 3) + dot('d', 23, 1, 3),
  trot: () => // a trot: up and down, twice
    mv('trot', '--y:4px;--t:1.1s', P('m', 'M-24 29C-24 6-20-14-1-22L1-31 8-23C14-20 18-12 24-2 28 3 26 9 21 11 15 13 11 7 3 7 1 14 8 20 9 29z') + P('k', 'M-24 29C-29 6-25-17-3-24L1-21C-13-13-15 6-13 29z') + flat('w', 'M8-17C13-13 17-6 21 0L16 2C12-5 9-10 5-14z') + mv('blink', '--d:.6s', dot('k', 8, -10, 2.6) + dot('w', 8.8, -10.8, 0.9)) + dot('k', 21.5, 4, 1.5) + line('r', 3, 'M17-5L10 8M13 1L-8-4')) + mv('wipe', '--o:100% 50%;--d:.3s;--t:.5s', line('w', 2.6, 'M22 19h8M18 26h9')),
  bug: () => // the ladybird scuttles
    mv('wiggle', '--t:1.1s', mv('shake', '--x:2px;--t:.9s', line('x', 3.4, 'M-15-6L-27-13M-20 5H-31M-15 16L-26 24M15-6L27-13M20 5H31M15 16L26 24M-5-21Q-7-29-14-30M5-21Q7-29 14-30')) + C('r', 0, -15, 10) + mv('blink', '--d:.7s', eyes(0, -18, 5, 2.4)) + ball(0, 8, 21, true) + line('k', 2.4, 'M0-13V29') + [[8, -4], [14, 5], [6, 8], [12, 16], [5, 20]].map(([x, y]) => dot('c', x, y, 2.7) + dot('c', -x, y, 2.7)).join('')),
  weekender: () => // the sun comes up and the clubs rattle
    mv('enter', '--x:-6px;--y:9px;--t:.9s', C('y', 10, -9, 15) + mv('turn', '--r:-60deg;--t:1.1s', spokes(10, 10, -9, () => line('y', 3, 'M0-19V-23')))) + mv('swing', '--r:9deg;--o:50% 100%;--d:.25s', rod('c', 2.6, 'M-13-9L-16-24M-3-9V-27M4-9L9-22') + P('w', 'M-14-23l-7-4 1-4 9 3zM-5-27C-5-34 5-32 4-26z') + P('r', 'M8-20C13-27 20-22 16-17z')) + rod('m', 3.4, 'M-12-4C-25 2-25 16-13 20') + P('r', 'M-15-10H8L6 29H-13z') + flat('d', 'M3-10H8L6 29H1z') + P('w', 'M-15.5-12H8.5V-5H-15.5z') + R('w', -11, 9, 12, 14, 3) + line('s', 2, 'M-11 14H1') + mv('roll', '--x:-9px;--r:-200deg;--d:.4s', ball(20, 22, 6.5)),
  double: () => // morning turns into evening
    flat('n', 'M0-30A30 30 0 0 1 0 30z') + mv('turn', '--r:-90deg;--t:1.2s', '<circle r="30" fill="none" stroke="none"/>' + at('rotate(15)', spokes(12, 0, 0, (i) => (i > 5 ? P('y', 'M-4-19L0-30 4-19z') : '')))) + P('w', 'M0-20A20 20 0 0 1 0 20Q12 14 12 0T0-20z') + mv('star', '--d:.6s', star('y', 21, -13, 4.5)) + mv('pop', '--d:.75s', dot('w', 9, 25, 1.5)) + mv('pop', '--d:.95s;--t:.4s', dot('w', 26, 5, 1.5)) + mv('pop', '--d:.85s', dot('w', 21, 14, 1.5)) + P('y', 'M0-20A20 20 0 0 0 0 20z') + mv('blink', '--d:.7s', dot('k', -9, -5, 2.4)) + dot('o', -12, 5, 2.6) + line('k', 2.6, 'M0-30V30') + mv('pop', '--d:.15s', ball(0, 0, 8.5)),
  opener: () => // the first flower opens
    P('m', 'M-28 24Q0 15 28 24 14 31 0 31T-28 24z') + mv('rise', '--o:50% 100%;--t:.5s', rod('h', 3.6, 'M0 25C-2 16 2 12 0 4')) + mv('pop', '--o:100% 100%;--d:.2s;--t:.5s', P('g', 'M0 22C-6 10-17 8-26 12-21 21-10 25 0 22z')) + mv('pop', '--o:0% 100%;--d:.3s;--t:.5s', P('g', 'M0 19C5 7 15 4 25 7 21 17 10 22 0 19z')) + mv('bloom', '--d:.35s;--t:.8s', spokes(8, 0, -10, (i) => P(i % 2 ? 'p' : 'y', 'M0-6C-8-12-6-20 0-20S8-12 0-6z'))) + mv('pop', '--d:.75s', ball(0, -10, 9.5)),
  festive: () => // the bauble sways under its hat
    mv('swing', '--r:11deg;--o:50% 0%;--t:1.4s', line('y', 2, 'M0-34V-22') + ball(0, 9, 21) + mv('drop', '--y:9px;--t:.6s;--d:.15s', P('r', 'M-19-3C-19-20-2-30 14-23 22-20 25-13 25-8L19-9C17-12 15-12 14-11L17-2Q0-7-19-3z') + flat('d', 'M4-24.5C16-26 25-16 25-8L19-9C15-16 10-20 4-24.5z') + R('w', -23, -7, 44, 9, 4.5) + C('w', 23, -4, 5)) + P('h', 'M-2 22C2 15 10 15 14 19 11 26 3 27-2 22zM-2 22C-6 15-14 15-18 19-15 26-7 27-2 22z') + mv('beat', '--d:.7s', C('r', -4, 21, 3) + C('r', 1, 20, 3) + C('r', -1, 25, 3))),
  months: () => // the year goes round
    mv('turn', '--r:-210deg;--t:1.4s;--e:cubic-bezier(.25,.8,.3,1)', spokes(12, 0, 1, (i) => P('bbgggyyyooob'[i], `M0 0L${polar(-105, 30)}A30 30 0 0 1 ${polar(-75, 30)}z`) + dot('w', 0, -22.5, 2.6))) + mv('beat', '--d:1s;--t:.45s', ball(0, 1, 14)),
  full: () => // the flag flies and the four come in one by one
    P('h', 'M-31 22Q0 10 31 22 18 32 0 32T-31 22z') + rod('w', 3, 'M-14 20V-27') + mv('flutter', '--o:0% 50%;--t:1.3s', P('y', 'M-12.5-27H30L21-14 30-1H-12.5z') + flat('o', 'M-11-6H26.5L28.5-2.5H-11z') + mv('star', '--d:.6s', star('w', 3, -15, 8))) + mv('drop', '--y:15px;--t:.5s;--d:.1s', ball(-22, 19, 7)) + mv('drop', '--y:15px;--t:.5s;--d:.3s', ball(-7, 23, 7)) + mv('drop', '--y:15px;--t:.5s;--d:.5s', ball(9, 23, 7)) + mv('drop', '--y:15px;--t:.5s;--d:.7s', ball(23, 18, 7)),
};

const pictures = new Map(); // a picture in the colours of a grade, made once
function picture(id, grade, moves) {
  const inks = grade === 0 ? GREYS : grade === 4 ? GOLDEN : INKS;
  const key = id + (grade === 0 || grade === 4 ? grade : '');
  if (!pictures.has(key)) pictures.set(key, PICTURES[id]().replace(/~(\w)/g, (_, c) => inks[c]));
  return moves ? pictures.get(key) : pictures.get(key).replace(/<g class="pm [^>]*>/g, '<g>');
}

/* ------------------------------------------------------------- the frames */

let made = 0;
const ramp = (id, stops) => `<linearGradient id="${id}" x1="0" y1="0" x2=".75" y2="1">${stops.map(([where, c]) => `<stop offset="${where}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const SILVER = [[0, '#fbfdfe'], [0.3, '#b3c0c8'], [0.52, '#eef3f5'], [0.78, '#8d9ca6'], [1, '#d3dde2']];
const GOLD = [[0, '#fff0a8'], [0.28, '#e6a92e'], [0.5, '#ffe58a'], [0.75, '#c07d17'], [1, '#f5cc5c']];
const hex = (r) => [-90, -30, 30, 90, 150, 210].map((a) => polar(a, r));
const HEX = `M${hex(41).join('L')}z`;
const LOBES = Array.from({ length: 12 }, (_, i) => polar(i * 30 - 75, 41));
const SCALLOPS = `M${LOBES.at(-1)}${LOBES.map((p) => `A11.5 11.5 0 0 1 ${p}`).join('')}z`;
const wedges = (n, r) => Array.from({ length: n }, (_, i) => `M0 0L${polar(((i * 2 - 0.5) * 180) / n - 90, r)}A${r} ${r} 0 0 1 ${polar(((i * 2 + 0.5) * 180) / n - 90, r)}z`).join('');
const [RAYS12, RAYS16] = [wedges(12, 35.7), wedges(16, 34.5)];
const BURST = `M${points(12, 46.5, 38).join('L')}z`;

function frame(grade, group, u) {
  const [one, two, dark] = FIELDS[group];
  if (!grade) return '<circle r="44" fill="#d3dbd6"/><circle r="41" fill="#eef2ef"/>';
  if (grade === 1) return `<circle r="44.5" fill="${two}"/><circle r="42.5" fill="${one}"/><circle r="38.5" fill="none" stroke="#fff" stroke-opacity=".34" stroke-width="1.6"/>`;
  if (grade === 2) {
    const h = hex(39);
    return `<defs>${ramp(u, SILVER)}</defs><path d="${HEX}" fill="#6d7c86" stroke="#6d7c86" stroke-width="10.6" stroke-linejoin="round"/><path d="${HEX}" fill="url(#${u})" stroke="url(#${u})" stroke-width="8.4" stroke-linejoin="round"/><path d="M${h.join('L')}z" fill="${one}" stroke="#5d6c76" stroke-width="1.4" stroke-linejoin="round"/><path d="M${h.slice(2).join('L')}z" fill="${two}"/>`;
  }
  if (grade === 3) return `<defs>${ramp(u, GOLD)}</defs><path d="${SCALLOPS}" fill="url(#${u})" stroke="#96600f" stroke-width="1.2"/><circle r="38.7" fill="none" stroke="#fff3b8" stroke-opacity=".8"/><circle r="36.5" fill="${two}" stroke="#8d5a10" stroke-width="1.6"/><path d="${RAYS12}" fill="${one}"/>`;
  return `<defs>${ramp(u, GOLD)}<radialGradient id="${u}g"><stop offset="0" stop-color="#ffcf52" stop-opacity=".62"/><stop offset=".55" stop-color="#e09a26" stop-opacity=".2"/><stop offset="1" stop-color="#e09a26" stop-opacity="0"/></radialGradient></defs><path d="${BURST}" fill="#17110b" stroke="url(#${u})" stroke-width="2.4" stroke-linejoin="round"/><circle r="35.6" fill="none" stroke="url(#${u})" stroke-width="2.4"/><circle r="34.5" fill="${dark}"/><path d="${RAYS16}" fill="#ffc94d" fill-opacity=".13"/><circle r="34.5" fill="url(#${u}g)"/>`;
}

const FLAG = 'M4 14V2.5M4.5 3H12L9.6 5.2 12 7.4H4.5'; // the flag of Handi, in 16 by 16
/** That flag on a little seal at the top of the frame. */
const seal = (grade) => {
  const [ground, edge] = grade === 0 ? ['#f7f9f7', '#9ba7a0'] : grade === 4 ? ['#0a2f1e', '#ffd45c'] : ['#d6edcc', '#17492f'];
  return `<g transform="translate(0 -37)" stroke="${edge}"><circle r="9.5" fill="${ground}" stroke-width="1.6"/><path transform="translate(-6.7 -6.8) scale(.82)" d="${FLAG}" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>`;
};

/** part: how full the ring is, 0 to 1, or null for no ring. */
function badgeSVG(id, grade, group, part, moves) {
  const u = `ba${(++made).toString(36)}`;
  const handi = group === 'handi';
  const arc = (more) => `<circle class="${more}" r="51.5" fill="none" stroke-width="3.4"`;
  const ring = part === null ? '' : `${arc('bdg-track')}/>${part > 0 ? `${arc(`bdg-ring${part === 1 ? ' full' : ''}`)} stroke-linecap="round" transform="rotate(-90)"${part === 1 ? '' : ` pathLength="100" stroke-dasharray="${f(Math.max(1, part * 100))} 100"`}/>` : ''}`;
  const size = [1.04, 1.04, 0.91, 0.91, 0.9][grade] * (handi ? 0.92 : 1); // so that a picture stays inside its rim: Common has the most room
  const ink = (grade === 0 ? GREYS : grade === 4 ? GOLDEN : INKS).k;
  return `<svg viewBox="${part === null ? '-48 -48 96 96' : '-54 -54 108 108'}" focusable="false" aria-hidden="true">${ring}${frame(grade, group, u)}<g transform="translate(0 ${handi ? 3.5 : 0}) scale(${size.toFixed(2)})" stroke="${ink}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round" paint-order="stroke">${picture(id, grade, moves)}</g>${handi ? seal(grade) : ''}</svg>`;
}

/**
 * One badge. grade 0 is not earned. size: s 28 px, m 72, l 104, xl 176. The plate shows `count` from 2 up; `ring` draws the
 * ring that fills up to the next round number ('full': filled whatever the count). `quiet` hides it from a screen reader,
 * where its name stands beside it. `moves`: the parts of the picture carry their movement, for one big badge at a time.
 */
export function badgeHTML(id, { grade = 0, count = 0, ring = false, size = 'm', plate = true, quiet = false, moves = false } = {}) {
  const badge = badgeOf(id);
  if (!badge) return '';
  const g = GRADES[grade] ? grade : 0;
  const ringed = Boolean(ring) && size !== 's';
  const part = ringed ? (!g ? 0 : ring === 'full' ? 1 : ringPart(count)) : null;
  const said = quiet ? 'aria-hidden="true"' : `role="img" aria-label="${spokenBadge(id, g, count)}"`;
  const light = size === 's' || g < 3 ? '' : `<i class="bdg-${g === 3 ? 'shine' : 'glint'}"><i></i></i>`;
  const number = plate && g && count > 1 ? `<b class="bdg-n ${plateOf(count)}">×${count}</b>` : '';
  return `<span class="bdg g${g} ${size}${ringed ? ' ringed' : ''}" ${said}>${badgeSVG(id, g, badge.group, part, moves && g > 0 && size !== 's')}${light}${number}</span>`;
}

/* ---------------------------------------------------- the moment after a round */

/** When the sound starts, to match the picture, and when it closes by itself. In ms from the start. */
export const MOMENT = { 1: { sound: 0, closes: 4000 }, 2: { sound: 420, closes: 5000 }, 3: { sound: 380, closes: 7000 }, 4: { sound: 1250, closes: 9000 } };

const words = ({ id, grade, count, kind, ring }) => ({ upgrade: `Now ${GRADES[grade]}`, ring: `${badgeOf(id).name}, ${ring || count} times`, again: `Again, ${count} times now` })[kind] || 'New badge';

/** Bits that fly out. Always the same ones: nothing here is by chance. */
const bits = (n, near, far, up = 0, tag = 'div') =>
  `<${tag} class="bm-bits">${Array.from({ length: n }, (_, i) => {
    const a = i * 2.399963; // the golden angle spreads them evenly
    const r = near + (((i * 37) % 100) / 100) * (far - near);
    return `<i class="k${i % 4}" style="--x:${Math.round(Math.cos(a) * r)}px;--y:${Math.round(Math.sin(a) * r - up)}px;--r:${(i * 83) % 360}deg;--d:${(i * 47) % 260}ms"></i>`;
  }).join('')}</${tag}>`;
const dust = (n) => Array.from({ length: n }, (_, i) => `<i style="left:${f((i * 61.8 + 7) % 100)}%;--d:${-((i * 1370) % 6200)}ms;--s:${f(0.5 + ((i * 29) % 10) / 10)};--w:${((i * 53) % 60) - 30}px"></i>`).join('');
const stars = (n) => Array.from({ length: n }, (_, i) => `<circle cx="${f(((i * i * 7.31 + i * 31.7) % 100) * 4)}" cy="${f(((i * i * 3.17 + i * 57.3) % 100) * 4.2)}" r="${f(0.6 + ((i * 7) % 5) * 0.25)}" opacity="${f(0.3 + ((i * 3) % 7) / 10)}"/>`).join('');

/** The night over the last green, for a Legendary badge. */
const night = (still) => `<div class="bm-night"><svg class="bm-sky" viewBox="0 0 400 700" preserveAspectRatio="xMidYMin slice" focusable="false"><g fill="#ffe9ae">${stars(54)}</g></svg>
<svg class="bm-land" viewBox="0 0 400 170" preserveAspectRatio="xMidYMax meet" focusable="false"><path fill="#1b2440" d="M-1400 74Q-200 40-60 70T120 44 260 62 400 38 1800 60V170H-1400z"/><path fill="#121a30" d="M-1400 104Q-160 84 0 100T200 84 400 98 1800 84V170H-1400zM26 98l9-32 9 32zM44 99l7-24 7 24zM322 97l7-24 7 24z"/><path fill="#0a1020" d="M-1400 140Q0 112 200 116T1800 136V170H-1400z"/><path fill="none" stroke="#ffc94d" stroke-opacity=".5" stroke-width="1.4" d="M-1400 140Q0 112 200 116T1800 136"/>
<ellipse cx="366" cy="123" rx="9" ry="2.5" fill="#ffc94d" opacity=".55"/><path d="M366 123V70" stroke="#e9c878" stroke-width="2"/><path d="M367 70h24l-6 8 6 8h-24z" fill="#ffc94d"/></svg>${still ? '' : `<div class="bm-dust">${dust(16)}</div>`}</div>`;

const BACK = `<i class="bm-back"><svg viewBox="-48 -48 96 96" focusable="false"><path d="${HEX}" fill="#9fadb5" stroke="#6d7c86" stroke-width="10" stroke-linejoin="round"/><path d="M${hex(36).join('L')}z" fill="#c9d4d9" stroke="#eef3f5" stroke-width="2" stroke-linejoin="round"/><path transform="translate(-22 -23) scale(2.8)" d="${FLAG}" fill="none" stroke="#7b8a93" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></i>`;

/** What is behind and around the best badge, for each grade. */
const around = (grade, still) => {
  const rays = ['', '', '', '<i class="bm-rays"><i></i></i>', '<i class="bm-beams"><i></i></i><i class="bm-beams two"><i></i></i><i class="bm-halo"></i>'][grade];
  if (still || grade === 1) return rays;
  if (grade === 2) return bits(12, 62, 104);
  if (grade === 3) return `${rays}<i class="bm-wave"></i>${bits(30, 90, 170, 10)}`;
  return `${rays}<i class="bm-comet"><i></i></i><i class="bm-wave"></i><i class="bm-wave two"></i>${bits(36, 110, 230, 20)}`;
};

/** The inside of the moment. `still`: everything at once, nothing moves. */
export function momentHTML({ best, beside = [], more = 0, still = false } = {}) {
  const badge = badgeOf(best?.id);
  if (!badge || !GRADES[best.grade]) return '';
  const { id, grade, count, kind } = best;
  const big = badgeHTML(id, { grade, count, ring: kind === 'ring' && 'full', size: grade > 2 ? 'xl' : 'l', quiet: true, moves: !still });
  const others = beside.filter((b) => badgeOf(b.id));
  const side = others.map((b) => `<div>${badgeHTML(b.id, { grade: b.grade, count: b.count, quiet: true })}<span>${badgeOf(b.id).name}</span></div>`).join('');
  return `${grade === 4 ? night(still) : ''}<div class="bm-show g${grade} is-${kind}"><p class="bm-word">${words(best)}</p>
<div class="bm-stage">${around(grade, still)}<div class="bm-big">${grade === 2 && !still ? BACK : ''}<div class="bm-face">${big}</div></div></div>
<div class="bm-text"><strong class="bm-name">${badge.name}</strong><span class="bm-grade">${GRADES[grade]}</span><p class="bm-takes">${badge.takes[grade - 1] || badge.line}</p></div>
${side ? `<div class="bm-side">${side}</div>` : ''}${more > 0 ? `<p class="bm-more">${side ? 'and ' : ''}${more} more</p>` : ''}</div>`;
}

/* ---------------------------------------------- the card of one tier */

const icon = (d) => `<svg viewBox="0 0 24 24" focusable="false" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="${d}"/></svg>`;
/** The marks of a tier that is unlocked and of one that is not. */
export const TICK = icon('M5 12.5l4.5 4.5L19 7.5');
export const LOCK = icon('M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v10h-13zM12 15v2.5');

const sparkles = `<i class="bd-stars">${Array.from({ length: 14 }, (_, i) => `<i style="left:${f((i * 61.8 + 4) % 96)}%;top:${f((i * 38.3 + 9) % 92)}%;--d:-${(i * 370) % 2600}ms"></i>`).join('')}</i>`;

/**
 * The big badge of one tier on the badge's own page (js/badges-view.js), with what moves round it. The movement is in
 * css/badges.css under .bd-slide. `locked`: its real frame and a padlock, and nothing round it.
 */
export function tierArtHTML(id, { grade = 1, count = 0, locked = false } = {}) {
  const big = badgeHTML(id, { grade, count, ring: true, size: 'xl', plate: !locked, quiet: true, moves: !locked });
  if (!big) return '';
  const behind = locked ? '' : { 3: '<i class="bd-rays"><i></i></i>', 4: `<i class="bd-beams"><i></i></i><i class="bd-halo"></i>${sparkles}` }[grade] || '';
  const front = locked ? `<i class="bd-lock">${LOCK}</i>` : grade === 3 ? bits(10, 72, 98, 6, 'span') : grade === 4 ? bits(12, 74, 100, 8, 'span') : '';
  const glint = !locked && grade === 2 ? '<i class="bd-gleam"><i></i></i>' : '';
  return `<span class="bd-art">${behind}<span class="bd-tilt"><span class="bd-face">${big}${glint}</span></span>${front}</span>`;
}

/** Every id that has a picture, for the tests. */
export const DRAWN = BADGES.map((b) => b.id).filter((id) => PICTURES[id]);
