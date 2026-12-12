// The "Over par | Rating + slope" switch. It is drawn at the top of the pages it affects, in Settings and in the
// Add Round sheet; app.js listens for [data-mode] anywhere, so every copy behaves the same.

export const modeSwitch = (useRatings) =>
  `<div class="seg" role="group" aria-label="How your handicap is calculated">` +
  `<button type="button" data-mode="overPar" class="${useRatings ? '' : 'on'}" aria-pressed="${!useRatings}">Over par</button>` +
  `<button type="button" data-mode="rating" class="${useRatings ? 'on' : ''}" aria-pressed="${useRatings}">Rating + slope</button></div>`;
