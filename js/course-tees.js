// The Tees and Scorecard tabs of a course's page, and the page of one tee set (js/course-page.js puts them on screen).
//
// A tee set's page shows one rating table at a time, men's or women's: its value, the form to change it, what other
// golfers said about it, and what it used to be. A player can keep their own values for themselves, share a value when
// none exists, and confirm or flag a shared one. Official users (admins and course adders) can also replace a shared
// value and approve AI found ones; the old value is kept in history.
//
// `host`: context(), fire(promise, what), toast(text). `page`: root, redraw() draws the page again.

import * as cd from './course-data.js?v=20261225-12';
import { confirmDialog } from './dialog.js?v=20261225-12';
import { scoreRecord } from './stats.js?v=20261225-12';
import {
  RATING_SETS, SET_LABEL, RATING_ERROR, validProfile, validPar, blockFor, effectiveRating, describeBlock, tallyChecks, sourceLabel,
  allowedSources, isOfficialRole, myRatingKey, courseHandicap, shotsText, cardFor, canEditCard,
} from './courses.js?v=20261225-12';
import { scorecardTable, scorecardFields, readScorecard } from './scorecard.js?v=20261225-12';
import { esc, tag, formError, teeFields, teeNameChanged, readTee, localTee } from './course-forms.js?v=20261225-12';

export function createCourseTees(host, page) {
  const ui = { set: '', adding: false, cardEdit: false };
  const details = new Map(); // "venue__tee" -> { loading, failed, checks, history }

  const ctx = () => host.context();
  const mySet = () => ctx().ratingSet || 'men';
  const shownSet = () => ui.set || mySet();
  const keyOf = (venueId, teeId) => `${venueId}__${teeId}`;
  const ownRating = (v, t, set) => ctx().myRatings.get(myRatingKey(v.id, t.id, set)) || null;

  /* ------------------------------------------------------------ Tees tab */

  /** What the ratings mean for the player right now. */
  function ratingsNote(c) {
    if (!c.ratingSet) return 'Choose your rating table to see the ratings that apply to you. <button type="button" class="link-btn" data-go-settings>Open Settings</button>';
    if (!c.ratingMode) return 'Ratings are not used while you are in Over par mode.';
    if (!Number.isFinite(c.handicap)) return '';
    return '“You get” is your course handicap. <button class="info-trigger" type="button" data-help="courseHandicap" aria-expanded="false" aria-label="About course handicap">i</button>';
  }

  /** One rating table of a tee set: its values, where they come from and (on the player's own table) their shots. */
  function setLine(v, t, set) {
    const c = ctx();
    const eff = effectiveRating(t, set, ownRating(v, t, set));
    const label = `<span class="set-name">${SET_LABEL[set]}</span>`;
    if (!eff) return `<span class="tee-set">${label}<span class="hint">no rating yet</span></span>`;
    const shots = set === mySet() && t.holes === 18 ? courseHandicap(c.handicap, eff.rating, eff.slope, eff.par) : null;
    return `<span class="tee-set${set === mySet() ? ' lead' : ''}">${label}<span><b>${eff.rating} / ${eff.slope}</b>${eff.par ? ` · par ${eff.par}` : ''}</span>${eff.custom ? '<span class="tag mine">Your values</span>' : tag(eff.source)}${shots === null ? '' : `<span class="shots">${esc(shotsText(shots))}</span>`}</span>`;
  }

  function teesTab(v) {
    const c = ctx();
    const tees = cd.getTees(v.id);
    const sets = [mySet(), ...RATING_SETS.filter((s) => s !== mySet())];
    const waiting = tees.some((t) => RATING_SETS.some((s) => t[s]?.source === 'ai')) || (v.source === 'ai' && c.role === 'admin');
    const note = ratingsNote(c);
    const rows = tees
      .map((t) => `<button type="button" class="cl-row" data-open-tee="${esc(t.id)}"><span class="cl-main"><strong>${esc(t.name)}</strong>${t.holes === 9 ? ' <span class="hint">9 holes</span>' : ''}<span class="tee-sets">${sets.map((s) => setLine(v, t, s)).join('')}</span></span><span class="cl-go" aria-hidden="true">›</span></button>`)
      .join('');
    return `${waiting && isOfficialRole(c.role) ? '<div class="mode-note">Some values here were found by an AI and have not been reviewed. Check each tee set, or <button type="button" class="link-btn" data-approve-venue>Approve all as official</button></div>' : ''}
      <div class="panel cl-panel">
        ${note ? `<div class="hint lib-set">${note}</div>` : ''}
        ${rows ? `<div class="cl-list">${rows}</div>` : '<div class="empty">No tee sets added yet.</div>'}
        ${ui.adding ? teeForm(c) : '<button type="button" class="btn cl-add" data-add-tee>＋ Add a tee set</button>'}
      </div>`;
  }

  const teeForm = (c) => `<form class="tee-edit" data-tee-form novalidate>${teeFields(c)}
      <div class="row-actions left"><button type="submit" class="btn primary">Add tee set</button><button type="button" class="btn" data-cancel-add>Cancel</button></div>
      <div class="set-msg error" data-edit-error role="alert"></div></form>`;

  function addTee(form, v) {
    const c = ctx();
    const r = readTee(form, c);
    if (r.error) return formError(form, r.error);
    if (cd.getTees(v.id).some((t) => t.id === r.tee.id)) return formError(form, `“${r.tee.name}” tees already exist for this course.`);
    host.fire(cd.addTee(c.uid, c.who, v.id, r.tee), 'add the tee set');
    cd.cacheTee(v.id, localTee(r.tee, c));
    ui.adding = false;
    host.toast(`${r.tee.name} tees added`);
    page.redraw();
  }

  async function approveAll(v) {
    const c = ctx();
    if (!(await confirmDialog({
      title: `Approve the AI-found ratings for ${v.name}?`,
      message: 'They become Handi official. The AI-found values stay in the history.',
      confirmLabel: 'Approve',
    }))) return;
    try {
      const n = await cd.approveVenue(c.uid, c.who, v.id, { retagVenue: c.role === 'admin' });
      details.clear();
      host.toast(n ? `${n} ${n === 1 ? 'rating' : 'ratings'} approved` : 'Nothing to approve');
    } catch (e) {
      console.error(e);
      host.toast('Could not approve those ratings.');
    }
    page.redraw();
  }

  /* ------------------------------------------------------- one tee set */

  function teePage(v, t) {
    const c = ctx();
    const set = shownSet();
    const block = blockFor(t, set);
    const own = ownRating(v, t, set);
    const eff = effectiveRating(t, set, own);
    const rec = scoreRecord(c.rounds.filter((r) => r.teeId === t.id && (cd.getVenue(r.courseId)?.id || r.courseId) === v.id));
    const shots = set === mySet() && t.holes === 18 && eff ? courseHandicap(c.handicap, eff.rating, eff.slope, eff.par) : null;
    ensureDetails(v.id, t.id);
    return `<section class="panel co-head">
        <h2 class="rd-course">${esc(t.name)} tees</h2>
        <div class="hint">${t.holes} holes</div>
        ${rec ? `<div class="hint tee-record">Your qualifying rounds: ${rec.times} · average ${rec.average.toFixed(1)} · best ${rec.best}</div>` : ''}
        <div class="seg tee-pick" role="group" aria-label="Rating table">${RATING_SETS.map((s) => `<button type="button" class="${s === set ? 'on' : ''}" data-set="${s}" aria-pressed="${s === set}">${SET_LABEL[s]}</button>`).join('')}</div>
        ${eff
          ? `<div class="tee-now"><b>${eff.rating} / ${eff.slope}</b><span>${eff.par ? `par ${eff.par}` : ''}</span>${eff.custom ? '<span class="tag mine">Your values</span>' : tag(eff.source)}${shots === null ? '' : `<span class="shots">${esc(shotsText(shots))}</span>`}</div>${eff.custom ? `<div class="hint">${block ? `Shared: ${block.rating} / ${block.slope}` : 'None shared yet'}</div>` : ''}`
          : '<div class="hint">No rating yet.</div>'}
      </section>
      <section class="panel"><div class="panel-head"><h2>Change the values</h2></div>${editor(c, t, set, block, own, eff)}</section>
      <div data-tee-details>${detailPanels(v, t)}</div>`;
  }

  function editor(c, t, set, block, own, eff) {
    const official = isOfficialRole(c.role);
    const canShare = !block || official;
    const about = !block
      ? `No shared value yet. If you share one, it is tagged ${sourceLabel(official ? 'official' : 'community')} and added by you; an official course adder can replace it later.`
      : !official
        ? `A shared value already exists (${describeBlock(block, c.uid)}). Your values apply only to you; confirm or flag the shared one below.`
        : `Replacing changes ${describeBlock(block, c.uid)} for everyone. The old value is kept in history.${block.source === 'ai' ? ' This value was found by an AI and has not been reviewed; check it, then approve it or correct it.' : ''}`;
    return `<form class="tee-form" data-edit-form data-tee="${esc(t.id)}" data-table="${set}" novalidate>
      <div class="tee-nums">
        <div class="formfield"><label for="edPar">Par</label><input id="edPar" type="number" inputmode="numeric" min="27" max="80" step="1" value="${esc(eff?.par ?? block?.par ?? '')}"></div>
        <div class="formfield"><label for="edRating">Rating</label><input id="edRating" type="number" inputmode="decimal" min="50" max="90" step="0.1" value="${esc(eff ? eff.rating : '')}"></div>
        <div class="formfield"><label for="edSlope">Slope</label><input id="edSlope" type="number" inputmode="numeric" min="55" max="155" step="1" value="${esc(eff ? eff.slope : '')}"></div>
      </div>
      ${official ? '<div class="formfield"><label for="edSource">Tag the shared value as</label><select id="edSource"><option value="official">Handi official</option><option value="community">Community</option></select></div>' : ''}
      <div class="set-msg error" data-edit-error role="alert"></div>
      <div class="tee-actions">
        <button type="button" class="btn${canShare ? '' : ' primary'}" data-save-mine>Save for me only</button>
        ${canShare ? `<button type="button" class="btn primary" data-save-shared>${block ? 'Replace shared value' : 'Share with everyone'}</button>` : ''}
        ${block && block.source === 'ai' && official ? '<button type="button" class="btn" data-approve-block>Approve as official</button>' : ''}
        ${own ? '<button type="button" class="btn" data-use-shared>Use shared value</button>' : ''}
      </div>
      <div class="hint">${esc(about)}</div></form>`;
  }

  /** What golfers said about the shared value, and what it used to be, for the table on screen. */
  function detailPanels(v, t) {
    const c = ctx();
    const set = shownSet();
    const block = blockFor(t, set);
    const d = details.get(keyOf(v.id, t.id));
    let html = '';
    if (block) {
      let answers = '<div class="hint">Loading…</div>';
      if (d?.failed) answers = '<div class="hint">Could not load what other golfers said. <button type="button" class="link-btn" data-retry-details>Try again</button></div>';
      else if (d && !d.loading) {
        const { confirms, flags } = tallyChecks(d.checks, set, block);
        const mine = d.checks.find((x) => x.uid === c.uid && x.set === set && Number(x.rating) === block.rating && Number(x.slope) === block.slope);
        answers = `<div class="hint">Confirmed by ${confirms} ${confirms === 1 ? 'golfer' : 'golfers'}${flags ? ` · flagged by ${flags}` : ''}</div>
          <div class="tee-actions">${
            mine
              ? `<button type="button" class="btn" data-withdraw>Withdraw my ${mine.kind === 'flag' ? 'flag' : 'confirmation'}</button>`
              : '<button type="button" class="btn" data-check="confirm">This is right</button><button type="button" class="btn" data-check="flag">This looks wrong</button>'
          }</div>`;
      }
      html += `<section class="panel tee-details"><div class="panel-head"><h2>Is the shared value right?</h2></div>
        <div>${block.rating} / ${block.slope}${block.par ? ' · par ' + block.par : ''}</div>
        <div class="hint">${esc(describeBlock(block, c.uid))}${block.sourceUrl ? ` · <a href="${esc(block.sourceUrl)}" target="_blank" rel="noopener noreferrer">source</a>` : ''}</div>${answers}</section>`;
    }
    const past = (d?.history || []).filter((h) => h.set === set);
    if (past.length) {
      html += `<section class="panel tee-history"><div class="panel-head"><h2>History</h2></div>${past
        .map((h) => {
          const when = h.replacedAt?.toMillis ? new Date(h.replacedAt.toMillis()).toISOString().slice(0, 10) : '';
          return `<div class="hint">${h.rating} / ${h.slope} (${esc(sourceLabel(h.source))}${h.addedByName ? ', added by ' + esc(h.addedByName) : ''}), replaced by ${esc(h.replacedByName || 'an official user')} ${esc(when)}</div>`;
        })
        .join('')}</section>`;
    }
    return html;
  }

  /** Redraws only the panels under the form, so what is being typed stays. */
  function drawDetails(venueId, teeId) {
    const at = page.current();
    const box = page.root.querySelector('[data-tee-details]');
    if (box && at.venue?.id === venueId && at.tee?.id === teeId) box.innerHTML = detailPanels(at.venue, at.tee);
  }

  async function ensureDetails(venueId, teeId) {
    const key = keyOf(venueId, teeId);
    if (details.has(key)) return;
    const mine = { loading: true, checks: [], history: [] };
    details.set(key, mine);
    let found;
    try {
      const [checks, history] = await Promise.all([cd.loadChecks(venueId, teeId), cd.loadHistory(venueId, teeId).catch(() => [])]);
      found = { checks, history };
    } catch (error) {
      console.warn('could not load details', error);
      found = { failed: true, checks: [], history: [] };
    }
    if (details.get(key) !== mine) return; // the value was replaced meanwhile, or the player signed out
    details.set(key, found);
    drawDetails(venueId, teeId);
  }

  /* ---------------------------------------------------- saving a rating */

  async function offerApply(venueId, teeId, set, values, source) {
    const c = ctx();
    const changed = c.rounds.filter((r) => (cd.getVenue(r.courseId)?.id || r.courseId) === venueId && r.teeId === teeId && r.ratingSet === set && r.holes !== 9 && (r.rating !== values.rating || r.slope !== values.slope));
    if (!changed.length) return;
    const ok = await confirmDialog({
      title: `Apply these values to ${changed.length === 1 ? 'one earlier round' : `${changed.length} earlier rounds`}?`,
      message: 'This updates their differentials. New rounds use the new values either way.',
      confirmLabel: 'Update rounds',
      cancelLabel: 'Leave them',
    });
    if (ok) host.fire(cd.updateRoundSnapshots(c.uid, changed.map((r) => ({ id: r.id, rating: values.rating, slope: values.slope, ratingSource: source }))), 'update your earlier rounds');
  }

  function readValues(form, { needPar }) {
    const par = Number(form.querySelector('#edPar').value);
    const rating = Number(form.querySelector('#edRating').value);
    const slope = Number(form.querySelector('#edSlope').value);
    if (!form.querySelector('#edRating').value || !validProfile(rating, slope)) return { error: RATING_ERROR };
    if (needPar && !validPar(par)) return { error: 'Enter the par for these tees (27 to 80).' };
    return { values: { par, rating, slope } };
  }

  function saveMine(form, v) {
    const c = ctx();
    const { tee, table: set } = form.dataset;
    const r = readValues(form, { needPar: false });
    if (r.error) return formError(form, r.error);
    const block = blockFor(cd.getTee(v.id, tee), set);
    const same = block && block.rating === r.values.rating && block.slope === r.values.slope;
    host.fire(same ? cd.clearMyRating(c.uid, v.id, tee, set) : cd.saveMyRating(c.uid, v.id, tee, set, r.values), 'save your values');
    host.toast(same ? 'Those match the shared values, so you are using the shared ones' : 'Saved for you only');
    offerApply(v.id, tee, set, r.values, same ? block.source : 'mine');
    page.redraw();
  }

  async function saveShared(form, v) {
    const c = ctx();
    const { tee, table: set } = form.dataset;
    const r = readValues(form, { needPar: true });
    if (r.error) return formError(form, r.error);
    const previous = cd.getTee(v.id, tee)?.[set] || null;
    const wanted = form.querySelector('#edSource')?.value;
    const source = allowedSources(c.role).includes(wanted) ? wanted : 'community';
    if (previous && !(await confirmDialog({
      title: `Replace the shared ${SET_LABEL[set]} rating?`,
      message: 'Everyone will see the new value. The current one stays in the history.',
      confirmLabel: 'Replace for everyone',
    }))) return;
    share(v, tee, set, { values: r.values, source, previous }, 'share the rating');
    host.toast(previous ? 'Shared value replaced' : 'Shared with everyone');
    offerApply(v.id, tee, set, r.values, source);
  }

  function approveBlock(form, v) {
    const { tee, table: set } = form.dataset;
    const t = cd.getTee(v.id, tee);
    const block = blockFor(t, set);
    if (!block || block.source !== 'ai') return;
    share(v, tee, set, { values: { par: block.par || t[set].par, rating: block.rating, slope: block.slope }, source: 'official', previous: t[set], sourceUrl: block.sourceUrl }, 'approve the rating');
    host.toast('Approved as official');
  }

  /** Writes a shared value and shows it at once. What was said about the old one, and the history, are read again after. */
  function share(v, teeId, set, { values, source, previous, sourceUrl }, what) {
    const c = ctx();
    const saving = cd.setSharedRating(c.uid, c.who, { venueId: v.id, teeId, set, values, source, previous, sourceUrl });
    host.fire(saving, what);
    cd.cacheBlock(v.id, teeId, set, { ...values, source, addedBy: c.uid, addedByName: c.who, ...(sourceUrl ? { sourceUrl } : {}) });
    details.set(keyOf(v.id, teeId), { checks: [], history: [] }); // nobody has checked the new value yet
    const again = () => {
      details.delete(keyOf(v.id, teeId));
      const at = page.current();
      if (at.tee?.id === teeId && at.venue?.id === v.id) ensureDetails(v.id, teeId);
    };
    saving.then(again, again);
    page.redraw();
  }

  async function check(v, t, kind) {
    const c = ctx();
    const set = shownSet();
    const block = blockFor(t, set);
    if (!block) return;
    let note = '';
    if (kind === 'flag') {
      note = await confirmDialog({
        title: 'Flag this rating',
        message: 'An admin will look at it.',
        confirmLabel: 'Flag rating',
        field: { label: 'What looks wrong? (optional)', maxLength: 200, placeholder: 'e.g. The slope is for the white tees' },
      });
      if (note === null) return;
    }
    host.fire(cd.submitCheck(c.uid, { venueId: v.id, teeId: t.id, set, kind, rating: block.rating, slope: block.slope, note }), kind === 'flag' ? 'flag the rating' : 'confirm the rating');
    const d = details.get(keyOf(v.id, t.id));
    if (d) d.checks = [...d.checks.filter((x) => !(x.uid === c.uid && x.set === set)), { uid: c.uid, set, kind, rating: block.rating, slope: block.slope }];
    host.toast(kind === 'flag' ? 'Thanks, an admin can review it' : 'Thanks for confirming');
    drawDetails(v.id, t.id);
  }

  function withdraw(v, t) {
    const c = ctx();
    const set = shownSet();
    host.fire(cd.removeCheck(c.uid, v.id, t.id, set), 'withdraw your response');
    const d = details.get(keyOf(v.id, t.id));
    if (d) d.checks = d.checks.filter((x) => !(x.uid === c.uid && x.set === set));
    drawDetails(v.id, t.id);
  }

  /* ------------------------------------------------------- Scorecard tab */

  function cardTab(v) {
    const { role } = ctx();
    const card = cardFor(v);
    const editable = canEditCard(role, card);
    if (ui.cardEdit && editable) {
      return `<form class="panel sc-form" data-card-form novalidate>
        <div class="hint">Par and stroke index of each hole, as printed on the scorecard. Stroke can be left empty. Everyone sees this.</div>
        ${scorecardFields(card, { lockPars: Boolean(card) && !isOfficialRole(role) })}
        <div class="set-msg error" data-card-error role="alert"></div>
        <div class="row-actions left"><button type="submit" class="btn primary">Save scorecard</button><button type="button" class="btn" data-card-cancel>Cancel</button></div></form>`;
    }
    if (!card) return '<div class="panel cl-panel"><div class="empty">No scorecard yet. Add the par and stroke of each hole once, and everyone can use it.</div><button type="button" class="btn cl-add" data-card-edit>＋ Add the scorecard</button></div>';
    return `<div class="panel cl-panel">${scorecardTable(card)}${editable ? `<button type="button" class="btn cl-add" data-card-edit>${card.strokeIndex ? 'Edit scorecard' : 'Add stroke'}</button>` : ''}</div>`;
  }

  async function saveScorecard(form, v) {
    const c = ctx();
    const box = form.querySelector('[data-card-error]');
    const read = readScorecard(form);
    if (read.error) return (box.textContent = read.error);
    box.textContent = 'Saving…';
    try {
      await cd.saveCard(c.uid, c.who, v.id, read.card);
    } catch (e) {
      console.warn('could not save the scorecard', e);
      return (box.textContent = 'Could not save the scorecard.');
    }
    ui.cardEdit = false;
    host.toast('Scorecard saved');
    page.redraw();
  }

  /* -------------------------------------------------------------- events */

  function click(evt) {
    const hit = (s) => evt.target.closest(s);
    const { venue: v, tee: t } = page.current();
    if (!v) return;
    let el;
    if ((el = hit('[data-set]'))) {
      ui.set = el.dataset.set;
      page.redraw(`[data-set=${ui.set}]`);
    } else if (hit('[data-save-mine]')) saveMine(hit('form'), v);
    else if (hit('[data-save-shared]')) saveShared(hit('form'), v);
    else if (hit('[data-approve-block]')) approveBlock(hit('form'), v);
    else if (hit('[data-use-shared]')) {
      const { tee, table } = hit('form').dataset;
      host.fire(cd.clearMyRating(ctx().uid, v.id, tee, table), 'reset your values');
      host.toast('Using the shared values again');
      page.redraw();
    } else if ((el = hit('[data-check]'))) check(v, t, el.dataset.check);
    else if (hit('[data-withdraw]')) withdraw(v, t);
    else if (hit('[data-retry-details]')) {
      details.delete(keyOf(v.id, t.id));
      ensureDetails(v.id, t.id);
      drawDetails(v.id, t.id);
    } else if (hit('[data-approve-venue]')) approveAll(v);
    else if (hit('[data-add-tee]')) {
      ui.adding = true;
      page.redraw('#ntName');
    } else if (hit('[data-cancel-add]')) {
      ui.adding = false;
      page.redraw('[data-add-tee]');
    } else if (hit('[data-card-edit]')) {
      ui.cardEdit = true;
      page.redraw();
    } else if (hit('[data-card-cancel]')) {
      ui.cardEdit = false;
      page.redraw('[data-card-edit]');
    }
  }

  function submit(evt) {
    const { venue } = page.current();
    evt.preventDefault();
    if (!venue) return;
    const form = evt.target;
    if (form.matches('[data-tee-form]')) addTee(form, venue);
    else if (form.matches('[data-card-form]')) saveScorecard(form, venue);
    else if (form.matches('[data-edit-form]')) form.querySelector('.btn.primary').click(); // Enter in a number field
  }

  return {
    teesTab,
    cardTab,
    teePage,
    click,
    submit,
    change: (evt) => evt.target.id === 'ntName' && teeNameChanged(evt.target),
    /** Another tab, tee set or course is opened: forms start closed. */
    leave({ editCard = false } = {}) {
      Object.assign(ui, { set: '', adding: false, cardEdit: editCard });
    },
    reset() {
      Object.assign(ui, { set: '', adding: false, cardEdit: false });
      details.clear();
    },
  };
}
