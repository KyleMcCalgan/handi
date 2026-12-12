// The Admin view, shown only to an admin (roles/{uid}.role == 'admin'; the rules enforce this, hiding the
// page is just courtesy). It covers:
//   - course adders: find a player by display name, grant or revoke the official course-adder role
//   - courses: rename, retag official/community, or merge a duplicate into the surviving course
//   - flagged ratings: what players have said looks wrong
//   - import: add official courses and ratings from a file (see tools/seed/README.md for the format)
//
// The app passes in `host`: context() -> { uid, who }, toast(text), fire(promise, what),
// searchPlayers(term), openTee(venueId, teeId).

import * as cd from './course-data.js?v=20261212-3';
import { SET_LABEL, cleanName, docId, rankVenues, sourceLabel, sourceClass, validateLibraryRows } from './courses.js?v=20261212-3';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function createAdmin(root, host) {
  const st = {
    adders: [],
    addersError: '',
    people: [],
    peopleMsg: '',
    venueResults: [],
    venue: null, // the course being edited
    mergeResults: [],
    flags: [],
    flagsLoaded: false,
    loaded: false, // the first load of adders and flags has finished
    importPlan: null,
    importProblems: [],
    importMsg: '',
    busy: false,
  };

  const ctx = () => host.context();

  async function load() {
    try {
      st.adders = await cd.listAdders();
      st.addersError = '';
    } catch (e) {
      console.warn('could not load adders', e);
      st.addersError = 'Could not load the list of course adders. Is the new rules file published?';
    }
    try {
      st.flags = await cd.listFlags();
      st.flagsLoaded = true;
      await Promise.all(st.flags.map((f) => cd.loadTees(f.venueId).catch(() => [])));
    } catch (e) {
      console.warn('could not load flags', e);
      st.flagsLoaded = false;
    }
    st.loaded = true;
    render();
  }

  function typing() {
    const a = document.activeElement;
    return a && root.contains(a) && a.matches('input, textarea, select');
  }

  function render({ force = false } = {}) {
    if ((!force && typing()) || !ctx()) return;
    root.innerHTML = `<div class="panel"><div class="panel-head"><div><h2>Course adders</h2>
        <p>Course adders can tag what they add as <strong>Handi official</strong> and can replace shared ratings (the old value is kept in history). Everyone else adds community data.</p></div></div>
        ${adders()}</div>
      <div class="panel"><div class="panel-head"><div><h2>Courses</h2><p>Rename a course, change its tag, or merge a duplicate into the one that should stay. Nothing is deleted; rounds keep working.</p></div></div>${courses()}</div>
      <div class="panel"><div class="panel-head"><div><h2>Flagged ratings</h2><p>Ratings players have said look wrong.</p></div><button type="button" class="btn small" data-reload-flags>Refresh</button></div>${flags()}</div>
      <div class="panel"><div class="panel-head"><div><h2>Import courses</h2><p>Adds courses, tee sets and ratings from a JSON file, tagged Handi official or AI found as the file says. Anything already in the library is left untouched.</p></div></div>${importer()}</div>`;
  }

  /* ------------------------------------------------------- course adders */

  function adders() {
    const mine = ctx().uid;
    const list = st.adders.length
      ? `<div class="match-list">${st.adders.map((a) => `<div class="match-item"><div><div class="name">${esc(a.name || 'Unnamed player')}</div><div class="hint">Course adder</div></div><button type="button" class="btn small danger" data-revoke="${esc(a.uid)}">Revoke</button></div>`).join('')}</div>`
      : `<div class="hint">${esc(st.addersError || (st.loaded ? 'No course adders yet.' : 'Loading…'))}</div>`;
    const people = st.people.length
      ? `<div class="match-list">${st.people
          .filter((p) => p.uid !== mine)
          .map((p) => {
            const already = st.adders.some((a) => a.uid === p.uid);
            return `<div class="match-item"><div class="name">${esc(p.name)}</div>${already ? '<span class="hint">Already a course adder</span>' : `<button type="button" class="btn small primary" data-grant="${esc(p.uid)}" data-name="${esc(p.name)}">Make course adder</button>`}</div>`;
          })
          .join('')}</div>`
      : '';
    return `${list}<form class="set-inline" data-people-form style="margin-top:12px"><input id="adPeople" type="search" class="field" placeholder="Find a player by display name…" autocomplete="off"><button type="submit" class="btn">Search</button></form>
      <div class="hint">${esc(st.peopleMsg)}</div>${people}`;
  }

  async function searchPeople(term) {
    st.peopleMsg = 'Searching…';
    st.people = [];
    render({ force: true });
    try {
      st.people = await host.searchPlayers(term);
      st.peopleMsg = st.people.length ? '' : 'No player found with that name.';
    } catch (e) {
      st.peopleMsg = e.message || 'Search failed.';
    }
    render({ force: true });
  }

  /* ------------------------------------------------------------- courses */

  function courses() {
    let html = `<form class="set-inline" data-venue-search><input id="adVenue" type="search" class="field" placeholder="Search courses…" autocomplete="off"><button type="submit" class="btn">Search</button></form>`;
    if (st.venueResults.length && !st.venue) {
      html += `<div class="match-list">${st.venueResults.slice(0, 15).map((v) => `<div class="match-item"><div><div class="name">${esc(v.name)}</div><div class="hint">${esc(sourceLabel(v.source))}${v.town ? ' · ' + esc(v.town) : ''}</div></div><button type="button" class="btn small" data-pick="${esc(v.id)}">Manage</button></div>`).join('')}</div>`;
    }
    if (st.venue) {
      const v = st.venue;
      html += `<div class="venue" style="margin-top:12px"><header class="venue-head"><div><strong>${esc(v.name)}</strong> <span class="tag ${sourceClass(v.source)}">${esc(sourceLabel(v.source))}</span><div class="hint">id: ${esc(v.id)}${v.mergedInto ? ' · merged into ' + esc(v.mergedInto) : ''}</div></div>
        <button type="button" class="btn small" data-close-venue>Close</button></header>
        <div class="venue-body">
          <form class="set-inline" data-rename><input id="adRename" class="field" maxlength="80" value="${esc(v.name)}" aria-label="Course name"><button type="submit" class="btn">Rename</button></form>
          <div class="row-actions left">${['official', 'community', 'ai'].filter((x) => x !== v.source).map((x) => `<button type="button" class="btn small" data-retag="${x}">Mark as ${esc(sourceLabel(x))}</button>`).join('')}</div>
          <div class="hint" style="margin-top:12px"><strong>Merge this course into another</strong>: its tee sets and ratings are copied to the one you choose (anything that one already has wins), and this one then points at it.</div>
          <form class="set-inline" data-merge-search><input id="adMerge" type="search" class="field" placeholder="Search for the course that should stay…" autocomplete="off"><button type="submit" class="btn">Search</button></form>
          ${st.mergeResults.length ? `<div class="match-list">${st.mergeResults.filter((m) => m.id !== v.id && !m.mergedInto).slice(0, 10).map((m) => `<div class="match-item"><div class="name">${esc(m.name)}</div><button type="button" class="btn small danger" data-merge="${esc(m.id)}">Merge into this</button></div>`).join('')}</div>` : ''}
        </div></div>`;
    }
    return html;
  }

  async function searchVenues(term, into) {
    try {
      const found = await cd.searchVenues(term);
      st[into] = rankVenues(found, term, { uid: ctx().uid });
      if (!st[into].length) host.toast('No matching course');
    } catch (e) {
      host.toast('Search failed. Check your connection.');
    }
    render({ force: true });
  }

  /* --------------------------------------------------------------- flags */

  function flags() {
    if (!st.loaded) return '<div class="hint">Loading…</div>';
    if (!st.flagsLoaded) return '<div class="hint">Could not load flags.</div>';
    if (!st.flags.length) return '<div class="hint">Nothing has been flagged.</div>';
    return `<div class="match-list">${st.flags
      .map((f) => {
        const v = cd.getVenue(f.venueId);
        const t = cd.getTee(f.venueId, f.teeId);
        const when = f.at && f.at.toMillis ? new Date(f.at.toMillis()).toISOString().slice(0, 10) : '';
        return `<div class="match-item"><div><div class="name">${esc(v ? v.name : f.venueId)} · ${esc(t ? t.name : f.teeId)}</div>
          <div class="hint">${esc(SET_LABEL[f.set] || f.set)} ${f.rating} / ${f.slope}${f.note ? ' · “' + esc(f.note) + '”' : ''} · ${esc(when)}</div></div>
          <div class="row-actions"><button type="button" class="btn small" data-open-tee="${esc(f.venueId)}" data-tee="${esc(f.teeId)}">Open</button><button type="button" class="btn small" data-dismiss="${esc(f.id)}">Dismiss</button></div></div>`;
      })
      .join('')}</div>`;
  }

  /* -------------------------------------------------------------- import */

  function importer() {
    let html = `<div class="set-actions"><button type="button" class="btn" data-pick-import>Choose a file…</button><input type="file" id="adImportFile" accept=".json,application/json" hidden></div>`;
    if (st.importProblems.length) {
      html += `<div class="hint" style="margin-top:10px"><strong>${st.importProblems.length} ${st.importProblems.length === 1 ? 'problem' : 'problems'} in the file</strong> (these parts will be skipped):<ul>${st.importProblems.slice(0, 15).map((p) => `<li>${esc(p)}</li>`).join('')}</ul>${st.importProblems.length > 15 ? `…and ${st.importProblems.length - 15} more` : ''}</div>`;
    }
    const p = st.importPlan;
    if (p) {
      html += `<div class="import-preview" style="margin-top:10px"><div class="import-title">Ready to import</div><ul>
        <li>${p.newVenues} new ${p.newVenues === 1 ? 'course' : 'courses'}</li>
        <li>${p.newTees} new tee ${p.newTees === 1 ? 'set' : 'sets'}</li>
        <li>${p.newRatings} new ${p.newRatings === 1 ? 'rating' : 'ratings'}, tagged ${esc(sourceLabel(p.source))}</li>
        ${p.skippedRatings ? `<li>${p.skippedRatings} ${p.skippedRatings === 1 ? 'rating' : 'ratings'} already in the library, left untouched</li>` : ''}</ul>
        <div class="set-actions"><button type="button" class="btn primary" data-run-import${st.busy ? ' disabled' : ''}>${st.busy ? 'Importing…' : 'Import'}</button><button type="button" class="btn" data-cancel-import>Cancel</button></div></div>`;
    }
    return html + `<div class="set-msg" role="status">${esc(st.importMsg)}</div>`;
  }

  async function readImport(file) {
    st.importMsg = 'Reading ' + file.name + '…';
    st.importPlan = null;
    st.importProblems = [];
    render({ force: true });
    try {
      const { rows, problems, source } = validateLibraryRows(JSON.parse(await file.text()));
      st.importProblems = problems;
      const plan = await cd.planLibraryImport(rows, source);
      st.importPlan = plan.venues.length ? plan : null;
      st.importMsg = plan.venues.length ? '' : 'Nothing new to import: everything in that file is already in the library.';
    } catch (e) {
      console.error(e);
      st.importMsg = 'Could not read that file: ' + (e.message || e);
    }
    render({ force: true });
  }

  async function runImport() {
    const c = ctx();
    st.busy = true;
    render({ force: true });
    try {
      await cd.runLibraryImport(c.uid, c.who, st.importPlan);
      st.importMsg = 'Imported.';
      st.importPlan = null;
      host.toast('Courses imported');
    } catch (e) {
      console.error(e);
      st.importMsg = 'Import stopped: ' + (e.message || e) + ' Some courses may already have been added; run it again to add the rest.';
    }
    st.busy = false;
    render({ force: true });
  }

  /* -------------------------------------------------------------- events */

  async function onClick(evt) {
    const t = evt.target;
    let el;
    const c = ctx();
    if ((el = t.closest('[data-grant]'))) {
      host.fire(cd.grantAdder(c.uid, { uid: el.dataset.grant, name: el.dataset.name }), 'make that player a course adder');
      st.adders = [...st.adders, { uid: el.dataset.grant, name: el.dataset.name, role: 'adder' }];
      host.toast(`${el.dataset.name} is now a course adder`);
      render({ force: true });
    } else if ((el = t.closest('[data-revoke]'))) {
      if (!confirm('Remove this player as a course adder? Courses they added keep their Handi official tag.')) return;
      host.fire(cd.revokeAdder(el.dataset.revoke), 'revoke the role');
      st.adders = st.adders.filter((a) => a.uid !== el.dataset.revoke);
      render({ force: true });
    } else if ((el = t.closest('[data-pick]'))) {
      st.venue = st.venueResults.find((v) => v.id === el.dataset.pick) || null;
      st.mergeResults = [];
      render({ force: true });
    } else if (t.closest('[data-close-venue]')) {
      st.venue = null;
      render({ force: true });
    } else if ((el = t.closest('[data-retag]'))) {
      host.fire(cd.setVenueSource(st.venue.id, el.dataset.retag), 'change the tag');
      st.venue = { ...st.venue, source: el.dataset.retag };
      cd.cacheVenue(st.venue);
      host.toast('Tag changed');
      render({ force: true });
    } else if ((el = t.closest('[data-merge]'))) {
      const into = st.mergeResults.find((m) => m.id === el.dataset.merge);
      if (!into || !confirm(`Merge “${st.venue.name}” into “${into.name}”?\n\nThis cannot be undone from the app.`)) return;
      try {
        await cd.mergeVenue(st.venue.id, into.id);
        host.toast('Merged');
        st.venue = null;
        st.mergeResults = [];
        st.venueResults = [];
      } catch (e) {
        host.toast(e.message || 'Could not merge those courses.');
      }
      render({ force: true });
    } else if (t.closest('[data-reload-flags]')) load();
    else if ((el = t.closest('[data-dismiss]'))) {
      host.fire(cd.dismissCheck(el.dataset.dismiss), 'dismiss the flag');
      st.flags = st.flags.filter((f) => f.id !== el.dataset.dismiss);
      render({ force: true });
    } else if ((el = t.closest('[data-open-tee]'))) host.openTee(el.dataset.openTee, el.dataset.tee);
    else if (t.closest('[data-pick-import]')) root.querySelector('#adImportFile').click();
    else if (t.closest('[data-run-import]')) runImport();
    else if (t.closest('[data-cancel-import]')) {
      st.importPlan = null;
      st.importProblems = [];
      st.importMsg = '';
      render({ force: true });
    }
  }

  root.addEventListener('click', onClick);
  root.addEventListener('change', (e) => {
    if (e.target.id === 'adImportFile' && e.target.files[0]) {
      readImport(e.target.files[0]);
      e.target.value = '';
    }
  });
  root.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.matches('[data-people-form]')) searchPeople(root.querySelector('#adPeople').value);
    else if (f.matches('[data-venue-search]')) searchVenues(root.querySelector('#adVenue').value, 'venueResults');
    else if (f.matches('[data-merge-search]')) searchVenues(root.querySelector('#adMerge').value, 'mergeResults');
    else if (f.matches('[data-rename]')) {
      const name = cleanName(root.querySelector('#adRename').value);
      if (name.length < 2 || docId(name).length < 2) return host.toast('Enter a course name.');
      host.fire(cd.renameVenue(st.venue.id, name), 'rename the course');
      st.venue = { ...st.venue, name };
      cd.cacheVenue(st.venue);
      host.toast('Renamed');
      render({ force: true });
    }
  });

  return {
    show() {
      render({ force: true });
      load();
    },
    reset() {
      Object.assign(st, { adders: [], people: [], peopleMsg: '', venueResults: [], venue: null, mergeResults: [], flags: [], flagsLoaded: false, loaded: false, importPlan: null, importProblems: [], importMsg: '', busy: false });
      root.innerHTML = '';
    },
  };
}
