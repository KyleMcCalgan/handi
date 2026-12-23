// Joining somebody else's scorecard: the decisions, without a screen or Firebase (tests/joining.test.js).
//
// An entry is a player's way in to a card they do not own: { id (the card's), ownerUid, ownerName, courseName, date,
// player, joined, done?, code? }. `player` is their place on the card, 1 to 3, or 0 when they did not play. `joined` is
// false while it is an invite. `done` means Home need not offer the score again.

import { cleanCode, codeText } from './codes.js?v=20261223-13';
import { scoreFields } from './live.js?v=20261223-13';

/** The code in what somebody typed or pasted, a whole link included, or '' when there is none. */
export function readCode(text) {
  const code = cleanCode(String(text || '').split(/#join\//i).pop());
  return code.length === 8 ? code : '';
}
export { codeText };
export const joinLink = (location, code) => `${location.origin}${location.pathname}#join/${code}`;

/** The address as people type it, for the picture. */
export const siteText = (location) => (location.host + location.pathname).replace(/^www\.|\/(index\.html)?$/g, '');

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
