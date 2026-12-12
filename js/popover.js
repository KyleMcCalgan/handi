// The small "i" circles: a short explanation that opens beside the circle and closes when you tap elsewhere,
// press Escape or scroll away. Any button with data-help="key" works, wherever it is drawn.
//
// `lookup(key)` returns { title, text } (text may hold blank lines between paragraphs), or null.

export function initPopover(lookup) {
  const box = document.createElement('div');
  box.className = 'popover';
  box.setAttribute('role', 'dialog');
  box.hidden = true;
  document.body.appendChild(box);
  let anchor = null;
  let openedAt = 0;

  function close({ refocus = false } = {}) {
    if (!anchor) return;
    anchor.setAttribute('aria-expanded', 'false');
    if (refocus && anchor.isConnected) anchor.focus({ preventScroll: true });
    anchor = null;
    box.hidden = true;
  }

  function place() {
    const r = anchor.getBoundingClientRect();
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(320, vw - 24);
    box.style.width = `${width}px`;
    box.style.left = `${Math.max(12, Math.min(vw - width - 12, r.left + r.width / 2 - width / 2))}px`;
    const height = box.offsetHeight;
    const below = r.bottom + 8;
    box.style.top = `${below + height > vh - 12 && r.top - height - 8 > 12 ? r.top - height - 8 : below}px`;
  }

  function open(button) {
    const help = lookup(button.dataset.help);
    if (!help) return;
    close();
    anchor = button;
    openedAt = Date.now();
    box.textContent = '';
    const title = document.createElement('strong');
    title.textContent = help.title;
    box.setAttribute('aria-label', help.title);
    box.appendChild(title);
    for (const paragraph of String(help.text).split('\n\n').filter(Boolean)) {
      const p = document.createElement('p');
      p.textContent = paragraph;
      box.appendChild(p);
    }
    box.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    place();
  }

  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-help]');
    if (button) {
      e.preventDefault();
      if (anchor === button) close();
      else open(button);
      return;
    }
    if (!box.contains(e.target)) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close({ refocus: true });
  });
  // the tap that opens it can itself nudge the page, so a scroll only closes it a moment later
  window.addEventListener('scroll', () => Date.now() - openedAt > 250 && close(), { passive: true });
  window.addEventListener('resize', () => close());

  return { close };
}
