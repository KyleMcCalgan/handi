// One round on a page of its own: where and when, the score, what it counted as, the rating that scored it,
// and how it sits among your other rounds at the same course. Used for your own rounds (with Edit and Delete)
// and, read-only, for a friend's rounds.
//
// The app (or the Friends page) works out the facts and passes them in `d`; this file only lays them out.
//   round      { id, date, course, tee, holes, score, par, qualifying, notes, played }; only your own rounds have `played`
//   ratingMode true when differentials are in use
//   value      the round's differential (or over par); null when it has none
//   ratingLine "Men's 71.2 / 128" ; ratingTag HTML for the source tag (or '')
//   status     { tone: 'good' | 'plain' | 'off', title, text }
//   after      { value, delta } the handicap after this round, or null
//   here       scoreRecord() at this course and tees (js/stats.js): { times, average, best, rank }, or null
//   shots      text such as "14 shots", or ''
//   holesTable HTML of the hole-by-hole table (see js/scorecard.js), or ''
//   holeStats  roundHoleStats() of the round (js/hole-stats.js): putts, fairways and greens, or null
//   limited    numbers of the holes that count for less than was scored (js/hole-limit.js); only for your own rounds
//   lost       lostOf() of the round (js/lost-balls.js), or null
//   badges     HTML of "Earned in this round" (js/badges-view.js), or ''; only for your own rounds
//   took       how long the round took, such as '3 h 53 min', or ''; only for your own rounds from a scorecard
//   waiting    saved on this device but not sent yet
//   scorecard  id of the live scorecard it came from, or ''
//   older, newer   ids of the neighbouring rounds, or ''
//   backLabel, readOnly, esc, signed, dateShort

import { scoreBehind } from './hole-limit.js?v=20261229-3';
import { readSections } from './played.js?v=20261229-3';
import { sectionNames } from './pace.js?v=20261229-3';
import { partsHTML } from './pace-view.js?v=20261229-3';

const WEEKDAY = (date) => {
  const [y, m, d] = String(date).split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return Number.isNaN(dt.getTime()) ? date : dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};

const card = (k, v, foot = '', extra = '') =>
  `<div class="card ${extra}"><div class="card-head"><div class="k">${k}</div></div><div class="v">${v}</div>${foot ? `<div class="foot">${foot}</div>` : ''}</div>`;

/** Putts, fairways, greens and balls lost as boxes above the holes; only what was recorded. */
function holeStatBoxes({ putts, fairways, greens } = {}, lost = null) {
  const box = (n, label) => `<div class="statbox"><div class="n">${n}</div><div class="l">${label}</div></div>`;
  const boxes = [];
  if (putts) boxes.push(box(putts.total, putts.holes === 18 ? `putts · ${(putts.total / 18).toFixed(1)} a hole` : `putts on ${putts.holes} ${putts.holes === 1 ? 'hole' : 'holes'}`));
  if (fairways) boxes.push(box(`${fairways.hit} of ${fairways.of}`, `fairways hit · ${fairways.left} left, ${fairways.right} right`));
  if (greens) boxes.push(box(`${greens.hit} of ${greens.of}`, 'greens in regulation'));
  if (lost) boxes.push(box(lost.total, lost.total === 1 ? 'ball lost' : 'balls lost'));
  return boxes.length ? `<div class="stats-auto rd-holes">${boxes.join('')}</div>` : '';
}

/** "Holes 4 and 11 were over the limit…", or '' when none was. */
function limitText(holes, score, counted) {
  if (!holes?.length || counted === null || counted >= score) return '';
  const list = holes.length === 1 ? `Hole ${holes[0]} was` : `Holes ${holes.slice(0, -1).join(', ')} and ${holes[holes.length - 1]} were`;
  return `<p class="hint">${list} over net double bogey, the most a hole can count for. Your handicap uses ${counted} instead of ${score}.</p>`;
}

export function roundDetailHTML(d) {
  const e = d.esc;
  const r = d.round;
  const over = Number(r.score) - Number(r.par);
  const valueText = Number.isFinite(d.value) ? d.signed(d.value) : '—';
  const behind = scoreBehind(d.value, r, d.ratingMode);
  const counted = behind !== null && behind < Number(r.score) ? behind : Number(r.score);
  const cut = counted < Number(r.score) ? `${e(r.score)} counts as ${counted}<br>` : '';
  const cards = [];
  cards.push(
    card(
      d.ratingMode ? 'Differential' : 'Over par',
      valueText,
      Number.isFinite(d.value) ? cut + (d.ratingMode ? `(${counted} − rating) × 113 / slope` : `${counted} against par ${r.par}`) : r.holes === 9 ? '9-hole rounds are not scored yet' : 'This tee has no rating yet',
      'highlight',
    ),
  );
  cards.push(card('Rating used', d.ratingLine ? e(d.ratingLine) : '—', d.ratingTag || (r.holes === 9 || d.ratingLine ? '' : 'None saved with this round')));
  if (d.after) {
    const mv = d.after.delta === null || Math.abs(d.after.delta) < 0.05 ? 'no change' : `${d.after.delta < 0 ? '▼' : '▲'} ${Math.abs(d.after.delta).toFixed(1)}`;
    cards.push(card('Handicap after this round', Number.isFinite(d.after.value) ? d.after.value.toFixed(1) : '—', e(mv)));
  } else if (d.shots) cards.push(card('Shots at these tees', e(d.shots), 'From your current estimate'));
  else cards.push(card('Holes', e(r.holes), r.qualifying ? 'Qualifying' : 'Not qualifying'));

  const here = d.here
    ? `<div class="panel stack"><div class="panel-head"><div><h2>At these tees</h2><p>Qualifying 18-hole rounds</p></div></div>
        <div class="stats-auto">
          <div class="statbox"><div class="n">${e(d.here.times)}</div><div class="l">${d.here.times === 1 ? 'time played' : 'times played'}</div></div>
          <div class="statbox"><div class="n">${e(d.here.average.toFixed(1))}</div><div class="l">average score</div></div>
          <div class="statbox"><div class="n">${e(d.here.best)}</div><div class="l">best score</div></div>
          <div class="statbox"><div class="n">${d.here.rank && d.here.times > 1 ? `${e(d.here.rank)} of ${e(d.here.times)}` : '—'}</div><div class="l">this round, best first</div></div>
        </div></div>`
    : '';
  const notes = r.notes && !d.readOnly ? `<div class="panel stack"><div class="panel-head"><div><h2>Notes</h2></div></div><p class="rd-notes">${e(r.notes)}</p></div>` : '';
  const nav =
    d.older || d.newer
      ? `<nav class="rd-nav" aria-label="Other rounds">
          ${d.older ? `<button type="button" class="btn small" data-round-go="${e(d.older)}">‹ Earlier round</button>` : '<span></span>'}
          ${d.newer ? `<button type="button" class="btn small" data-round-go="${e(d.newer)}">Later round ›</button>` : '<span></span>'}
        </nav>`
      : '';
  const rateButton = !d.readOnly && !Number.isFinite(d.value) && r.holes !== 9 && d.ratingMode
    ? `<button type="button" class="btn small" data-rate="${e(r.id)}">Add a rating</button>`
    : '';
  const actions = d.readOnly
    ? ''
    : `<div class="rd-actions">${rateButton}${d.scorecard ? `<button type="button" class="btn" data-scorecard="${e(d.scorecard)}">View scorecard</button>` : ''}<button type="button" class="btn" data-edit="${e(r.id)}">Edit round</button></div>`;
  const status = d.status
    ? `<div class="rd-status ${e(d.status.tone || 'plain')}"><strong>${e(d.status.title)}</strong><span>${e(d.status.text || '')}</span></div>`
    : '';

  // how long every three holes took: for your own rounds, never on a friend's page
  const times = d.readOnly ? null : readSections(r.played?.sections);
  const parts = times?.length === (r.holes === 9 ? 3 : 6) ? partsHTML(sectionNames(r.holes).map((name, i) => ({ name, minutes: times[i] }))) : '';

  const more = [d.badges, here, notes].filter(Boolean).join('');

  return `<div class="rd rd-round">
    <div class="rd-bar"><button type="button" class="link-btn back-link" data-round-back>‹ ${e(d.backLabel || 'Rounds')}</button>${actions}</div>
    <section class="panel rd-hero">
      <div class="rd-when">${e(WEEKDAY(r.date))}</div>
      <h2 class="rd-course">${e(r.course || 'Unknown course')}</h2>
      <div class="hint">${e([r.tee, r.holes === 9 ? '9 holes' : '18 holes', d.took ? `Round time ${d.took}` : ''].filter(Boolean).join(' · '))}</div>
      <div class="rd-score"><b>${e(r.score)}</b><span>par ${e(r.par)} · ${over === 0 ? 'level par' : `${Math.abs(over)} ${over < 0 ? 'under' : 'over'} par`}</span></div>
      ${d.waiting ? '<span class="pill wait">Waiting to sync</span>' : ''}${status}${parts}
    </section>
    <div class="cards cards3">${cards.join('')}</div>
    ${d.holesTable || d.lost ? `<div class="panel stack"><div class="panel-head"><div><h2>${d.holesTable ? 'Hole by hole' : 'On the course'}</h2></div></div>${holeStatBoxes(d.holeStats || {}, d.lost)}${d.holesTable || ''}${limitText(d.limited, r.score, counted)}</div>` : ''}
    ${more ? `<div class="rd-more">${more}</div>` : ''}
    ${nav}
    ${d.readOnly ? '' : `<div class="rd-danger"><button type="button" class="btn danger" data-delete-round="${e(r.id)}">Delete round</button></div>`}
  </div>`;
}
