// Head to head: you against the friends you play with. The Head to head tab of Analysis shows everybody, and a friend's
// own page shows that friend. The sums are in js/versus.js.
//
// `host` is what the app provides:
//   cards()     your own scorecards and those you joined (they have an `entry`), newest first, or null while they load
//   friends()   the friends list of js/social.js
//   status()    of the connection: 'online' | 'offline' | 'syncing'
//   changed()   something it learned changes what is on screen: draw again
//   openFriend(uid), openCard(id), esc, dateShort

export function createVersus(host) {
  let uid = '';
  return {
    start(user) {
      uid = user;
    },
    stop() {
      uid = '';
    },
    /** The cards or the friends changed. Called often, so it must be cheap. */
    update() {},
    /** Draws the tab into #versusBody. Only called while the tab is open. */
    render() {
      document.getElementById('versusBody').textContent = uid && host.cards() ? '' : '';
    },
    /** The panel on a friend's page, as HTML, or '' when there is nothing to show. */
    friendHTML: () => '',
  };
}
