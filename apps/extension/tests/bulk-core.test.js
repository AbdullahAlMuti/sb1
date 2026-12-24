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

  test('a price that is not certainly in US dollars is refused', () => {
    for (const currency of [null, '', '$', 'XXX']) assert.equal(ends({ currency }), 'failed:not_usd', String(currency));
    assert.equal(ends({ currency: undefined }), 'ok', 'this reader never says it');
    assert.equal(ends({ currency: 'usd' }), 'ok');
    assert.equal(ends({ currency: null, price: 0 }), 'failed:no_price', 'no price, so nothing to say about its currency');
    assert.throws(() => Core.checkProduct({ ...good, currency: null }, { ...item, supplier: 'aliexpress' }),
      /^Error: AliExpress did not show the currency\. Set it to US dollars, then try again\.$/);
  });

  test('the currency of every variation that would be listed counts', () => {
    const variation = (more) => ({ price: 5, quantity: 1, currency: 'USD', ...more });
    const ending = (second, currency = 'USD') => ends({ currency, hasVariants: true, variants: [variation(), variation(second)] });
    assert.equal(ending({}), 'ok');
    assert.equal(ending({}, null), 'ok', 'each variation says it');
    assert.equal(ending({ currency: 'BDT' }), 'failed:not_usd');
    assert.equal(ending({ currency: 'XXX' }), 'failed:not_usd');
    assert.equal(ending({ currency: null }, null), 'failed:not_usd');
    assert.equal(ending({ currency: 'BDT', quantity: 0 }), 'ok', 'sold out, so not listed');
    assert.equal(ending({ currency: 'BDT', priceVerified: false }), 'ok', 'not read, so not listed');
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

describe('sold out, in the words of each supplier', () => {
  const several = (...variants) => ({ inStock: undefined, hasVariants: true, variants });
  const single = (said) => ({ inStock: undefined, ...said });

  test('a single product is skipped', () => {
    for (const said of [
      { inStock: false, quantity: 30 }, // Amazon
      { quantity: 0, stockState: 'out_of_stock' }, // Walmart
      { stockCount: 0 }, // AliExpress
      { hasVariants: false, stockCount: 0, variants: [{ quantity: 0, stockCount: 0 }] },
    ]) assert.equal(ends(single(said)), 'skipped:out_of_stock', JSON.stringify(said));
  });

  test('variations: skipped only when every one is sold out', () => {
    const walmart = { price: '5', priceVerified: true, quantity: 0, stockState: 'out_of_stock' };
    const aliexpress = { price: 5, quantity: 0, stockCount: 0 };
    assert.equal(ends(several(walmart, walmart)), 'skipped:out_of_stock');
    assert.equal(ends(several(aliexpress, aliexpress)), 'skipped:out_of_stock');
    assert.equal(ends(several(walmart, { ...walmart, quantity: 1, stockState: 'in_stock' })), 'ok');
    assert.equal(ends(several(aliexpress, { price: 5, quantity: 1, stockCount: null })), 'ok');
  });

  test('a page that does not say is not sold out', () => {
    assert.equal(ends(single({ quantity: 1, stockState: null })), 'ok');
    assert.equal(ends(several({ price: 5, quantity: 0, stockState: 'out_of_stock' }, { price: 5, quantity: 1, stockState: null })), 'ok');
    assert.equal(ends(several({ price: 5, quantity: 0, priceVerified: true }, { price: null, quantity: 0, priceVerified: false })), 'ok', 'one was not read');
  });

  test('Amazon says in stock but no price was read: a price the seller confirmed still counts', () => {
    const unread = Core.applyOverrides({ ...good, price: 0, quantity: 0 }, { price: 40 });
    assert.equal(ends(unread, { priceConfirmed: true }), 'ok');
    assert.equal(ends(unread), 'failed:no_price');
  });
});

describe('what goes into the draft', () => {
  const variants = [
    { attrs: { Size: { productName: '7' } }, price: 20, finalPrice: 31, stockState: 'in_stock' },
    { attrs: { Size: { productName: '8' } }, price: 12, finalPrice: 24, stockState: 'out_of_stock' },
    { attrs: { Size: { productName: '9' } }, price: 14, finalPrice: 26, stockState: 'in_stock' },
  ];
  test('sold-out variations are left out', () => {
    const out = Core.leaveOutSoldOut({ ...good, hasVariants: true, variants });
    assert.deepEqual(out.variants.map((v) => v.inStock), [undefined, false, undefined]);
    assert.equal(variants[1].inStock, undefined, 'the reading itself is not changed');
  });
  test('the draft has the variations the Must Sell card counts, for every supplier', () => {
    const win = makeWindow();
    loadInto(win, 'common/sku-engine.js');
    loadInto(win, 'common/ebay-listing-api.js');
    const soldOut = { amazon: { quantity: 0, inStock: false }, walmart: { quantity: 0, stockState: 'out_of_stock' }, aliexpress: { quantity: 0, stockCount: 0 } };
    for (const [supplier, gone] of Object.entries(soldOut)) {
      const size = (productName, more) => ({ attrs: { Size: { productName } }, price: 20, finalPrice: 31, ebayPrice: 31, quantity: 1, supplierVariantId: productName, ...more });
      const read = { ...good, supplier, sourceId: '1', images: ['https://x/1.jpg'], hasVariants: true, variants: [size('7'), size('8', gone), size('9'), size('10', { price: null, priceVerified: false })] };
      const draft = win.EbayListingApiHelper.adaptProduct(Core.leaveOutSoldOut(read));
      assert.equal(draft.prod_variations.length, 2, supplier);
      assert.equal(Core.readingOf(read).variationCount, 2, supplier);
    }
  });
  test('when one is left, the draft says which one', () => {
    const out = Core.leaveOutSoldOut({ ...good, specs: { Brand: 'X' }, hasVariants: true, variants: variants.slice(0, 2) });
    assert.deepEqual(out.specs, { Brand: 'X', Size: '7' });
  });
  test('the dashboard hears the lowest price that was used, and how many', () => {
    const { supplierPrice, ebayPrice, variationCount } = Core.summarizeProduct(Core.leaveOutSoldOut({ ...good, price: 12, finalPrice: 24, hasVariants: true, variants }));
    assert.deepEqual([supplierPrice, ebayPrice, variationCount], [14, 26, 2]);
  });
});

test('a page for another product is recognised', () => {
  assert.equal(Core.isWrongPage({ asin: 'B0OTHER000' }, item), true);
  assert.equal(Core.isWrongPage({ asin: 'b0aaaaaaaa' }, item), false);
  assert.equal(Core.isWrongPage({ asin: 'B0PARENT00', variants: [{ supplierVariantId: 'B0AAAAAAAA' }] }, item), false);
  assert.equal(Core.isWrongPage({ sourceId: '9', url: 'https://www.walmart.com/ip/123' }, { supplier: 'walmart', supplierItemId: '123' }), false);
  assert.equal(Core.isWrongPage({ title: 'No number at all' }, item), false);
});

describe('what a page says, for Must Sell', () => {
  const read = (product) => Core.readingOf({ ...good, ...product });
  const several = (...variants) => ({ hasVariants: true, variants });

  test('a single product', () => {
    assert.deepEqual(Core.readingOf({
      title: 'Chair', asin: 'B0AAAAAAAA', parentAsin: 'B0PARENT00', price: '20.50', currency: 'USD', condition: 'New',
      images: ['https://x/1.jpg'], inStock: true, stockCount: 3, shippingCost: 4.99, rating: 4.5, reviewCount: 120, variants: [{ supplierVariantId: 'B0AAAAAAAA' }],
    }), {
      title: 'Chair', images: ['https://x/1.jpg'], supplierIds: ['B0AAAAAAAA', 'B0PARENT00'], priceMin: 20.5, priceMax: 20.5, currency: 'USD', condition: 'New',
      shippingCost: 4.99, stockState: 'in_stock', stockCount: 3, rating: 4.5, reviewCount: 120, variationCount: 1,
    });
  });

  test('what the page does not say stays empty', () => {
    const r = Core.readingOf({});
    for (const key of ['title', 'priceMin', 'priceMax', 'currency', 'condition', 'shippingCost', 'stockCount', 'rating', 'reviewCount']) assert.equal(r[key], null, key);
    assert.deepEqual([r.images, r.supplierIds], [[], []]);
  });

  test('the quantity picker is never shown as stock', () => assert.equal(read({ quantity: 30 }).stockCount, null));

  test('"Only 3 left" on a page with variations is about one of them', () => {
    assert.equal(read({ stockCount: 3, ...several({ price: 10, quantity: 1 }, { price: 20, quantity: 1 }) }).stockCount, null);
  });

  test('variations are counted together only when every number is known', () => {
    assert.equal(read(several({ price: 1, stockCount: 5 }, { price: 1, stockCount: 7 })).stockCount, 12);
    assert.equal(read(several({ price: 1, stockCount: 5 }, { price: 1, stockCount: null })).stockCount, null);
    assert.equal(read(several({ price: 1, stockCount: 5 }, { price: 1, stockCount: 0, quantity: 0 })).stockCount, 5);
  });

  test('prices come from the variations that would be listed', () => {
    const r = read(several({ price: 10 }, { price: '20' }, { price: 5, priceVerified: false }, { price: 3, inStock: false }, { price: null }, { price: 2, quantity: 0 }));
    assert.deepEqual([r.priceMin, r.priceMax, r.stockState, r.variationCount], [10, 20, 'in_stock', 2]);
  });

  test('every variation out of stock', () => {
    const r = read(several({ price: 10, inStock: false }, { price: 20, quantity: 0, stockCount: 0 }));
    assert.deepEqual([r.stockState, r.priceMin, r.priceMax, r.stockCount, r.variationCount], ['out_of_stock', null, null, null, 2]);
  });

  test('variations in stock without a price are not called out of stock', () => {
    const r = read(several({ price: null, priceVerified: false, quantity: 1 }, { price: 20, quantity: 0 }));
    assert.deepEqual([r.stockState, r.priceMin], ['in_stock', null]);
  });

  test('a variation that was not read is not sold out', () => {
    const unread = { price: null, priceVerified: false, quantity: 0 }; // as the Amazon readers give it
    const state = (...variants) => read(several(...variants)).stockState;
    assert.equal(state({ price: 10, priceVerified: true, quantity: 0 }, unread, unread), null);
    assert.equal(state({ price: 10, priceVerified: true, quantity: 2 }, unread), 'in_stock');
    assert.equal(state({ price: 10, priceVerified: true, quantity: 0 }, { ...unread, stockState: 'out_of_stock' }), 'out_of_stock');
  });

  test('what the page reader says about stock comes before its quantity', () => {
    assert.equal(read({ quantity: 1, stockState: null }).stockState, null);
    assert.equal(read(several({ price: 1, quantity: 1, stockState: null }, { price: 1, quantity: 0, stockState: 'out_of_stock' })).stockState, null);
    assert.equal(read(several({ price: 1, quantity: 1, stockState: null }, { price: 1, quantity: 1, stockState: 'in_stock' })).stockState, 'in_stock');
  });

  test('a single product out of stock, in the words of each supplier', () => {
    for (const said of [{ inStock: false }, { inStock: undefined, quantity: 0 }, { inStock: undefined, stockCount: 0 }]) {
      const r = read(said);
      assert.deepEqual([r.stockState, r.stockCount, r.priceMin], ['out_of_stock', null, null], JSON.stringify(said));
    }
  });

  test('unknown shipping stays unknown, free is 0', () => {
    assert.equal(read({ shippingCost: null }).shippingCost, null);
    assert.equal(read({}).shippingCost, null);
    assert.equal(read({ shippingCost: 0 }).shippingCost, 0);
  });

  test('a currency is a three-letter code of the price, or empty', () => {
    assert.equal(read({ currency: 'usd' }).currency, 'USD');
    for (const currency of ['$', 'US $', '', null, undefined]) assert.equal(read({ currency }).currency, null, String(currency));
    assert.equal(read({ price: 0, currency: 'USD' }).currency, null, 'no price, so no currency either');
    assert.equal(read({ currency: null, ...several({ price: 1, currency: 'USD' }, { price: 2, currency: 'USD' }) }).currency, 'USD');
    assert.equal(read(several({ price: 1, currency: 'USD' }, { price: 2, currency: 'CAD' })).currency, null, 'two currencies are not one range');
  });

  test('a sign the page reader could not name is sent as empty', () => assert.equal(read({ currency: 'XXX' }).currency, null));

  test('photos are full https links', () => {
    assert.deepEqual(read({ images: ['//ae01.alicdn.com/1.jpg', 'http://ae01.alicdn.com/2.jpg', 'https://x/3.jpg', 'data:image/png;base64,A', '/4.jpg', null] }).images,
      ['https://ae01.alicdn.com/1.jpg', 'https://ae01.alicdn.com/2.jpg', 'https://x/3.jpg']);
  });

  test('every number a listing of this product can be saved under', () => {
    assert.deepEqual(Core.readingOf({ asin: 'B0A', parentAsin: 'B0P', sourceId: 'B0P', ...several({ supplierVariantId: 'B0A' }, { supplierVariantId: 'B0B' }) }).supplierIds, ['B0A', 'B0P', 'B0B']);
    assert.deepEqual(Core.readingOf({ sourceId: 123, ...several({ supplierVariantId: '123' }, { supplierVariantId: '456' }) }).supplierIds, ['123', '456']);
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
    'AliExpress CAPTCHA detected — AliExpress is asking you to confirm you are human. Complete the check on AliExpress, then try again': 'requeue:captcha:captcha',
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
