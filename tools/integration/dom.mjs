// A browser-like DOM for the modules under test, built from the real index.html.
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);

export function installDom() {
  const html = readFileSync(new URL('index.html', ROOT), 'utf8');
  const dom = new JSDOM(html, { url: 'http://localhost/', pretendToBeVisual: true });
  const w = dom.window;
  w.scrollTo = () => {};
  w.HTMLElement.prototype.scrollIntoView = () => {};
  const g = globalThis;
  for (const k of ['window', 'document', 'Element', 'HTMLElement', 'HTMLInputElement', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'getComputedStyle', 'localStorage', 'FormData', 'DOMParser', 'URL', 'Blob']) {
    if (k in w) {
      try {
        Object.defineProperty(g, k, { value: w[k], configurable: true, writable: true });
      } catch {
        /* a read-only global: leave it */
      }
    }
  }
  Object.defineProperty(g, 'navigator', { value: w.navigator, configurable: true });
  g.requestAnimationFrame = (fn) => setTimeout(fn, 0);
  g.CSS ||= { escape: (text) => String(text).replace(/^\d/, (c) => `\\3${c} `).replace(/[^\w\\ -]/g, '\\$&') }; // jsdom has none
  g.confirm = () => (g.__confirm === undefined ? true : g.__confirm);
  g.alert = (m) => {
    g.__alerts = (g.__alerts || []).concat(String(m));
  };
  g.prompt = () => g.__prompt ?? '';
  return dom;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function until(fn, what = 'condition', ms = 8000) {
  const start = Date.now();
  for (;;) {
    let v;
    try {
      v = await fn();
    } catch {
      /* not yet */
    }
    if (v) return v;
    if (Date.now() - start > ms) throw new Error('timed out waiting for ' + what);
    await sleep(25);
  }
}

export function type(el, value) {
  el.value = value;
  el.dispatchEvent(new window.Event('input', { bubbles: true }));
}
export function click(el) {
  if (!el) throw new Error('nothing to click');
  el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
}
export function choose(el) {
  el.checked = true;
  el.dispatchEvent(new window.Event('change', { bubbles: true }));
}
export function select(el, value) {
  el.value = value;
  el.dispatchEvent(new window.Event('change', { bubbles: true }));
}
