// The way back: every page remembers the pages that led to it, in its entry of the browser's history, so that
// "‹ Statistics" at the top of a page and the phone's own Back both go to where you were.
//
//   at      the number of the entry, which says whether a move was back or forward
//   trail   the pages before it, oldest first: { hash, label }
//
// Some entries are passed over on the way back: a form that was finished or left, and a page that is already showing.

const KEEP = 20;
const first = () => ({ at: 0, trail: [] });
let entry = first();
let isOver = () => false;
const scrolls = new Map(); // how far down each entry was when it was left

const keep = (how, hash) => window.history[how + 'State'](entry, '', hash);
const after = (from) => ({ at: entry.at + 1, trail: [...entry.trail, from].slice(-KEEP) });

/** Starts with the entry that is open. `over(hash)` says that a form at that address is finished. */
export function startTrail(over) {
  isOver = over;
  if (window.history.state?.trail) entry = window.history.state;
  window.history.scrollRestoration = 'manual';
  keep('replace');
}

/** After signing out nothing leads back. `hash` is the address to show. */
export function resetTrail(hash) {
  entry = first();
  scrolls.clear();
  keep('replace', hash);
}

export const keepScroll = () => scrolls.set(entry.at, window.scrollY);
export const scrollHere = () => scrolls.get(entry.at) || 0;

/** A new address. `from` is the page being left: { hash, label }. */
export function pushPage(hash, from) {
  entry = after(from);
  scrolls.delete(entry.at);
  keep('push', hash);
}
export const replacePage = (hash) => keep('replace', hash);
/** Undoes a Back that only closed a window. */
export const stayOn = (hash) => keep('push', hash);

/** The browser moved to another entry, or a link made a new one. Returns false when it goes further back by itself. */
export function arrived(from) {
  const { hash } = window.location;
  const before = entry.at;
  if (window.history.state?.trail) entry = window.history.state;
  else {
    // a link in the page, which the browser followed by itself
    if (hash !== from.hash) {
      entry = after(from);
      scrolls.delete(entry.at);
    }
    keep('replace');
  }
  if (!entry.at || entry.at >= before || (hash !== from.hash && !isOver(hash))) return true;
  window.history.back();
  return false;
}

/** The page that Back leads to, or undefined when this one was opened by its address. */
export const pageBefore = () => [...entry.trail].reverse().find((x) => x.hash !== window.location.hash && !isOver(x.hash));
/** What a back link says: the page it leads to, or the page this one belongs under. */
export const backLabel = (parent) => pageBefore()?.label || parent;
