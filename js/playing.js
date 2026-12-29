// Friends who are playing now: what a summary holds, when it counts, and the words for it. Pure, no DOM and no Firebase
// (tests/playing.test.js). js/playing-share.js sends summaries, js/playing-now.js fetches them.
//
//   playing/{uid}               what friends see of a player's round in progress. One small document, made by the phone
//                               that scores: { group, courseName, holes, played, toPar, others, lastHoles, lastPars,
//                               lastStrokes, asOf }. It never has a name, an account or the id of the card: `group` is a
//                               random text that is the same for everybody on the card, so a phone can see that two of its
//                               own friends play together. Everybody else is only a number
//   users/{uid}/game/playing    the player's own note: { on, by?, round?, at? }. `on` is their switch (not there: not asked
//                               yet, so nothing is shared), `by` the scorer who may write the summary for them since `at`,
//                               and `round` the card's id, or the code of a round that has not started
//
// Names and courses come from other people, so all of them are escaped here.

import { totals, holeNumber, resultName } from './live.js?v=20261229-5';
import { teamScore } from './formats.js?v=20261229-5';
import { avatarColors, initial } from './profile.js?v=20261229-5';

const HOUR = 60 * 60 * 1000;
export const FRESH_MS = 3 * HOUR; // a summary that is older no longer counts. firestore.rules has it as well
export const QUIET_MS = HOUR; // not heard from for this long: there may be no signal
export const ROUND_MS = 10 * HOUR; // nothing is sent for a round that started longer ago
export const PERMIT_MS = 12 * HOUR; // how long a scorer may write for somebody. firestore.rules has it as well

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* ------------------------------------------------------- the scorer's side */

const LETTERS = 'abcdefghijklmnopqrstuvwxyz0123456789';
export const newGroup = () => [...crypto.getRandomValues(new Uint8Array(20))].map((v) => LETTERS[v % 36]).join('');

/**
 * The holes a player finished last, as indexes, oldest first. They may have started anywhere and missed a hole, so the last
 * one is where the longest stretch without scores begins, going round from 18 to 1.
 */
export function latestHoles(strokes, most = 3) {
  const n = strokes.length;
  const has = (i) => strokes[((i % n) + n) % n] !== null;
  const scored = strokes.filter((v) => v !== null).length;
  let last = n - 1;
  let longest = 0;
  for (let i = 0; i < n; i++) {
    if (!has(i) || has(i + 1)) continue;
    let gap = 1;
    while (gap < n && !has(i + gap + 1)) gap++;
    if (gap >= longest) [last, longest] = [i, gap];
  }
  const holes = [];
  for (let back = 0; holes.length < Math.min(most, scored); back++) if (has(last - back)) holes.unshift((last - back + n) % n);
  return holes;
}

/** What friends see of player `p`, without the time. In a scramble only how far the round is: the score is the team's, not theirs. */
export function summaryOf(card, p, group) {
  const { strokes } = card.players[p];
  const t = totals(card, p);
  const team = teamScore(card);
  const last = team ? [] : latestHoles(strokes);
  return {
    group, courseName: card.courseName, holes: card.holes, played: t.holes, toPar: team ? null : t.toPar, others: card.players.length - 1,
    lastHoles: last.map((i) => holeNumber(card, i)), lastPars: last.map((i) => card.pars[i]), lastStrokes: last.map((i) => strokes[i]),
  };
}

/** A round that was left open does not go on for ever. */
export const maySend = (card, now) => card.status === 'playing' && now - card.startedAt < ROUND_MS;

/* ------------------------------------------------------ the player's note */

const isCode = (round) => typeof round === 'string' && round.length === 8; // a card's id is longer

/**
 * What a player's own phone has to change in their note, or null. `entries` are the scorecards they joined, each with its
 * `card` (null while it loads): [{ id, ownerUid, code, player, joined, card }]. `own` is when the round they score
 * themselves started, on this phone or another, or 0. The round that started last counts. `waited` is the code they joined
 * with before the start: an invite with that code is a round they joined, even when they have not opened Handi since.
 * Returns { permit, end }: the scorer who may write for them, { by, round }, or null for nobody; with `end` what friends see
 * goes too. Whether they share at all is never changed here. Every device of the player must come to the same answer from
 * the same note and cards, or they would undo each other's for ever.
 */
export function noteChange(note, { entries, own = 0, waited = '', now }) {
  if (note?.on === false && note.by) return { permit: null, end: true }; // turned off while another device gave it
  if (note?.on !== true) return null;
  const waits = Boolean(note.by) && isCode(note.round); // for a round that has not started, so an older one does not count
  const since = (startedAt) => !waits || startedAt > (note.at ?? now);
  const agreed = (e) => e.joined || e.id === note.round || (Boolean(e.code) && (e.code === waited || e.code === note.round));
  const joined = entries
    .filter((e) => agreed(e) && e.player > 0 && e.card && maySend(e.card, now) && (e.code === note.round || since(e.card.startedAt)))
    .sort((a, b) => b.card.startedAt - a.card.startedAt)[0];
  if (own && now - own < ROUND_MS && since(own) && own >= (joined?.card.startedAt ?? 0)) return note.by ? { permit: null, end: false } : null;
  if (joined && joined.id !== note.round) return { permit: { by: joined.ownerUid, round: joined.id }, end: false };
  if (!note.by) return null;
  const entry = entries.find((e) => e.id === note.round);
  const over = !waits && (!entry || entry.card?.status === 'finished');
  return over || now - (note.at ?? now) > PERMIT_MS ? { permit: null, end: true } : null;
}

/* ------------------------------------------------------- the friend's side */

const whole = (v, low, high) => Number.isInteger(v) && v >= low && v <= high;
const listOf = (list, n, fits) => Array.isArray(list) && list.length === n && list.every(fits);

/** A summary as the pages use it: { uid, ...its fields, asOf: ms }, or null when it is not right or too old. */
export function readPlaying(uid, raw, now) {
  if (!raw) return null;
  const { group, courseName, holes, played, toPar, others, lastHoles, lastPars, lastStrokes } = raw;
  const asOf = typeof raw.asOf?.toMillis === 'function' ? raw.asOf.toMillis() : raw.asOf;
  if (!Number.isFinite(asOf) || now - asOf > FRESH_MS) return null;
  const right =
    typeof group === 'string' && typeof courseName === 'string' && [9, 18].includes(holes) && whole(played, 0, holes) && (toPar === null || whole(toPar, -90, 220)) &&
    whole(others, 0, 3) && Array.isArray(lastHoles) && lastHoles.length <= 3 && listOf(lastHoles, lastHoles.length, (v) => whole(v, 1, 18)) &&
    listOf(lastPars, lastHoles.length, (v) => v === null || whole(v, 3, 6)) && listOf(lastStrokes, lastHoles.length, (v) => whole(v, 1, 15));
  // the scorer's clock can be a little ahead
  return right ? { uid, group, courseName, holes, played, toPar, others, lastHoles, lastPars, lastStrokes, asOf: Math.min(asOf, now) } : null;
}

/** Who a friend plays with, as far as `me` may know: { you, friends: [{ uid, name }], rest }. `rows` has my own as well. */
export function company(row, rows, names, me) {
  const same = rows.filter((x) => x.uid !== row.uid && x.group === row.group && x.courseName === row.courseName);
  const you = same.some((x) => x.uid === me);
  const friends = same.filter((x) => x.uid !== me).map((x) => ({ uid: x.uid, name: names(x.uid) }));
  return { you, friends, rest: Math.max(0, row.others - friends.length - (you ? 1 : 0)) };
}

/** Not heard from for a while? */
export const isQuiet = (row, now) => now - row.asOf >= QUIET_MS;

/* --------------------------------------------------------------- the words */

export const scoreText = (toPar) => (toPar === null ? '–' : toPar === 0 ? 'Level' : toPar > 0 ? `+${toPar}` : `−${-toPar}`);
export const scoreSpoken = (toPar) => (toPar === null ? 'no score against par' : toPar === 0 ? 'level par' : `${Math.abs(toPar)} ${toPar > 0 ? 'over' : 'under'} par`);
export const progressText = ({ played, holes }) => (played ? `After ${played} of ${holes} holes` : 'Just started');

const list = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]);
const others = (n) => `${n} ${n === 1 ? 'other' : 'others'}`;
const playingWith = ({ you, friends, rest }, named) => {
  const parts = [...(you ? ['you'] : []), ...friends.map(named), ...(rest ? [others(rest)] : [])];
  return parts.length ? 'Playing with ' + list(parts) : 'Playing alone';
};
export const companyText = (c) => playingWith(c, (f) => f.name);

export function updatedText(ms, now) {
  const minutes = Math.floor(Math.max(0, now - ms) / 60000);
  if (!minutes) return 'just now';
  const [n, unit] = minutes < 60 ? [minutes, 'minute'] : [Math.floor(minutes / 60), 'hour'];
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`;
}

const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1);
/** "+5 after 12 of 18 holes" */
const inShort = (row) => (row.played ? `${row.toPar === null ? '' : scoreText(row.toPar) + ' '}after ${row.played} of ${row.holes} holes` : 'just started');
const spoken = (row, name, c, now) =>
  [name, row.courseName, row.played ? `${scoreSpoken(row.toPar)} ${lower(progressText(row))}` : 'just started', lower(companyText(c)), `updated ${updatedText(row.asOf, now)}`].join(', ');

/* -------------------------------------------------------------- the pieces */

const tone = (toPar) => (toPar === null || toPar === 0 ? '' : toPar < 0 ? ' under' : ' over');

/** One friend in the list, a button to their page. `c` is what company() says. */
export function rowHTML(row, name, c, now) {
  const [bg, fg] = avatarColors(row.uid);
  const quiet = isQuiet(row, now);
  return `<button type="button" class="pn-row" data-act="open-friend" data-id="${esc(row.uid)}" aria-label="${esc(spoken(row, name, c, now))}">
    <span class="pn-face"><span class="avatar lg" style="background:${bg};color:${fg}">${esc(initial(name))}</span><i class="pn-dot${quiet ? ' quiet' : ''}"></i></span>
    <span class="pn-main"><strong>${esc(name)}</strong><span class="pn-course">${esc(row.courseName)}</span><span>${progressText(row)}</span><span class="pn-with">${esc(companyText(c))}</span><small>Updated ${updatedText(row.asOf, now)}${quiet ? '. There may be no signal there.' : ''}</small></span>
    <b class="pn-score${tone(row.toPar)}">${scoreText(row.toPar)}</b><span class="chev">›</span></button>`;
}

/** The panel on a friend's page. The friends they play with lead to their pages. */
export function friendHTML(row, name, c, now) {
  const holes = row.lastHoles.map((hole, i) => {
    const result = resultName(row.lastStrokes[i], row.lastPars[i]);
    return `<li><span>Hole ${hole}</span><b>${row.lastStrokes[i]}</b><span>${result || '&nbsp;'}</span></li>`;
  });
  const quiet = isQuiet(row, now);
  return `<section class="lv-hero pn-hero" aria-labelledby="pnHeroTitle">
    <div class="pn-hero-top"><h2 id="pnHeroTitle"><i class="pn-dot${quiet ? ' quiet' : ''}" aria-hidden="true"></i>Playing now</h2><span>Updated ${updatedText(row.asOf, now)}</span></div>
    <h3>${esc(row.courseName)}</h3>
    <p class="pn-now"><b aria-hidden="true">${scoreText(row.toPar)}</b><span class="sr-only">${scoreSpoken(row.toPar)}, </span><span>${progressText(row)}</span></p>
    ${holes.length ? `<ol class="pn-holes" aria-label="Last holes">${holes.join('')}</ol>` : ''}
    <p class="pn-with">${playingWith(c, (f) => `<button type="button" data-act="open-friend" data-id="${esc(f.uid)}">${esc(f.name)}</button>`)}</p>
    ${quiet ? '<p class="pn-note">There may be no signal there.</p>' : ''}${row.others ? `<p class="pn-note">Only ${esc(name)}’s own score shows here.</p>` : ''}</section>`;
}

/** Home's line about friends who were heard from in the last hour, or ''. */
export function homeHTML(rows, names, now) {
  const heard = rows.filter((x) => !isQuiet(x, now)).sort((a, b) => b.asOf - a.asOf);
  if (!heard.length) return '';
  const [one, two] = heard;
  const more = heard.length - 1;
  const who = !two ? `${names(one.uid)} is playing` : more === 1 ? `${names(one.uid)} and ${names(two.uid)} are playing` : `${names(one.uid)} and ${more} other friends are playing`;
  return `<button type="button" class="panel pn-home" data-pn-open="${two ? '' : esc(one.uid)}"><i class="pn-dot" aria-hidden="true"></i><span><strong>${esc(who)}</strong>${two ? '' : `<span class="pn-short"><span>${esc(one.courseName)}</span><span> · ${inShort(one)}</span></span>`}</span><span class="chev" aria-hidden="true">›</span></button>`;
}

/** The player's own switch. `state` is { known, asked, on }, and `mine` what friends see of them now, or null. */
export function switchHTML({ known, asked, on }, mine) {
  return `<label class="toggle"><input type="checkbox" id="pnSwitch"${on || !known ? ' checked' : ''}${known ? '' : ' disabled'}><span><strong>Show friends when I am playing</strong>
    <div class="hint">They see the course, holes played, your score against par, your last three holes, and which of their own friends you are with. Somebody who scores for you sends it from their phone.${known && !asked ? ' Handi asks you before the first time.' : ''}</div></span></label>${mine ? `<p class="pn-mine"><i class="pn-dot" aria-hidden="true"></i><span>Friends see now: ${esc(mine.courseName)}, ${inShort(mine)}.</span></p>` : ''}`;
}
