// No-op stand-ins for the Play, Friends, Account, auth and social modules.
export const showPlay = () => {};
export const hidePlay = () => {};
export const resetPlay = () => {};
export const initAuth = () => {};
export const showAuth = () => {};
export const showInvite = (code) => {
  globalThis.__invite = code;
};
export const showApp = () => {
  document.querySelector('.shell').hidden = false; // as js/auth-ui.js does: nothing in a hidden page takes the focus
  globalThis.__appShown = true;
};
export const startSocial = () => {};
export const stopSocial = () => {};
// Set globalThis.__friends to [{ uid, name, status }] before signing in.
export const getFriends = () => globalThis.__friends || [];
export const subscribeFriends = (fn) => (fn(getFriends()), () => {});
// Set globalThis.__shared to { uid: { handicap, mode } } for what friends share.
export const fetchShared = async (uid) => globalThis.__shared?.[uid] ?? null;
export const peekShared = (uid) => globalThis.__shared?.[uid];
export const updateRounds = (input) => {
  globalThis.__published = input;
};
export const pausePublishing = () => {};
export const resumePublishing = () => {};
export const subscribeProfile = (fn) => (fn(), () => {});
export const getProfile = () => ({ name: globalThis.__name || 'Kyle', code: 'ABCD2345' });
export const getBackend = () => ({
  addPlayer: async (who) => (globalThis.__asked = who),
  searchPlayers: async (term) => (globalThis.__players || []).filter((p) => p.name.toLowerCase().startsWith(term.toLowerCase())),
});
export const initFriends = () => {};
export const setFriends = () => {};
export const showFriends = () => {};
export const renderFriends = () => {};
export const resetFriends = () => {};
export const showFriendProfile = () => {};
export const initAccount = (host) => {
  globalThis.__accountHost = host;
};
export const renderAccountPage = () => {};
export const resetAccount = () => {};
