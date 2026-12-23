// The Bulk Lister's worker against a pretend browser and a pretend server.
// Run: node --test apps/extension/tests/bulk-runner.test.js
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeWindow, loadInto } from './helpers/load-global.js';

const PRODUCT = { title: 'Chair', asin: 'B0AAAAAAAA', price: 20, finalPrice: 31.5, images: ['https://x/1.jpg'], inStock: true };
const settle = () => new Promise((done) => setImmediate(done));
async function until(check, what) {
  for (let i = 0; i < 600; i++) {
    if (await check()) return;
    await new Promise((done) => setTimeout(done, 5));
  }
  assert.fail(`did not happen: ${what}`);
}

const browsers = [];
afterEach(async () => { for (const b of browsers.splice(0)) await b.runner.signOut(); });

/** One browser. `shared` keeps what survives when Chrome stops or restarts the worker. */
function browser({ items = 1, page = () => ({ success: true, data: PRODUCT }), ebay, server = {}, shared = {}, start = true } = {}) {
  const local = (shared.local ||= {});
  const sess = (shared.session ||= {});
  const tabs = (shared.tabs ||= new Map());
  const windows = (shared.windows ||= new Set());
  const log = (shared.log ||= []);
  const sent = (shared.sent ||= []);
  shared.next ||= 100;
  shared.left ??= items;
  const area = (store) => ({
    get: async (keys) => structuredClone(Object.fromEntries([keys].flat().filter((k) => k in store).map((k) => [k, store[k]]))),
    set: async (values) => { Object.assign(store, structuredClone(values)); },
    remove: async (keys) => { for (const k of [keys].flat()) delete store[k]; },
  });
  const b = { local, tabs, windows, log, sent, alarms: new Map(), alive: true };
  const win = makeWindow();
  b.win = win;
  win.crypto = globalThis.crypto;
  win.chrome = {
    storage: { local: area(local), session: area(sess) },
    alarms: {
      create: async (n, o) => { b.alarms.set(n, o); }, clear: async (n) => b.alarms.delete(n),
      onAlarm: { addListener: (f) => { b.alarm ||= f; } },
    },
    runtime: { getManifest: () => ({ version: '1.6.0' }), getURL: (p) => `chrome-extension://x/${p}`, getPlatformInfo: async () => ({}) },
    windows: { create: async ({ url, focused }) => {
      assert.equal(focused, false, 'never takes the seller’s focus');
      const id = shared.next++;
      const tab = { id: shared.next++, windowId: id, url, status: 'complete' };
      windows.add(id); tabs.set(tab.id, tab);
      return { id, tabs: [tab] };
    } },
    tabs: {
      create: async ({ windowId, url }) => {
        if (!windows.has(windowId)) throw new Error('No window');
        const tab = { id: shared.next++, windowId, url, status: 'complete' };
        tabs.set(tab.id, tab);
        log.push(url.replace(/uploadSessionId=.*/, ''));
        const uploadSessionId = new URL(url).searchParams.get('uploadSessionId');
        if (uploadSessionId && ebay !== null) setImmediate(() => (ebay || goodUpload)(b, uploadSessionId, tab));
        return tab;
      },
      get: async (id) => { if (!tabs.has(id)) throw new Error('No tab'); return tabs.get(id); },
      remove: async (id) => { tabs.delete(id); },
      sendMessage: (id, _m, done) => { setImmediate(async () => {
        const answer = await page(tabs.get(id));
        win.chrome.runtime.lastError = answer ? undefined : { message: 'no receiver' };
        done(answer);
        win.chrome.runtime.lastError = undefined;
      }); },
    },
  };
  win.SSOrderSync = { ensureSignedIn: async () => { if (server.signedOut) throw Object.assign(new Error('out'), { code: 'signed_out' }); } };
  win.AuthHelper = { callEdgeFunction: async (name, body) => {
    if (!b.alive) return new Promise(() => {}); // a stopped worker hears nothing
    if (name === 'check-duplicate') return { data: server.duplicate || { duplicate: false }, status: 200 };
    sent.push(body);
    const answer = await server[body.action]?.(body, sent);
    if (answer) return answer;
    if (body.action === 'claim') {
      return { status: 200, data: shared.left-- > 0
        ? { status: 'item', claimId: crypto.randomUUID(), useAiTitle: true, item: { id: 'i', url: 'https://www.amazon.com/dp/B0AAAAAAAA', supplier: 'amazon', supplierItemId: 'B0AAAAAAAA', overrides: {} } }
        : { status: 'idle' } };
    }
    return { status: 200, data: { ok: true, status: 'saved' } };
  } };
  loadInto(win, 'background/bulk-core.js');
  // Only the worker; the listing sync helpers below it are not part of this test.
  const whole = readFileSync(new URL('../background/listing-runner.js', import.meta.url), 'utf8');
  const src = whole.slice(0, whole.indexOf("})(typeof window !== 'undefined' ? window : self);")) + '})(window);';
  // eslint-disable-next-line no-new-func
  new Function('window', 'chrome', 'crypto', 'console', 'setTimeout', 'setInterval', src)(
    win, win.chrome, globalThis.crypto, { ...console, warn() {}, error() {} },
    // A stopped worker's timers must not keep the test running.
    (...a) => { const t = setTimeout(...a); t.unref(); return t; }, (...a) => { const t = setInterval(...a); t.unref(); return t; },
  );
  b.runner = win.SSBulkRunner;
  b.of = (action) => sent.filter((m) => m.action === action);
  /** Chrome stops the worker: nothing it was doing goes on. */
  b.kill = () => { b.alive = false; win.chrome.storage.local.set = async () => {}; win.chrome.tabs.remove = async () => {}; win.chrome.tabs.create = () => new Promise(() => {}); };
  browsers.push(b);
  b.started = start ? b.runner.wake({ userId: 'u' }) : null;
  return b;
}

async function goodUpload(b, uploadSessionId) {
  const yes = await b.runner.beforeDraft({ uploadSessionId });
  if (!yes.ok) return b.runner.itemResult({ uploadSessionId, success: false, error: 'Bulk item stopped before eBay was contacted.' });
  b.log.push('DRAFT');
  await b.runner.draftCreated({ uploadSessionId, draftId: '555' });
  return b.runner.itemResult({ uploadSessionId, success: true, draftId: '555', listingId: 'l1', syncOk: true });
}
const stopped = async (b) => {
  await b.started;
  await until(async () => !(await b.runner.status()).on, 'the run ends');
};
const drafts = (b) => b.log.filter((x) => x === 'DRAFT').length;

test('three items are listed one after the other, then it stops and tidies up', async () => {
  const b = browser({ items: 3 });
  await stopped(b);
  assert.equal(drafts(b), 3);
  assert.deepEqual(b.of('finish').map((m) => [m.outcome, m.result.draftId, m.result.title]), Array(3).fill(['listed', '555', 'Chair']));
  assert.deepEqual(b.sent.slice(0, 4).map((m) => m.action), ['claim', 'before-draft', 'draft-created', 'finish']);
  await until(() => b.tabs.size === 0, 'all tabs closed');
  assert.equal(b.alarms.size, 0);
  assert.deepEqual(Object.keys(b.local), ['bulkRun'], 'no product data is left behind');
});

test('eBay is not contacted without the server’s yes', async () => {
  for (const answer of [{ status: 200, data: { ok: false } }, { status: 500, error: 'down' }, { status: 0, error: 'offline' }]) {
    const b = browser({ server: { 'before-draft': () => answer } });
    await stopped(b);
    assert.equal(drafts(b), 0);
    assert.equal(b.of('finish')[0].outcome, 'requeue');
  }
});

test('a page that asks twice gets one yes', async () => {
  const answers = [];
  const b = browser({ ebay: async (b2, uploadSessionId) => {
    answers.push(await b2.runner.beforeDraft({ uploadSessionId }), await b2.runner.beforeDraft({ uploadSessionId }));
    answers.push(await b2.runner.beforeDraft({ uploadSessionId: 'other' }));
    await b2.runner.itemResult({ uploadSessionId, success: true, draftId: '1' });
  } });
  await stopped(b);
  assert.deepEqual(answers.map((a) => a.ok), [true, false, false]);
});

test('one bad item does not stop the others', async () => {
  let n = 0;
  const b = browser({ items: 3, page: () => (++n === 2 ? { success: false, error: 'boom' } : { success: true, data: PRODUCT }) });
  await stopped(b);
  assert.deepEqual(b.of('finish').map((m) => m.outcome), ['listed', 'failed', 'listed']);
});

test('a duplicate, or a duplicate check that is down, is never listed', async () => {
  for (const duplicate of [{ duplicate: true }, { nothing: 1 }]) {
    const b = browser({ server: { duplicate } });
    await stopped(b);
    assert.equal(drafts(b), 0);
    assert.notEqual(b.of('finish')[0].outcome, 'listed');
  }
});

test('a CAPTCHA pauses the queue and keeps the item', async () => {
  const b = browser({ page: () => ({ success: false, error: 'Amazon CAPTCHA detected' }) });
  await stopped(b);
  assert.deepEqual([b.of('finish')[0].outcome, b.of('finish')[0].pause], ['requeue', 'captcha']);
});

test('closing the SellerSuit window pauses instead of failing every item', async () => {
  const b = browser({ ebay: (b2, _s, tab) => { b2.tabs.delete(tab.id); } });
  await stopped(b);
  assert.equal(b.of('finish')[0].pause, 'window_closed');
});

test('a result the server did not get is sent again, not done again', async () => {
  let tries = 0;
  const b = browser({ server: { finish: () => (++tries < 2 ? { status: 0, error: 'offline' } : null) } });
  await stopped(b);
  assert.equal(drafts(b), 1);
  assert.equal(b.of('finish').length, 2);
  assert.equal(b.of('finish')[0].claimId, b.of('finish')[1].claimId);
});

test('Chrome stops the worker while reading: the item goes back', async () => {
  const shared = {};
  const first = browser({ shared, page: () => new Promise(() => {}) });
  await until(() => first.local.bulkRun?.current?.tabId, 'reading');
  first.kill();
  const second = browser({ shared, start: false }); // the alarm starts a new worker
  await stopped(second);
  assert.deepEqual([second.of('finish')[0].outcome, second.of('finish')[0].code], ['requeue', 'interrupted']);
  assert.equal(drafts(second), 0);
});

test('Chrome stops the worker during the upload: it waits for that tab, and starts no second one', async () => {
  const shared = {};
  let ebaySession;
  const first = browser({ shared, ebay: async (b, uploadSessionId) => { ebaySession = uploadSessionId; await b.runner.beforeDraft({ uploadSessionId }); } });
  await until(() => first.local.bulkRun?.current?.asked && first.local.bulkRun.current.uploadEnd, 'uploading');
  first.kill();
  const second = browser({ shared, start: false });
  await second.runner.itemResult({ uploadSessionId: ebaySession, success: true, draftId: '777', syncOk: true });
  await stopped(second);
  assert.equal(second.log.filter((u) => u.includes('/sl/prelist')).length, 1);
  assert.deepEqual([second.of('finish')[0].outcome, second.of('finish')[0].result.draftId], ['listed', '777']);
});

test('after Chrome restarts, old tab numbers are never touched', async () => {
  const shared = {};
  const first = browser({ shared, ebay: async (b, uploadSessionId) => { await b.runner.beforeDraft({ uploadSessionId }); } });
  await until(() => first.local.bulkRun?.current?.uploadEnd, 'uploading');
  const old = first.local.bulkRun;
  first.kill();
  shared.session = {}; // a new Chrome
  shared.tabs.clear(); shared.windows.clear();
  for (const id of [old.current.tabId, old.infoTabId]) shared.tabs.set(id, { id, url: 'https://mybank.example', status: 'complete' });
  const second = browser({ shared, start: false });
  await stopped(second);
  assert.equal(shared.tabs.size, 2, 'the seller’s own pages stay open');
  assert.equal(second.of('finish')[0].code, 'interrupted');
});

test('another computer is working: wait for it, quietly', async () => {
  const b = browser({ server: { claim: () => ({ status: 200, data: { status: 'busy', seconds: 100 } }) } });
  await until(async () => (await b.runner.status()).note === 'busy', 'busy');
  await settle();
  assert.equal(b.of('claim').length, 1);
  assert.ok(b.alarms.has('ss-bulk-run'), 'and ask again in a minute');
});

test('signed out of SellerSuit, or signed in as someone else', async () => {
  const out = browser({ server: { signedOut: true } });
  await stopped(out);
  assert.equal((await out.runner.status()).note, 'signed_out');
  const other = browser({ server: { claim: () => ({ status: 409, error: 'x' }) } });
  await stopped(other);
  assert.equal((await other.runner.status()).note, 'account_changed');
});

test('signing out in the middle stops at once', async () => {
  const b = browser({ page: () => new Promise((done) => setTimeout(() => done({ success: true, data: PRODUCT }), 30)) });
  await until(() => b.local.bulkRun?.current?.tabId, 'reading');
  await b.runner.signOut();
  await new Promise((done) => setTimeout(done, 80));
  assert.equal(drafts(b), 0);
  assert.equal(b.local.bulkRun.current, null);
});

test('Start pressed while the last run is ending is not lost', async () => {
  let first = true;
  const b = browser({ items: 1, server: { claim: async () => {
    if (!first) return null;
    first = false;
    b.runner.wake({ userId: 'u' }); // the seller added links and pressed Start just now
    await settle();
    return { status: 200, data: { status: 'idle' } };
  } }, start: false });
  b.runner.wake({ userId: 'u' });
  await until(() => drafts(b) === 1, 'the new item is listed');
});

test('products lost by the old "+ Bulk" button come back', async () => {
  const shared = { local: { sb1BulkQueue: [{ url: 'https://a/1', title: 'A' }, { url: 'https://a/2' }], bulkInbox: [{ id: '1', url: 'https://a/1' }] } };
  const b = browser({ shared, start: false });
  await until(() => !b.local.sb1BulkQueue, 'moved');
  assert.deepEqual(b.local.bulkInbox.map((i) => i.url), ['https://a/1', 'https://a/2']);
});
