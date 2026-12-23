// The Help page: its answers are in index.html, each folded under its question. This searches them.

const $ = (id) => document.getElementById(id);
const words = (text) => text.toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9+]+/).filter(Boolean);

function search() {
  const wanted = words($('helpSearch').value);
  const found = [];
  for (const group of document.querySelectorAll('.help-group')) {
    let any = false;
    for (const item of group.querySelectorAll('details')) {
      const has = words(`${item.textContent} ${item.dataset.words || ''}`);
      const match = wanted.every((w) => has.some((x) => x.startsWith(w)));
      item.hidden = !match;
      item.open = false;
      if (match) found.push(item);
      any ||= match;
    }
    group.hidden = !any;
  }
  if (found.length === 1) found[0].open = true;
  $('helpFound').textContent = !wanted.length ? '' : found.length ? `${found.length} ${found.length === 1 ? 'answer' : 'answers'}` : 'Nothing found. Try another word.';
}

export function initHelpPage() {
  $('helpSearch').addEventListener('input', search);
}
