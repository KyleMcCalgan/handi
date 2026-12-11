// Node module-resolution hooks for the integration checks (see README.md in this folder):
//  - the app's CDN Firebase imports resolve to the npm SDK
//  - firebase.js and the Play / Friends / auth modules resolve to small stubs

const HERE = new URL('./', import.meta.url);
const REPO = new URL('../../js/', import.meta.url).href;
const firestore = new URL('../../node_modules/firebase/firestore/dist/index.mjs', import.meta.url).href;

const stubs = {
  'firebase.js': new URL('./stub-firebase.mjs', HERE).href,
  'play.js': new URL('./stub-misc.mjs', HERE).href,
  'auth-ui.js': new URL('./stub-misc.mjs', HERE).href,
  'social.js': new URL('./stub-misc.mjs', HERE).href,
  'friends.js': new URL('./stub-misc.mjs', HERE).href,
  'settings.js': new URL('./stub-misc.mjs', HERE).href,
};

export async function resolve(specifier, context, next) {
  if (specifier.startsWith('https://www.gstatic.com/firebasejs/') && specifier.endsWith('firebase-firestore.js')) {
    return { url: firestore, shortCircuit: true };
  }
  const parent = context.parentURL || '';
  if (parent.startsWith(REPO) && specifier.startsWith('./') && !specifier.startsWith('./game')) {
    const file = specifier.slice(2).split('?')[0];
    if (stubs[file] && !parent.includes('/js/game/')) return { url: stubs[file], shortCircuit: true };
  }
  return next(specifier, context);
}
