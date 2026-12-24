// order-page-consent.test.js — an opened eBay order is read and saved only after the seller agrees.
// Run: node --test apps/extension/tests/order-page-consent.test.js

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers';
import { URLSearchParams } from 'node:url';
import vm from 'node:vm';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const settle = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };
const EARNINGS = '.earnings dl.total dd.amount .value, #earnings-details .amount, .sh-order-details__earnings-value, .total-row .amount';

/** Opens an eBay order page with the real rules and the real page script. */
async function openOrder(stored) {
  const page = { sent: [], notes: [], asked: [], reads: 0 };
  const listeners = [];
  const window = {
    SSOrderSyncControl: { note: (text) => page.notes.push(text), orderPage: (open) => page.asked.push(open) },
  };
  const world = {
    window,
    location: { href: 'x', pathname: '/sh/ord/details', search: '?orderid=11-22' },
    document: {
      readyState: 'complete', body: {},
      querySelector: (selector) => { page.reads++; return selector === EARNINGS ? { textContent: '$10.00' } : selector.startsWith('.order-summary-row, .earnings') ? {} : null; },
      querySelectorAll: () => { page.reads++; return []; },
    },
    MutationObserver: class { observe() {} disconnect() {} },
    chrome: {
      runtime: { sendMessage: (message, reply) => { page.sent.push(message); reply({ ok: true }); } },
      storage: {
        local: { get: async (keys) => Object.fromEntries(keys.filter((k) => k in stored).map((k) => [k, stored[k]])) },
        onChanged: { addListener: (fn) => listeners.push(fn) },
      },
    },
    URLSearchParams, console: { log() {} }, setTimeout: (fn) => setImmediate(fn),
  };
  window.location = world.location;
  page.change = async (values) => {
    Object.assign(stored, values);
    for (const fn of listeners) fn(Object.fromEntries(Object.entries(values).map(([k, newValue]) => [k, { newValue }])), 'local');
    await settle();
  };
  vm.createContext(world);
  vm.runInContext(read('content_scripts/order_sync_view.js'), world);
  vm.runInContext(read('content_scripts/ebay_order_detail_scraper.js'), world);
  await settle();
  return page;
}

const orderSync = { userId: 'user-a' };
const yes = { userId: 'user-a', on: true, at: 1 };

describe('an opened order', () => {
  test('before an answer: the page is not read, nothing is sent, the button asks', async () => {
    const page = await openOrder({ orderSync });
    assert.deepEqual([page.reads, page.sent.length, page.notes.length], [0, 0, 0]);
    assert.deepEqual(page.asked, [true]);
  });
  test('is saved as soon as the seller agrees, once', async () => {
    const page = await openOrder({ orderSync });
    await page.change({ orderPages: yes });
    assert.equal(page.sent.length, 1);
    assert.equal(page.sent[0].payload.orders[0].ebay_order_id, '11-22');
    assert.deepEqual(page.notes, ['Order saved']);
    await page.change({ orderSync: { ...orderSync, lastSuccessAt: 5 } });
    assert.equal(page.sent.length, 1);
  });
  test('is left alone after a no, and after another account agreed', async () => {
    for (const orderPages of [{ ...yes, on: false }, { ...yes, userId: 'user-b' }]) {
      const page = await openOrder({ orderSync, orderPages });
      assert.deepEqual([page.reads, page.sent.length], [0, 0], JSON.stringify(orderPages));
    }
  });
  test('is left alone when nobody is signed in to SellerSuit', async () => {
    const page = await openOrder({ orderPages: yes });
    assert.deepEqual([page.reads, page.sent.length], [0, 0]);
  });
});

test('a new yes is needed only once', async () => {
  const page = await openOrder({ orderSync, orderPages: yes });
  assert.equal(page.sent.length, 1);
});
