// The Friends view: who is playing now, your friends, requests, adding friends, your friend code (all of that is drawn by
// js/friends-list.js) and, one click in, each friend's profile.
//
// Friends see all of each other's statistics (js/profile.js builds them; firestore.rules enforces who can read
// them): the same view you have of yourself, with every round on a page of its own, a course-by-course breakdown and
// a handicap trend. A friend's own phone publishes theirs, so one who last opened an older version may show less.
// Every name and course comes from another person, so all of it is escaped.
//
// The app tells this view about changes through `setFriends` and asks it to
// draw through `renderFriends`. `initFriends` supplies what it needs from the
// app: getMine() -> { handicap, mode } | null, myBadges() -> your own badge counts, versus(uid) -> HTML of you against that friend, or '', toast(text), go(param), which moves to a friend's
// profile or round by its address, status() of the connection, and playing (js/playing-now.js) and
// sharing (js/playing-share.js) for friends who are playing now.

import * as social from './social.js?v=20270102-1';
import { decodeCounts } from './badge-list.js?v=20270102-1';
import { friendBadgesHTML, pinsHTML } from './badges-view.js?v=20270102-1';
import { confirmDialog } from './dialog.js?v=20270102-1';
import { company, friendHTML, switchHTML } from './playing.js?v=20270102-1';
import { esc, avatar, listHTML, playingHTML, checkHTML, checkedText, cardsHTML } from './friends-list.js?v=20270102-1';
import { timeAgo, liveDailyStreak, signedOver, comparable, fromShared } from './profile.js?v=20270102-1';
import { roundGroups } from './round-list.js?v=20270102-1';
import { roundDetailHTML } from './round-detail.js?v=20270102-1';
import { scoreRecord } from './stats.js?v=20270102-1';
import { lineChart } from './charts.js?v=20270102-1';
import { backLabel } from './trail.js?v=20270102-1';

const $ = (id) => document.getElementById(id);
const todayUtc = () => new Date().toISOString().slice(0, 10);
const dateShort = (d) => {
  const [y, m, day] = String(d).split('-');
  return day && m && y ? `${day}/${m}/${y}` : '—';
};

let host = null;
let wired = false;
let friends = [];
let viewing = null; // a friend's uid while their profile is open
let viewingRound = ''; // and the id of one of their rounds, while it is open
let roundsShown = 20;
let allBadgesOf = ''; // the friend whose badges are all shown, kept while their rounds are looked at
const sharedRounds = new Map(); // friend uid -> { rounds: [...] } | null ; absent = not fetched yet
let message = { text: '', error: false };
let draftCode = '';
let searchTerm = '';
let searchResults = null;
let searching = false;
const summaries = new Map(); // friend uid -> shared summary | null (none shared) ; absent = not fetched yet
let fetching = false;
let sawPlaying = ''; // a friend who was playing while their page was open
const drawn = new WeakMap(); // what is in the parts about playing

const isActive = () => $('friends') && $('friends').classList.contains('active');

/* ------------------------------------------------------------------ data */

export function setFriends(list) {
  friends = list;
  if (isActive()) {
    renderFriends();
    loadSummaries();
  }
}

export function resetFriends() {
  friends = [];
  viewing = null;
  viewingRound = '';
  sharedRounds.clear();
  summaries.clear();
  sawPlaying = '';
  draftCode = '';
  searchTerm = '';
  searchResults = null;
  searching = false;
  message = { text: '', error: false };
  const page = $('friendsPage');
  if (page) page.innerHTML = '';
}

// Fetches every friend's shared summary once per visit (the social layer caches for a minute).
async function loadSummaries({ force = false } = {}) {
  if (fetching) return;
  const todo = friends.filter((f) => f.status === 'friend');
  if (!todo.length) return;
  fetching = true;
  try {
    await Promise.all(
      todo.map(async (f) => {
        summaries.set(f.uid, await social.fetchShared(f.uid, { force }));
      }),
    );
  } catch (error) {
    console.warn('could not load friend summaries', error);
  } finally {
    fetching = false;
  }
  if (isActive()) renderFriends();
  loadRoundsFor(viewing);
}

// A friend's rounds are only read when you open their profile. An older version may not have published any.
async function loadRoundsFor(uid, { force = false } = {}) {
  const s = uid && summaries.get(uid);
  if (!s || s.level !== 'full' || (sharedRounds.has(uid) && !force)) return;
  try {
    sharedRounds.set(uid, await social.fetchSharedRounds(uid, { force }));
  } catch (error) {
    console.warn('could not load a friend\'s rounds', error);
    sharedRounds.set(uid, null);
  }
  if (isActive() && viewing === uid) renderFriends();
}

/** Called each time the Friends view opens, with the part of the address after #friends/ if there is one. */
export function showFriends(param = null) {
  if (sawPlaying !== param?.friend) sawPlaying = '';
  viewing = (param && param.friend) || null;
  viewingRound = (param && param.round) || '';
  roundsShown = 20;
  message = { text: '', error: false };
  renderFriends();
  loadSummaries({ force: true });
}

/* ---------------------------------------------------------------- pieces */

function displayName(f) {
  const s = summaries.get(f.uid);
  return (s && s.name) || f.name;
}

function nameOf(uid) {
  const f = friends.find((x) => x.uid === uid);
  return f ? displayName(f) : 'A friend';
}

const friendShown = () => (viewing && friends.find((f) => f.uid === viewing && f.status === 'friend')) || null;

function cardMeta(f) {
  const s = summaries.get(f.uid);
  if (s === undefined) return 'Loading…';
  if (s === null) return 'No statistics yet';
  const parts = [];
  if (typeof s.handicap === 'number') parts.push('Handicap ' + s.handicap.toFixed(1));
  if (typeof s.roundsCount === 'number') parts.push(s.roundsCount + (s.roundsCount === 1 ? ' round' : ' rounds'));
  const streak = liveDailyStreak(s.game, todayUtc());
  if (streak > 1) parts.push(streak + '-day streak');
  return parts.length ? parts.join(' · ') : 'No statistics yet';
}

function stat(label, value, foot = '') {
  return `<div class="card"><div class="card-head"><div class="k">${esc(label)}</div></div><div class="v">${value}</div>${foot ? `<div class="foot">${foot}</div>` : ''}</div>`;
}

/** What the pieces of the list need (js/friends-list.js). */
const listView = () => ({
  friends,
  profile: social.getProfile(),
  me: social.getBackend()?.uid || '',
  state: host.playing.state(),
  sharing: host.sharing.state(),
  search: { term: searchTerm, results: searchResults, busy: searching },
  code: draftCode,
  message,
  name: nameOf,
  meta: cardMeta,
  pins: pinsOfFriend,
});

/** The badges beside a friend's name, or '' when they share none. */
function pinsOfFriend(uid) {
  const s = summaries.get(uid);
  return s ? pinsHTML(s.pins, decodeCounts(s.badges)) : '';
}

/** A friend's badges with yours beside them, or '' when they have none. Yours are only worked out when theirs are there. */
function badgesOfFriend(name, s) {
  const theirs = decodeCounts(s?.badges);
  return Object.keys(theirs).length ? friendBadgesHTML({ name, theirs, mine: host.myBadges(), all: allBadgesOf === viewing }) : '';
}

/* ----------------------------------------------------------- playing now */

/** The panel on a friend's page while they play, and what it says for as long as the page is open after that. */
function heroHTML(f) {
  const { state, name, me } = listView();
  const row = state.rows.find((r) => r.uid === f.uid);
  if (row) {
    sawPlaying = f.uid;
    return friendHTML(row, name(f.uid), company(row, state.mine ? [...state.rows, state.mine] : state.rows, name, me), state.now);
  }
  const who = esc(name(f.uid));
  return sawPlaying === f.uid ? `<p class="pn-over">${who} is no longer playing. A finished round shows under Rounds once ${who} has added it.</p>` : '';
}

const PLAYING = {
  list: () => playingHTML(listView()),
  check: () => checkHTML(host.playing.state()),
  cards: () => cardsHTML(listView()),
  switch: () => switchHTML(host.sharing.state(), host.playing.state().mine),
  hero: () => {
    const f = friendShown();
    return f ? heroHTML(f) : '';
  },
};

/** Runs `draw`, and gives the focus back to the same button or field if that was drawn again. */
function keepingFocus(draw) {
  const el = document.activeElement;
  const page = $('friendsPage');
  const { act, id, open } = el?.dataset || {};
  const part = el?.closest?.('[data-pn]')?.dataset.pn;
  const at = !page.contains(el) ? '' : el.id ? '#' + CSS.escape(el.id) : act ? `[data-act="${act}"]${id ? `[data-id="${CSS.escape(id)}"]` : ''}` : open ? `[data-open="${CSS.escape(open)}"]` : '';
  draw();
  if (!at || document.contains(el)) return;
  const again = (part && page.querySelector(`[data-pn="${part}"] ${at}`)) || page.querySelector(at);
  again?.focus({ preventScroll: true });
  if (again?.matches('#friendCodeInput, #playerSearch')) again.setSelectionRange(again.value.length, again.value.length);
}

/** After a check, or as time passes: only the parts about playing, and only those that say something else now. */
function paintPlaying() {
  if (!host || !isActive() || viewingRound) return;
  keepingFocus(() => {
    for (const el of $('friendsPage').querySelectorAll('[data-pn]')) {
      const html = PLAYING[el.dataset.pn]();
      if (drawn.get(el) === html) continue;
      drawn.set(el, html);
      el.innerHTML = html;
    }
  });
}

async function checkAgain() {
  await host.playing.refresh();
  const line = $('pnStatus');
  if (line) line.textContent = checkedText(host.playing.state());
}

/* --------------------------------------------------------------- profile */

function comparisonFoot(s) {
  const mine = host.getMine();
  if (!comparable(mine, s)) return '';
  const diff = Math.round((mine.handicap - s.handicap) * 10) / 10;
  const unit = s.mode === 'differential' ? 'differential' : 'over par';
  if (diff === 0) return `You: ${mine.handicap.toFixed(1)} · level on ${unit}`;
  return `You: ${mine.handicap.toFixed(1)} · ${Math.abs(diff).toFixed(1)} ${diff < 0 ? 'better' : 'higher'} than them`;
}

const listCtx = (s) => ({
  ratingMode: s.mode === 'differential',
  value: (r) => (Number.isFinite(r.value) ? r.value : null),
  signed: signedOver,
  dateShort,
  esc,
  handicap: typeof s.handicap === 'number' ? s.handicap : null,
});

/** A friend's rounds as the round pages expect them, newest first. */
const friendRounds = (uid) => {
  const doc = sharedRounds.get(uid);
  return doc ? doc.rounds.map(fromShared) : null;
};

/** Course by course: how often, the average and best, and which tees. */
function coursesHTML(rounds) {
  const byCourse = new Map();
  for (const r of rounds) {
    const key = r.courseId || r.course;
    if (!byCourse.has(key)) byCourse.set(key, { name: r.course, rounds: [], tees: new Map() });
    const c = byCourse.get(key);
    c.rounds.push(r);
    const t = c.tees.get(r.teeId || r.tee) || { name: r.tee, n: 0, rating: null, slope: null, set: '' };
    t.n++;
    if (Number.isFinite(r.rating) && t.rating === null) Object.assign(t, { rating: r.rating, slope: r.slope, set: r.ratingSet });
    c.tees.set(r.teeId || r.tee, t);
  }
  const list = [...byCourse.values()].sort((a, b) => b.rounds.length - a.rounds.length || a.name.localeCompare(b.name));
  if (!list.length) return '<div class="empty">No rounds recorded yet.</div>';
  return list
    .map((c) => {
      const record = scoreRecord(c.rounds);
      const last = c.rounds.reduce((m, r) => (r.date > m ? r.date : m), '');
      const tees = [...c.tees.values()]
        .sort((a, b) => b.n - a.n)
        .map((t) => `<span class="chip-static">${esc(t.name || 'Tees')} · ${t.n}${t.rating !== null ? ` · ${esc(t.rating)}/${esc(t.slope)}` : ''}</span>`)
        .join('');
      return `<div class="fc-row"><div class="fc-main"><strong>${esc(c.name || 'Unknown course')}</strong>
        <span class="hint">${c.rounds.length} ${c.rounds.length === 1 ? 'round' : 'rounds'}${record ? ` · average ${record.average.toFixed(1)} · best ${record.best}` : ''} · last ${esc(dateShort(last))}</span>
        <div class="fc-tees">${tees}</div></div></div>`;
    })
    .join('');
}

function roundPageHTML(f, s, rounds) {
  const r = rounds.find((x) => x.id === viewingRound);
  const name = (s && s.name) || f.name;
  if (!r) {
    return `<button class="link-btn back-link" type="button" data-act="open-friend" data-id="${esc(f.uid)}">‹ ${esc(backLabel(name))}</button><div class="panel"><div class="empty">That round is not available.</div></div>`;
  }
  const here = r.holes !== 9 ? scoreRecord(rounds.filter((x) => x.courseId === r.courseId && x.teeId === r.teeId), r) : null;
  const q = rounds.filter((x) => x.qualifying && x.holes !== 9 && Number.isFinite(x.after));
  const prev = [...q].filter((x) => x.date < r.date || (x.date === r.date && x.id < r.id)).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))[0];
  const status = r.holes === 9
    ? { tone: 'off', title: 'Not counted', text: '9-hole rounds do not count towards the estimate yet.' }
    : !r.qualifying
      ? { tone: 'off', title: 'Not counted', text: 'This round is marked as not qualifying.' }
      : r.counts
        ? { tone: 'good', title: 'Counts towards their handicap', text: 'One of the scores their handicap is built from now.' }
        : { tone: 'plain', title: 'Not one of the counted scores', text: 'It is not among the scores their handicap uses now.' };
  const i = rounds.findIndex((x) => x.id === r.id);
  const asc = [...rounds].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const at = asc.findIndex((x) => x.id === r.id);
  return roundDetailHTML({
    round: r,
    readOnly: true,
    backLabel: backLabel(name),
    ratingMode: s.mode === 'differential',
    value: r.value,
    ratingLine: Number.isFinite(r.rating) ? `${r.ratingSet === 'women' ? "Women's" : "Men's"} ${r.rating} / ${r.slope}` : '',
    // a differential without its rating: they keep that rating for themselves
    ratingTag: !Number.isFinite(r.rating) && Number.isFinite(r.value) && s.mode === 'differential' ? 'Their own, kept private' : '',
    status,
    after: Number.isFinite(r.after) ? { value: r.after, delta: prev && Number.isFinite(prev.after) ? r.after - prev.after : null } : null,
    here,
    older: i >= 0 && at > 0 ? asc[at - 1].id : '',
    newer: at >= 0 && at < asc.length - 1 ? asc[at + 1].id : '',
    esc,
    signed: signedOver,
    dateShort,
  });
}

function profileHTML(f) {
  const s = summaries.get(f.uid);
  const name = (s && s.name) || f.name;
  const full = s && s.level === 'full';
  const rounds = full ? friendRounds(f.uid) : null;
  if (viewingRound && full && rounds) {
    return `<div data-friend-round>${roundPageHTML(f, s, rounds)}</div>`;
  }
  const head = `
    <button class="link-btn back-link" type="button" data-act="back">‹ ${esc(backLabel('All friends'))}</button>
    <div class="profile-head">
      ${avatar(f.uid, name, 'xl')}
      <div>
        <div class="profile-who"><h2 class="profile-name">${esc(name)}</h2>${pinsOfFriend(f.uid)}</div>
        <div class="hint">${s ? (s.updatedAtMs ? 'Updated ' + esc(timeAgo(s.updatedAtMs)) : '') : ''}</div>
      </div>
      <button class="btn danger small profile-remove" type="button" data-act="remove" data-id="${esc(f.id)}" data-name="${esc(name)}">Remove friend</button>
    </div>
    <div class="pn-place" data-pn="hero">${heroHTML(f)}</div>`;
  // from your own cards, so it is there without their statistics, and without signal
  const versus = host.versus?.(f.uid) || '';
  if (s === undefined) return head + '<div class="panel friend-section"><div class="empty">Loading…</div></div>' + versus;
  if (s === null || s.level === 'none') {
    return head + `<div class="panel friend-section"><div class="empty">${esc(name)}’s statistics show here the next time they open Handi.</div></div>${versus}`;
  }

  const badges = badgesOfFriend(name, s);
  const hasHandicap = typeof s.handicap === 'number';
  const kind = s.mode === 'differential' ? 'Course differential' : 'Over par';
  const cards = [];
  cards.push(hasHandicap
    ? stat('Estimated handicap', s.handicap.toFixed(1), esc(kind) + (comparisonFoot(s) ? ' · ' + esc(comparisonFoot(s)) : ''))
    : stat('Estimated handicap', '—', 'No handicap yet'));
  cards.push(stat('Rounds recorded', s.roundsCount ?? 0, `${s.qualifyingCount ?? 0} qualifying`));
  cards.push(s.best
    ? stat('Best round', signedOver(s.best.over), `${s.best.score}/${s.best.par} · ${esc(s.best.course || 'Unknown course')} · ${esc(dateShort(s.best.date))}`)
    : stat('Best round', '—', 'No qualifying rounds yet'));

  let body;
  if (full && rounds) {
    const shown = rounds.slice(0, roundsShown);
    const trend = rounds.filter((r) => r.qualifying && Number.isFinite(r.after)).length >= 2;
    body = `${trend ? '<div class="panel friend-section"><div class="panel-head"><div><h2>Handicap trend</h2></div></div><div class="chart" id="friendTrend"></div></div>' : ''}
      <div class="panel friend-section"><div class="panel-head"><div><h2>Rounds</h2><p>${rounds.length} ${rounds.length === 1 ? 'round' : 'rounds'}. Tap one to open it.</p></div></div>
        <div class="round-list rounds-all friend-rounds">${rounds.length ? roundGroups(shown, listCtx(s)) : '<div class="empty">No rounds recorded yet.</div>'}</div>
        ${rounds.length > shown.length ? `<div class="friend-more"><button class="btn small" type="button" data-act="more-rounds">Show more rounds</button></div>` : ''}</div>
      <div class="panel friend-section"><div class="panel-head"><div><h2>Courses</h2><p>Where they play, and from which tees.</p></div></div>${coursesHTML(rounds)}</div>`;
  } else {
    const recent = s.recent
      ? `<div class="tablewrap"><table class="table"><thead><tr><th>Date</th><th>Course</th><th>Score</th><th>Vs par</th></tr></thead><tbody>${s.recent
          .map((r) => `<tr><td>${esc(dateShort(r.date))}</td><td class="course" title="${esc(r.course)}">${esc(r.course || 'Unknown course')}${r.q ? '' : ' <span class="pill no">Not counted</span>'}</td><td>${esc(r.score)}/${esc(r.par)}</td><td class="num">${esc(signedOver(r.score - r.par))}</td></tr>`)
          .join('')}</tbody></table></div>`
      : `<div class="empty">${s.roundsCount === 0 ? 'No rounds recorded yet.' : 'No rounds to show.'}</div>`;
    body = `<div class="panel friend-section"><div class="panel-head"><div><h2>Latest five rounds</h2></div></div>${recent}</div>
      ${full ? `<div class="hint friend-section">${rounds === undefined || !sharedRounds.has(f.uid) ? 'Loading their rounds…' : 'Their other rounds could not be loaded.'}</div>` : `<div class="hint friend-section">Every round shows here the next time ${esc(name)} opens Handi.</div>`}`;
  }

  let game = '<div class="empty">No Handi Golf stats yet.</div>';
  if (s.game) {
    const g = s.game;
    const streak = liveDailyStreak(g, todayUtc());
    const tiles = [];
    if (typeof g.holes === 'number') {
      tiles.push(['Holes played', g.holes]);
      tiles.push(['Average vs par', (g.avgVsPar > 0 ? '+' : '') + g.avgVsPar.toFixed(2)]);
      tiles.push(['Best par-or-better streak', g.bestStreak]);
      tiles.push(['Birdies', g.birdies]);
      tiles.push(['Eagles', g.eagles]);
      tiles.push(['Holes in one', g.holesInOne]);
    }
    if (g.dailyLast) {
      tiles.push(['Daily streak', streak + (streak === 1 ? ' day' : ' days')]);
      tiles.push(['Best Daily streak', g.dailyBest + (g.dailyBest === 1 ? ' day' : ' days')]);
    }
    game = `<div class="game-tiles">${tiles.map(([k, v]) => `<div class="statbox"><div class="n">${esc(v)}</div><div class="l">${esc(k)}</div></div>`).join('')}</div>`;
  }

  return `${head}${badges}
    <div class="cards cards3">${cards.join('')}</div>
    ${versus}
    ${body}
    <div class="panel friend-section"><div class="panel-head"><div><h2>Handi Golf</h2></div></div>${game}</div>`;
}

/* ---------------------------------------------------------------- render */

export function renderFriends() {
  const page = $('friendsPage');
  if (!page) return;
  const friend = friendShown();
  keepingFocus(() => (page.innerHTML = friend ? profileHTML(friend) : listHTML(listView())));
  page.querySelectorAll('[data-pn]').forEach((el) => drawn.set(el, PLAYING[el.dataset.pn]()));
  const trend = friend && $('friendTrend');
  if (trend) {
    const pts = (friendRounds(friend.uid) || [])
      .filter((r) => r.qualifying && Number.isFinite(r.after))
      .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    lineChart(trend, pts, {
      values: (r) => r.after,
      describe: (r, v) => `${dateShort(r.date)}: handicap ${v.toFixed(1)}`,
      ariaLabel: 'Handicap over time',
      emptyText: 'Appears after a few qualifying rounds.',
    });
  }
}

function setMessage(text, error = false) {
  message = { text, error };
  renderFriends();
}

/* --------------------------------------------------------------- actions */

async function onClick(evt) {
  if (evt.target.closest('[data-go-account]')) return host.goAccount();
  const open = evt.target.closest('[data-open]');
  if (open) {
    host.go({ friend: open.dataset.open });
    return;
  }
  // a friend's round page: its own Earlier / Later buttons and back link, and the round cards in their list
  const roundGo = evt.target.closest('[data-round-go]');
  if (roundGo && viewing) {
    evt.stopPropagation();
    host.go({ friend: viewing, round: roundGo.dataset.roundGo }, 'replace'); // Back returns to where you were, not through every round
    return;
  }
  if (evt.target.closest('[data-round-back]') && viewing) {
    evt.stopPropagation();
    host.go({ friend: viewing });
    return;
  }
  const card = evt.target.closest('.round-row[data-round]');
  if (card && viewing) {
    // the page is drawn again at once, so js/app.js would no longer see that this card was in #friendsPage
    evt.stopPropagation();
    host.go({ friend: viewing, round: card.dataset.round });
    return;
  }
  const button = evt.target.closest('[data-act]');
  const backend = social.getBackend();
  if (!button || !backend) return;
  const { act, id, name } = button.dataset;
  try {
    if (act === 'back') host.go(null);
    else if (act === 'open-friend') host.go({ friend: id });
    else if (act === 'check-playing') await checkAgain();
    else if (act === 'answer') {
      $('frRequests').scrollIntoView({ block: 'center' });
      $('frRequests').focus({ preventScroll: true });
    }
    else if (act === 'more-rounds') {
      roundsShown += 20;
      renderFriends();
    } else if (act === 'more-badges') {
      allBadgesOf = allBadgesOf === viewing ? '' : viewing;
      renderFriends();
      // closing a long list leaves the page far below the badges
      if (!allBadgesOf) $('friendsPage').querySelector('.fb')?.scrollIntoView({ block: 'nearest' });
    } else if (act === 'copy') {
      try {
        await navigator.clipboard.writeText((social.getProfile() || {}).code);
        host.toast('Friend code copied');
      } catch {
        setMessage('Could not copy automatically. Select the code and copy it.', true);
      }
    } else if (act === 'accept') {
      await backend.accept(id);
      host.toast('Friend added');
    } else if (act === 'add-player') {
      button.disabled = true;
      const who = await backend.addByUser(id);
      setMessage('Request sent to ' + who + '. They will see it in their Friends list.');
    } else if (act === 'remove') {
      if (name && !(await confirmDialog({
        title: `Remove ${name}?`,
        message: 'You will stop seeing each other’s stats and rounds in progress. You can send a new request later.',
        confirmLabel: 'Remove friend',
        cancelLabel: 'Keep',
        danger: true,
      }))) return;
      await backend.remove(id);
      host.go(null);
    }
  } catch (error) {
    console.error(error);
    setMessage(error && error.message ? error.message : 'Something went wrong. Try again.', true);
  }
}

async function onAdd(evt) {
  if (evt.target.id === 'searchForm') {
    evt.preventDefault();
    const backend = social.getBackend();
    if (!backend || searching) return;
    searchTerm = $('playerSearch').value;
    searching = true;
    setMessage('');
    try {
      const results = await backend.searchPlayers(searchTerm);
      if (social.getBackend() !== backend) return;
      searchResults = results;
    } catch (error) {
      if (social.getBackend() !== backend) return;
      searchResults = null;
      message = { text: error.message || 'Could not search. Try again.', error: true };
    } finally {
      searching = false;
      if (social.getBackend() === backend) renderFriends();
    }
    return;
  }
  if (evt.target.id !== 'addForm') return;
  evt.preventDefault();
  const backend = social.getBackend();
  if (!backend) return;
  const entered = $('friendCodeInput').value;
  setMessage('Sending…');
  try {
    const who = await backend.addByCode(entered);
    draftCode = '';
    setMessage('Request sent to ' + who + '. They will see it in their Friends list.');
  } catch (error) {
    console.error(error);
    draftCode = entered;
    setMessage(error && error.message ? error.message : 'Something went wrong. Try again.', true);
  }
}

export function initFriends(callbacks) {
  host = callbacks;
  if (wired) return;
  wired = true;
  const page = $('friendsPage');
  page.addEventListener('click', onClick);
  page.addEventListener('submit', onAdd);
  page.addEventListener('keydown', (e) => {
    const row = e.target.closest && e.target.closest('.round-row[data-round]');
    if (row && viewing && e.target === row && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      e.stopPropagation();
      host.go({ friend: viewing, round: row.dataset.round });
    }
  });
  page.addEventListener('change', (e) => {
    if (e.target.id !== 'pnSwitch') return;
    const on = e.target.checked;
    host.sharing.setOn(on);
    if (!on) host.playing.forgetMine();
    host.toast(on ? 'Friends see when you play' : host.status() === 'offline' ? 'Saved. It takes effect when this phone has signal' : 'Friends no longer see when you play');
  });
  host.playing.subscribe(paintPlaying);
  host.sharing.subscribe(paintPlaying);
  page.addEventListener('input', (e) => {
    if (e.target.id === 'friendCodeInput') draftCode = e.target.value;
    if (e.target.id === 'playerSearch') searchTerm = e.target.value;
  });
}
