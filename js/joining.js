// Joining somebody else's scorecard: the decisions, without a screen or Firebase (tests/joining.test.js).
//
// An entry is a player's way in to a card they do not own: { id (the card's), ownerUid, ownerName, courseName, date,
// player, joined, done?, code? }. `player` is their place on the card, 1 to 3, or 0 when they did not play. `joined` is
// false while it is an invite. `done` means Home need not offer the score again.

import { cleanCode, codeText } from './codes.js?v=20261225-13';
import { scoreFields } from './live.js?v=20261225-13';

/** The code in what somebody typed or pasted, a whole link included, or '' when there is none. */
export function readCode(text) {
  const code = cleanCode(String(text || '').split(/#join\//i).pop());
  return code.length === 8 ? code : '';
}
export { codeText };
export const joinLink = (location, code) => `${location.origin}${location.pathname}#join/${code}`;

/** The address as people type it, for the picture. */
export const siteText = (location) => (location.host + location.pathname).replace(/^www\.|\/(index\.html)?$/g, '');

/* Before the start. The scorer's start screen can have a code already. Whoever joins with it is one of its `people`:
   { uid, name, as, look, handicap?, mode? }. `as` is the name on the list they said is theirs, or '' for a free place;
   `look` means they do not play. A row of the start screen that somebody joined as has their `guest` (account), and in
   `was` the name and friend the scorer had put there. */

/** Do two names mean the same to whoever typed them? */
export const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Puts the people who joined on the rows of the start screen, and takes off those who left. A row keeps being the same
 * object. `blank()` makes a new one, `friends` are the accounts of the scorer's friends. Returns whether anything changed.
 */
export function seatPeople(rows, people, { most, friends = [], blank, text }) {
  const before = JSON.stringify(rows);
  for (const x of rows.filter((r) => r.guest && !people.some((p) => p.uid === r.guest && !p.look))) unseat(rows, x);
  for (const p of people.filter((q) => !q.look)) {
    let x = rows.find((r) => r.guest === p.uid || r.friend === p.uid);
    if (!x) {
      const free = rows.filter((r) => !r.guest && !r.friend);
      x = (p.as && free.find((r) => sameName(r.name, p.as))) || free.find((r) => !r.name.trim());
      if (!x && rows.length < most) rows.push((x = blank()));
    }
    if (!x || x.guest === p.uid) continue;
    Object.assign(x, { was: { name: x.name, friend: x.friend || '' }, guest: p.uid, name: p.name.trim().slice(0, 24) });
    if (friends.includes(p.uid)) x.friend = p.uid;
    if (Number.isFinite(p.handicap) && !x.typed) Object.assign(x, { handicap: text(p.handicap), mode: p.mode === 'overPar' ? 'overPar' : 'differential' });
  }
  return JSON.stringify(rows) !== before;
}

/** Somebody left: the name that was typed for them is there again, or their row goes. */
function unseat(rows, x) {
  const { name, friend } = x.was;
  if (!name.trim()) return void rows.splice(rows.indexOf(x), 1);
  if (!x.typed && !friend) x.handicap = '';
  Object.assign(x, { name, friend, guest: '', was: null });
}

/** What the start screen tells people with its code: { players, open, room }. `open` are the names that can be somebody. A friend
 * who was picked is one: they find themselves in the list, and seatPeople knows them by their account. */
export const lobbyPlayers = (owner, rows, most) => {
  const named = rows.filter((x) => x.name.trim());
  const name = (x) => x.name.trim().slice(0, 24);
  return { players: [owner, ...named.map(name)], open: named.filter((x) => !x.guest).map(name), room: named.length < most };
};

/** The likeliest answer to "Which player are you?": a name on the list like yours, else a free place, else just looking. */
export function likelyPlace(who, { open, room }) {
  const first = (n) => n.trim().toLowerCase().split(/\s+/)[0];
  const mine = open.find((n) => sameName(n, who)) ?? open.find((n) => first(n) === first(who));
  return mine !== undefined ? { as: mine, look: false } : { as: '', look: !room };
}

/** What a joined player can do with their score: 'add', 'wait' until the owner finishes, or 'none'. */
export function offerFor(card, player) {
  if (!player || !card.players[player]) return 'none';
  if (card.status !== 'finished') return 'wait';
  return scoreFields(card, player) ? 'add' : 'none';
}

/** The players of a code that nobody has claimed: [{ player, name }]. `taken` is a list of places. */
export const freePlayers = (names, taken) => names.map((name, player) => ({ player, name })).filter((x) => x.player && !taken.includes(x.player));

/**
 * Who is on a card, for its owner. `claims` is [{ player, uid }], `people` is [{ uid, name, player }].
 *   players: one per player after the owner, { player, name, uid, as, state: 'joined' | 'invited' | '' }
 *   lookers: people who joined without having played
 */
export function whoIsOn(card, claims, people) {
  const players = card.players.slice(1).map((x, i) => {
    const player = i + 1;
    const uid = claims.find((c) => c.player === player)?.uid || '';
    const person = people.find((p) => p.uid === uid);
    return { player, name: x.name, uid, as: person ? person.name : '', state: person ? 'joined' : uid ? 'invited' : '' };
  });
  return { players, lookers: people.filter((p) => !p.player) };
}

/** Names to offer when choosing players: friends you played with lately first, then the rest by name. */
export function friendsFirst(friends, playedWith) {
  const place = (f) => {
    const at = playedWith.findIndex((n) => n.toLowerCase() === f.name.toLowerCase());
    return at < 0 ? playedWith.length : at;
  };
  return friends.filter((f) => f.status === 'friend').sort((a, b) => place(a) - place(b) || a.name.localeCompare(b.name));
}
