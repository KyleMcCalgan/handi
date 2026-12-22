// One of your courses on a page of its own (#courses/<id>): your record there, putts, fairways and greens beside your
// usual ones, the hardest and easiest holes, and every hole. Only from your own rounds; the course library itself is
// js/course-library.js. The sums are in js/hole-totals.js (pure, unit-tested).
//
// app.js passes in through `host`:
//   rounds()          every round, oldest first     venueOf(id)   the course's id after merges
//   venue(id)         the course, if it has loaded  parsOf(round) its 18 pars, or null
//   addRound(preset), addPars(venueId), esc, dateShort

import { holeTotals, usableRounds, hasShots, usualMiss, compareHere, courseRecord, courseHoles, holeExtremes, ENOUGH_ROUNDS } from './hole-totals.js?v=20261223-1';
import { fairwayPicture, missText, percent, plural } from './shot-panel.js?v=20261223-1';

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

export function createCoursePage(root, host) {
  const e = host.esc;
  const state = { id: '', tee: '', includeAll: false, hole: 0 };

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
    const drive = h.fairways.of ? `<div class="cp-drive">${fairwayPicture(h.fairways)}<p class="sp-line">${missText(h.fairways)}</p></div>` : '';
    return `<div class="cp-detail" id="cpHole${h.hole}"><div class="stats-auto">${boxes.join('')}</div>${drive}</div>`;
  }

  function holeTable(holes) {
    const has = {
      par: holes.some((h) => h.par),
      score: holes.some((h) => h.rounds),
      putts: holes.some((h) => h.putts.of),
      fairway: holes.some((h) => h.fairways.of),
    };
    if (!has.score && !has.putts && !has.fairway) return '';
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
        const known = h.rounds || h.putts.of || h.fairways.of;
        return `<button type="button" class="cp-row${open ? ' open' : ''}" data-cp-hole="${h.hole}" aria-expanded="${open}"${known ? '' : ' disabled'}><span class="cp-hole"><b><span class="sr-only">Hole </span>${h.hole}</b>${h.par ? `<small>par ${h.par}</small>` : ''}</span>${has.score ? bar(h) : ''}${has.putts ? `<span class="cp-num"><span class="sr-only">putts </span>${h.putts.of ? h.putts.average.toFixed(1) : '–'}</span>` : ''}${has.fairway ? fairway(h) : ''}</button>${open && known ? holeDetail(h) : ''}`;
      })
      .join('');
    const arrows = holes.some((h) => usualMiss(h.fairways)) ? '<p class="hint">An arrow is the side you usually miss.</p>' : '';
    return `<div class="cp-holes" style="--cp-cols:${widths}">${head}${rows}</div>${arrows}`;
  }

  function render() {
    if (!state.id) return;
    const id = host.venueOf(state.id);
    const venue = host.venue(id);
    const played = host.rounds().filter((r) => r.courseId && host.venueOf(r.courseId) === id);
    const back = `<div class="rd-bar"><button type="button" class="link-btn back-link" data-view="courses">‹ Courses</button>${venue || played.length ? '<div class="rd-actions"><button type="button" class="btn" data-cp-add>Add round</button></div>' : ''}</div>`;
    if (!played.length) {
      root.innerHTML = `<div class="rd">${back}<div class="panel welcome"><h2>${venue ? e(venue.name) : 'No rounds here'}</h2><p>Your numbers for this course appear once you have added a round here.</p></div></div>`;
      return;
    }
    const newest = [...played].reverse();
    const tees = [...new Map(newest.filter((r) => r.teeId).map((r) => [r.teeId, r.tee || 'Other'])).entries()];
    if (state.tee && !tees.some(([tee]) => tee === state.tee)) state.tee = '';
    const mine = state.tee ? played.filter((r) => r.teeId === state.tee) : played;
    const used = usableRounds(mine, state.includeAll);
    const rec = courseRecord(mine, state.includeAll);
    const pars = host.parsOf(newest[0]);
    const holes = courseHoles(used, pars);
    const scored = used.filter((r) => r.holeScores).length;
    const chip = (tee, name) => `<button type="button" class="chip${state.tee === tee ? ' on' : ''}" data-cp-tee="${e(tee)}" aria-pressed="${state.tee === tee}">${e(name)}</button>`;
    const others = mine.some((r) => r.holes !== 9 && !r.qualifying) && !state.includeAll;
    const left = [rec.nine ? '9-hole' : '', others ? 'non-qualifying' : ''].filter(Boolean).join(' and ');
    const table = holeTable(holes);
    const noPars = pars ? '' : `<p class="hint">This course has no scorecard yet, so pars are not shown and par 3s may be counted as fairways. <button type="button" class="link-btn" data-cp-pars>Add the pars</button></p>`;
    const extra = extremes(holes);
    const waiting = extra || !scored || scored >= ENOUGH_ROUNDS ? '' : `<p class="hint">Your hardest and easiest holes appear after ${ENOUGH_ROUNDS} rounds with hole scores. You have ${scored}.</p>`;

    root.innerHTML = `<div class="rd cp">${back}
      <section class="panel cp-hero">
        <div class="rd-when">Your rounds at</div>
        <h2 class="rd-course">${e(venue ? venue.name : newest[0].course || 'Unknown course')}</h2>
        ${tees.length > 1 ? `<div class="chips" role="group" aria-label="Tee set">${chip('', 'All tees')}${tees.map(([tee, name]) => chip(tee, name)).join('')}</div>` : tees.length ? `<div class="hint">${e(tees[0][1])} tees</div>` : ''}
        <div class="cp-kpis">
          <div><b>${rec.average === null ? '—' : rec.average.toFixed(1)}</b><span>average</span>${rec.averageOver === null ? '' : `<span>${signed(rec.averageOver)} to par</span>`}</div>
          <div><b>${rec.best ?? '—'}</b><span>best</span></div>
          <div><b>${rec.played}</b><span>${rec.played === 1 ? 'round' : 'rounds'}</span></div>
        </div>
        <div class="hint">Last played ${e(host.dateShort(rec.last))}${left ? ` · average and best from ${plural(rec.counted, 'round')}, without ${left} rounds` : ''}</div>
      </section>
      ${mine.some((r) => r.holes !== 9 && !r.qualifying) ? `<label class="toggle"><input type="checkbox" data-cp-all${state.includeAll ? ' checked' : ''}><span>Include non-qualifying rounds</span></label>` : ''}
      ${panel('Here against your usual', '', compare(holeTotals(used, host.parsOf)))}
      ${table ? panel('Hole by hole', scored ? `Averages over ${plural(scored, 'round')} with hole scores. Tap a hole for more.` : 'Tap a hole for more.', extra + waiting + table + (used.some(hasShots) || scored ? noPars : '')) : ''}
    </div>`;
  }

  /** A redraw replaces the control that was used, so the focus is put back on it. */
  function redraw(selector) {
    render();
    root.querySelector(selector)?.focus({ preventScroll: true });
  }

  root.addEventListener('click', (evt) => {
    const hit = (s) => evt.target.closest(s);
    let el;
    if (hit('[data-cp-add]')) host.addRound({ venueId: host.venueOf(state.id), teeId: state.tee });
    else if (hit('[data-cp-pars]')) host.addPars(host.venueOf(state.id));
    else if ((el = hit('[data-cp-tee]'))) {
      state.tee = el.dataset.cpTee;
      redraw('[data-cp-tee].on');
    } else if ((el = hit('[data-cp-hole]'))) {
      const hole = Number(el.dataset.cpHole);
      const jump = el.hasAttribute('data-cp-jump');
      state.hole = state.hole === hole && !jump ? 0 : hole;
      redraw(`.cp-row[data-cp-hole="${hole}"]`);
      if (jump) root.querySelector(`.cp-row[data-cp-hole="${hole}"]`)?.scrollIntoView?.({ block: 'center' });
    }
  });
  root.addEventListener('change', (evt) => {
    if (!evt.target.matches('[data-cp-all]')) return;
    state.includeAll = evt.target.checked;
    redraw('[data-cp-all]');
  });

  return {
    show(id) {
      if (id && id !== state.id) Object.assign(state, { id, tee: '', hole: 0 });
      render();
    },
    render,
    reset() {
      Object.assign(state, { id: '', tee: '', includeAll: false, hole: 0 });
      root.innerHTML = '';
    },
  };
}
