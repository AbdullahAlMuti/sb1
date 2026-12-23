// The publish watcher runs on the eBay draft form while the seller types, so it
// must report a published item promptly without re-reading the page constantly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URLSearchParams } from 'node:url';
import vm from 'node:vm';

const SOURCE = readFileSync(new URL('../content_scripts/ebay_success.js', import.meta.url), 'utf8');
const ITEM_ID = '123456789012';

/** Runs the real script on a fake draft page with a hand-driven clock. */
function openDraftPage() {
  let now = 1_000_000;
  let nextId = 1;
  const timers = new Map();
  const listeners = {};
  let onMutation = null;
  const page = { text: 'Complete your listing', itemHref: null, textReads: 0, observing: false, sent: [] };

  const addTimer = (fn, delay, every) => {
    timers.set(nextId, { fn, at: now + (delay || 0), every });
    return nextId++;
  };
  const window = {
    location: { href: 'https://www.ebay.com/lstng?draftId=55', search: '?draftId=55' },
    addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); },
  };
  const element = () => ({ style: {}, setAttribute() {}, appendChild() {}, remove() {} });
  const context = {
    window,
    location: window.location,
    document: {
      body: { appendChild() {}, get innerText() { page.textReads++; return page.text; } },
      querySelector: () => (page.itemHref ? { href: page.itemHref } : null),
      createElement: element,
    },
    MutationObserver: class {
      constructor(fn) { onMutation = fn; }
      observe() { page.observing = true; }
      disconnect() { page.observing = false; }
    },
    chrome: {
      runtime: { sendMessage: (message, reply) => { page.sent.push(message); reply({ success: true }); } },
      storage: { local: { get: async () => ({}) } },
    },
    console: { log() {}, warn() {}, error() {} },
    Date: { now: () => now },
    URLSearchParams,
    setTimeout: (fn, delay) => addTimer(fn, delay, 0),
    clearTimeout: (id) => timers.delete(id),
    setInterval: (fn, delay) => addTimer(fn, delay, delay),
    clearInterval: (id) => timers.delete(id),
  };
  vm.runInNewContext(SOURCE, context);

  page.mutate = () => { if (page.observing) onMutation([]); };
  page.setSearch = (search) => { window.location.search = search; };
  page.close = () => (listeners.beforeunload || []).forEach((fn) => fn());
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
  return page;
}

// Built inside the vm, so compare as plain data.
const plain = (value) => JSON.parse(JSON.stringify(value));
const PUBLISHED = [{ action: 'LISTING_PUBLISHED', payload: { draftId: '55', ebayItemId: ITEM_ID } }];

/** Puts the page in the state where a full-text read has only just happened. */
function openBusyDraftPage() {
  const page = openDraftPage();
  page.advance(10);
  page.mutate();
  page.mutate();
  return page;
}

test('an item ID in the URL is reported on the next page change', () => {
  const page = openBusyDraftPage();
  page.setSearch(`?draftId=55&itemId=${ITEM_ID}`);
  page.mutate();
  assert.deepEqual(plain(page.sent), PUBLISHED);
});

test('an item link is reported on the next page change', () => {
  const page = openBusyDraftPage();
  page.itemHref = `https://www.ebay.com/itm/${ITEM_ID}`;
  page.mutate();
  assert.deepEqual(plain(page.sent), PUBLISHED);
});

test('an item ID shown only as text is reported within 250 ms', () => {
  const page = openBusyDraftPage();
  page.text = `Your listing is live. Item ID: ${ITEM_ID}`;
  page.mutate();
  page.advance(250);
  assert.deepEqual(plain(page.sent), PUBLISHED);
});

test('an item ID shown just before the page closes is still reported', () => {
  const page = openBusyDraftPage();
  page.text = `Item ID: ${ITEM_ID}`;
  page.mutate();
  page.close();
  assert.deepEqual(plain(page.sent), PUBLISHED);
});

test('a published item is reported once', () => {
  const page = openBusyDraftPage();
  page.itemHref = `https://www.ebay.com/itm/${ITEM_ID}`;
  for (let i = 0; i < 20; i++) { page.mutate(); page.advance(500); }
  assert.equal(page.sent.length, 1);
});

test('text that appears without a page change is found by the 2 second check', () => {
  const page = openDraftPage();
  page.text = `Item ID: ${ITEM_ID}`;
  page.advance(2000);
  assert.deepEqual(plain(page.sent), PUBLISHED);
});

test('watching stops after 20 minutes', () => {
  const page = openDraftPage();
  page.advance(20 * 60 * 1000 + 2000);
  assert.equal(page.observing, false);
  const reads = page.textReads;
  page.mutate();
  page.advance(10_000);
  assert.equal(page.textReads, reads);
});

test('100 page changes in one second read the full page text at most 6 times', () => {
  const page = openDraftPage();
  page.advance(1000);
  const before = page.textReads;
  for (let i = 0; i < 100; i++) { page.mutate(); page.advance(10); }
  assert.ok(page.textReads - before <= 6, `read ${page.textReads - before} times`);
});
