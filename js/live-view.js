// The live round: starting it (js/live-start.js), one screen per hole, the whole card, and Check and finish. The same
// screens correct a finished card. The sums are in js/live.js.
//
// Where the round is kept:
//   on this phone   every tap (js/live-store.js), under live:{uid}
//   database        a copy when it starts, every three holes and at the end (js/scorecards-firebase.js)
//   start:{uid}     the start screen, while others are invited to it (js/lobby.js)
//   send:{uid}      finished cards the server has not confirmed yet, with what else is to be done then
// Another phone can take the round over. The card it saves has a higher `turn`, which is how this phone finds out.
//
// `host` is what the app provides:
//   context()                 see courseContext() in js/app.js
//   chooseRatingSet(set), savedRound(id), status(), openHit(), changed()
//   adding(id)                a round is about to be saved, new or corrected
//   claimed(cardId)           optional: the places on a card held by an account, when known without asking, else null
//   added(round)              a new one is on its way;  ready(id, players)  and these others on the card can add theirs
//   deleteRound(id, words)    asks first; `words` replace the usual question
//   go(sub, history)          '' | hole number | 'card' | 'finish'
//   leave(), openCard(id, history)
//   scoring(id, card, guests), ended(id, uids), handedOver(id)   showing friends that you play (js/playing-share.js)
//   begun(id, card, friends, invited), share(id, kind), shareButton(id), friends(), picker   joining (js/join-view.js)
//   formatPicker, shared(uid)   the game the group plays (js/format-picker.js, js/live-start.js)

import * as cd from './course-data.js?v=20270102-1';
import * as sc from './scorecards-firebase.js?v=20270102-1';
import * as lv from './live.js?v=20270102-1';
import { cardPart, withCardPart } from './played.js?v=20270102-1';
import { describeError } from './firebase.js?v=20270102-1';
import { cardFor, myRatingKey } from './courses.js?v=20270102-1';
import { readKept, keep, deviceId } from './live-store.js?v=20270102-1';
import { noteLive } from './splash.js?v=20270102-1';
import { createLiveStart } from './live-start.js?v=20270102-1';
import { avatar } from './avatar.js?v=20270102-1';
import { cardTable, showSwitch, focusAgain } from './scorecards-view.js?v=20270102-1';
import { teamScore, teamsOn, teamOf, mayBecome } from './formats.js?v=20270102-1';
import { NOT_TOLD, nextStep, partsOf as shotParts } from './scramble.js?v=20270102-1';
import { buildFormat, handicapText, readHandicap, shotsOnTee } from './format-picker.js?v=20270102-1';
import { waitingHTML, needsIndex, sheetHTML, resultHTML } from './format-view.js?v=20270102-1';
import { boardHTML, bingoMark, newUi, everybodyIn, current, partsOf, entryStyle } from './hole-view.js?v=20270102-1';
import { faces, teamName } from './scramble-view.js?v=20270102-1';
import { showToast, confirmDialog, alertDialog, withUndo } from './dialog.js?v=20270102-1';
import { gameHelp } from './game-helper.js?v=20270102-1';
import { spoken, setHelpOpen } from './game-helper-view.js?v=20270102-1';
import { ballsText } from './lost-balls.js?v=20270102-1';
import { savedText } from './connection.js?v=20270102-1';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const signed = (n) => (n > 0 ? '+' + n : String(n));
const listed = (holes) => holes.map((n) => `<button type="button" class="link-btn" data-live-go="${n}">${n}</button>`).join(', ');
/** Everything a correction can change, to see whether anything was. */
const worked = (card) => JSON.stringify([card.players, card.pars, card.strokeIndex, card.format || null]);
const bare = ({ id, waiting, updatedAt, ...card }) => card;
/** Has another phone carried on from this card? */
const ahead = (theirs, mine) => theirs.turn > mine.turn || (theirs.turn === mine.turn && theirs.device !== mine.device);

const TURNED = '(orientation: landscape) and (max-height: 520px)'; // a phone on its side
const SWIPE = 60;

export function createLive(root, host) {
  let uid = '';
  let loaded = false;
  let stopWatch = null;
  let live = null; // { id, card, copied, rating, at }: the round being scored on this phone
  let fix = null; // { id, card, before }: a finished card being corrected
  let outbox = []; // [{ id, card, round, place, library, tries }]
  let cards = null; // from the database, newest first; null until they load
  let fromServer = false; // is that list what the server has now
  const deleted = new Set(); // cards on their way out
  let moved = null; // { id, courseName, status }: another phone took this round over
  const sent = new Set(); // outbox entries sent since the app opened
  const busy = new Set(); // outbox entries whose course is being saved
  let sub = null; // the screen shown: '' | hole number | 'card' | 'finish'; null when the page is not open
  let show = 'strokes';
  let sheet = 'game'; // the half of the card on screen: 'game' or 'scores'
  let ui = newUi(); // what is open on the hole shown (js/hole-view.js)
  let uiFor = ''; // and which hole that is
  let spots = {}; // where the markers of the game were, so that they can slide
  let direction = ''; // which way the next hole slides in
  let turnedOpen = false; // the card was opened by turning the phone
  let toLibrary = true;
  let indexAsked = ''; // the card whose game asked for stroke indexes: they can still be corrected once all are there
  let error = '';
  let storageWarned = false;
  let saying = 0; // the timer of what a screen reader is about to hear about the game
  let sayNext = '';
  const turned = window.matchMedia?.(TURNED) || null;

  const at = () => fix || live;
  const start = createLiveStart(root, {
    context: host.context,
    chooseRatingSet: (set) => {
      host.chooseRatingSet(set);
      render();
    },
    start: begin,
    playedWith,
    friends: host.friends,
    picker: host.picker,
    formatPicker: host.formatPicker,
    shared: host.shared,
    cancel: host.leave,
    refresh: () => !at() && render(),
    keep: (value) => store('start', value),
  });

  /* ------------------------------------------------------------- keeping */

  function store(key, value) {
    keep(`${key}:${uid}`, value).catch((e) => {
      console.error(e);
      if (storageWarned) return;
      storageWarned = true;
      alertDialog('This phone is not saving the round', 'Its storage is full or blocked. Keep Handi open, and stay online if you can.');
    });
  }
  const storeLive = () => {
    if (live) live.at = Date.now();
    store('live', live);
    noteLive(Boolean(live));
  };
  const storeOutbox = () => store('send', outbox.length ? outbox : null);

  function change(card) {
    at().card = fix ? card : lv.timed(at().card, card, Date.now()); // a correction does not change how long the round took
    if (!fix) storeLive();
  }

  /* ----------------------------------------------- what a screen reader hears */

  function hush() {
    clearTimeout(saying);
    saying = 0;
    const el = document.getElementById('gameSaid');
    if (el) el.textContent = '';
  }

  /** What the game says about a hole, before and after a tap. Said once, a moment after the last tap, from outside the page. */
  function say(before, now) {
    const next = now !== before ? now : saying ? sayNext : '';
    clearTimeout(saying);
    saying = 0;
    if (!next) return;
    sayNext = next;
    saying = setTimeout(() => {
      saying = 0;
      document.getElementById('gameSaid').textContent = sayNext;
    }, 900);
  }

  /** Sends the round so far. Without a connection it waits on the phone; a refusal shows up in the watcher below. */
  function copy() {
    live.copied = lv.holesPlayed(live.card);
    storeLive();
    sc.sendCard(live.id, live.card).catch((e) => console.warn('the copy of the round was refused', e));
  }

  /* ------------------------------------------------------------ the server */

  function onCards(list, { fromCache }) {
    cards = list;
    fromServer = !fromCache;
    compare();
    host.changed();
  }

  /** What this phone holds against what the server has. */
  function compare() {
    if (!loaded || !fromServer) return;
    forgetGone();
    outbox.slice().forEach(check);
    const theirs = live && cards.find((c) => c.id === live.id);
    if (!theirs || theirs.waiting || !ahead(theirs, live.card)) return;
    moved = { id: theirs.id, courseName: theirs.courseName, status: theirs.status };
    live = null;
    storeLive();
    host.handedOver(theirs.id);
    if (!fix) host.formatPicker.reset(); // it was about the round that has gone
    if (sub !== null && !fix) host.go('', 'replace');
  }

  // Somebody on a card held here deleted their account: the next copy must not bring their name back.
  function forgetGone() {
    let changed = false;
    for (const held of [live, fix, ...outbox]) {
      const theirs = held && cards.find((c) => c.id === held.id);
      const card = theirs && !theirs.waiting ? lv.withoutGone(held.card, theirs) : held?.card;
      if (card === held?.card) continue;
      held.card = card;
      changed = true;
    }
    if (!changed) return;
    storeLive();
    storeOutbox();
    render();
  }

  // One finished card against what the server has: confirmed, overtaken by another phone, or still to be sent.
  function check(entry) {
    const theirs = cards.find((c) => c.id === entry.id);
    if (theirs?.waiting) return;
    if (theirs && ahead(theirs, entry.card)) {
      dropEntry(entry);
      alertDialog('Your scorecard was not sent', `${entry.card.courseName} was carried on from another phone, so that phone's card is the one kept.`);
    } else if (theirs && theirs.status === 'finished' && theirs.turn === entry.card.turn) finishCourse(entry);
    else send(entry);
  }

  function dropEntry(entry) {
    outbox = outbox.filter((x) => x !== entry);
    storeOutbox();
  }

  function send(entry) {
    if (sent.has(entry.id)) return;
    sent.add(entry.id);
    sc.sendFinished(uid, entry.id, entry.card, entry.round).catch((e) => {
      console.error(e);
      // leave the watcher time to say that another phone has the round
      setTimeout(() => outbox.includes(entry) && alertDialog('Could not save the scorecard', describeError(e) + ' It is still on this phone, and is tried again the next time Handi opens.'), 1500);
    });
  }

  /** After the card is safe: adds a course, tees or a scorecard that the shared library was missing. */
  async function finishCourse(entry) {
    if (busy.has(entry.id)) return;
    busy.add(entry.id);
    const mine = uid;
    const { who } = host.context();
    const { card, tee, library } = entry;
    try {
      if (tee || library) {
        const venue = await cd.loadVenue(card.courseId);
        const venueId = venue ? venue.id : card.courseId;
        if (!venue) {
          const added = { id: venueId, name: card.courseName, source: 'community' };
          await cd.createVenue(uid, who, { venue: added, tee: tee && { ...tee, source: 'community' } });
          cd.cacheVenue({ ...added, createdBy: uid, createdAt: Date.now() });
          if (tee) cd.cacheTee(venueId, { ...tee, source: 'community', createdBy: uid });
        } else if (tee && !(await cd.loadTees(venueId)).some((t) => t.id === tee.id)) {
          await cd.addTee(uid, who, venueId, { ...tee, source: 'community' });
          cd.cacheTee(venueId, { ...tee, source: 'community', createdBy: uid });
        }
        const have = cardFor(venue);
        if (library && (!have || (!have.strokeIndex && library.strokeIndex))) await cd.saveCard(uid, who, venueId, { ...library, pars: have ? have.pars : library.pars });
      }
      if (uid === mine) dropEntry(entry);
    } catch (e) {
      console.warn('could not add the course to the library', e);
      if (uid !== mine) return;
      entry.tries = (entry.tries || 0) + 1;
      if (entry.tries >= 3) dropEntry(entry); // the round itself is saved
      else storeOutbox();
    } finally {
      busy.delete(entry.id);
    }
  }

  /* -------------------------------------------------- start and carry on */

  /** The rating the owner's round is scored with, from their tees and their own values, or null. */
  const ratingFor = ({ courseId, players: [me] }) => cd.ratingOn(courseId, me.teeId, host.context());

  function begin(form) {
    const now = new Date();
    const card = lv.setFormat(lv.newCard({ ...form, ownerUid: uid, date: now.toLocaleDateString('en-CA'), startedAt: now.getTime(), device: deviceId() }), form.format);
    navigator.storage?.persist?.().catch?.(() => {});
    moved = null;
    live = { id: sc.newCardId(), card, copied: 0, rating: ratingFor(card) };
    copy();
    host.begun(live.id, card, form.players.map((x, player) => ({ player, uid: x.guest || x.friend, joined: Boolean(x.guest) })).filter((x) => x.uid), form.invited);
    start.reset();
    host.changed();
    host.go(lv.holeNumber(card, 0), 'replace');
    host.scoring(live.id, card, form.players.map((x, player) => ({ uid: x.guest, player })).filter((x) => x.uid));
  }

  /** Opens the round on this phone, or takes over one that another phone was scoring. */
  async function carryOn(id) {
    fix = null;
    if (live?.id === id || (live && !id)) return host.go(lv.holeNumber(live.card, live.card.hole));
    const theirs = cards?.find((c) => c.id === id);
    if (!theirs) return;
    if (live) return alertDialog('You already have a round in progress', `Finish or discard ${live.card.courseName} first.`);
    const after = lv.lastHolePlayed(theirs);
    const ok = await confirmDialog({
      title: 'Continue on this phone?',
      message: `You carry on from the last copy${after ? `, after hole ${after}` : ''}. The phone that was scoring stops, and holes it has not sent are left out.`,
      confirmLabel: 'Continue here',
      cancelLabel: 'Not now',
    });
    if (!ok) return;
    moved = null;
    live = { id, card: { ...bare(theirs), turn: theirs.turn + 1, device: deviceId() }, copied: 0, rating: null };
    copy();
    host.scoring(id, live.card);
    cd.loadTees(live.card.courseId).catch(() => {}); // for the rating at the end
    host.changed();
    host.go(lv.holeNumber(live.card, live.card.hole));
  }

  function correct(id) {
    const theirs = all()?.find((c) => c.id === id);
    if (!theirs) return;
    const before = bare(theirs);
    fix = { id, before, card: { ...before, hole: 0, turn: before.turn + 1, device: deviceId() } };
    cd.loadTees(before.courseId).catch(() => {});
    host.go('card');
  }

  async function discard(id) {
    const here = live?.id === id;
    const card = here ? live.card : all()?.find((c) => c.id === id);
    if (!card) return;
    const playing = card.status === 'playing';
    const round = host.savedRound(lv.roundIdFor(id));
    const ok = await confirmDialog({
      title: playing ? 'Discard this round?' : 'Delete this scorecard?',
      message: playing ? 'Every score on it is lost.' : round ? 'Nobody on it can open it any more. Rounds other players added from it stay.' : 'Nobody on it can open it any more. Rounds that were added from it stay.',
      confirmLabel: playing ? 'Discard round' : 'Delete scorecard',
      cancelLabel: 'Keep it',
      danger: true,
    });
    if (!ok) return;
    if (here) {
      live = null;
      storeLive();
    }
    outbox.filter((x) => x.id === id).forEach(dropEntry);
    deleted.add(id);
    if (here && playing) host.ended(id);
    // scored on another phone: whoever was on it must not go on playing for their friends
    sc.deleteCard(uid, id, (uids) => playing && !here && !live && host.ended(id, uids)).catch((e) => {
      console.error(e);
      deleted.delete(id);
      host.changed();
      alertDialog('Could not delete the scorecard', describeError(e));
    });
    showToast(savedText(playing ? 'Round discarded' : 'Scorecard deleted', host.status()));
    host.changed();
    host.openCard('', 'replace');
    // your own round counts in the handicap and Statistics for as long as it is there
    if (round) host.deleteRound(round.id, { title: 'Delete your round too?', message: 'It still counts in your handicap and statistics.' });
  }

  /* ---------------------------------------------------------------- game */

  /** Do the stroke indexes of these nine holes go from 1 to 9? */
  function nineIndex(card) {
    if (card.holes !== 9) return false;
    const course = cardFor(cd.getVenue(card.courseId));
    if (course) return course.pars.length === 9;
    const tee = cd.getTee(card.courseId, card.players[0].teeId);
    return tee ? tee.holes === 9 : Boolean(card.format?.nineIndex) || card.strokeIndex.every((v) => v !== null && v <= 9);
  }

  /** Puts a game on the card, or takes it off with null, and offers to go back. */
  function setGame(id, format) {
    const { card } = at();
    const before = card.format || null;
    if (JSON.stringify(before) === JSON.stringify(format)) return;
    const put = (next) => {
      if (!mayBecome(at().card, next)) return showToast('Scores are in, so it is too late to change to or from a scramble');
      change(lv.setFormat(at().card, next));
      if (!fix) copy(); // the others see it now, and not only after some more holes
      render();
      root.querySelector('[data-live-game]')?.focus({ preventScroll: true });
    };
    put(format);
    // picks and points that were marked since then stay
    const back = (now) => (before.marks && now?.type === before.type ? { ...before, marks: now.marks } : before);
    if (before) withUndo(format ? 'Game changed' : 'Game removed', () => at()?.id === id && put(back(at().card.format)));
  }

  /** The window to add, change or remove the game. The handicaps are those the players had at the start. */
  function chooseGame() {
    const { id, card } = at();
    const { format } = card;
    const { mine, ratingSet, myRatings } = host.context();
    const shotsFor = (x, p) => {
      const tee = cd.getTee(card.courseId, card.players[p].teeId);
      const venueId = cd.getVenue(card.courseId)?.id || card.courseId;
      return shotsOnTee(x, tee, { ratingSet, owner: !p, mine: (tee && ratingSet && myRatings.get(myRatingKey(venueId, tee.id, ratingSet))) || null });
    };
    const seats = card.players.map((x, p) => ({
      name: x.name, ...(p || 'handicap' in x ? { handicap: handicapText(x.handicap), mode: x.mode || 'differential' } : { handicap: handicapText(mine.handicap), mode: mine.mode }), typed: false,
      shots: format?.shots?.[p] ?? null, byHand: Boolean(format?.shots), side: format?.sides?.[p] ?? null,
    }));
    host.formatPicker.show({
      game: format ? { type: format.type, pairs: Boolean(format.sides), on: Boolean(format.shots), ...(format.wolfFirst ? { wolfFirst: true } : {}), ...(format.points ? { points: format.points } : {}) } : null,
      seats,
      holes: card.holes,
      locked: card.players.some((x) => x.strokes.some((v) => v !== null)), // too late to change to a scramble or away from it
      shotsFor,
      done(game) {
        if (at()?.id !== id) return;
        seats.forEach((x, p) => {
          const handicap = x.typed ? readHandicap(x.handicap) : null;
          if (handicap !== null) change(lv.setHandicap(at().card, p, { handicap, mode: x.mode }));
        });
        const { card: now } = at();
        const marks = game && now.format?.type === game.type ? now.format.marks : null;
        const lastWolf = now.format?.type === 'wolf' ? Boolean(now.format.lastWolf) : true; // a game under way keeps its rule
        setGame(id, buildFormat(game, seats, { holes: now.holes, nineIndex: nineIndex(now), marks, lastWolf, shotsFor }));
      },
    });
  }

  /** The holes before this one that lack somebody's score. */
  const unscored = (card, i) => card.pars.map((_, h) => h).filter((h) => h < i && card.players.some((x) => x.strokes[h] === null));

  /** After a stroke index was typed: everything but the field itself, which must stay as it is. */
  function paintGame(card, i) {
    root.querySelector('.gm-waiting').innerHTML = waitingHTML(card, i, unscored(card, i));
    root.querySelector('.hb-board').innerHTML = boardHTML(card, i, ui, gameHelp(card, i));
  }

  /** The markers of the game slide from where they were, unless the screen was turned in between. */
  function slide() {
    const before = spots;
    spots = { width: root.clientWidth };
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || before.width !== spots.width;
    for (const el of root.querySelectorAll('[data-k]')) {
      const { k } = el.dataset;
      spots[k] = el.offsetLeft;
      if (!calm && k in before && before[k] !== spots[k]) el.animate?.([{ transform: `translateX(${before[k] - spots[k]}px)` }, { transform: 'none' }], { duration: 450, easing: 'ease-out' });
    }
  }

  /* -------------------------------------------------------------- finish */

  function playedWith() {
    const names = (all() || []).flatMap((c) => c.players.slice(1).map((x) => x.name));
    return names.filter((x, i) => names.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i);
  }

  /** What this card can add to the course's shared scorecard, or null. */
  function libraryCard(card) {
    const mine = lv.cardForLibrary(card, cd.getTee(card.courseId, card.players[0].teeId)?.holes === 9 ? 9 : 18);
    const have = cardFor(cd.getVenue(card.courseId));
    return mine && (!have || (!have.strokeIndex && mine.strokeIndex)) ? mine : null;
  }

  function fail(message) {
    error = message;
    render();
    root.querySelector('.rs-error')?.scrollIntoView({ block: 'nearest' });
  }

  function finish() {
    const { id, card: open } = at();
    const { ratingSet } = host.context();
    const saved = fix && host.savedRound(lv.roundIdFor(id));
    if (!ratingSet) return fail("Choose Men's or Women's ratings in Settings first.");
    if (open.players.some((_, p) => lv.parsNeeded(open, p).length)) return fail('Enter the missing pars first. The scores against par need them.');
    if (saved && !lv.scoreFields(open, 0)) return fail('This score is in your rounds, so it needs every hole.');

    let card = { ...open, status: 'finished' };
    card.players.forEach((_, p) => (card = lv.setSave(card, p, lv.saveKind(card, p))));
    const kept = live?.rating?.set === ratingSet ? live.rating : null;
    const fresh = lv.playerRound(id, card, 0, { ratingSet, rating: ratingFor(card) || (fix ? null : kept) });
    // A correction updates the saved round. One that was deleted stays deleted, unless there never was one.
    const round = !fix || fix.before.players[0].save === 'none' ? fresh : !saved ? null : saved.holes === 9 && fresh.holes === 18 ? { ...fresh, notes: saved.notes } : lv.correctedRound(saved, card);
    // what the badges need from the card (js/played.js). Who is on it is used only if it is known already: nothing waits
    if (round) {
      const played = withCardPart(saved?.played, cardPart(card, 0, host.claimed?.(id) ?? null));
      if (played) round.played = played;
    }

    const { teeId, teeName } = card.players[0];
    const entry = {
      id,
      card,
      round,
      tee: cd.getTee(card.courseId, teeId) ? null : { id: teeId, name: teeName, holes: 18 },
      library: toLibrary ? libraryCard(card) : null,
    };
    outbox = [...outbox.filter((x) => x.id !== id), entry];
    storeOutbox();
    sent.delete(id);
    if (round) host.adding(round.id);
    send(entry);
    if (!fix) {
      if (round) host.added(round);
      host.ready(id, card.players.map((_, p) => p).filter((p) => p && lv.scoreFields(card, p)));
    }
    showToast(savedText(fix ? 'Scorecard corrected' : 'Round finished', host.status()), { ms: host.status() === 'offline' ? 5000 : 2600 });
    if (fix) fix = null;
    else {
      live = null;
      storeLive();
      host.ended(id);
    }
    host.changed();
    host.openCard(id, 'replace');
  }

  /* ------------------------------------------------------------- screens */

  const head = (title, small, more = '') => `<header class="flow-head"><div class="flow-title"><h2>${esc(title)}</h2><span class="hint">${small}</span></div>${more}
    <button class="iconbtn" type="button" data-live-close aria-label="${fix ? 'Close without saving' : 'Close. The round is kept'}">×</button></header>`;
  const page = (cls, top, body, foot) => {
    root.innerHTML = `<div class="flow live ${cls}">${top}<div class="flow-body">${body}${error ? `<div class="rs-error" role="alert">${esc(error)}</div>` : ''}</div><footer class="flow-foot"><div class="flow-actions">${foot}</div></footer></div>`;
  };
  // The course has no scorecard: par, and the stroke index if it is known, are filled in on the way round.
  // Handicap shots can need a stroke index on any card.
  function typedHTML(card, i) {
    if (needsIndex(card)) indexAsked = at().id;
    const asked = Boolean(card.format?.shots) && indexAsked === at().id;
    if (!card.typed && !asked) return '';
    const pars = card.typed === 'card' ? `<div class="formfield"><label>Par</label><div class="rs-seg" role="group" aria-label="Par">${[3, 4, 5, 6].map((v) => `<button type="button" class="${card.pars[i] === v ? 'on' : ''}" aria-pressed="${card.pars[i] === v}" data-live-par="${v}">${v}</button>`).join('')}</div></div>` : '';
    return `<div class="lv-typed${asked && !pars ? ' gm-index' : ''}">${pars}<div class="formfield"><label for="lvIndex">Stroke index${asked ? '' : ' (optional)'}</label><input id="lvIndex" type="number" inputmode="numeric" min="1" max="18" value="${card.strokeIndex[i] ?? ''}"></div></div><div class="rs-error" id="lvIndexError" role="alert" hidden></div>`;
  }

  function holePage(i) {
    const { id, card } = at();
    const here = `${id} ${i} ${Boolean(fix)}`;
    if (uiFor !== here) [ui, uiFor] = [newUi(), here];
    const n = lv.holeNumber(card, i);
    const facts = [card.pars[i] ? `Par ${card.pars[i]}` : 'Par not entered', card.strokeIndex[i] ? `Stroke index ${card.strokeIndex[i]}` : ''].filter(Boolean).join(' · ');
    const missed = unscored(card, i);
    const before = missed.map((h) => lv.holeNumber(card, h));
    const strip = card.pars.map((_, h) => `<i class="${h === i ? 'here' : everybodyIn(card, h) ? 'done' : h < i ? 'gap' : ''}"></i>`).join('');
    const last = i === card.holes - 1;
    const go = everybodyIn(card, i) ? ' primary' : '';
    page(
      'live-hole',
      `<header class="lv-hero"><div class="lv-top"><span>${fix ? 'Correcting · ' : ''}${esc(card.courseName)}</span><button type="button" class="words" data-live-hit>What do I hit?</button><button type="button" data-live-close aria-label="${fix ? 'Close without saving' : 'Close. The round is kept'}">×</button></div>
        <div class="lv-hole"><button type="button" data-live-step="-1" aria-label="Previous hole"${i ? '' : ' disabled'}>‹</button><div><h3>Hole ${n}</h3><span>${facts}</span></div><button type="button" data-live-step="1" aria-label="Next hole"${last ? ' disabled' : ''}>›</button></div>
        <div class="lv-strip" aria-hidden="true">${strip}</div></header>`,
      `<div class="flow-step ${direction}">${before.length ? `<p class="lv-missing">Score missing on ${listed(before)}</p>` : ''}${!fix && i === 0 && lv.holesPlayed(card) < 2 ? host.share(id, 'banner') : ''}<div class="gm-waiting">${waitingHTML(card, i, missed)}</div>${typedHTML(card, i)}<div class="hb-board">${boardHTML(card, i, ui, gameHelp(card, i))}</div></div>`,
      `<button type="button" class="btn" data-live-card>Scorecard</button>${last ? `<button type="button" class="btn go${go}" data-live-finish>Check and finish</button>` : `<button type="button" class="btn go${go}" data-live-step="1">Hole ${n + 1} ›</button>`}`,
    );
    direction = '';
    slide();
  }

  function cardPage() {
    const { card } = at();
    page(
      'live-card',
      head(card.courseName, fix ? 'Correcting the scorecard. Tap a hole to change it' : 'Tap a hole to go to it', fix ? '' : host.shareButton(live.id)),
      `${sheetHTML(card, showSwitch(card, show) + cardTable(card, { esc, signed, chosen: card.extras ? show : 'strokes', tap: true }), { shown: sheet, edit: true })}${fix ? '' : host.share(live.id)}`,
      `<button type="button" class="btn" data-live-go="${lv.holeNumber(card, card.hole)}">Hole ${lv.holeNumber(card, card.hole)}</button><button type="button" class="btn primary" data-live-finish>${fix ? 'Check and save' : 'Check and finish'}</button>`,
    );
  }

  const SAVES = { front: 'Save the front nine as a 9-hole round', back: 'Save the back nine as a 9-hole round', none: 'Do not add it to my rounds' };

  /** The balls a player lost. A round without one has nothing to tap on the way round, so it is asked for here. */
  function lostHTML(card, t, p) {
    if (t.lost) return `<p class="hint">${ballsText(t.lost)}</p>`;
    if (!card.extras || !t.holes) return '';
    return `<label class="toggle lv-none-lost"><input type="checkbox" data-live-none-lost="${p}"${t.lost === 0 ? ' checked' : ''}><span>No balls lost</span></label>`;
  }

  function finishPage() {
    const { id, card } = at();
    const round = fix && host.savedRound(lv.roundIdFor(id));
    const team = teamScore(card);
    const rows = (team ? teamsOn(card).map(([p]) => p) : card.players.map((_, p) => p)).map((p) => {
      const x = card.players[p];
      const missing = lv.missingHoles(card, p);
      const t = lv.totals(card, p);
      const choices = lv.saveChoices(card, p);
      const kind = lv.saveKind(card, p);
      const pick = choices.length > 1
        ? `<div class="rs-choices">${choices.map((c) => `<label class="rs-choice"><input type="radio" name="lvSave${p}" value="${c}" data-live-save="${p}"${c === kind ? ' checked' : ''}> ${p && c === 'none' ? 'No round to add' : SAVES[c]}</label>`).join('')}</div>`
        : !p && kind === 'none' && !team ? '<p class="hint">Without a full nine or eighteen, nothing is added to your rounds. The scorecard is still kept.</p>' : '';
      const pars = lv.parsNeeded(card, p).map((i) => lv.holeNumber(card, i));
      return `<div class="rv-card lv-check"><div class="lv-check-top">${team ? `${faces(card, teamOf(card, p))}<strong>${esc(teamName(card, teamOf(card, p)))}</strong>` : `${avatar(x.name, p)}<strong>${esc(x.name)}</strong>`}<b>${t.holes ? t.strokes : '–'}</b></div>
        ${missing.length ? `<p class="lv-missing">No score on ${listed(missing.map((i) => lv.holeNumber(card, i)))}</p>` : ''}
        ${pars.length ? `<p class="lv-missing">Par missing on ${listed(pars)}</p>` : ''}${pick}${team ? '' : lostHTML(card, t, p)}
        ${p ? '' : lv.saveKind(card, 0) === 'none' ? '' : `<p class="hint">${fix ? (round ? 'Your round is updated too.' : fix.before.players[0].save === 'none' ? 'This is added to your rounds.' : 'You deleted this round, so it stays out of your rounds.') : 'This is added to your rounds.'}</p>`}</div>`;
    });
    const took = lv.roundMinutes(card);
    const shared = libraryCard(card);
    const share = shared
      ? `<label class="toggle"><input type="checkbox" data-live-library${toLibrary ? ' checked' : ''}><span><strong>Save the scorecard of ${esc(card.courseName)}</strong><div class="hint">${card.typed === 'stroke' ? 'The stroke indexes' : shared.strokeIndex ? 'The pars and stroke indexes' : 'The pars'} you entered go into the shared library, for everybody who plays here.</div></span></label>`
      : '';
    page(
      'live-finish',
      head(card.courseName, (fix ? 'Check the corrections' : 'Check the scores') + (took ? ` · Round time ${lv.durationText(took)}` : '')),
      `<div class="lv-checks">${resultHTML(card)}${rows.join('')}${team ? '<p class="hint">A scramble is a team score, so it is not added to your rounds. The scorecard is kept.</p>' : ''}</div>${share}${fix ? '' : '<div class="rd-danger"><button type="button" class="link-btn danger-link" data-live-discard>Discard this round</button></div>'}`,
      `<button type="button" class="btn" data-live-card>Scorecard</button><button type="button" class="btn primary" data-live-done>${fix ? 'Save corrections' : 'Finish round'}</button>`,
    );
  }

  function render() {
    document.body.classList.toggle('on-card', sub === 'card'); // on its side, a phone shows only the card
    document.body.classList.toggle('on-hole', typeof sub === 'number' && loaded && Boolean(at())); // a hole fills the screen
    if (sub === null) return;
    if (!loaded) return void (root.innerHTML = '<div class="flow"><p class="hint">Loading your round…</p></div>');
    if (!at()) {
      if (sub !== '') return host.openCard('', 'replace'); // an address of a round that is no longer here
      if (moved) return movedPage();
      return start.render();
    }
    const { card } = at();
    if (sub === 'card') return cardPage();
    if (sub === 'finish') return finishPage();
    const i = Number(sub) - card.first;
    if (!(i >= 0 && i < card.holes)) return host.go(lv.holeNumber(card, card.hole), 'replace');
    if (card.hole !== i) change({ ...card, hole: i });
    holePage(i);
  }

  function movedPage() {
    page(
      '',
      head(moved.courseName, 'Scored on another phone'),
      `<div class="panel stack welcome"><h2>This round moved to another phone</h2><p>${moved.status === 'finished' ? 'It was finished there.' : 'It is being scored there now, so this phone has stopped.'}</p></div>`,
      `<button type="button" class="btn" data-live-view="${esc(moved.id)}">View scorecard</button>${moved.status === 'finished' ? '' : `<button type="button" class="btn primary" data-live-continue="${esc(moved.id)}">Continue here</button>`}`,
    );
  }

  /* ---------------------------------------------------------------- taps */

  /** Leaves a hole: sends a copy when enough holes are done. `n` is the number of the hole to go to. */
  function goTo(n, history = 'replace') {
    error = '';
    hush();
    if (!fix && live && lv.copyDue(live.card, live.copied)) copy();
    if (!fix && live) host.scoring(live.id, live.card);
    host.go(n, history);
  }

  function stepHole(by) {
    const { card } = at();
    const to = card.hole + by;
    if (to < 0 || to >= card.holes) return;
    direction = by > 0 ? 'enter' : 'enter back';
    goTo(lv.holeNumber(card, to));
  }

  async function close() {
    if (fix && worked(fix.card) !== worked(fix.before)) {
      const ok = await confirmDialog({ title: 'Leave without saving?', message: 'Your corrections are lost.', confirmLabel: 'Leave', cancelLabel: 'Keep correcting', danger: true });
      if (!ok) return;
    }
    if (!fix) {
      if (live) host.scoring(live.id, live.card);
      return host.leave();
    }
    const { id } = fix;
    fix = null;
    host.openCard(id, 'replace');
  }

  function clear() {
    const { id, card } = at();
    const i = card.hole;
    const before = card.players;
    const { format, endedAt } = card;
    change(lv.setMark(card.players.reduce((c, _, p) => lv.clearHole(c, p, i), card), i, ''));
    ui = newUi();
    render();
    withUndo(`Hole ${lv.holeNumber(card, i)} cleared`, () => {
      if (at()?.id !== id) return;
      const now = at().card;
      const back = (key, p) => now.players[p][key].map((v, h) => (h === i ? before[p][key][h] : v));
      const scores = { ...now, ...(endedAt ? { endedAt } : {}), players: now.players.map((x, p) => ({ ...x, strokes: back('strokes', p), putts: back('putts', p), fairways: back('fairways', p), ...(before[p].lost ? { lost: before[p].lost.map((v, h) => (h === i ? v : (now.players[p].lost?.[h] ?? null))) } : {}) })) };
      const timedAgain = lv.withTimeOf(scores, card, i);
      change(format?.marks && now.format?.type === format.type ? lv.setMark(timedAgain, i, format.marks[i]) : timedAgain);
      render();
    });
  }

  /** Changes what is open on the hole, and draws it. The focus stays where it was, or goes to the name or the result on top. */
  function draw(el, changes = {}) {
    Object.assign(ui, changes);
    render();
    if (!focusAgain(root, el)) root.querySelector('.hb-board h3')?.focus({ preventScroll: true });
  }

  /** A score, a stat or a mark was tapped: keeps it, shows what comes next, and says what it did to the game. */
  function enter(el, next, changes = {}) {
    const i = next.hole;
    const was = spoken(gameHelp(at().card, i));
    change(next);
    draw(el, changes);
    say(was, spoken(gameHelp(at().card, i)));
  }

  /** What to show after a score: the next player, or with "Everyone" the putts once all scores are in. */
  function afterScore(card, next, p) {
    const i = card.hole;
    const shown = { cur: null, more: null, morePutts: null };
    if (teamScore(next)) return { ...shown, ...afterTeamScore(card, next, p) };
    if (entryStyle() === 'one') return { ...shown, edit: false };
    return !everybodyIn(card, i) && everybodyIn(next, i) && partsOf(next, i).length > 1 ? { ...shown, edit: true, part: 'putts' } : shown;
  }

  /* ---- scramble: a team has one score, and then says whose shots they were */

  const DONE = { tell: null, step: null, one: false, cur: null, edit: false };
  const teamIndex = (card, p) => teamsOn(card).findIndex((team) => team.includes(p));
  const shotsOf = (card, p) => shotParts(card.format.marks[card.hole], teamsOn(card).length)[teamIndex(card, p)];
  /** Asks whose shots the team of `p` used, from the first that is not told. Nothing to ask: on to the next team, or the result. */
  const askShots = (card, p) => {
    const step = shotsOf(card, p) ? nextStep(shotsOf(card, p)) : 0;
    return step < 0 ? DONE : { ...DONE, tell: teamOf(card, p)[0], step };
  };
  /** Both scores at once, as "Everyone" does with two teams. */
  const bothAtOnce = (card) => entryStyle() === 'all' && teamsOn(card).length > 1;
  function afterTeamScore(card, next, p) {
    if (!bothAtOnce(next)) return askShots(next, p);
    if (!everybodyIn(next, next.hole)) return {};
    if (next.extras && !everybodyIn(card, card.hole)) return { ...DONE, edit: true, part: 'putts' };
    return everybodyIn(card, card.hole) ? askShots(next, p) : askShots(next, 0);
  }
  /** After the last shot of a team, or "Skip": the other team when both scores came first, or whatever is next. */
  function afterShots(card, p) {
    const other = bothAtOnce(card) && !ui.one && !teamIndex(card, p) ? teamsOn(card)[1][0] : -1;
    return other >= 0 && !shotsOf(card, other) ? askShots(card, other) : DONE;
  }

  /** With "Everyone", the next thing comes up by itself once a thing is there for all of them, and the result after the last. */
  function afterStat(next, part) {
    const i = next.hole;
    if (teamScore(next)) return bothAtOnce(next) && everybodyIn(next, i) && next.players.every((x) => x.putts[i] !== null) ? askShots(next, teamsOn(next)[0][0]) : {};
    if (entryStyle() === 'one' || !everybodyIn(next, i) || next.players.some((x) => x[part][i] === null)) return {};
    if (part === 'putts' && next.pars[i] !== 3 && next.players.some((x) => x.fairways[i] === null)) return { part: 'fairways' };
    return { edit: false, cur: null };
  }

  function onClick(evt) {
    const hit = (name) => evt.target.closest(`[data-live-${name}]`);
    let el;
    if ((el = hit('continue'))) return; // the app hears this one everywhere
    if (!at()) {
      if (hit('close')) {
        moved = null;
        host.changed();
        host.leave();
      } else if ((el = hit('view'))) {
        moved = null;
        host.openCard(el.dataset.liveView, 'replace');
      } else if (!moved) start.onClick(evt.target);
      return;
    }
    const { card } = at();
    const i = card.hole;
    const pair = (text) => text.split(':').map(Number);
    if ((el = hit('score'))) {
      const next = lv.setStrokes(card, pair(el.dataset.liveScore)[0], i, pair(el.dataset.liveScore)[1]);
      enter(el, next, afterScore(card, next, pair(el.dataset.liveScore)[0]));
    } else if ((el = hit('putts'))) {
      const [p, value] = pair(el.dataset.livePutts);
      const next = lv.tapPutts(card, p, i, value);
      enter(el, next, { cur: p, morePutts: null, ...afterStat(next, 'putts') });
    } else if ((el = hit('side'))) {
      const p = Number(el.dataset.player);
      const next = lv.tapFairway(card, p, i, el.dataset.liveSide);
      enter(el, next, { cur: p, ...afterStat(next, 'fairways') });
    } else if ((el = hit('balls'))) {
      const [p, value] = pair(el.dataset.liveBalls);
      enter(el, lv.setLost(card, p, i, value), { cur: p });
    } else if ((el = hit('more'))) draw(el, { more: el.dataset.liveMore === '' ? null : Number(el.dataset.liveMore) });
    else if ((el = hit('more-putts'))) draw(el, { morePutts: el.dataset.liveMorePutts === '' ? null : Number(el.dataset.liveMorePutts) });
    else if ((el = hit('cur'))) draw(el, { cur: Number(el.dataset.liveCur), more: null, morePutts: null, tell: null, ...(teamScore(card) && everybodyIn(card, i) ? { edit: true } : {}) });
    else if ((el = hit('fix'))) draw(el, { cur: Number(el.dataset.liveFix), edit: true, part: 'strokes', more: null, morePutts: null, tell: null });
    else if ((el = hit('shot'))) draw(el, { ...(ui.tell === null ? { ...DONE, one: true } : {}), tell: Number(el.dataset.liveOf), step: Number(el.dataset.liveShot) });
    else if ((el = hit('tell'))) draw(el, { ...DONE, tell: Number(el.dataset.liveTell), step: 0 });
    else if (hit('skip')) draw(hit('skip'), afterShots(card, ui.tell));
    else if ((el = hit('by'))) {
      const p = ui.tell;
      if (p === null) return;
      const next = lv.tellShot(card, p, i, ui.step, el.dataset.liveBy);
      const step = ui.one ? -1 : nextStep(shotsOf(next, p) || NOT_TOLD.repeat(next.players[p].strokes[i]), ui.step);
      enter(el, next, step < 0 ? afterShots(next, p) : { step });
    }
    else if ((el = hit('part'))) draw(el, { part: el.dataset.livePart, more: null, morePutts: null, edit: true });
    else if ((el = hit('result'))) draw(el, { edit: false, cur: null });
    else if ((el = hit('pick'))) draw(el, { pick: true, later: false });
    else if ((el = hit('later'))) draw(el, { pick: false, later: true });
    else if ((el = hit('wolf'))) enter(el, lv.setMark(card, i, el.dataset.liveWolf), { pick: false, later: false, cur: null });
    else if ((el = hit('bingo'))) enter(el, lv.setMark(card, i, bingoMark(card, i, Number(el.dataset.liveBingo), Number(el.dataset.player))));
    else if ((el = hit('par'))) enter(el, lv.setPar(card, i, Number(el.dataset.livePar)));
    else if (hit('game')) chooseGame();
    else if ((el = hit('helper'))) {
      setHelpOpen(el.getAttribute('aria-expanded') !== 'true');
      render();
      root.querySelector('[data-live-helper]')?.focus({ preventScroll: true });
    }
    else if ((el = hit('step'))) stepHole(Number(el.dataset.liveStep));
    else if ((el = hit('hole'))) goTo(lv.holeNumber(card, Number(el.dataset.liveHole)));
    else if ((el = hit('go'))) goTo(Number(el.dataset.liveGo));
    else if ((el = evt.target.closest('[data-card-shows]'))) {
      show = el.dataset.cardShows;
      render();
      focusAgain(root, el);
    } else if ((el = evt.target.closest('[data-card-sheet]'))) {
      sheet = el.dataset.cardSheet;
      render();
      focusAgain(root, el);
    } else if (hit('card')) {
      turnedOpen = false;
      goTo('card', 'push');
    } else if (hit('finish')) goTo('finish', 'push');
    else if (hit('done')) finish();
    else if (hit('clear')) clear();
    else if (hit('hit')) host.openHit();
    else if (hit('discard')) discard(live.id);
    else if (hit('close')) close();
  }

  function onInput(evt) {
    const t = evt.target;
    if (!at()) return start.onInput(t);
    if (t.id === 'lvIndex') {
      const { card } = at();
      const value = t.value === '' ? null : Number(t.value);
      const clash = lv.strokeIndexClash(card, card.hole, value);
      const problem = value !== null && !(Number.isInteger(value) && value >= 1 && value <= 18) ? 'A stroke index is a number from 1 to 18.' : clash ? `Hole ${clash} already has stroke index ${value}.` : '';
      const box = document.getElementById('lvIndexError');
      box.textContent = problem;
      box.hidden = !problem;
      change(lv.setStrokeIndex(card, card.hole, problem ? null : value));
      paintGame(at().card, card.hole);
    }
  }

  function onChange(evt) {
    const t = evt.target;
    if (!at()) return start.onChange(t);
    if (t.dataset.liveNoneLost) {
      change(lv.setNoneLost(at().card, Number(t.dataset.liveNoneLost), t.checked));
    } else if (t.dataset.liveSave) {
      change(lv.setSave(at().card, Number(t.dataset.liveSave), t.value));
      error = '';
      render();
    } else if ('liveLibrary' in t.dataset) toLibrary = t.checked;
  }

  let touch = null;
  function onTouchStart(evt) {
    const [first] = evt.touches;
    // not from the very edge, where a phone's own Back gesture starts
    const usable = evt.touches.length === 1 && first.clientX > 24 && first.clientX < window.innerWidth - 24;
    touch = usable && at() && typeof sub !== 'string' && sub !== null ? { x: first.clientX, y: first.clientY } : null;
  }
  function onTouchEnd(evt) {
    if (!touch) return;
    const dx = evt.changedTouches[0].clientX - touch.x;
    const dy = evt.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) >= SWIPE && Math.abs(dx) > 2 * Math.abs(dy)) stepHole(dx < 0 ? 1 : -1);
  }

  // Turning the phone on its side opens the whole card, and turning it back returns to the hole.
  function onTurn() {
    if (sub === null || !at()) return;
    if (turned.matches && typeof sub === 'number') {
      turnedOpen = true;
      goTo('card');
    } else if (!turned.matches && sub === 'card' && turnedOpen) {
      turnedOpen = false;
      goTo(lv.holeNumber(at().card, at().card.hole));
    }
  }

  // Handi open twice on this phone (the app and a browser tab): use the newest taps.
  async function onVisible() {
    if (document.visibilityState !== 'visible' || !uid || !loaded || fix) return;
    const mine = uid;
    const kept = await readKept('live:' + uid);
    if (uid !== mine || !kept || !live || kept.id !== live.id || kept.at <= live.at) return;
    live = kept;
    render();
    host.changed();
  }

  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('change', onChange);
  root.addEventListener('keydown', (evt) => !at() && start.onKey(evt));
  root.addEventListener('touchstart', onTouchStart, { passive: true });
  root.addEventListener('touchend', onTouchEnd, { passive: true });
  root.addEventListener('touchcancel', () => (touch = null), { passive: true });
  turned?.addEventListener?.('change', onTurn);
  document.addEventListener('visibilitychange', onVisible);

  /* ------------------------------------------------------- for the app */

  /** Your cards, with what this phone knows and the database does not yet. Null while they load. */
  function all() {
    if (!loaded || !cards) return null;
    const local = [...outbox.map((x) => ({ ...x.card, id: x.id, waiting: true })), ...(live ? [{ ...live.card, id: live.id, waiting: false }] : [])];
    const ids = new Set(local.map((c) => c.id));
    // a card that is already in the database keeps its own "waiting" mark
    const mark = (c) => ({ ...c, waiting: cards.find((x) => x.id === c.id)?.waiting ?? c.waiting });
    return [...local.map(mark), ...cards.filter((c) => !ids.has(c.id))].filter((c) => !deleted.has(c.id)).sort((a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt);
  }

  /** The panel on Home: the round in progress here, on another phone, or taken over. */
  function homeHTML() {
    const panel = (title, text, buttons) => `<div class="panel stack live-home"><div><h2>${title}</h2><p>${text}</p></div><div class="live-home-actions">${buttons}</div></div>`;
    if (live) {
      const after = lv.lastHolePlayed(live.card);
      return panel('Round in progress', `${esc(live.card.courseName)}${after ? ` · after hole ${after}` : ''}`, `<button type="button" class="btn primary" data-live-continue="${esc(live.id)}">Continue round</button>`);
    }
    if (moved) return panel('This round moved to another phone', `${esc(moved.courseName)} · ${moved.status === 'finished' ? 'finished there' : 'being scored there now'}`, `<button type="button" class="btn" data-scorecard="${esc(moved.id)}">View scorecard</button>`);
    const waitingHere = new Set(outbox.map((x) => x.id));
    const other = cards?.find((c) => c.status === 'playing' && !waitingHere.has(c.id) && !deleted.has(c.id));
    if (!other) return '';
    const after = lv.lastHolePlayed(other);
    return panel('Continue your round', `${esc(other.courseName)} ${after ? ` · copied up to hole ${after}` : ''}`, `<button type="button" class="btn primary" data-live-continue="${esc(other.id)}">Continue here</button>`);
  }

  return {
    async start(user) {
      uid = user;
      stopWatch = sc.watchCards(uid, onCards, (e) => {
        console.error(e);
        cards = cards || [];
        host.changed();
      });
      const [kept, waiting, started] = await Promise.all([readKept('live:' + user), readKept('send:' + user), readKept('start:' + user)]);
      if (uid !== user) return;
      if (!live) live = kept;
      outbox = [...(waiting || []).filter((x) => !outbox.some((y) => y.id === x.id)), ...outbox];
      if (live && outbox.some((x) => x.id === live.id)) live = null; // finished, but closed before that was noted
      noteLive(Boolean(live));
      loaded = true;
      if (live) cd.loadTees(live.card.courseId).catch(() => {});
      start.resume(user, started).catch((e) => console.warn('could not open the start screen again', e));
      compare();
      render();
      host.changed();
    },
    stop() {
      stopWatch?.();
      uid = '';
      live = fix = moved = cards = stopWatch = null;
      outbox = [];
      loaded = fromServer = false;
      sent.clear();
      deleted.clear();
      sub = null;
      start.reset();
      hush();
    },
    /** Shows a screen; `part` is the end of the address: '', a hole number, 'card' or 'finish'. */
    show(part = '') {
      const next = part === '' || part === 'card' || part === 'finish' ? part : Number(part) || '';
      if (next !== 'finish' || sub !== 'finish') error = '';
      sub = next;
      render();
    },
    hide() {
      sub = null;
      hush();
      document.body.classList.remove('on-card', 'on-hole');
    },
    carryOn,
    correct,
    discard,
    homeHTML,
    cards: all,
    playing: () => Boolean(live),
    /** A round is being scored or corrected here. */
    open: () => Boolean(at()),
    /** A round the player deleted must not come back when its card is sent again. */
    roundDeleted(id) {
      const entry = outbox.find((x) => x.round?.id === id);
      if (!entry) return;
      entry.round = null;
      storeOutbox();
    },
  };
}
