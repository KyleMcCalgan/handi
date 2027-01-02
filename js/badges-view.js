// The badges as they are read: the Badges page (#badges) and one badge (#badges/<id>), with the pins and the first-visit
// summary, "Earned in this round", a friend's badges, and the pins beside a name. The pictures are in js/badge-art.js,
// their looks in css/badges.css. Nothing here touches the document until createBadgesPage() is called, so the HTML
// functions are tested without a browser (tests/badges-view.test.js).
//
// `host` is what the app provides: result() (evaluate), rounds() oldest first, pins(), setPins(ids), seen(), markSeen(),
// loaded(), dateShort(date), toast(text)

import {
  BADGES, GROUPS, GRADES, MAX_PINS, badgeOf, needsText, topGrade, topCount, spokenBadge, cleanPins, pinsToShow, hardestFirst,
} from './badge-list.js?v=20270102-1';
import { badgeHTML, tierArtHTML, TICK, LOCK } from './badge-art.js?v=20270102-1';
import { wake, playBadge } from './sound.js?v=20270102-1';
import { backLabel } from './trail.js?v=20270102-1';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SHOWN_ROUNDS = 10;
const BEST_FEW = 5;
const SETTLE_MS = 140; // no scrolling for this long: the slide has arrived
const GLIDE_MS = 600; // how long a press on the rail may take to get there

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

const FRIEND_FEW = 3; // shown on a friend's page before the rest are asked for

/** A friend's badges, hardest first, with yours beside each. `theirs` and `mine` are all counts; `all`: not only the first few. */
export function friendBadgesHTML({ name, theirs, pins, mine, all = false } = {}) {
  const counts = theirs || {};
  const ids = hardestFirst(counts);
  if (!ids.length) return '';
  const who = name || 'Your friend';
  const picked = cleanPins(pins, counts).length ? `${pinsHTML(pins, counts)} ` : '';
  const rows = (all ? ids : ids.slice(0, FRIEND_FEW)).map((id) => {
    const grade = topGrade(counts[id]);
    const count = topCount(counts[id]);
    const own = topGrade(mine?.[id]);
    const ownCount = own ? topCount(mine[id]) : 0;
    const you = own ? `You: ${GRADES[own]}${ownCount > 1 ? ` ×${ownCount}` : ''}` : 'You: not yet';
    return `<li>${badgeHTML(id, { grade, count, size: 'm', quiet: true })}<div><strong>${esc(badgeOf(id).name)}</strong><span>${GRADES[grade]}<span class="sr-only">, ${timesText(count)}</span></span></div><span class="fb-mine">${you}</span></li>`;
  });
  const more = ids.length > FRIEND_FEW ? `<div class="friend-more"><button class="btn small" type="button" data-act="more-badges" aria-expanded="${all}">${all ? 'Show fewer badges' : `Show all ${ids.length} badges`}</button></div>` : '';
  return `<section class="panel fb"><h2>Badges</h2><p>${picked}${esc(who)} has ${many(ids.length, 'badge')}. The hardest come first, with yours beside them.</p><ul class="fb-list">${rows.join('')}</ul>${more}</section>`;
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

/**
 * The rounds that earned one tier. The golf badges only come from qualifying rounds; the Handi badges from any, so there
 * the others are left out until `others` asks for them.
 */
function roundsHTML(host, b, data, grade, limit, others) {
  const known = new Map(host.rounds().map((r) => [r.id, r]));
  const extra = (x) => {
    const r = known.get(x.id);
    return Boolean(r) && (!r.qualifying || r.holes === 9);
  };
  const all = (data?.rounds || []).filter((x) => x.grade === grade);
  const list = others ? all : all.filter((x) => !extra(x));
  const several = tiersOf(b).length > 1;
  const title = several ? `${GRADES[grade]} rounds` : 'Rounds';
  const toggle = all.some(extra) ? `<label class="toggle bd-others"><input type="checkbox" data-bp="others"${others ? ' checked' : ''} /><span>Include non-qualifying rounds</span></label>` : '';
  const none = all.length ? 'Only non-qualifying rounds have earned it.' : several && topGrade(data?.counts) ? `No round has earned ${GRADES[grade]} yet.` : 'No round has earned it yet.';
  const rows = list.slice(0, limit).map((x) => `<li><a href="#rounds/${esc(encodeURIComponent(x.id))}"><span>${esc(known.get(x.id)?.course || 'Round')}</span><span class="hint">${esc(host.dateShort(x.date))}</span>${x.n > 1 ? `<b>×${x.n}</b>` : ''}</a></li>`);
  return `<section class="panel bd-list"><h2>${title}</h2>${toggle}${rows.length ? `<ul class="bd-rounds">${rows.join('')}</ul>` : `<p class="hint">${none}</p>`}${list.length > limit ? '<button type="button" class="btn" data-bp="more">Show more</button>' : ''}</section>`;
}

/* ------------------------------------------------------------ one badge: a card for each tier */

const tiersOf = (b) => [1, 2, 3, 4].filter((g) => b.takes[g - 1] !== null);
/** 'unlocked' · 'locked' · 'skipped': not earned as such, though a higher one is. */
const stateOf = (data, grade) => (data?.counts[grade - 1] ? 'unlocked' : topGrade(data?.counts) > grade ? 'skipped' : 'locked');
const STATES = { unlocked: 'unlocked', locked: 'locked', skipped: 'not earned on its own' };
const tierLabel = (grade, i, n, state) => `${GRADES[grade]}, ${i + 1} of ${n}, ${STATES[state]}`;

function slideHTML(host, b, data, grade, i, n, on) {
  const state = stateOf(data, grade);
  const locked = state !== 'unlocked';
  const count = data?.counts[grade - 1] || 0;
  const { first, last } = (count && data.grades[grade - 1]) || {};
  const when = !first ? '' : first.id === last.id ? `Earned ${host.dateShort(first.date)}` : `First ${host.dateShort(first.date)} · last ${host.dateShort(last.date)}`;
  const word = { unlocked: 'Unlocked', locked: 'Locked', skipped: 'Not earned on its own' }[state];
  const times = count ? `<b class="bd-times"><span aria-hidden="true">×${count}</span><span class="sr-only">${timesText(count)}</span></b>` : '';
  const worn = count && grade === topGrade(data.counts) ? '<span class="bd-worn">Your badge</span>' : '';
  const label = locked ? `${GRADES[grade]} badge, ${STATES[state]}` : `Play the ${GRADES[grade]} badge`;
  return `<div class="bd-slide g${grade}${locked ? ' locked' : ''}${state === 'skipped' ? ' skipped' : ''}${on ? ' on' : ''}" role="group" aria-roledescription="slide" aria-label="${tierLabel(grade, i, n, state)}" data-grade="${grade}">
    ${worn}<button type="button" class="bd-press" data-bp="press" data-grade="${grade}" aria-label="${label}"${on ? '' : ' tabindex="-1"'}>${tierArtHTML(b.id, { grade, count, locked })}</button>
    <strong class="bd-tier">${GRADES[grade]}</strong><span class="bd-takes">${esc(b.takes[grade - 1])}</span>
    <span class="bd-state">${word}${times}</span>${state === 'skipped' ? '<span class="bd-note">You already have a higher one.</span>' : ''}${when ? `<span class="bd-note">${esc(when)}</span>` : ''}</div>`;
}

function tiersHTML(host, b, data, current) {
  const tiers = tiersOf(b);
  const n = tiers.length;
  const slides = tiers.map((g, i) => slideHTML(host, b, data, g, i, n, g === current)).join('');
  if (n === 1) return `<div class="bd-tiers one" role="group" aria-label="${esc(b.name)}"><div class="bd-view"><div class="bd-track">${slides}</div></div></div>`;
  const rail = tiers.map((g) => {
    const state = stateOf(data, g);
    const got = state === 'unlocked';
    return `<button type="button" class="bd-tab g${g}${got ? '' : ' off'}" data-bp="tier" data-grade="${g}"${g === current ? ' aria-current="true"' : ''}>${badgeHTML(b.id, { grade: g, size: 's', quiet: true })}<span>${GRADES[g]}</span><i class="bd-mark">${got ? TICK : LOCK}</i><span class="sr-only">, ${STATES[state]}</span></button>`;
  }).join('');
  const arrow = (act, label, sign, off) => `<button type="button" class="bd-arrow ${act}" data-bp="${act}" aria-label="${label}"${off ? ' aria-disabled="true"' : ''}><span aria-hidden="true">${sign}</span></button>`;
  const got = tiers.filter((g) => stateOf(data, g) === 'unlocked').length;
  return `<div class="bd-tiers" role="group" aria-roledescription="carousel" aria-label="${esc(b.name)} tiers">
    <div class="bd-view"><div class="bd-track">${slides}</div>${arrow('prev', 'Previous tier', '‹', current === tiers[0])}${arrow('next', 'Next tier', '›', current === tiers[n - 1])}</div>
    <div class="bd-rail">${rail}</div><p class="bd-sum">${got} of ${n} tiers unlocked</p><p class="sr-only bd-said" role="status"></p></div>`;
}

/** The tier that is open: the one gone to, else the highest unlocked, else the first. */
const currentTier = (b, data, picked) => {
  const tiers = tiersOf(b);
  if (tiers.includes(picked)) return picked;
  const top = topGrade(data?.counts);
  return tiers.includes(top) ? top : tiers[0];
};

function oneHTML(host, result, b, limit, picked, others) {
  const data = result.badges.get(b.id);
  const open = currentTier(b, data, picked);
  const grade = topGrade(data?.counts);
  const next = nextGrade(b, grade);
  const needs = needsText(b);
  let pin = '';
  if (grade) {
    const picks = pinsOf(host, result);
    const on = picks.includes(b.id);
    const why = !host.loaded() ? 'Your picks are still loading.' : !on && picks.length >= MAX_PINS ? 'You have three already. Stop showing one first.' : '';
    pin = `<button type="button" class="btn" data-bp="pin"${why ? ' aria-disabled="true" aria-describedby="bdWhy"' : ''}>${on ? 'Stop showing beside my name' : 'Show beside my name'}</button>${why ? `<p class="hint" id="bdWhy">${why}</p>` : ''}`;
  }
  return `<div class="bd"><a class="link-btn back-link" href="#badges">‹ ${esc(backLabel('Badges'))}</a>
    <section class="panel bd-hero"><h2>${esc(b.name)}</h2><p>${esc(b.line)}</p>${needs ? `<p class="hint">${esc(needs)}</p>` : ''}${tiersHTML(host, b, data, open)}${next ? `<p class="bd-next">Next: ${GRADES[next]}, ${esc(lowerFirst(b.takes[next - 1]))}</p>` : ''}${pin}</section>
    ${roundsHTML(host, b, data, open, limit, others)}</div>`;
}

/**
 * The page: show(id) when its address is opened, render() when anything changed, leave() when another page is opened,
 * reset() at sign-out.
 */
export function createBadgesPage(root, host) {
  let openId = '';
  let limit = SHOWN_ROUNDS;
  let others = false; // the rounds that do not qualify are listed too
  let listed = 0; // the tier whose rounds are listed
  let drawn = null; // what is on the page, whichever tier is open: the same again is not drawn, so nothing loses its place
  let summary = false; // the first-visit summary has been on screen
  let dismissed = false; // and it has been read, though seen() may not say so yet
  let picked = 0; // the tier gone to; 0: not yet, so the highest unlocked
  let played = 0; // the tier whose entrance has run
  let enter = false; // the badge has just been opened: its entrance runs once
  let gone = false; // another page was opened since
  let aim = 0; // where a press on the rail is gliding to
  let settling = 0;
  let waitingFrame = 0;
  let watcher = null;

  const keyOf = (el) => {
    if (el.dataset.bp) return `[data-bp="${el.dataset.bp}"]${el.dataset.grade ? `[data-grade="${Number(el.dataset.grade)}"]` : ''}`;
    const to = el.getAttribute('href');
    return to ? `${el.className === 'bp-badge' || el.className === 'bp-badge off' ? '.bp-badge' : 'a'}[href="${to.replace(/["\\]/g, '\\$&')}"]` : el.className === 'bp-sum' ? '.bp-sum' : '';
  };

  /* ---- the cards of one badge. All of this does nothing where there is no layout (the tests, jsdom) */

  const view = () => root.ownerDocument?.defaultView;
  const track = () => root.querySelector('.bd-track');
  const slides = () => [...root.querySelectorAll('.bd-slide')];
  const slideOf = (grade) => root.querySelector(`.bd-slide[data-grade="${grade}"]`);
  const still = () => Boolean(view()?.matchMedia?.('(prefers-reduced-motion: reduce)').matches || root.closest?.('.still'));
  const current = () => {
    const b = badgeOf(openId);
    return b ? currentTier(b, host.result().badges.get(b.id), picked) : 0;
  };
  /** Where the track is scrolled to when `slide` is in the middle. */
  const leftOf = (t, slide) => slide.offsetLeft - (t.clientWidth - slide.offsetWidth) / 2;

  /** The list of rounds again, for the open tier: nothing else on the page is touched. */
  function drawRounds() {
    const b = badgeOf(openId);
    const list = b && root.querySelector('.bd-list');
    if (!list) return false;
    listed = current();
    list.outerHTML = roundsHTML(host, b, host.result().badges.get(b.id), listed, limit, others);
    return true;
  }

  /** Everything that says which tier is open. `picked` is already that tier. */
  function mark(grade) {
    if (grade !== listed) {
      limit = SHOWN_ROUNDS;
      drawRounds();
    }
    const list = slides();
    const at = list.findIndex((s) => Number(s.dataset.grade) === grade);
    list.forEach((s, i) => {
      s.classList.toggle('on', i === at);
      if (i !== at) s.classList.remove('play', 'shake');
      const button = s.querySelector('.bd-press');
      if (i === at) button?.removeAttribute('tabindex');
      else button?.setAttribute('tabindex', '-1');
    });
    for (const tab of root.querySelectorAll('.bd-tab')) {
      if (Number(tab.dataset.grade) === grade) tab.setAttribute('aria-current', 'true');
      else tab.removeAttribute('aria-current');
    }
    for (const [name, end] of [['prev', 0], ['next', list.length - 1]]) {
      const arrow = root.querySelector(`.bd-arrow.${name}`);
      if (at === end) arrow?.setAttribute('aria-disabled', 'true');
      else arrow?.removeAttribute('aria-disabled');
    }
  }

  /** Runs a slide's movement from the start: 'play' is the entrance of its grade, 'shake' the padlock. */
  function run(slide, name) {
    if (!slide) return;
    slide.classList.remove('play', 'shake');
    void slide.offsetWidth; // so that it starts again
    slide.classList.add(name);
  }

  function arrive() {
    aim = 0;
    const grade = current();
    if (!grade || grade === played) return;
    played = grade;
    const slide = slideOf(grade);
    if (slide && !slide.classList.contains('locked')) run(slide, 'play');
  }
  const settle = (ms = SETTLE_MS) => {
    clearTimeout(settling);
    settling = setTimeout(arrive, ms);
  };

  /** To one tier: a press on the rail or an arrow, or an arrow key. */
  function goTo(grade) {
    const b = badgeOf(openId);
    const tiers = b ? tiersOf(b) : [];
    const i = tiers.indexOf(grade);
    if (i < 0) return;
    const focused = root.ownerDocument?.activeElement;
    picked = aim = grade;
    mark(grade);
    const t = track();
    const slide = slideOf(grade);
    if (t && slide) {
      const left = leftOf(t, slide);
      if (t.scrollTo) t.scrollTo({ left, behavior: still() ? 'auto' : 'smooth' });
      else t.scrollLeft = left;
    }
    // the focus does not stay on a card that has gone off the side
    if (focused?.classList?.contains('bd-press')) slide?.querySelector('.bd-press')?.focus({ preventScroll: true });
    const said = root.querySelector('.bd-said');
    if (said) said.textContent = tierLabel(grade, i, tiers.length, stateOf(host.result().badges.get(b.id), grade));
    settle(GLIDE_MS);
  }

  function step(by) {
    const b = badgeOf(openId);
    if (!b) return;
    const tiers = tiersOf(b);
    const to = tiers[tiers.indexOf(current()) + by];
    if (to) goTo(to);
  }

  /** A swipe: the rail follows the card in the middle. */
  function followScroll() {
    waitingFrame = 0;
    const t = track();
    if (!t?.clientWidth) return;
    let best = null;
    let near = Infinity;
    for (const s of slides()) {
      const far = Math.abs(leftOf(t, s) - t.scrollLeft);
      if (far < near) [best, near] = [s, far];
    }
    const grade = Number(best?.dataset.grade);
    if (!grade || (aim && grade !== aim)) return void settle(GLIDE_MS);
    if (grade !== current()) {
      picked = grade;
      mark(grade);
    }
    settle();
  }

  function stopCards() {
    clearTimeout(settling);
    if (waitingFrame) view()?.cancelAnimationFrame?.(waitingFrame);
    waitingFrame = aim = 0;
    watcher?.disconnect();
    watcher = null;
  }

  /** The open tier is put in the middle at once, with no scrolling to be seen. */
  function place() {
    const grade = current();
    const t = track();
    const slide = grade ? slideOf(grade) : null;
    if (!t || !slide) return;
    if (t.clientWidth) t.scrollLeft = leftOf(t, slide);
    const Observer = view()?.IntersectionObserver;
    if (!watcher && Observer) {
      const tiers = root.querySelector('.bd-tiers');
      // out of sight: everything on the cards waits
      watcher = new Observer((seen) => tiers.classList.toggle('away', !seen.at(-1).isIntersecting));
      watcher.observe(tiers);
    }
    if (enter) {
      enter = false;
      if (!slide.classList.contains('locked')) run(slide, 'play');
    }
    played = grade;
  }

  function render() {
    const result = host.result();
    const b = badgeOf(openId);
    if (host.seen()) dismissed = false;
    const first = !b && !dismissed && host.loaded() && !host.seen() && BADGES.some((x) => topGrade(countsOf(result, x.id)));
    if (first) summary = true;
    // whichever tier is open, so that going to another one is not a reason to draw again
    const data = b && result.badges.get(b.id);
    const key = b
      ? oneHTML(host, result, b, 0, 0, true) + tiersOf(b).map((g) => roundsHTML(host, b, data, g, Infinity, true)).join('')
      : overviewHTML(host, result, first);
    if (key === drawn && root.firstElementChild) return;
    const active = root.ownerDocument?.activeElement;
    const focus = active && active !== root && root.contains(active) ? keyOf(active) : '';
    stopCards();
    root.innerHTML = b ? oneHTML(host, result, b, limit, picked, others) : key;
    listed = b ? current() : 0;
    drawn = key;
    if (focus) root.querySelector(focus)?.focus({ preventScroll: true });
    if (b) place();
  }

  /** Another page: the cards stop, and the summary has been read and does not come back. */
  function leave() {
    gone = true;
    stopCards();
    if (!summary) return;
    summary = false;
    if (host.seen()) return;
    dismissed = true;
    host.markSeen();
  }

  function show(id = '') {
    const next = badgeOf(id) ? id : '';
    if (next !== openId) {
      limit = SHOWN_ROUNDS;
      picked = played = 0;
    }
    enter = Boolean(next) && (next !== openId || gone);
    openId = next;
    if (next) leave();
    gone = false;
    const before = drawn;
    render();
    if (next && drawn === before) place(); // back to the same badge: the browser may have lost the place
  }

  /** After "Show more" or the switch for non-qualifying rounds. */
  function redrawRounds() {
    if (drawRounds()) return;
    drawn = null;
    render();
  }

  function togglePin() {
    const result = host.result();
    const picks = pinsOf(host, result);
    const on = picks.includes(openId);
    if (!host.loaded()) return host.toast('Your picks are still loading.');
    if (!on && picks.length >= MAX_PINS) return host.toast('You have three already. Stop showing one first.');
    const next = on ? picks.filter((id) => id !== openId) : [...picks, openId];
    host.setPins(next);
    render();
    host.toast(!on ? 'Shown beside your name' : next.length ? 'Taken off' : 'Taken off. Your hardest three show until you pick again.');
  }

  /** A press on a big badge. */
  function pressed(grade) {
    if (grade !== current()) {
      const t = track();
      if (!t?.clientWidth || t.scrollWidth > t.clientWidth + 1) return goTo(grade); // the edge of the card beside
      picked = grade;
      mark(grade); // a wide screen shows every card: there is nowhere to glide to, so it plays at once
      played = grade;
    }
    picked = grade;
    const slide = slideOf(grade);
    if (stateOf(host.result().badges.get(openId), grade) !== 'unlocked') return run(slide, 'shake');
    wake();
    playBadge(grade);
    run(slide, 'play');
  }

  root.addEventListener('click', (e) => {
    const el = e.target.closest?.('[data-bp]');
    const act = el?.dataset.bp;
    if (act === 'all') {
      leave();
      render();
      root.querySelector('.bp-sum')?.focus();
    } else if (!act) {
      // anywhere on a card opens its tier
      const card = e.target.closest?.('.bd-slide');
      if (card && Number(card.dataset.grade) !== current()) goTo(Number(card.dataset.grade));
    } else if (act === 'others') {
      others = !others;
      limit = SHOWN_ROUNDS;
      redrawRounds();
      root.querySelector('[data-bp="others"]')?.focus({ preventScroll: true });
    } else if (act === 'pin') togglePin();
    else if (act === 'press') pressed(Number(el.dataset.grade));
    else if (act === 'tier') goTo(Number(el.dataset.grade));
    else if (act === 'prev') step(-1);
    else if (act === 'next') step(1);
    else if (act === 'more') {
      const from = limit;
      limit += SHOWN_ROUNDS;
      redrawRounds();
      // the button goes with the last of them: the focus moves to the first of the new ones
      if (!root.querySelector('[data-bp="more"]')) root.querySelectorAll('.bd-rounds a')[from]?.focus();
    }
  });

  root.addEventListener('keydown', (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !e.target.closest?.('.bd-tiers')) return;
    e.preventDefault();
    const onTab = e.target.closest('.bd-tab');
    step(by);
    if (onTab) root.querySelector(`.bd-tab[data-grade="${current()}"]`)?.focus({ preventScroll: true });
  });

  // scroll does not bubble, so it is caught on the way down
  root.addEventListener('scroll', (e) => {
    if (!e.target.classList?.contains('bd-track') || waitingFrame) return;
    const frame = view()?.requestAnimationFrame;
    if (frame) waitingFrame = frame.call(view(), followScroll);
    else followScroll();
  }, true);
  // a finger or the wheel takes over from a glide
  for (const type of ['touchstart', 'pointerdown', 'wheel']) {
    root.addEventListener(type, (e) => {
      if (e.target.closest?.('.bd-track')) aim = 0;
    }, { passive: true });
  }

  // the open badge leans a little towards the pointer or finger
  const level = (el) => {
    el.style.removeProperty('--tx');
    el.style.removeProperty('--ty');
  };
  root.addEventListener('pointermove', (e) => {
    const button = e.target.closest?.('.bd-slide.on:not(.locked) .bd-press');
    if (!button || still()) return;
    const box = button.getBoundingClientRect();
    const part = (at, from, size) => Math.max(-1, Math.min(1, ((at - from) / size) * 2 - 1));
    button.style.setProperty('--ty', `${(part(e.clientX, box.left, box.width) * 11).toFixed(1)}deg`);
    button.style.setProperty('--tx', `${(part(e.clientY, box.top, box.height) * -11).toFixed(1)}deg`);
  }, { passive: true });
  for (const type of ['pointerout', 'pointercancel', 'pointerup']) {
    root.addEventListener(type, (e) => {
      const button = e.target.closest?.('.bd-press');
      if (button && !(type === 'pointerout' && button.contains(e.relatedTarget))) level(button);
    }, { passive: true });
  }

  function reset() {
    openId = '';
    limit = SHOWN_ROUNDS;
    drawn = null;
    summary = dismissed = enter = gone = others = false;
    picked = played = listed = 0;
    stopCards();
    root.innerHTML = '';
  }

  return { show, render, leave, reset };
}
