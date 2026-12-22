// Gives every local script and stylesheet reference the same ?v= stamp, so a browser never mixes old and new
// files after a deploy, and writes that version and the list of files into the service worker (sw.js), which is what
// tells an installed Handi that there is something new. Run `npm run bump` before pushing a change to the site;
// `npm test` checks it all agrees.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export const ROOT = fileURLToPath(new URL('../', import.meta.url));

const walk = (dir) =>
  readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(join(ROOT, path)).isDirectory() ? walk(path) : [path];
  });

/** The files that are served to the browser. */
export const siteFiles = () => ['index.html', ...walk('js'), ...walk('game')].filter((f) => /\.(js|html)$/.test(f));

/** Everything the service worker keeps on the device: the site's files, styles, icons and manifest. */
export const offlineFiles = () =>
  ['index.html', 'manifest.webmanifest', ...['css', 'game', 'icons', 'js'].flatMap(walk)].filter((f) => !/(^|\/)(\.|Thumbs\.db$)/.test(f)).sort();

/** The scripts loaded from another site (Firebase), which the service worker keeps too. */
export const libraries = () => {
  const found = siteFiles().flatMap((f) => [...readFileSync(join(ROOT, f), 'utf8').matchAll(/from\s+['"](https:\/\/[^'"]+)['"]/g)].map((m) => m[1]));
  return [...new Set(found)].sort();
};

// A relative import, or a stylesheet or script tag, with or without a version.
export const REFERENCE = /((?:from\s+|import\s*\(\s*|import\s+|href=|src=)(['"])(?!https?:|data:|#)[^'"\n]*?\.(?:js|css))(\?v=[0-9-]+)?\2/g;

/** The part of sw.js that this tool writes. */
export const WORKER_BLOCK = /\/\* bump:start \*\/[\s\S]*?\/\* bump:end \*\//;
export const workerBlock = (stamp) => {
  const list = (items) => `[\n${items.map((x) => `  '${x}',\n`).join('')}]`;
  return `/* bump:start */\nconst VERSION = '${stamp}';\nconst FILES = ${list(offlineFiles())};\nconst LIBRARIES = ${list(libraries())};\n/* bump:end */`;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const day = new Date().toLocaleDateString('en-CA').replaceAll('-', '');
  const current = readFileSync(join(ROOT, 'index.html'), 'utf8').match(/\?v=(\d{8})-(\d+)/g) || [];
  const used = current.map((v) => v.slice(3).split('-')).filter(([d]) => d === day).map(([, n]) => Number(n));
  const stamp = process.argv[2] || `${day}-${Math.max(0, ...used) + 1}`;
  const rewrite = (file, change) => {
    const path = join(ROOT, file);
    const before = readFileSync(path, 'utf8');
    const after = change(before);
    if (after !== before) writeFileSync(path, after);
  };
  for (const file of siteFiles()) rewrite(file, (text) => text.replace(REFERENCE, (_, ref, quote) => `${ref}?v=${stamp}${quote}`));
  rewrite('sw.js', (text) => text.replace(WORKER_BLOCK, () => workerBlock(stamp)));
  console.log('Version ' + stamp);
}
