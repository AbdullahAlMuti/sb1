// The dashboard runs on app.sellersuit.com. If the bridge ignores that address, the page says the
// extension is missing and Bulk Lister cannot start.
// Run: node --test apps/extension/tests/bridge-origin.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeWindow, loadInto } from './helpers/load-global.js';

/** Opens the bridge on a site, sends the page's "are you there?" and returns the answer types. */
function ping(origin) {
  const listeners = [];
  const sent = [];
  const win = makeWindow();
  win.location = { origin, hostname: new URL(origin).hostname };
  win.addEventListener = (type, fn) => { if (type === 'message') listeners.push(fn); };
  win.dispatchEvent = () => true;
  win.postMessage = (message) => sent.push(message.type);
  win.localStorage = { getItem: () => null };
  win.chrome = {
    runtime: { getManifest: () => ({ version: '9.9.9' }), sendMessage: () => {}, onMessage: { addListener: () => {} } },
    storage: { local: { get: () => {}, set: () => {} }, onChanged: { addListener: () => {} } },
  };
  globalThis.localStorage ??= win.localStorage;
  globalThis.CustomEvent ??= class {};
  // The bridge polls forever; keep its timers from holding the test process open.
  const { setInterval: realInterval, setTimeout: realTimeout } = globalThis;
  globalThis.setInterval = globalThis.setTimeout = () => 0;
  try { loadInto(win, 'content_scripts/bridge.js'); }
  finally { Object.assign(globalThis, { setInterval: realInterval, setTimeout: realTimeout }); }
  sent.length = 0;
  for (const fn of listeners) fn({ source: win, origin, data: { type: 'SELLERSUIT_EXTENSION_PING' } });
  return sent;
}

for (const origin of ['https://app.sellersuit.com', 'https://sellersuit.com', 'https://www.sellersuit.com']) {
  test(`the bridge answers the dashboard on ${origin}`, () => {
    assert.deepEqual(ping(origin), ['SELLERSUIT_EXTENSION_PONG']);
  });
}

for (const origin of ['https://evil.example', 'https://app.sellersuit.com.evil.example', 'http://app.sellersuit.com', 'https://other.sellersuit.com']) {
  test(`the bridge ignores ${origin}`, () => {
    assert.deepEqual(ping(origin), []);
  });
}
