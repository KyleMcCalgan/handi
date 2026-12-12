import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, siteFiles, REFERENCE } from '../tools/bump-version.mjs';

// A module imported under two different URLs is loaded twice, and an unversioned one can be served stale.
test('every local script and stylesheet reference carries the same version', () => {
  const seen = new Map();
  for (const file of siteFiles()) {
    for (const m of readFileSync(join(ROOT, file), 'utf8').matchAll(REFERENCE)) {
      const version = m[3] || '(none)';
      if (!seen.has(version)) seen.set(version, []);
      seen.get(version).push(`${file}: ${m[0]}`);
    }
  }
  assert.equal(seen.size, 1, [...seen].map(([v, refs]) => `${v}\n  ${refs.slice(0, 4).join('\n  ')}`).join('\n'));
  assert.ok(!seen.has('(none)'));
});
