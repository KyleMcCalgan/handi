// Showing friends that a player is playing (js/playing.js), for the phone that scores and for the phones of those who
// joined. Whatever goes wrong here is only noted in the console: it never holds up, or shows in, scoring a round.
//
// `host` is what the app provides:
//   friends()     the friends list of js/social.js
//   entries()     the scorecards this player joined, or null while they load (js/join-view.js)
//   own()         when the round this player scores themselves started (ms), 0 without one, or null while that loads
//   started(id)   friends can see this round for the first time (js/notify-view.js tells them)
//
// What was sent is kept on the phone (js/live-store.js, under share:{uid}), so that a restart neither sends it again nor
// makes a new `group`. waited:{uid} is the code this player last joined with before the start.

import * as fire from './playing-firebase.js?v=20261225-10';
import { watchPeople } from './scorecards-firebase.js?v=20261225-10';
import { newGroup, summaryOf, maySend, noteChange } from './playing.js?v=20261225-10';
import { readKept, keep } from './live-store.js?v=20261225-10';
import { isRefused } from './connection.js?v=20261225-10';
import { confirmDialog, showToast } from './dialog.js?v=20261225-10';

const RETRY = 2500; // the card may not have reached the server yet
const CLEAR_MS = 700; // between two looks at whether something else is on screen
const REFUSED_MS = 10 * 60 * 1000; // a note the server refused is not saved again and again
const MOST = 5; // times this phone changes the scorer in the note by itself,
const MOST_MS = 10 * 60 * 1000; // in this time: two devices that disagree must not go on for ever
const quietly = (what) => (e) => console.warn('could not ' + what, e);

/** Is nothing lying over the page: a dialog, a window, a sheet, or what the app shows by itself for a moment? */
function nothingOnTop() {
  if (document.querySelector('.dlg-backdrop, .modal-backdrop.show')) return false;
  if (!document.elementFromPoint) return true;
  const top = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
  return Boolean(top?.closest('.shell') || top === document.body || top === document.documentElement);
}

export function createSharing(host) {
  let uid = '';
  let note; // undefined until it is known, null when there is none
  let stopNote = null;
  let ready = null; // resolves when `round` has been read from the phone
  let round = null; // { id, group, takenOver, told, guests: [{ uid, player }], sent: { uid: text } }: '' is on its way
  let card = null; // of that round, as it was last
  let joined = []; // who opened it: [{ uid, player }]
  let claims = []; // and whose place is held, also when they have not opened Handi yet
  let watching = null; // { id, stop, retry }
  let lobby = null; // { by, round }: waiting for a round that has not started
  let waited = ''; // the code of the last of those
  let paused = false;
  let asked = false; // since the app opened
  let refusedAt = 0;
  let saves = []; // when this phone changed the scorer in the note
  let saving = ''; // the change that is not in the note yet
  let again = 0;
  const underway = new Map(); // uid -> the text that is being sent
  const refused = new Set(); // not again before the next hole
  const listeners = new Set();

  const hasFriends = () => host.friends().some((f) => f.status === 'friend');
  const isAsked = () => typeof note?.on === 'boolean';
  const tell = () => listeners.forEach((fn) => fn());
  const store = () => keep('share:' + uid, round).catch(quietly('keep what friends were sent'));

  /* ---------------------------------------------------------------- the note */

  function heard(next) {
    const was = note?.on;
    note = next;
    saving = '';
    // only then: another device may wait for another round, and the later one counts
    if (lobby && note?.on === true && was !== true) holdPlace();
    changed();
    push();
    tell();
  }

  function failed(mine, what) {
    return (e) => {
      if (uid === mine) [refusedAt, saving] = [Date.now(), ''];
      quietly(what)(e);
    };
  }

  /** Who may write for this player, { by, round }, or null: what this phone changes by itself, and not too often. */
  function permit(next, { end = false } = {}) {
    const now = Date.now();
    const text = JSON.stringify([next, end]);
    if (paused || now - refusedAt < REFUSED_MS || text === saving) return;
    saves = saves.filter((at) => now - at < MOST_MS);
    if (saves.length >= MOST) {
      again ||= setTimeout(() => ((again = 0), changed()), MOST_MS - (now - saves[0]));
      return;
    }
    saves.push(now);
    saving = text;
    fire.savePermit(uid, next, { end }).catch(failed(uid, 'save who may show friends that you play'));
  }

  /** The scorer of a round that has not started may show this player from the start. */
  function holdPlace() {
    if (!hasStarted() && (note.by !== lobby.by || note.round !== lobby.round)) permit(lobby);
  }
  /** Once the round they waited for has a card, that is what counts. */
  function hasStarted() {
    if (lobby && host.entries()?.some((e) => e.code === lobby.round)) lobby = null;
    return !lobby;
  }

  /** After anything about the cards or the note changed. */
  function changed() {
    const entries = uid && !paused && note !== undefined ? host.entries() : null;
    const own = entries && host.own();
    if (!entries || own === null) return;
    hasStarted();
    const now = Date.now();
    if (isAsked()) {
      const next = noteChange(note, { entries, own, waited, now });
      if (next) permit(next.permit, { end: next.end });
    } else if (noteChange({ on: true }, { entries, own, waited, now })) ask();
  }

  /** Once, before anything is shared. The round goes on behind it, whatever the answer is. */
  async function ask() {
    const mine = uid;
    const needed = () => uid === mine && !paused && note !== undefined && !isAsked() && hasFriends();
    if (asked || !needed()) return;
    asked = true;
    while (document.hidden || !nothingOnTop()) {
      await new Promise((again) => setTimeout(again, CLEAR_MS));
      if (!needed()) return;
    }
    const yes = await confirmDialog({
      title: 'Show friends that you are playing?',
      message: 'While you play, your friends in Handi see the course, how many holes you have played, your score against par and your last three holes. They also see which of their own friends you are with, and can get a notification when you start. You can turn this off on the Friends page.',
      confirmLabel: 'Show friends',
      cancelLabel: 'Do not show me',
      dismissValue: null,
    });
    if (yes === null || uid !== mine || paused || isAsked()) return;
    setOn(yes);
    if (!yes) showToast('Friends will not see when you play');
  }

  /** The player's own answer. Nothing else may change it. */
  function setOn(on) {
    refusedAt = 0;
    refused.delete(uid);
    fire.saveAnswer(uid, on).catch(failed(uid, 'save whether friends see that you play'));
  }

  /* --------------------------------------------------- the scorer's phone */

  function watch() {
    if (watching?.id === round.id) return;
    unwatch();
    const mine = (watching = { id: round.id, stop: null, retry: 0 });
    const listen = () => {
      mine.stop = watchPeople(
        mine.id,
        (part) => {
          if (watching !== mine) return;
          const before = [...claims, ...joined];
          if (part.claims) claims = part.claims;
          else {
            part.people.forEach((x) => joined.some((y) => y.uid === x.uid) || refused.delete(x.uid)); // may be welcome now
            joined = part.people;
          }
          before.forEach((x) => [...claims, ...joined].some((y) => y.uid === x.uid) || forget(x.uid));
          push();
        },
        () => {
          mine.stop?.();
          clearTimeout(mine.retry);
          if (watching === mine) mine.retry = setTimeout(listen, RETRY);
        },
      );
    };
    listen();
  }
  function unwatch() {
    watching?.stop?.();
    clearTimeout(watching?.retry);
    watching = null;
    joined = claims = [];
  }

  /** Somebody is no longer on the card. */
  function forget(who) {
    if (!round || (!(who in round.sent) && !round.guests.some((g) => g.uid === who))) return;
    round.guests = round.guests.filter((g) => g.uid !== who);
    delete round.sent[who];
    store();
  }

  function leaveRound() {
    round = card = null;
    refused.clear();
    unwatch();
    store();
  }

  /** Sends what differs from last time, at most one at a time for each player: without signal that one waits. */
  function push() {
    if (paused || !round || !card || !maySend(card, Date.now())) return;
    // A held place can be an invite nobody answered. After taking over it is all this phone knows of who joined before
    // the start and has not opened Handi since.
    const all = new Map([...round.guests, ...(round.takenOver ? claims : []), ...joined].map((x) => [x.uid, x.player]));
    all.delete(uid);
    if (note?.on === true && !note.by && hasFriends()) all.set(uid, 0);
    for (const [who, player] of all) if (player < card.players.length && (player > 0 || who === uid)) send(who, player);
  }

  function send(who, player) {
    const summary = summaryOf(card, player, round.group);
    const text = JSON.stringify(summary);
    if (round.sent[who] === text || underway.has(who) || refused.has(who)) return;
    const { sent } = round;
    const mine = uid;
    underway.set(who, text);
    if (!(who in sent)) {
      sent[who] = '';
      store();
    }
    const done = (ok) => {
      if (uid !== mine || underway.get(who) !== text) return;
      underway.delete(who);
      if (round?.sent !== sent) return push();
      if (ok && who in sent) sent[who] = text;
      if (ok && who === uid && !round.told && !round.takenOver) {
        round.told = true; // once for each round, by the phone that started it
        host.started?.(round.id);
      }
      else if (!ok) {
        delete sent[who];
        // sharing is off, or this one waited too long; then a newer one may be fine
        if (card && JSON.stringify(summaryOf(card, player, round.group)) === text) refused.add(who);
      }
      store();
      push();
    };
    fire.sendPlaying(who, summary, Date.now()).then(() => done(true), (e) => {
      if (!isRefused(e)) quietly('show friends that somebody plays')(e);
      done(false);
    });
  }

  function remember(code) {
    if (waited === code) return;
    waited = code;
    keep('waited:' + uid, code || null).catch(quietly('keep the code of a round'));
  }

  const end = (who) => fire.endPlaying(who).catch((e) => isRefused(e) || quietly('take away what friends see')(e));

  /** Runs `fn` when what was kept on the phone is known. A problem in it stays here. */
  const later = (fn) => {
    const mine = uid;
    ready?.then(() => uid === mine && fn()).catch(quietly('show friends that you play'));
  };

  return {
    start(user) {
      uid = user;
      ready = Promise.all([readKept('share:' + user), readKept('waited:' + user)]).then(([kept, code]) => {
        if (uid === user) [round, waited] = [kept, code || ''];
      });
      stopNote = fire.watchNote(user, (next) => later(() => heard(next)), quietly('read whether friends may see that you play'));
    },
    stop() {
      stopNote?.();
      unwatch();
      uid = waited = '';
      note = undefined;
      stopNote = ready = round = card = lobby = null;
      paused = asked = false;
      clearTimeout(again);
      refusedAt = again = 0;
      saves = [];
      saving = '';
      underway.clear();
      refused.clear();
      tell();
    },
    /** Before the account is deleted: nothing is written any more. */
    pause: () => (paused = true),
    resume: () => (paused = false),
    changed: () => later(changed),

    /** This player waits for a round to start, and its scorer will write for them. */
    waiting(by, code) {
      later(() => {
        lobby = { by, round: code };
        remember(code);
        if (note?.on === true) holdPlace();
        else ask();
      });
    },
    notWaiting(code) {
      later(() => {
        if (lobby?.round === code) lobby = null;
        if (waited === code) remember('');
        if (note?.on === true && note.round === code) permit(null);
      });
    },

    /**
     * The round scored here has got somewhere. `guests` joined before the start, and may not have opened Handi since; only
     * the phone that started the round knows them.
     */
    scoring(id, now, guests = null) {
      later(() => {
        if (round?.id !== id) {
          leaveRound();
          round = { id, group: newGroup(), takenOver: !guests, guests: [], sent: {} };
          lobby = null;
          if (note?.on === true && note.by) permit(null);
        }
        if (guests?.length) round.guests = guests;
        card = now;
        refused.clear();
        store();
        watch();
        ask();
        push();
      });
    },
    /** Finished or discarded. `uids` are others who were on the card, when another phone scored it. */
    ended(id, uids = []) {
      later(() => {
        const here = round?.id === id;
        const all = new Set([...uids, ...(here ? Object.keys(round.sent) : [])]);
        all.delete(uid);
        if (note?.on === true && !note.by) all.add(uid);
        if (here) leaveRound();
        if (!paused) all.forEach(end);
      });
    },
    /** Another phone goes on with it, and shows everybody from there. */
    handedOver: (id) => later(() => round?.id === id && leaveRound()),
    /** Somebody was taken off a card. */
    removed(id, who) {
      later(() => {
        if (round?.id === id) {
          forget(who);
          refused.add(who); // the card's lists do not say so at the same moment
        }
        end(who);
      });
    },

    /** The switch: { known, asked, on }. It is on until the player says otherwise, but nothing is sent before they agreed. */
    state: () => ({ known: note !== undefined, asked: isAsked(), on: note?.on !== false }),
    setOn,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
