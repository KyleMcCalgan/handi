// Gives every local script and stylesheet reference the same ?v= stamp, so a browser never mixes old and new
// files after a deploy. Run `npm run bump` before pushing a change to the site; `npm test` checks they agree.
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

// A relative import, or a stylesheet or script tag, with or without a version.
export const REFERENCE = /((?:from\s+|import\s*\(\s*|import\s+|href=|src=)(['"])(?!https?:|data:|#)[^'"\n]*?\.(?:js|css))(\?v=[0-9-]+)?\2/g;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const day = new Date().toLocaleDateString('en-CA').replaceAll('-', '');
  const current = readFileSync(join(ROOT, 'index.html'), 'utf8').match(/\?v=(\d{8})-(\d+)/g) || [];
  const used = current.map((v) => v.slice(3).split('-')).filter(([d]) => d === day).map(([, n]) => Number(n));
  const stamp = process.argv[2] || `${day}-${Math.max(0, ...used) + 1}`;
  for (const file of siteFiles()) {
    const path = join(ROOT, file);
    const before = readFileSync(path, 'utf8');
    const after = before.replace(REFERENCE, (_, ref, quote) => `${ref}?v=${stamp}${quote}`);
    if (after !== before) writeFileSync(path, after);
  }
  console.log('Version ' + stamp);
}
