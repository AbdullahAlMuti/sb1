import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeWindow, loadInto } from './helpers/load-global.js';

function fixture(name) {
  return readFileSync(join('tests', 'fixtures', name), 'utf8');
}

function makeElement(attrs = {}, textContent = '') {
  return {
    textContent,
    innerText: textContent,
    getAttribute(name) {
      return attrs[name] || null;
    },
    querySelector() {
      return null;
    },
  };
}

function makeDocument(html) {
  const scripts = Array.from(html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)).map(
    (match) => {
      const attrs = {};
      const attrText = match[1] || '';
      const type = attrText.match(/type=["']([^"']+)["']/i);
      if (type) attrs.type = type[1];
      return makeElement(attrs, match[2]);
    }
  );
  const metas = Array.from(html.matchAll(/<meta\s+([^>]+)>/gi)).map((match) => {
    const attrs = {};
    for (const attr of match[1].matchAll(/([a-z:-]+)=["']([^"']*)["']/gi)) attrs[attr[1]] = attr[2];
    return makeElement(attrs);
  });
  return {
    querySelectorAll(selector) {
      if (selector === 'script') return scripts;
      if (selector === 'img') return [];
      return [];
    },
    querySelector(selector) {
      const metaMatch = selector.match(/^meta\[(property|name)="([^"]+)"\]$/);
      if (metaMatch) {
        return metas.find((meta) => meta.getAttribute(metaMatch[1]) === metaMatch[2]) || null;
      }
      return null;
    },
  };
}

function loadScraper(url) {
  const win = makeWindow();
  win.location = { href: url };
  loadInto(win, 'content_scripts/aliexpress_scraper.js');
  return win;
}

describe('SSAliExpressScraper - simple product fixture', () => {
  test('extracts normalized raw product fields', () => {
    const url = 'https://www.aliexpress.com/item/100500111222333.html';
    const win = loadScraper(url);
    const product = win.SSAliExpressScraper.extractProductDocument(
      makeDocument(fixture('aliexpress-simple.html')),
      url
    );
    assert.equal(product.sourceId, '100500111222333');
    assert.equal(product.supplier, 'aliexpress');
    assert.equal(product.title, 'AliExpress Simple Widget');
    assert.equal(product.price, 19.99);
    assert.equal(product.currency, 'USD');
    assert.equal(product.images.length, 2);
    assert.equal(product.seller.name, 'Choice Fixture Store');
    assert.equal(product.shipping.text, 'Free shipping');
    assert.equal(product.specs.Brand, 'FixtureCo');
    assert.equal(product.variantExtractionStatus, 'selected-only');
  });
});

describe('SSAliExpressScraper - variant fixture', () => {
  test('extracts SKU combinations with price image and stock', () => {
    const url = 'https://www.aliexpress.com/item/100500444555666.html';
    const win = loadScraper(url);
    const product = win.SSAliExpressScraper.extractProductDocument(
      makeDocument(fixture('aliexpress-variants.html')),
      url
    );
    assert.equal(product.hasVariants, true);
    assert.equal(product.variantExtractionStatus, 'complete');
    assert.equal(product.variants.length, 2);
    assert.deepEqual(product.variants[0].optionValues, { Color: 'Red', Size: 'Small' });
    assert.equal(product.variants[0].price, 12.5);
    assert.equal(product.variants[0].quantity, 7);
    assert.equal(product.variants[0].img, 'https://ae01.alicdn.com/kf/red.jpg');
    assert.deepEqual(product.variants[1].optionValues, { Color: 'Blue', Size: 'Large' });
    assert.equal(product.variants[1].price, 14.25);
  });
});

describe('SSAliExpressScraper - only what the page says', () => {
  const url = 'https://www.aliexpress.com/item/100500111222333.html';
  const extract = (data, head = '') =>
    loadScraper(url).SSAliExpressScraper.extractProductDocument(
      makeDocument(`${head}<script>window.runParams = ${JSON.stringify({ data: { productInfoComponent: { subject: 'Widget' }, ...data } })};</script>`),
      url
    );
  const sku = (skuVal) => ({ skuComponent: { skuPriceList: [{ skuId: '1', skuVal }] } });

  test('the stock number of a single SKU', () => {
    const product = extract(sku({ availQuantity: 57 }));
    assert.deepEqual([product.stockCount, product.variants[0].stockCount, product.variants[0].quantity], [57, 57, 57]);
    assert.equal(extract(sku({ availQuantity: 0 })).stockCount, 0);
  });

  test('no quantity on the page: the number is unknown, quantity stays 1', () => {
    for (const product of [extract(sku({})), extract({})]) {
      assert.deepEqual([product.stockCount, product.variants[0].stockCount, product.variants[0].quantity], [null, null, 1]);
    }
  });

  test('with variations each one has its own number', () => {
    const page = loadScraper(url).SSAliExpressScraper.extractProductDocument(makeDocument(fixture('aliexpress-variants.html')), url);
    assert.deepEqual([page.stockCount, ...page.variants.map((v) => v.stockCount)], [null, 7, 3]);
  });

  test('the currency is a code the page names, or unknown', () => {
    const price = (discountPrice) => extract({ priceComponent: { discountPrice } }).currency;
    assert.equal(price({ value: 5, currencyCode: 'BDT' }), 'BDT');
    assert.equal(price({ value: 5, currencySymbol: 'US $' }), 'USD');
    assert.equal(price({ value: 5, formatedAmount: 'US $5.00' }), 'USD');
    assert.equal(price({ value: 5, currencySymbol: '$' }), null, 'many countries use $');
    assert.equal(price({ value: 5 }), null);
    assert.equal(extract({ priceComponent: { discountPrice: { value: 5, currencySymbol: '$' } } }, '<meta property="product:price:currency" content="USD">').currency, 'USD');
  });

  test('the only SKU gives the price and its currency when the product has no price', () => {
    const product = extract(sku({ availQuantity: 57, skuAmount: { value: 5, currency: 'USD' } }));
    assert.deepEqual([product.price, product.currency], [5, 'USD']);
    const both = extract({ priceComponent: { discountPrice: { value: 4, currencyCode: 'USD' } }, ...sku({ skuAmount: { value: 5, currency: 'USD' } }) });
    assert.equal(both.price, 4);
  });

  test('another currency next to the number is never taken for USD', () => {
    const usd = '<script type="application/ld+json">{"@type":"Product","name":"Widget","offers":{"price":19,"priceCurrency":"USD"}}</script>';
    const currency = (priceComponent) => extract({ priceComponent }, usd).currency;
    for (const text of ['BDT 2,300.00', '2,300.00 BDT', 'BDT2300']) assert.equal(currency({ discountPrice: { value: 2300, formatedAmount: text } }), 'BDT', text);
    assert.equal(currency({ formatedPrice: 'BDT 2,300.00 - 2,500.00' }), 'BDT');
    assert.equal(currency({ discountPrice: 'BDT 2,300.00' }), 'BDT');
    for (const text of ['\u09f32,300.00', '\u20ac19.00', 'C$19.00']) assert.equal(currency({ discountPrice: { value: 19, formatedAmount: text } }), 'XXX', text);
    for (const text of ['$19.00', '19.00', '19.00 - 25.00', 'US $19.00 - US $25.00', '19.00 USD']) assert.equal(currency({ discountPrice: { value: 19, formatedAmount: text } }), 'USD', text);
    assert.equal(currency({ discountPrice: { value: 19, currencyCode: 'USD', formatedAmount: 'BDT 2,300.00' } }), 'XXX', 'two answers');
    assert.equal(currency({ discountPrice: { value: 2300, currencyCode: 'BDT', formatedAmount: '\u09f32,300.00' } }), 'BDT');
    assert.equal(extract({}, usd).currency, 'USD', 'the price is from there too');
  });

  test('a SKU keeps the currency of its own price', () => {
    const product = extract({
      priceComponent: { discountPrice: { value: 5, currencyCode: 'USD' } },
      skuComponent: {
        productSKUPropertyList: [{ skuPropertyId: 1, skuPropertyName: 'Color', skuPropertyValues: [{ propertyValueId: 1, propertyValueName: 'Red' }, { propertyValueId: 2, propertyValueName: 'Blue' }] }],
        skuPriceList: [{ skuId: '1', skuAttr: '1:1', skuVal: { skuAmount: { value: 600, formatedAmount: 'BDT 600.00' } } }, { skuId: '2', skuAttr: '1:2', skuVal: { skuAmount: { value: 6 } } }],
      },
    });
    assert.deepEqual(product.variants.map((v) => v.currency), ['BDT', 'USD']);
  });

  test('another sign is kept as "not dollars", for the product and its variations', () => {
    for (const text of ['\u09f32,300.00', '\u20ac19.00', '\u00a319.00', '19,00 z\u0142']) {
      const product = extract({ priceComponent: { discountPrice: { value: 19, formatedAmount: text } }, ...sku({ skuAmount: { value: 19, formatedAmount: text } }) });
      assert.deepEqual([product.currency, product.variants[0].currency], ['XXX', 'XXX'], text);
    }
  });

  test('a stock number given as text is read whole, or not at all', () => {
    const stock = (availQuantity) => extract(sku({ availQuantity })).stockCount;
    assert.deepEqual(['1,234', '57', '2K+', '10+', '5.5', ''].map(stock), [1234, 57, null, null, null, null]);
  });

  test('shipping is 0 only when the page says it is free', () => {
    const shipping = (shippingText) => extract({ shippingModule: { shippingText } }).shippingCost;
    assert.equal(shipping('Free shipping'), 0);
    assert.equal(shipping('Free shipping over US $10'), null);
    assert.equal(shipping('US $3.99'), null);
    assert.equal(extract({}).shippingCost, null);
  });
});

// AliExpress can show its robot check at the product's own address, so the address says nothing.
describe('SSAliExpressScraper - robot check', () => {
  const url = 'https://www.aliexpress.com/item/100500111222333.html';
  const FRAME = 'iframe[src*="/_____tmd_____/punish"]';
  const SCRIPT = 'script[src*="/sufei-punish/"][src*="/punishpage"]';
  const robot = /AliExpress CAPTCHA/;

  /** The real page time runs, but a hundred times faster. */
  function open(doc) {
    const win = makeWindow();
    win.location = { href: url };
    win.document = doc;
    const real = globalThis.setTimeout;
    globalThis.setTimeout = (fn, ms) => real(fn, ms / 100);
    const { now } = Date;
    const start = now();
    Date.now = () => start + (now() - start) * 100;
    loadInto(win, 'content_scripts/aliexpress_scraper.js');
    const done = () => Object.assign(globalThis, { setTimeout: real }) && (Date.now = now);
    return {
      all: () => win.SSAliExpressScraper.scrapeProductWithVariants().finally(done),
      one: () => win.SSAliExpressScraper.scrapeSingleProduct().finally(done),
    };
  }
  /** A page that gets new content after some looks at it. */
  function page(html, found = () => ({})) {
    let looks = 0;
    const doc = makeDocument(html);
    const { querySelectorAll } = doc;
    doc.querySelectorAll = (sel) => {
      if (sel === FRAME) looks++;
      return found(looks)[sel] || querySelectorAll(sel);
    };
    return doc;
  }
  /** A frame as Chrome describes it. Display none has no size; the other ways to hide it keep one. */
  const frame = ({ width = 400, height = 300, visibility = 'visible', opacity = 1 } = {}) => ({
    getClientRects: () => [{}],
    getBoundingClientRect: () => ({ width, height }),
    checkVisibility: (o = {}) => !(o.visibilityProperty && visibility !== 'visible') && !(o.opacityProperty && opacity === 0),
  });
  const seen = frame();

  test('the robot page at the product address', async () => {
    for (const scan of ['all', 'one']) {
      await assert.rejects(open(page('<title>Captcha Interception</title>', () => ({ [SCRIPT]: [{}] })))[scan](), robot);
    }
  });

  test('the robot check on top of a product page', async () => {
    await assert.rejects(open(page(fixture('aliexpress-simple.html'), () => ({ [FRAME]: [seen] }))).all(), robot);
  });

  test('a robot check that opens a moment later', async () => {
    await assert.rejects(open(page('', (looks) => (looks > 1 ? { [FRAME]: [seen] } : {}))).all(), robot);
  });

  test('a frame nobody can see is not a robot check', async () => {
    for (const how of [{ width: 0, height: 0 }, { width: 1, height: 1 }, { visibility: 'hidden' }, { opacity: 0 }]) {
      const doc = page(fixture('aliexpress-simple.html'), () => ({ [FRAME]: [frame(how)] }));
      assert.equal((await open(doc).all()).price, 19.99, JSON.stringify(how));
    }
  });

  test('a page without a product and without that sign is not called a robot check', async () => {
    await assert.rejects(open(page('')).all(), /product title not found/);
  });

  test('prices that only the variations have are enough', async () => {
    const sku = (id, value) => ({ skuId: `${id}`, skuAttr: `1:${id}`, skuVal: { skuAmount: { value, currencyCode: 'USD' } } });
    const data = {
      productInfoComponent: { subject: 'Widget' },
      skuComponent: {
        productSKUPropertyList: [{ skuPropertyId: 1, skuPropertyName: 'Color', skuPropertyValues: [{ propertyValueId: 1, propertyValueName: 'Red' }, { propertyValueId: 2, propertyValueName: 'Blue' }] }],
        skuPriceList: [sku(1, 5), sku(2, 6)],
      },
    };
    let looks = 0;
    const doc = page(`<script>window.runParams = { "data": ${JSON.stringify(data)} };</script>`, (n) => { looks = n; return {}; });
    const p = await open(doc).all();
    assert.deepEqual(p.variants.map((v) => v.price), [5, 6]);
    assert.equal(looks, 1, 'it does not wait for a price that will not come');
  });

  test('a page with a title but no price is still returned', async () => {
    const p = await open(page('<meta property="og:title" content="Widget">')).all();
    assert.deepEqual([p.title, p.price], ['Widget', 0]);
  });
});
