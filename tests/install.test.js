import test from 'node:test';
import assert from 'node:assert/strict';
import { deviceKind, installHelp } from '../js/install.js';

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
};

test('the device is recognised, including an iPad that calls itself a Mac', () => {
  assert.equal(deviceKind({ ua: UA.iphone, touchPoints: 5 }), 'ios');
  assert.equal(deviceKind({ ua: UA.mac, touchPoints: 5 }), 'ios');
  assert.equal(deviceKind({ ua: UA.mac }), 'mac-safari');
  assert.equal(deviceKind({ ua: UA.android, touchPoints: 5 }), 'android');
  assert.equal(deviceKind({ ua: UA.edge }), 'chromium');
  assert.equal(deviceKind({ ua: UA.firefox }), 'other');
});

test('a button when the browser offers one, steps on an iPhone, nothing once installed', () => {
  assert.equal(installHelp({ canPrompt: true, ua: UA.android }).state, 'button');
  const ios = installHelp({ ua: UA.iphone });
  assert.equal(ios.state, 'steps');
  assert.match(ios.steps.join(' '), /Share.*Add to Home Screen.*sign in once more/);
  assert.equal(installHelp({ installed: true, canPrompt: true, ua: UA.iphone }).state, 'installed');
  assert.equal(installHelp({ ua: UA.firefox }).state, 'none');
});
