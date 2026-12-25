// "Balls lost" on the Statistics tab: the totals, which holes take them, and a chart over time.
//
// The sums are in js/lost-balls.js (pure, unit-tested). js/insights.js passes in the same context as the other panels:
// { all, venueOf, esc, dateShort }. Every counted round is used, qualifying or not: a lost ball is a lost ball.

import { lostTotals, lostTrend, ballEaters, ballsText } from './lost-balls.js?v=20261225-16';
import { lineChart, barChart } from './charts.js?v=20261225-16';

const $ = (id) => document.getElementById(id);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const box = (n, label, sub = '') => `<div class="statbox"><div class="n">${n}</div><div class="l">${label}</div>${sub ? `<div class="l sub">${sub}</div>` : ''}</div>`;

/** What a lost ball does to the hole, in strokes against the other holes. */
function costBox({ on, off, holes }) {
  const gap = (on - off).toFixed(1);
  const from = `from ${plural(holes, 'hole')}`;
  if (Number(gap) === 0) return box('None', 'extra strokes on a hole where you lose one', from);
  return box(`${gap > 0 ? '+' : '−'}${Math.abs(gap).toFixed(1)}`, 'strokes on a hole where you lose one', `against your other holes, ${from}`);
}

export function renderLost({ all, venueOf, esc, dateShort }) {
  const t = lostTotals(all);
  $('lbCharts').hidden = !t;
  if (!t) {
    $('lbBody').innerHTML = '<div class="empty">Count the balls you lose and they add up here. Fill in Balls lost when you add or edit a round, or tap them in while you score live.</div>';
    return;
  }
  const { byHole } = t;
  const boxes = [
    t.full ? box(t.average.toFixed(1), 'balls lost a round', plural(t.full, '18-hole round')) : '',
    box(t.total, 'lost in all', plural(t.rounds, 'round counted', 'rounds counted')),
    t.full ? box(t.clean, t.clean === 1 ? 'round without losing one' : 'rounds without losing one', `of ${t.full}`) : '',
    t.most ? box(t.most.total, 'most in a round', `${esc(t.most.round.course || 'Unknown course')}, ${esc(dateShort(t.most.round.date))}`) : '',
    byHole ? box(plural(byHole.run, 'hole'), 'longest run with the same ball', byHole.now === byHole.run && byHole.run ? 'and still going' : `${plural(byHole.now, 'hole')} now`) : '',
    byHole?.cost ? costBox(byHole.cost) : '',
  ];
  $('lbBody').innerHTML = `<div class="stats-auto">${boxes.join('')}</div>`;

  const eaters = ballEaters(all, venueOf);
  $('lbHoles').hidden = !byHole;
  if (byHole) {
    barChart($('lbHoleChart'), byHole.holes.map((_, i) => String(i + 1)), byHole.holes, { ariaLabel: 'Balls lost on each hole number', unit: 'balls lost' });
    $('lbHoleHint').textContent = `From ${plural(byHole.rounds, 'round')} counted hole by hole.`;
    $('lbEaters').innerHTML = eaters.length
      ? `<h3>Hungriest holes</h3><ol class="hf-list">${eaters
          .map((h) => `<li><span class="cp-flag">${h.hole}</span><span><strong>${esc(h.course)}</strong><small class="hint">${plural(h.rounds, 'round')} there</small></span><b>${plural(h.lost, 'ball')}</b></li>`)
          .join('')}</ol>`
      : '<div class="empty">No hole has taken a ball yet.</div>';
  }

  const points = lostTrend(all);
  $('lbTrend').hidden = points.length < 2;
  if (points.length < 2) return;
  lineChart($('lbChart'), points, {
    values: (p) => p.value,
    bounds: [0, Infinity],
    describe: (p) => `${dateShort(p.date)} | ${p.course || 'Unknown course'} | ${ballsText(p.value)}`,
    ariaLabel: 'Balls lost in each round',
    onPoint: (p) => {
      $('lbPoint').innerHTML = `<div class="detail-copy"><strong>${esc(p.course || 'Unknown course')}</strong><span class="hint">${esc(dateShort(p.date))} | ${ballsText(p.value)}</span></div><button type="button" class="btn small" data-round-go="${esc(p.id)}">Open round</button>`;
    },
  });
  $('lbPoint').innerHTML = '<span class="hint">Select a point to see the round.</span>';
}
