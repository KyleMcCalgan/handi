// "What do I hit?": the one club finder, used on the Yardage book page and in the pop-up behind the button on Home.
//
// host: { clubs() -> clubs in metres, or null while they load, unit() -> 'm' | 'yd', openBook?() }
// With `openBook`, a player with no distances yet gets a button that goes to the yardage book.

import { WINDS, MISSES, fromMetres, toMetres, playsLike, shotsFor } from './yardage.js?v=20261223-14';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const RISES = [20, 10, 5, 0, -5, -10, -20];
const MAX_TARGET = 700;

export function createClubFinder(root, host) {
  root.innerHTML = `<div class="est-fields">
      <label class="formfield"><span class="cf-label">Distance to target</span><input type="number" class="field cf-target" inputmode="numeric" min="1" max="${MAX_TARGET}" /></label>
      <label class="formfield"><span>Wind</span><select class="field cf-wind">${WINDS.map((w) => `<option value="${w.key}">${w.label}</option>`).join('')}</select></label>
      <label class="formfield"><span>Height</span><select class="field cf-rise"></select></label>
    </div><div class="est-out" aria-live="polite"></div>`;
  const target = root.querySelector('.cf-target');
  const wind = root.querySelector('.cf-wind');
  const rise = root.querySelector('.cf-rise');
  const out = root.querySelector('.est-out');
  let filledFor = ''; // the unit the boxes were last filled for

  const dist = (metres) => `${fromMetres(metres, host.unit())} ${host.unit()}`;
  function away(diff) {
    const n = Math.abs(fromMetres(diff, host.unit()));
    return n ? `${n} ${host.unit()} ${diff < 0 ? 'short' : 'past'}` : 'On the number';
  }

  function resultHTML() {
    const clubs = host.clubs();
    if (!clubs) return '<p class="hint">Your clubs have not loaded yet.</p>';
    if (!shotsFor(clubs, 0).length) {
      return `<p class="hint">Add distances to your clubs first.</p>${host.openBook ? '<button type="button" class="btn small" data-cf-book>Open yardage book</button>' : ''}`;
    }
    const n = Number(target.value);
    if (!target.value.trim()) return '<p class="hint">Enter the distance to your target.</p>';
    if (!Number.isFinite(n) || n < 1 || n > MAX_TARGET) return `<p class="hint">Enter a distance from 1 to ${MAX_TARGET}.</p>`;
    const plays = playsLike(toMetres(n, host.unit()), { wind: wind.value, rise: toMetres(Number(rise.value), host.unit()) });
    const shots = shotsFor(clubs, plays);
    const [best, ...others] = shots;
    const carries = shots.map((s) => s.carry);
    const notes = [
      fromMetres(plays, host.unit()) === n ? '' : `Plays like ${dist(plays)}.`,
      plays > Math.max(...carries) + 5 ? 'That is further than your longest shot.' : plays < Math.min(...carries) - 5 ? 'That is shorter than your shortest swing.' : '',
      best.swing.key === 'full' && best.club.total !== null ? `Runs out to about ${dist(best.club.total)}.` : '',
      best.club.miss ? `Your usual miss is ${MISSES[best.club.miss].toLowerCase()}.` : '',
    ].filter(Boolean);
    return `<div class="projection"><div class="projection-label">${best.swing.name}</div><div class="big">${esc(best.club.name)}</div><div class="callout">${dist(best.carry)} · ${away(best.diff)}</div>
        ${notes.length ? `<p>${notes.join(' ')}</p>` : ''}${best.club.notes ? `<p>${esc(best.club.notes)}</p>` : ''}</div>
      ${others.length ? `<div class="section-label">Next closest</div>${others
        .slice(0, 3)
        .map((s) => `<div class="score-row"><div class="sr-main"><strong>${esc(s.club.name)}</strong><span class="hint">${s.swing.name} · ${away(s.diff)}</span></div><b class="sr-value">${dist(s.carry)}</b></div>`)
        .join('')}` : ''}`;
  }
  const render = () => (out.innerHTML = resultHTML());

  /** Call when the player's clubs or unit change. A distance already typed is converted to the new unit. */
  function refresh() {
    const unit = host.unit();
    if (filledFor !== unit) {
      const typed = Number(target.value);
      if (filledFor && target.value && Number.isFinite(typed)) target.value = String(fromMetres(toMetres(typed, filledFor), unit));
      filledFor = unit;
      root.querySelector('.cf-label').textContent = `Distance to target (${unit})`;
      const chosen = rise.value || '0';
      rise.innerHTML = RISES.map((n) => `<option value="${n}">${n ? `${Math.abs(n)} ${unit} ${n > 0 ? 'uphill' : 'downhill'}` : 'Level'}</option>`).join('');
      rise.value = chosen;
    }
    render();
  }

  /** Forgets what was typed, for the next player. */
  function reset() {
    target.value = '';
    wind.value = 'none';
    if (filledFor) rise.value = '0';
    out.innerHTML = '';
  }

  root.addEventListener('input', render);
  root.addEventListener('click', (e) => e.target.closest('[data-cf-book]') && host.openBook());
  return { refresh, reset };
}
