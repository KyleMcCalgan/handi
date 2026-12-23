// Behaviour that only matters on a narrow screen: the bottom bar, which gets out of the way while you scroll
// down, and the Analysis sections, which fold up so the page is not one long scroll.

const $ = (id) => document.getElementById(id);
let lastY = 0;

/** Puts the bar back, for example on a new page. */
export function showBottomNav() {
  lastY = 0;
  $('bottomNav').classList.remove('away');
}

function hideOnScroll() {
  window.addEventListener(
    'scroll',
    () => {
      const y = Math.max(0, window.scrollY);
      if (Math.abs(y - lastY) < 8) return;
      const atEnd = y + window.innerHeight >= document.documentElement.scrollHeight - 8;
      $('bottomNav').classList.toggle('away', y > lastY && y > 80 && !atEnd);
      lastY = y;
    },
    { passive: true },
  );
}

// Each Analysis panel gets a fold button (shown only on phones). The first panel of each tab starts open.
function foldable(onUnfold) {
  for (const tab of document.querySelectorAll('.atab')) {
    tab.querySelectorAll('.panel:not(.welcome)').forEach((panel, i) => {
      const head = panel.querySelector('.panel-head');
      const title = head.querySelector('h2');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'fold-toggle';
      button.setAttribute('aria-label', 'Show ' + title.textContent);
      const set = (closed) => {
        panel.classList.toggle('closed', closed);
        button.setAttribute('aria-expanded', String(!closed));
      };
      set(i > 0);
      head.querySelector('.panel-title').before(button);
      head.addEventListener('click', (e) => {
        const onControl = e.target.closest('button, select, input, a');
        if ((onControl && onControl !== button) || !button.offsetParent) return; // desktop: nothing folds
        const closed = !panel.classList.contains('closed');
        set(closed);
        if (!closed) onUnfold();
      });
    });
  }
}

/** Brings one Analysis panel into view, opening it first if it is folded. */
export function showPanel(panel) {
  if (panel.classList.contains('closed')) panel.querySelector('.fold-toggle').click();
  panel.scrollIntoView({ block: 'start', behavior: 'instant' });
}

export function initMobile({ addRound, onUnfold }) {
  $('addFab').onclick = addRound;
  hideOnScroll();
  foldable(onUnfold);
}
