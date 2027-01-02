// Opens the demo site signed in, at the size of a phone. Shared by capture.mjs and motion.mjs.
import { chromium } from 'playwright-core';

export const SITE = process.env.SITE || 'http://handi.localhost:8123/handi/';

export async function openHandi({ seconds = 55, motion = false } = {}) {
  setTimeout(() => { console.log('stopped: out of time'); process.exit(1); }, seconds * 1000).unref();
  const browser = await chromium.launch({ channel: 'msedge' });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-GB', reducedMotion: motion ? 'no-preference' : 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log('page error', String(e).slice(0, 200)));
  const signIn = async () => {
    await page.goto(SITE);
    await page.waitForSelector('#authEmail:visible', { timeout: 20000 });
    await page.fill('#authEmail', 'alex.morgan@example.com');
    await page.fill('#authPassword', 'secret1');
    await page.click('#authSubmit');
    await page.waitForSelector('.shell:not([hidden]) #recentRounds .round-row', { timeout: 20000 });
    if (await page.isVisible('#termsOk')) await page.tap('#termsOk');
    await page.waitForTimeout(1500); // the badges and notes of past rounds are worked out once
  };
  const done = async () => {
    await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
    process.exit();
  };
  return { context, page, signIn, done };
}
