// Inviting players before a round starts, for the scorer: the code, and who has joined with it. The start screen
// (js/live-start.js) shows it and keeps what is needed to go on after Handi was closed. Nobody has to use this: a round
// starts in the same way without it. What the people who join see is in js/join-view.js.
//
//   changed()   somebody joined or left

import * as sc from './scorecards-firebase.js?v=20261225-12';
import { newCode } from './codes.js?v=20261225-12';

const WAIT = 10000; // a request on a signal that never answers
const RETRY = 2500;
const quietly = (what) => (e) => console.warn('could not ' + what, e);
export const today = () => new Date().toLocaleDateString('en-CA');

export function createLobby({ changed }) {
  let on = null; // { code, date, uid, name, people, sent, stop, retry }

  const about = (facts) => ({ ...facts, date: on.date });

  function listen(mine) {
    mine.stop = sc.watchWaiting(
      mine.code,
      (people) => {
        if (on !== mine) return;
        mine.people = people;
        changed();
      },
      (e) => {
        console.warn('could not see who joined', e);
        mine.stop = null;
        if (on === mine) mine.retry = setTimeout(() => on === mine && listen(mine), RETRY);
      },
    );
  }
  function forget() {
    on?.stop?.();
    clearTimeout(on?.retry);
    on = null;
  }

  return {
    /** The code, its day and the scorer's name, to keep with the start screen, or null. */
    now: () => on && { code: on.code, date: on.date, name: on.name },
    /** Null until they are known. */
    people: () => on?.people || null,
    /** Is the day of the invite over? */
    old: () => Boolean(on && on.date !== today()),

    /** Makes a code. `facts` are { courseName, players, open, room }. False when there is no signal. */
    async open(uid, name, facts) {
      const mine = { code: newCode(), date: today(), uid, name, people: null, sent: JSON.stringify(facts), stop: null, retry: 0 };
      const made = sc.setLobby(mine.code, uid, name, { ...facts, date: mine.date });
      const ok = navigator.onLine !== false && (await Promise.race([made.then(() => true), new Promise((r) => setTimeout(r, WAIT, false))]).catch((e) => quietly('make an invite')(e)));
      if (!ok) {
        made.catch(() => {});
        sc.closeLobby(mine.code, []).catch(quietly('remove an invite')); // it may still arrive
        return false;
      }
      on = mine;
      listen(mine);
      return true;
    },
    /** Goes on with one that was kept. */
    resume(uid, { code, date, name }) {
      forget();
      on = { code, date, uid, name, people: null, sent: '', stop: null, retry: 0 };
      listen(on);
    },
    /** Tells those who are waiting what changed. */
    tell(facts) {
      const text = JSON.stringify(facts);
      if (!on || on.sent === text || facts.courseName.length < 2) return;
      on.sent = text;
      sc.setLobby(on.code, on.uid, on.name, about(facts)).catch(quietly('update the invite'));
    },
    sendAway(uid) {
      if (!on) return;
      on.people = (on.people || []).filter((p) => p.uid !== uid);
      sc.sendAway(on.code, uid).catch(quietly('take somebody off'));
    },
    /** Cancels it. */
    close() {
      if (!on) return;
      sc.closeLobby(on.code, (on.people || []).map((p) => p.uid)).catch(quietly('cancel the invite'));
      forget();
    },
    /** The round starts: { code, uids }, for whoever puts them on the card and then removes this. Null without one. */
    take() {
      const taken = on && { code: on.code, uids: (on.people || []).map((p) => p.uid) };
      forget();
      return taken;
    },
    forget,
  };
}
