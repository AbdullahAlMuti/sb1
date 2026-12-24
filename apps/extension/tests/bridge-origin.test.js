// The dashboard runs on app.sellersuit.com. If the bridge ignores that address, the page says the
// extension is missing and Bulk Lister cannot start.
// Run: node --test apps/extension/tests/bridge-origin.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

// ── The admin site: only the Must Sell checker ──────────────────────────────

/** Sends messages from a page on this site. Returns what the page got back and what the extension was asked. */
function talk(origin, messages, { answer = { success: true, on: true, note: null, version: '9.9.9' }, lost = false } = {}) {
  const listeners = [];
  const posted = [];
  const asked = [];
  const win = makeWindow();
  win.location = { origin, hostname: new URL(origin).hostname };
  win.addEventListener = (type, fn) => { if (type === 'message') listeners.push(fn); };
  win.dispatchEvent = () => true;
  win.postMessage = (message) => posted.push(message);
  const storage = () => asked.push('storage');
  win.chrome = {
    runtime: {
      getManifest: () => ({ version: '9.9.9' }), onMessage: { addListener: () => {} },
      sendMessage: (message, done) => { asked.push(message); if (lost) win.chrome.runtime.lastError = { message: 'gone' }; done?.(lost ? undefined : answer); },
    },
    storage: { local: { get: storage, set: storage }, onChanged: { addListener: () => {} } },
  };
  globalThis.localStorage ??= { getItem: () => null };
  globalThis.CustomEvent ??= class {};
  const { setInterval: realInterval, setTimeout: realTimeout } = globalThis;
  globalThis.setInterval = globalThis.setTimeout = () => 0;
  try { loadInto(win, 'content_scripts/bridge.js'); }
  finally { Object.assign(globalThis, { setInterval: realInterval, setTimeout: realTimeout }); }
  posted.length = asked.length = 0;
  for (const data of messages) for (const fn of listeners) fn({ source: win, origin, data });
  return { posted, asked };
}

for (const origin of ['https://admin.sellersuit.com', 'http://localhost:3002']) {
  test(`${new URL(origin).host}: PING and the two checker messages are answered`, () => {
    assert.deepEqual(ping(origin), ['SELLERSUIT_EXTENSION_PONG']);
    const { posted, asked } = talk(origin, [{ type: 'PING_EXTENSION' }, { type: 'GET_MUST_SELL_CHECKER' }, { type: 'SET_MUST_SELL_CHECKER', on: true }, { type: 'SET_MUST_SELL_CHECKER', on: false }]);
    const state = { type: 'MUST_SELL_CHECKER_STATE', payload: { success: true, on: true, note: null, version: '9.9.9' } };
    assert.deepEqual(posted, [{ type: 'SELLERSUIT_EXTENSION_READY' }, state, state, state]);
    assert.deepEqual(asked, [{ action: 'MUST_SELL_CHECKER' }, { action: 'MUST_SELL_CHECKER', on: true }, { action: 'MUST_SELL_CHECKER', on: false }]);
  });

  test(`${new URL(origin).host}: BULK_WAKE and the other dashboard messages are ignored`, () => {
    const types = ['BULK_WAKE', 'GET_BULK_STATE', 'GET_BULK_INBOX', 'CLEAR_BULK_INBOX', 'CHECK_EBAY_CONNECTION', 'TRIGGER_EBAY_SYNC', 'SS_ADD_CATALOG_PRODUCT',
      'REFRESH_EXTENSION_TOKEN', 'SYNC_LISTING_TEMPLATE', 'SS_PRICING_RULES_UPDATED', 'OPEN_BACKGROUND_TAB', 'TRIGGER_AMAZON_FULFILLMENT'];
    assert.deepEqual(talk(origin, [...types.map((type) => ({ type })), null, 'text', { type: 'SET_MUST_SELL_CHECKER', on: 'yes' }]), { posted: [], asked: [] });
  });
}

test('app.sellersuit.com: SET_MUST_SELL_CHECKER is ignored', () => {
  for (const origin of ['https://app.sellersuit.com', 'https://sellersuit.com', 'http://localhost:3001']) {
    assert.deepEqual(talk(origin, [{ type: 'SET_MUST_SELL_CHECKER', on: true }, { type: 'GET_MUST_SELL_CHECKER' }]), { posted: [], asked: [] });
  }
});

test('the admin page hears it when the extension does not answer', () => {
  const [{ type, payload }] = talk('https://admin.sellersuit.com', [{ type: 'GET_MUST_SELL_CHECKER' }], { lost: true }).posted;
  assert.equal(type, 'MUST_SELL_CHECKER_STATE');
  assert.equal(payload.success, false);
  assert.match(payload.error, /try again/);
});

test('the local admin site is for development only', () => {
  const load = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const bridgeSites = (file) => JSON.parse(load(file)).content_scripts.find((s) => s.js.includes('content_scripts/bridge.js')).matches;
  for (const file of ['manifest.json', 'manifest.dev.json']) assert.ok(bridgeSites(file).includes('http://localhost:3002/*'), file);
  assert.ok(!bridgeSites('manifest.prod.json').some((m) => m.includes('localhost')));
  // The same pattern the store build uses, see prepare-extension-prod.js.
  const store = load('content_scripts/bridge.js').replace(/^[ \t]*'http:\/\/localhost:\d+',?[ \t]*\r?\n/gm, '');
  assert.ok(!store.includes('localhost'));
  assert.ok(store.includes("'https://admin.sellersuit.com'"));
});
