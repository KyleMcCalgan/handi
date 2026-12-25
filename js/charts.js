// The line and bar charts. Each is drawn at the size of its box, so text is never stretched; the app redraws
// them when the box changes size or first becomes visible.

import { niceTicks } from './stats.js?v=20261225-14';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const shortDate = (d) => String(d).split('-').reverse().slice(0, 2).join('/');

const size = (el) => ({ w: Math.max(260, el.clientWidth || 650), h: Math.max(160, el.clientHeight || 245) });

function empty(el, text) {
  el.innerHTML = `<div class="empty">${esc(text)}</div>`;
}

/**
 * entries: oldest first, each with a `date`. values(entry) -> number; describe(entry, value) -> the text for the
 * tooltip. With `onPoint`, points can be selected (tap, click or Enter). `bounds` ([0, 100] for per cent) is as far as
 * the axis may go. `mark` ({ value, label }) draws a dashed line across, such as a goal.
 */
export function lineChart(el, entries, { values, describe, onPoint = null, bounds = null, mark = null, emptyText = 'Not enough data yet', ariaLabel = 'Line chart' } = {}) {
  if (!el) return;
  if (!entries.length) return empty(el, emptyText);
  const interactive = typeof onPoint === 'function';
  const { w, h } = size(el);
  const p = { l: 40, r: 12, t: 14, b: 30 };
  const data = entries.map(values);
  const min = Math.min(...data, ...(mark ? [mark.value] : []));
  const max = Math.max(...data, ...(mark ? [mark.value] : []));
  const pad = Math.max((max - min) * 0.1, 0.4);
  const { lo, hi, ticks, decimals } = niceTicks(Math.max(bounds ? bounds[0] : -Infinity, min - pad), Math.min(bounds ? bounds[1] : Infinity, max + pad));
  const x = (i) => p.l + (entries.length === 1 ? 0.5 : i / (entries.length - 1)) * (w - p.l - p.r);
  const y = (v) => p.t + ((hi - v) / (hi - lo)) * (h - p.t - p.b);
  const coords = data.map((v, i) => [x(i), y(v)]);
  const path = coords.map(([cx, cy], i) => `${i ? 'L' : 'M'}${cx.toFixed(1)} ${cy.toFixed(1)}`).join(' ');
  const area = `${path} L${x(entries.length - 1)} ${h - p.b} L${x(0)} ${h - p.b} Z`;
  const grid = ticks
    .map((v) => `<line class="gridline" x1="${p.l}" x2="${w - p.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${p.l - 8}" y="${y(v) + 4}" text-anchor="end">${v.toFixed(decimals)}</text>`)
    .join('');
  const across = mark
    ? `<line class="markline" x1="${p.l}" x2="${w - p.r}" y1="${y(mark.value)}" y2="${y(mark.value)}"/><text class="marktext" x="${w - p.r}" y="${y(mark.value) - 6}" text-anchor="end">${esc(mark.label)}</text>`
    : '';
  const labels = [0, Math.floor((entries.length - 1) / 2), entries.length - 1]
    .filter((v, i, a) => a.indexOf(v) === i)
    .map((i) => `<text x="${x(i)}" y="${h - 8}" text-anchor="${entries.length === 1 ? 'middle' : i === 0 ? 'start' : i === entries.length - 1 ? 'end' : 'middle'}">${shortDate(entries[i].date)}</text>`)
    .join('');
  const dots = coords
    .map(([cx, cy], i) => {
      const text = describe(entries[i], data[i]);
      const attrs = interactive
        ? `data-point-index="${i}" data-round-id="${esc(entries[i].id)}" tabindex="0" role="button" aria-pressed="false" aria-label="${esc(text)}"`
        : '';
      return `<circle class="dot" cx="${cx}" cy="${cy}" r="${entries.length < 25 ? 4.5 : 3}" ${attrs}><title>${esc(text)}</title></circle>`;
    })
    .join('');
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="${interactive ? 'group' : 'img'}" aria-label="${esc(ariaLabel)}">${grid}${across}<path class="area" d="${area}"/><path class="line" d="${path}"/>${dots}${labels}</svg>`;
  if (!interactive) return;

  const tip = document.createElement('div');
  tip.className = 'chart-tooltip';
  tip.setAttribute('role', 'status');
  tip.hidden = true;
  el.appendChild(tip);
  const points = [...el.querySelectorAll('.dot[data-point-index]')];
  const hide = () => {
    tip.classList.remove('visible');
    tip.hidden = true;
  };
  const show = (i) => {
    tip.textContent = describe(entries[i], data[i]);
    tip.style.left = `${Math.max(100, Math.min(el.clientWidth - 100, coords[i][0]))}px`;
    tip.style.top = `${Math.max(38, coords[i][1])}px`;
    tip.hidden = false;
    tip.classList.add('visible');
  };
  const select = (point) => {
    points.forEach((other) => {
      const active = other === point;
      other.classList.toggle('selected', active);
      other.setAttribute('aria-pressed', String(active));
    });
    onPoint(entries[Number(point.dataset.pointIndex)], data[Number(point.dataset.pointIndex)]);
  };
  points.forEach((point, i) => {
    point.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && show(i));
    point.addEventListener('pointerleave', hide);
    point.addEventListener('focus', () => show(i));
    point.addEventListener('blur', hide);
    point.addEventListener('click', () => select(point));
    point.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        select(point);
      }
    });
  });
  // A finger rarely lands on a small dot, so a tap anywhere picks the nearest point.
  el.querySelector('svg').addEventListener('click', (e) => {
    if (e.target.closest('.dot')) return;
    const box = e.currentTarget.getBoundingClientRect();
    if (!box.width) return;
    const at = ((e.clientX - box.left) / box.width) * w;
    let nearest = 0;
    coords.forEach(([cx], i) => {
      if (Math.abs(cx - at) < Math.abs(coords[nearest][0] - at)) nearest = i;
    });
    select(points[nearest]);
  });
}

/** labels and vals are aligned. With `onSelect`, a bar can be selected; selecting it again clears it. */
export function barChart(el, labels, vals, { onSelect = null, selected = null, ariaLabel = 'Bar chart', unit = 'rounds' } = {}) {
  if (!el) return;
  if (!vals.length) return empty(el, 'No data yet');
  const interactive = typeof onSelect === 'function';
  const { w, h } = size(el);
  const p = { l: 8, r: 8, t: 20, b: 28 };
  const max = Math.max(...vals, 1);
  const bw = (w - p.l - p.r) / vals.length;
  const bottom = h - p.b;
  const bars = vals
    .map((v, i) => {
      const height = Math.max((v / max) * (h - p.t - p.b), 3);
      const top = bottom - height;
      // every other month label is left out when the bars are too narrow to hold them all
      const label = bw < 30 && i % 2 ? '' : labels[i];
      const attrs = interactive
        ? `data-bar-index="${i}" tabindex="0" role="button" aria-pressed="${selected === i}" aria-label="${esc(labels[i])}: ${v} ${unit}"`
        : '';
      return `<rect class="bar-mark${interactive ? ' dist-bar' : ''}${selected === i ? ' selected' : ''}" x="${p.l + i * bw + bw * 0.15}" y="${top}" width="${bw * 0.7}" height="${height}" rx="4" ${attrs}><title>${esc(labels[i])}: ${v} ${unit}</title></rect><text class="dist-axis" x="${p.l + (i + 0.5) * bw}" y="${h - 9}" text-anchor="middle">${esc(label)}</text><text class="dist-axis" x="${p.l + (i + 0.5) * bw}" y="${top - 6}" text-anchor="middle">${v || ''}</text>`;
    })
    .join('');
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="${interactive ? 'group' : 'img'}" aria-label="${esc(ariaLabel)}">${bars}</svg>`;
  if (!interactive) return;
  const marks = [...el.querySelectorAll('.dist-bar')];
  const select = (bar) => {
    const was = bar.classList.contains('selected');
    marks.forEach((b) => {
      const active = !was && b === bar;
      b.classList.toggle('selected', active);
      b.setAttribute('aria-pressed', String(active));
    });
    onSelect(was ? null : Number(bar.dataset.barIndex));
  };
  marks.forEach((bar) => {
    bar.addEventListener('click', () => select(bar));
    bar.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        select(bar);
      }
    });
  });
}
