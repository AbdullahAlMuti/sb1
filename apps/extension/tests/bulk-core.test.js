// Run: node --test apps/extension/tests/bulk-core.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { makeWindow, loadInto } from './helpers/load-global.js';

const Core = loadInto(makeWindow(), 'background/bulk-core.js').SSBulkCore;

const item = { supplier: 'amazon', supplierItemId: 'B0AAAAAAAA', priceConfirmed: false };
const good = { title: 'Chair', asin: 'B0AAAAAAAA', price: '20.00', finalPrice: 31.5, currency: 'USD', images: ['https://x/1.jpg'], inStock: true };
const ends = (product, it = {}) => {
  try {
    Core.checkProduct({ ...good, ...product }, { ...item, ...it });
    return 'ok';
  } catch (err) {
    return `${err.bulk.outcome}:${err.bulk.code}`;
  }
};

describe('checks before eBay is contacted', () => {
  test('a normal product passes', () => assert.equal(ends({}), 'ok'));

  test('each problem has its own ending', () => {
    assert.equal(ends({ asin: 'B0OTHER000' }), 'failed:wrong_page');
    assert.equal(ends({ title: '' }), 'failed:page_failed');
    assert.equal(ends({ inStock: false }), 'skipped:out_of_stock');
    assert.equal(ends({ currency: 'BDT' }), 'failed:not_usd');
    assert.equal(ends({ images: [] }), 'failed:photos');
    assert.equal(ends({ price: null }), 'failed:no_price');
    assert.equal(ends({ finalPrice: null }), 'failed:no_price');
  });

  test('a price at or below cost needs the seller’s yes for that item', () => {
    assert.equal(ends({ finalPrice: 20 }), 'failed:below_cost');
    const csv = Core.applyOverrides(good, { price: 1 });
    assert.equal(ends(csv), 'failed:below_cost', 'also when the price came from a CSV');
    assert.equal(ends(csv, { priceConfirmed: true }), 'ok');
  });

  test('the variation in the link counts as the same product', () => {
    const variants = [{ asin: 'B0AAAAAAAA', inStock: true }, { asin: 'B0BBBBBBBB', inStock: false }];
    assert.equal(ends({ asin: 'B0PARENT00', hasVariants: true, variants }), 'ok');
    assert.equal(ends({ hasVariants: true, variants: variants.map((v) => ({ ...v, inStock: false })) }), 'skipped:out_of_stock');
  });
});

describe('what the seller typed wins', () => {
  test('title, SKU and price', () => {
    const p = Core.applyOverrides({ ...good, ebayFinalPrice: 31.5 }, { title: ' Mine ', sku: 'A1', price: 44.5 });
    assert.deepEqual([p.title, p.ebaySku, p.finalPrice, p.price_source, p.ebayFinalPrice], ['Mine', 'A1', 44.5, 'manual', undefined]);
  });
  test('one price is not forced onto variations', () => {
    const p = Core.applyOverrides({ ...good, hasVariants: true, variants: [{}, {}] }, { price: 5 });
    assert.equal(p.finalPrice, 31.5);
  });
  test('empty values change nothing', () => assert.equal(Core.applyOverrides(good, { title: ' ', price: 0 }).title, 'Chair'));
});

describe('how an item ends after an error', () => {
  const end = (message) => {
    const o = Core.outcomeOf(new Error(message), 'walmart');
    return `${o.outcome}:${o.code}:${o.pause}`;
  };
  // The texts are the ones the uploader and the page readers really use.
  const cases = {
    'Amazon CAPTCHA detected — please solve it and try again': 'requeue:captcha:captcha',
    'You are not logged into eBay. Open eBay.com, sign in, then retry listing.': 'requeue:ebay_signed_out:ebay_signed_out',
    'eBay category API failed (HTTP 401) — please log in to eBay and try again.': 'requeue:ebay_signed_out:ebay_signed_out',
    'Listing limit reached (10/10)': 'requeue:limit:limit',
    'eBay rejected listing draft: You have reached your selling limit': 'requeue:ebay_limit:ebay_limit',
    'VeRO risk: this product matches protected brand(s): Nike. Listing it may get': 'skipped:brand:null',
    'Brand safety (VeRO) check could not run (timeout). The listing was NOT uploaded.': 'failed:check_failed:null',
    'Duplicate: you already listed this product (ASIN X) 1/2/2026.': 'skipped:duplicate:null',
    'Duplicate check could not run (x). The listing was NOT uploaded.': 'failed:check_failed:null',
    'This supplier item is Renewed, but SellerSuit can only list items as New. It was not uploaded.': 'skipped:not_new:null',
    'No sellable variations: every variation is out of stock, deleted, or has no verified price.': 'skipped:out_of_stock:null',
    'eBay Final Price ($5) is below the Supplier Price ($9). Recalculate': 'failed:below_cost:null',
    'eBay Final Price is equal to the original Supplier Price. Please': 'failed:below_cost:null',
    'eBay Final Price is missing. Please calculate the final price before uploading.': 'failed:no_price:null',
    'All 7 product image uploads to eBay failed — listing aborted.': 'failed:photos:null',
    'No eBay categories found — make sure you are logged into eBay.com and try again.': 'failed:no_category:null',
    'eBay rejected listing draft: Title is not allowed': 'failed:ebay_refused:null',
    'Bulk item stopped before eBay was contacted.': 'requeue:interrupted:null',
    'x is not a function': 'failed:unexpected:null',
  };
  for (const [message, expected] of Object.entries(cases)) {
    test(message.slice(0, 60), () => assert.equal(end(message), expected));
  }
  test('names the brand and the supplier', () => {
    assert.match(Core.outcomeOf(new Error('VeRO risk: this product matches protected brand(s): Nike, Puma. Listing')).message, /Nike, Puma/);
    assert.match(Core.outcomeOf(new Error('CAPTCHA'), 'walmart').message, /Walmart asks you/);
  });
});

test('a draft that is missing from the dashboard is not reported as plain success', () => {
  const r = { success: true, draftId: '5', listingId: null };
  assert.equal(Core.uploadOutcome({ ...r, syncOk: false }, 'amazon').code, 'not_saved');
  assert.equal(Core.uploadOutcome({ ...r, syncOk: true }, 'amazon').code, null);
});

test('robot checks are seen from the address', () => {
  assert.ok(Core.isBotPage('https://www.walmart.com/blocked?url=x'));
  assert.ok(Core.isBotPage('https://www.amazon.com/errors/validateCaptcha'));
  assert.ok(!Core.isBotPage('https://www.walmart.com/ip/1'));
});

test('every error the supplier pages can report has a plain reason', () => {
  const expected = {
    'Cannot find buybox': 'page_failed',
    'Walmart __NEXT_DATA__ product JSON not found': 'page_failed',
    'Walmart product parse failed': 'page_failed',
    'Not an AliExpress product page': 'page_failed',
    'AliExpress product title not found': 'page_failed',
    'Could not repair JSON': 'page_failed',
    'No supplier adapter for this page': 'page_failed',
    'Could not read a price for any variation — reload the Amazon page and scan again': 'no_price',
    'This product is low on quantity': 'out_of_stock',
    'Zero variations found': 'out_of_stock',
    'Failed to fetch': 'connection',
  };
  for (const [text, code] of Object.entries(expected)) {
    const r = Core.outcomeOf(new Error(text), 'amazon');
    assert.equal(r.code, code, text);
    assert.ok(!r.message.includes(text), `the seller sees our words, not "${text}"`);
  }
});
