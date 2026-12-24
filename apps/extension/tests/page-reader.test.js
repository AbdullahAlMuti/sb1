// Opening a supplier page and asking it for the product, against a pretend browser.
// Run: node --test apps/extension/tests/page-reader.test.js
import { test, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { makeWindow, loadInto } from './helpers/load-global.js';

const ITEM = { url: 'https://www.walmart.com/ip/123', supplier: 'walmart', supplierItemId: '123' };
const PRODUCT = { title: 'Chair', sourceId: '123' };

afterEach(() => mock.timers.reset());

/** `page` answers for the supplier page; null means nobody there can answer. */
function setup({ page = () => ({ success: true, data: PRODUCT }), tab = {}, item = ITEM, stillMine = () => true } = {}) {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const steps = [];
  const asked = [];
  const win = makeWindow();
  win.chrome = {
    runtime: {},
    tabs: {
      get: async (id) => {
        if (!tab) throw new Error('No tab');
        return { id, url: ITEM.url, status: 'complete', ...tab };
      },
      sendMessage: (id, message, done) => {
        asked.push({ id, ...message });
        const answer = page();
        if (answer === 'never') return;
        win.chrome.runtime.lastError = answer ? undefined : { message: 'no receiver' };
        done(answer);
        win.chrome.runtime.lastError = undefined;
      },
    },
  };
  loadInto(win, 'background/bulk-core.js');
  loadInto(win, 'background/page-reader.js');
  const result = win.SSPageReader.read({
    item,
    openTab: async (url) => { steps.push(`open ${url}`); return 7; },
    closeTab: async (id) => { steps.push(`close ${id}`); },
    onTab: async (id) => { steps.push(`tab ${id}`); },
    stillMine,
  }).then((product) => ({ product }), (error) => ({ error }));
  return { result, steps, asked };
}

/** Lets the pretend time pass until the reader is done. */
async function finish(result, limitMs = 200_000) {
  let end = null;
  result.then((r) => { end = r; });
  for (let ms = 0; ms <= limitMs && !end; ms += 100) {
    for (let i = 0; i < 5; i++) await Promise.resolve();
    mock.timers.tick(100);
  }
  assert.ok(end, 'the reader never ended');
  return end;
}

test('opens the link, tells which tab it is, returns the product and closes the tab', async () => {
  const { result, steps, asked } = setup();
  assert.deepEqual((await finish(result)).product, PRODUCT);
  assert.deepEqual(steps, [`open ${ITEM.url}`, 'tab 7', 'close 7']);
  assert.deepEqual(asked, [{ id: 7, action: 'SCRAPE_VARIANTS', options: { minQty: 0, allowLowQty: true } }]);
});

test('asks again while the page is still loading', async () => {
  let n = 0;
  const { result, asked } = setup({ page: () => (++n < 4 ? null : { success: true, data: PRODUCT }) });
  assert.deepEqual((await finish(result)).product, PRODUCT);
  assert.equal(asked.length, 4);
});

const endings = {
  'the page reports an error': [{ page: () => ({ success: false, error: 'Cannot find buybox' }) }, (e) => assert.equal(e.message, 'Cannot find buybox')],
  'a robot check is not asked for a product': [{ tab: { url: 'https://www.walmart.com/blocked?url=x' } }, (e) => assert.equal(e.message, 'captcha')],
  'Amazon sends the browser to another country': [{ item: { url: 'https://www.amazon.com/dp/B0AAAAAAAA', supplier: 'amazon' }, tab: { url: 'https://www.amazon.com.au/dp/B0AAAAAAAA' } }, (e) => assert.match(`${e.bulk.code}: ${e.message}`, /^not_usd: Amazon opened amazon\.com\.au.*US ZIP code/)],
  'the tab is gone': [{ tab: null }, (e) => assert.deepEqual([e.bulk.code, e.bulk.outcome, e.bulk.pause], ['window_closed', 'requeue', 'window_closed'])],
  'another computer took over': [{ stillMine: () => false }, (e) => assert.deepEqual([e.bulk.code, e.bulk.outcome], ['interrupted', 'requeue'])],
  'the page loaded but nobody answers': [{ page: () => null }, (e) => assert.match(`${e.bulk.code}: ${e.message}`, /^page_failed: Walmart did not show a product page/)],
  'the page never finishes': [{ page: () => 'never' }, (e) => assert.match(`${e.bulk.code}: ${e.message}`, /^page_failed: Walmart took too long/)],
};
for (const [name, [options, check]] of Object.entries(endings)) {
  test(`${name}: says so, and the tab closes`, async () => {
    const { result, steps, asked } = setup(options);
    const { error } = await finish(result);
    assert.ok(error, 'it must fail');
    check(error);
    assert.equal(steps.at(-1), 'close 7');
    if (options.tab?.url) assert.equal(asked.length, 0);
  });
}
