// One-click add from the dashboard's Profitable Products page:
// page message → bridge.js → import_ebay → eBay tab, plus the eBay payload.
// Run: node --test apps/extension/tests/catalog-product-import.test.js

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { makeWindow, loadInto } from './helpers/load-global.js';

const PHOTO = 'https://ojxzssooylmydystjvdo.supabase.co/storage/v1/object/public/product-images/catalog/a.jpg';
const PRODUCT = {
  supplier: 'sellersuit', sourceId: 'p1', ebaySku: 'SS-100', title: 'Desk Lamp', description: 'Bright.',
  images: [PHOTO], price: 11, supplierPrice: 11, raw_supplier_price: 11, shippingCost: 3,
  finalPrice: 28.5, ebayFinalPrice: 28.5, price_source: 'manual', hasVariants: false, isSingleMode: true, variants: [],
};

/** Load the real router with an unlocked session; returns send() and what it did. */
function loadRouter({ failTab = false } = {}) {
  const did = { tabs: [], stored: {} };
  let listener;
  globalThis.AuthHelper = { isUnlocked: () => true };
  globalThis.getUrls = globalThis.getApiKeys = () => ({});
  const win = makeWindow();
  win.chrome = {
    runtime: { id: 'ext', onMessage: { addListener: (fn) => { listener = fn; } } },
    storage: { local: { set: async (o) => { Object.assign(did.stored, o); } } },
    tabs: { create: async (o) => { if (failTab) throw new Error('no window'); did.tabs.push(o.url); return { id: 7 }; } },
  };
  loadInto(win, 'background/message-router.js');
  const send = (msg) => new Promise((resolve) => listener(msg, { id: 'ext', url: 'https://sellersuit.com/' }, resolve));
  return { did, send };
}

describe('import_ebay for a catalog product', () => {
  test('stages the product, opens eBay and reports success', async () => {
    const { did, send } = loadRouter();
    assert.deepEqual(await send({ action: 'import_ebay', product: PRODUCT }), { success: true });
    assert.match(did.tabs[0], /^https:\/\/www\.ebay\.com\/sl\/prelist\/suggest\?.*uploadSessionId=test-uuid/);
    assert.equal(did.stored['test-uuid'].product.title, 'Desk Lamp');
  });

  test('opens nothing when no photo can be sent to eBay', async () => {
    const { did, send } = loadRouter();
    for (const url of ['https://example.com/a.jpg', PHOTO.replace('product-images', 'private-files')]) {
      const res = await send({ action: 'import_ebay', product: { ...PRODUCT, images: [url] } });
      assert.equal(res.success, false);
    }
    assert.equal(did.tabs.length, 0);
  });

  test('reports a tab that could not be opened', async () => {
    const { send } = loadRouter({ failTab: true });
    assert.equal((await send({ action: 'import_ebay', product: PRODUCT })).success, false);
  });
});

describe('bridge', () => {
  async function relay(answer) {
    const posted = [];
    let onMessage;
    const win = makeWindow();
    const origin = 'https://sellersuit.com';
    win.location = { origin, hostname: 'sellersuit.com' };
    win.postMessage = (m) => posted.push(m);
    win.addEventListener = (type, fn) => { if (type === 'message') onMessage = fn; };
    win.dispatchEvent = () => {};
    win.document = { addEventListener() {}, visibilityState: 'visible' };
    win.chrome = {
      runtime: {
        getManifest: () => ({ version: '1' }), onMessage: { addListener() {} },
        sendMessage: (msg, cb) => { if (msg.action === 'import_ebay') Promise.resolve().then(() => cb(answer)); },
      },
      storage: { local: { get() {}, set() {} }, onChanged: { addListener() {} } },
    };
    globalThis.localStorage ??= { getItem: () => null };
    globalThis.CustomEvent ??= class {};
    // The bridge polls forever; keep its timers from holding the test process open.
    const { setInterval: realInterval, setTimeout: realTimeout } = globalThis;
    globalThis.setInterval = globalThis.setTimeout = () => 0;
    try { loadInto(win, 'content_scripts/bridge.js'); }
    finally { Object.assign(globalThis, { setInterval: realInterval, setTimeout: realTimeout }); }
    onMessage({ source: win, origin, data: { type: 'SS_ADD_CATALOG_PRODUCT', requestId: 'r1', product: PRODUCT } });
    await new Promise((r) => globalThis.setTimeout(r, 5));
    return posted.filter((m) => m.type === 'SS_CATALOG_PRODUCT_STATUS' && m.requestId === 'r1').map((m) => [m.status, m.error]);
  }

  test('acknowledges at once, then reports the result', async () => {
    assert.deepEqual(await relay({ success: true }), [['received', null], ['opened', null]]);
    assert.deepEqual(await relay({ success: false, error: 'Please Log In' }), [['received', null], ['failed', 'Please Log In']]);
  });
});

describe('eBay payload', () => {
  test('keeps our SKU and the catalog price, with no markup added', () => {
    const win = makeWindow();
    loadInto(win, 'common/sku-engine.js');
    loadInto(win, 'common/ebay-listing-api.js');
    const out = win.EbayListingApiHelper.adaptProduct(PRODUCT);
    assert.equal(out.prod_variations.length, 1);
    assert.equal(out.prod_variations[0].sku, 'SS-100');
    assert.equal(out.prod_variations[0].price, 28.5);
    assert.deepEqual(out.prod_images, [PHOTO]);
  });
});
