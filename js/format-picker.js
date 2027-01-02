// The window for choosing the game a group plays and setting it up: the sides, the handicap shots, and what each outcome pays.
// js/live-start.js and js/live-view.js open it with show(options):
//   game          { type, pairs, on, wolfFirst, points } or null for just scoring; `on` is the handicap switch, and `wolfFirst`
//                 is only there when the wolf tees off first, `points` when they are not the usual ones (see js/formats.js)
//   seats         one object per player, in the order of the card. Done writes the choices back into them:
//                   name
//                   handicap, mode   the text in the field, and how it was worked out (see toShots in js/formats.js)
//                   typed            somebody typed it here, so nothing else may fill it in
//                   shots, byHand    shots that were set with − and +, instead of worked out from the handicap
//                   side             0 or 1, in games with two sides
//   holes         9 or 18
//   locked        a score is in: nobody may change to a scramble or away from it, or change its teams
//   shotsFor(seat, place)   the shots for that seat's handicap on that player's tees, or null
//   done(game)    the choice, in the same form as `game`
// The points have a window of their own, which js/live-start.js also opens by itself: points({ type, holes, points, done(points) }).
// Closing a window in any other way changes nothing. `host` is { open(id), close(id), closeHelp() }.

import { FORMATS, GROUPS, LEAST_SHOTS, MOST_SHOTS, OUTCOMES, formatOf, fits, hasPoints, hasShots, inPairs, mayPair, newFormat, number, ownPointsLine, pointsOf, readFormat, toShots, writePoints } from './formats.js?v=20270102-1';
import { ALLOWANCE, teamShots } from './scramble.js?v=20270102-1';
import { RATING_MIN, blockFor, effectiveRating } from './courses.js?v=20270102-1';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const listed = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
/** Opens the rules of a game in a window (js/app.js hears it), with the `points` its group chose. */
export const rulesButton = (type, name, points = '') => `<button type="button" class="link-btn gm-rules" data-game-rules="${type}"${points ? ` data-game-points="${esc(points)}"` : ''} aria-haspopup="dialog" aria-label="Rules of ${esc(name)}">Rules</button>`;

/* ------------------------------------------------------------- the seats */

/** A handicap as the field shows it. */
export const handicapText = (value) => (typeof value === 'number' && Number.isFinite(value) ? String(Math.round(value * 10) / 10) : '');

/** What was typed as a number: whole or with one decimal. Golfers write a handicap below 0 as "+2". Null for anything else. */
export const readHandicap = (text) => (/^[-+]?\d{1,2}([.,]\d)?$/.test(String(text ?? '').trim()) ? Number(String(text).trim().replace(',', '.').replace('+', '-')) : null);

/**
 * The shots for 18 holes that a seat's handicap gives on `tee`. `mine` is null for anybody but the owner, whose own
 * ratings count. For the others the rating table is not known: the only one the tees have, or else the owner's.
 */
export function shotsOnTee({ handicap, mode }, tee, { ratingSet, mine = null, owner = false }) {
  const one = ['men', 'women'].filter((set) => blockFor(tee, set));
  const rated = tee ? effectiveRating(tee, !owner && one.length === 1 ? one[0] : ratingSet || 'men', owner ? mine : null) : null;
  // Handi only takes ratings for 18 holes (RATING_MIN), but the par of nine-hole tees can be for nine
  const par = rated?.par && rated.par < RATING_MIN ? rated.par * 2 : rated?.par;
  return toShots({ handicap: readHandicap(handicap), mode, rating: rated?.rating, slope: rated?.slope, par });
}

const evenSides = (seats) => seats.length === 4 && seats.every((x) => x.side === 0 || x.side === 1) && seats.filter((x) => x.side).length === 2;

/**
 * The game as the card keeps it, from the choice and its seats, or null. `marks` are kept when they still belong to it.
 * `lastWolf` is false only for a card that began wolf before the last two holes went by points.
 */
export function buildFormat(game, seats, { holes, nineIndex = false, marks = null, lastWolf = true, shotsFor }) {
  if (!game) return null;
  const at = { players: seats.length, holes };
  const format = newFormat(game.type, { ...at, pairs: game.pairs, nineIndex, wolfFirst: game.wolfFirst, lastWolf, points: game.points });
  if (format.sides && evenSides(seats)) format.sides = seats.map((x) => x.side);
  if (format.marks && marks) format.marks = marks;
  if (game.on && hasShots(game.type)) format.shots = seats.map((x, p) => (x.byHand ? x.shots : shotsFor(x, p)));
  return readFormat(format, at);
}

/** The names of players whose shots are not known yet. */
export const withoutShots = (game, seats, shotsFor) =>
  game?.on && hasShots(game.type) ? seats.filter((x, p) => (x.byHand ? x.shots : shotsFor(x, p)) === null).map((x) => x.name) : [];

/**
 * Scramble: the shots of each team and how they are worked out, in one line. `shots` are those of the players for 18 holes, null while
 * one is not known, and `sides` who plays together, or null for one team.
 */
export function teamShotsLine(shots, sides, names) {
  const teams = sides ? [0, 1].map((s) => shots.map((_, p) => p).filter((p) => sides[p] === s)) : [shots.map((_, p) => p)];
  const percent = ALLOWANCE[teams[0].length].map((n) => `${n}%`);
  const how = `${listed(percent)} of ${sides ? 'their' : 'your'} shots, the lowest first`;
  if (shots.includes(null)) return `The team${sides ? 's get' : ' gets'} ${how}.`;
  const given = teams.map((team) => teamShots(team.map((p) => shots[p])));
  return sides ? `Shots for 18 holes: ${teams.map((team, t) => `${listed(team.map((p) => names[p]))} ${given[t]}`).join('; ')}. That is ${how}.` : `The team gets ${given[0]} for 18 holes: ${how}.`;
}

/* ------------------------------------------------------------ the window */

export function createFormatPicker(host) {
  const box = document.getElementById('formatBody');
  const points = createPointsWindow(host);
  const $ = (id) => document.getElementById(id);
  let o = null;
  let game = { type: '', pairs: false, on: false };
  let seats = [];
  let others = false; // the folded games are open
  let error = '';

  const shotsOf = (p) => (seats[p].byHand ? seats[p].shots : o.shotsFor(seats[p], p));
  const chosen = () => (game.type ? { type: game.type, pairs: mayPair(game.type, seats.length) && game.pairs, on: hasShots(game.type) && game.on, ...(game.type === 'wolf' && game.wolfFirst ? { wolfFirst: true } : {}), ...(game.points ? { points: game.points } : {}) } : null);
  const team = () => game.type === 'scramble';
  const isLocked = () => Boolean(o.locked) && o.game?.type === 'scramble';
  const twoSides = () => inPairs(game.type, seats.length) || (mayPair(game.type, seats.length) && game.pairs);

  /* ---- what a game needs */

  function sidesHTML() {
    const side = (n) => `<div class="fp-side">${seats.map((x, p) => (x.side === n ? `<button type="button" data-format-side="${p}" aria-label="${esc(x.name)}, move to the other side">${esc(x.name)}</button>` : '')).join('')}</div>`;
    return `<div class="fp-sides" role="group" aria-label="The two sides. Tap a player to move them across">${side(0)}<span>v</span>${side(1)}</div>`;
  }

  const pairsHTML = () =>
    `<div class="rs-seg lv-wide" role="group" aria-label="${team() ? 'One team or two' : 'Alone or in pairs'}">${(team() ? [[false, 'One team'], [true, 'Two against two']] : [[false, 'Everybody alone'], [true, 'In pairs']]).map(([v, name]) => `<button type="button" class="${game.pairs === v ? 'on' : ''}" aria-pressed="${game.pairs === v}" data-format-pairs="${v ? 1 : ''}">${name}</button>`).join('')}</div>`;

  const wolfTeeHTML = () =>
    `<div class="fp-tee"><span id="fpTee">The wolf tees off</span><div class="rs-seg lv-wide" role="group" aria-labelledby="fpTee">${[[false, 'Last'], [true, 'First']].map(([v, name]) => `<button type="button" class="${Boolean(game.wolfFirst) === v ? 'on' : ''}" aria-pressed="${Boolean(game.wolfFirst) === v}" data-format-wolf="${v ? 1 : ''}">${name}</button>`).join('')}</div></div>`;

  function pointsHTML() {
    const own = ownPointsLine(game);
    return `<div class="fp-points"><button type="button" class="btn" data-format-points aria-haspopup="dialog">Customise points</button><small>${own ? `Custom points: ${esc(own)}` : 'The usual points'}</small></div>`;
  }

  const shown = (n) => (n === null ? '–' : n);
  const shotRow = (x, p) => {
    const n = shotsOf(p);
    return `<li class="fp-seat"><strong>${esc(x.name)}</strong><div class="fp-hands"><div class="fp-hand"><label for="fpHandicap${p}">Handicap</label><input id="fpHandicap${p}" class="field" data-format-handicap="${p}" inputmode="decimal" maxlength="5" autocomplete="off" enterkeyhint="done" value="${esc(x.handicap)}" aria-label="Handicap of ${esc(x.name)}"></div>
      <div class="fp-hand"><span>Shots</span><div class="lv-step" role="group" aria-label="Shots for ${esc(x.name)}"><button type="button" data-format-shots="${p}" data-by="-1" aria-label="One less">−</button><output data-format-out="${p}" class="${n === null ? 'none' : ''}">${shown(n)}</output><button type="button" data-format-shots="${p}" data-by="1" aria-label="One more">+</button></div></div></div></li>`;
  };

  const shotsHTML = () =>
    `<label class="toggle"><input type="checkbox" data-format-switch${game.on ? ' checked' : ''}><span><strong>Handicap shots</strong><span class="hint">Everybody on the card sees the shots.</span></span></label>${game.on ? `<ul class="fp-seats">${seats.map(shotRow).join('')}</ul>${team() ? `<p class="hint" data-format-team>${esc(teamLine())}</p>` : ''}` : ''}`;
  const teamLine = () => teamShotsLine(seats.map((_, p) => shotsOf(p)), twoSides() ? seats.map((x) => x.side) : null, seats.map((x) => x.name));

  function setupHTML() {
    const parts = [mayPair(game.type, seats.length) && !isLocked() ? pairsHTML() : '', twoSides() && !isLocked() ? sidesHTML() : '', game.type === 'wolf' ? wolfTeeHTML() : '', hasPoints(game.type) ? pointsHTML() : '', hasShots(game.type) ? shotsHTML() : '', team() ? '<p class="hint">It is a team score, so it is not added to your rounds.</p>' : ''].join('');
    return parts && `<div class="fp-setup">${parts}</div>`;
  }

  /* ---- the list */

  function tile(f, needs = '') {
    const on = game.type === f.type;
    return `<li class="fp-game${on ? ' on' : ''}"><div class="fp-tile"><button type="button" data-format="${f.type}" aria-pressed="${on}"${needs ? ' disabled' : ''}><strong>${esc(f.name)}</strong><small>${esc(f.line)}</small>${needs ? `<small class="fp-needs">${esc(needs)}</small>` : ''}</button>${rulesButton(f.type, f.name, on ? game.points : '')}</div>${on ? setupHTML() : ''}</li>`;
  }

  function render() {
    const at = { players: seats.length, holes: o.holes };
    const stays = isLocked();
    const can = FORMATS.filter((f) => fits(f.type, at) === true && (!stays || f.type === 'scramble'));
    const cannot = stays ? [] : FORMATS.filter((f) => !can.includes(f));
    const late = (f) => (o.locked && !stays && f.type === 'scramble' ? 'Only before the first score' : '');
    const none = !game.type;
    const old = $('fpList')?.scrollTop || 0;
    box.innerHTML = `<div class="fp-list" id="fpList">${stays ? '<p class="hint">Scores are in, so this round stays a scramble with the same teams.</p>' : `<ul><li class="fp-game${none ? ' on' : ''}"><div class="fp-tile"><button type="button" data-format="" aria-pressed="${none}"><strong>Just score</strong></button></div></li></ul>`}
      ${GROUPS.map((g) => [g, can.filter((f) => f.group === g)]).filter(([, list]) => list.length).map(([g, list]) => `<h3>${g}</h3><ul>${list.map((f) => tile(f, late(f))).join('')}</ul>`).join('')}
      ${cannot.length ? `<details class="fold fp-others"${others ? ' open' : ''}><summary>With other numbers of players</summary><ul>${cannot.map((f) => tile(f, fits(f.type, at))).join('')}</ul></details>` : ''}</div>
      <div class="rs-error" id="fpError" role="alert"${error ? '' : ' hidden'}>${esc(error)}</div>
      <div class="pk-foot"><span id="fpChosen" role="status">${esc(formatOf(game.type)?.name || 'Just score')}</span><button type="button" class="btn primary" data-format-done>Done</button></div>`;
    $('fpList').scrollTop = old;
  }

  /** Redraws, with the keyboard focus back on what was pressed. */
  function redraw(again) {
    error = '';
    host.closeHelp();
    render();
    box.querySelector(again)?.focus({ preventScroll: true });
  }

  /** The numbers of the shots, without touching a field that is being typed in. */
  function paintShots() {
    seats.forEach((x, p) => {
      const out = box.querySelector(`[data-format-out="${p}"]`);
      if (!out) return;
      const n = shotsOf(p);
      out.textContent = shown(n);
      out.classList.toggle('none', n === null);
    });
    const line = box.querySelector('[data-format-team]');
    if (line) line.textContent = teamLine();
  }

  /* ---- taps */

  function choose(type) {
    if (type === game.type) return;
    game.type = type;
    game.points = ''; // they belonged to the other game
    if (!evenSides(seats)) seats.forEach((x, p) => (x.side = p < 2 ? 0 : 1));
    redraw(`[data-format="${type}"]`);
    box.querySelector('.fp-game.on')?.scrollIntoView({ block: 'nearest' });
  }

  /** The tapped player changes sides, and the last of the others there comes back. The owner only moves when tapped. */
  function moveSide(p) {
    const back = seats.findLastIndex((x) => x.side !== seats[p].side);
    seats[back].side = seats[p].side;
    seats[p].side = 1 - seats[p].side;
    redraw(`[data-format-side="${p}"]`);
  }

  function stepShots(p, by) {
    const now = shotsOf(p);
    seats[p].shots = now === null ? 0 : Math.min(MOST_SHOTS, Math.max(LEAST_SHOTS, now + by));
    seats[p].byHand = true;
    paintShots();
    fail('');
  }

  const choosePoints = () => points.show({
    type: game.type,
    holes: o.holes,
    points: game.points,
    done(chosenPoints) {
      game.points = chosenPoints;
      redraw('[data-format-points]');
    },
  });

  function fail(message) {
    error = message;
    $('fpError').textContent = message;
    $('fpError').hidden = !message;
  }

  function done() {
    const missing = withoutShots(chosen(), seats, o.shotsFor);
    if (missing.length) {
      const p = seats.findIndex((_, i) => shotsOf(i) === null);
      fail(`Enter a handicap or the shots for ${listed(missing)}.`);
      box.querySelector(`[data-format-handicap="${p}"]`)?.focus();
      return;
    }
    seats.forEach(({ seat, handicap, mode, typed, shots, byHand, side }) => Object.assign(seat, { handicap, mode, typed, shots, byHand, side }));
    host.close('formatOverlay');
    o.done(chosen());
  }

  box.addEventListener('click', (evt) => {
    const hit = (name) => evt.target.closest(`[data-format${name}]`);
    let el;
    if ((el = hit(''))) choose(el.dataset.format);
    else if ((el = hit('-side'))) moveSide(Number(el.dataset.formatSide));
    else if ((el = hit('-pairs'))) {
      game.pairs = Boolean(el.dataset.formatPairs);
      redraw(`[data-format-pairs="${el.dataset.formatPairs}"]`);
    } else if ((el = hit('-wolf'))) {
      game.wolfFirst = Boolean(el.dataset.formatWolf);
      redraw(`[data-format-wolf="${el.dataset.formatWolf}"]`);
    } else if ((el = hit('-shots'))) stepShots(Number(el.dataset.formatShots), Number(el.dataset.by));
    else if (hit('-points')) choosePoints();
    else if (hit('-done')) done();
  });
  box.addEventListener('change', (evt) => {
    if (!('formatSwitch' in evt.target.dataset)) return;
    game.on = evt.target.checked;
    redraw('[data-format-switch]');
    box.querySelector('.fp-seats')?.scrollIntoView({ block: 'nearest' });
  });
  box.addEventListener('input', (evt) => {
    const p = evt.target.dataset.formatHandicap;
    if (p === undefined) return;
    Object.assign(seats[p], { handicap: evt.target.value, mode: 'differential', typed: true, byHand: false });
    paintShots();
    fail('');
  });
  box.addEventListener('keydown', (evt) => {
    if (evt.key === 'Enter' && evt.target.dataset.formatHandicap) evt.target.blur();
  });
  box.addEventListener('toggle', (evt) => evt.target.matches('.fp-others') && (others = evt.target.open), true);
  box.addEventListener('scroll', () => host.closeHelp(), { capture: true, passive: true });

  return {
    show(options) {
      o = options;
      game = { type: '', pairs: false, on: false, ...o.game };
      seats = o.seats.map((seat) => ({ ...seat, seat }));
      if (!evenSides(seats)) seats.forEach((x, p) => (x.side = p < 2 ? 0 : 1));
      others = false;
      error = '';
      box.innerHTML = '';
      render();
      host.open('formatOverlay');
      box.querySelector('.fp-game.on')?.scrollIntoView({ block: 'nearest' });
    },
    /** A friend's handicap arrived, or the tees: fills in what nobody has typed. */
    refresh() {
      if (!o) return;
      seats.forEach((x, p) => {
        const { typed, handicap, mode } = x.seat;
        if (x.typed || typed || x.handicap === handicap) return;
        Object.assign(x, { handicap, mode });
        const field = box.querySelector(`[data-format-handicap="${p}"]`);
        if (field) field.value = handicap;
      });
      paintShots();
    },
    points: points.show,
    reset() {
      points.reset();
      o = null;
      seats = [];
      box.innerHTML = '';
      host.close('formatOverlay');
    },
  };
}

/* ---------------------------------------------- the window of the points */

/** What each outcome of a game pays, with − and +. The host is that of the game window, which it opens over. */
function createPointsWindow(host) {
  const box = document.getElementById('pointsBody');
  let o = null;
  let values = [];

  const usual = () => OUTCOMES[o.type].map((x) => x.value);
  const own = () => writePoints(o.type, values) !== '';

  function row(x, k) {
    if (x.holes && x.holes !== o.holes) return ''; // not in a round of nine holes
    const id = `ppName${k}`;
    return `<li class="fp-seat"><div class="pp-name"><strong id="${id}">${esc(x.label)}</strong><small>${x.each ? 'Each player. ' : ''}Usually ${number(x.value)}</small></div><div class="lv-step" role="group" aria-labelledby="${id}"><button type="button" data-points-step="${k}" data-by="-1" aria-label="Less">−</button><output data-points-out="${k}"></output><button type="button" data-points-step="${k}" data-by="1" aria-label="More">+</button></div></li>`;
  }

  /** The numbers alone, so that the button being tapped is still there. */
  function paint() {
    OUTCOMES[o.type].forEach((x, k) => {
      const out = box.querySelector(`[data-points-out="${k}"]`);
      if (!out) return;
      out.textContent = number(values[k]);
      out.classList.toggle('changed', values[k] !== x.value);
    });
    // not `disabled`: that would take the keyboard focus away from it
    box.querySelector('[data-points-usual]').setAttribute('aria-disabled', String(!own()));
  }

  function step(k, by) {
    const { low, high, step: size } = OUTCOMES[o.type][k];
    values[k] = Math.min(high, Math.max(low, values[k] + by * size));
    paint();
  }

  box.addEventListener('click', (evt) => {
    const el = evt.target.closest('button');
    if (!el || !o) return;
    if (el.dataset.pointsStep) step(Number(el.dataset.pointsStep), Number(el.dataset.by));
    else if ('pointsUsual' in el.dataset) {
      values = usual();
      paint();
    } else if ('pointsDone' in el.dataset) {
      const { type, done } = o;
      host.close('pointsOverlay');
      done(writePoints(type, values));
    }
  });

  return {
    show(options) {
      o = options;
      values = Object.values(pointsOf(o));
      document.getElementById('pointsTitle').textContent = `Points for ${formatOf(o.type).name}`;
      box.innerHTML = `<ul class="fp-seats pp-list">${OUTCOMES[o.type].map(row).join('')}</ul><div class="pk-foot"><button type="button" class="link-btn" data-points-usual>Back to the usual points</button><button type="button" class="btn primary" data-points-done>Done</button></div>`;
      paint();
      host.open('pointsOverlay');
      box.querySelector('.pp-list').scrollTop = 0;
      box.querySelector('[data-points-step]').focus({ preventScroll: true });
    },
    reset() {
      o = null;
      box.innerHTML = '';
      host.close('pointsOverlay');
    },
  };
}
