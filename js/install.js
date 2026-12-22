// How to install Handi on the device in hand (pure; js/install-view.js draws it).

/** 'ios' | 'android' | 'mac-safari' | 'chromium' | 'other'. A recent iPad calls itself a Mac, but has a touch screen. */
export function deviceKind({ ua = '', touchPoints = 0 } = {}) {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  if (/Edg\/|Chrome\//.test(ua)) return 'chromium';
  if (/Macintosh/.test(ua) && /Version\/.*Safari\//.test(ua)) return 'mac-safari';
  return 'other';
}

/**
 * What to show: { state, steps, note }.
 *   installed  nothing to do
 *   button     the browser can install it when asked (`canPrompt`)
 *   steps      the player does it from the browser's own menu
 *   none       this browser cannot install a site
 */
export function installHelp({ installed = false, canPrompt = false, ...device } = {}) {
  if (installed) return { state: 'installed', steps: [], note: 'You are using the installed app.' };
  if (canPrompt) return { state: 'button', steps: [], note: '' };
  switch (deviceKind(device)) {
    case 'ios':
      return {
        state: 'steps',
        steps: ['Tap Share.', 'Choose Add to Home Screen, then Add.', 'Open Handi from your Home Screen while you have signal, and sign in once more.'],
        note: 'No Add to Home Screen in the list? Open this page in Safari.',
      };
    case 'android':
      return { state: 'steps', steps: ["Open your browser's menu.", 'Choose Install app or Add to Home screen.'], note: '' };
    case 'chromium':
      return { state: 'steps', steps: ["Open your browser's menu.", 'Look for Install Handi, often under Apps or Save and share.'], note: '' };
    case 'mac-safari':
      return { state: 'steps', steps: ['Open the File menu.', 'Choose Add to Dock.', 'Open Handi from the Dock and sign in once more.'], note: '' };
    default:
      return { state: 'none', steps: [], note: 'This browser cannot install Handi. On a phone, use Safari or Chrome.' };
  }
}
