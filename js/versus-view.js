// Head to head: you against the friends you play with. The Head to head tab of Analysis shows everybody, and a friend's
// own page shows that friend. The sums are in js/versus.js, and who is who on a card comes from js/versus-claims.js.
//
// `host` is what the app provides:
//   cards()     your own scorecards and those you joined (they have an `entry`), newest first, or null while they load
//   friends()   the friends list of js/social.js
//   status()    of the connection: 'online' | 'offline' | 'syncing'
//   changed()   something it learned changes what is on screen: draw again
//   openFriend(uid), openCard(id), esc, dateShort
// Buttons have an id, by which js/friends.js and draw() below give the focus back after a redraw.

import { versusAll, toAsk, mostOften, standouts } from './versus.js?v=20261229-6';
import { createClaims } from './versus-claims.js?v=20261229-6';
import { claimsOn } from './versus-firebase.js?v=20261229-6';
import { readKept, keep } from './live-store.js?v=20261229-6';
import { avatar } from './friends-list.js?v=20261229-6';

const LATEST = 5; // rounds listed on a friend's page
const $ = (id) => document.getElementById(id);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
/** 'Won 3, lost 1, level 1' */
const tallyText = ({ won, lost, level }, word = 'level') => `Won ${won}, lost ${lost}${level ? `, ${word} ${level}` : ''}`;
const strokesText = (n) => `${n.toFixed(1)} ${n.toFixed(1) === '1.0' ? 'stroke' : 'strokes'}`;
const byText = (diff) => (diff ? `${diff < 0 ? 'Won' : 'Lost'} by ${Math.abs(diff)}` : 'Level');
/** 'On average 2.4 strokes better', with 'over nine holes' while there are only nines. */
const averageText = ({ diff, holes }) =>
  `On average ${Math.abs(diff) < 0.05 ? 'level' : `${strokesText(Math.abs(diff))} ${diff < 0 ? 'better' : 'worse'}`}${holes === 9 ? ' over nine holes' : ''}`;
const bar = (t) => `<div class="vs-bar" aria-hidden="true">${['won', 'level', 'lost'].map((k) => (t[k] ? `<span class="vs-${k}" style="flex-grow:${t[k]}"></span>` : '')).join('')}</div>`;

export function createVersus(host) {
  const e = host.esc;
  let uid = '';
  let drawnFriend = null; // { uid, html } of the panel drawn last on a friend's page

  const tabOpen = () => Boolean($('analysis')?.classList.contains('active') && $('versus') && !$('versus').hidden);
  const friendOpen = () => Boolean($('friends')?.classList.contains('active') && document.querySelector('#friendsPage [data-vs-panel]'));

  const claims = createClaims({
    ask: claimsOn,
    load: readKept,
    save: keep,
    status: host.status,
    open: () => tabOpen() || friendOpen(),
    changed: () => update(),
  });

  /** Everything there is to show: { all, loading, unknown, waiting }, or null while the cards load. */
  function gather() {
    const cards = host.cards();
    if (!cards) return null;
    const list = cards.map(toAsk).filter(Boolean);
    claims.look(list);
    const waiting = list.filter((c) => claims.of(c.id) && c.open.some((p) => !claims.of(c.id)[p])).length;
    return { all: versusAll(cards, uid, claims.of), ...claims.state(list), waiting };
  }

  const unknownText = ({ loading, unknown }) =>
    loading ? 'Looking up who was on your scorecards…' : unknown ? `Handi could not look up who was on ${plural(unknown, 'scorecard')}, so there may be more. It tries again when you have signal.` : '';

  /* ------------------------------------------------------- a friend's page */

  const row = (label, main, tally, notes) =>
    `<div class="vs-row"><h3>${label}</h3><div><b>${main}</b>${tally ? bar(tally) : ''}${notes.filter(Boolean).map((n) => `<p class="hint">${n}</p>`).join('')}</div></div>`;

  function strokesRow({ strokes: s }, latest) {
    if (!s.rounds) return row('Strokes', 'Nothing to compare yet', null, ['It takes a full nine or 18 from both of you.']);
    if (s.rounds === 1) {
      const m = latest.find((x) => x.strokes).strokes;
      return row('Strokes', byText(m.diff), null, [`${m.mine} against ${m.theirs} over ${partText(m) || '18 holes'}, in the one round to compare`]);
    }
    const { average: a, best, run } = s;
    return row('Strokes', tallyText(s), s, [
      `${averageText(a)}${a.rounds < s.rounds ? ` (${plural(a.rounds, 'round')} of ${a.holes} holes)` : ''}`,
      [best ? `Biggest win: by ${-best.strokes.diff}, ${e(host.dateShort(best.date))}` : '', run.rounds > 1 ? `${{ won: 'Won', lost: 'Lost', level: 'Level in' }[run.result]} the last ${run.rounds}` : ''].filter(Boolean).join(' · '),
    ]);
  }

  /** Which holes a score is over, or '' for 18. */
  const partText = (s) => (s.part ? `the ${s.part} nine` : s.holes === 9 ? 'nine holes' : '');

  function meetingHTML(m) {
    const game = m.game ? `${m.game.name}${m.game.together ? ', as partners' : ''}: ${m.game.text}` : m.team ? 'Scramble, on one team' : '';
    const notes = [host.dateShort(m.date), m.strokes ? partText(m.strokes) : '', game].filter(Boolean).join(' · ');
    const score = m.strokes
      ? `<span class="vs-score"><b>${m.strokes.mine} v ${m.strokes.theirs}</b><small class="vs-tag ${m.strokes.diff < 0 ? 'won' : m.strokes.diff ? 'lost' : 'level'}">${byText(m.strokes.diff)}</small></span>`
      : `<span class="vs-score"><small class="vs-tag level">${m.team ? 'Team score' : 'Not complete'}</small></span>`;
    return `<li><button type="button" id="vsCard-${e(m.id)}" data-vs-card="${e(m.id)}"><span class="vs-what"><strong>${e(m.course || 'Unknown course')}</strong><small class="hint">${e(notes)}</small></span>${score}<span class="chev" aria-hidden="true">›</span></button></li>`;
  }

  function friendHTML(who) {
    const html = uid ? friendPanel(who) : '';
    drawnFriend = { uid: who, html };
    return html;
  }

  function friendPanel(who) {
    const name = host.friends().find((f) => f.uid === who)?.name || 'your friend';
    const line = (text) => `<p class="hint vs-none" data-vs-panel>${text}</p>`;
    const found = gather();
    if (!found) return line('Head to head: loading your scorecards…');
    const met = found.all.get(who);
    if (!met) return line(unknownText(found) || `Head to head: no finished scorecard yet with both you and ${e(name)} on it.`);
    const { meetings, record } = met;
    const { holes: h, games: g, together, net } = record;
    const types = g.types.length > 1 ? g.types.map((x) => `${x.name}: ${tallyText(x, 'halved').toLowerCase()}`).join(' · ') : g.rounds ? g.types[0].name : '';
    const rows = [
      strokesRow(record, meetings),
      net.rounds ? row('With shots', net.rounds === 1 ? { won: 'Won', lost: 'Lost', level: 'Level' }[Object.keys(net).find((k) => k !== 'rounds' && net[k])] : tallyText(net), null, [`Less the handicap shots of the game, ${plural(net.rounds, 'round')} of 18`]) : '',
      h.rounds ? row('Holes', tallyText(h, 'halved'), h, [`Lower score on the hole, over ${plural(h.rounds, 'round')}`]) : '',
      g.rounds ? row('Games', tallyText(g, 'halved'), null, [types]) : '',
      together.rounds ? row('As partners', tallyText(together, 'halved'), null, [plural(together.rounds, 'game')]) : '',
    ];
    const more = unknownText(found);
    return `<section class="panel friend-section vs-panel" data-vs-panel><div class="panel-head"><div><div class="panel-title"><h2>You and ${e(name)}</h2><button class="info-trigger" id="vsInfo" type="button" data-help="versus" aria-expanded="false" aria-label="About head to head">i</button></div><p>${plural(meetings.length, 'round')} together</p></div></div>
      <div class="vs-rows">${rows.join('')}</div>
      <h3 class="vs-list-head">${meetings.length > LATEST ? `The last ${LATEST} rounds` : plural(meetings.length, 'Round').replace(/^\d+ /, '')}</h3><ul class="vs-list">${meetings.slice(0, LATEST).map(meetingHTML).join('')}</ul>${more ? `<p class="hint">${more}</p>` : ''}</section>`;
  }

  /* --------------------------------------------------------------- the tab */

  function playerHTML({ uid: who, name, record }) {
    const { strokes: s, games: g, together } = record;
    const lines = [
      s.rounds > 1 ? `${tallyText(s)} on strokes · ${averageText(s.average).toLowerCase()}` : s.rounds ? `${byText(s.average.diff)} on strokes${record.rounds > 1 ? ', in one round' : ''}` : 'No full nine or 18 to compare yet',
      g.rounds ? `${tallyText(g, 'halved')} in games` : '',
      together.rounds ? `${plural(together.rounds, 'game')} as partners` : '',
    ];
    return `<li><button type="button" id="vsFriend-${e(who)}" class="friend-card vs-friend" data-vs-friend="${e(who)}">${avatar(who, name, 'lg')}<span class="vs-what"><strong>${e(name)}</strong><small class="hint">${plural(record.rounds, 'round')} together, last ${e(host.dateShort(record.last))}</small>${s.rounds > 1 ? bar(s) : ''}${lines.filter(Boolean).map((x) => `<span>${x}</span>`).join('')}</span><span class="chev" aria-hidden="true">›</span></button></li>`;
  }

  function standoutsHTML(list) {
    const { most, toughest, best } = standouts(list);
    const box = (x, label, text) => (x ? `<div class="statbox"><div class="n">${e(x.name)}</div><div class="l">${label}</div><div class="l sub">${text(x.record)}</div></div>` : '');
    const strokes = (r) => `${tallyText(r.strokes)} on strokes, over ${plural(r.strokes.rounds, 'round')}`;
    const boxes = box(most, 'you play with most', (r) => `${plural(r.rounds, 'round')} together`) + box(best, 'your best record', strokes) + box(toughest, 'your toughest opponent', strokes);
    return boxes ? `<div class="hf-facts vs-facts">${boxes}</div>` : '';
  }

  function tabParts() {
    const found = gather();
    if (!found) return { main: '<p class="hint">Loading your scorecards…</p>' };
    const friends = new Map(host.friends().filter((f) => f.status === 'friend').map((f) => [f.uid, f.name]));
    const list = mostOften([...found.all].filter(([who]) => friends.has(who)).map(([who, x]) => ({ uid: who, name: friends.get(who) || 'A friend', record: x.record })));
    const unknown = unknownText(found);
    const waiting = found.waiting ? `${found.waiting === 1 ? 'On one scorecard somebody has' : `On ${found.waiting} scorecards somebody has`} no account linked to their name, so what they scored there does not count here. A friend can still join a finished card, with the code that whoever scored it can share from Scorecards.` : '';
    const notes = [unknown, waiting].filter(Boolean).map((x) => `<p class="hint">${x}</p>`).join('');
    if (!list.length) {
      if (found.loading) return { main: notes };
      return { intro: `<h2>No rounds with friends yet</h2><p>Score a round live with a friend on the card. Once it is finished, and your friend has joined it with their own account, you see here how you do against each other.</p>${notes}` };
    }
    return { main: `${standoutsHTML(list)}<ul class="vs-friends">${list.map(playerHTML).join('')}</ul>${notes}` };
  }

  /** Draws the tab into #versus, if it says something else than what is there. Only called while the tab is open. */
  function render() {
    if (!uid) return;
    const { intro = '', main = '' } = tabParts();
    const focused = document.activeElement?.id;
    let redrawn = false;
    for (const [box, html] of [[$('versusIntro'), intro], [$('versusBody'), main]]) {
      if (box.vsHTML === html) continue;
      box.innerHTML = box.vsHTML = html;
      redrawn = true;
    }
    $('versusIntro').hidden = !intro;
    $('versusMain').hidden = !main;
    if (redrawn && focused?.startsWith('vs')) $(focused)?.focus({ preventScroll: true });
  }

  /** The cards, the friends or what is known of them changed. Called often, and mostly nothing of this is on screen. */
  function update() {
    if (!uid) return;
    if (tabOpen()) render();
    else if (friendOpen() && drawnFriend) {
      const { uid: who, html } = drawnFriend;
      if (friendHTML(who) !== html) host.changed();
    }
  }

  document.addEventListener('click', (evt) => {
    const el = evt.target.closest('[data-vs-card], [data-vs-friend]');
    if (!el) return;
    if (el.dataset.vsCard) host.openCard(el.dataset.vsCard);
    else host.openFriend(el.dataset.vsFriend);
  });

  return {
    start(user) {
      uid = user;
      claims.start(user);
    },
    /** Signed out: nothing of this account stays on the page. */
    stop() {
      uid = '';
      drawnFriend = null;
      claims.stop();
      for (const id of ['versusIntro', 'versusBody']) if ($(id)) $(id).innerHTML = $(id).vsHTML = '';
    },
    update,
    render,
    /** The panel on a friend's page, as HTML, or one line while there is nothing to compare. */
    friendHTML,
  };
}
