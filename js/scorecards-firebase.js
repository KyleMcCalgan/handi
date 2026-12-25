// Firestore for scorecards of live rounds: scorecards/{id}, one document per round (its shape is in js/live.js), and
// for joining somebody else's (js/joining.js):
//   users/{uid}/scorecards/{id}    a player's entry: an invite from a friend, or made with the code
//   scorecards/{id}/people/{uid}   { name, player } of everybody who joined, for the owner
//   scorecards/{id}/claimed/{n}    { uid } of whoever is player n
//   scorecardCodes/{code}          { cardId, ownerUid, ownerName, courseName, date, players }
//   lobbies/{code}                 a round that has not started: { ownerUid, ownerName, courseName, date, players, open, room }
//   lobbies/{code}/people/{uid}    { name, as, look, handicap?, mode? } of everybody who joined before the start
// A lobby goes when the round starts, and its code is then the code of the card.
// Writes resolve only when the server confirms them, and wait on the phone while there is no connection.

import { getDb } from './firebase.js?v=20261225-11';
import { listenAgain } from './connection.js?v=20261225-11';
import { roundData } from './course-data.js?v=20261225-11';
import { doc, collection, query, where, onSnapshot, getDocs, getDocFromServer, getDocsFromServer, setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { readCard, toDocument } from './live.js?v=20261225-11';

const cardRef = (id) => doc(getDb(), 'scorecards', id);
const entryRef = (uid, id) => doc(getDb(), 'users', uid, 'scorecards', id);
const personRef = (id, uid) => doc(getDb(), 'scorecards', id, 'people', uid);
const claimRef = (id, player) => doc(getDb(), 'scorecards', id, 'claimed', String(player));
const codeRef = (code) => doc(getDb(), 'scorecardCodes', code);
const lobbyRef = (code) => doc(getDb(), 'lobbies', code);
const waitRef = (code, uid) => doc(getDb(), 'lobbies', code, 'people', uid);
const waitNote = (uid) => doc(getDb(), 'users', uid, 'game', 'waiting'); // so that deleting an account finds it
const people = (s) => s.docs.map((d) => ({ uid: d.id, name: String(d.data().name || ''), player: d.data().player || 0 }));
const claims = (s) => s.docs.map((d) => ({ player: Number(d.id), uid: d.data().uid }));

export const newCardId = () => doc(collection(getDb(), 'scorecards')).id;

/**
 * Calls `changed` with your cards, newest first: [{ id, waiting, ...card }], and { fromCache }.
 * `waiting`: a change to the card is not confirmed by the server. `fromCache`: the list may be out of date. */
export function watchCards(uid, changed, failed) {
  const heard = (s) =>
    changed(
      s.docs
        .map((d) => {
          const card = readCard(d.data());
          return card && { ...card, id: d.id, waiting: d.metadata.hasPendingWrites };
        })
        .filter(Boolean)
        .sort((a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt),
      { fromCache: s.metadata.fromCache },
    );
  const mine = query(collection(getDb(), 'scorecards'), where('ownerUid', '==', uid));
  return listenAgain((refused) => onSnapshot(mine, { includeMetadataChanges: true }, heard, refused), failed);
}

/** Sends the whole card. The server refuses it when another phone has taken the round over since. */
export const sendCard = (id, card) => setDoc(cardRef(id), { ...toDocument(card), updatedAt: serverTimestamp() });

/** Sends a finished or corrected card with the owner's round (or null), both or neither. */
export function sendFinished(uid, id, card, round) {
  const batch = writeBatch(getDb());
  batch.set(cardRef(id), { ...toDocument(card), updatedAt: serverTimestamp() });
  if (round) batch.set(doc(getDb(), 'users', uid, 'rounds', round.id), roundData(round));
  return batch.commit();
}

/** Deletes a card with its codes and everybody's way in to it. Their rounds stay. `found` hears which accounts were on it. */
export async function deleteCard(uid, id, found = () => {}) {
  const all = (q) => getDocs(q).catch(() => null); // refused when the card never reached the server
  const looking = Promise.all([
    all(collection(getDb(), 'scorecards', id, 'people')),
    all(collection(getDb(), 'scorecards', id, 'claimed')),
    all(query(collection(getDb(), 'scorecardCodes'), where('ownerUid', '==', uid))),
  ]);
  // on a poor signal the card goes by itself; whoever joined tidies up their own entry (js/join-view.js)
  const [joined, taken, codes] = (await Promise.race([looking, new Promise((resolve) => setTimeout(resolve, 2000))])) || [];
  const batch = writeBatch(getDb());
  const uids = new Set([...(joined ? people(joined) : []), ...(taken ? claims(taken) : [])].map((x) => x.uid));
  found([...uids]);
  uids.forEach((who) => batch.delete(entryRef(who, id)));
  joined?.docs.forEach((d) => batch.delete(d.ref));
  taken?.docs.forEach((d) => batch.delete(d.ref));
  codes?.docs.filter((d) => d.data().cardId === id).forEach((d) => batch.delete(d.ref));
  batch.delete(cardRef(id));
  return batch.commit();
}

/* ------------------------------------------------- joining: the owner */

const facts = (ownerUid, ownerName, card) => ({ ownerUid, ownerName, courseName: card.courseName, date: card.date });

/** Invites an accepted friend, or somebody who joined with `code` before the start, and holds that player for them. */
export function inviteFriend(ownerUid, ownerName, id, card, player, friendUid, code = '') {
  const batch = writeBatch(getDb());
  batch.set(entryRef(friendUid, id), { ...facts(ownerUid, ownerName, card), player, joined: false, ...(code ? { code } : {}) });
  batch.set(claimRef(id, player), { uid: friendUid });
  return batch.commit();
}

/** Takes somebody off a card: by its owner, or by themselves. Their player is free again. */
export function takeOff(id, { uid, player }) {
  const batch = writeBatch(getDb());
  batch.delete(entryRef(uid, id));
  batch.delete(personRef(id, uid));
  if (player) batch.delete(claimRef(id, player));
  return batch.commit();
}

/** Gives a card a new code and stops the `old` ones. With no `code` it only stops them. */
export function setCode(ownerUid, ownerName, id, card, code, old = []) {
  const batch = writeBatch(getDb());
  old.forEach((x) => batch.delete(codeRef(x)));
  if (code) batch.set(codeRef(code), { cardId: id, ...facts(ownerUid, ownerName, card), players: card.players.map((x) => x.name) });
  return batch.commit();
}

/** Calls `changed` with the codes of your cards: [{ code, cardId, waiting }]. */
export const watchCodes = (uid, changed, failed) =>
  listenAgain(
    (refused) =>
      onSnapshot(
        query(collection(getDb(), 'scorecardCodes'), where('ownerUid', '==', uid)),
        { includeMetadataChanges: true },
        (s) => changed(s.docs.map((d) => ({ code: d.id, cardId: d.data().cardId, waiting: d.metadata.hasPendingWrites }))),
        refused,
      ),
    failed,
  );

/** Calls `changed` with { people } and { claims } of one of your cards, as each arrives. */
export function watchPeople(id, changed, failed) {
  const stops = [
    onSnapshot(collection(getDb(), 'scorecards', id, 'people'), (s) => changed({ people: people(s) }), failed),
    onSnapshot(collection(getDb(), 'scorecards', id, 'claimed'), (s) => changed({ claims: claims(s) }), failed),
  ];
  return () => stops.forEach((stop) => stop());
}

/* --------------------------------------- before the start: the scorer */

/** Opens a round to others before it starts, or tells them what changed. */
export const setLobby = (code, ownerUid, ownerName, about) => setDoc(lobbyRef(code), { ownerUid, ownerName, ...about });

/** Ends it: the round starts, or the invite is cancelled. */
export function closeLobby(code, uids) {
  const batch = writeBatch(getDb());
  uids.forEach((uid) => batch.delete(waitRef(code, uid)));
  batch.delete(lobbyRef(code));
  return batch.commit();
}
export const sendAway = (code, uid) => deleteDoc(waitRef(code, uid));

/** Calls `changed` with everybody who joined before the start: [{ uid, ...what they sent }]. */
export const watchWaiting = (code, changed, failed) =>
  onSnapshot(
    collection(getDb(), 'lobbies', code, 'people'),
    { includeMetadataChanges: true },
    (s) => !(s.empty && s.metadata.fromCache) && changed(s.docs.map((d) => ({ ...d.data(), uid: d.id }))), // nobody, says a phone that has not asked yet
    failed,
  );

/* ------------------------------------------- before the start: the others */

/** The round a code belongs to while it has not started: { code, ...lobby, mine }, or null. `mine` is how you joined. */
export async function openLobby(code, uid) {
  const found = await getDocFromServer(lobbyRef(code));
  if (!found.exists()) return null;
  const mine = found.data().ownerUid === uid ? null : await getDocFromServer(waitRef(code, uid));
  return { ...found.data(), code, mine: mine?.exists() ? mine.data() : null };
}

/** Joins before the start. Doing it again changes how. */
export function waitFor(uid, code, me) {
  const batch = writeBatch(getDb());
  batch.set(waitRef(code, uid), me);
  batch.set(waitNote(uid), { code });
  return batch.commit();
}
export function stopWaiting(uid, code) {
  const batch = writeBatch(getDb());
  batch.delete(waitRef(code, uid));
  batch.delete(waitNote(uid));
  return batch.commit();
}

/** Calls `changed` with { lobby } and { mine } as each arrives or changes: null when the server says it has gone. */
export function watchLobby(code, uid, changed, failed) {
  const heard = (key) => (d) => (d.exists() ? changed({ [key]: d.data() }) : !d.metadata.fromCache && changed({ [key]: null }));
  const stops = [
    onSnapshot(lobbyRef(code), { includeMetadataChanges: true }, heard('lobby'), failed),
    onSnapshot(waitRef(code, uid), { includeMetadataChanges: true }, heard('mine'), failed),
  ];
  return () => stops.forEach((stop) => stop());
}

/* --------------------------------------------- joining: everybody else */

/** Calls `changed` with your entries, newest first: [{ id, waiting, ...entry }]. */
export const watchEntries = (uid, changed, failed) =>
  listenAgain(
    (refused) =>
      onSnapshot(
        collection(getDb(), 'users', uid, 'scorecards'),
        { includeMetadataChanges: true },
        (s) => changed(s.docs.map((d) => ({ ...d.data(), id: d.id, waiting: d.metadata.hasPendingWrites })).sort((a, b) => b.date.localeCompare(a.date))),
        refused,
      ),
    failed,
  );

/** Calls `changed` with one card (or null), and whether the server says it is `gone`. */
export const watchCard = (id, changed, failed) =>
  onSnapshot(
    cardRef(id),
    { includeMetadataChanges: true },
    (d) => {
      const card = d.exists() ? readCard(d.data()) : null;
      changed(card && { ...card, id, waiting: false }, { gone: !d.exists() && !d.metadata.fromCache });
    },
    failed,
  );

/** What a code opens: { code, cardId, ownerUid, ownerName, courseName, date, players, taken: [player] }, or null. */
export async function openCode(code) {
  const found = await getDocFromServer(codeRef(code));
  if (!found.exists()) return null;
  const { cardId } = found.data();
  const taken = await getDocsFromServer(collection(getDb(), 'scorecards', cardId, 'claimed'));
  return { ...found.data(), code, taken: claims(taken).map((x) => x.player) };
}

/** Joins with a code, as a player or as nobody (0). All of it or none: a player who was just taken is refused. */
export function joinWithCode(uid, name, { code, cardId, ownerUid, ownerName, courseName, date }, player) {
  const batch = writeBatch(getDb());
  batch.set(entryRef(uid, cardId), { ownerUid, ownerName, courseName, date, player, joined: true, code });
  batch.set(personRef(cardId, uid), { name, player });
  if (player) batch.set(claimRef(cardId, player), { uid });
  return batch.commit();
}

export function acceptInvite(uid, name, { id, player }) {
  const batch = writeBatch(getDb());
  batch.update(entryRef(uid, id), { joined: true });
  batch.set(personRef(id, uid), { name, player });
  return batch.commit();
}

/** Adds your own round from a card. Its id comes from the card, so doing it twice changes nothing. */
export const addRound = (uid, round) => setDoc(doc(getDb(), 'users', uid, 'rounds', round.id), roundData(round));

/** Home stops offering this card's score. By itself: the round must arrive even when the card has just been deleted. */
export const settleOffer = (uid, id) => updateDoc(entryRef(uid, id), { done: true });
