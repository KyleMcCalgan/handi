// What the Notifications panel in Settings shows on this device (pure; js/notify-view.js draws it and does the work).

import { deviceKind } from './install.js?v=20261225-2';

/**
 * { state, note }. `supported`: the browser has notifications; `permission`: its own answer; `on`: turned on here.
 *   on       they come to this device
 *   off      can be turned on
 *   install  an iPhone or iPad gets them only once Handi is on the Home Screen
 *   blocked  the player said no to the browser, which only its settings can undo
 *   none     not in this browser
 */
export function notifyHelp({ supported = false, permission = 'default', on = false, installed = false, ...device } = {}) {
  const kind = deviceKind(device);
  if (!supported) {
    if (kind !== 'ios') return { state: 'none', note: 'This browser cannot show notifications from Handi.' };
    return installed
      ? { state: 'none', note: 'Notifications need iOS 16.4 or later. Update this device to use them.' }
      : { state: 'install', note: 'On an iPhone or iPad, first install Handi (below) and open it from your Home Screen. Then turn them on here.' };
  }
  if (permission === 'denied') {
    return {
      state: 'blocked',
      note: kind === 'ios' ? 'Notifications are blocked. Allow them in the Settings app, under Notifications → Handi.' : 'Notifications are blocked. Allow them for Handi in the settings of your browser or phone, then come back here.',
    };
  }
  if (on && permission === 'granted') return { state: 'on', note: 'Notifications are on for this device.' };
  return { state: 'off', note: 'Only for this device. Your phone asks you to allow them.' };
}

/** The scorecard a notification opens, as an address in the app, or '' for anything else. */
export const openedBy = (hash) => (/^#scorecards\/[A-Za-z0-9_%-]{1,80}$/.test(hash || '') ? hash : '');
