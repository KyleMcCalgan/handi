// Keeps the notes of the player's rounds (js/played.js): fills in what is missing, follows corrections, keeps a copy of
// the card parts in users/{uid}/game/badges, and holds the pins. Section 3 of docs/badges-contract.md. No DOM.
//
// `host` is what the app provides:
//   rounds()                 every round, oldest first, with `played` as stored
//   settings(), strokeIndexOf(round)
//   ownCards(), joinedCards()   live.cards() and joining.cards(), or null while they load
//   ready()                  signed in, rounds confirmed by the server, online, and the courses loaded
//   courses()                every course of these rounds is loaded (from the server or the device's own copy), so no
//                            stroke index is missing. False while they load and after a failed load
//   changed()                pins, seen or the notes changed: draw again

import { completeNotes, missingNotes, followingNotes, toKeep, validPlayed, cardKeys, lacksCard, mayRise } from './played.js?v=20261225-18';
import { watchBadges, saveBadges, writeNotes, claimedOn } from './played-firebase.js?v=20261225-18';

const idle = (fn) => (globalThis.requestIdleCallback ? globalThis.requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 200));

export function createKeeper(host) {
  let uid = '';
  let generation = 0; // goes up at every start and stop, so that late answers are dropped
  let stopWatch = null;
  let stored = null; // users/{uid}/game/badges, null until it has answered
  let baseline = null; // the rounds as they were when corrections were last followed
  let notes = null;
  let queued = false;
  let wasReady = false;
  const claims = new Map(); // card id -> places, or null when they could not be read
  const noSignal = new Set(); // cards to ask about again another time
  const reading = new Set();
  const tried = new Map(); // id -> the last write not confirmed yet, or refused: the same is never sent twice in a row

  function changed() {
    notes = null;
    if (!uid) return;
    if (!baseline) {
      const rounds = host.rounds();
      if (rounds.length) baseline = [...rounds];
    }
    schedule();
  }

  function schedule() {
    if (!uid || queued) return;
    queued = true;
    const mine = generation;
    idle(() => {
      if (mine !== generation) return;
      flush();
    });
  }

  /** Does a job that is waiting at once: the app is being put away, and may not come back. */
  function flush() {
    if (!queued) return;
    queued = false;
    try {
      run();
    } catch (e) {
      console.warn('could not keep the notes of your rounds', e);
    }
  }

  /** What a round was made from: { card, player, claimed }, or null. */
  function cardFinder() {
    const own = new Map((host.ownCards() || []).map((c) => [c.id, { card: c, player: 0 }]));
    const joined = new Map((host.joinedCards() || []).map((c) => [c.id, { card: c, player: c.entry.player }]));
    return (r) => {
      const found = own.get(r.scorecardId) || joined.get(r.scorecardId);
      // somebody who joined to look (player 0 of a card that is not theirs) has no round from it
      if (!found || found.card.status !== 'finished' || (!own.has(r.scorecardId) && !found.player)) return null;
      return { ...found, claimed: claims.get(r.scorecardId) ?? null };
    };
  }

  const sources = () => ({ settings: host.settings(), strokeIndexOf: host.strokeIndexOf, cardOf: cardFinder(), kept: stored?.kept });

  /** Reads who is on the cards that need it. Returns the ids of the rounds that wait for that. */
  function readClaims(rounds, cardOf, now) {
    const waiting = new Set();
    const ask = new Set();
    for (const r of rounds) {
      if (!r.scorecardId || (r.played && !validPlayed(r.played))) continue;
      const note = cardKeys(r.played);
      if (!lacksCard(r, note, now)) continue;
      const card = cardOf(r)?.card;
      if (!card || card.players.length < 2 || claims.has(r.scorecardId)) continue;
      const known = note.handi ?? stored.kept?.[r.id]?.handi;
      if (known !== undefined && !(known < card.players.length - 1 && mayRise(r, now))) continue;
      waiting.add(r.id);
      if (!reading.has(r.scorecardId)) ask.add(r.scorecardId);
    }
    if (ask.size) {
      const mine = generation;
      ask.forEach((id) => reading.add(id));
      Promise.all(
        [...ask].map(async (id) => {
          try {
            const places = await claimedOn(id);
            if (mine === generation) claims.set(id, places);
          } catch (e) {
            console.warn('could not see who is on a scorecard', e);
            if (mine !== generation) return;
            claims.set(id, null);
            if (e?.code !== 'permission-denied') noSignal.add(id);
          }
        }),
      ).then(() => {
        if (mine !== generation) return;
        ask.forEach((id) => reading.delete(id));
        notes = null;
        schedule();
        host.changed();
      });
    }
    return waiting;
  }

  const fresh = ({ id, played }) => tried.get(id) !== JSON.stringify(played);

  /** Sends what has not been sent, and remembers it until the server has taken it. */
  function send(list, write) {
    if (!list.length) return;
    const texts = list.map((x) => JSON.stringify(x.played));
    list.forEach((x, i) => tried.set(x.id, texts[i]));
    const mine = generation;
    write(list).then(
      (refused = []) => {
        if (mine !== generation) return;
        list.forEach((x, i) => !refused.includes(x.id) && tried.get(x.id) === texts[i] && tried.delete(x.id));
      },
      (e) => console.warn('could not save your badges', e),
    );
  }

  function run() {
    if (!uid) return;
    const ready = host.ready();
    if (ready && !wasReady) {
      noSignal.forEach((id) => claims.delete(id));
      noSignal.clear();
    }
    wasReady = ready;
    const rounds = host.rounds();
    if (!stored || !rounds.length) return; // nothing is written before users/{uid}/game/badges has answered
    // Without its course's stroke indexes a handicap comes out wrong. Nothing is followed or written until they are all
    // there, and the baseline stays, so that a correction seen meanwhile is followed then.
    if (!host.courses()) return;

    const notesOut = new Map();
    for (const x of followingNotes(baseline || rounds, rounds, { strokeIndexOf: host.strokeIndexOf })) notesOut.set(x.id, x.played);
    baseline = [...rounds];
    let list = rounds.map((r) => (notesOut.has(r.id) ? { ...r, played: notesOut.get(r.id) } : r));

    if (ready && host.ownCards() && host.joinedCards()) {
      const now = Date.now();
      const from = sources();
      const waiting = readClaims(list, from.cardOf, now);
      for (const x of missingNotes(list, from, { now })) if (!waiting.has(x.id)) notesOut.set(x.id, x.played);
      list = rounds.map((r) => (notesOut.has(r.id) ? { ...r, played: notesOut.get(r.id) } : r));
    }
    const owner = uid;
    send(
      [...notesOut].map(([id, played]) => ({ id, played })).filter(fresh),
      (out) => writeNotes(owner, out),
    );

    const keep = Object.entries(toKeep(list, stored.kept))
      .map(([id, part]) => ({ id: 'kept ' + id, round: id, played: part }))
      .filter(fresh);
    send(keep, async (out) => {
      await saveBadges(owner, { kept: Object.fromEntries(out.map((x) => [x.round, x.played])) });
    });
  }

  function stop() {
    generation++;
    stopWatch?.();
    stopWatch = stored = baseline = notes = null;
    uid = '';
    queued = wasReady = false;
    claims.clear();
    noSignal.clear();
    reading.clear();
    tried.clear();
  }

  function save(patch) {
    if (!uid) return;
    saveBadges(uid, patch).catch((e) => console.warn('could not save your badges', e));
  }

  return {
    start(user) {
      stop();
      uid = user;
      const mine = generation;
      stopWatch = watchBadges(
        uid,
        (next) => {
          if (mine !== generation) return;
          const differs = JSON.stringify(next) !== JSON.stringify(stored);
          stored = next;
          if (!differs) return;
          notes = null;
          schedule();
          host.changed();
        },
        (e) => console.warn('could not load your badges', e),
      );
      changed();
    },
    stop,
    changed,
    flush,
    /**
     * Map id -> the whole note of each round. Worked out when asked for, and kept until something changes. When that
     * goes wrong it is empty and marked `failed`.
     */
    notes() {
      if (!uid) return new Map();
      try {
        return (notes ||= completeNotes(host.rounds(), { ...sources(), now: Date.now() }));
      } catch (e) {
        console.warn('could not read the notes of your rounds', e);
        return Object.assign(new Map(), { failed: true });
      }
    },
    pins: () => stored?.pins || [],
    seen: () => Boolean(stored?.seen),
    loaded: () => Boolean(stored),
    setPins(ids) {
      const pins = ids.slice(0, 3);
      if (stored) stored = { ...stored, pins };
      save({ pins });
      host.changed();
    },
    markSeen() {
      if (stored?.seen) return;
      if (stored) stored = { ...stored, seen: true };
      save({ seen: true });
      host.changed();
    },
    /** A round is being deleted: what was tried for it is forgotten, so that it is filled in again if it comes back. */
    forget(roundId) {
      notes = null;
      tried.delete(roundId);
      tried.delete('kept ' + roundId);
    },
  };
}
