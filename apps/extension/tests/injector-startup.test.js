// Start-up of the Amazon and Walmart page scripts: opening a product with the
// auto-list marker must scan it, and an idle page must cost nothing.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const EXT = new URL('../', import.meta.url);

const SITES = [
  {
    name: 'Amazon',
    file: 'content_scripts/amazon_injector.js',
    origin: 'https://www.amazon.com',
    product: '/dp/B000TEST01',
    extractor: 'AmazonImageExtractor',
  },
  {
    name: 'Walmart',
    file: 'content_scripts/walmart_injector.js',
    origin: 'https://www.walmart.com',
    product: '/ip/test/12345',
    extractor: 'WalmartImageExtractor',
  },
];

/** Runs the real injector on a fake page with a hand-driven clock. */
function openPage(site, path, { ready = true } = {}) {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  const observers = new Set();
  const page = { sent: [], created: 0, inserted: 0, intervals: [], listeners: {} };
  page.ready = ready;

  const location = {};
  const go = (url) => {
    const next = new URL(url, location.href || site.origin);
    Object.assign(location, {
      href: next.href, origin: next.origin, hostname: next.hostname, host: next.host,
      pathname: next.pathname, search: next.search, hash: next.hash,
    });
  };
  go(path);

  const insert = () => { page.inserted++; };
  const element = () => ({
    style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} },
    addEventListener() {}, setAttribute() {}, querySelector: () => null, querySelectorAll: () => [],
    appendChild: insert, prepend: insert, insertBefore: insert, remove() {},
  });
  // A results page full of product cards, plus a buy box: everything the start-up code looks for.
  const link = { href: `${site.origin}${site.product}`, getAttribute: () => site.product };
  const card = { ...element(), querySelector: (sel) => (sel.includes('href') ? link : null) };
  const buyBox = { ...element(), id: 'buybox', parentNode: element() };
  const document = {
    readyState: 'complete', title: 'Test', body: element(), head: element(), documentElement: element(),
    addEventListener() {},
    createElement: () => { page.created++; return element(); },
    getElementById: (id) => (page.ready && id === 'dp-container' ? buyBox : null),
    querySelector: () => (page.ready ? buyBox : null),
    querySelectorAll: () => Array.from({ length: 60 }, () => card),
  };
  const addTimer = (fn, delay, every) => {
    timers.set(nextId, { fn, at: now + (delay || 0), every });
    return nextId++;
  };
  const window = {
    location,
    addEventListener: (type, fn) => { (page.listeners[type] ||= []).push(fn); },
  };
  const area = { get: (_keys, reply) => (reply ? reply({}) : Promise.resolve({})), set: async () => {}, remove: async () => {} };
  const silent = () => {};
  const context = {
    window, document, location, Node: { ELEMENT_NODE: 1 },
    history: { replaceState: (_state, _title, url) => go(url) },
    chrome: {
      runtime: {
        sendMessage: (message) => { page.sent.push(message.action); return Promise.resolve({}); },
        onMessage: { addListener: silent }, getURL: (p) => p,
      },
      storage: { local: area, session: area, onChanged: { addListener: silent } },
    },
    console: { log: silent, warn: silent, error: silent, info: silent, debug: silent },
    MutationObserver: class {
      constructor(fn) { this.fn = fn; }
      observe() { observers.add(this); }
      disconnect() { observers.delete(this); }
    },
    [site.extractor]: class {},
    setTimeout: (fn, delay) => addTimer(fn, delay, 0),
    clearTimeout: (id) => timers.delete(id),
    setInterval: (fn, delay) => { page.intervals.push(delay); return addTimer(fn, delay, delay); },
    clearInterval: (id) => timers.delete(id),
  };
  window.window = window;

  page.location = location;
  page.go = go;
  page.mutate = () => [...observers].forEach((o) => o.fn([{ addedNodes: [{ nodeType: 1 }] }], o));
  page.fire = (type) => (page.listeners[type] || []).forEach((fn) => fn());
  page.advance = (ms) => {
    const end = now + ms;
    for (;;) {
      const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      const [id, timer] = due;
      now = timer.at;
      if (timer.every) timer.at += timer.every; else timers.delete(id);
      timer.fn();
    }
    now = end;
  };
  vm.runInNewContext(readFileSync(new URL(site.file, EXT), 'utf8'), context, { filename: site.file });
  return page;
}

const AUTO_LIST = ['OPEN_SIDE_PANEL', 'DOM_READY_AUTO_SCAN'];

for (const site of SITES) {
  describe(`${site.name} start-up`, () => {
    test('a product opened with the auto-list marker is scanned once and the URL is cleaned', () => {
      const page = openPage(site, `${site.product}#sellersuit_auto_list=true`);
      page.fire('load');
      page.advance(3000);
      assert.deepEqual(page.sent, AUTO_LIST);
      assert.equal(page.location.href, `${site.origin}${site.product}`);
    });

    test('auto-list waits until the product is on the page', () => {
      const page = openPage(site, `${site.product}?sellersuit_auto_list=true`, { ready: false });
      page.mutate();
      assert.deepEqual(page.sent, []);
      page.ready = true;
      page.mutate();
      assert.deepEqual(page.sent, AUTO_LIST);
    });

    test('auto-list still works after the site changes page without a reload', () => {
      const page = openPage(site, '/s?k=test');
      page.advance(3000);
      page.go(`${site.product}#sellersuit_auto_list=true`);
      page.mutate();
      page.advance(500);
      assert.deepEqual(page.sent, AUTO_LIST);
    });

    test('no button is added to the page', () => {
      const page = openPage(site, '/s?k=test');
      page.fire('load');
      page.mutate();
      page.advance(3000);
      assert.equal(page.inserted, 0);
    });

    test('an idle page builds nothing and leaves no timer running', () => {
      const page = openPage(site, '/s?k=test');
      page.fire('load');
      page.mutate();
      page.advance(3000);
      assert.equal(page.created, 0);
      assert.deepEqual(page.intervals, []);
    });
  });
}
