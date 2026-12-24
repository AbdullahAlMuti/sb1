// Small promises to the seller: order tabs stay open, no admin key is kept,
// the settings button works, and the wording is one we can stand behind.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { setImmediate } from 'node:timers';
import { URLSearchParams } from 'node:url';
import vm from 'node:vm';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const settle = () => new Promise((resolve) => setImmediate(resolve));

test('an eBay order page is saved and its tab stays open', async () => {
  const sent = [];
  let closed = false;
  const order = {
    '.order-summary-row, .earnings, dl.total': {},
    '.earnings dl.total dd.amount .value, #earnings-details .amount, .sh-order-details__earnings-value, .total-row .amount':
      { textContent: '$10.00' },
  };
  const notes = [];
  const window = {
    location: { search: '?orderid=11-22' },
    close: () => { closed = true; },
    SSOrderSyncControl: { note: (text) => notes.push(text), orderPage() {} },
    SSOrderSyncView: { orderChoice: () => 'yes' },
  };
  vm.runInNewContext(read('content_scripts/ebay_order_detail_scraper.js'), {
    window,
    location: { href: 'x', pathname: '/sh/ord/details', search: '?orderid=11-22' },
    document: {
      readyState: 'complete', body: {},
      querySelector: (selector) => order[selector] || null,
      querySelectorAll: () => [],
    },
    MutationObserver: class { observe() {} disconnect() {} },
    chrome: {
      runtime: { sendMessage: (message, reply) => { sent.push(message); reply({ ok: true }); } },
      storage: { local: { get: async () => ({}) }, onChanged: { addListener() {} } },
    },
    URLSearchParams, console: { log() {} },
    setTimeout: (fn) => setImmediate(fn),
  });
  for (let i = 0; i < 10; i++) await settle();

  assert.equal(sent.length, 1);
  assert.equal(sent[0].payload.orders[0].ebay_order_id, '11-22');
  assert.deepEqual(notes, ['Order saved']);
  assert.equal(closed, false);
});

/** Runs the real settings sync against a fake server and storage. */
async function syncSettings(stored) {
  const requests = [];
  const logs = [];
  let onAlarm;
  const log = (...args) => logs.push(JSON.stringify(args));
  const listener = { addListener() {} };
  vm.runInNewContext(read('background/alarm-handler.js'), {
    chrome: {
      storage: { local: {
        get: async () => ({ ...stored }),
        set: async (values) => { Object.assign(stored, values); },
        remove: async (keys) => { for (const key of [keys].flat()) delete stored[key]; },
      } },
      alarms: { onAlarm: { addListener: (fn) => { onAlarm = fn; } }, get: async () => ({}), create: async () => {} },
      runtime: { onStartup: listener, onInstalled: listener },
    },
    SSOrderSync: { ALARM: 'order', restore: async () => {} },
    getUrls: () => ({ SUPABASE_URL: 'https://server.test' }),
    getApiKeys: () => ({ SUPABASE_ANON: 'anon' }),
    fetch: async (url) => {
      requests.push(url);
      const rows = url.includes('admin_settings')
        ? [{ key: 'gemini_api_key', value: 'SECRET' }]
        : [{ settings: { selected_listing_template_id: 'template-7' } }];
      return { ok: true, json: async () => rows };
    },
    console: { log, warn: log, error: log },
  });
  await onAlarm({ name: 'sync-settings' });
  for (let i = 0; i < 10; i++) await settle();
  return { stored, requests, logs: logs.join('\n') };
}

test('settings sync keeps the listing template and never touches the admin key', async () => {
  const { stored, requests, logs } = await syncSettings({ saasToken: 'token' });
  assert.equal(stored.selectedListingTemplateId, 'template-7');
  assert.equal('geminiApiKey' in stored, false);
  assert.equal(requests.some((url) => url.includes('admin_settings')), false);
  assert.doesNotMatch(logs, /SECRET/);
});

test('a key saved by an older version is removed, even when signed out', async () => {
  const { stored } = await syncSettings({ geminiApiKey: 'OLD', other: 1 });
  assert.deepEqual(stored, { other: 1 });
});

test('the settings page has no inline script and its button opens the dashboard', () => {
  const html = read('options.html');
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/, 'Chrome blocks inline scripts here');
  assert.match(html, /id="dashBtn" href="https:\/\/sellersuit\.com\/dashboard"/);
  for (const [, file] of html.matchAll(/<script src="([^"]+)"/g)) assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), file);

  const button = { href: '' };
  vm.runInNewContext(read('options.js'), {
    document: { getElementById: () => button },
    ExtensionConfig: { URLS: { WEB_APP_DASHBOARD: 'http://localhost:3001/dashboard' } },
  });
  assert.equal(button.href, 'http://localhost:3001/dashboard');
});

test('the item page button says copy, not steal', () => {
  const source = read('content_scripts/ebay_item_scraper.js');
  assert.match(source, /'Copy item specifics'/);
  assert.doesNotMatch(source, /steal|stolen/i);
});

test('the privacy policies describe order reading as it really works', () => {
  for (const file of ['PRIVACY_POLICY.md', '../marketing/src/pages/legal/PrivacyPolicy.tsx']) {
    const text = read(file).replace(/\s+/g, ' ');
    assert.doesNotMatch(text, /only when you trigger/i, file);
    assert.match(text, /schedule you (?:save|saved|set)/i, file);
    assert.match(text, /open an eBay order page/i, file);
  }
});

test('no Google export: no permission asked, no code that could send a listing there', () => {
  for (const manifest of ['manifest.json', 'manifest.dev.json', 'manifest.prod.json']) {
    assert.ok(!read(manifest).includes('google.com'), manifest);
  }
  const files = ['background/message-router.js', 'common/sync-utils.js', 'common/storage.js', 'common/constants.js',
    'common/config.js', 'common/config.dev.js', 'common/config.prod.js',
    'content_scripts/amazon_injector.js', 'content_scripts/walmart_injector.js'];
  for (const file of files) {
    assert.doesNotMatch(read(file), /googleAppsScriptUrl|googleSheetUrl|script\\?\.google|hyperagent|SAVE_TO_SHEET|LOG_TO_SHEET|logSheet/, file);
  }
});
