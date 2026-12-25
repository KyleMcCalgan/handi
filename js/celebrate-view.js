// The celebration when a new round lowers the handicap: a ball rolls into the hole while the number counts down.
// Whether it plays, and how, is decided in js/celebrate.js.
//
// The page that saves a new round calls adding(id) just before the write. The round then appears through the database's
// listener, with or without a connection, and the app calls check(). Nothing waits for any of this: it is a layer over
// the page the player is taken to, it closes itself, and a tap, Escape or the button closes it sooner.
//
// `host` is what the app provides: rounds() oldest first, settings(), strokeIndexOf(round)

import { dropFrom, planFor, spokenResult } from './celebrate.js?v=20261225-11';
import { soundOn, setSound, wake, hush, playDrop } from './sound.js?v=20261225-11';

const WAIT_MS = 10000; // a round that has not appeared by then is not celebrated any more
const TOO_SOON_MS = 300; // the second half of a double tap on Save
const SAVES = '#roundSave, [data-live-done], [data-join=add]'; // the buttons that can save a new round

const flecks = (n) =>
  Array.from({ length: n }, (_, i) => {
    const angle = Math.PI * (0.12 + (0.76 * (i + 0.5)) / n);
    const far = 34 + ((i * 17) % 28);
    return `<rect class="c${i % 3}" x="-2" y="-2" width="4" height="${i % 2 ? 4 : 6}" rx="1" style="--x:${(Math.cos(angle) * far).toFixed(1)}px;--y:${(-Math.sin(angle) * far).toFixed(1)}px;--r:${(i * 67) % 360}deg"/>`;
  }).join('');

const scene = (low) => `<svg class="cel-scene" viewBox="0 0 320 128" preserveAspectRatio="xMidYMax slice" focusable="false">
  <circle class="cel-sun" cx="78" cy="42" r="19"/>
  <path class="cel-hill" d="M0 84Q70 48 150 74T320 58V128H0z"/>
  <path class="cel-green" d="M0 102Q160 76 320 96V128H0z"/>
  <g transform="translate(222 97)">
    <ellipse class="cel-cup" rx="10" ry="3.4"/>
    <path class="cel-pole" d="M0 0V-62"/>
    <path class="cel-flag" d="M0-62L27-52L0-42z"/>
    ${low ? '<ellipse class="cel-ring" rx="13" ry="5"/>' : ''}
    <g class="cel-flecks">${flecks(low ? 22 : 9)}</g>
    <g class="cel-roll"><circle class="cel-ball" cy="-4" r="5"/></g>
  </g></svg>`;

export function createCelebration(host) {
  let waiting = null; // { id, until }: the new round that is about to appear
  let open = null; // the one on screen: { close }
  let queued = []; // what waits until no celebration is on screen

  /** Round `id` is about to be saved. One that is there already is an edit. */
  function adding(id) {
    waiting = host.rounds().some((r) => r.id === id) ? null : { id, until: Date.now() + WAIT_MS };
  }

  /** The rounds changed. */
  function check() {
    if (!waiting) return;
    const { id, until } = waiting;
    if (Date.now() > until) return void (waiting = null);
    try {
      const rounds = host.rounds();
      if (!rounds.some((r) => r.id === id)) return;
      waiting = null;
      const drop = dropFrom(rounds, id, host.settings(), host.strokeIndexOf);
      if (drop && !document.querySelector('.dlg-backdrop, .modal-backdrop.show')) show(drop);
    } catch (error) {
      waiting = null;
      console.warn('no celebration', error);
    }
  }

  /** Runs `fn` once no celebration is on screen: at once when there is none. */
  function after(fn) {
    if (open) queued.push(fn);
    else fn();
  }

  function show(drop) {
    open?.close(true);
    const { from, to, by, low } = drop;
    const still = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const { steps, landed, closes } = planFor(drop, { still });
    const previous = document.activeElement;
    const began = Date.now();
    const layer = document.createElement('div');
    layer.className = `cel-backdrop${low ? ' low' : ''}${still ? ' still' : ''}`;
    layer.style.setProperty('--landed', landed + 'ms');
    layer.innerHTML = `<div class="cel" role="dialog" aria-modal="true" aria-label="Handicap">
      <div aria-hidden="true">${scene(low)}
        <div class="cel-text"><strong>${low ? 'New personal low' : 'Your handicap is down'}</strong>
          <div class="cel-number">${(still ? to : from).toFixed(1)}</div>
          <span class="cel-by">${by.toFixed(1)} lower than ${from.toFixed(1)}</span></div></div>
      <p class="sr-only" role="status"></p>
      <button type="button" class="btn cel-done">Done</button></div>`;
    document.body.append(layer);
    const number = layer.querySelector('.cel-number');
    const done = layer.querySelector('.cel-done');
    done.focus({ preventScroll: true });

    const timers = [
      // after the dialog itself has been announced, and into an element that was there already, or it is not read
      setTimeout(() => (layer.querySelector('[role=status]').textContent = spokenResult(drop)), 150),
      ...steps.map(({ value, at }) => setTimeout(() => (number.textContent = value.toFixed(1)), at)),
      setTimeout(() => layer.classList.add('landed'), landed),
      setTimeout(close, closes),
    ];
    playDrop({ ticks: steps.slice(0, -1).map((s) => s.at), landed, low });

    function close(replaced = false) {
      if (open?.close !== close) return;
      open = null;
      timers.forEach(clearTimeout);
      document.removeEventListener('keydown', onKey, true);
      hush();
      const held = layer.contains(document.activeElement);
      layer.classList.add('leave');
      setTimeout(() => layer.remove(), still ? 0 : 180);
      if (held) giveBack(previous);
      // after the focus has gone back, so that what comes next can take it
      if (replaced !== true) queued.splice(0).forEach((fn) => fn());
    }
    function onKey(e) {
      if (document.querySelector('.dlg-backdrop')) return; // a message came up over it
      if (e.key === 'Escape') close();
      else if (e.key === 'Tab') done.focus();
      else if (!e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return; // still held down from Save
      e.preventDefault();
      e.stopPropagation();
    }
    document.addEventListener('keydown', onKey, true);
    layer.addEventListener('click', () => Date.now() - began > TOO_SOON_MS && close());
    open = { close };
  }

  /** The focus goes back to where it was. Saving leaves the page the button was on, so mostly that is the new page's title. */
  function giveBack(previous) {
    const there = (el) => el && el !== document.body && document.contains(el) && el.getClientRects().length > 0;
    const title = document.getElementById('pageTitle');
    if (there(previous)) previous.focus({ preventScroll: true });
    else if (there(title)) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    } else document.activeElement?.blur();
  }

  function init() {
    // an iPhone only allows the sound when it is asked for inside the tap itself
    document.addEventListener('click', (e) => e.target.closest?.(SAVES) && wake(), true);
    const toggle = document.getElementById('soundToggle');
    toggle.checked = soundOn();
    toggle.addEventListener('change', () => setSound(toggle.checked));
  }

  return {
    init,
    adding,
    check,
    after,
    close: () => open?.close(),
    reset() {
      waiting = null;
      queued = [];
      open?.close();
    },
  };
}
