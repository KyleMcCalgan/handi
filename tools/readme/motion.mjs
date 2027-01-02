// Films the real app for the README: node tools/readme/motion.mjs live | tour | analysis | golf
// Each clip becomes a folder of frames with their times in OUT, which frames.py makes into one animated picture.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openHandi, SITE } from './open.mjs';
import { generateHole } from '../../js/game/generate.js';
import { aimCentre, newHoleState, applyShot } from '../../js/game/rules.js';
import { aimSweepMs, powerSweepMs } from '../../js/game/meter.js';
import { METER, PLAY } from '../../js/game/constants.js';

const clip = process.argv[2];
const OUT = join(process.env.OUT || 'tools/readme/raw/clips', clip);
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const { context, page, signIn, done } = await openHandi({ motion: true });
page.setDefaultTimeout(6000);
page.setDefaultNavigationTimeout(25000);
const wait = (ms) => page.waitForTimeout(ms);

// where a finger touches the screen
await context.addInitScript(() => addEventListener('pointerdown', (e) => {
  const dot = document.createElement('i');
  dot.style.cssText = `position:fixed;left:${e.clientX - 22}px;top:${e.clientY - 22}px;width:44px;height:44px;border-radius:50%;background:#16261f55;border:2px solid #ffffffcc;z-index:2147483647;pointer-events:none`;
  document.documentElement.append(dot);
  dot.animate([{ transform: 'scale(.6)', opacity: 1 }, { transform: 'scale(1.15)', opacity: 0 }], { duration: 420, easing: 'ease-out' }).onfinish = () => dot.remove();
}, true));

const cdp = await context.newCDPSession(page);
const times = [];
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  writeFileSync(join(OUT, String(times.length).padStart(4, '0') + '.jpg'), Buffer.from(data, 'base64'));
  times.push(metadata.timestamp);
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});
const film = () => cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 780, maxHeight: 1688 });
const cut = async () => {
  await cdp.send('Page.stopScreencast');
  times.push(Date.now() / 1000);
  writeFileSync(join(OUT, 'times.json'), JSON.stringify(times));
  console.log('ok', clip, times.length - 1, 'frames', (times.at(-1) - times[0]).toFixed(1), 's');
};

const glide = async (to) => { // a slow scroll, as with a thumb
  await page.evaluate((to) => new Promise((done) => {
    const began = performance.now();
    const step = (now) => { const t = Math.min(1, (now - began) / 750); scrollTo(0, to * (1 - (1 - t) ** 3)); if (t < 1) requestAnimationFrame(step); else done(); };
    requestAnimationFrame(step);
  }), to);
  await wait(750);
};
const open = async (hash, ready) => {
  await page.evaluate((h) => { location.hash = h; }, hash);
  await page.waitForSelector(ready);
  await page.evaluate(() => scrollTo(0, 0));
  await wait(750);
};
const CLIPS = {
  async live() {
    await signIn();
    const tap = (sel) => page.tap('#livePage ' + sel);
    await page.evaluate(() => { location.hash = '#live'; });
    await page.tap('#livePage [data-pick-mine^=harbourpines]');
    await page.waitForSelector('#livePage input[name=lvTee]:checked');
    await tap('[data-live-add]');
    for (const name of ['Sam Okafor', 'Priya Naidoo', 'Jonah Berg']) await page.tap(`#playerBody [data-pick-friend]:has-text("${name}")`);
    await page.tap('#playerBody [data-pick-done]');
    await tap('[data-live-game]');
    await page.tap('#formatBody [data-format=match]');
    await wait(300);
    await page.screenshot({ path: join(OUT, '..', 'format-picker.png') });
    await page.tap('#formatBody [data-format-done]');
    await tap('[data-live-start]');
    for (let i = 0; i < 3; i++) if (await page.isVisible('.dlg button')) await page.locator('.dlg button').last().tap();
    const score = async (p, over, pause) => {
      const up = `#livePage :is([data-live-fix="${p}"], [data-live-cur="${p}"][aria-pressed=false])`;
      if (await page.$(up)) { await page.tap(up); await wait(pause / 3); }
      const par = await page.evaluate(() => Number(document.querySelector('#livePage .hb-sc .par')?.dataset.liveScore?.split(':')[1]) || 4);
      await tap(`[data-live-score="${p}:${par + over}"]`);
      await wait(pause);
    };
    const HOLES = [[0, 1, 1, 2], [1, 0, 1, 1], [1, 1, 2, 2], [-1, 0, 1, 2], [0, 1, 1, 1], [1, 0, 2, 1]];
    for (const [i, hole] of HOLES.entries()) {
      const filmed = i >= 4;
      if (i === 4) { await wait(900); await film(); await wait(700); }
      for (const [p, over] of hole.entries()) await score(p, over, filmed ? 520 : 20);
      if (filmed) await wait(900);
      if (i === 3) await page.screenshot({ path: join(OUT, '..', 'live-hole.png') });
      if (i < 5) await tap('[data-live-step="1"]');
    }
    await wait(600);
    await tap('[data-live-card]');
    await wait(1800);
    await cut();
  },
  // through the main pages: Home, a round, a scorecard, friends
  async tour() {
    await signIn();
    await film();
    await wait(1100);
    await glide(560);
    await open('#rounds', '#rounds .round-row');
    await glide(420);
    await open('#scorecards/demo16', '#scorecardsBody table');
    await glide(480);
    await open('#courses/kestrellinks', '#courseDetail.active');
    await glide(420);
    await open('#friends', '#friends.active');
    await wait(1300);
    await cut();
  },
  // through the tabs of Analysis
  async analysis() {
    await signIn();
    await open('#analysis/head-to-head', '#versus:not([hidden])'); // who was on the cards is looked up once
    await wait(1500);
    await open('#analysis', '#forecast:not([hidden])');
    await film();
    await wait(900);
    for (const [view, far] of [['insights', 90], ['holes', 240], ['pace', 380], ['versus', 200], ['gameStats', 330]]) {
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'smooth' }));
      await wait(350);
      await page.locator(`#analysis [data-view=${view}]:visible`).first().tap();
      await wait(700);
      await glide(far);
    }
    await cut();
  },
  async golf() {
    const seed = 'handi14';
    await page.goto(new URL(`game/index.html?seed=${seed}&mode=endless`, SITE).href);
    await wait(2600);
    const hole = generateHole(seed);
    let state = newHoleState();
    await film();
    await wait(600);
    for (const shot of [{ club: 'driver', angle: 3519, power: 200 }, { club: 'iron', angle: 189, power: 159 }]) {
      const sweep = aimSweepMs(shot.club, state.lie, false);
      const centre = aimCentre(hole, state.pos, shot.club, state.lie);
      const off = ((shot.angle - centre + 5400) % 3600) - 1800;
      const half = METER.aimHalfDeg * PLAY.angleUnitsPerDeg;
      let aim = ((off + half) / (2 * half)) * sweep;
      if (aim < 600) aim = 2 * sweep - aim;
      const power = (Math.min(shot.power, 199) / PLAY.powerUnits) * powerSweepMs(false);
      await page.locator('.hg-club', { hasText: new RegExp(shot.club, 'i') }).tap();
      await wait(500);
      // the two taps go off inside the page, at the right thousandth of a second
      await page.evaluate(async ([aim, power, delay]) => {
        const swing = document.querySelector('.hg-swing');
        const at = (t) => new Promise((ok) => { const look = () => { const left = t - performance.now(); if (left > 12) return setTimeout(look, left - 10); while (performance.now() < t); ok(); }; look(); });
        const r = swing.getBoundingClientRect();
        const press = () => swing.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, pointerId: 1, isPrimary: true }));
        press();
        if (document.querySelector('.hg-swing').textContent === 'Swing') swing.click();
        const t0 = performance.now();
        await at(t0 + aim);
        press();
        await at(performance.now() + delay + power);
        press();
      }, [aim, power, METER.powerDelayMs]);
      state = applyShot(hole, state, shot).state;
      await wait(4300);
    }
    await wait(600);
    await cut();
    await page.screenshot({ path: join(OUT, '..', 'golf-end.png') });
  },
};
try {
  await CLIPS[clip]();
} catch (e) {
  console.log('FAILED', clip, String(e).split('\n').slice(0, 3).join(' '));
  await page.screenshot({ path: join(OUT, '..', clip + '-failed.png') }).catch(() => {});
}
await done();
