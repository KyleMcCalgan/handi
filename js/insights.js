// The Statistics tab of Analysis: nine panels. Putts, fairways and greens is in js/shot-panel.js, and
// Balls lost in js/lost-panel.js.
//
// The numbers come from js/stats.js (pure, unit-tested). This file only turns them into HTML, using the same
// "value" as the rest of the app: the score over par, or the course differential in Rating + slope mode.
//
// app.js passes everything in through `renderStats(ctx)`:
//   all          every recorded round, oldest first
//   qualifying   qualifying 18-hole rounds, oldest first (these feed the handicap)
//   valueOf      round -> number | null        ratingMode: which of the two that is
//   series       [{ date, val }] the handicap after each qualifying round
//   before       the handicap going into each qualifying round (aligned with `qualifying`) | null
//   venueOf      round -> its course's id after merges       parsOf: round -> the course's 18 pars, or null
//   esc, dateShort, today ('YYYY-MM-DD'), editRound(id), openCourse(courseId, teeId), openCourseStats(courseId)

import {
  summarize, rolling, recentVsPrevious, handicapRange, beatRate, streaks, personalBests, byCategory, monthOf,
  weekdayOf, monthCounts, activity, qualifyingSplit, groupByCourse, MONTHS, WEEKDAYS,
} from './stats.js?v=20261225-11';
import { countsAs } from './hole-limit.js?v=20261225-11';
import { lineChart, barChart } from './charts.js?v=20261225-11';
import { renderLost } from './lost-panel.js?v=20261225-11';
import { renderShots, initShots } from './shot-panel.js?v=20261225-11';

const $ = (id) => document.getElementById(id);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

const num = (n, digits = 1) => {
  if (!isNum(n)) return '—';
  const text = n.toFixed(digits);
  if (Number(text) === 0) return (0).toFixed(digits);
  return (Number(text) > 0 ? '+' : '') + text;
};
const plain = (n, digits = 1) => (isNum(n) ? n.toFixed(digits) : '—');
const signed = (n) => (n > 0 ? '+' + n : String(n));
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const over = (r) => r.score - r.par;

const BUCKETS = [-Infinity, 10, 15, 20, 25, 30, Infinity];
const BUCKET_NAMES = ['≤10', '11–15', '16–20', '21–25', '26–30', '31+'];

let ctx = null; // the latest context, so tabs and sorting can redraw one panel
let rollSize = 0; // 0: every round
let when = 'weekday';
let bucket = null;
let selectedRound = '';
const openCourses = new Set();

const label = () => (ctx.ratingMode ? 'differential' : 'over par');

function box(title, value, hint = '') {
  return `<div class="statbox"><div class="n">${value}</div><div class="l">${title}</div>${hint ? `<div class="l sub">${hint}</div>` : ''}</div>`;
}
const empty = (text) => `<div class="empty">${text}</div>`;
const press = (buttons, attr, current) =>
  buttons.forEach((b) => {
    const on = b.dataset[attr] === String(current);
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });

const scored = () =>
  ctx.qualifying.map((r) => ({ ...r, value: ctx.valueOf(r) })).filter((r) => isNum(r.value));

/* --------------------------------------------------------- score history */

function renderHistory() {
  press(document.querySelectorAll('#xRollTabs [data-roll]'), 'roll', rollSize);
  $('statsScoreHeading').textContent = ctx.ratingMode ? 'Differential history' : 'Score history';
  const entries = scored();
  const chart = $('allScoresChart');
  const detail = $('scorePointDetails');
  const note = $('xRollNote');
  detail.hidden = rollSize !== 0 || !entries.length;
  note.textContent = '';
  if (rollSize === 0) {
    lineChart(chart, entries, {
      values: (r) => r.value,
      describe: (r, v) => `${ctx.dateShort(r.date)} | ${r.course || 'Unknown course'} | ${r.score}/${r.par} | ${[signed(v) + ' ' + label(), countsAs(v, r, ctx.ratingMode)].filter(Boolean).join(' | ')}`,
      onPoint: showRound,
      ariaLabel: 'Scores over time',
      emptyText: 'Add a few qualifying rounds to see this.',
    });
    const chosen = entries.find((r) => r.id === selectedRound);
    if (chosen) showRound(chosen);
    else detail.innerHTML = '<span class="hint">Select a point to see the round.</span>';
    return;
  }
  const series = rolling(entries, rollSize);
  if (series.length < 2) {
    chart.innerHTML = empty(`A ${rollSize}-round average needs at least ${rollSize + 1} rounds.`);
    return;
  }
  lineChart(chart, series, {
    values: (p) => p.val,
    describe: (p, v) => `${rollSize}-round average ${num(v)} on ${ctx.dateShort(p.date)}`,
    ariaLabel: 'Rolling average',
  });
  const cmp = recentVsPrevious(entries.map((x) => x.value), rollSize);
  note.textContent = cmp
    ? `Last ${rollSize}: ${num(cmp.recent)} · previous ${plural(cmp.previousN, 'round', 'rounds')}: ${num(cmp.previous)} · ` +
      (cmp.delta === 0 ? 'no change' : `${Math.abs(cmp.delta).toFixed(1)} ${cmp.delta < 0 ? 'better' : 'worse'}`)
    : '';
}

function showRound(r) {
  selectedRound = r.id;
  document.querySelectorAll('#allScoresChart .dot').forEach((dot) => {
    const active = dot.dataset.roundId === r.id;
    dot.classList.toggle('selected', active);
    dot.setAttribute('aria-pressed', String(active));
  });
  const box = $('scorePointDetails');
  const parts = [ctx.dateShort(r.date), `${r.score}/${r.par}`];
  const value = ctx.valueOf(r);
  if (ctx.ratingMode) parts.push(isNum(value) ? `${signed(value)} differential` : 'Needs course rating');
  parts.push(`${signed(over(r))} over par`);
  const limited = countsAs(value, r, ctx.ratingMode);
  if (limited) parts.push(limited);
  box.hidden = false;
  box.innerHTML = `<div class="detail-copy"><strong>${ctx.esc(r.course || 'Unknown course')}</strong><span class="hint">${parts.join(' | ')}</span></div><button type="button" class="btn small" data-edit="${ctx.esc(r.id)}">Edit round</button>`;
}

/* --------------------------------------------------- summary and spread */

function renderSummary() {
  const s = summarize(scored().map((r) => r.value));
  const courses = new Set(ctx.all.map((r) => ctx.venueOf(r) || r.course).filter(Boolean)).size;
  $('xSummary').innerHTML = s
    ? box('Average', num(s.mean)) +
      box('Median', num(s.median)) +
      box('Best', num(s.min)) +
      box('Worst', num(s.max)) +
      box('Consistency', s.sd === null ? '—' : '±' + plain(s.sd), 'Lower is steadier') +
      box('Qualifying rounds', ctx.qualifying.length, s.n < ctx.qualifying.length ? `${s.n} with a rating` : '') +
      box('Courses played', courses) +
      (ctx.ratingMode ? box('Average over par', num(summarize(ctx.qualifying.map(over))?.mean)) : '')
    : empty('Add a few qualifying rounds to see this.');
}

function renderDistribution() {
  const overs = ctx.qualifying.map(over);
  barChart(
    $('distChart'),
    BUCKET_NAMES,
    overs.length ? BUCKET_NAMES.map((_, i) => overs.filter((n) => n > BUCKETS[i] && n <= BUCKETS[i + 1]).length) : [],
    {
      selected: bucket,
      ariaLabel: 'Rounds by strokes over par',
      onSelect: (index) => {
        bucket = index;
        renderBucket();
      },
    },
  );
  renderBucket();
}

function renderBucket() {
  const out = $('distributionDetail');
  out.hidden = bucket === null;
  if (bucket === null) return (out.innerHTML = '');
  const matching = ctx.qualifying
    .filter((r) => over(r) > BUCKETS[bucket] && over(r) <= BUCKETS[bucket + 1])
    .sort((a, b) => b.date.localeCompare(a.date));
  const shown = matching.slice(0, 6);
  out.innerHTML =
    `<div class="drilldown-head"><span>${BUCKET_NAMES[bucket]} over par</span><span class="muted">${plural(matching.length, 'round', 'rounds')}</span></div>` +
    (matching.length
      ? `<div class="drilldown-list">${shown.map((r) => `<button type="button" class="round-chip" data-edit="${ctx.esc(r.id)}">${ctx.dateShort(r.date)} | ${ctx.esc(r.course || 'Unknown course')} | ${signed(over(r))}</button>`).join('')}</div>` +
        (matching.length > shown.length ? '<div class="hint" style="margin-top:8px">The 6 most recent are shown.</div>' : '')
      : '<div class="hint" style="margin-top:8px">No qualifying rounds in this range.</div>');
}

/* -------------------------------------------------------------- handicap */

function renderHandicap() {
  const e = ctx.esc;
  const range = handicapRange(ctx.series, ctx.today);
  if (!range) {
    $('xHandicap').innerHTML = empty('Your handicap appears after a few qualifying rounds.');
  } else {
    const since = range.roundsSinceLow === 0
      ? 'You are at your low'
      : `${plural(range.roundsSinceLow, 'round', 'rounds')} · ${plural(range.daysSinceLow, 'day', 'days')}`;
    $('xHandicap').innerHTML =
      box('Current', plain(range.current)) +
      box('Lowest', plain(range.low.val), e(ctx.dateShort(range.low.date))) +
      box('Highest', plain(range.high.val), e(ctx.dateShort(range.high.date))) +
      box('Since your low', range.roundsSinceLow === 0 ? 'Now' : String(range.roundsSinceLow), e(since));
  }

  const pbs = personalBests(ctx.qualifying.map((r) => ({ date: r.date, course: r.course, value: ctx.valueOf(r) })));
  $('xBests').innerHTML = pbs.length
    ? `<div class="pb-list">${pbs.slice(-6).reverse().map((p, i) =>
        `<div class="pb-row"><span class="pb-val ${i === 0 ? 'good' : ''}">${num(p.value)}</span><span class="pb-what"><strong>${e(p.course || 'Unknown course')}</strong><span class="hint">${e(ctx.dateShort(p.date))}${i === 0 ? ' · current best' : ''}</span></span></div>`).join('')}</div>`
    : empty('No rounds to show yet.');

  const entries = ctx.qualifying.map((r, i) => ({ value: ctx.valueOf(r), before: ctx.before[i] }));
  const beat = beatRate(entries);
  if (!beat.n) {
    $('xBeat').innerHTML = empty('A few more qualifying rounds are needed.');
    return;
  }
  const run = streaks(entries.filter((x) => isNum(x.value) && isNum(x.before)).map((x) => x.value < x.before));
  $('xBeat').innerHTML =
    box('Beat your handicap', `${beat.beat} of ${beat.n}`, `${Math.round(beat.pct * 100)}% of rounds`) +
    box('Current streak', plural(run.current, 'round', 'rounds')) +
    box('Best streak', plural(run.best, 'round', 'rounds'));
}

/* ------------------------------------------------------------- by course */

const SORTS = {
  played: (a, b) => b.n - a.n || (a.avg ?? Infinity) - (b.avg ?? Infinity),
  average: (a, b) => (a.avg ?? Infinity) - (b.avg ?? Infinity) || b.n - a.n,
  recent: (a, b) => b.last.localeCompare(a.last),
  name: (a, b) => a.name.localeCompare(b.name),
};

function renderCourses() {
  const include = $('includeExcludedRounds').checked;
  const rounds = include ? ctx.all : ctx.all.filter((r) => r.qualifying);
  const groups = groupByCourse(rounds.map((r) => ({ ...r, courseId: ctx.venueOf(r) })), ctx.valueOf).sort(SORTS[$('courseSort').value] || SORTS.played);
  // best and toughest: among courses played at least twice
  const ranked = groups.filter((g) => g.n >= 2 && g.avg !== null).sort(SORTS.average);
  const best = ranked.length > 1 ? ranked[0].key : '';
  const toughest = ranked.length > 1 ? ranked[ranked.length - 1].key : '';
  const avg = (v) => (v === null ? '—' : num(v));
  const stats = (g) =>
    `<span class="cr-stat"><b>${g.n}</b> ${g.n === 1 ? 'round' : 'rounds'}</span><span class="cr-stat">avg <b>${avg(g.avg)}</b></span><span class="cr-stat">best <b class="good">${g.best === null ? '—' : signed(g.best)}</b></span>`;
  $('courseBreakdown').innerHTML = groups.length
    ? groups
        .map((g) => {
          const open = openCourses.has(g.key);
          const badge = g.key === best ? '<span class="pill">Your best</span>' : g.key === toughest ? '<span class="pill warn">Toughest</span>' : '';
          return (
            `<div class="course-row"><button type="button" class="cr-head" data-course-tees="${ctx.esc(g.key)}" aria-expanded="${open}">` +
            `<span class="cr-name"><span aria-hidden="true">${open ? '▾' : '▸'}</span> ${ctx.esc(g.name)} ${badge}</span><span class="cr-stats">${stats(g)}</span></button>` +
            (open
              ? `<div class="cr-tees">${g.tees.map((t) => `<div class="cr-tee"><span class="cr-name">${ctx.esc(t.name)} tees <span class="hint">last ${ctx.dateShort(t.last)}</span></span><span class="cr-stats">${stats(t)}</span></div>`).join('')}` +
                (g.courseId ? `<div class="cr-links"><button type="button" class="link-btn" data-course-stats="${ctx.esc(g.courseId)}">Your stats here</button><button type="button" class="link-btn" data-open-course="${ctx.esc(g.courseId)}" data-tee="${ctx.esc(g.tees[0].teeId)}">Tees and ratings</button></div>` : '') +
                '</div>'
              : '') +
            '</div>'
          );
        })
        .join('')
    : empty(include ? 'No rounds recorded yet.' : 'No qualifying rounds yet.');
}

/* --------------------------------------------------------- when you play */

function renderWhen() {
  press(document.querySelectorAll('#whenTabs [data-when]'), 'when', when);
  ['weekday', 'month', 'recent'].forEach((key) => ($('when-' + key).hidden = key !== when));
  if (when === 'recent') return renderActivity();
  const entries = scored();
  const labels = when === 'weekday' ? WEEKDAYS : MONTHS;
  const groups = byCategory(entries, when === 'weekday' ? weekdayOf : monthOf, labels).filter((g) => g.n > 0);
  const withAvg = groups.filter((g) => isNum(g.avg));
  const best = groups.length > 1 && withAvg.length ? Math.min(...withAvg.map((g) => g.avg)) : null;
  const most = Math.max(...groups.map((g) => g.n), 1);
  $(when === 'weekday' ? 'xWeekday' : 'xMonth').innerHTML = groups.length
    ? groups.map((g) => `<div class="xrow"><span class="xlabel">${g.label}</span><span class="bar"><b style="width:${Math.max(6, (g.n / most) * 100)}%"></b></span><span class="xval ${g.avg === best ? 'good' : ''}">${num(g.avg)}<span class="hint"> · ${plural(g.n, 'round', 'rounds')}</span></span></div>`).join('')
    : empty('Not enough rounds yet.');
}

function renderActivity() {
  const dates = ctx.all.map((r) => r.date);
  const a = activity(dates, ctx.today);
  if (!a) {
    $('xMonthly').innerHTML = empty('No rounds recorded yet.');
    $('xActivity').innerHTML = '';
    return;
  }
  const counts = monthCounts(dates, ctx.today, 12);
  barChart($('xMonthly'), counts.map((c) => c.label), counts.map((c) => c.n), { ariaLabel: 'Rounds per month, last 12 months' });
  const full = ctx.all.filter((r) => r.holes !== 9);
  const split = qualifyingSplit(full.map((r) => ({ qualifying: r.qualifying, over: over(r) })));
  $('xActivity').innerHTML =
    box('Last 30 days', a.last30) +
    box('Last 90 days', a.last90) +
    box('Last 12 months', a.last365) +
    box('Per month', plain(a.perMonth), 'Since your first round') +
    box('Longest break', plural(a.longestGap, 'day', 'days')) +
    box('Since last round', plural(a.daysSinceLast, 'day', 'days')) +
    (split.nq.n ? box('Not qualifying', split.nq.n, `avg ${num(split.nq.avgOver)} over par, against ${num(split.q.avgOver)} when qualifying`) : '');
}

/* ----------------------------------------------------------------- entry */

export function renderStats(context) {
  ctx = context;
  renderHistory();
  renderSummary();
  renderDistribution();
  renderShots(ctx);
  renderLost(ctx);
  renderHandicap();
  renderCourses();
  renderWhen();
}

export function initStats() {
  initShots();
  $('xRollTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-roll]');
    if (!b) return;
    rollSize = Number(b.dataset.roll);
    if (ctx) renderHistory();
  });
  $('whenTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-when]');
    if (!b) return;
    when = b.dataset.when;
    if (ctx) renderWhen();
  });
  $('courseSort').addEventListener('change', () => ctx && renderCourses());
  $('includeExcludedRounds').addEventListener('change', () => ctx && renderCourses());
  $('courseBreakdown').addEventListener('click', (e) => {
    const toggle = e.target.closest('[data-course-tees]');
    if (toggle) {
      const key = toggle.dataset.courseTees;
      if (!openCourses.delete(key)) openCourses.add(key);
      return renderCourses();
    }
    const stats = e.target.closest('[data-course-stats]');
    if (stats) return ctx.openCourseStats(stats.dataset.courseStats);
    const open = e.target.closest('[data-open-course]');
    if (open) ctx.openCourse(open.dataset.openCourse, open.dataset.tee);
  });
}
