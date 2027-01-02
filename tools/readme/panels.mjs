// Photographs the panels of panels.html, with the shots and clips in RAW (tools/readme/raw). Needs demo.mjs, which serves the page.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
const RAW = process.env.RAW || 'tools/readme/raw';
const OUT = join(RAW, 'panels');
mkdirSync(OUT, { recursive: true });
setTimeout(() => { console.log('stopped: out of time'); process.exit(1); }, 50000).unref();
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1320, height: 900 }, deviceScaleFactor: 1.5 });
page.on('pageerror', (e) => console.log('page error', String(e).slice(0, 200)));
await page.route(/\/(shots|clips)\//, (r) => r.fulfill({ path: join(RAW, new URL(r.request().url()).pathname) }));
await page.goto('http://127.0.0.1:8123/handi/tools/readme/panels.html');
await page.waitForSelector('body[data-ready]', { timeout: 10000 });
const rects = {};
for (const panel of await page.$$('.panel')) {
  const id = await panel.getAttribute('id');
  await panel.screenshot({ path: join(OUT, id + '.png'), omitBackground: true });
  rects[id] = await panel.evaluate((x) => { const p = x.getBoundingClientRect(); const c = x.querySelector('[data-clip]'); if (!c) return null; const r = c.getBoundingClientRect(); return { clip: c.dataset.clip, x: r.x - p.x, y: r.y - p.y, w: r.width, h: r.height }; });
}
writeFileSync(join(OUT, 'rects.json'), JSON.stringify(rects));
console.log('ok', Object.keys(rects).join(' '));
await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
process.exit();
