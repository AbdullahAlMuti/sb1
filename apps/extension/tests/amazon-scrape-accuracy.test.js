// amazon-scrape-accuracy.test.js — locks the "never guess" scrape contract:
// no placeholder/parent prices on variants, payable-price selector priority,
// every variant attempted (no 24 cap), exact variant-image match, host-based
// currency, parsed shipping cost, A+ description fallback.
// Run: node --test apps/extension/tests/amazon-scrape-accuracy.test.js

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { makeWindow, loadInto } from './helpers/load-global.js';

function load(doc, location) {
  const win = makeWindow();
  win.document = doc;
  win.location = location || { origin: 'https://www.amazon.com', hostname: 'www.amazon.com', href: 'https://www.amazon.com/dp/B0AAA11111', pathname: '/dp/B0AAA11111' };
  loadInto(win, 'content_scripts/amazon-scraper-v2.js');
  return win.SsAmazonScraperV2;
}

// ── tiny fake DOM element ────────────────────────────────────────────────────
function priceEl({ cls = 'a-price', text, strike = false, inside = [] }) {
  return {
    className: cls,
    textContent: text,
    getAttribute: (a) => (a === 'data-a-strike' && strike ? 'true' : null),
    querySelector: (sel) => (sel === '.a-offscreen' ? { textContent: text } : null),
    closest: (sel) => (inside.some(id => sel.includes(id)) ? {} : null),
  };
}

function docWithPrices(map) {
  return {
    body: { innerText: '' },
    querySelector: () => null,
    querySelectorAll: (sel) => map[sel] || [],
  };
}

describe('_getBuyboxFromDom — payable price only', () => {
  test('priceToPay wins even when a struck-through list price comes first in the DOM', () => {
    const list = priceEl({ cls: 'a-price a-text-price', text: '$49.99', strike: true, inside: ['#corePrice_feature_div'] });
    const pay = priceEl({ cls: 'a-price priceToPay', text: '$29.99', inside: ['#corePrice_feature_div'] });
    const doc = docWithPrices({
      '.priceToPay': [pay],
      '#corePrice_feature_div .a-price': [list, pay],
      '.a-price': [list, pay],
    });
    assert.equal(load(doc)._internals._getBuyboxFromDom().priceAmount, 29.99);
  });

  test('struck-through price is skipped when it is the first generic match', () => {
    const list = priceEl({ cls: 'a-price a-text-price', text: '$49.99', strike: true, inside: ['#corePrice_feature_div'] });
    const pay = priceEl({ cls: 'a-price', text: '$31.50', inside: ['#corePrice_feature_div'] });
    const doc = docWithPrices({ '#corePrice_feature_div .a-price': [list, pay] });
    assert.equal(load(doc)._internals._getBuyboxFromDom().priceAmount, 31.5);
  });

  test('per-unit price is ignored', () => {
    const unit = priceEl({ cls: 'a-price a-text-price', text: '$0.50', inside: ['.pricePerUnit', '#corePrice_feature_div'] });
    const pay = priceEl({ cls: 'a-price', text: '$12.00', inside: ['#corePrice_feature_div'] });
    const doc = docWithPrices({ '#corePrice_feature_div .a-price': [unit, pay] });
    assert.equal(load(doc)._internals._getBuyboxFromDom().priceAmount, 12);
  });

  test('a generic .a-price outside the buybox (sponsored widget) is never used', () => {
    const sponsored = priceEl({ cls: 'a-price', text: '$7.77', inside: [] });
    const doc = docWithPrices({ '.a-price': [sponsored] });
    assert.equal(load(doc)._internals._getBuyboxFromDom(), null);
  });

  test('legacy apexPriceToPay carrying a-text-price is still payable', () => {
    const pay = priceEl({ cls: 'a-price a-text-price apexPriceToPay', text: '$18.25', inside: ['#corePrice_desktop'] });
    const doc = docWithPrices({ '.apexPriceToPay': [pay] });
    assert.equal(load(doc)._internals._getBuyboxFromDom().priceAmount, 18.25);
  });
});

describe('currency + shipping', () => {
  test('bare $ resolves by storefront host', () => {
    const doc = docWithPrices({});
    const ca = load(doc, { hostname: 'www.amazon.ca', origin: 'https://www.amazon.ca', href: '', pathname: '' });
    assert.equal(ca._internals._resolveCurrency('$'), 'CAD');
    const au = load(doc, { hostname: 'www.amazon.com.au', origin: '', href: '', pathname: '' });
    assert.equal(au._internals._resolveCurrency('$'), 'AUD');
    const us = load(doc);
    assert.equal(us._internals._resolveCurrency('$'), 'USD');
    assert.equal(us._internals._resolveCurrency('£'), 'GBP');
  });

  // Amazon.com shows these to visitors from other countries.
  test('a currency named by its code is kept, and an unknown sign is never taken for USD', () => {
    const us = load(docWithPrices({}))._internals;
    assert.equal(us._resolveCurrency('BDT'), 'BDT');
    assert.equal(us._resolveCurrency('₺'), '₺');
    const pay = priceEl({ cls: 'a-price priceToPay', text: 'BDT 2,300.00' });
    const parts = { '.a-price-symbol': 'BDT\u00a0', '.a-offscreen': 'BDT 2,300.00', '.a-price-whole': '2,300.', '.a-price-fraction': '00' };
    pay.querySelector = (sel) => (parts[sel] ? { textContent: parts[sel] } : null);
    const page = load(docWithPrices({ '.priceToPay': [pay] }))._internals;
    const { priceAmount, currencySymbol } = page._getBuyboxFromDom();
    assert.deepEqual([priceAmount, page._resolveCurrency(currencySymbol)], [2300, 'BDT']);
  });

  test('shipping cost parsed from the delivery message', () => {
    const { _parseShippingCost } = load(docWithPrices({}))._internals;
    assert.equal(_parseShippingCost('$6.99 delivery Thursday, November 19'), 6.99);
    assert.equal(_parseShippingCost('FREE delivery Friday, November 20'), 0);
    assert.equal(_parseShippingCost('FREE delivery Friday, November 20. Order within 5 hrs 3 mins. Or Prime members get FREE delivery Tomorrow.'), 0);
    assert.equal(_parseShippingCost('Delivery Friday'), null);
    assert.equal(_parseShippingCost(''), null);
  });

  test('free delivery with a condition is not free', () => {
    const { _parseShippingCost } = load(docWithPrices({}))._internals;
    for (const text of [
      'FREE delivery Friday, November 20 on orders shipped by Amazon over $35',
      'FREE delivery Friday, November 20 on orders shipped by Amazon over $35. Or fastest delivery Tomorrow, November 17. Order within 5 hrs',
      'FREE delivery Friday on your first order',
      'FREE delivery Tomorrow for Prime members',
      'Prime members get FREE delivery Tomorrow',
      'FREE Shipping on eligible orders',
    ]) assert.equal(_parseShippingCost(text), null, text);
  });
});

describe('_imageForVariant — exact match only', () => {
  const tw = {
    dimensions: ['color_name'],
    visualDimensions: ['color_name'],
    variationDisplayLabels: { color_name: 'Color' },
  };
  const map = {
    'Light Green': [{ hiRes: 'https://m.media-amazon.com/images/I/green1.jpg' }, { hiRes: 'https://m.media-amazon.com/images/I/green2.jpg' }],
    'Navy': [{ hiRes: 'https://m.media-amazon.com/images/I/navy1.jpg' }],
  };

  test('"Light Blue" does not borrow the "Light Green" photos', () => {
    const { _imageForVariant } = load(docWithPrices({}))._internals;
    const r = _imageForVariant(tw, { Color: { productName: 'Light Blue' } }, map);
    assert.equal(r.img, undefined);
    assert.deepEqual(r.images, []);
  });

  test('exact (case-insensitive) match returns every image of that color', () => {
    const { _imageForVariant } = load(docWithPrices({}))._internals;
    const r = _imageForVariant(tw, { Color: { productName: 'light green' } }, map);
    assert.equal(r.img, 'https://m.media-amazon.com/images/I/green1.jpg');
    assert.equal(r.images.length, 2);
  });
});

// ── full scan with a twister, stubbed document ───────────────────────────────
function twisterScript(n) {
  const display = {};
  const dimMap = {};
  for (let i = 0; i < n; i++) {
    const asin = 'B0VAR' + String(i).padStart(5, '0');
    display[asin] = ['Color ' + i];
    dimMap[String(i)] = asin;
  }
  return `var dataToReturn = {
    "dimensionToAsinMap" : ${JSON.stringify(dimMap)},
    "parentAsin" : "B0PARENT000",
    "dimensionValuesDisplayData" : ${JSON.stringify(display)},
    "dimensionsDisplay" : ["Color"],
    "dimensions" : ["color_name"],
    "variationDisplayLabels" : {"color_name":"Color"},
    "visualDimensions" : ["color_name"]
  }; twister-js-init-dpx-data`;
}

function scanDoc({ n, pageBuybox, iframePrice }) {
  let frames = 0;
  const variantDoc = (asin) => ({
    body: {},
    querySelector(sel) {
      if (sel.includes('input#ASIN')) return { value: asin };
      if (sel === '.twister-plus-buying-options-price-data') {
        const price = iframePrice(asin);
        return price == null ? null
          : { textContent: JSON.stringify({ desktop_buybox_group_1: [{ asin, priceAmount: price, currencySymbol: '$' }] }) };
      }
      return null;
    },
    querySelectorAll: () => [],
  });
  const doc = {
    body: { innerText: '', appendChild() {} },
    createElement() {
      frames++;
      const fr = { style: {}, src: '', setAttribute() {}, remove() {} };
      Object.defineProperty(fr, 'contentDocument', {
        get() {
          const m = fr.src.match(/\/dp\/([A-Z0-9]+)/);
          return m ? variantDoc(m[1]) : null;
        },
      });
      return fr;
    },
    querySelector(sel) {
      if (sel.includes('input#ASIN')) return { value: 'B0PARENT000' };
      if (sel === '.twister-plus-buying-options-price-data') {
        return pageBuybox == null ? null
          : { textContent: JSON.stringify({ desktop_buybox_group_1: [{ asin: 'B0PARENT000', priceAmount: pageBuybox, currencySymbol: '$' }] }) };
      }
      if (sel === '#productTitle') return { textContent: 'Test Product' };
      return null;
    },
    querySelectorAll(sel) {
      if (sel === 'script') return [{ textContent: twisterScript(n) }];
      return [];
    },
  };
  return { doc, frameCount: () => frames };
}

describe('scrapeProductWithVariants — no fabricated variant prices', () => {
  test('all 40 variants are attempted and get their OWN price (no 24 cap)', async () => {
    const { doc, frameCount } = scanDoc({
      n: 40, pageBuybox: 10,
      iframePrice: (asin) => 20 + Number(asin.slice(-2)),
    });
    const p = await load(doc).scrapeProductWithVariants({ allowLowQty: true });
    assert.equal(p.variants.length, 40);
    assert.equal(frameCount(), 40);
    assert.ok(p.variants.every(v => v.priceVerified === true));
    assert.equal(p.variants[39].price, 59);
    assert.equal(p.unverifiedVariantCount, 0);
  });

  test('a variant whose page shows no offer stays price:null — never parent price, never 999', async () => {
    const { doc } = scanDoc({
      n: 3, pageBuybox: 10,
      iframePrice: (asin) => (asin.endsWith('1') ? null : 25),
    });
    const p = await load(doc).scrapeProductWithVariants({ allowLowQty: true, variantTimeoutMs: 500 });
    const bad = p.variants.find(v => v.supplierVariantId.endsWith('1'));
    assert.equal(bad.price, null);
    assert.equal(bad.priceVerified, false);
    assert.equal(p.unverifiedVariantCount, 1);
    assert.ok(p.variants.every(v => v.price !== 999 && v.price !== 10));
  });

  test('when no variant price can be read the scan fails loudly', async () => {
    const { doc } = scanDoc({ n: 2, pageBuybox: null, iframePrice: () => null });
    await assert.rejects(
      () => load(doc).scrapeProductWithVariants({ allowLowQty: true, variantTimeoutMs: 450 }),
      /Could not read a price for any variation/
    );
  });

  test('total time budget stops the tier; the rest are unverified, scan still returns', async () => {
    const { doc } = scanDoc({
      n: 6, pageBuybox: 10,
      // first two resolve instantly, the rest never hydrate
      iframePrice: (asin) => (Number(asin.slice(-1)) < 2 ? 30 : null),
    });
    const p = await load(doc).scrapeProductWithVariants({ allowLowQty: true, variantBudgetMs: 900, variantTimeoutMs: 450 });
    assert.equal(p.variants.filter(v => v.priceVerified).length, 2);
    assert.equal(p.unverifiedVariantCount, 4);
  });
});

// Must Sell shows this to sellers: "not read" must never become "out of stock".
describe('variations that could not be read', () => {
  /** Three variations: the one on the screen is priced but sold out. */
  const scan = async (availabilityOfOthers) => {
    const { doc } = scanDoc({ n: 3, pageBuybox: 10, iframePrice: () => null });
    const asin = 'B0VAR00000';
    const availability = (text) => ({ querySelector: () => null, innerText: text });
    const onPage = doc.querySelector;
    doc.querySelector = (sel) => {
      if (sel.includes('input#ASIN')) return { value: asin };
      if (sel === '#availability') return availability('Temporarily out of stock.');
      const el = onPage(sel);
      return el && sel.startsWith('.twister-plus') ? { textContent: el.textContent.replace('B0PARENT000', asin) } : el;
    };
    const { createElement } = doc;
    doc.createElement = () => {
      const frame = createElement();
      const inner = Object.getOwnPropertyDescriptor(frame, 'contentDocument').get;
      return Object.defineProperty({ style: {}, src: '', setAttribute() {}, remove() {} }, 'contentDocument', {
        get() {
          if (availabilityOfOthers === null) return null; // the page never loads
          const page = inner.call(frame) || {};
          return { ...page, body: {}, querySelectorAll: () => [], querySelector: (sel) => {
            if (sel.includes('input#ASIN')) return { value: this.src.match(/\/dp\/([A-Z0-9]+)/)[1] };
            return sel === '#availability' && availabilityOfOthers ? availability(availabilityOfOthers) : null;
          } };
        },
      });
    };
    const raw = await load(doc).scrapeProductWithVariants({ minQty: 0, allowLowQty: true, variantTimeoutMs: 300 });
    const win = makeWindow();
    for (const file of ['suppliers/core/supplier-adapter.js', 'suppliers/core/registry.js', 'suppliers/amazon/adapter.js', 'background/bulk-core.js']) loadInto(win, file);
    assert.deepEqual(raw.variants.map((v) => [v.price, v.priceVerified, v.quantity]), [[10, true, 0], [null, false, 0], [null, false, 0]]);
    assert.ok(raw.variants.every((v) => !Object.keys(v).some((key) => key.startsWith('_'))));
    return win.SSBulkCore.readingOf(win.SSAmazonAdapter.normalize(raw)).stockState;
  };

  test('pages that did not load: unknown', async () => assert.equal(await scan(null), null));
  test('pages without a price that say nothing about stock: unknown', async () => assert.equal(await scan(''), null));
  test('pages that say it is unavailable: out of stock', async () => assert.equal(await scan('Currently unavailable.'), 'out_of_stock'));
});

// The Bulk Lister skips a product when every variation is sold out. A price without a clear word about stock is not that.
describe('variations with a price that are not in stock', () => {
  const ends = async (shown, others) => {
    const { doc } = scanDoc({ n: 3, pageBuybox: 10, iframePrice: () => 25 });
    const says = (page, asin, text) => {
      const onPage = page.querySelector;
      return { ...page, querySelector: (sel) => {
        if (sel.includes('input#ASIN')) return { value: asin };
        if (sel === '#availability') return { querySelector: () => null, innerText: text };
        const el = onPage(sel);
        return el && sel.startsWith('.twister-plus') ? { textContent: el.textContent.replace('B0PARENT000', asin) } : el;
      } };
    };
    const { createElement } = doc;
    const page = says(doc, 'B0VAR00000', shown);
    page.createElement = () => {
      const frame = createElement();
      const inner = Object.getOwnPropertyDescriptor(frame, 'contentDocument').get;
      return Object.defineProperty({ style: {}, src: '', setAttribute() {}, remove() {} }, 'contentDocument', {
        get() { frame.src = this.src; return says(inner.call(frame), this.src.match(/\/dp\/([A-Z0-9]+)/)[1], others); },
      });
    };
    const product = await load(page).scrapeProductWithVariants({ minQty: 0, allowLowQty: true, variantTimeoutMs: 300 });
    assert.deepEqual(product.variants.map((v) => [v.price, v.priceVerified]), [[10, true], [25, true], [25, true]]);
    const { SSBulkCore } = loadInto(makeWindow(), 'background/bulk-core.js');
    try {
      SSBulkCore.checkProduct({ ...product, images: ['https://x/1.jpg'] }, { supplier: 'amazon', supplierItemId: 'B0VAR00000' });
      return 'ok';
    } catch (err) { return err.bulk.code; }
  };

  test('every page says out of stock: skipped', async () => assert.equal(await ends('Temporarily out of stock.', 'Currently unavailable.'), 'out_of_stock'));
  test('one can be bought: not skipped', async () => assert.equal(await ends('Temporarily out of stock.', 'In Stock'), 'ok'));
  test('words we do not know: not skipped', async () => assert.equal(await ends('Ships in 3 to 5 weeks.', 'Order now, delivery in May.'), 'ok'));
});

describe('_baseFields — description fallbacks', () => {
  test('A+ content is used when #productDescription is empty', () => {
    const doc = {
      body: { innerText: '' },
      querySelector: (sel) => (sel === '#productTitle' ? { textContent: 'T' } : null),
      querySelectorAll: (sel) => (sel.startsWith('#aplus')
        ? [{ textContent: 'Built from recycled aluminium.' }, { textContent: 'Built from recycled aluminium.' }, { textContent: 'Fits most 15 inch laptops.' }]
        : []),
    };
    const base = load(doc)._internals._baseFields();
    assert.equal(base.description, 'Built from recycled aluminium. Fits most 15 inch laptops.');
  });
});

// ── fetch tier: server-rendered variant pages carry their own buybox ─────────
describe('fetch tier — variant prices without iframes', () => {
  function withFetchStubs(pageFor, fn) {
    const prevFetch = globalThis.fetch;
    const prevParser = globalThis.DOMParser;
    let calls = 0;
    globalThis.fetch = async (url) => {
      calls++;
      const asin = String(url).match(/\/dp\/([A-Z0-9]+)/)[1];
      return { ok: true, status: 200, text: async () => asin };
    };
    globalThis.DOMParser = class { parseFromString(asin) { return pageFor(asin); } };
    return fn(() => calls).finally(() => {
      globalThis.fetch = prevFetch;
      globalThis.DOMParser = prevParser;
    });
  }
  const page = (asin, price, { captcha = false } = {}) => ({
    body: {},
    querySelector(sel) {
      if (sel.includes('validateCaptcha')) return captcha ? {} : null;
      if (sel.includes('input#ASIN')) return { value: asin };
      if (sel === '.twister-plus-buying-options-price-data') {
        return price == null ? null
          : { textContent: JSON.stringify({ desktop_buybox_group_1: [{ priceAmount: price, currencySymbol: '$' }] }) };
      }
      return null;
    },
    querySelectorAll: () => [],
  });

  test('prices every variant by fetch and never opens an iframe', async () => {
    const { doc, frameCount } = scanDoc({ n: 30, pageBuybox: 10, iframePrice: () => null });
    await withFetchStubs((asin) => page(asin, 40 + Number(asin.slice(-2))), async (calls) => {
      const p = await load(doc).scrapeProductWithVariants({ allowLowQty: true });
      assert.equal(calls(), 30);
      assert.equal(frameCount(), 0);
      assert.ok(p.variants.every(v => v.priceVerified));
      assert.equal(p.variants[29].price, 69);
    });
  });

  test('a CAPTCHA response stops the tier — remaining variants stay unverified', async () => {
    const { doc } = scanDoc({ n: 8, pageBuybox: 10, iframePrice: () => null });
    let served = 0;
    await withFetchStubs((asin) => (++served > 2 ? page(asin, null, { captcha: true }) : page(asin, 33)), async () => {
      const p = await load(doc).scrapeProductWithVariants({ allowLowQty: true, variantTimeoutMs: 300, variantBudgetMs: 700 });
      assert.equal(p.variants.filter(v => v.priceVerified).length, 2);
      assert.equal(p.variantScanBlocked, true);
    });
  });
});

// Live finding (iPhone 11 Renewed, 4 dimensions): colorImages keys are
// "<Size> <Color>" ("128GB (PRODUCT) RED") and visualDimensions is absent, so
// a colour-only key matched nothing and NO variant got an image.
describe('_imageForVariant — compound colorImages keys', () => {
  const tw = {
    dimensions: ['size_name', 'color_name', 'service_provider', 'product_grade'],
    visualDimensions: null,
    variationDisplayLabels: { size_name: 'Size', color_name: 'Color', service_provider: 'Service provider', product_grade: 'Product grade' },
  };
  const map = {
    initial: [{ hiRes: 'https://m.media-amazon.com/images/I/init.jpg' }],
    '128GB (PRODUCT) RED': [{ hiRes: 'https://m.media-amazon.com/images/I/red128.jpg' }],
    '256GB Black': [{ hiRes: 'https://m.media-amazon.com/images/I/black256.jpg' }],
  };
  const attrs = (size, color) => ({
    Size: { productName: size }, Color: { productName: color },
    'Service provider': { productName: 'Unlocked' }, 'Product grade': { productName: 'Renewed' },
  });

  test('matches the size+colour key exactly and groups pictures by Color', () => {
    const { _imageForVariant } = load(docWithPrices({}))._internals;
    const r = _imageForVariant(tw, attrs('128GB', '(PRODUCT) RED'), map);
    assert.equal(r.img, 'https://m.media-amazon.com/images/I/red128.jpg');
    assert.equal(r.imgProp, 'Color');
  });

  test('a combination with no key gets no image (never a neighbour\'s)', () => {
    const { _imageForVariant } = load(docWithPrices({}))._internals;
    const r = _imageForVariant(tw, attrs('64GB', 'Black'), map);
    assert.equal(r.img, undefined);
  });
});

describe('parent price follows the page the user is on', () => {
  test('product.price is the CURRENT asin variant, not the first verified one', async () => {
    const { doc } = scanDoc({ n: 4, pageBuybox: 10, iframePrice: (asin) => 50 + Number(asin.slice(-1)) });
    // make variant #2 the page's current ASIN
    const origQS = doc.querySelector.bind(doc);
    doc.querySelector = (sel) => (sel.includes('input#ASIN') ? { value: 'B0VAR00002' } : origQS(sel));
    const p = await load(doc).scrapeProductWithVariants({ allowLowQty: true });
    assert.equal(p.asin, 'B0VAR00002');
    assert.equal(p.price, 10); // the live buybox of the page being viewed
  });
});

// Live finding: an "Amazon Renewed" (refurbished) item was scraped with
// condition 'New' and would be listed on eBay as New.
describe('_detectCondition', () => {
  test('renewed / refurbished / used signals are detected', () => {
    const { _detectCondition } = load(docWithPrices({}))._internals;
    assert.equal(_detectCondition('Apple iPhone 11, 64GB, PRODUCT RED - Unlocked (Renewed)', 'Visit the Amazon Renewed Store', ''), 'Refurbished');
    assert.equal(_detectCondition('Dell Latitude Laptop (Refurbished)', '', ''), 'Refurbished');
    assert.equal(_detectCondition('Kindle Paperwhite', '', 'Used - Like New'), 'Used');
    assert.equal(_detectCondition('Kindle Paperwhite', '', 'Refurbished - Excellent'), 'Refurbished');
  });
  test('ordinary new items stay New (no false positives on the word "new")', () => {
    const { _detectCondition } = load(docWithPrices({}))._internals;
    assert.equal(_detectCondition('Stainless Steel Water Bottle 24oz', 'Visit the Acme Store', 'In Stock'), 'New');
    assert.equal(_detectCondition('Renewal Serum for Used Look Jeans Dye', 'Brand: Acme', ''), 'New');
  });
});

// Live finding 2026-11-12: after ~130 variant fetches in a few minutes Amazon
// served its "We're noticing unusual browser activity — I am human" checkpoint
// (/checkpoint/continue). The fetch tier did not recognise it and would have
// kept requesting.
describe('Amazon bot checkpoint', () => {
  test('_isBotCheck recognises the checkpoint by URL and by page text', () => {
    const { _isBotCheck } = load(docWithPrices({}))._internals;
    const blank = { querySelector: () => null, body: { textContent: '' } };
    assert.equal(_isBotCheck(blank, 'https://www.amazon.com/checkpoint/continue?token=x'), true);
    assert.equal(_isBotCheck(blank, 'https://www.amazon.com/errors/validateCaptcha'), true);
    assert.equal(_isBotCheck({ querySelector: () => null, body: { textContent: "We're noticing unusual browser activity" } }, 'https://www.amazon.com/dp/B0AAA11111'), true);
    assert.equal(_isBotCheck({ querySelector: (s) => (s.includes('validateCaptcha') ? {} : null), body: { textContent: '' } }, ''), true);
    assert.equal(_isBotCheck(blank, 'https://www.amazon.com/dp/B0AAA11111'), false);
  });

  test('a checkpoint redirect stops the fetch tier and flags the scan', async () => {
    const { doc } = scanDoc({ n: 6, pageBuybox: 10, iframePrice: () => null });
    const prevFetch = globalThis.fetch, prevParser = globalThis.DOMParser;
    let calls = 0;
    globalThis.fetch = async () => { calls++; return { ok: true, status: 200, url: 'https://www.amazon.com/checkpoint/continue?token=t', text: async () => '' }; };
    globalThis.DOMParser = class { parseFromString() { return { querySelector: () => null, querySelectorAll: () => [], body: { textContent: '' } }; } };
    try {
      await assert.rejects(
        () => load(doc).scrapeProductWithVariants({ allowLowQty: true, variantTimeoutMs: 300, variantBudgetMs: 600 }),
        /Amazon CAPTCHA|unusual activity/i
      );
      assert.ok(calls <= 2, `kept requesting after the checkpoint (${calls} calls)`);
    } finally { globalThis.fetch = prevFetch; globalThis.DOMParser = prevParser; }
  });
});

describe('stock number', () => {
  const page = (availability) => ({
    body: { innerText: '' },
    querySelector(sel) {
      if (sel === '#availability') return { querySelector: () => null, innerText: availability };
      if (sel === '#productTitle') return { textContent: 'Test Product' };
      if (sel === 'select[name="quantity"]') return { querySelectorAll: () => [{ value: '1' }, { value: '30' }] };
      return null;
    },
    querySelectorAll: () => [],
  });

  test('only the number Amazon writes counts', () => {
    const { _stockLeft } = load(docWithPrices({}))._internals;
    assert.equal(_stockLeft('Only 3 left in stock - order soon.'), 3);
    assert.equal(_stockLeft('Only 12 left in stock (more on the way).'), 12);
    for (const text of ['In Stock', '', 'Usually ships within 2 to 3 days', 'Currently unavailable.']) assert.equal(_stockLeft(text), null, text);
  });

  test('the product carries it, and never the quantity picker', async () => {
    for (const scan of ['scrapeProductWithVariants', 'scrapeSingleProduct']) {
      assert.equal((await load(page('Only 3 left in stock - order soon.'))[scan]()).stockCount, 3, scan);
      const plenty = await load(page('In Stock'))[scan]();
      assert.deepEqual([plenty.stockCount, plenty.quantity, plenty.inStock], [null, 30, true], scan);
    }
  });
});
