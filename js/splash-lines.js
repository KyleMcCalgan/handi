// The line about the player's golf on the screen that shows while Handi opens (pure; tests/splash.test.js).
//
// It has to be there before the rounds have loaded, so the lines are written each time the app has worked things out, and
// kept on the device (js/splash.js) for the next start. By then the month or the year can be over: a line that belongs to
// one carries `until`, the last day on which it is true. The small script in index.html shows the first line still true.
//
// Rounds are qualifying 18-hole rounds, oldest first; `settings` as in js/handicap.js; `today` is 'YYYY-MM-DD'.

import { calculate, sinceLastRound } from './handicap.js?v=20261225-13';

const DROP_SOON = 5; // "17 rounds to go" is no news
const shown = (handicap) => Number(handicap.toFixed(1)) || 0; // as Home shows it, and never -0.0

/** Every line that is true, as [{ kind, text, until? }]. Lines of one kind stand together, the best one first. */
export function splashLines(rounds, settings, today) {
  const lines = [];
  const month = today.slice(0, 7);
  const year = today.slice(0, 4);

  const { handicap } = calculate(rounds, settings);
  if (handicap !== null) {
    const now = shown(handicap);
    const before = calculate(rounds.filter((r) => r.date < month), settings).handicap;
    const down = before === null ? 0 : shown(before) - now;
    if (down > 0.05) lines.push({ kind: 'handicap', text: `Handicap ${now.toFixed(1)}, down ${down.toFixed(1)} this month`, until: `${month}-31` });
    lines.push({ kind: 'handicap', text: `Handicap ${now.toFixed(1)}` });
  }

  const scores = (from) => rounds.filter((r) => r.date >= from && r.date <= today && Number.isFinite(r.score)).map((r) => r.score);
  const thisYear = scores(year);
  const ever = scores('');
  // the best of one round says nothing
  if (thisYear.length > 1) lines.push({ kind: 'best', text: `Best round this year: ${Math.min(...thisYear)}`, until: `${year}-12-31` });
  if (ever.length > 1) lines.push({ kind: 'best', text: `Best round so far: ${Math.min(...ever)}` });

  const next = handicap === null ? null : sinceLastRound(rounds, settings).nextDrop;
  if (next && next.left <= DROP_SOON) lines.push({ kind: 'drop', text: `${next.left} ${next.left === 1 ? 'round' : 'rounds'} to go before your ${next.round.score} drops out` });
  return lines;
}

const KINDS = ['handicap', 'best', 'drop'];

/** The same lines in the order to try them at the next start: another kind than the one shown last, where there is one. */
export function inTurn(lines, last = '') {
  const turn = (line) => (KINDS.indexOf(line.kind) - KINDS.indexOf(last) - 1 + KINDS.length * 2) % KINDS.length;
  return KINDS.includes(last) ? [...lines].sort((a, b) => turn(a) - turn(b)) : lines;
}
