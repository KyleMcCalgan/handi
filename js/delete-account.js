// Deleting an account: everything kept about one player. js/firebase.js removes the sign-in itself afterwards.
//
// What other players still need stays, without the name and account number: courses, tees, ratings and scorecards in the
// shared library, nine-hole rounds set up for others, and scorecards other people scored. firestore.rules allows those
// changes, and deleting a Daily result, only in a write after which the player's profile is gone. So every batch here
// deletes the profile, which is no problem when it already is.
//
// Everything is looked up before anything is deleted. Stopping halfway is safe: doing it again finds what is left.

import { doc, collection, collectionGroup, query, where, getDoc, getDocs, writeBatch } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { GONE, withoutName } from './live.js?v=20261225-12';

export const ROUND_TITLE = 'Nine-hole round'; // in place of the title of a round this player set up

export async function deletePlayerData(db, uid) {
  const at = (...path) => doc(db, ...path);
  const all = async (...path) => (await getDocs(collection(db, ...path))).docs;
  const mine = async (from, field) => (await getDocs(query(from, where(field, '==', uid)))).docs;
  const profile = at('users', uid, 'game', 'profile');
  const remove = (ref) => (batch) => batch.delete(ref);
  const send = async (steps, size = 100) => {
    for (let i = 0; i < steps.length; i += size) {
      const batch = writeBatch(db);
      batch.delete(profile);
      steps.slice(i, i + size).forEach((step) => step(batch));
      await batch.commit();
    }
  };

  /* ---------------------------------------------------------- look it all up */

  const [code, own, checks, daily, friendships, hosted, invites, joined, cards, codes, library, waiting] = await Promise.all([
    getDoc(profile).then((d) => d.data()?.code),
    Promise.all(['rounds', 'myCourses', 'myRatings', 'clubs', 'game', 'devices'].map((name) => all('users', uid, name))).then((x) => x.flat()),
    mine(collection(db, 'courseChecks'), 'uid'),
    mine(collection(db, 'dailyScores'), 'uid'),
    getDocs(query(collection(db, 'friendships'), where('users', 'array-contains', uid))).then((s) => s.docs),
    mine(collection(db, 'gameRounds'), 'hostUid'),
    all('users', uid, 'gameRounds'),
    all('users', uid, 'scorecards'),
    mine(collection(db, 'scorecards'), 'ownerUid'),
    mine(collection(db, 'scorecardCodes'), 'ownerUid'),
    inLibrary(db, mine),
    beforeTheStart(db, uid, mine),
  ]);
  const invited = new Set(invites.map((d) => d.id));
  // the invitations of other players to rounds this player set up
  const guests = await Promise.all(
    hosted.filter((d) => invited.has(d.id)).map(async ({ id }) => (await all('gameRounds', id, 'members')).filter((m) => m.id !== uid).map((m) => at('users', m.id, 'gameRounds', id))),
  );
  const ownCards = await Promise.all(
    cards.map(async ({ id, ref }) => {
      const [people, claimed] = await Promise.all([all('scorecards', id, 'people'), all('scorecards', id, 'claimed')]);
      const uids = new Set([...people.map((d) => d.id), ...claimed.map((d) => d.data().uid)]);
      return [...[...uids].map((who) => at('users', who, 'scorecards', id)), ...[...people, ...claimed].map((d) => d.ref), ref].map(remove);
    }),
  );
  const theirCards = await Promise.all(joined.map((entry) => offCard(db, uid, entry)));

  /* ------------------------------------------------------------- then delete */

  // Together, because the code is only written down in the profile. What friends see of a round in progress goes with the
  // note that lets a scorer write it, so it cannot come back.
  await send([...(code ? [at('friendCodes', code)] : []), at('playerDirectory', uid), at('sharedStats', uid), at('sharedRounds', uid), at('playing', uid), at('users', uid, 'game', 'playing')].map(remove));
  await send(library);
  // one at a time: one of those players may have deleted their account a moment ago
  await Promise.all(guests.flat().map((ref) => send([(batch) => batch.update(ref, { hostUid: '' })]).catch((e) => {
    if (e.code !== 'permission-denied' && e.code !== 'not-found') throw e;
  })));
  // after the invitations, which can only be found through the round
  await send(hosted.map((d) => (batch) => batch.update(d.ref, { title: ROUND_TITLE, hostUid: '' })), 10);
  // Each card by itself, because the rules look at the card and may only look at so many documents in one batch.
  for (const steps of [...ownCards, ...theirCards, ...waiting]) await send(steps, 400);
  // Data in a round goes before the invitation to it, which is what gives access.
  for (const { id, ref } of invites) await send([at('gameRounds', id, 'progress', uid), at('gameRounds', id, 'scores', uid), at('gameRounds', id, 'members', uid), ref].map(remove));
  await send([...own.filter((d) => d.ref.path !== profile.path), ...checks, ...daily, ...codes, ...friendships].map((d) => remove(d.ref)));
  await send([at('roles', uid), at('users', uid)].map(remove));
}

/** Rounds that have not started: those this player set up, with everybody in them, and the one they joined. */
async function beforeTheStart(db, uid, mine) {
  const [own, note] = await Promise.all([mine(collection(db, 'lobbies'), 'ownerUid'), getDoc(doc(db, 'users', uid, 'game', 'waiting'))]);
  const refs = await Promise.all(own.map(async ({ ref }) => [...(await getDocs(collection(ref, 'people'))).docs.map((d) => d.ref), ref]));
  if (note.exists()) refs.push([doc(db, 'lobbies', note.data().code, 'people', uid)]);
  return refs.map((list) => list.map((ref) => (batch) => batch.delete(ref)));
}

/** The changes that take this player's name and account number out of the shared courses. */
async function inLibrary(db, mine) {
  const tees = collectionGroup(db, 'tees');
  const history = collectionGroup(db, 'history');
  const by = (field) => ({ [field + '.addedBy']: '', [field + '.addedByName']: GONE });
  const found = await Promise.all(
    [
      [collection(db, 'courses'), 'createdBy', { createdBy: '' }],
      [collection(db, 'courses'), 'card.addedBy', by('card')],
      [tees, 'createdBy', { createdBy: '' }],
      [tees, 'men.addedBy', by('men')],
      [tees, 'women.addedBy', by('women')],
      [history, 'addedBy', { addedBy: '', addedByName: GONE }],
      [history, 'replacedBy', { replacedBy: '', replacedByName: GONE }],
    ].map(async ([from, field, change]) => (await mine(from, field)).map((d) => ({ ref: d.ref, change }))),
  );
  const changes = new Map(); // one change for each document
  for (const { ref, change } of found.flat()) changes.set(ref.path, { ref, change: { ...changes.get(ref.path)?.change, ...change } });
  return [...changes.values()].map(({ ref, change }) => (batch) => batch.update(ref, change));
}

/** The codes of a card. If the server will not list them, at least the one this player joined with. */
async function codesOf(db, cardId, code) {
  try {
    return (await getDocs(query(collection(db, 'scorecardCodes'), where('cardId', '==', cardId)))).docs;
  } catch (e) {
    if (e.code !== 'permission-denied') throw e;
    const one = code ? await getDoc(doc(db, 'scorecardCodes', code)) : null;
    return one?.exists() && one.data().cardId === cardId ? [one] : [];
  }
}

/** Leaves somebody else's scorecard, with "Deleted player" in place of this player's name on it and in its codes. */
async function offCard(db, uid, entry) {
  const { id } = entry;
  const { player, code } = entry.data();
  const card = doc(db, 'scorecards', id);
  const steps = [entry.ref, doc(card, 'people', uid)].map((ref) => (batch) => batch.delete(ref));
  if (!player) return steps;
  steps.push((batch) => batch.delete(doc(card, 'claimed', String(player))));
  const [found, codes] = await Promise.all([getDoc(card), codesOf(db, id, code)]);
  if (!found.exists()) return steps; // its owner deleted it
  const { players } = found.data();
  if (players[player]) steps.push((batch) => batch.update(card, { players: players.map((x, i) => (i === player ? withoutName(x) : x)) }));
  for (const d of codes) {
    const names = d.data().players;
    if (names[player]) steps.push((batch) => batch.update(d.ref, { players: names.map((x, i) => (i === player ? GONE : x)) }));
  }
  return steps;
}
