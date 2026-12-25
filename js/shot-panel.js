// "Putts, fairways and greens" on the Statistics tab: putting, off the tee, greens, and a chart of each over time.
//
// The sums are in js/hole-totals.js (pure, unit-tested); this file only turns them into HTML. js/insights.js passes
// in the same context as the other panels: { all, parsOf, esc, dateShort }.

import { holeTotals, usableRounds, hasShots, usualMiss, shotTrend } from './hole-totals.js?v=20261225-13';
import { rolling } from './stats.js?v=20261225-13';
import { lineChart } from './charts.js?v=20261225-13';

const $ = (id) => document.getElementById(id);
const AVERAGE = 5;
const KINDS = {
  putts: { label: 'Putts', text: (p) => `${p.value} putts`, average: (v) => `${v.toFixed(1)} putts a round`, few: 'putts on all 18 holes' },
  fairways: { label: 'Fairways', text: (p) => `${p.hit} of ${p.of} fairways`, average: (v) => `${Math.round(v)}% of fairways`, few: 'the fairway on at least 7 holes' },
  greens: { label: 'Greens', text: (p) => `${p.hit} of ${p.of} greens`, average: (v) => `${Math.round(v)}% of greens`, few: 'the score and putts on at least 9 holes' },
};

let ctx = null;
const state = { kind: 'putts', average: false, includeAll: false, round: '' };

export const percent = (rate) => (rate === null ? '—' : `${Math.round(rate * 100)}%`);
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const box = (n, label, sub = '') => `<div class="statbox"><div class="n">${n}</div><div class="l">${label}</div>${sub ? `<div class="l sub">${sub}</div>` : ''}</div>`;
const block = (title, body) => `<section class="sp-block"><h3>${title}</h3>${body}</section>`;
const none = (text) => `<div class="empty">${text}</div>`;

/** Whole percentages that add up to 100, so the parts of a bar never read 99 or 101. */
export function parts(counts) {
  const total = counts.reduce((s, v) => s + v, 0);
  const exact = counts.map((v) => (total ? (v / total) * 100 : 0));
  const out = exact.map(Math.floor);
  const spare = total ? 100 - out.reduce((s, v) => s + v, 0) : 0;
  exact
    .map((v, i) => [v - out[i], i])
    .sort((a, b) => b[0] - a[0])
    .slice(0, spare)
    .forEach(([, i]) => out[i]++);
  return out;
}

function putting({ putts, onGreens }) {
  if (!putts) return none('No putts recorded yet.');
  const names = ['One putt or none', 'Two putts', 'Three or more'];
  const counts = [putts.one, putts.two, putts.three];
  const pct = parts(counts);
  const main = putts.full
    ? box(putts.perRound.toFixed(1), 'putts a round', plural(putts.full, 'full round'))
    : box(putts.perHole.toFixed(2), 'putts a hole', plural(putts.holes, 'hole'));
  return `<div class="sp-pair">${main}${onGreens ? box(onGreens.perHole.toFixed(2), 'putts on greens hit', plural(onGreens.greens, 'green')) : ''}</div>
    <div class="sp-split" aria-hidden="true">${counts.map((n, i) => (n ? `<span class="p${i + 1}" style="flex-grow:${n}"></span>` : '')).join('')}</div>
    <ul class="sp-key">${names.map((name, i) => `<li><i class="p${i + 1}" aria-hidden="true"></i><span>${name}</span><b>${pct[i]}%</b></li>`).join('')}</ul>
    <p class="hint">${plural(putts.holes, 'hole')} in ${plural(putts.rounds, 'round')}</p>`;
}

/** The hole from above: what share of tee shots finished left, on the fairway and right. */
export function fairwayPicture(f) {
  const [left, hit, right] = parts([f.left, f.hit, f.right]);
  const side = (x, n, name) => `<text class="fw-side" x="${x}" y="82">${n}%</text><text class="fw-name" x="${x}" y="100">${name}</text>`;
  return `<svg class="fw-pic" viewBox="0 0 300 160" role="img" aria-label="${left}% left, ${hit}% on the fairway, ${right}% right">
    <rect class="fw-rough" width="300" height="160" rx="14"/>
    <path class="fw-grass" d="M92 160 C98 110 112 72 120 40 Q150 14 180 40 C188 72 202 110 208 160 Z"/>
    <path class="fw-mown" d="M126 160 C130 110 136 72 139 28 L161 28 C164 72 170 110 174 160 Z"/>
    <ellipse class="fw-green" cx="150" cy="32" rx="25" ry="11"/>
    <path class="fw-pin" d="M150 32 V9"/><path class="fw-flag" d="M150 9 L164 14 L150 19 Z"/>
    ${side(46, left, 'left')}<text class="fw-hit" x="150" y="98">${hit}%</text><text class="fw-name" x="150" y="117">hit</text>${side(254, right, 'right')}</svg>`;
}

export function missText(f) {
  if (!f.left && !f.right) return 'No misses yet.';
  const side = usualMiss(f);
  const counts = `${f.left} left, ${f.right} right`;
  return side ? `You miss <strong>${side}</strong> more often: ${counts}.` : `No usual side yet: ${counts}.`;
}

function offTheTee({ fairways }) {
  if (!fairways) return none('No fairways recorded yet.');
  const note = fairways.noPars
    ? ` ${plural(fairways.noPars, 'round is', 'rounds are')} at a course with no scorecard, so par 3s there may be counted.`
    : '';
  return `${fairwayPicture(fairways)}<p class="sp-line">${missText(fairways)}</p>
    <p class="hint">${plural(fairways.of, 'fairway')} in ${plural(fairways.rounds, 'round')}.${note}</p>`;
}

function greensBlock({ greens, after }) {
  if (!greens) return none('This needs the score and the putts for the same hole.');
  const bar = (label, x) =>
    x.of
      ? `<div class="sp-bar"><span>${label}</span><b>${percent(x.rate)}</b><i aria-hidden="true"><em style="width:${x.rate * 100}%"></em></i><small class="hint">${x.hit} of ${plural(x.of, 'hole')}</small></div>`
      : '';
  return `<div class="sp-pair">${box(percent(greens.rate), 'greens in regulation', `${greens.hit} of ${plural(greens.of, 'hole')}, ${plural(greens.rounds, 'round')}`)}</div>
    ${after ? bar('After hitting the fairway', after.hit) + bar('After missing it', after.miss) : '<p class="hint">Record fairways too, to see what a miss off the tee costs you.</p>'}`;
}

function drawTrend(rounds) {
  const kind = KINDS[state.kind];
  const points = shotTrend(rounds, ctx.parsOf, state.kind);
  const detail = $('spPoint');
  const box = $('spChart');
  const bounds = state.kind === 'putts' ? null : [0, 100];
  detail.hidden = true;
  $('spTrendHint').textContent = `${state.kind === 'putts' ? 'Putts a round: lower is better.' : 'Per cent hit: higher is better.'} ${plural(points.length, 'round')}, each with ${kind.few}.`;
  const series = state.average ? rolling(points, AVERAGE) : points;
  if (series.length < 2) {
    const need = state.average ? AVERAGE + 1 : 2;
    box.innerHTML = none(`This needs ${need} rounds with ${kind.few}. You have ${points.length}.`);
    return;
  }
  if (state.average) {
    lineChart(box, series, { values: (p) => p.val, bounds, describe: (p, v) => `${AVERAGE}-round average on ${ctx.dateShort(p.date)}: ${kind.average(v)}`, ariaLabel: `${kind.label}, ${AVERAGE}-round average` });
    return;
  }
  const show = (p) => {
    state.round = p.id;
    box.querySelectorAll('.dot').forEach((dot) => {
      const on = dot.dataset.roundId === p.id;
      dot.classList.toggle('selected', on);
      dot.setAttribute('aria-pressed', String(on));
    });
    detail.hidden = false;
    detail.innerHTML = `<div class="detail-copy"><strong>${ctx.esc(p.course || 'Unknown course')}</strong><span class="hint">${ctx.dateShort(p.date)} | ${kind.text(p)}</span></div><button type="button" class="btn small" data-round-go="${ctx.esc(p.id)}">Open round</button>`;
  };
  lineChart(box, points, { values: (p) => p.value, bounds, describe: (p) => `${ctx.dateShort(p.date)} | ${p.course || 'Unknown course'} | ${kind.text(p)}`, onPoint: show, ariaLabel: `${kind.label} over time` });
  const chosen = points.find((p) => p.id === state.round);
  if (chosen) show(chosen);
  else {
    detail.hidden = false;
    detail.innerHTML = '<span class="hint">Select a point to see the round.</span>';
  }
}

export function renderShots(context) {
  if (context) ctx = context;
  if (!ctx) return;
  const rounds = usableRounds(ctx.all, state.includeAll);
  const any = rounds.some(hasShots);
  const others = usableRounds(ctx.all, true).some((r) => !r.qualifying && hasShots(r));
  $('spToggle').hidden = !others;
  $('spTrend').hidden = !any;
  if (!any) {
    $('spBody').innerHTML = none(
      others
        ? 'Putts and fairways are only on rounds that do not qualify. Tick the box above to see them.'
        : 'Record your putts and where each tee shot finished, and your numbers appear here. Open an 18-hole round, choose Edit round, then Hole by hole, or score your next round live.',
    );
    return;
  }
  const totals = holeTotals(rounds, ctx.parsOf);
  $('spBody').innerHTML = `<div class="sp-grid">${block('Putting', putting(totals))}${block('Off the tee', offTheTee(totals))}${block('Greens', greensBlock(totals))}</div>`;
  for (const b of document.querySelectorAll('#spTrend [data-shot-kind], #spTrend [data-shot-average]')) {
    const on = b.dataset.shotKind ? b.dataset.shotKind === state.kind : (b.dataset.shotAverage === '1') === state.average;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  }
  drawTrend(rounds);
}

export function initShots() {
  $('spInclude').addEventListener('change', (e) => {
    state.includeAll = e.target.checked;
    renderShots();
  });
  $('spTrend').addEventListener('click', (e) => {
    const b = e.target.closest('[data-shot-kind], [data-shot-average]');
    if (!b) return;
    if (b.dataset.shotKind) state.kind = b.dataset.shotKind;
    else state.average = b.dataset.shotAverage === '1';
    renderShots();
  });
}
