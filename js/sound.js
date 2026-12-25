// Handi's few sounds, made with the Web Audio API, so there are no files and they work with no signal.
//
// Phones only allow sound that starts in a tap: call wake() inside it, and play afterwards. Sound is never needed, so
// anything that goes wrong here is silent. The on/off choice is about this device and stays on it.

const KEY = 'handi.sound';
const LATE_MS = 1200; // audio that starts later than this stays quiet
const REST_MS = 15000; // the audio is put to sleep again after this, to save the battery

let chosen = null; // for where nothing can be stored
let ctx = null;
let playing = null; // the volume of what is playing
let turn = 0; // goes up when something else plays, or nothing any more
let rest = 0;

export function soundOn() {
  try {
    return (chosen ?? localStorage.getItem(KEY)) !== 'off';
  } catch {
    return true;
  }
}

export function setSound(on) {
  chosen = on ? 'on' : 'off';
  try {
    localStorage.setItem(KEY, chosen);
  } catch {
    /* storage blocked: it lasts until Handi closes */
  }
  if (!on) hush();
}

/** Call inside a tap that may lead to a sound. */
export function wake() {
  if (!soundOn()) return;
  try {
    if (!ctx) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      if (navigator.audioSession) navigator.audioSession.type = 'ambient'; // the player's music goes on, and the silent switch counts
      ctx = new Context();
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    clearTimeout(rest);
    rest = setTimeout(() => ctx.suspend().catch(() => {}), REST_MS);
  } catch {
    /* no sound */
  }
}

/** Stops what is playing, without a click. */
export function hush() {
  turn++;
  try {
    playing?.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
  } catch {
    /* no sound */
  }
  playing = null;
}

function note(at, { pitch, to = pitch, length, volume, type = 'sine' }) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(pitch, at);
  if (to !== pitch) osc.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + Math.min(0.012, length / 3));
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(playing);
  osc.start(at);
  osc.stop(at + length + 0.02);
}

const [C5, E5, G5, C6, E6, G6] = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];

/** Short ticks at `ticks` (ms from now), then a ball dropping into the cup and a chime at `landed`. `low`: a richer chime. */
export function playDrop({ ticks = [], landed = 0, low = false }) {
  if (!soundOn() || !ctx) return;
  hush();
  const mine = ++turn;
  if (ctx.state === 'running') return void score(ticks, landed, low);
  // a phone can take a moment to start the audio after the tap: join in where the picture is by then
  const asked = Date.now();
  const start = () => {
    const late = Date.now() - asked;
    if (mine === turn && late < LATE_MS) score(ticks.filter((ms) => ms >= late).map((ms) => ms - late), Math.max(0, landed - late), low);
  };
  try {
    ctx.resume().then(start, () => {});
  } catch {
    /* no sound */
  }
}

function score(ticks, landed, low) {
  try {
    playing = ctx.createGain();
    playing.gain.value = 0.55;
    playing.connect(ctx.destination);
    const now = ctx.currentTime + 0.02;
    ticks.forEach((ms, i) => note(now + ms / 1000, { pitch: 1500 - (i / ticks.length) * 600, length: 0.035, volume: 0.07, type: 'triangle' }));
    const end = now + landed / 1000;
    if (ticks.length) note(end, { pitch: 340, to: 150, length: 0.11, volume: 0.3 });
    const chime = low ? [[C5, 0], [E5, 0.09], [G5, 0.18], [C6, 0.27], [E6, 0.42], [G6, 0.42]] : [[G5, 0], [C6, 0.13]];
    chime.forEach(([pitch, after], i) => {
      const last = i >= chime.length - (low ? 3 : 1);
      note(end + 0.1 + after, { pitch, length: last ? 1.1 : 0.5, volume: low ? 0.13 : 0.16 });
      note(end + 0.1 + after, { pitch: pitch * 2, length: 0.25, volume: 0.025 }); // a little brightness, like a bell
    });
  } catch {
    /* no sound */
  }
}

// what each grade of badge plays, [pitch, seconds after the start]: a Common badge is quiet
const BADGE_TUNES = {
  2: { notes: [[G5, 0], [C6, 0.09]], ring: 0.45 },
  3: { notes: [[C5, 0], [E5, 0.11], [G5, 0.22], [C6, 0.33], [E6, 0.5]], ring: 0.9 },
  4: { notes: [[C5, 0], [G5, 0], [C5, 0.18], [E5, 0.3], [G5, 0.42], [C6, 0.54], [G5, 0.8], [C6, 0.95], [E6, 1.1], [G6, 1.1]], ring: 1.6 },
};

/** The sound of a badge of grade 1 to 4: short for Rare, longer for Epic, the longest for Legendary. */
export function playBadge(grade) {
  const tune = BADGE_TUNES[grade];
  if (!tune || !soundOn() || !ctx) return;
  hush();
  const mine = ++turn;
  if (ctx.state === 'running') return void fanfare(tune);
  const asked = Date.now();
  try {
    ctx.resume().then(() => mine === turn && Date.now() - asked < LATE_MS && fanfare(tune), () => {});
  } catch {
    /* no sound */
  }
}

function fanfare({ notes, ring }) {
  try {
    playing = ctx.createGain();
    playing.gain.value = 0.55;
    playing.connect(ctx.destination);
    const now = ctx.currentTime + 0.02;
    notes.forEach(([pitch, after], i) => {
      const length = i >= notes.length - 2 ? ring : 0.4;
      note(now + after, { pitch, length, volume: 0.13 });
      note(now + after, { pitch: pitch * 2, length: 0.2, volume: 0.022 }); // a little brightness, like a bell
    });
  } catch {
    /* no sound */
  }
}
