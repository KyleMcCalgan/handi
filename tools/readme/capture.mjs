// Takes the README's pictures of the real app, signed in as the made-up golfer of demo.mjs. See README.md in this folder.
//   node tools/readme/capture.mjs home badges      only these; none named takes them all
//   extras: the club for a distance, the pictures of a scorecard, and no signal      OUT=folder   where they go
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openHandi } from './open.mjs';

const OUT = process.env.OUT || 'tools/readme/raw/shots';
mkdirSync(OUT, { recursive: true });

// name: [page, what to wait for, what to scroll to the top (or nothing), what to do first]
const SHOTS = {
  home: ['home', '#recentRounds .round-row'],
  rounds: ['rounds', '#rounds .round-row'],
  forecast: ['analysis', '#forecast:not([hidden])'],
  statistics: ['analysis/statistics', '#insights:not([hidden])'],
  prince: ['analysis/prince', '#prince:not([hidden])'],
  holes: ['analysis/holes', '#holes:not([hidden])'],
  pace: ['analysis/pace', '#pace:not([hidden])'],
  versus: ['analysis/head-to-head', '#versus:not([hidden])'],
  games: ['analysis/games', '#gameStats:not([hidden])'],
  badges: ['badges', '#badgesPage .bp-badge svg'],
  friends: ['friends', '#friends.active'],
  courses: ['courses', '#courses.active'],
  course: ['courses/kestrellinks', '#courseDetail.active'],
  yardage: ['yardage', '#yardage.active'],
  scorecards: ['scorecards', '#scorecardsBody [data-scorecard]'],
  card: ['scorecards/demo16', '#scorecardsBody .sc-scroll, #scorecardsBody table'],
  settings: ['settings', '#settings.active'],
};

const { context, page, signIn, done } = await openHandi();
await signIn();
const only = process.argv.slice(2);
for (const [name, [hash, ready]] of Object.entries(SHOTS)) {
  if (only.length && !only.includes(name)) continue;
  try {
    await page.evaluate((h) => { location.hash = '#' + h; }, hash);
    await page.waitForSelector(ready, { timeout: 3000 });
    await page.waitForTimeout(name === 'versus' || name === 'friends' ? 2200 : 500);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: join(OUT, name + '.png') });
    if (process.env.FULL) await page.screenshot({ path: join(OUT, name + '-full.png'), fullPage: true });
    console.log('ok', name);
  } catch (e) {
    console.log('FAILED', name, String(e).split('\n')[0]);
  }
}
if (!only.length || only.includes('extras')) {
  // the club for a distance, the picture a scorecard becomes, and Home without signal
  await page.evaluate(() => { location.hash = '#yardage'; });
  const distance = page.locator('#yardage input:visible').first();
  await distance.fill('135');
  await distance.blur();
  await page.waitForTimeout(500);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: join(OUT, 'hit.png') });
  await page.evaluate(() => { location.hash = '#scorecards/demo16'; });
  await page.locator('#scorecardsBody [data-join=picture]').first().tap();
  await page.waitForFunction(() => [...document.querySelectorAll('#pictureOverlay.show .share-shots img')].filter((x) => x.naturalWidth === 1080).length >= 2, null, { timeout: 8000 });
  await page.screenshot({ path: join(OUT, 'share.png') });
  const pictures = await page.evaluate(() => Promise.all([...document.querySelectorAll('#pictureOverlay .share-shots img')].map(async (img) => { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); return c.toDataURL('image/png'); })));
  pictures.forEach((x, i) => writeFileSync(join(OUT, `shared-${i + 1}.png`), Buffer.from(x.split(',')[1], 'base64')));
  await page.locator('#pictureOverlay [data-close]').first().tap();
  await context.setOffline(true);
  await page.evaluate(() => { location.hash = '#rounds'; });
  await page.waitForTimeout(1200);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: join(OUT, 'offline.png') });
  console.log('ok extras', pictures.length);
}
await done();
