// The parts of the Friends page as HTML: who is playing now, your friends, requests, adding a friend, your friend code and
// the switch for what friends see while you play. No state and no DOM; js/friends.js draws them and hears the taps.
//
// Anything about playing is inside an element with data-pn="<part>", which js/friends.js draws again by itself after a
// check, so that a name or code that is being typed is left alone. Every name comes from another person and is escaped.

import { avatarColors, initial } from './profile.js?v=20261225-13';
import { company, rowHTML, switchHTML } from './playing.js?v=20261225-13';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function avatar(uid, name, size = '') {
  const [bg, fg] = avatarColors(uid);
  return `<span class="avatar ${size}" style="background:${bg};color:${fg}" aria-hidden="true">${esc(initial(name))}</span>`;
}

const requests = (n) => `${n} friend ${n === 1 ? 'request' : 'requests'}`;
const accepted = (friends) => friends.filter((f) => f.status === 'friend');

/* ------------------------------------------------------------ playing now */

/** The list under Playing now, or what there is to say instead. `state` is that of js/playing-now.js. */
export function playingHTML({ state, name, me }) {
  const { rows, mine, checkedAt, offline, now } = state;
  if (rows.length) {
    const all = mine ? [...rows, mine] : rows;
    return `${offline ? '<p class="fr-note">No connection. This is what Handi last heard.</p>' : ''}<div class="pn-list">${rows.map((r) => rowHTML(r, name(r.uid), company(r, all, name, me), now)).join('')}</div>`;
  }
  const says = offline ? 'Handi needs signal to see who is playing.' : checkedAt ? 'None of your friends are playing now.' : 'Checking who is playing…';
  return `<p class="pn-none"><i class="pn-dot quiet" aria-hidden="true"></i>${says}</p>`;
}

export const checkHTML = ({ loading }) => `<button class="link-btn fr-check" type="button" data-act="check-playing"${loading ? ' aria-disabled="true"' : ''}>Check again</button>`;

/** What "Check again" found, for a screen reader. */
export const checkedText = ({ rows, offline }) =>
  offline ? 'Could not check. No connection' : !rows.length ? 'None of your friends are playing now' : rows.length === 1 ? '1 friend is playing' : `${rows.length} friends are playing`;

/** The cards of your friends; those who are playing come first. `pins(uid)`, when given, is the badges beside a name. */
export function cardsHTML({ friends, state, name, meta, pins }) {
  const playing = new Set(state.rows.map((r) => r.uid));
  return accepted(friends)
    .sort((a, b) => playing.has(b.uid) - playing.has(a.uid))
    .map((f) => `<button class="friend-card" type="button" data-open="${esc(f.uid)}">${avatar(f.uid, name(f.uid), 'lg')}<span class="friend-meta"><span class="friend-who"><strong>${esc(name(f.uid))}</strong>${pins?.(f.uid) || ''}</span>${playing.has(f.uid) ? '<span class="pn-pill"><i class="pn-dot" aria-hidden="true"></i>Playing now</span>' : `<span class="hint">${esc(meta(f))}</span>`}</span><span class="chev" aria-hidden="true">›</span></button>`)
    .join('');
}

/* --------------------------------------------------------------- the page */

const panel = (title, body, { info = '', act = '', text = '', attrs = '' } = {}) =>
  `<section class="panel"${attrs}><div class="panel-head"><div><div class="panel-title">${title}${info}</div>${text ? `<p>${text}</p>` : ''}</div>${act}</div>${body}</section>`;

function requestsHTML(incoming, outgoing) {
  const row = (f, buttons) => `<div class="friend-row">${avatar(f.uid, f.name)}<span class="friend-name">${esc(f.name)}</span>${buttons}</div>`;
  const mine = outgoing.map((f) => row(f, `<span class="hint">Waiting</span><button class="btn small" type="button" data-act="remove" data-id="${esc(f.id)}" aria-label="Cancel the request to ${esc(f.name)}">Cancel</button>`)).join('');
  const theirs = incoming
    .map((f) => row(f, `<span class="fr-answers"><button class="btn primary small" type="button" data-act="accept" data-id="${esc(f.id)}" aria-label="Accept ${esc(f.name)}">Accept</button><button class="btn small" type="button" data-act="remove" data-id="${esc(f.id)}" aria-label="Decline ${esc(f.name)}">Decline</button></span>`))
    .join('');
  return panel('<h2 id="frRequests" tabindex="-1">Requests</h2>', `${theirs}${mine ? `<h3 class="fr-sent">Sent</h3>${mine}` : ''}`, {
    text: incoming.length ? 'If you accept, you see each other’s handicap, every round, badges and Handi Golf statistics.' : '',
  });
}

function addHTML({ friends, search, code, message }) {
  const { term, results, busy } = search;
  const found = (p) => {
    const f = friends.find((x) => x.uid === p.uid);
    const status = !f ? '' : f.status === 'friend' ? 'Friends' : f.status === 'incoming' ? 'Answer under Requests' : 'Request sent';
    return `<div class="friend-row">${avatar(p.uid, p.name)}<span class="friend-name">${esc(p.name)} <span class="hint">#${esc(p.uid.slice(-6))}</span></span>${status ? `<span class="hint">${status}</span>` : `<button class="btn small" type="button" data-act="add-player" data-id="${esc(p.uid)}" aria-label="Add ${esc(p.name)}">Add</button>`}</div>`;
  };
  const list = results === null ? '' : results.length ? `<div class="fr-found">${results.map(found).join('')}</div>` : '<p class="fr-note">No matching players. They may need to open Handi first.</p>';
  return panel('<h2>Add a friend</h2>', `
    <form class="fr-field" id="searchForm" novalidate>
      <label for="playerSearch">Search by name</label>
      <div class="set-inline"><input id="playerSearch" type="search" maxlength="24" autocomplete="off" value="${esc(term)}"${busy ? ' disabled' : ''} />
        <button class="btn primary" type="submit"${busy ? ' disabled' : ''}>${busy ? 'Searching…' : 'Search'}</button></div>
    </form>
    ${list}
    <form class="fr-field" id="addForm" novalidate>
      <label for="friendCodeInput">Or enter a friend code</label>
      <div class="set-inline"><input id="friendCodeInput" type="text" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="e.g. K7M2QP9X" value="${esc(code)}" />
        <button class="btn" type="submit">Send request</button></div>
    </form>
    <div class="set-msg${message.error ? ' error' : ''}" role="status" aria-live="polite">${esc(message.text)}</div>`);
}

const codeHTML = (profile, me) =>
  panel('<h2>Your friend code</h2>', `${profile && profile.code
    ? `<div class="set-inline fr-code"><output class="friend-code">${esc(profile.code)}</output><button class="btn" type="button" data-act="copy">Copy</button></div>`
    : '<p class="fr-note">Setting up your profile…</p>'}
    <p class="fr-note">Signed-in players can also find you by your display name${profile && me ? `, ${esc(profile.name)} #${esc(me.slice(-6))}` : ''}. Only friends see your statistics.</p>
    <p class="fr-note">Change your name in <button class="link-btn" type="button" data-go-account>Account</button>.</p>`, { text: 'Share it so people can add you.' });

/**
 * The whole page. `v`: { friends, profile, me, state (js/playing-now.js), sharing (its state()), search: { term, results,
 * busy }, code, message, name(uid), meta(friend), pins(uid) }.
 */
export function listHTML(v) {
  const incoming = v.friends.filter((f) => f.status === 'incoming');
  const outgoing = v.friends.filter((f) => f.status === 'outgoing');
  const n = accepted(v.friends).length;
  const wanted = incoming.length || outgoing.length ? requestsHTML(incoming, outgoing) : '';
  const add = addHTML(v);
  return `
    ${incoming.length ? `<div class="fr-asked"><strong>${requests(incoming.length)}</strong><button class="btn small" type="button" data-act="answer">Answer</button></div>` : ''}
    <div class="fr-page"><div class="fr-col">
      ${n ? panel('<h2>Playing now</h2>', `<div data-pn="list">${playingHTML(v)}</div><p class="sr-only" role="status" id="pnStatus"></p>`, { act: `<span data-pn="check">${checkHTML(v.state)}</span>` }) : ''}
      ${panel(`<h2>Friends${n ? ` (${n})` : ''}</h2>`, n
        ? `<div class="friend-grid" data-pn="cards">${cardsHTML(v)}</div>`
        : '<div class="empty fr-empty">No friends yet. Search for a name or enter a code. Once they accept, you see each other here.</div>', {
        info: '<button class="info-trigger" type="button" data-help="friends" aria-expanded="false" aria-label="About what friends see">i</button>',
        text: n ? 'You see each other’s handicap, every round, badges and Handi Golf statistics.' : '',
      })}
    </div><div class="fr-col">
      ${n ? wanted + add : add + wanted}
      ${codeHTML(v.profile, v.me)}
      ${panel('<h2>When you play</h2>', `<div data-pn="switch">${switchHTML(v.sharing, v.state.mine)}</div>`)}
    </div></div>`;
}
