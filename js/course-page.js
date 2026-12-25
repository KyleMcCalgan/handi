// One course on a page of its own, with everything about it in one place. The list that leads here is js/course-library.js.
//
//   #courses/<id>               opens on My stats, or on Tees where the player has no rounds yet
//   #courses/<id>/stats         your record there, putts, fairways and greens beside your usual ones, and every hole
//   #courses/<id>/tees          its tee sets and their ratings; /tees/<tee> is the page of one (js/course-tees.js)
//   #courses/<id>/scorecard     par and stroke of each hole
//
// The numbers come only from your own rounds; the sums are in js/hole-totals.js (pure, unit-tested).
//
// app.js passes in through `host`:
//   context()         the signed-in player (see courseContext), or null
//   rounds()          every round, oldest first     venueOf(id)   the course's id after merges
//   venue(id)         the course, if it has loaded  parsOf(round) its 18 pars, or null
//   go({ id, tab, tee }, 'push' | 'replace')   change the address, which calls show() again
//   addRound(preset), goSettings(), fire(promise, what), toast(text), esc, dateShort

import * as cd from './course-data.js?v=20261225-12';
import { createCourseTees } from './course-tees.js?v=20261225-12';
import { tag } from './course-forms.js?v=20261225-12';
import { holeTotals, usableRounds, hasShots, usualMiss, compareHere, courseRecord, courseHoles, holeExtremes, ENOUGH_ROUNDS } from './hole-totals.js?v=20261225-12';
import { fairwayPicture, missText, percent, plural } from './shot-panel.js?v=20261225-12';

const signed = (n, digits = 1) => {
  const text = n.toFixed(digits);
  return Number(text) === 0 ? 'E' : (n > 0 ? '+' : '−') + text.replace('-', '');
};
const AGAINST_PAR = { '-2': 'eagle', '-1': 'birdie', 0: 'par', 1: 'bogey', 2: 'double bogey' };
const ARROW = { left: '←', right: '→' };
const KIND = {
  putts: { title: 'Putts', show: (v, perHole) => v.toFixed(perHole ? 2 : 1), unit: (perHole) => (perHole ? 'a hole' : 'a round') },
  fairways: { title: 'Fairways', show: percent, unit: () => 'hit' },
  greens: { title: 'Greens', show: percent, unit: () => 'in regulation' },
};
const VERDICT = { better: ['good', '▲ Better here'], worse: ['bad', '▼ Worse here'], same: ['', 'About the same'] };

const box = (n, label, sub = '') => `<div class="statbox"><div class="n">${n}</div><div class="l">${label}</div>${sub ? `<div class="l sub">${sub}</div>` : ''}</div>`;
const panel = (title, sub, body) => `<div class="panel"><div class="panel-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div></div>${body}</div>`;

const TABS = [['stats', 'My stats'], ['tees', 'Tees'], ['scorecard', 'Scorecard']];

export function createCoursePage(root, host) {
  const e = host.esc;
  // `tab` is empty until one is chosen; `open` is the tee set whose page is showing; `tee` narrows the statistics
  const state = { id: '', tab: '', open: '', tee: '', includeAll: false, hole: 0, asked: '', loaded: '', failed: false, typed: false, fromTees: false };
  let drawn = ''; // the page as it was last drawn
  const venueNow = () => host.venue(state.id);
  const playedHere = () => {
    const id = host.venueOf(state.id);
    return host.rounds().filter((r) => r.courseId && host.venueOf(r.courseId) === id);
  };
  const tees = createCourseTees(host, {
    root,
    redraw: (selector) => (selector ? redraw(selector) : render({ force: true })),
    current: () => {
      const venue = venueNow();
      return { venue, tee: venue && state.open ? cd.getTee(venue.id, state.open) : null };
    },
  });

  function compare(here) {
    const rows = compareHere(here, holeTotals(usableRounds(host.rounds(), state.includeAll), host.parsOf));
    if (!rows.length) {
      return `<div class="empty">No putts or fairways recorded here yet. Add them to a round under Edit round, Hole by hole, or score your next round live.</div>`;
    }
    const few = rows.some((r) => !r.verdict && r.usual !== null);
    return `<div class="cp-compare">${rows
      .map((r) => {
        const k = KIND[r.kind];
        const [tone, text] = VERDICT[r.verdict] || [];
        return `<div class="cp-vs"><div class="cp-vs-head"><strong>${k.title}</strong>${text ? `<span class="cp-verdict ${tone}">${text}</span>` : ''}</div>
          <div class="cp-vs-nums"><div><b>${k.show(r.here, r.perHole)}</b><span>${k.unit(r.perHole)} here</span></div><div class="usual"><b>${r.usual === null ? '—' : k.show(r.usual, r.perHole)}</b><span>${r.usual === null ? 'only played here' : 'usually'}</span></div></div>
          <div class="hint">${plural(r.rounds, 'round')} here</div></div>`;
      })
      .join('')}</div>${few ? `<p class="hint">Better or worse is shown from ${ENOUGH_ROUNDS} rounds here and ${ENOUGH_ROUNDS} elsewhere.</p>` : ''}`;
  }

  function extremes(holes) {
    const x = holeExtremes(holes);
    if (!x) return '';
    const list = (title, tone, items) =>
      `<div class="cp-ext ${tone}"><h3>${title}</h3><ol>${items
        .map((h) => `<li><button type="button" data-cp-hole="${h.hole}" data-cp-jump><span class="cp-flag">${h.hole}</span><span>${h.par ? `par ${h.par}` : `hole ${h.hole}`}</span><b>${signed(h.average)}</b></button></li>`)
        .join('')}</ol></div>`;
    return `<div class="cp-exts">${list('Hardest', 'hard', x.hardest)}${list('Easiest', 'easy', x.easiest)}</div>`;
  }

  function holeDetail(h) {
    const boxes = [];
    if (h.rounds) boxes.push(box(signed(h.average), 'average against par', plural(h.rounds, 'round')), box(AGAINST_PAR[h.best] ? AGAINST_PAR[h.best].replace(/^./, (c) => c.toUpperCase()) : signed(h.best, 0), 'best'));
    if (h.putts.of) boxes.push(box(h.putts.average.toFixed(1), 'putts', `${plural(h.putts.of, 'round')} · ${h.putts.three ? plural(h.putts.three, 'three-putt') : 'no three-putts'}`));
    if (h.greens.of) boxes.push(box(`${h.greens.hit} of ${h.greens.of}`, 'greens in regulation'));
    if (h.lost.of) boxes.push(box(h.lost.balls, h.lost.balls === 1 ? 'ball lost' : 'balls lost', plural(h.lost.of, 'round')));
    const drive = h.fairways.of ? `<div class="cp-drive">${fairwayPicture(h.fairways)}<p class="sp-line">${missText(h.fairways)}</p></div>` : '';
    return `<div class="cp-detail" id="cpHole${h.hole}"><div class="stats-auto">${boxes.join('')}</div>${drive}</div>`;
  }

  function holeTable(holes) {
    const has = {
      par: holes.some((h) => h.par),
      score: holes.some((h) => h.rounds),
      putts: holes.some((h) => h.putts.of),
      fairway: holes.some((h) => h.fairways.of),
      lost: holes.some((h) => h.lost.of),
    };
    if (!has.score && !has.putts && !has.fairway && !has.lost) return '';
    const averages = holes.filter((h) => h.rounds).map((h) => h.average);
    const low = Math.min(0, ...averages);
    const span = Math.max(1, ...averages) - low;
    const at = (v) => ((v - low) / span) * 100;
    const bar = (h) => {
      if (!h.rounds) return '<span class="cp-bar"></span><span class="cp-num">–</span>';
      const [from, to] = [Math.min(0, h.average), Math.max(0, h.average)].map(at);
      return `<span class="cp-bar" aria-hidden="true"><i class="${h.average < 0 ? 'under' : ''}" style="left:${from}%;width:${Math.max(to - from, 2)}%"></i></span><span class="cp-num"><span class="sr-only">average against par </span>${signed(h.average)}</span>`;
    };
    const fairway = (h) => {
      if (!h.fairways.of) return '<span class="cp-fw">–</span>';
      const miss = usualMiss(h.fairways);
      return `<span class="cp-fw"><span class="sr-only">fairways hit </span>${percent(h.fairways.rate)}${miss ? `<em aria-label="usual miss ${miss}">${ARROW[miss]}</em>` : ''}</span>`;
    };
    const widths = ['44px', has.score ? 'minmax(0, 1fr) 40px' : '', has.putts ? (has.score ? '36px' : '1fr') : '', has.fairway ? (has.score ? '56px' : '1fr') : ''].filter(Boolean).join(' ');
    const head = `<div class="cp-row cp-cols" aria-hidden="true"><span>Hole</span>${has.score ? '<span class="wide2">Against par</span>' : ''}${has.putts ? '<span class="cp-num">Putts</span>' : ''}${has.fairway ? '<span class="cp-num">Fairway</span>' : ''}</div>`;
    const rows = holes
      .map((h) => {
        const open = state.hole === h.hole;
        const known = h.rounds || h.putts.of || h.fairways.of || h.lost.of;
        return `<button type="button" class="cp-row${open ? ' open' : ''}" data-cp-hole="${h.hole}" aria-expanded="${open}"${known ? '' : ' disabled'}><span class="cp-hole"><b><span class="sr-only">Hole </span>${h.hole}</b>${h.par ? `<small>par ${h.par}</small>` : ''}</span>${has.score ? bar(h) : ''}${has.putts ? `<span class="cp-num"><span class="sr-only">putts </span>${h.putts.of ? h.putts.average.toFixed(1) : '–'}</span>` : ''}${has.fairway ? fairway(h) : ''}</button>${open && known ? holeDetail(h) : ''}`;
      })
      .join('');
    const arrows = holes.some((h) => usualMiss(h.fairways)) ? '<p class="hint">An arrow is the side you usually miss.</p>' : '';
    return `<div class="cp-holes" style="--cp-cols:${widths}">${head}${rows}</div>${arrows}`;
  }

  /** The course and its tee sets are read once for each visit; the page is drawn again when they arrive. */
  function load() {
    const { id } = state;
    state.asked = id;
    state.failed = false;
    cd.loadVenue(id)
      .then((v) => v && cd.loadTees(id))
      .catch((error) => {
        console.warn('could not load the course', id, error);
        if (state.id === id) state.failed = true;
      })
      .then(() => {
        if (state.id !== id) return;
        state.loaded = id;
        render();
      });
  }

  /** Data arrives in pieces: what looks the same is left alone, so nothing is replaced under a finger. */
  function draw(html, force) {
    if (force || html !== drawn) root.innerHTML = drawn = html;
  }

  function render({ force = false } = {}) {
    const c = host.context();
    if (!state.id || !c) return;
    // news from the database never replaces a form that is being filled in
    if (!force && (state.typed || document.activeElement?.closest?.('form') && root.contains(document.activeElement))) return;
    if (state.asked !== state.id) load();
    state.typed = false;
    const venue = venueNow();
    const played = playedHere();
    const back = (label, attr) => `<button type="button" class="link-btn back-link" ${attr}>‹ ${e(label)}</button>`;
    const loading = state.loaded !== state.id;

    if (!venue && !played.length) {
      const what = loading ? '<p>Loading…</p>' : state.failed ? '<h2>Could not load this course</h2><p>Check your connection and try again.</p><button type="button" class="btn" data-cp-retry>Try again</button>' : '<h2>Course not found</h2><p>It may have been removed from the library.</p>';
      draw(`<div class="rd"><div class="rd-bar">${back('Courses', 'data-view="courses"')}</div><div class="panel welcome">${what}</div></div>`, force);
      return;
    }
    const name = venue ? venue.name : played[played.length - 1].course || 'Unknown course';

    const tee = venue && state.open ? cd.getTee(venue.id, state.open) : null;
    if (tee) {
      draw(`<div class="rd cp">
        <div class="rd-bar">${back(name, 'data-cp-up')}</div>${tees.teePage(venue, tee)}</div>`, force);
      return;
    }

    const tab = state.open ? 'tees' : state.tab || (played.length ? 'stats' : 'tees');
    const starred = venue && c.myCourses.has(venue.id);
    const about = venue ? [venue.town, venue.country, venue.createdBy && venue.createdBy === c.uid ? 'Added by you' : ''].filter(Boolean).join(' · ') : '';
    const missing = `<div class="panel empty">${loading ? 'Loading…' : state.failed ? 'Could not load this course. Check your connection. <button type="button" class="link-btn" data-cp-retry>Try again</button>' : 'This course is no longer in the library.'}</div>`;
    const body = tab === 'stats' ? stats(played) : !venue || (loading && tab === 'tees' && !cd.getTees(venue.id).length) || state.failed ? missing : tab === 'tees' ? tees.teesTab(venue) : tees.cardTab(venue);
    draw(`<div class="rd cp">
      <div class="rd-bar">${back('Courses', 'data-view="courses"')}${venue ? `<button type="button" class="btn" data-cp-star aria-pressed="${starred}">${starred ? '★ Starred' : '☆ Star'}</button>` : ''}</div>
      <section class="panel co-head">
        <h2 class="rd-course">${e(name)}</h2>
        <div class="hint">${venue ? tag(venue.source) : ''} ${e(about)}</div>
        ${venue ? '<button type="button" class="btn primary" data-cp-add>Add round</button>' : ''}
      </section>
      <div class="tabbar co-tabs" role="tablist" aria-label="${e(name)}">${TABS.map(([key, label]) => `<button type="button" role="tab" class="${key === tab ? 'active' : ''}" data-cp-tab="${key}" aria-selected="${key === tab}">${label}</button>`).join('')}</div>
      ${body}</div>`, force);
  }

  /** The My stats tab: the player's own numbers at this course. */
  function stats(played) {
    if (!played.length) return '<div class="panel empty">Your numbers for this course appear once you have added a round here.</div>';
    const newest = [...played].reverse();
    const teeSets = [...new Map(newest.filter((r) => r.teeId).map((r) => [r.teeId, r.tee || 'Other'])).entries()];
    if (state.tee && !teeSets.some(([tee]) => tee === state.tee)) state.tee = '';
    const mine = state.tee ? played.filter((r) => r.teeId === state.tee) : played;
    const used = usableRounds(mine, state.includeAll);
    const rec = courseRecord(mine, state.includeAll);
    const pars = host.parsOf(newest[0]);
    const holes = courseHoles(used, pars);
    const scored = used.filter((r) => r.holeScores).length;
    const chip = (tee, label) => `<button type="button" class="chip${state.tee === tee ? ' on' : ''}" data-cp-tee="${e(tee)}" aria-pressed="${state.tee === tee}">${e(label)}</button>`;
    const others = mine.some((r) => r.holes !== 9 && !r.qualifying);
    const left = [rec.nine ? '9-hole' : '', others && !state.includeAll ? 'non-qualifying' : ''].filter(Boolean).join(' and ');
    const table = holeTable(holes);
    const noPars = pars ? '' : '<p class="hint">This course has no scorecard yet, so pars are not shown and par 3s may be counted as fairways. <button type="button" class="link-btn" data-cp-pars>Add the pars</button></p>';
    const extra = extremes(holes);
    const waiting = extra || !scored || scored >= ENOUGH_ROUNDS ? '' : `<p class="hint">Your hardest and easiest holes appear after ${ENOUGH_ROUNDS} rounds with hole scores. You have ${scored}.</p>`;
    return `<section class="panel cp-hero">
        ${teeSets.length > 1 ? `<div class="chips" role="group" aria-label="Tee set">${chip('', 'All tees')}${teeSets.map(([tee, label]) => chip(tee, label)).join('')}</div>` : teeSets.length ? `<div class="hint">${e(teeSets[0][1])} tees</div>` : ''}
        <div class="cp-kpis">
          <div><b>${rec.average === null ? '—' : rec.average.toFixed(1)}</b><span>average</span>${rec.averageOver === null ? '' : `<span>${signed(rec.averageOver)} to par</span>`}</div>
          <div><b>${rec.best ?? '—'}</b><span>best</span></div>
          <div><b>${rec.played}</b><span>${rec.played === 1 ? 'round' : 'rounds'}</span></div>
        </div>
        <div class="hint">Last played ${e(host.dateShort(rec.last))}${left ? ` · average and best from ${plural(rec.counted, 'round')}, without ${left} rounds` : ''}</div>
      </section>
      ${others ? `<label class="toggle"><input type="checkbox" data-cp-all${state.includeAll ? ' checked' : ''}><span>Include non-qualifying rounds</span></label>` : ''}
      ${panel('Here against your usual', '', compare(holeTotals(used, host.parsOf)))}
      ${table ? panel('Hole by hole', scored ? `Averages over ${plural(scored, 'round')} with hole scores. Tap a hole for more.` : 'Tap a hole for more.', extra + waiting + table + (used.some(hasShots) || scored ? noPars : '')) : ''}`;
  }

  /** A redraw replaces the control that was used, so the focus is put back on it. */
  function redraw(selector) {
    render({ force: true });
    root.querySelector(selector)?.focus({ preventScroll: true });
  }

  root.addEventListener('click', (evt) => {
    const hit = (s) => evt.target.closest(s);
    let el;
    if (hit('[data-cp-add]')) host.addRound({ venueId: host.venueOf(state.id), teeId: state.tee });
    else if (hit('[data-cp-star]')) {
      const { id } = venueNow();
      host.fire(cd.setStar(host.context().uid, id, !host.context().myCourses.has(id)), 'update your courses');
    } else if ((el = hit('[data-cp-tab]'))) {
      host.go({ id: state.id, tab: el.dataset.cpTab }, 'replace'); // tabs are one page: Back returns to the list
      root.querySelector('.co-tabs .active')?.focus({ preventScroll: true });
    } else if ((el = hit('[data-open-tee]'))) {
      host.go({ id: state.id, tab: 'tees', tee: el.dataset.openTee }, 'push');
      state.fromTees = true;
    } else if (hit('[data-cp-up]')) {
      if (state.fromTees) window.history.back();
      else host.go({ id: state.id, tab: 'tees' }, 'replace');
    } else if (hit('[data-cp-pars]')) {
      host.go({ id: state.id, tab: 'scorecard' }, 'replace');
      tees.leave({ editCard: true });
      render({ force: true });
    } else if (hit('[data-cp-retry]')) {
      state.asked = state.loaded = '';
      render({ force: true });
    } else if (hit('[data-go-settings]')) host.goSettings();
    else if ((el = hit('[data-cp-tee]'))) {
      state.tee = el.dataset.cpTee;
      redraw('[data-cp-tee].on');
    } else if ((el = hit('[data-cp-hole]'))) {
      const hole = Number(el.dataset.cpHole);
      const jump = el.hasAttribute('data-cp-jump');
      state.hole = state.hole === hole && !jump ? 0 : hole;
      redraw(`.cp-row[data-cp-hole="${hole}"]`);
      if (jump) root.querySelector(`.cp-row[data-cp-hole="${hole}"]`)?.scrollIntoView?.({ block: 'center' });
    } else tees.click(evt);
  });
  root.addEventListener('submit', tees.submit);
  root.addEventListener('input', (evt) => {
    if (evt.target.closest('form')) state.typed = true;
  });
  root.addEventListener('change', (evt) => {
    if (!evt.target.matches('[data-cp-all]')) return tees.change(evt);
    state.includeAll = evt.target.checked;
    redraw('[data-cp-all]');
  });

  return {
    /** Opens a course: { id, tab?, tee? }, as in its address. */
    show({ id, tab = '', tee = '' } = {}) {
      if (id && id !== state.id) Object.assign(state, { id, tee: '', hole: 0, asked: '', loaded: '' });
      if (state.failed) state.asked = state.loaded = '';
      Object.assign(state, { tab: TABS.some(([key]) => key === tab) ? tab : '', open: tee, fromTees: false });
      tees.leave();
      render({ force: true });
    },
    render,
    reset() {
      Object.assign(state, { id: '', tab: '', open: '', tee: '', includeAll: false, hole: 0, asked: '', loaded: '', failed: false, typed: false, fromTees: false });
      tees.reset();
      drawn = '';
      root.innerHTML = '';
    },
  };
}
