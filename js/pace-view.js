// The Pace tab of Analysis: how long your rounds take, and where on the course the time goes. The sums are in js/pace.js.
// Also the row of times that a finished scorecard and your own round show (partsHTML).
//
// app.js passes everything in through `renderPace(ctx)`:
//   rounds       every recorded round, oldest first; what is known of the time is in its note (js/played.js)
//   noteOf       round -> the whole note, stored or filled in, or null
//   venueOf      round -> its course's id after merges
//   esc, dateShort
// Rows with data-round-go and the button data-live-new are heard by js/app.js.

import { ENOUGH, timedRounds, paceSummary, paceSections, paceByCourse, atCourse, paceByPlayers, paceAndScore } from './pace.js?v=20261228-2';
import { durationText } from './live.js?v=20261228-2';
import { lineChart } from './charts.js?v=20261228-2';

const $ = (id) => document.getElementById(id);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const time = (minutes) => durationText(Math.round(minutes));
const signed = (n) => (Math.abs(n) < 0.05 ? 'level' : `${n > 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}`);
const box = (n, label, sub = '') => `<div class="statbox"><div class="n">${n}</div><div class="l">${label}</div>${sub ? `<div class="l sub">${sub}</div>` : ''}</div>`;

const state = { mode: 'all', courseId: '', holes: 18 };
let ctx = null;

/** The time of every three holes, small: `parts` [{ name, minutes }], minutes null where it is not known. */
export function partsHTML(parts) {
  const all = parts.every((x) => x.minutes !== null);
  return `<div class="pc-strip"><h3>Every three holes</h3><ul>${parts.map((x) => `<li><small>${x.name}</small><b>${x.minutes === null ? '–' : `${x.minutes}<span> min</span>`}</b></li>`).join('')}</ul>${all ? '' : '<p class="hint">– is not known: a score went in late, or the round began there.</p>'}</div>`;
}

/** Against your usual three holes: -2 much quicker to 2 much slower. */
function tone(average, usual) {
  const by = average / usual - 1;
  return by <= -0.12 ? -2 : by <= -0.04 ? -1 : by >= 0.12 ? 2 : by >= 0.04 ? 1 : 0;
}

function controlsHTML(all, courses) {
  const e = ctx.esc;
  const course = state.mode === 'course'
    ? `<label class="prince-count" for="pcCourse"><span>Course</span><select id="pcCourse" class="field">${courses.map((c) => `<option value="${e(c.id)}"${c.id === state.courseId ? ' selected' : ''}>${e(c.name)} (${c.rounds})</option>`).join('')}</select></label>`
    : '';
  const lengths = new Set(all.map((x) => x.holes)).size > 1
    ? `<div class="chips" role="group" aria-label="How many holes">${[18, 9].map((n) => `<button type="button" class="chip${n === state.holes ? ' on' : ''}" aria-pressed="${n === state.holes}" data-pc-holes="${n}">${n} holes</button>`).join('')}</div>`
    : '';
  return course + lengths;
}

const roundRow = (x, label) =>
  `<li><button type="button" data-round-go="${ctx.esc(x.id)}"><span><strong>${label}</strong><small class="hint">${ctx.esc(`${x.course} · ${ctx.dateShort(x.date)}`)}</small></span><b>${durationText(x.minutes)}</b></button></li>`;

function summaryHTML(list) {
  const s = paceSummary(list);
  const hole = `${s.perHole.toFixed(1)} min`;
  const [one] = list;
  if (s.rounds === 1)
    return `<div class="stats-auto">${box(time(s.average), 'your one round with a time')}${box(hole, 'a hole')}</div>
      <ul class="hf-list">${roundRow(one, 'The round')}</ul><p class="hint">Averages and a chart come with the next rounds you score live.</p>`;
  const change = s.recent && Math.round(s.recent.change);
  const boxes = [
    box(time(s.average), 'average round', `over ${plural(s.rounds, 'round')}`),
    box(hole, 'a hole, on average'),
    s.recent && box(time(s.recent.average), `your last ${s.recent.rounds} rounds`, change ? `${durationText(Math.abs(change))} ${change < 0 ? 'quicker' : 'slower'} than the ${s.recent.before} before` : `the same as the ${s.recent.before} before`),
  ].filter(Boolean);
  const score = paceAndScore(list);
  const line = !score ? '' : Math.abs(score.quick.over - score.slow.over) < 1
    ? `<p class="hf-line">You score much the same in your quicker rounds (${signed(score.quick.over)}, ${time(score.quick.average)} on average) and your slower ones (${signed(score.slow.over)}, ${time(score.slow.average)}). <span class="hint">${score.rounds} rounds each.</span></p>`
    : `<p class="hf-line">In your quicker rounds (${time(score.quick.average)} on average) you score <strong>${signed(score.quick.over)}</strong> against par, in your slower ones (${time(score.slow.average)}) <strong>${signed(score.slow.over)}</strong>. <span class="hint">${score.rounds} rounds each.</span></p>`;
  return `<div class="stats-auto">${boxes.join('')}</div><ul class="hf-list">${roundRow(s.quickest, 'Your quickest')}</ul>${line}`;
}

function sectionsHTML(list) {
  const s = paceSections(list);
  if (!s)
    return `<p><strong>No times for every three holes yet.</strong></p><p class="hint">Handi notes them while you score a round live. Put in each score as you finish the hole: holes filled in later have no time of their own.</p>`;
  const nine = state.holes === 9;
  const several = s.rounds >= ENOUGH;
  const tile = (x) => {
    const t = !x.rounds ? 0 : x.first || x.rounds < ENOUGH ? 0 : tone(x.average, s.usual);
    return `<li data-tone="${t}"${x.first ? ' class="pc-first"' : ''}><small>${nine ? x.name : `Holes ${x.name}`}</small><b>${x.rounds ? `${Math.round(x.average)} min` : '–'}</b><small>${x.rounds ? plural(x.rounds, 'round') : 'not known'}</small></li>`;
  };
  const rows = nine ? [['', s.parts]] : [['Front nine', s.parts.slice(0, 3)], ['Back nine', s.parts.slice(3)]];
  const tiles = rows.map(([label, parts]) => `<div class="hf-nine">${label ? `<h3>${label}</h3>` : ''}<ul class="pc-parts">${parts.map(tile).join('')}</ul></div>`).join('');
  const holes = (x) => (nine ? `your ${x.name.toLowerCase()} holes` : `holes ${x.name}`);
  const gap = s.quickest && Math.round(s.slowest.average - s.quickest.average);
  const line = s.quickest
    ? `You are quickest on <strong>${holes(s.quickest)}</strong> (${Math.round(s.quickest.average)} min over ${plural(s.quickest.rounds, 'round')}) and slowest on <strong>${holes(s.slowest)}</strong> (${Math.round(s.slowest.average)} min over ${plural(s.slowest.rounds, 'round')}), ${gap} min apart.`
    : several ? 'No part of the course stands out yet.' : 'From one round. Your quickest and slowest holes are named once two rounds have these times.';
  const legend = several ? `<div class="hf-legend" aria-hidden="true"><span>Quicker than your usual ${Math.round(s.usual)} min</span>${[-2, -1, 0, 1, 2].map((t) => `<i data-tone="${t}"></i>`).join('')}<span>Slower</span></div>` : '';
  const nines = s.nines && s.nines.rounds >= ENOUGH ? `<p class="hint">Front nine ${time(s.nines.front)}, back nine ${time(s.nines.back)}, over ${plural(s.nines.rounds, 'round')} with every part known.</p>` : '';
  return `${tiles}${s.usual === null ? '' : legend}<p class="hf-line">${line}</p>${nines}
    <p class="hint">${nine ? 'The first three' : 'Holes 1–3'} count from making the scorecard, so they have the wait on the first tee in them and are never named the slowest.</p>`;
}

function coursesHTML(courses) {
  const e = ctx.esc;
  return `<ul class="hf-list">${courses.map((c) => `<li><button type="button" data-pc-at="${e(c.id)}"><span><strong>${e(c.name)}</strong><small class="hint">${plural(c.rounds, 'round')}${c.rounds > 1 ? ` · quickest ${durationText(c.quickest)}` : ''}</small></span><b>${time(c.average)}</b><i aria-hidden="true">›</i></button></li>`).join('')}</ul>
    <p class="hint">Tap a course for its own times, also for every three holes.</p>`;
}

const GROUP = ['', 'One player', 'Two players', 'Three players', 'Four players'];
function playersHTML(list) {
  const { sizes, between } = paceByPlayers(list);
  if (!sizes.length) return '<div class="empty">The number of players is not known for these rounds.</div>';
  const most = Math.max(...sizes.map((x) => x.average));
  const bars = sizes.map((x) => `<div class="sp-bar"><span>${GROUP[x.players]} <span class="hint">· ${plural(x.rounds, 'round')}</span></span><b>${time(x.average)}</b><i><em style="width:${Math.round((x.average / most) * 100)}%"></em></i></div>`).join('');
  const by = between && Math.round(between.minutes);
  const called = (x) => (x.players === 1 ? 'with one player' : `with ${x.players} players`);
  const line = !between
    ? 'Group sizes are compared once you have two rounds of each.'
    : by ? `A round ${called(between.large)} takes you <strong>${durationText(Math.abs(by))}</strong> ${by > 0 ? 'longer' : 'less'} than ${called(between.small)}.` : `A round takes you as long ${called(between.large)} as ${called(between.small)}.`;
  const mixed = between && state.mode === 'all' ? '<p class="hint">Longer courses take longer too. Choose At a course above to compare groups at one course.</p>' : '';
  return `${bars}<p class="hf-line">${line}</p>${mixed}`;
}

function drawChart(list) {
  $('paceTrend').hidden = list.length < 2;
  $('pacePoint').innerHTML = '<p class="hint">Tap a point to see its round.</p>';
  if (list.length < 2) return;
  lineChart($('paceChart'), list, {
    values: (x) => x.minutes / 60,
    describe: (x) => `${ctx.dateShort(x.date)} | ${x.course} | ${durationText(x.minutes)}`,
    onPoint: (x) => ($('pacePoint').innerHTML = `<ul class="hf-list">${roundRow(x, 'This round')}</ul>`),
    ariaLabel: 'How long each round took, in hours',
  });
}

function draw() {
  const all = timedRounds(ctx.rounds, ctx);
  const none = !all.length;
  $('paceIntro').hidden = !none;
  for (const id of ['paceMain', 'pacePartsPanel', 'paceCoursesPanel', 'paceGroupPanel']) $(id).hidden = none;
  if (none) {
    $('paceIntro').innerHTML = `<h2>No round times yet</h2><p>Score a round live and Handi notes how long it took: from making the scorecard to the score on the last hole, and for every three holes on the way. Put in each score as you finish the hole.</p>${ctx.rounds.length ? '<p class="hint">Rounds you add afterwards have no time, and neither have scorecards from before 28 December 2026.</p>' : ''}<button type="button" class="btn primary" data-live-new>Score it live</button>`;
    return;
  }
  if (!all.some((x) => x.holes === state.holes)) state.holes = all.at(-1).holes;
  const length = all.filter((x) => x.holes === state.holes);
  const courses = paceByCourse(length);
  if (!courses.some((c) => c.id === state.courseId)) state.courseId = courses[0].id;
  const list = state.mode === 'course' ? atCourse(length, state.courseId) : length;
  document.querySelectorAll('#paceMode [data-pc-mode]').forEach((b) => {
    const on = b.dataset.pcMode === state.mode;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  $('paceControls').innerHTML = controlsHTML(all, courses);
  $('paceControls').hidden = !$('paceControls').innerHTML;
  $('paceResult').innerHTML = summaryHTML(list);
  drawChart(list);
  $('paceParts').innerHTML = sectionsHTML(list);
  $('paceCoursesPanel').hidden = state.mode === 'course'; // it is chosen above
  $('paceCourses').innerHTML = coursesHTML(courses);
  $('paceGroup').innerHTML = playersHTML(list);
}

export function renderPace(context) {
  ctx = context;
  draw();
}

export function initPace() {
  /** A redraw replaces the control that was used, so the focus is put back on it. */
  const redraw = (selector) => {
    draw();
    $('pace').querySelector(selector)?.focus({ preventScroll: true });
  };
  $('pace').addEventListener('click', (evt) => {
    if (!ctx) return;
    const hit = (name) => evt.target.closest(`[data-pc-${name}]`);
    let el;
    if ((el = hit('mode'))) {
      state.mode = el.dataset.pcMode;
      redraw(`[data-pc-mode="${state.mode}"]`);
    } else if ((el = hit('holes'))) {
      state.holes = Number(el.dataset.pcHoles);
      redraw(`[data-pc-holes="${state.holes}"]`);
    } else if ((el = hit('at'))) {
      Object.assign(state, { mode: 'course', courseId: el.dataset.pcAt });
      redraw('#pcCourse');
      $('paceMain').scrollIntoView?.({ block: 'start' }); // the list was further down
    }
  });
  $('pace').addEventListener('change', (evt) => {
    if (!ctx || evt.target.id !== 'pcCourse') return;
    state.courseId = evt.target.value;
    redraw('#pcCourse');
  });
}
