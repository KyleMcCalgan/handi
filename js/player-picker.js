// The window for adding a player to a live round, and for inviting somebody to a scorecard: a tab for each way in.
// js/live-start.js and js/join-view.js open it with show(options):
//   title
//   count()        text beside the Done button, e.g. "2 of 4 players"
//   full()         nobody else fits
//   friends()      [{ uid, name, on, note }]; `on` has a tick, `note` says why a friend cannot be chosen
//   friend(uid)    a friend was tapped
//   once           close after one friend
//   friendHelp     what choosing a friend does
// and one of these for the second tab:
//   names(), add(name)   "Someone else": type a name, or tap one from names()
//   link()               "Link or code": its HTML
// `host` is { open(id), close(id) } for the window in index.html.

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const initial = (name) => [...name.trim()][0]?.toUpperCase() || '?';
const SEARCH_FROM = 7; // friends before a search box is worth its space

export function createPlayerPicker(host) {
  const box = document.getElementById('playerBody');
  const $ = (id) => document.getElementById(id);
  let o = null;
  let tab = 'friends';
  let query = '';

  function friendsHTML() {
    const all = o.friends();
    if (!all.length) return '<div class="pk-empty"><strong>No friends on Handi yet</strong><p>Add them on the Friends page. Until then, use the other tab: anybody can join with the link.</p></div>';
    const found = all.filter((f) => f.name.toLowerCase().includes(query.trim().toLowerCase()));
    if (!found.length) return '<div class="pk-empty"><p>No friend with that name.</p></div>';
    return `<ul class="pk-list">${found
      .map((f) => {
        const off = f.note || (!f.on && o.full());
        return `<li><button type="button" data-pick-friend="${esc(f.uid)}" class="${f.on ? 'on' : ''}"${o.once ? '' : ` aria-pressed="${Boolean(f.on)}"`}${off ? ' disabled' : ''}><span class="lv-avatar" aria-hidden="true">${esc(initial(f.name))}</span><span class="pk-name"><strong>${esc(f.name)}</strong>${f.note ? `<small>${esc(f.note)}</small>` : ''}</span><i aria-hidden="true">${f.on ? '✓' : f.note ? '' : '+'}</i></button></li>`;
      })
      .join('')}</ul>`;
  }

  const namesHTML = () => {
    const names = o.names();
    return names.length ? `<div class="lv-known"><span>Played with before</span>${names.map((x) => `<button type="button" data-pick-name="${esc(x)}"${o.full() ? ' disabled' : ''}>+ ${esc(x)}</button>`).join('')}</div>` : '';
  };

  /** Everything except the boxes being typed in. */
  function refresh() {
    if (!o) return;
    if (tab === 'friends') $('pkFriends').innerHTML = friendsHTML();
    else if (o.link) $('pkLink').innerHTML = o.link();
    else {
      $('pkNames').innerHTML = namesHTML();
      $('pkAdd').disabled = $('pkName').disabled = o.full();
    }
    $('pkCount').textContent = o.count ? o.count() : '';
  }

  function render() {
    const other = o.link ? 'Link or code' : 'Someone else';
    const tabs = [['friends', 'Friends'], ['other', other]].map(([key, name]) => `<button type="button" class="${tab === key ? 'active' : ''}" aria-pressed="${tab === key}" data-pick-tab="${key}">${name}</button>`).join('');
    const search = o.friends().length >= SEARCH_FROM ? '<input id="pkQuery" class="field" type="search" autocomplete="off" placeholder="Search friends…" aria-label="Search friends">' : '';
    const body =
      tab === 'friends'
        ? `<p class="hint">${esc(o.friendHelp)}</p>${search}<div id="pkFriends"></div>`
        : o.link
          ? '<p class="hint">For anybody, with or without a Handi account. They choose who they are on the card.</p><div id="pkLink"></div>'
          : `<p class="hint">You keep their score. They can join later with the link you get at the start, or not at all.</p>
            <div class="pk-type"><input id="pkName" class="field" maxlength="24" autocomplete="off" autocapitalize="words" enterkeyhint="done" placeholder="Their name" aria-label="Their name"><button type="button" class="btn primary" id="pkAdd" data-pick-add>Add</button></div><div id="pkNames"></div>`;
    $('playerTitle').textContent = o.title;
    box.innerHTML = `<div class="tabbar pk-tabs" role="group" aria-label="How to add them">${tabs}</div><div class="pk-body">${body}</div>
      <div class="pk-foot"><span id="pkCount" role="status"></span><button type="button" class="btn ${o.once ? '' : 'primary'}" data-pick-done>${o.once ? 'Close' : 'Done'}</button></div>`;
    refresh();
  }

  function add(name) {
    const clean = name.trim();
    if (!clean || o.full()) return;
    o.add(clean);
    $('pkName').value = '';
    refresh();
  }
  const close = () => host.close('playerOverlay');

  box.addEventListener('click', (evt) => {
    const hit = (sel) => evt.target.closest(sel);
    let el;
    if ((el = hit('[data-pick-tab]'))) {
      if (tab === el.dataset.pickTab) return;
      tab = el.dataset.pickTab;
      query = '';
      render();
      if ($('pkName')) $('pkName').focus();
    } else if ((el = hit('[data-pick-friend]'))) {
      const { pickFriend: uid } = el.dataset;
      o.friend(uid);
      if (o.once) return close();
      refresh();
      [...box.querySelectorAll('[data-pick-friend]')].find((b) => b.dataset.pickFriend === uid)?.focus({ preventScroll: true });
    } else if ((el = hit('[data-pick-name]'))) add(el.dataset.pickName);
    else if (hit('[data-pick-add]')) {
      add($('pkName').value);
      $('pkName').focus();
    } else if (hit('[data-pick-done]')) {
      // a name that was typed but not added is meant to count
      if ($('pkName')) add($('pkName').value);
      close();
    }
  });
  box.addEventListener('input', (evt) => {
    if (evt.target.id !== 'pkQuery') return;
    query = evt.target.value;
    refresh();
  });
  box.addEventListener('keydown', (evt) => {
    if (evt.key === 'Enter' && evt.target.id === 'pkName') add(evt.target.value);
  });

  return {
    show(options) {
      o = options;
      query = '';
      tab = o.friends().length ? 'friends' : 'other';
      render();
      host.open('playerOverlay');
    },
    refresh,
    reset() {
      o = null;
      box.innerHTML = '';
      close();
    },
  };
}
