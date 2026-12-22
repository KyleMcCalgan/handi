// The Friends view: your friend code, adding friends, requests, your friends
// and, one click in, each friend's profile.
//
// A profile only shows what that friend has chosen to share (js/profile.js
// builds it; the "What friends can see" panel on this page controls your own; firestore.rules enforces who
// can read it). A friend who shares at the full level gets the same view you have of yourself: every round on
// a page of its own, a course-by-course breakdown and a handicap trend.
// Every name and course comes from another person, so all of it is escaped.
//
// The app tells this view about changes through `setFriends` and asks it to
// draw through `renderFriends`. `initFriends` supplies what it needs from the
// app: getMine() -> { handicap, mode } | null, toast(text) and go(param), which moves to a friend's
// profile or round by its address.

import * as social from './social.js?v=20261222-2';
import { confirmDialog } from './dialog.js?v=20261222-2';
import { avatarColors, initial, timeAgo, liveDailyStreak, signedOver, comparable, SHARE_LEVELS, LEVEL_INFO, fromShared } from './profile.js?v=20261222-2';
import { roundGroups } from './round-list.js?v=20261222-2';
import { roundDetailHTML } from './round-detail.js?v=20261222-2';
import { lineChart } from './charts.js?v=20261222-2';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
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
let shareOpen = false; // the "What friends can see" choices are showing
let roundsShown = 20;
const sharedRounds = new Map(); // friend uid -> { rounds: [...] } | null ; absent = not fetched yet
let message = { text: '', error: false };
let draftCode = '';
let searchTerm = '';
let searchResults = null;
let searching = false;
const summaries = new Map(); // friend uid -> shared summary | null (none shared) ; absent = not fetched yet
let fetching = false;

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
  shareOpen = false;
  sharedRounds.clear();
  summaries.clear();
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

// A friend's rounds are only read when you open their profile and they share at the full level.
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
  viewing = (param && param.friend) || null;
  viewingRound = (param && param.round) || '';
  roundsShown = 20;
  message = { text: '', error: false };
  renderFriends();
  loadSummaries({ force: true });
}

/* ---------------------------------------------------------------- pieces */

function avatar(uid, name, size = '') {
  const [bg, fg] = avatarColors(uid);
  return `<span class="avatar ${size}" style="background:${bg};color:${fg}" aria-hidden="true">${esc(initial(name))}</span>`;
}

function displayName(f) {
  const s = summaries.get(f.uid);
  return (s && s.name) || f.name;
}

function cardMeta(f) {
  const s = summaries.get(f.uid);
  if (s === undefined) return 'Loading…';
  if (s === null) return 'Has not shared anything yet';
  const parts = [];
  if (typeof s.handicap === 'number') parts.push('Handicap ' + s.handicap.toFixed(1));
  if (typeof s.roundsCount === 'number') parts.push(s.roundsCount + (s.roundsCount === 1 ? ' round' : ' rounds'));
  const streak = liveDailyStreak(s.game, todayUtc());
  if (streak > 1) parts.push(streak + '-day streak');
  return parts.length ? parts.join(' · ') : 'Keeps their stats private';
}

function stat(label, value, foot = '') {
  return `<div class="card"><div class="card-head"><div class="k">${esc(label)}</div></div><div class="v">${value}</div>${foot ? `<div class="foot">${foot}</div>` : ''}</div>`;
}

/* ------------------------------------------------------------------ list */

function listHTML() {
  const profile = social.getProfile();
  const incoming = friends.filter((f) => f.status === 'incoming');
  const outgoing = friends.filter((f) => f.status === 'outgoing');
  const mine = friends.filter((f) => f.status === 'friend');
  const requestRow = (f, buttons) =>
    `<div class="friend-row">${avatar(f.uid, f.name)}<span class="friend-name">${esc(f.name)}</span>${buttons}</div>`;

  return `
    <div class="friends-top">
      <div class="panel">
        <div class="panel-head"><div><h2>Find a player</h2><p>Search by display name.</p></div></div>
        <form class="set-inline" id="searchForm" novalidate>
          <input id="playerSearch" type="search" maxlength="24" autocomplete="off" placeholder="Search names" aria-label="Search player names" value="${esc(searchTerm)}" ${searching ? 'disabled' : ''} />
          <button class="btn primary" type="submit"${searching ? ' disabled' : ''}>${searching ? 'Searching…' : 'Search'}</button>
        </form>
        ${searchResults === null ? '' : searchResults.length ? `<div class="friend-section">${searchResults.map((p) => {
          const existing = friends.find((f) => f.uid === p.uid);
          const status = existing ? (existing.status === 'friend' ? 'Friends' : existing.status === 'incoming' ? 'Respond below' : 'Request sent') : '';
          return `<div class="friend-row">${avatar(p.uid, p.name)}<span class="friend-name">${esc(p.name)} <span class="hint">#${esc(p.uid.slice(-6))}</span></span>${status ? `<span class="hint">${status}</span>` : `<button class="btn small" type="button" data-act="add-player" data-id="${esc(p.uid)}">Add</button>`}</div>`;
        }).join('')}</div>` : '<div class="hint friend-section">No matching players. They may need to open Handi first.</div>'}
        <div class="hint friend-section">Or add someone using their 8-character friend code.</div>
        <form class="set-inline" id="addForm" novalidate>
          <input id="friendCodeInput" type="text" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false"
            placeholder="e.g. K7M2QP9X" aria-label="Friend code" value="${esc(draftCode)}" />
          <button class="btn primary" type="submit">Send request</button>
        </form>
        <div class="set-msg${message.error ? ' error' : ''}" role="status" aria-live="polite">${esc(message.text)}</div>
      </div>
      <div class="panel">
        <div class="panel-head"><div><h2>Your friend code</h2><p>Share it so people can add you.</p></div></div>
        ${profile && profile.code
          ? `<div class="set-inline"><output class="friend-code">${esc(profile.code)}</output><button class="btn" type="button" data-act="copy">Copy</button></div>`
          : '<div class="hint">Setting up your profile…</div>'}
        <div class="hint" style="margin-top:10px">Change your display name in <button class="link-btn" type="button" data-go-settings>Settings</button>.</div>
        <div class="hint friend-section">Signed-in players can find you by your display name${profile && social.getBackend() ? `, ${esc(profile.name)} #${esc(social.getBackend().uid.slice(-6))}` : ''}. Your stats stay private until you accept a request.</div>
      </div>
    </div>
    ${sharePanel()}
    ${incoming.length ? `<div class="panel friend-section"><div class="panel-head"><div><h2>Requests</h2></div></div>${incoming
      .map((f) => requestRow(f, `<button class="btn primary small" type="button" data-act="accept" data-id="${esc(f.id)}">Accept</button><button class="btn small" type="button" data-act="remove" data-id="${esc(f.id)}">Decline</button>`))
      .join('')}</div>` : ''}
    ${outgoing.length ? `<div class="panel friend-section"><div class="panel-head"><div><h2>Sent</h2></div></div>${outgoing
      .map((f) => requestRow(f, `<span class="hint">Waiting</span><button class="btn small" type="button" data-act="remove" data-id="${esc(f.id)}">Cancel</button>`))
      .join('')}</div>` : ''}
    <div class="panel friend-section">
      <div class="panel-head"><div><h2>Friends${mine.length ? ' (' + mine.length + ')' : ''}</h2></div></div>
      ${mine.length
        ? `<div class="friend-grid">${mine
            .map((f) => `<button class="friend-card" type="button" data-open="${esc(f.uid)}">${avatar(f.uid, displayName(f), 'lg')}<span class="friend-meta"><strong>${esc(displayName(f))}</strong><span class="hint">${esc(cardMeta(f))}</span></span><span class="chev" aria-hidden="true">›</span></button>`)
            .join('')}</div>`
        : '<div class="empty">No friends yet. Add someone with their code. Once they accept, you will see each other here and on the Daily leaderboard.</div>'}
    </div>`;
}

/* --------------------------------------------------------------- profile */

/* -------------------------------------------------------- what you share */

function sharePanel() {
  const level = social.getPrivacy().level;
  const ready = social.isPrivacyReady();
  const info = LEVEL_INFO[level];
  const cards = SHARE_LEVELS.map((key) => {
    const l = LEVEL_INFO[key];
    return `<label class="share-card${key === level ? ' on' : ''}"><input type="radio" name="shareLevel" value="${key}"${key === level ? ' checked' : ''}${ready ? '' : ' disabled'}>
      <span class="sc-name">${esc(l.name)}</span><span class="sc-sum">${esc(l.summary)}</span>
      ${l.items.length ? `<ul>${l.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}</label>`;
  }).join('');
  return `<div class="panel friend-section" id="sharePanel">
    <div class="panel-head"><div><h2>What friends can see</h2><p>You share at the <strong>${esc(info.name)}</strong> level. ${esc(info.summary)}</p></div>
      <button class="btn small" type="button" data-act="toggle-share" aria-expanded="${shareOpen}">${shareOpen ? 'Done' : 'Change'}</button></div>
    ${shareOpen ? `<div class="share-levels" role="radiogroup" aria-label="What friends can see">${cards}</div>
      <div class="hint">Only friends you have accepted can see this. Round notes, your own ratings and your email address are never shared.</div>` : ''}
  </div>`;
}

async function onShareLevel(level) {
  const previous = social.getPrivacy().level;
  if (level === previous) return;
  try {
    await Promise.race([social.savePrivacy({ level }), new Promise((resolve) => setTimeout(resolve, 4000))]);
    host.toast(`Friends now see: ${LEVEL_INFO[level].name}`);
  } catch (error) {
    console.error(error);
    social.savePrivacy({ level: previous }).catch((e) => console.warn('could not restore the sharing level', e));
    host.toast('Could not save that choice. Check your connection.');
  }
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

/** The rounds a full-level friend shares, as the round pages expect them, newest first. */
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
      const full = c.rounds.filter((r) => r.holes !== 9);
      const mean = full.length ? full.reduce((t, r) => t + r.score, 0) / full.length : null;
      const best = full.length ? Math.min(...full.map((r) => r.score)) : null;
      const last = c.rounds.reduce((m, r) => (r.date > m ? r.date : m), '');
      const tees = [...c.tees.values()]
        .sort((a, b) => b.n - a.n)
        .map((t) => `<span class="chip-static">${esc(t.name || 'Tees')} · ${t.n}${t.rating !== null ? ` · ${esc(t.rating)}/${esc(t.slope)}` : ''}</span>`)
        .join('');
      return `<div class="fc-row"><div class="fc-main"><strong>${esc(c.name || 'Unknown course')}</strong>
        <span class="hint">${c.rounds.length} ${c.rounds.length === 1 ? 'round' : 'rounds'}${mean !== null ? ` · average ${mean.toFixed(1)} · best ${best}` : ''} · last ${esc(dateShort(last))}</span>
        <div class="fc-tees">${tees}</div></div></div>`;
    })
    .join('');
}

function roundPageHTML(f, s, rounds) {
  const r = rounds.find((x) => x.id === viewingRound);
  const name = (s && s.name) || f.name;
  if (!r) {
    return `<button class="link-btn back-link" type="button" data-act="open-friend" data-id="${esc(f.uid)}">‹ ${esc(name)}</button><div class="panel"><div class="empty">That round is not available.</div></div>`;
  }
  const full = rounds.filter((x) => x.holes !== 9 && x.courseId === r.courseId && x.teeId === r.teeId);
  const scores = full.map((x) => x.score);
  const here = r.holes !== 9 && full.length
    ? { times: full.length, average: scores.reduce((a, b) => a + b, 0) / scores.length, best: Math.min(...scores), rank: 1 + scores.filter((x) => x < r.score).length }
    : null;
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
    backLabel: name,
    ratingMode: s.mode === 'differential',
    value: r.value,
    ratingLine: Number.isFinite(r.rating) ? `${r.ratingSet === 'women' ? "Women's" : "Men's"} ${r.rating} / ${r.slope}` : '',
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
    <button class="link-btn back-link" type="button" data-act="back">‹ All friends</button>
    <div class="profile-head">
      ${avatar(f.uid, name, 'xl')}
      <div>
        <h2 class="profile-name">${esc(name)}</h2>
        <div class="hint">${s ? (s.updatedAtMs ? 'Updated ' + esc(timeAgo(s.updatedAtMs)) : '') : ''}</div>
      </div>
      <button class="btn danger small profile-remove" type="button" data-act="remove" data-id="${esc(f.id)}" data-name="${esc(name)}">Remove friend</button>
    </div>`;
  if (s === undefined) return head + '<div class="panel"><div class="empty">Loading…</div></div>';
  if (s === null) {
    return head + `<div class="panel"><div class="empty">${esc(name)} has not shared anything yet. Their stats appear here once they open Handi.</div></div>`;
  }
  if (s.level === 'none') {
    return head + `<div class="panel"><div class="empty">${esc(name)} keeps their stats private. Only their name is visible to you.</div></div>`;
  }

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
      ${full ? `<div class="hint friend-section">${rounds === undefined || !sharedRounds.has(f.uid) ? 'Loading their rounds…' : 'Their full round history could not be loaded.'}</div>` : ''}`;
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

  return `${head}
    <div class="cards cards3">${cards.join('')}</div>
    ${body}
    <div class="panel friend-section"><div class="panel-head"><div><h2>Handi Golf</h2></div></div>${game}</div>`;
}

/* ---------------------------------------------------------------- render */

export function renderFriends() {
  const page = $('friendsPage');
  if (!page) return;
  const focusedId = document.activeElement && document.activeElement.id;
  const friend = viewing && friends.find((f) => f.uid === viewing && f.status === 'friend');
  page.innerHTML = friend ? profileHTML(friend) : listHTML();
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
  if (!friend) {
    const input = ['friendCodeInput', 'playerSearch'].includes(focusedId) && $(focusedId);
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  }
}

function setMessage(text, error = false) {
  message = { text, error };
  renderFriends();
}

/* --------------------------------------------------------------- actions */

async function onClick(evt) {
  if (evt.target.closest('[data-go-settings]')) return host.goSettings();
  const open = evt.target.closest('[data-open]');
  if (open) {
    host.go({ friend: open.dataset.open });
    return;
  }
  // a friend's round page: its own Earlier / Later buttons and back link, and the round cards in their list
  const roundGo = evt.target.closest('[data-round-go]');
  if (roundGo && viewing) {
    evt.stopPropagation();
    host.go({ friend: viewing, round: roundGo.dataset.roundGo });
    return;
  }
  if (evt.target.closest('[data-round-back]') && viewing) {
    evt.stopPropagation();
    host.go({ friend: viewing });
    return;
  }
  const card = evt.target.closest('.round-row[data-round]');
  if (card && viewing) {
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
    else if (act === 'toggle-share') {
      shareOpen = !shareOpen;
      renderFriends();
    } else if (act === 'more-rounds') {
      roundsShown += 20;
      renderFriends();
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
        message: 'You will stop seeing each other’s stats. You can send a new request later.',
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
  page.addEventListener('change', (e) => {
    if (e.target.name === 'shareLevel') onShareLevel(e.target.value);
  });
  page.addEventListener('keydown', (e) => {
    const row = e.target.closest && e.target.closest('.round-row[data-round]');
    if (row && viewing && e.target === row && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      e.stopPropagation();
      host.go({ friend: viewing, round: row.dataset.round });
    }
  });
  page.addEventListener('input', (e) => {
    if (e.target.id === 'friendCodeInput') draftCode = e.target.value;
    if (e.target.id === 'playerSearch') searchTerm = e.target.value;
  });
}
