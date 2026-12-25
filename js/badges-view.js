// The badges as they are read: the Badges page (#badges) and one badge (#badges/<id>), with the pins and the first-visit
// summary, "Earned in this round", a friend's badges, and the pins beside a name. The pictures are in js/badge-art.js,
// their looks in css/badges.css. Nothing here touches the document until createBadgesPage() is called, so the HTML
// functions are tested without a browser (tests/badges-view.test.js).
//
// `host` is what the app provides: result() (evaluate), rounds() oldest first, pins(), setPins(ids), seen(), markSeen(),
// loaded(), dateShort(date), toast(text)

import {
  BADGES, GROUPS, GRADES, MAX_PINS, badgeOf, needsText, topGrade, topCount, spokenBadge, cleanPins, pinsToShow, hardestFirst,
} from './badge-list.js?v=20261225-9';
import { badgeHTML } from './badge-art.js?v=20261225-9';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SHOWN_ROUNDS = 10;
const BEST_FEW = 5;

const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const timesText = (n) => (n === 1 ? 'once' : `${n} times`);
const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const href = (id) => `#badges/${encodeURIComponent(id)}`;
/** The first grade this badge has that is higher than `grade`, or 0. */
const nextGrade = (b, grade) => b.takes.findIndex((t, i) => i >= grade && t !== null) + 1;

/* ------------------------------------------------------------ pins, friends, one round */

/** The three beside a name. `quiet`: said nowhere, for where the badges are only decoration. */
export function pinsHTML(pins, all, { quiet = false } = {}) {
  const counts = all || {};
  const ids = pinsToShow(pins, counts);
  if (!ids.length) return '';
  const list = ids.map((id) => badgeHTML(id, { grade: topGrade(counts[id]), count: topCount(counts[id]), size: 's', quiet })).join('');
  return `<span class="pins" ${quiet ? 'aria-hidden="true"' : 'role="group" aria-label="Badges"'}>${list}</span>`;
}

/** "Earned in this round", from the items of byRound. */
export function roundBadgesHTML(items) {
  const rows = (items || [])
    .filter((x) => badgeOf(x.id) && GRADES[x.grade])
    .map(({ id, grade, n = 1, detail = '' }) => {
      const { name } = badgeOf(id);
      const spoken = [name, GRADES[grade], n > 1 ? `${n} times in this round` : '', detail].filter(Boolean).join(', ');
      return `<li><a href="${href(id)}" aria-label="${esc(spoken)}">${badgeHTML(id, { grade, count: n, size: 'm', quiet: true })}<strong>${esc(name)}</strong><span class="rb-grade g${grade}">${GRADES[grade]}</span>${detail ? `<span class="hint">${esc(detail)}</span>` : ''}</a></li>`;
    });
  return rows.length ? `<section class="panel rb"><h2>Earned in this round</h2><ul class="rb-list">${rows.join('')}</ul></section>` : '';
}

/** A friend's badges, hardest first, with yours beside each. `theirs` and `mine` are all counts. */
export function friendBadgesHTML({ name, theirs, pins, mine } = {}) {
  const counts = theirs || {};
  const ids = hardestFirst(counts);
  if (!ids.length) return '';
  const who = name || 'Your friend';
  const picked = cleanPins(pins, counts).length ? `${pinsHTML(pins, counts)} ` : '';
  const rows = ids.map((id) => {
    const grade = topGrade(counts[id]);
    const count = topCount(counts[id]);
    const own = topGrade(mine?.[id]);
    const ownCount = own ? topCount(mine[id]) : 0;
    const you = own ? `You: ${GRADES[own]}${ownCount > 1 ? ` ×${ownCount}` : ''}` : 'You: not yet';
    return `<li>${badgeHTML(id, { grade, count, size: 'm', quiet: true })}<div><strong>${esc(badgeOf(id).name)}</strong><span>${GRADES[grade]}<span class="sr-only">, ${timesText(count)}</span></span></div><span class="fb-mine">${you}</span></li>`;
  });
  return `<section class="panel fb"><h2>Badges</h2><p>${picked}${esc(who)} has ${many(ids.length, 'badge')}. The hardest come first, with yours beside them.</p><ul class="fb-list">${rows.join('')}</ul></section>`;
}

/* ------------------------------------------------------------ the page */

const countsOf = (result, id) => result.badges.get(id)?.counts;
const pinsOf = (host, result) => cleanPins(host.pins(), result.counts);

function tileHTML(b, result) {
  const counts = countsOf(result, b.id);
  const grade = topGrade(counts);
  const count = grade ? topCount(counts) : 0;
  const lower = [];
  for (let g = grade - 1; g >= 1; g--) if (counts[g - 1]) lower.push({ g, n: counts[g - 1] });
  const first = b.takes[nextGrade(b, 0) - 1];
  const spoken = grade
    ? [spokenBadge(b.id, grade, count), ...lower.map(({ g, n }) => `${GRADES[g]} ${timesText(n)}`)].join(', ')
    : `${spokenBadge(b.id, 0)}. ${first}`;
  const under = grade ? lower.map(({ g, n }) => `${b.short[g - 1]} ×${n}`).join(' · ') : first;
  return `<li><a class="bp-badge${grade ? '' : ' off'}" href="${href(b.id)}" aria-label="${esc(spoken)}">${badgeHTML(b.id, { grade, count, ring: true, size: 'm', quiet: true })}<strong>${esc(b.name)}</strong>${grade ? `<span class="bp-top">${esc(b.short[grade - 1] || GRADES[grade])}</span>` : ''}${under ? `<span class="bp-lower">${esc(under)}</span>` : ''}</a></li>`;
}

function firstHTML(result, rounds, earned) {
  const best = hardestFirst(result.counts).slice(0, BEST_FEW);
  const title = `${rounds === 1 ? 'Your round' : `Your ${rounds} rounds`} earned ${many(earned, 'badge')}`;
  return `<section class="panel bp-first"><h2>${title}</h2><p>Badges are worked out from your rounds, so the ones you have played count too.</p>
    <div class="bp-row">${best.map((id) => badgeHTML(id, { grade: topGrade(result.counts[id]), count: topCount(result.counts[id]), size: 'l' })).join('')}</div>
    <button type="button" class="btn primary" data-bp="all">See them all</button></section>`;
}

function pinsSectionHTML(host, result, earned) {
  const picked = pinsOf(host, result);
  const text = !earned
    ? 'Once you have a badge, it shows beside your name.'
    : picked.length
      ? 'Friends see these beside your name. Open a badge to change them.'
      : 'Your hardest three show here until you pick your own. Open a badge to pick it.';
  const ids = pinsToShow(picked, result.counts);
  const row = ids.length ? `<div class="bp-row">${ids.map((id) => badgeHTML(id, { grade: topGrade(result.counts[id]), count: topCount(result.counts[id]), size: 'm' })).join('')}</div>` : '';
  return `<section class="panel bp-pins"><h2>Beside your name</h2><p>${text}</p>${row}</section>`;
}

function overviewHTML(host, result, first) {
  const rounds = host.rounds().length;
  const earned = BADGES.filter((b) => topGrade(countsOf(result, b.id))).length;
  const sum = !rounds
    ? host.loaded() ? `No rounds yet. Add one and your badges start to fill in. Here are all ${BADGES.length}.` : 'Loading your badges…'
    : earned ? `${earned} of ${BADGES.length} badges earned.` : `No badges yet. Here are all ${BADGES.length}.`;
  const groups = GROUPS.map(([key, name]) => {
    const list = BADGES.filter((b) => b.group === key);
    const has = list.filter((b) => topGrade(countsOf(result, b.id))).length;
    return `<section class="panel bp-group"><h2>${esc(name)} <span>${has} of ${list.length}</span></h2><ul class="bp-grid">${list.map((b) => tileHTML(b, result)).join('')}</ul></section>`;
  });
  return `<div class="bp">${first ? firstHTML(result, rounds, earned) : ''}${pinsSectionHTML(host, result, earned)}<p class="bp-sum" tabindex="-1">${sum} <button type="button" class="info-trigger" data-help="badges" aria-expanded="false" aria-label="About badges">i</button></p>${groups.join('')}</div>`;
}

function gradesHTML(host, b, data) {
  const items = b.takes.map((takes, i) => {
    if (takes === null) return '';
    const grade = i + 1;
    const count = data?.counts[i] || 0;
    const { first, last } = (count && data.grades[i]) || {};
    const when = !count || !first
      ? 'Not earned yet'
      : first.id === last.id ? `Earned ${host.dateShort(first.date)}` : `First ${host.dateShort(first.date)} · last ${host.dateShort(last.date)}`;
    return `<li class="g${grade}${count ? '' : ' off'}">${badgeHTML(b.id, { grade, count, size: 'm', quiet: true })}<div><strong>${GRADES[grade]}</strong><span>${esc(takes)}</span><small>${esc(when)}</small></div>${count ? `<b><span aria-hidden="true">×${count}</span><span class="sr-only">${timesText(count)}</span></b>` : ''}</li>`;
  });
  return `<section class="panel"><h2>Grades</h2><ol class="bd-grades">${items.join('')}</ol></section>`;
}

function roundsHTML(host, data, limit) {
  const list = data?.rounds || [];
  if (!list.length) return '<section class="panel"><h2>Rounds</h2><p class="hint">No round has earned it yet.</p></section>';
  const courses = new Map(host.rounds().map((r) => [r.id, r.course]));
  const rows = list.slice(0, limit).map((x) => `<li><a href="#rounds/${esc(encodeURIComponent(x.id))}"><span>${esc(courses.get(x.id) || 'Round')}</span><span class="hint">${esc(host.dateShort(x.date))}</span><b>${GRADES[x.grade]}${x.n > 1 ? ` ×${x.n}` : ''}</b></a></li>`);
  return `<section class="panel"><h2>Rounds</h2><ul class="bd-rounds">${rows.join('')}</ul>${list.length > limit ? '<button type="button" class="btn" data-bp="more">Show more</button>' : ''}</section>`;
}

function oneHTML(host, result, b, limit) {
  const data = result.badges.get(b.id);
  const grade = topGrade(data?.counts);
  const next = nextGrade(b, grade);
  const needs = needsText(b);
  let pin = '';
  if (grade) {
    const picked = pinsOf(host, result);
    const on = picked.includes(b.id);
    const why = !host.loaded() ? 'Your picks are still loading.' : !on && picked.length >= MAX_PINS ? 'You have three already. Stop showing one first.' : '';
    pin = `<button type="button" class="btn" data-bp="pin"${why ? ' aria-disabled="true" aria-describedby="bdWhy"' : ''}>${on ? 'Stop showing beside my name' : 'Show beside my name'}</button>${why ? `<p class="hint" id="bdWhy">${why}</p>` : ''}`;
  }
  return `<div class="bd"><a class="link-btn back-link" href="#badges">‹ Badges</a>
    <section class="panel bd-hero">${badgeHTML(b.id, { grade, count: grade ? topCount(data.counts) : 0, ring: true, size: 'xl' })}<h2>${esc(b.name)}</h2><p>${esc(b.line)}</p>${needs ? `<p class="hint">${esc(needs)}</p>` : ''}${next ? `<p class="bd-next">Next: ${GRADES[next]}, ${esc(lowerFirst(b.takes[next - 1]))}</p>` : ''}${pin}</section>
    ${gradesHTML(host, b, data)}${roundsHTML(host, data, limit)}</div>`;
}

/**
 * The page: show(id) when its address is opened, render() when anything changed, leave() when another page is opened,
 * reset() at sign-out.
 */
export function createBadgesPage(root, host) {
  let openId = '';
  let limit = SHOWN_ROUNDS;
  let drawn = null; // the HTML on the page: the same again is not drawn, so nothing loses its place
  let summary = false; // the first-visit summary has been on screen
  let dismissed = false; // and it has been read, though seen() may not say so yet

  const keyOf = (el) => {
    if (el.dataset.bp) return `[data-bp="${el.dataset.bp}"]`;
    const to = el.getAttribute('href');
    return to ? `${el.className === 'bp-badge' || el.className === 'bp-badge off' ? '.bp-badge' : 'a'}[href="${to.replace(/["\\]/g, '\\$&')}"]` : el.className === 'bp-sum' ? '.bp-sum' : '';
  };

  function render() {
    const result = host.result();
    const b = badgeOf(openId);
    if (host.seen()) dismissed = false;
    const first = !b && !dismissed && host.loaded() && !host.seen() && BADGES.some((x) => topGrade(countsOf(result, x.id)));
    if (first) summary = true;
    const html = b ? oneHTML(host, result, b, limit) : overviewHTML(host, result, first);
    if (html === drawn && root.firstElementChild) return;
    const active = root.ownerDocument?.activeElement;
    const key = active && active !== root && root.contains(active) ? keyOf(active) : '';
    root.innerHTML = html;
    drawn = html;
    if (key) root.querySelector(key)?.focus({ preventScroll: true });
  }

  /** The summary has been read: it does not come back. */
  function leave() {
    if (!summary) return;
    summary = false;
    if (host.seen()) return;
    dismissed = true;
    host.markSeen();
  }

  function show(id = '') {
    const next = badgeOf(id) ? id : '';
    if (next !== openId) limit = SHOWN_ROUNDS;
    openId = next;
    if (next) leave();
    render();
  }

  function togglePin() {
    const result = host.result();
    const picked = pinsOf(host, result);
    const on = picked.includes(openId);
    if (!host.loaded()) return host.toast('Your picks are still loading.');
    if (!on && picked.length >= MAX_PINS) return host.toast('You have three already. Stop showing one first.');
    const next = on ? picked.filter((id) => id !== openId) : [...picked, openId];
    host.setPins(next);
    render();
    host.toast(!on ? 'Shown beside your name' : next.length ? 'Taken off' : 'Taken off. Your hardest three show until you pick again.');
  }

  root.addEventListener('click', (e) => {
    const act = e.target.closest?.('[data-bp]')?.dataset.bp;
    if (act === 'all') {
      leave();
      render();
      root.querySelector('.bp-sum')?.focus();
    } else if (act === 'pin') togglePin();
    else if (act === 'more') {
      const from = limit;
      limit += SHOWN_ROUNDS;
      render();
      // the button goes with the last of them: the focus moves to the first of the new ones
      if (!root.querySelector('[data-bp="more"]')) root.querySelectorAll('.bd-rounds a')[from]?.focus();
    }
  });

  function reset() {
    openId = '';
    limit = SHOWN_ROUNDS;
    drawn = null;
    summary = dismissed = false;
    root.innerHTML = '';
  }

  return { show, render, leave, reset };
}
