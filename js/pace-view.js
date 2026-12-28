// The Pace tab of Analysis: how long your rounds take, and where on the course the time goes. The sums are in js/pace.js.
//
// app.js passes everything in through `renderPace(ctx)`:
//   rounds       every recorded round, oldest first; what is known of the time is in its note (js/played.js)
//   noteOf       round -> the whole note, stored or filled in, or null
//   venueOf      round -> its course's id after merges
//   esc, dateShort, openRound(id)

const $ = (id) => document.getElementById(id);

export function renderPace(ctx) {
  $('paceBody').textContent = ctx.rounds.length ? '' : '';
}

export function initPace() {}
