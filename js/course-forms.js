// Pieces shared by the Courses list (js/course-library.js) and a course's own page (js/course-page.js, js/course-tees.js):
// the source tag, and the fields for a new tee set, which a new course needs too.

import { SET_LABEL, TEE_NAMES, cleanName, docId, validProfile, validPar, RATING_ERROR, sourceLabel, sourceClass, allowedSources, isOfficialRole } from './courses.js?v=20261223-14';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const tag = (source) => `<span class="tag ${sourceClass(source)}">${esc(sourceLabel(source))}</span>`;

/** Puts a message in the form's error line. */
export function formError(form, text) {
  const box = form.querySelector('[data-edit-error]');
  if (box) box.textContent = text;
}

/** The fields of a new tee set, with an optional rating for the player's own table. */
export function teeFields({ role, ratingSet }) {
  return `<div class="rs-grid three">
      <div class="formfield"><label for="ntName">Tee set</label><select id="ntName">${TEE_NAMES.map((n) => `<option>${n}</option>`).join('')}<option value="__other">Other…</option></select></div>
      <div class="formfield" id="ntCustomWrap" hidden><label for="ntCustom">Tee name</label><input id="ntCustom" maxlength="30"></div>
      <div class="formfield"><label>Holes</label><div class="rs-choices inline"><label class="rs-choice"><input type="radio" name="ntHoles" value="18" checked> 18</label><label class="rs-choice"><input type="radio" name="ntHoles" value="9"> 9</label></div></div>
    </div>
    <div class="hint">Optionally add a rating now (for ${esc(SET_LABEL[ratingSet || 'men'])}); you can add the other table later.</div>
    <div class="rs-grid three">
      <div class="formfield"><label for="ntPar">Par</label><input id="ntPar" type="number" min="27" max="80" step="1"></div>
      <div class="formfield"><label for="ntRating">Course Rating</label><input id="ntRating" type="number" min="50" max="90" step="0.1"></div>
      <div class="formfield"><label for="ntSlope">Slope Rating</label><input id="ntSlope" type="number" min="55" max="155" step="1"></div>
    </div>
    ${isOfficialRole(role) ? '<div class="formfield"><label for="ntSource">Tag as</label><select id="ntSource"><option value="official">Handi official</option><option value="community">Community</option></select></div>' : ''}`;
}

/** Shows the name field when "Other…" is picked. */
export function teeNameChanged(select) {
  select.closest('form').querySelector('#ntCustomWrap').hidden = select.value !== '__other';
}

/** Reads teeFields back: { tee: { id, name, holes, source, blocks } } or { error }. */
export function readTee(form, { role, ratingSet }) {
  const value = (id) => form.querySelector(id)?.value;
  const pick = value('#ntName');
  const name = cleanName(pick === '__other' ? value('#ntCustom') : pick).slice(0, 30);
  const id = docId(name);
  if (!id) return { error: 'Enter a name for the tee set.' };
  const blocks = {};
  const [par, rating, slope] = [value('#ntPar'), value('#ntRating'), value('#ntSlope')];
  if (par || rating || slope) {
    if (!validProfile(rating, slope)) return { error: RATING_ERROR };
    if (!validPar(Number(par))) return { error: 'Enter the par (27 to 80) with the rating.' };
    blocks[ratingSet || 'men'] = { par: Number(par), rating: Number(rating), slope: Number(slope) };
  }
  const wanted = value('#ntSource');
  return {
    tee: {
      id,
      name,
      holes: form.querySelector('[name=ntHoles]:checked')?.value === '9' ? 9 : 18,
      source: allowedSources(role).includes(wanted) ? wanted : 'community',
      blocks,
    },
  };
}

/** The new tee set as it will read back, to show it before the server has answered. */
export function localTee({ id, name, holes, source, blocks }, { uid, who }) {
  const tee = { id, name, holes, source, createdBy: uid };
  for (const [set, block] of Object.entries(blocks)) tee[set] = { ...block, source, addedBy: uid, addedByName: who, addedAt: Date.now() };
  return tee;
}
