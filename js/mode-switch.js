// The "Over par | Rating + slope" switch. It is drawn in Home's handicap card, at the top of the pages it affects, in Settings and in the
// Add Round sheet; app.js listens for [data-mode] anywhere, so every copy behaves the same.

// `values` puts the handicap under each name, as on Home.
export const modeSwitch = (useRatings, values = null) =>
  `<div class="seg${values ? ' with-values' : ''}" role="group" aria-label="How your handicap is calculated">` +
  `<button type="button" data-mode="overPar" class="${useRatings ? '' : 'on'}" aria-pressed="${!useRatings}">Over par${values ? `<b>${values.overPar}</b>` : ''}</button>` +
  `<button type="button" data-mode="rating" class="${useRatings ? 'on' : ''}" aria-pressed="${useRatings}">Rating + slope${values ? `<b>${values.rating}</b>` : ''}</button></div>`;
