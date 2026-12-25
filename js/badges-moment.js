// The moment after a new round: the badges it earned, the best one large. momentFor() decides what is shown and is pure;
// createBadgeMoment() is the layer and its life. What is inside comes from js/badge-art.js, the sound from js/sound.js.
// Nothing here touches the document until a moment is shown (tests/badges-moment.test.js).
//
// The page that saves a new round calls adding(id) just before the write, as for the handicap celebration
// (js/celebrate-view.js). The round then appears through the database's listener, and the app calls check().
//
// `host` is what the app provides: rounds() oldest first, resultWith(rounds) (evaluate), after(fn): runs fn when no
// handicap celebration is on screen, at once if there is none

import { GRADES, badgeOf, orderOf, topGrade, isRing, nextRing } from './badge-list.js?v=20261225-18';
import { momentHTML, MOMENT } from './badge-art.js?v=20261225-18';
import { playBadge, hush } from './sound.js?v=20261225-18';
import { isRecent } from './notify.js?v=20261225-18';

const WAIT_MS = 10000; // a round that has not appeared by then gets no moment
const TOO_SOON_MS = 300; // the second half of a double tap on Save
const BESIDE = 3;
const RANK = { new: 0, upgrade: 0, ring: 1, again: 2 };

/** The highest round number passed on the way from `before` to `now`, or 0. */
function ringPassed(before, now) {
  let passed = 0;
  for (let ring = nextRing(before); ring <= now; ring = nextRing(ring)) if (isRing(ring)) passed = ring;
  return passed;
}

/**
 * { best, beside, more } for round `id`, or null when there is nothing to show. `after` and `before` are results of
 * evaluate(), with and without the round. Each badge shown is { id, grade, count, kind, ring }.
 *
 * `sameDay` are the other rounds of its date. Rounds of one day have no known order, so a badge the new round completes
 * can land on one of them: what they have now and did not have before is shown too.
 */
export function momentFor(after, before, id, sameDay = []) {
  const shown = [];
  const items = [...(after?.byRound.get(id) || [])];
  for (const other of sameDay) {
    const had = before?.byRound.get(other) || [];
    items.push(...(after?.byRound.get(other) || []).filter((x) => !had.some((h) => h.id === x.id && h.grade === x.grade)));
  }
  for (const item of items) {
    const { id: badge, grade } = item;
    const counts = after.counts[badge];
    if (!badgeOf(badge) || !counts?.[grade - 1]) continue;
    const had = before?.counts[badge];
    const count = counts[grade - 1];
    let ring = 0;
    let kind = 'again';
    if (!topGrade(had)) kind = 'new';
    else if (grade > topGrade(had)) kind = 'upgrade';
    else if (grade === topGrade(counts)) {
      ring = ringPassed(had[grade - 1], count);
      if (ring) kind = 'ring';
    }
    if (kind === 'again' && grade === 1) continue; // a Common repeat never opens a screen
    shown.push({ id: badge, grade, count, kind, ring });
  }
  if (!shown.length) return null;
  shown.sort((a, b) => RANK[a.kind] - RANK[b.kind] || b.grade - a.grade || orderOf(a.id) - orderOf(b.id));
  // one badge once: the first is the one that says most
  const [best, ...rest] = shown.filter((x, i) => shown.findIndex((y) => y.id === x.id) === i);
  return { best, beside: rest.slice(0, BESIDE), more: Math.max(0, rest.length - BESIDE) };
}

const words = ({ id, grade, count, kind, ring }) => {
  const { name } = badgeOf(id);
  if (kind === 'new') return `New badge: ${name}, ${GRADES[grade]}.`;
  if (kind === 'upgrade') return `${name} is now ${GRADES[grade]}.`;
  if (kind === 'ring') return `${name}, ${ring} times.`;
  return `${name}, ${GRADES[grade]} again, ${count} times now.`;
};

/** What a screen reader says, once. */
export function spokenMoment({ best, beside, more }) {
  const also = beside.length ? ` Also ${beside.map((x) => `${badgeOf(x.id).name}, ${GRADES[x.grade]}`).join('; ')}.` : '';
  return `${words(best)}${also}${more ? ` And ${more} more.` : ''}`;
}

/** The layer's inside. `total` is how many badges the round has, repeats too: the link to the round's page says it. */
export function layerHTML(moment, { id, total, still = false }) {
  return `<div class="bm" role="dialog" aria-modal="true" aria-label="Badges">
      <div aria-hidden="true">${momentHTML({ ...moment, still })}</div>
      <p class="sr-only" role="status"></p>
      <div class="bm-acts"><a class="link-btn" href="#rounds/${encodeURIComponent(id).replace(/'/g, '%27')}">${total > 1 ? `All ${total} badges` : 'See the round'}</a><button type="button" class="btn bm-done">Done</button></div></div>`;
}

export function createBadgeMoment(host) {
  let waiting = null; // { id, until }: the new round that is about to appear
  let open = null; // the one on screen: { close }
  let era = 0; // goes up on sign-out: what was waiting for the handicap celebration is dropped

  const failed = (error) => console.warn('no badge moment', error);

  /** Round `id` is about to be saved. One that is there already is an edit. */
  function adding(id) {
    try {
      waiting = host.rounds().some((r) => r.id === id) ? null : { id, until: Date.now() + WAIT_MS };
    } catch (error) {
      waiting = null;
      failed(error);
    }
  }

  /** The rounds changed. */
  function check() {
    if (!waiting) return;
    const { id, until } = waiting;
    if (Date.now() > until) return void (waiting = null);
    try {
      const round = host.rounds().find((r) => r.id === id);
      if (!round) return;
      waiting = null;
      if (!isRecent(round.date, Date.now())) return;
      const then = era;
      host.after(() => then === era && play(id));
    } catch (error) {
      waiting = null;
      failed(error);
    }
  }

  function play(id) {
    try {
      if (document.querySelector('.dlg-backdrop, .modal-backdrop.show')) return;
      const rounds = host.rounds();
      const round = rounds.find((r) => r.id === id);
      if (!round) return;
      const after = host.resultWith(rounds);
      const sameDay = rounds.filter((r) => r.id !== id && r.date === round.date).map((r) => r.id);
      const before = host.resultWith(rounds.filter((r) => r.id !== id));
      if (after.failed || before.failed) return;
      const moment = momentFor(after, before, id, sameDay);
      if (moment) show(id, moment, after.byRound.get(id)?.length || 0);
    } catch (error) {
      failed(error);
    }
  }

  function show(id, moment, total) {
    open?.close();
    const { grade } = moment.best;
    const still = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const { sound, closes } = MOMENT[grade];
    const previous = document.activeElement;
    const began = Date.now();
    const layer = document.createElement('div');
    layer.className = `bm-layer g${grade}${still ? ' still' : ''}`;
    layer.innerHTML = layerHTML(moment, { id, total, still });
    document.body.append(layer);
    const link = layer.querySelector('.bm-acts a');
    const done = layer.querySelector('.bm-done');
    done.focus({ preventScroll: true });

    const timers = [
      // after the dialog itself has been announced, and into an element that was there already, or it is not read
      setTimeout(() => (layer.querySelector('[role=status]').textContent = spokenMoment(moment)), 150),
      setTimeout(() => playBadge(grade), still ? 0 : sound),
      setTimeout(close, closes),
    ];

    function close() {
      if (open?.close !== close) return;
      open = null;
      timers.forEach(clearTimeout);
      document.removeEventListener('keydown', onKey, true);
      hush();
      const held = layer.contains(document.activeElement);
      layer.classList.add('leave');
      setTimeout(() => layer.remove(), still ? 0 : 180);
      // a little later: when the link closed it, the round's page is there by then
      if (held) setTimeout(() => giveBack(previous), 0);
    }
    function onKey(e) {
      if (document.querySelector('.dlg-backdrop')) return; // a message came up over it
      if (e.key === 'Escape') close();
      else if (e.key === 'Tab') (document.activeElement === done ? link : done).focus();
      else if (!e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return; // still held down from Save
      e.preventDefault();
      e.stopPropagation();
    }
    document.addEventListener('keydown', onKey, true);
    layer.addEventListener('click', (e) => {
      if (Date.now() - began > TOO_SOON_MS) close();
      else e.preventDefault(); // nor is the link followed by a second tap on Save
    });
    open = { close };
  }

  /** The focus goes back to where it was, or to the page's title when that has gone. */
  function giveBack(previous) {
    const there = (el) => el && el !== document.body && document.contains(el) && el.getClientRects().length > 0;
    const title = document.getElementById('pageTitle');
    if (there(previous)) previous.focus({ preventScroll: true });
    else if (there(title)) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    } else document.activeElement?.blur();
  }

  return {
    adding,
    check,
    close: () => open?.close(),
    reset() {
      era++;
      waiting = null;
      open?.close();
    },
  };
}
