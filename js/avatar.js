// A player's round badge on a scorecard, in the colour of their place in the group (.lv-avatar in css/styles.css).

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const initial = (name) => name.trim().charAt(0).toUpperCase() || '?';

export const avatar = (name, place) => `<span class="lv-avatar p${place}" aria-hidden="true">${esc(initial(name))}</span>`;
