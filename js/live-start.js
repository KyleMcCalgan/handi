// Starting a live round: the course and tees, 9 or 18 holes, who is playing and what to record. js/live-view.js
// owns the page and is told when the form is complete:
//   context()   { uid, who, ratingSet, handicap, rounds, myRatings }
//   chooseRatingSet(set)
//   start({ course, tee, libraryCard, courseHoles, holes, first, extras, players, format })
//   playedWith()   names from your earlier scorecards, latest first
//   picker         the window to choose players in, see js/player-picker.js
//   friends()      [{ uid, name, status }], see js/social.js; one who is picked is invited (`friend` on the player)
//   formatPicker   the window to choose a game in, see js/format-picker.js, and the one for its points
//   shared(uid)    what a friend shares, { handicap, mode } or null; it may fail, or never answer
//   cancel()
//   refresh()      shows this page again, if it is the one on screen
//   keep(value)    remembers it on this phone, or nothing with null

import * as cd from './course-data.js?v=20261229-6';
import { cleanName, docId, teeKey, myRatingKey, cardFor, effectiveRating, courseHandicap, shotsText } from './courses.js?v=20261229-6';
import { createCourseSearch, courseListHTML, playedTees } from './course-picker.js?v=20261229-6';
import { avatar } from './avatar.js?v=20261229-6';
import { MAX_PLAYERS } from './live.js?v=20261229-6';
import { friendsFirst, seatPeople, lobbyPlayers, codeText } from './joining.js?v=20261229-6';
import { createLobby, today } from './lobby.js?v=20261229-6';
import { showToast, confirmDialog } from './dialog.js?v=20261229-6';
import { isInstalled } from './offline.js?v=20261229-6';
import { fits, formatOf, hasPoints, inPairs, mayPair, ownPointsLine } from './formats.js?v=20261229-6';
import { buildFormat, handicapText, listed, readHandicap, shotsOnTee, withoutShots } from './format-picker.js?v=20261229-6';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);


const TEE_COLOURS = { white: '#fff', yellow: '#f2c230', gold: '#c99a2e', red: '#c8402f', blue: '#2f66b5', black: '#1d1f1e', green: '#2f8c58', silver: '#b9c0c4', orange: '#e2802b', purple: '#7a4fa3', pink: '#e08bab' };
/** The colour a tee set is named after, or grey. */
const teeDot = (name) => `<i class="lv-dot" style="background:${TEE_COLOURS[String(name || '').toLowerCase().split(/[^a-z]+/).find((w) => TEE_COLOURS[w])] || '#93a399'}"></i>`;

export function createLiveStart(root, host) {
  const fresh = () => ({ venue: null, isNew: false, tees: [], loading: false, teeId: '', teeName: '', holes: 18, first: 1, extras: true, me: { ...empty }, others: [], game: null, gameNote: '', dropped: '', droppedAt: 0, error: '' });
  // What a player brings to the game (see the seats in js/format-picker.js). It is kept with the player, so removing
  // somebody never gives their shots or side to another.
  const empty = { handicap: '', mode: 'differential', typed: false, shots: null, byHand: false, side: null };
  let s = fresh();
  let inviting = ''; // 'wait' while the code is made, 'failed' when there was no signal
  const MOST = MAX_PLAYERS - 1;
  const lobby = createLobby({ changed: peopleChanged });
  const $ = (id) => document.getElementById(id);
  const search = createCourseSearch({ context: host.context, changed: showResults });

  const card = () => (s.venue && !s.isNew ? cardFor(cd.getVenue(s.venue.id) || s.venue) : null);
  const typedTee = () => !s.tees.length && !s.loading;

  function showResults() {
    if ($('lvResults')) $('lvResults').innerHTML = courseListHTML({ rounds: host.context().rounds, set: host.context().ratingSet, search: search.state });
  }

  /* ---------------------------------------------------------------- page */

  function searchHTML() {
    return `<h3 class="flow-q">Where are you playing?</h3><label class="rs-hidden" for="lvQuery">Search courses</label>
      <input id="lvQuery" class="field lv-query" type="search" autocomplete="off" placeholder="Search courses…" value="${esc(search.state.query)}" aria-controls="lvResults">
      <div id="lvResults" class="rs-list" aria-live="polite"></div>`;
  }

  function courseHTML() {
    const known = card();
    const facts = s.isNew ? 'New course' : s.loading ? 'Loading the course…' : known ? `Par ${known.pars.reduce((a, b) => a + b, 0)} · ${known.pars.length} holes` : 'No scorecard yet. Enter each par as you reach the hole';
    const name = s.isNew
      ? `<label class="rs-hidden" for="lvCourse">Course name</label><input id="lvCourse" maxlength="80" autocomplete="off" value="${esc(s.venue.name)}" placeholder="Course name">`
      : `<h3>${esc(s.venue.name)}</h3>`;
    return `<section class="lv-hero lv-course"><div>${name}<span>${facts}</span></div><button type="button" data-live-course>Change</button></section>`;
  }

  /** One tee set as a tile: its colour, its name, and what it means for you. */
  function teeHTML(t) {
    const { ratingSet: set, handicap, myRatings } = host.context();
    const mine = (set && myRatings.get(myRatingKey(s.venue.id, t.id, set))) || null;
    const eff = set ? effectiveRating(t, set, mine) : null;
    const shots = eff && t.holes === 18 ? courseHandicap(handicap, eff.rating, eff.slope, eff.par) : null;
    const lines = [eff ? `${eff.rating} / ${eff.slope}` : 'No rating', shots === null ? (t.holes === 9 ? '9 holes' : '') : shotsText(shots).replace('you get ', '')].filter(Boolean);
    return `<label class="lv-tee"><input type="radio" name="lvTee" value="${esc(t.id)}"${s.teeId === t.id ? ' checked' : ''}><strong>${teeDot(t.name)}<span>${esc(t.name)}</span></strong>${lines.map((x) => `<small>${esc(x)}</small>`).join('')}</label>`;
  }

  function teesHTML() {
    if (s.loading) return '';
    const body = typedTee()
      ? `<input id="lvTee" class="field" maxlength="30" autocomplete="off" value="${esc(s.teeName)}" placeholder="e.g. White" aria-label="Your tees">`
      : `<div class="lv-tees">${s.tees.map(teeHTML).join('')}</div>`;
    return `<section class="lv-part"><h4>Your tees</h4>${body}</section>`;
  }

  function holesHTML() {
    const seg = (holes, first, label) => {
      const on = s.holes === holes && (holes === 18 || s.first === first);
      return `<button type="button" class="${on ? 'on' : ''}" aria-pressed="${on}" data-live-holes="${holes}" data-live-first="${first}">${label}</button>`;
    };
    return `<section class="lv-part"><h4>Holes</h4><div class="rs-seg lv-wide" role="group" aria-label="Holes">${seg(18, 1, 'All 18')}${seg(9, 1, 'Front 9')}${seg(9, 10, 'Back 9')}</div></section>`;
  }

  function playersHTML() {
    const { who } = host.context();
    const tees = (x, i) => {
      if (s.tees.length < 2) return '';
      const at = s.tees.find((t) => t.id === (x.teeId || s.teeId));
      return `<span class="lv-pick">${teeDot(at?.name)}<select data-live-tee="${i}" aria-label="Tees for player ${i + 2}">${at ? '' : '<option value="">Tees</option>'}${s.tees.map((t) => `<option value="${esc(t.id)}"${at === t ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select></span>`;
    };
    const rows = s.others.map(
      (x, i) => `<li>${avatar(x.name, i + 1)}${x.friend || x.guest ? `<div class="jn-who"><strong>${esc(x.name)}</strong><span${x.guest ? ' class="joined">Joined' : '>Invited at the start'}</span></div>` : `<input id="lvName${i}" data-live-name="${i}" maxlength="24" autocomplete="off" autocapitalize="words" enterkeyhint="done" value="${esc(x.name)}" placeholder="Player ${i + 2}" aria-label="Name of player ${i + 2}">`}${tees(x, i)}<button type="button" class="lv-drop" data-live-drop="${i}" aria-label="Remove player ${i + 2}">×</button></li>`,
    );
    const room = s.others.length < MAX_PLAYERS - 1;
    return `<section class="lv-part"><h4>Players <span>${s.others.length + 1} of ${MAX_PLAYERS}</span></h4>
      <ul class="lv-group"><li>${avatar(who, 0)}<strong>${esc(who)}</strong><span class="lv-you">You</span></li>${rows.join('')}
      ${room ? '<li class="lv-add"><button type="button" data-live-add><span class="lv-avatar" aria-hidden="true">+</span>Add a player</button></li>' : ''}</ul>
      <div id="lvInvite" class="lv-invite">${inviteHTML()}</div></section>`;
  }

  /* ------------------------------------------------ inviting before the start */

  function inviteHTML() {
    const now = lobby.now();
    if (!now) {
      const text = inviting === 'failed' ? '<p class="hint" role="status">Inviting needs signal. You can still start.</p>' : '';
      return `<button type="button" class="btn" data-live-invite${inviting === 'wait' ? ' disabled' : ''}>${inviting === 'wait' ? 'Making a code…' : 'Invite players'}</button>${text}`;
    }
    return `<div class="jn-ticket"><div><span>Others can join before you start</span><b>${codeText(now.code)}</b></div><button type="button" class="btn" data-join="send" data-code="${now.code}">Send link</button></div>
      <div class="jn-links"><button type="button" class="link-btn" data-join="copy" data-code="${now.code}">Copy link</button><button type="button" class="link-btn" data-live-uninvite>Cancel invite</button></div>`;
  }

  const facts = () => ({ courseName: cleanName(s.venue?.name || '').slice(0, 80), ...lobbyPlayers(lobby.now()?.name || host.context().who.slice(0, 40), s.others, MOST) });

  /** While there is an invite, the page is kept on this phone, and those who wait see the course and the names. */
  function keepInvite() {
    const now = lobby.now();
    if (!now) return;
    if (s.venue) lobby.tell(facts());
    const { venue, isNew, tees, teeId, teeName, holes, first, extras, me, others, game } = s;
    host.keep({ invite: now, venue: venue && { id: venue.id, name: venue.name }, isNew, tees: JSON.parse(JSON.stringify(tees)), teeId, teeName, holes, first, extras, me, others, game });
  }

  async function invite() {
    if (inviting === 'wait' || lobby.now()) return;
    const c = host.context();
    const mine = s;
    if (facts().courseName.length < 2) return fail('Enter the course name.');
    inviting = 'wait';
    $('lvInvite').innerHTML = inviteHTML();
    const ok = await lobby.open(c.uid, c.who.slice(0, 40), facts());
    inviting = ok ? '' : 'failed';
    if (s !== mine) return lobby.close(); // started or signed out meanwhile
    if (ok) keepInvite();
    host.refresh();
  }

  /** The people who joined are names from now on. */
  function endInvite() {
    lobby.close();
    host.keep(null);
    s.others.forEach((x) => Object.assign(x, { guest: '', was: null }));
  }

  async function cancelInvite() {
    const joined = s.others.filter((x) => x.guest).map((x) => x.name);
    const ok = await confirmDialog({
      title: 'Cancel the invite?',
      message: `The link and code stop working.${joined.length ? ` ${listed(joined)} ${joined.length === 1 ? 'stays' : 'stay'} on your list, but only as a name.` : ''}`,
      confirmLabel: 'Cancel invite',
      cancelLabel: 'Leave it',
    });
    if (!ok || !lobby.now()) return;
    endInvite();
    host.refresh();
  }

  function peopleChanged() {
    const people = lobby.people();
    const friends = host.friends().filter((f) => f.status === 'friend').map((f) => f.uid);
    if (!people || !seatPeople(s.others, people, { most: MOST, friends, blank: () => ({ ...empty, name: '', teeId: '' }), text: handicapText })) return;
    keepGame();
    keepInvite();
    host.refresh();
    host.formatPicker.refresh();
    host.picker.refresh();
  }

  /** Takes a row off the list, and with it whoever joined as that player. */
  function drop(at) {
    const [x] = s.others.splice(at, 1);
    if (x?.guest) lobby.sendAway(x.guest);
    render();
  }

  /* ---------------------------------------------------------------- game */

  /** Everybody who will be on the card, in its order. A row without a name is nobody yet. */
  function seats() {
    const { who, mine } = host.context();
    if (!s.me.typed) Object.assign(s.me, { handicap: handicapText(mine.handicap), mode: mine.mode });
    s.me.name = who.slice(0, 40);
    return [s.me, ...s.others.filter((x) => x.name.trim())];
  }

  /** The shots a player's handicap gives on their own tees. The first seat is the owner's. */
  function shotsFor(x, place) {
    const { ratingSet, myRatings } = host.context();
    const tee = s.tees.find((t) => t.id === (x.teeId || s.teeId)) || s.tees.find((t) => t.id === s.teeId);
    return shotsOnTee(x, tee, { ratingSet, owner: !place, mine: (tee && ratingSet && myRatings.get(myRatingKey(s.venue.id, tee.id, ratingSet))) || null });
  }

  const nineIndex = () => s.holes === 9 && (card()?.pars.length === 9 || s.tees.find((t) => t.id === s.teeId)?.holes === 9);
  const theFormat = () => buildFormat(s.game, seats(), { holes: s.holes, nineIndex: nineIndex(), shotsFor });

  /** The game stays while it fits the players and holes; otherwise it is just scoring again, and the page says why. */
  function keepGame() {
    const at = { players: seats().length, holes: s.holes };
    if (!s.game) {
      if (s.gameNote && fits(s.dropped, at) === true) s.gameNote = ''; // no longer true
      return;
    }
    const ok = fits(s.game.type, at);
    if (ok !== true) {
      s.gameNote = `${formatOf(s.game.type).name} needs ${ok}.`;
      s.dropped = s.game.type;
      s.game = null;
    } else if (!mayPair(s.game.type, at.players)) s.game.pairs = false;
  }

  function gameNowHTML() {
    if (!s.game) return `<strong>Just score</strong>${s.gameNote ? `<small class="lv-missing" role="status">${esc(s.gameNote)}</small>` : ''}`;
    const list = seats();
    const format = theFormat();
    const missing = withoutShots(s.game, list, shotsFor);
    const side = (n) => listed(list.filter((_, p) => format?.sides[p] === n).map((x) => x.name.trim()));
    const own = ownPointsLine(s.game);
    const facts = [format?.sides ? `${side(0)} v ${side(1)}` : '', s.game.type === 'scramble' && !format?.sides ? 'One team against the course' : '', s.game.on ? `With handicap shots${s.game.type === 'scramble' ? ` for the team${format?.sides ? 's' : ''}` : ''}` : '', format?.wolfFirst ? 'The wolf tees off first' : '', own ? `Custom points: ${own}` : '', s.game.type === 'scramble' ? 'Not added to your rounds' : ''].filter(Boolean);
    return `<strong>${esc(formatOf(s.game.type).name)}</strong>${facts.map((x) => `<small>${esc(x)}</small>`).join('')}${missing.length ? `<small class="lv-missing">Shots missing for ${esc(listed(missing))}</small>` : ''}`;
  }
  const gameHTML = () => `<section class="lv-part"><h4>Game</h4><div class="gm-choice"><div id="lvGame">${gameNowHTML()}</div><button type="button" class="btn" data-live-game aria-label="Change the game">Change</button></div><button type="button" class="btn gm-points" id="lvPoints" data-live-points aria-haspopup="dialog"${hasPoints(s.game?.type) ? '' : ' hidden'}>Customise points</button></section>`;

  /** Only the words, so that the button being tapped at this moment is still there. */
  function paintGame() {
    keepGame();
    if ($('lvGame')) $('lvGame').innerHTML = gameNowHTML();
    if ($('lvPoints')) $('lvPoints').hidden = !hasPoints(s.game?.type);
    host.formatPicker.refresh();
  }

  function chooseGame() {
    for (const x of s.others) if (x.friend && !x.typed && !x.handicap) askHandicap(x); // perhaps there is signal now
    host.formatPicker.show({
      game: s.game,
      seats: seats(),
      holes: s.holes,
      shotsFor,
      done(game) {
        s.game = game;
        s.droppedAt = 0;
        s.gameNote = s.error = '';
        render();
        root.querySelector('[data-live-game]')?.focus({ preventScroll: true });
      },
    });
  }

  /** What each outcome of the game pays, without going through the window of the games. */
  function choosePoints() {
    const { game } = s;
    host.formatPicker.points({
      type: game.type,
      holes: s.holes,
      points: game.points,
      done(points) {
        if (s.game !== game) return; // it ended meanwhile: somebody joined, or left
        game.points = points;
        render();
        $('lvPoints')?.focus({ preventScroll: true });
      },
    });
  }

  /** Fills in a friend's handicap. It can come late or never, and gives way to anything typed since. */
  async function askHandicap(x) {
    const uid = x.friend;
    const got = await host.shared(uid, { force: true }).catch(() => null); // they may have shared it a moment ago
    if (!Number.isFinite(got?.handicap) || x.friend !== uid || x.typed || !s.others.includes(x)) return;
    Object.assign(x, { handicap: handicapText(got.handicap), mode: got.mode === 'overPar' ? 'overPar' : 'differential' });
    paintGame();
  }

  const extrasHTML = () =>
    `<section class="lv-part"><h4>What to record</h4><div class="rs-seg lv-wide" role="group" aria-label="What to record">${[[false, 'Score only'], [true, 'Score and stats']].map(([v, label]) => `<button type="button" class="${s.extras === v ? 'on' : ''}" aria-pressed="${s.extras === v}" data-live-extras="${v ? 1 : ''}">${label}</button>`).join('')}</div><p class="hint">Stats are putts, fairways and balls lost.</p></section>`;

  function render() {
    if (lobby.old()) endInvite();
    if (!document.activeElement?.dataset.liveName) keepGame(); // a name may be empty for a moment while it is changed
    const focus = document.activeElement?.id;
    const { ratingSet } = host.context();
    const ask = ratingSet
      ? ''
      : `<div class="rs-box rs-attn"><strong>Which rating table applies to you?</strong><div class="rs-choices inline">${['men', 'women'].map((v) => `<label class="rs-choice"><input type="radio" name="lvSet" value="${v}"> ${v === 'men' ? "Men's" : "Women's"}</label>`).join('')}</div></div>`;
    const install = isInstalled() ? '' : '<p class="hint">Best with Handi installed, so your phone keeps the round safe. See Install Handi in Settings.</p>';
    root.innerHTML = `<div class="flow live live-start"><header class="flow-head"><div class="flow-title"><h2>Score it live</h2><span class="hint">Works without signal</span></div>
        <button class="iconbtn" type="button" data-live-cancel aria-label="Close">×</button></header>
      <div class="flow-body">${ask}${s.venue ? courseHTML() + teesHTML() + holesHTML() + playersHTML() + gameHTML() + extrasHTML() + install : searchHTML()}
        ${s.error ? `<div class="rs-error" role="alert">${esc(s.error)}</div>` : ''}</div>
      ${s.venue ? '<footer class="flow-foot"><div class="flow-actions"><button type="button" class="btn primary" data-live-start>Start round</button></div></footer>' : ''}</div>`;
    showResults();
    keepInvite();
    if (focus && $(focus) && root.contains($(focus))) {
      $(focus).focus({ preventScroll: true });
      if ($(focus).type === 'text') $(focus).setSelectionRange(99, 99);
    }
  }

  /* ------------------------------------------------------------- changes */

  /** `had` are the tees that were kept with the page: a round has to start at once, also without signal. */
  async function pick(venue, teeId = '', had = []) {
    const known = cd.getTees(venue.id).length ? cd.getTees(venue.id) : had;
    Object.assign(s, { venue, isNew: false, teeId, tees: known, loading: !known.length, error: '' });
    host.refresh();
    const mine = s;
    try {
      const found = await cd.loadVenue(venue.id);
      const tees = await cd.loadTees(venue.id);
      if (s !== mine || s.venue !== venue) return;
      if (found) s.venue = found;
      s.tees = tees;
    } catch (error) {
      console.warn('could not load the tees', error); // no signal, and never opened here: they are typed in
    }
    if (s !== mine) return;
    s.loading = false;
    if (!s.tees.some((t) => t.id === s.teeId)) s.teeId = s.tees.length === 1 ? s.tees[0].id : '';
    if (s.tees.find((t) => t.id === s.teeId)?.holes === 9) s.holes = 9;
    host.refresh();
    host.formatPicker.refresh(); // it may be open already, with shots worked out without these tees
  }

  /** Adds a player who was picked, in the first empty place if there is one. */
  function put(player) {
    const blank = s.others.find((x) => !x.name.trim());
    const x = blank || { teeId: '' };
    Object.assign(x, empty, player);
    if (!blank) s.others.push(x);
    if (x.friend) askHandicap(x);
    render();
  }

  /** The window to choose players in (js/player-picker.js). */
  function choosePlayers() {
    const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
    host.picker.show({
      title: 'Add players',
      friendHelp: 'They get an invite in Handi when you start, and can add their score to their own rounds.',
      full: () => s.others.length >= MOST,
      count: () => `${s.others.length + 1} of ${MAX_PLAYERS} players`,
      friends: () => friendsFirst(host.friends(), host.playedWith()).map((f) => ({ ...f, on: s.others.some((x) => x.friend === f.uid) })),
      friend(uid) {
        const at = s.others.findIndex((x) => x.friend === uid);
        if (at < 0) return put({ name: host.friends().find((f) => f.uid === uid).name, friend: uid });
        drop(at);
      },
      names: () => {
        const taken = [host.context().who, ...s.others.map((x) => x.name), ...friendsFirst(host.friends(), []).map((f) => f.name)];
        return host.playedWith().filter((x) => !taken.some((y) => same(x, y))).slice(0, 8);
      },
      add: (name) => put({ name }),
    });
  }

  function fail(message) {
    s.error = message;
    render();
    root.querySelector('.rs-error')?.scrollIntoView({ block: 'nearest' });
  }

  function start() {
    const c = host.context();
    if (!c.ratingSet) return fail("Choose Men's or Women's ratings first.");
    const name = cleanName(s.venue.name);
    if (docId(name).length < 2) return fail('Enter the course name.');
    if (s.loading) return fail('Still loading the tees. Try again in a moment.');
    const picked = s.tees.find((t) => t.id === s.teeId);
    const typed = cleanName(s.teeName);
    if (!picked && !(typedTee() && docId(typed))) return fail(typedTee() ? 'Enter which tees you are playing.' : 'Choose which tees you are playing.');
    const tee = picked ? { teeId: picked.id, teeName: picked.name } : { teeId: docId(typed), teeName: typed };
    const others = s.others.filter((x) => x.name.trim()).map((x) => {
      const own = s.tees.find((t) => t.id === x.teeId);
      return { name: cleanName(x.name).slice(0, 24), ...(x.friend ? { friend: x.friend } : {}), ...(x.guest ? { guest: x.guest } : {}), ...(own ? { teeId: own.id, teeName: own.name } : tee) };
    });
    // a name left empty with this very tap can end the game: say so before the round starts
    const had = s.game || Date.now() - s.droppedAt < 1000;
    keepGame();
    if (had && !s.game) return fail(s.gameNote);
    const missing = withoutShots(s.game, seats(), shotsFor);
    if (missing.length) return fail(`Enter a handicap or the shots for ${listed(missing.map((x) => x.trim()))} under Game.`);
    // what everybody had at the start stays on the card
    const start_ = seats().map((x) => ({ handicap: readHandicap(x.handicap), mode: x.mode }));
    const format = theFormat();
    const invited = lobby.take();
    if (invited) host.keep(null);
    host.start({
      course: { id: s.isNew ? docId(name) : s.venue.id, name },
      libraryCard: card(),
      courseHoles: picked && picked.holes === 9 ? 9 : 18,
      holes: s.holes,
      first: s.first,
      extras: s.extras,
      players: [{ name: c.who.slice(0, 40), ...tee }, ...others].map((x, p) => ({ ...x, ...(start_[p].handicap === null ? {} : start_[p]) })),
      format,
      invited,
    });
  }

  /** Returns true when the tap was for this form. */
  function onClick(t) {
    let el;
    if ((el = t.closest('[data-pick-mine]'))) {
      const r = playedTees(host.context().rounds).find((x) => teeKey(x.courseId, x.teeId) === el.dataset.pickMine);
      if (r) pick(cd.getVenue(r.courseId) || { id: r.courseId, name: r.course }, r.teeId);
    } else if ((el = t.closest('[data-pick-venue]'))) {
      const row = search.state.results.find((v) => v.id === el.dataset.pickVenue);
      pick(cd.getVenue(el.dataset.pickVenue) || { id: el.dataset.pickVenue, name: row ? row.name : '' });
    } else if (t.closest('[data-new-venue]')) {
      Object.assign(s, { venue: { id: '', name: cleanName(search.state.query) }, isNew: true, tees: [], teeId: '', teeName: 'White', error: '' });
      render();
    } else if (t.closest('[data-live-course]')) {
      Object.assign(s, { venue: null, isNew: false, tees: [], teeId: '', loading: false, error: '' });
      render();
    } else if ((el = t.closest('[data-live-holes]'))) {
      s.holes = Number(el.dataset.liveHoles);
      s.first = Number(el.dataset.liveFirst);
      render();
    } else if ((el = t.closest('[data-live-extras]'))) {
      s.extras = Boolean(el.dataset.liveExtras);
      render();
    } else if (t.closest('[data-live-add]')) choosePlayers();
    else if (t.closest('[data-live-game]')) chooseGame();
    else if (t.closest('[data-live-points]')) choosePoints();
    else if ((el = t.closest('[data-live-drop]'))) {
      drop(Number(el.dataset.liveDrop));
    } else if (t.closest('[data-live-start]')) start();
    else if (t.closest('[data-live-invite]')) invite();
    else if (t.closest('[data-live-uninvite]')) cancelInvite();
    else if (t.closest('[data-live-cancel]')) {
      if (lobby.now()) showToast('Your invite stays open today', { ms: 4000 });
      host.cancel();
    }
    else return false;
    return true;
  }

  function onInput(t) {
    if (t.id === 'lvQuery') search.type(t.value);
    else if (t.id === 'lvCourse') s.venue.name = t.value;
    else if (t.id === 'lvTee') s.teeName = t.value;
    else if (t.name === 'lvTee') {
      s.teeId = t.value;
      render(); // the others play your tees until you choose
      root.querySelector('input[name=lvTee]:checked')?.focus({ preventScroll: true });
    }
    else if (t.name === 'lvSet') host.chooseRatingSet(t.value);
    else if (t.dataset.liveName) {
      s.others[Number(t.dataset.liveName)].name = t.value;
      t.previousElementSibling.textContent = initial(t.value);
    } else if (t.dataset.liveTee) {
      s.others[Number(t.dataset.liveTee)].teeId = t.value;
      render();
    }
  }

  return {
    render,
    onClick,
    onInput,
    /** A name is finished: the game may need another number of players now. */
    onChange(t) {
      if (!t.dataset.liveName) return;
      const had = s.game;
      paintGame();
      keepInvite();
      if (had && !s.game) s.droppedAt = Date.now();
    },
    /** Enter in a name puts the keyboard away. */
    onKey(evt) {
      if (evt.key === 'Enter' && evt.target.dataset.liveName) evt.target.blur();
    },
    /** Shows the page as it was left, with the invite that was open. */
    async resume(uid, kept) {
      if (!kept?.invite) return;
      const { invite: now, venue, ...rest } = kept;
      Object.assign(s, rest, { venue });
      lobby.resume(uid, now);
      if (now.date !== today()) {
        endInvite();
        s = fresh();
      } else if (venue && !s.isNew) await pick(venue, s.teeId, s.tees);
    },
    reset() {
      lobby.forget();
      inviting = '';
      s = fresh();
      search.reset();
    },
  };
}
