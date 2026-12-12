// No-op stand-ins for the Play, Friends, Settings, auth and social modules.
export const showPlay = () => {};
export const hidePlay = () => {};
export const resetPlay = () => {};
export const initAuth = () => {};
export const showAuth = () => {};
export const showApp = () => {
  globalThis.__appShown = true;
};
export const startSocial = () => {};
export const stopSocial = () => {};
export const subscribeFriends = () => () => {};
export const updateRounds = (input) => {
  globalThis.__published = input;
};
export const pausePublishing = () => {};
export const resumePublishing = () => {};
export const subscribeProfile = (fn) => (fn(), () => {});
export const getProfile = () => ({ name: globalThis.__name || 'Kyle', code: 'ABCD2345' });
export const getBackend = () => ({
  searchPlayers: async (term) => (globalThis.__players || []).filter((p) => p.name.toLowerCase().startsWith(term.toLowerCase())),
});
export const initFriends = () => {};
export const setFriends = () => {};
export const showFriends = () => {};
export const renderFriends = () => {};
export const resetFriends = () => {};
export const showFriendProfile = () => {};
export const initSettings = (host) => {
  globalThis.__settingsHost = host;
};
export const renderSettings = () => {};
export const resetSettings = () => {};
