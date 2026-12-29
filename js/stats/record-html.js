// The parts the Games tab is drawn with (js/games-record-view.js and the files next to this one). The looks are in css/styles.css
// (.gr-*). Nothing here escapes: names and courses have to be escaped before they go in.

import { ENOUGH } from './tools.js?v=20261229-6';

export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const pct = (share) => `${Math.round(share * 100)}%`;
export const part = (n, of) => pct(of ? n / of : 0);
/** 1.3, or 2 when it is a whole number. */
export const dec = (n, digits = 1) => String(Number(n.toFixed(digits)));
export const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
/** 'Won 3, tied 1, lost 4' */
export const tallyText = ({ won, tied, lost }, word = 'tied') => `Won ${won}, ${tied ? `${word} ${tied}, ` : ''}lost ${lost}`;
export const wonOf = (x, one) => `Won ${x.won} of ${plural(x.games, one)}`;
export const isMatch = (type) => type === 'match';

export const bar = (t) => `<div class="gr-tally" aria-hidden="true">${['won', 'tied', 'lost'].map((k) => (t[k] ? `<span class="gr-${k}" style="flex-grow:${t[k]}"></span>` : '')).join('')}</div>`;
export const meter = (share, you = true) => `<i class="gr-meter" aria-hidden="true"><em class="${you ? 'gr-you' : ''}" style="width:${Math.max(0, Math.min(100, Math.round(share * 100)))}%"></em></i>`;
export const info = (key, about) => `<button class="info-trigger" type="button" data-help="${key}" aria-expanded="false" aria-label="About ${about}">i</button>`;
export const panel = (title, body, more = '') => (body ? `<section class="panel gr-panel"><div class="gr-head"><h2>${title}</h2>${more}</div>${body}</section>` : '');
export const note = (text) => (text ? `<p class="gr-note">${text}</p>` : '');
export const line = (text) => (text ? `<p class="gr-line">${text}</p>` : '');
/** A row of text with something on the right. `sub` and `under` go below the text. */
export const row = (main, value, sub = '', under = '') => `<li><div class="gr-row"><span><strong>${main}</strong>${sub ? `<small>${sub}</small>` : ''}</span>${value ? `<b>${value}</b>` : ''}</div>${under}</li>`;
export const list = (rows) => `<ul class="gr-list">${rows.join('')}</ul>`;
/** The big number of a part, and three small ones. */
export const hero = (title, sub, facts, under = '') =>
  `<section class="panel gr-hero"><div class="gr-top"><p class="gr-title">${title.text}</p>${info(title.help, title.about)}</div>${sub ? `<p class="gr-sub">${sub}</p>` : ''}${under}<dl class="gr-facts">${facts.filter(Boolean).map(([n, label]) => `<div><dd>${n}</dd><dt>${label}</dt></div>`).join('')}</dl></section>`;
export const columns = (left, right) => {
  const [a, b] = [left, right].map((x) => x.filter(Boolean).join(''));
  return `<div class="gr-columns${a && b ? '' : ' one'}">${[a, b].filter(Boolean).map((x) => `<div>${x}</div>`).join('')}</div>`;
};

/** The result in a tally of one. */
export const resultOf = (tally) => ['won', 'tied', 'lost'].find((k) => tally[k]);

/** Small boxes: [label, name, text]. The ones that are false are left out. */
export const boxes = (all) => {
  const some = all.filter(Boolean);
  return some.length ? `<div class="gr-boxes">${some.map(([label, name, text]) => `<div><small>${label}</small><strong>${name}</strong><span>${text}</span></div>`).join('')}</div>` : '';
};

/* A board puts the group in order: { id, label, value(x), sample(x), enough, show(value), note(x) }. With `share` true the value is from 0 to 1. */
export const share = (id, label, value, sample, enough, text) => ({ id, label, value, sample, enough, note: text, show: pct, share: true });
export const roundsWon = (label, of) => share('won', label, (x) => of(x).won / of(x).games, (x) => of(x).games, ENOUGH, (x) => `${of(x).won} of ${of(x).games}`);
