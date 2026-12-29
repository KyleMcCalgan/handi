// Joining a scorecard. For its owner: the link and code, who has joined, and inviting friends. For everybody else:
// invites, the Join page (#join/<code>), the cards they joined and Add to my rounds. The decisions are in js/joining.js,
// and the pictures of a card in js/scorecard-image.js and js/game-image.js.
//
// `host` is what the app provides:
//   context()                 see courseContext() in js/app.js
//   chooseRatingSet(set), savedRound(id), status(), friends(), addFriend({ uid, name })
//   adding(id)                a new round is about to be saved;  added(round)  and now it is on its way
//   ownCards()                your own cards, or null while they load
//   openCard(id, history), openJoin(code, history), openStart(history), changed()
//   picker                    the window to choose a friend in, see js/player-picker.js
//   open(id), close(id)       a window of index.html
//   invited(uid, id)          a friend was just invited to a card of yours (js/notify-view.js)
//   waiting(ownerUid, code), notWaiting(code), removed(id, uid)   showing friends that you play (js/playing-share.js)
//
// Sharing is shown in three places, so it is drawn into any element with data-card-share="<card id>" and drawn again
// there when something changes. A round that has not started has only a code (js/lobby.js): whoever joins it waits on the
// Join page, and the scorer's phone invites them to the card when it starts. Buttons anywhere with data-join="<action>" are heard here.

import * as cd from './course-data.js?v=20261229-6';
import * as sc from './scorecards-firebase.js?v=20261229-6';
import * as jn from './joining.js?v=20261229-6';
import { cardPart } from './played.js?v=20261229-6';
import { pictureOf, drawPicture, captionFor, pictureName } from './scorecard-image.js?v=20261229-6';
import { gamePictureOf, drawGamePicture } from './game-image.js?v=20261229-6';
import { formatOf, teamScore } from './formats.js?v=20261229-6';
import { newCode } from './codes.js?v=20261229-6';
import { MAX_PLAYERS, handicapOf, playerRound, roundIdFor, saveKind } from './live.js?v=20261229-6';
import { describeError } from './firebase.js?v=20261229-6';
import { avatar } from './avatar.js?v=20261229-6';
import { showToast, confirmDialog, alertDialog } from './dialog.js?v=20261229-6';
import { savedText, askAgain } from './connection.js?v=20261229-6';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const day = (d) => String(d).split('-').reverse().join('/');
const RETRY = 2500;
const WAIT = 12000; // a request on a signal that never answers
const LET_IN = 4000; // how long the invite to a card that has just started may take
const KEEP_ON = 20000; // the same for opening a code: another tab that holds the connection can take a while to let go

// Is the code on a shared picture? The last choice, kept on this device.
const CODE_KEY = 'handi-share-code';
let codeOn = 'on'; // for a browser that stores nothing
const showsCode = () => { try { codeOn = localStorage.getItem(CODE_KEY) || codeOn; } catch { /* no localStorage */ } return codeOn !== 'off'; };
function setShowsCode(on) {
  codeOn = on ? 'on' : 'off';
  try { localStorage.setItem(CODE_KEY, codeOn); } catch { /* no localStorage */ }
}

const byTouch = () => Boolean(window.matchMedia?.('(pointer: coarse)').matches);

const within = (promise, ms = WAIT) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error('timed out'), { code: 'unavailable' })), ms))]);

export function createJoining(root, host) {
  let uid = '';
  let stops = [];
  let codes = []; // of your own cards
  let codesLoaded = false;
  let entries = null; // null until they load
  const joined = new Map(); // card id -> { stop, card, retry }: the cards of your entries
  let on = null; // { id, stop, retry, people, claims, failed }: who is on the card of yours that is open
  const asked = new Set(); // owners sent a friend request since the app opened
  const busy = new Set();
  let sharing = null; // what the Share window has: see openShare()
  let page = null; // the Join page: { code, state, found, player, error }, and before the start { lobby, as, look, stop }

  const who = () => host.context()?.who.slice(0, 40) || 'Golfer';
  const problem = (title) => (e) => {
    console.error(e);
    alertDialog(title, describeError(e));
  };

  /* ------------------------------------------------------ the cards you joined */

  function onEntries(list) {
    entries = list;
    for (const [id, x] of joined) if (!list.some((e) => e.id === id)) drop(id, x);
    list.forEach(follow);
    host.changed();
    const started = page?.state === 'waiting' && list.find((e) => e.code === page.code);
    if (started) return started.joined ? host.openCard(started.id, 'replace') : accept(started.id, 'replace');
    if (page?.state !== 'found') return;
    if (entryOf(page.found.cardId)?.joined && !busy.has('join')) host.openCard(page.found.cardId, 'replace');
    else renderPage();
  }

  function drop(id, x) {
    x.stop?.();
    clearTimeout(x.retry);
    joined.delete(id);
  }

  /**
   * Listens to the card of an entry. The server refuses until it has the entry itself, so an entry that is still on its
   * way is tried again when it arrives; meanwhile the phone's own copy shows, if there is one.
   */
  function follow(entry) {
    const { id } = entry;
    if (joined.get(id)?.stop) return;
    clearTimeout(joined.get(id)?.retry);
    const x = joined.get(id) || { card: null };
    joined.set(id, x);
    x.stop = sc.watchCard(
      id,
      (card, { gone }) => {
        if (joined.get(id) !== x) return;
        if (gone) return void sc.takeOff(id, { uid, player: entry.player }).catch((e) => console.warn('could not tidy up', e)); // its owner deleted it
        if (!card) return;
        x.card = card;
        host.changed();
      },
      (e) => {
        console.warn('could not read a scorecard', e);
        x.stop = null;
        clearTimeout(x.retry);
        x.retry = setTimeout(() => {
          const now = joined.get(id) === x && entries?.find((n) => n.id === id);
          if (now) follow(now);
        }, RETRY);
      },
    );
  }

  const entryOf = (id) => entries?.find((e) => e.id === id) || null;
  const invites = () => (entries || []).filter((e) => !e.joined);
  const canAdd = (entry, card) => entry.joined && card && jn.offerFor(card, entry.player) === 'add' && !host.savedRound(roundIdFor(entry.id));

  /* ------------------------------------------------------------- your own cards */

  const codesOf = (id) => codes.filter((c) => c.cardId === id);
  const ownCard = (id) => host.ownCards()?.find((c) => c.id === id) || null;

  /** Keeps listening to who is on one card: the last one whose list was shown. */
  function watch(id) {
    if (on?.id === id) return;
    unwatch();
    const mine = (on = { id, people: null, claims: null });
    const listen = () => {
      mine.stop = sc.watchPeople(
        id,
        (part) => {
          if (on !== mine) return;
          Object.assign(mine, part);
          paint();
        },
        () => {
          // the card itself may not have reached the server yet
          mine.stop?.();
          clearTimeout(mine.retry);
          if (on === mine) mine.retry = setTimeout(listen, RETRY);
        },
      );
    };
    listen();
  }
  function unwatch() {
    on?.stop?.();
    clearTimeout(on?.retry);
    on = null;
  }

  /** A new round: its code, and an invite for each friend. They wait on the phone while there is no signal. */
  function begun(id, card, friends, invited = null) {
    if (card.players.length < 2 && !invited) return;
    sc.setCode(uid, who(), id, card, invited?.code || newCode()).catch((e) => console.warn('could not make a code', e));
    friends.forEach(({ player, uid: friend, joined: waits }) => invite(id, card, player, friend, waits ? invited.code : ''));
    // last, because the server lets only somebody who waits there be invited without being a friend
    if (invited) sc.closeLobby(invited.code, [...new Set([...invited.uids, ...friends.filter((x) => x.joined).map((x) => x.uid)])]).catch((e) => console.warn('could not end the invite', e));
  }

  function invite(id, card, player, friend, code = '') {
    sc.inviteFriend(uid, who(), id, card, player, friend, code).catch(problem(`Could not invite ${card.players[player].name}`));
    if (!code) host.invited(friend, id); // with a code they are on the Join page already, waiting for this
    paint();
  }

  /** The window to invite somebody as one player on a card (js/player-picker.js). */
  function chooseFriend(id, player) {
    const card = ownCard(id);
    if (!card) return;
    const name = card.players[player].name;
    const place = (friend) => {
      if (on?.id !== id) return '';
      const claim = on.claims?.find((c) => c.uid === friend);
      return claim ? `Already on the card as ${card.players[claim.player]?.name}` : on.people?.some((p) => p.uid === friend) ? 'Already joined to look' : '';
    };
    host.picker.show({
      title: `Invite ${name}`,
      friendHelp: `Which friend is ${name}? They get an invite in Handi.`,
      once: true,
      full: () => false,
      friends: () => jn.friendsFirst(host.friends(), [name]).map((f) => ({ ...f, note: place(f.uid) })),
      friend(uid) {
        invite(id, card, player, uid);
        showToast(savedText('Invite sent', host.status()));
      },
      link: () => codeHTML(id),
    });
  }

  /* --------------------------------------------------------------- sharing */

  const stateNames = { joined: 'Joined', invited: 'Invited', '': 'Not joined' };

  function codeHTML(id) {
    const [mine] = codesOf(id);
    if (!mine) {
      return codesLoaded ? `<div class="jn-ticket off"><div><strong>The link is off</strong><span>Nobody new can join with it.</span></div><button type="button" class="btn" data-join="code-on" data-card="${esc(id)}">Turn on</button></div>` : '';
    }
    return `<div class="jn-ticket"><div><span>${mine.waiting ? 'Works once this phone has signal' : 'Join with this code or the link'}</span><b>${jn.codeText(mine.code)}</b></div><button type="button" class="btn" data-join="send" data-code="${mine.code}">Send link</button></div>
      <div class="jn-links"><button type="button" class="link-btn" data-join="copy" data-code="${mine.code}">Copy link</button><button type="button" class="link-btn" data-join="code-new" data-card="${esc(id)}">Change code</button><button type="button" class="link-btn" data-join="code-off" data-card="${esc(id)}">Turn off</button></div>`;
  }

  function sharingHTML(id) {
    const card = ownCard(id);
    if (!card) return '';
    const { people, claims } = on?.id === id ? on : {};
    const known = Boolean(people && claims);
    const { players, lookers } = jn.whoIsOn(card, claims || [], people || []);
    const remove = (x, name) => `<button type="button" class="lv-drop" data-join="remove" data-card="${esc(id)}" data-uid="${esc(x.uid)}" data-player="${x.player}" data-name="${esc(name)}" aria-label="Remove ${esc(name)} from this scorecard">×</button>`;
    const rows = players.map((x) => {
      const as = x.as && x.as.toLowerCase() !== x.name.toLowerCase() ? ` as ${esc(x.as)}` : '';
      const act = !known ? '' : x.state ? remove(x, x.as || x.name) : `<button type="button" class="jn-pill" data-join="pick" data-card="${esc(id)}" data-player="${x.player}">Invite</button>`;
      return `<li>${avatar(x.name, x.player)}<div class="jn-who"><strong>${esc(x.name)}</strong><span class="${x.state}">${known ? stateNames[x.state] + as : ''}</span></div>${act}</li>`;
    });
    const looking = lookers.map((x) => `<li>${avatar(x.name, 'x')}<div class="jn-who"><strong>${esc(x.name)}</strong><span>Joined to look. Did not play</span></div>${remove(x, x.name)}</li>`);
    const count = players.filter((x) => x.state === 'joined').length;
    return `<h3>Who can see this card ${known && players.length ? `<span>${count} of ${players.length} joined</span>` : ''}</h3>${codeHTML(id)}${rows.length || looking.length ? `<ul class="lv-group">${rows.join('')}${looking.join('')}</ul>` : ''}`;
  }

  /** On the first hole: the code by itself, for whoever is standing there. */
  function bannerHTML(id) {
    const [mine] = codesOf(id);
    return mine ? `<div class="jn-banner"><span>Others can join with <b>${jn.codeText(mine.code)}</b></span><button type="button" data-join="send" data-code="${mine.code}">Send link</button></div>` : '';
  }

  const inside = (id, kind) => (kind === 'banner' ? bannerHTML(id) : sharingHTML(id));
  function share(id, kind = 'full') {
    if (kind !== 'banner') watch(id);
    return `<div class="${kind === 'banner' ? '' : 'jn-share'}" data-card-share="${esc(id)}" data-kind="${kind}">${inside(id, kind)}</div>`;
  }
  function paint() {
    document.querySelectorAll('[data-card-share]').forEach((el) => (el.innerHTML = inside(el.dataset.cardShare, el.dataset.kind)));
    host.picker.refresh();
  }

  /* ------------------------------------------------- Home and Scorecards */

  function invitesHTML() {
    return invites()
      .map((e) => {
        const card = joined.get(e.id)?.card;
        const name = card?.players[e.player]?.name;
        const what = card?.status === 'finished' ? (teamScore(card) ? 'See the card' : 'See the card and add your score') : card ? 'Being played now' : '';
        return `<div class="panel stack live-home jn-invite"><div><h2>${esc(e.ownerName)} added you to a scorecard</h2><p>${[esc(e.courseName), day(e.date), name && `you are ${esc(name)}`, what].filter(Boolean).join(' · ')}</p><p class="hint">Your name, handicap and scores show to everybody on it.</p></div>
        <div class="live-home-actions"><button type="button" class="btn primary" data-join="accept" data-card="${esc(e.id)}">Join</button><button type="button" class="btn" data-join="decline" data-card="${esc(e.id)}">No thanks</button></div></div>`;
      })
      .join('');
  }

  function offersHTML() {
    return (entries || [])
      .filter((e) => !e.done && canAdd(e, joined.get(e.id)?.card))
      .slice(0, 3)
      .map((e) => {
        const { card } = joined.get(e.id);
        const { score, holes } = playerRound(e.id, card, e.player, { ratingSet: '' });
        return `<div class="panel stack live-home"><div><h2>Add your ${score} to your rounds?</h2><p>${esc(card.courseName)} · ${day(card.date)}${holes === 9 ? ' · 9 holes' : ''} · scored by ${esc(e.ownerName)}</p></div>
        <div class="live-home-actions"><button type="button" class="btn primary" data-join="add" data-card="${esc(e.id)}">Add to my rounds</button><button type="button" class="btn" data-scorecard="${esc(e.id)}">View scorecard</button><button type="button" class="link-btn" data-join="later" data-card="${esc(e.id)}">Not now</button></div></div>`;
      })
      .join('');
  }

  /** What a joined player can do on a card's own page. */
  function mineHTML(id) {
    const entry = entryOf(id);
    const card = joined.get(id)?.card;
    if (!entry || !card) return '';
    if (!entry.joined) return invitesHTML1(entry);
    const me = card.players[entry.player];
    const name = esc(entry.ownerName);
    const kind = me && entry.player ? jn.offerFor(card, entry.player) : 'none';
    const added = host.savedRound(roundIdFor(id));
    let text = '';
    if (!entry.player) text = 'You joined to look, so there is no score of yours to add.';
    else if (teamScore(card)) text = `You are ${esc(me.name)}. ${card.status === 'finished' ? '' : `Scores arrive every three holes while ${name} has signal. `}A scramble is a team score, so it is not added to your rounds.`;
    else if (added) text = `You are ${esc(me.name)}. Your score is in your rounds. If ${name} corrects the card, your round stays as it is.`;
    else if (kind === 'wait') text = `You are ${esc(me.name)}. Scores arrive every three holes while ${name} has signal. You can add yours when the round is finished.`;
    else if (kind === 'none') text = `You are ${esc(me.name)}. ${saveKind(card, entry.player) === 'none' ? 'Without a full nine or eighteen there is no round to add.' : 'A par is missing on the card, so your score cannot be added yet.'}`;
    else text = `You are ${esc(me.name)}. Only your own score is added.`;
    const needsSet = kind === 'add' && !added && !host.context().ratingSet;
    const ask = needsSet
      ? `<div class="rs-box rs-attn"><strong>Which rating table applies to you?</strong><div class="rs-choices inline">${['men', 'women'].map((v) => `<label class="rs-choice"><input type="radio" name="jnSet" value="${v}" data-join-set> ${v === 'men' ? "Men's" : "Women's"}</label>`).join('')}</div></div>`
      : '';
    const add = kind === 'add' && !added ? `<button type="button" class="btn primary" data-join="add" data-card="${esc(id)}"${needsSet || busy.has(id) ? ' disabled' : ''}>Add to my rounds</button>` : '';
    const stranger = !host.friends().some((f) => f.uid === entry.ownerUid);
    const friend = !stranger ? '' : asked.has(entry.ownerUid) ? '<span class="hint">Friend request sent</span>' : `<button type="button" class="btn" data-join="friend" data-card="${esc(id)}">Add ${name} as a friend</button>`;
    return `<section class="panel stack jn-mine"><p>${text}</p>${ask}${add || friend ? `<div class="live-home-actions">${add}${friend}</div>` : ''}</section>`;
  }
  const invitesHTML1 = (entry) => `<section class="panel stack jn-mine"><p>${esc(entry.ownerName)} added you to this scorecard as ${esc(joined.get(entry.id)?.card?.players[entry.player]?.name || 'a player')}.</p><div class="live-home-actions"><button type="button" class="btn primary" data-join="accept" data-card="${esc(entry.id)}">Join</button><button type="button" class="btn" data-join="decline" data-card="${esc(entry.id)}">No thanks</button></div></section>`;

  /* ----------------------------------------------------------- the actions */

  function accept(id, how = 'push') {
    const entry = entryOf(id);
    if (!entry) return;
    sc.acceptInvite(uid, who(), entry).catch(problem('Could not join the scorecard'));
    showToast(savedText('Scorecard joined', host.status()));
    host.openCard(id, how);
  }

  function decline(id) {
    const entry = entryOf(id);
    if (!entry) return;
    sc.takeOff(id, { uid, player: entry.player }).catch(problem('Could not remove the invite'));
    showToast(savedText('Invite removed', host.status()));
  }

  /** Takes a card you joined off your list. */
  async function leave(id) {
    const entry = entryOf(id);
    if (!entry) return;
    const ok = await confirmDialog({
      title: 'Remove this scorecard?',
      message: `It goes from your scorecards. ${entry.ownerName} keeps it, and a round you added stays in Rounds.`,
      confirmLabel: 'Remove scorecard',
      cancelLabel: 'Keep it',
      danger: true,
    });
    if (!ok) return;
    sc.takeOff(id, { uid, player: entry.player }).catch(problem('Could not remove the scorecard'));
    showToast(savedText('Scorecard removed', host.status()));
    host.openCard('', 'replace');
  }

  async function add(id) {
    const entry = entryOf(id);
    const card = joined.get(id)?.card;
    if (busy.has(id) || !entry || !canAdd(entry, card)) return;
    if (!host.context().ratingSet) return host.openCard(id); // which asks for it
    busy.add(id);
    try {
      const mine = uid;
      const course = (x) => cd.getVenue(x)?.id || x;
      const tees = card.players[entry.player];
      await within(cd.loadTees(card.courseId), 5000).catch((e) => console.warn('could not load the tees', e));
      const { rounds } = host.context();
      const same = rounds.find((r) => r.date === card.date && course(r.courseId) === course(card.courseId));
      if (same) {
        const ok = await confirmDialog({
          title: 'You already have a round here on this date',
          message: 'Add this one as well?',
          detail: `${day(same.date)} · ${same.course} · ${same.score}`,
          confirmLabel: 'Add it as well',
          cancelLabel: 'Do not add',
        });
        if (!ok) return;
      }
      const context = host.context();
      if (uid !== mine || !context) return;
      const round = playerRound(id, card, entry.player, { ratingSet: context.ratingSet, rating: cd.ratingOn(card.courseId, tees.teeId, context) });
      // for the badges. Who else is on the card is not known here; it is filled in later (js/played-keeper.js)
      round.played = cardPart(card, entry.player, null);
      host.adding(round.id);
      sc.addRound(uid, round).catch(problem('Could not add the round'));
      host.added(round);
      settle(id);
      showToast(savedText('Added to your rounds', host.status()), { ms: 4000 });
    } finally {
      busy.delete(id);
      host.changed();
    }
  }

  const settle = (id) => sc.settleOffer(uid, id).catch((e) => console.warn('could not note that the score was added', e));

  /* --------------------------------------------------------- the pictures */

  // A phone's share menu has the chat apps in it; on a computer a download is more use.
  const canShare = (files) => Boolean(byTouch() && navigator.share && navigator.canShare?.({ files }));
  const shareButton = (id) => `<button type="button" class="btn share-btn" data-join="picture" data-card="${esc(id)}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>Share</button>`;

  /**
   * Draws every picture there could be before the window opens: a phone only opens its share menu straight after a tap, so
   * they have to be ready by then. Everybody on a card can share it, and only its owner has a code to put on it.
   */
  async function openShare(id) {
    const own = ownCard(id);
    const card = own || (entryOf(id)?.joined && joined.get(id)?.card);
    if (!card || busy.has('picture')) return;
    busy.add('picture');
    const from = uid;
    try {
      const code = (own && codesOf(id)[0]?.code) || '';
      const game = gamePictureOf(card);
      const name = pictureName(card);
      const site = jn.siteText(window.location);
      const [plain, coded, played] = await Promise.all([drawPicture(pictureOf(card, '', site)), code && drawPicture(pictureOf(card, code, site)), game && drawGamePicture(game)]);
      if (uid !== from) return;
      clearPictures();
      const ready = (blob, as) => blob && { file: new File([blob], as, { type: 'image/png' }), url: URL.createObjectURL(blob) };
      sharing = {
        card, code, own: Boolean(own), name: formatOf(card.format?.type)?.name || '',
        plain: ready(plain, name), coded: ready(coded, name), game: ready(played, name.replace(/\.png$/, `-${card.format?.type}.png`)),
        withCard: true, withGame: Boolean(game), big: '',
      };
      document.getElementById('pictureBody').innerHTML = shareHTML();
      paintShare();
      host.open('pictureOverlay');
    } catch (e) {
      problem('Could not make the picture')(e);
    } finally {
      busy.delete('picture');
    }
  }
  function clearPictures() {
    for (const x of [sharing?.plain, sharing?.coded, sharing?.game]) if (x) URL.revokeObjectURL(x.url);
    sharing = null;
  }

  const codeShows = () => Boolean(sharing.code) && showsCode();
  const shownPictures = () => {
    const { withCard, withGame, plain, coded, game, name } = sharing;
    return [withCard && { ...(codeShows() ? coded : plain), key: 'card', title: 'Scorecard' }, withGame && { ...game, key: 'game', title: `${name} scorecard` }].filter(Boolean);
  };

  function shareHTML() {
    const { own, code, game, name } = sharing;
    const option = (key, title, on, able = true) => `<label class="toggle"><input type="checkbox" data-share="${key}"${on ? ' checked' : ''}${able ? '' : ' disabled'}><span><strong>${esc(title)}</strong><small data-share-note="${key}"></small></span></label>`;
    return `<div class="share-shots"></div>
      <div class="share-options">${option('card', 'Scorecard', true)}${name ? option('game', `${name} scorecard`, Boolean(game), Boolean(game)) : ''}${own ? option('code', 'Show the join code', codeShows(), Boolean(code)) : ''}</div>
      <button type="button" class="btn primary share-go"></button>
      <button type="button" class="btn share-back" data-join="picture-back">Back to the options</button>`;
  }

  /** The pictures and texts after a choice. The boxes themselves stay, and so does the focus. */
  function paintShare() {
    const body = document.getElementById('pictureBody');
    const list = shownPictures();
    const { big, code, card } = sharing;
    const share = canShare(list.map((x) => x.file));
    body.classList.toggle('big', Boolean(big));
    body.querySelector('.share-shots').innerHTML = big
      ? list.filter((x) => x.key === big).map((x) => `<img src="${x.url}" alt="${esc(x.title)} of ${esc(card.courseName)}, ${day(card.date)}">`).join('')
      : list.map((x) => `<button type="button" data-join="picture-big" data-player="${x.key}" aria-label="See the ${esc(x.title)} larger"><img src="${x.url}" alt=""></button>`).join('') || '<p>Choose at least one picture</p>';
    const says = {
      card: 'Every hole and the totals',
      game: sharing.game ? 'The game, hole by hole' : 'Ready once the first hole counts',
      code: !code ? 'The link is off. Turn it on at the bottom of the scorecard' : !codeShows() ? 'No code on the picture, and no link in the message' : sharing.withCard ? 'On the scorecard picture, with the link in the message' : 'With the link in the message',
    };
    body.querySelectorAll('[data-share-note]').forEach((el) => (el.textContent = says[el.dataset.shareNote]));
    const go = body.querySelector('.share-go');
    go.dataset.join = share ? 'picture-share' : 'picture-save';
    go.textContent = `${share ? 'Share' : 'Download'} ${list.length > 1 ? `${list.length} pictures` : 'picture'}`;
    go.disabled = !list.length;
  }
  function chooseShare(key, on) {
    if (key === 'code') setShowsCode(on);
    else sharing[key === 'card' ? 'withCard' : 'withGame'] = on;
    paintShare();
  }
  function enlarge(key) {
    const before = sharing.big;
    sharing.big = key;
    paintShare();
    document.querySelector(key ? '#pictureBody .share-back' : `#pictureBody [data-player="${before}"]`)?.focus({ preventScroll: true });
  }
  const caption = () => captionFor(sharing.card, codeShows() && jn.joinLink(window.location, sharing.code));

  async function sharePictures() {
    try {
      await navigator.share({ files: shownPictures().map((x) => x.file), text: caption() });
      host.close('pictureOverlay');
    } catch (e) {
      if (e.name === 'AbortError') return; // closed without choosing an app
      console.warn('could not share the pictures', e);
      savePictures();
    }
  }
  async function savePictures() {
    const list = shownPictures();
    const said = caption();
    for (const { url, file } of list) {
      const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
      document.body.append(a);
      a.click();
      a.remove();
    }
    const copied = await navigator.clipboard?.writeText(said).then(() => true, () => false);
    const what = list.length > 1 ? 'Pictures' : 'Picture';
    showToast(copied ? `${what} downloaded and the text copied` : `${what} downloaded`, { ms: 4000 });
  }

  async function send(code) {
    const url = jn.joinLink(window.location, code);
    if (!byTouch() || !navigator.share) return copy(code);
    try {
      await navigator.share({ title: 'Handi scorecard', text: 'Join my scorecard on Handi to follow the scores and add yours to your rounds.', url });
    } catch (e) {
      if (e.name !== 'AbortError') copy(code);
    }
  }
  async function copy(code) {
    const url = jn.joinLink(window.location, code);
    try {
      await navigator.clipboard.writeText(url);
      showToast('Link copied');
    } catch {
      alertDialog('The link', url);
    }
  }

  async function changeCode(id, next) {
    const card = ownCard(id);
    if (!card) return;
    const old = codesOf(id).map((c) => c.code);
    if (old.length) {
      const ok = await confirmDialog({
        title: next ? 'Change the code?' : 'Turn off the link?',
        message: `The ${next ? 'old ' : ''}link and code stop working. People who have joined stay.`,
        confirmLabel: next ? 'Change code' : 'Turn off',
        cancelLabel: 'Leave it',
      });
      if (!ok) return;
    }
    sc.setCode(uid, who(), id, card, next ? newCode() : '', old).catch(problem('Could not change the link'));
  }

  async function removePerson({ card: id, uid: person, player, name }) {
    const ok = await confirmDialog({
      title: `Remove ${name}?`,
      message: `They can no longer open this scorecard. The scores stay on it.${codesOf(id).length ? ' If they have the code they can join again, unless you change it.' : ''}`,
      confirmLabel: 'Remove',
      cancelLabel: 'Keep them',
      danger: true,
    });
    if (!ok) return;
    sc.takeOff(id, { uid: person, player: Number(player) }).catch(problem(`Could not remove ${name}`));
    host.removed(id, person);
  }

  async function addFriend(id) {
    const entry = entryOf(id);
    if (!entry || busy.has('friend')) return;
    busy.add('friend');
    try {
      await host.addFriend({ uid: entry.ownerUid, name: entry.ownerName });
      asked.add(entry.ownerUid);
      showToast(`Friend request sent to ${entry.ownerName}`);
    } catch (e) {
      problem('Could not send the request')(e);
    } finally {
      busy.delete('friend');
      host.changed();
    }
  }

  document.addEventListener('click', (evt) => {
    const el = evt.target.closest('[data-join]');
    if (!el || !uid) return;
    const { join: action, card: id, code, player } = el.dataset;
    if (action === 'accept') accept(id);
    else if (action === 'decline') decline(id);
    else if (action === 'add') add(id);
    else if (action === 'later') settle(id);
    else if (action === 'leave') leave(id);
    else if (action === 'friend') addFriend(id);
    else if (action === 'send') send(code);
    else if (action === 'copy') copy(code);
    else if (action === 'picture') openShare(id);
    else if (action === 'picture-share') sharePictures();
    else if (action === 'picture-save') savePictures();
    else if (action === 'picture-big') enlarge(player);
    else if (action === 'picture-back') enlarge('');
    else if (action === 'code-on' || action === 'code-new') changeCode(id, true);
    else if (action === 'code-off') changeCode(id, false);
    else if (action === 'remove') removePerson(el.dataset);
    else if (action === 'pick') chooseFriend(id, Number(player));
    else if (action === 'open') enter();
    else if (action === 'go') joinNow();
    else if (action === 'retry') look(page.code);
    else if (action === 'wait') waitNow();
    else if (action === 'unwait') waitNoMore();
  });
  document.addEventListener('change', (evt) => {
    if (evt.target.dataset.share && sharing) chooseShare(evt.target.dataset.share, evt.target.checked);
    else if ('joinSet' in evt.target.dataset) host.chooseRatingSet(evt.target.value);
    else if (evt.target.name === 'jnPlayer') {
      if (page.state === 'lobby') {
        const { value } = evt.target;
        Object.assign(page, { look: value === 'look', as: value.startsWith('as:') ? value.slice(3) : '' });
      } else page.player = Number(evt.target.value);
      page.error = '';
      renderPage();
      root.querySelector('input[name=jnPlayer]:checked')?.focus({ preventScroll: true });
    }
  });
  document.addEventListener('keydown', (evt) => {
    if (evt.key === 'Enter' && evt.target.id === 'jnCode') enter();
  });

  /* --------------------------------------------------------- the Join page */

  /** The code box, on the Scorecards page and on this one. */
  const boxHTML = (value = '') => `<div class="jn-enter"><label for="jnCode">Got a code?</label><div><input id="jnCode" class="field" maxlength="200" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="ABCD 2345" value="${esc(value)}"><button type="button" class="btn" data-join="open">Join</button></div><div class="rs-error" id="jnCodeError" role="alert" hidden></div></div>`;

  function enter() {
    const code = jn.readCode(document.getElementById('jnCode').value);
    const box = document.getElementById('jnCodeError');
    box.hidden = Boolean(code);
    box.textContent = code ? '' : 'A code is 8 letters and numbers.';
    if (!code) return;
    document.getElementById('jnCode').value = '';
    host.openJoin(code);
  }

  /** Finds out what a code opens. `waited` is how you joined before the start, when that is over now. */
  async function look(code, waited = null) {
    const mine = turnTo({ code, state: 'loading', found: null, player: null, error: '' });
    renderPage();
    const until = Date.now() + KEEP_ON;
    try {
      const found = await askAgain(() => within(sc.openCode(code), until - Date.now()), () => page === mine, { keepOn: () => navigator.onLine !== false && Date.now() < until });
      const lobby = found ? null : await within(sc.openLobby(code, uid));
      if (page !== mine) return;
      const invited = found && entryOf(found.cardId);
      if (lobby?.ownerUid === uid) return host.openStart('replace');
      if (lobby) return sitDown(mine, lobby);
      if (!found) {
        mine.state = waited ? 'ended' : 'missing';
        if (waited) host.notWaiting(code);
      }
      else if (invited && !invited.joined && invited.code === code) return accept(found.cardId, 'replace');
      else if (waited?.look) return await letIn(mine, found);
      else if (found.ownerUid === uid || entryOf(found.cardId)?.joined) return host.openCard(found.cardId, 'replace');
      else Object.assign(mine, { state: 'found', found, player: entryOf(found.cardId)?.player ?? null });
    } catch (e) {
      console.warn('could not open the code', e);
      if (page !== mine) return;
      mine.state = e.code === 'unavailable' ? 'offline' : 'failed';
    }
    renderPage();
  }

  /* ---- before the start */

  /** Another page of its own; what the last one listened to stops. */
  function turnTo(next) {
    page?.stop?.();
    return (page = next);
  }

  /** The round has not started: choose who you are, or wait when you did. */
  function sitDown(mine, { mine: me, ...lobby }) {
    if (lobby.date < new Date().toLocaleDateString('en-CA')) mine.state = 'ended';
    else {
      Object.assign(mine, { lobby, state: me ? 'waiting' : 'lobby', ...(me || jn.likelyPlace(who(), lobby)) });
      if (me && !me.look) host.waiting(lobby.ownerUid, mine.code);
      mine.stop = sc.watchLobby(mine.code, uid, (part) => heard(mine, part), (e) => console.warn('could not follow the invite', e));
    }
    renderPage();
  }

  function heard(mine, part) {
    if (page !== mine) return;
    if (part.lobby) mine.lobby = part.lobby;
    if (part.mine) mine.away = false;
    if (part.lobby === null) {
      // started or cancelled. The invite to the card can arrive a moment later, and is heard in onEntries
      mine.over = true;
      const waited = mine.state === 'waiting' ? { look: mine.look } : null;
      if (waited) sc.stopWaiting(uid, mine.code).catch((e) => console.warn('could not tidy up', e));
      setTimeout(() => page === mine && look(mine.code, waited), waited && !waited.look ? LET_IN : 0);
    } else if (part.mine === null && mine.state === 'waiting') {
      // taken off by the scorer, unless this is the round starting
      mine.away = true;
      setTimeout(() => {
        if (page !== mine || mine.over || !mine.away || busy.has('join')) return;
        host.notWaiting(mine.code);
        Object.assign(mine, { state: 'lobby', ...jn.likelyPlace(who(), mine.lobby), error: `${mine.lobby.ownerName} took you off the list.` });
        renderPage();
      }, 1500);
    }
    // a choice being made stays, unless it is gone
    if (mine.state === 'lobby' && ((mine.as && !mine.lobby.open.includes(mine.as)) || (!mine.as && !mine.look && !mine.lobby.room))) Object.assign(mine, jn.likelyPlace(who(), mine.lobby));
    if (!mine.over) renderPage();
  }

  async function waitNow() {
    const mine = page;
    if (busy.has('join')) return;
    busy.add('join');
    mine.error = '';
    renderPage();
    const { as, look: looks } = mine;
    const me = { name: who(), as, look: looks, ...(looks ? {} : handicapOf(host.context().mine)) };
    const sending = sc.waitFor(uid, mine.code, me);
    try {
      await within(sending);
      if (!looks) host.waiting(mine.lobby.ownerUid, mine.code);
      if (page === mine) mine.state = 'waiting';
    } catch (e) {
      console.warn('could not join', e);
      sending.catch(() => {});
      sc.stopWaiting(uid, mine.code).catch(() => {}); // it may still arrive
      mine.error = e.code === 'unavailable' ? 'Joining needs signal. Try again when you have some.' : 'That did not work. Try again.';
    } finally {
      busy.delete('join');
      if (page) renderPage();
    }
  }

  function waitNoMore() {
    const mine = page;
    sc.stopWaiting(uid, mine.code).catch(problem('Could not leave'));
    host.notWaiting(mine.code);
    Object.assign(mine, { state: 'lobby', ...jn.likelyPlace(who(), mine.lobby) });
    renderPage();
  }

  /** The round started for somebody who only wants to look. */
  async function letIn(mine, found) {
    await within(sc.joinWithCode(uid, who(), found, 0));
    if (page === mine) host.openCard(found.cardId, 'replace');
  }

  const tile = (value, on, name, small, face) => `<label class="lv-tee jn-tile"><input type="radio" name="jnPlayer" value="${esc(value)}"${on ? ' checked' : ''}>${face}<span><strong>${esc(name)}</strong>${small ? `<small>${small}</small>` : ''}</span></label>`;
  const hero = ({ ownerName, courseName, date }, title) => `<section class="lv-hero lv-course"><div><span>${title || `${esc(ownerName)}'s scorecard`}</span><h3>${esc(courseName)}</h3><span>${day(date)}</span></div></section>`;

  function lobbyHTML({ lobby, as, look: looks, error, state }) {
    const top = hero(lobby, `${esc(lobby.ownerName)}'s round`);
    if (state === 'waiting') {
      const list = lobby.players.map((name, p) => `<li>${avatar(name, p)}<strong>${esc(name)}</strong></li>`).join('');
      return `<div class="jn-page">${top}<section class="lv-part"><h4>Players <span>${lobby.players.length} of ${MAX_PLAYERS}</span></h4><ul class="lv-group">${list}</ul></section>
        <p class="jn-held" role="status">${looks ? 'You joined to look. ' : ''}Waiting for ${esc(lobby.ownerName)} to start. The scorecard opens by itself.</p><button type="button" class="link-btn" data-join="unwait">Leave</button></div>`;
    }
    const { mine } = host.context();
    const has = !looks && Number.isFinite(mine.handicap);
    const tiles = [
      ...lobby.open.map((name) => tile('as:' + name, !looks && as === name, name, '', avatar(name, lobby.players.indexOf(name)))),
      lobby.room ? tile('new', !looks && !as, who(), 'Add me to the list', avatar(who(), lobby.players.length)) : '',
      tile('look', looks, 'I am not playing', 'Just show me the card', avatar('–', 'x')),
    ];
    return `<div class="jn-page">${top}<section class="lv-part"><h4>Which player are you?</h4>${lobby.room || lobby.open.length ? '' : '<p class="hint">Every place is taken.</p>'}<div class="jn-tiles">${tiles.join('')}</div></section>
      ${has ? `<p class="jn-held">Your handicap (${mine.handicap.toFixed(1)}) goes on the card.</p>` : ''}
      <p class="hint">${looks ? 'Your name shows to whoever scores the round.' : `Your name, ${has ? 'handicap' : 'any handicap entered for you'} and scores show to everybody on the card, including people who are not your friends. Your notes never do.`}</p>
      ${error ? `<div class="rs-error" role="alert">${esc(error)}</div>` : ''}<button type="button" class="btn primary jn-go" data-join="wait"${busy.has('join') ? ' disabled' : ''}>${busy.has('join') ? 'Joining…' : 'Join round'}</button></div>`;
  }

  /* ---- once it has started */

  async function joinNow() {
    const mine = page;
    const { found, player } = mine;
    if (busy.has('join')) return;
    const invited = entryOf(found.cardId);
    if (invited?.joined) return host.openCard(found.cardId, 'replace');
    if (invited) return accept(found.cardId);
    if (player === null) {
      mine.error = 'Choose which player you are.';
      return renderPage();
    }
    busy.add('join');
    renderPage();
    try {
      await within(sc.joinWithCode(uid, who(), found, player));
      if (page !== mine) return;
      showToast('Scorecard joined');
      host.openCard(found.cardId, 'replace');
    } catch (e) {
      console.warn('could not join', e);
      if (page !== mine) return;
      if (e.code === 'unavailable') {
        // it is on this phone, and goes up by itself
        showToast('Your place is sent when the signal is back', { ms: 5000 });
        return host.openCard(found.cardId, 'replace');
      }
      await look(mine.code); // somebody else took that player, or the code was changed
      if (page?.state === 'found') page.error = 'That did not work. Somebody else may have just taken that player.';
    } finally {
      busy.delete('join');
      if (page) renderPage();
    }
  }

  function renderPage() {
    if (!page) return;
    const { state, found, player, error, code } = page;
    if (state === 'lobby' || state === 'waiting') return void (root.innerHTML = lobbyHTML(page));
    const message = (title, text, extra = '') => `<div class="panel stack welcome"><h2>${title}</h2><p>${text}</p>${extra}</div>`;
    if (state === 'enter') root.innerHTML = `<div class="panel stack">${boxHTML()}<p class="hint">Whoever scores the round finds the code on the scorecard, or under Invite players before the start.</p></div>`;
    else if (state === 'loading') root.innerHTML = '<div class="panel stack"><p class="hint">Opening the scorecard…</p></div>';
    else if (state === 'missing') root.innerHTML = message('That code does not open a scorecard', 'It may have been changed or turned off, or the phone keeping the score has had no signal yet.', boxHTML(jn.codeText(code)));
    else if (state === 'ended') root.innerHTML = message('This round did not start', 'Whoever set it up can send you a new code.', boxHTML());
    else if (state === 'offline' || state === 'failed') {
      const again = '<button type="button" class="btn primary" data-join="retry">Try again</button>';
      root.innerHTML = state === 'offline' ? message('Joining needs signal', 'Try again when you have some.', again) : message('Could not open the scorecard', 'Close other Handi tabs and try again.', again);
    }
    else {
      const invited = entryOf(found.cardId);
      const free = jn.freePlayers(found.players, found.taken);
      const choose = invited
        ? `<p class="jn-held">${esc(found.ownerName)} added you as <strong>${esc(found.players[invited.player])}</strong>.</p>`
        : `<section class="lv-part"><h4>Which player are you?</h4>${free.length ? '' : '<p class="hint">Every player on this card has been taken.</p>'}<div class="jn-tiles">${free.map((x) => tile(x.player, player === x.player, x.name, '', avatar(x.name, x.player))).join('')}${tile(0, player === 0, 'I did not play', 'Just show me the card', avatar('–', 'x'))}</div></section>`;
      root.innerHTML = `<div class="jn-page">${hero(found)}${choose}
        <p class="hint">Your name and scores show to everybody on the card, including people who are not your friends. So do the handicap and shots the scorer entered for you. Your notes never do.</p>
        ${error ? `<div class="rs-error" role="alert">${esc(error)}</div>` : ''}<button type="button" class="btn primary jn-go" data-join="go"${busy.has('join') ? ' disabled' : ''}>${busy.has('join') ? 'Joining…' : 'Join scorecard'}</button></div>`;
    }
  }

  /* ---------------------------------------------------------- for the app */

  return {
    start(user) {
      uid = user;
      const failed = (what, done) => (e) => {
        console.error('could not load ' + what, e);
        done();
        host.changed();
      };
      stops = [
        sc.watchEntries(uid, onEntries, failed('your scorecards', () => (entries ||= []))),
        sc.watchCodes(uid, (list) => { codes = list; codesLoaded = true; paint(); }, failed('your codes', () => {})),
      ];
    },
    stop() {
      stops.forEach((stop) => stop());
      stops = [];
      for (const [id, x] of joined) drop(id, x);
      unwatch();
      clearPictures();
      host.close('pictureOverlay');
      document.getElementById('pictureBody').innerHTML = '';
      uid = '';
      codes = [];
      codesLoaded = false;
      turnTo(null);
      entries = null;
      asked.clear();
      busy.clear();
      root.innerHTML = '';
    },
    begun,
    share,
    /** The places on a card of yours that an account holds, when its list is being watched, else null. */
    claimed: (id) => (on?.id === id && on.claims ? on.claims.map((c) => c.player) : null),
    paint,
    boxHTML,
    invitesHTML,
    homeHTML: () => invitesHTML() + offersHTML(),
    mineHTML,
    waiting: () => invites().length,
    /** Every scorecard you were invited to or joined, with its `card` (null until it has loaded). Null while they load. */
    entries: () => entries && entries.map((e) => ({ ...e, card: joined.get(e.id)?.card || null })),
    /** The cards you joined (not the invites), each with its `entry`. Null while they load. */
    cards: () => entries && entries.filter((e) => e.joined && joined.get(e.id)?.card).map((entry) => ({ ...joined.get(entry.id).card, entry })),
    /** The button that opens the Share window, for the top of a scorecard. */
    shareButton,
    /** An invite or a card that is still loading, for its own page. */
    card(id) {
      const entry = entryOf(id);
      return entry && { entry, card: joined.get(id)?.card || null };
    },
    /** Shows the Join page. */
    show(code = '') {
      const clean = jn.readCode(code);
      if (clean) look(clean);
      else {
        turnTo({ code: '', state: 'enter' });
        renderPage();
        if (code) enterFailed();
      }
    },
    hide: () => turnTo(null),
  };

  function enterFailed() {
    const box = document.getElementById('jnCodeError');
    box.hidden = false;
    box.textContent = 'That link does not look right. A code is 8 letters and numbers.';
  }
}
