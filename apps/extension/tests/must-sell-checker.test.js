// The Must Sell checker against a pretend browser and a pretend server. The window, the
// page reader and the Bulk Lister's worker are the real ones.
// Run: node --test apps/extension/tests/must-sell-checker.test.js
import { test, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeWindow, loadInto } from './helpers/load-global.js';

const URL_A = 'https://www.amazon.com/dp/B0AAAAAAAA';
const PRODUCT = { title: 'Chair', asin: 'B0AAAAAAAA', price: 20, currency: 'USD', images: ['https://x/1.jpg'], inStock: true };
const ITEM = { url: URL_A, supplier: 'amazon', supplierItemId: 'B0AAAAAAAA' };
const ALARM = 'ss-must-sell-check';
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(check, what) {
  for (let i = 0; i < 600; i++) {
    if (await check()) return;
    await wait(5);
  }
  assert.fail(`did not happen: ${what}`);
}

// The pretend timers do not keep Node running, so this does.
const awake = setInterval(() => {}, 1000);
after(() => awake.unref());

const browsers = [];
afterEach(async () => { for (const b of browsers.splice(0)) { await b.runner.signOut(); await b.checker.signOut(); } });

/** One browser. `shared` keeps what survives when Chrome stops or restarts the worker. */
function browser({ page = () => ({ success: true, data: PRODUCT }), server = {}, shared = {}, token = true, online = true, auth = {}, windowDelay = 0 } = {}) {
  const local = (shared.local ||= {});
  const sess = (shared.session ||= {});
  const tabs = (shared.tabs ||= new Map());
  const windows = (shared.windows ||= new Set());
  const alarms = (shared.alarms ||= new Map());
  const opened = (shared.opened ||= []);
  const sent = (shared.sent ||= []);
  shared.next ||= 100;
  const area = (store) => ({
    get: async (keys) => structuredClone(Object.fromEntries([keys].flat().filter((k) => k in store).map((k) => [k, store[k]]))),
    set: async (values) => { Object.assign(store, structuredClone(values)); },
    remove: async (keys) => { for (const k of [keys].flat()) delete store[k]; },
  });
  const listeners = [];
  const b = { local, tabs, windows, alarms, opened, sent, alive: true, signIns: 0, renewals: 0, auth: { health: 200, user: 200, ...auth } };
  const win = makeWindow();
  win.crypto = globalThis.crypto;
  win.chrome = {
    storage: { local: area(local), session: area(sess) },
    alarms: {
      create: async (n, o) => { alarms.set(n, o); }, clear: async (n) => alarms.delete(n), get: async (n) => alarms.get(n),
      onAlarm: { addListener: (f) => listeners.push(f) },
    },
    runtime: { getManifest: () => ({ version: '1.6.0' }), getURL: (p) => `chrome-extension://x/${p}`, getPlatformInfo: async () => ({}) },
    windows: { create: async ({ url }) => {
      if (windowDelay) await wait(windowDelay);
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
        opened.push(url);
        return tab;
      },
      get: async (id) => { if (!tabs.has(id)) throw new Error('No tab'); return tabs.get(id); },
      remove: async (id) => {
        const tab = tabs.get(id);
        tabs.delete(id);
        if (tab && ![...tabs.values()].some((t) => t.windowId === tab.windowId)) windows.delete(tab.windowId);
      },
      sendMessage: (id, _m, done) => { setImmediate(async () => {
        const answer = await page(tabs.get(id));
        win.chrome.runtime.lastError = answer ? undefined : { message: 'no receiver' };
        done(answer);
        win.chrome.runtime.lastError = undefined;
      }); },
    },
  };
  win.getUrls = () => ({ SUPABASE_URL: 'https://db.example' });
  win.getApiKeys = () => ({ SUPABASE_ANON: 'anon' });
  // The real one marks its errors with syncCode, see fail() in order-sync-core.js.
  win.SSOrderSync = { ensureSignedIn: async () => {
    b.signIns++;
    if (b.renews) b.token = true;
    if (!b.token) throw Object.assign(new Error('signed_out'), { syncCode: 'signed_out' });
  } };
  b.token = token;
  const mustSellCheck = async (body) => {
    sent.push(body);
    const answer = await server[body.action]?.(body, sent);
    if (answer) return answer;
    if (body.action === 'claim') return { status: 200, data: { status: 'item', claimId: crypto.randomUUID(), item: ITEM } };
    return { status: 200, data: body.action === 'switch' ? { ok: true } : { result: 'saved' } };
  };
  win.AuthHelper = {
    getAuthToken: async () => ({ token: b.token ? 't' : null, type: b.token ? 'legacy' : 'none' }),
    callEdgeFunction: async (name, body) => {
      if (!b.alive) return new Promise(() => {}); // a stopped worker hears nothing
      if (name === 'bulk-lister') return { status: 200, data: { status: 'busy', seconds: 100 } };
      assert.equal(name, 'must-sell-check');
      const answer = await mustSellCheck(body);
      if (answer.status === 401) b.renewals++; // the real one renews the sign-in here and saves it
      return answer;
    },
  };
  /** Requests that do not go through AuthHelper: to the sign-in service, and the goodbye at sign-out. */
  const plainFetch = async (url, { headers = {}, body, signal } = {}) => {
    if (!online) throw new TypeError('Failed to fetch');
    const reply = (status) => ({ status, ok: status >= 200 && status < 300 });
    if (headers.apikey !== 'anon') return reply(401); // Supabase answers nothing without it
    const { pathname } = new URL(url);
    if (pathname === '/auth/v1/health') return reply(b.auth.health);
    assert.equal(headers.Authorization, 'Bearer t');
    if (pathname === '/auth/v1/user') return reply(b.auth.user);
    assert.equal(pathname, '/functions/v1/must-sell-check');
    const late = new Promise((_, fail) => { signal.addEventListener('abort', () => fail(signal.reason)); });
    return reply((await Promise.race([mustSellCheck(JSON.parse(body)), late])).status);
  };
  loadInto(win, 'background/bulk-core.js');
  for (const file of ['page-reader.js', 'listing-runner.js', 'must-sell-checker.js']) {
    // Only the worker; the listing sync helpers below it are not part of this test.
    const whole = readFileSync(new URL(`../background/${file}`, import.meta.url), 'utf8');
    const src = whole.slice(0, whole.indexOf("})(typeof window !== 'undefined' ? window : self);")) + '})(window);';
    // eslint-disable-next-line no-new-func
    new Function('window', 'chrome', 'crypto', 'console', 'setTimeout', 'setInterval', 'fetch', 'AbortSignal', src)(
      win, win.chrome, globalThis.crypto, { ...console, warn() {}, error() {} },
      // Twenty times faster, and they must not keep the test running.
      (f, ms, ...a) => { const t = setTimeout(f, ms / 20, ...a); t.unref(); return t; },
      (f, ms, ...a) => { const t = setInterval(f, ms / 20, ...a); t.unref(); return t; },
      plainFetch, { timeout: (ms) => globalThis.AbortSignal.timeout(ms / 20) },
    );
  }
  b.checker = win.SSMustSellChecker;
  b.runner = win.SSBulkRunner;
  b.of = (action) => sent.filter((m) => m.action === action);
  /** What Chrome does every minute, as long as the alarm exists. */
  b.minute = async () => { if (alarms.has(ALARM)) { for (const f of listeners) f({ name: ALARM }); await b.checker.tick(); } };
  /** Chrome stops the worker: nothing it was doing goes on. */
  b.kill = () => { browsers.splice(browsers.indexOf(b), 1); b.alive = false; win.chrome.storage.local.set = async () => {}; win.chrome.tabs.remove = async () => {}; win.chrome.tabs.create = () => new Promise(() => {}); };
  browsers.push(b);
  return b;
}
async function turnedOn(options) {
  const b = browser(options);
  assert.deepEqual(await b.checker.turnOn(), { success: true, on: true, note: null, version: '1.6.0' });
  return b;
}
const says = async (b) => { const { on, note } = await b.checker.status(); return [on, note]; };

test('off by default: no alarm, no request', async () => {
  const b = browser();
  await wait(10);
  await b.checker.tick();
  assert.deepEqual(await b.checker.status(), { success: true, on: false, note: null, version: '1.6.0' });
  assert.equal(b.alarms.has(ALARM), false);
  assert.deepEqual([b.sent, b.opened], [[], []]);
});

test('on: one alarm reads one page and sends one save', async () => {
  const b = await turnedOn();
  assert.deepEqual(b.alarms.get(ALARM), { periodInMinutes: 1 });
  await b.minute();
  assert.deepEqual(b.sent.map((m) => m.action), ['switch', 'claim', 'save']);
  assert.deepEqual(b.opened, [URL_A]);
  const [on, claim, save] = b.sent;
  assert.equal(on.on, true);
  assert.match(on.workerId, /^[0-9a-f-]{36}$/);
  assert.deepEqual([claim.workerId, save.workerId], [on.workerId, on.workerId]);
  assert.match(save.claimId, /^[0-9a-f-]{36}$/);
  assert.deepEqual([save.reading.title, save.reading.priceMin, save.reading.stockState], ['Chair', 20, 'in_stock']);
  assert.deepEqual([b.tabs.size, b.windows.size], [0, 0], 'the window is closed after each check');
});

test('an alarm during a check starts no second one', async () => {
  const b = await turnedOn({ page: async () => { await wait(20); return { success: true, data: PRODUCT }; } });
  await Promise.all([b.minute(), b.minute()]);
  assert.equal(b.of('claim').length, 1);
});

test('listing is running: no claim is sent', async () => {
  const b = await turnedOn();
  await b.runner.wake({ userId: 'u' });
  await b.minute();
  assert.equal(b.of('claim').length, 0);
});

test('a stopped run left its page open for the person: the checker waits until it is closed', async () => {
  const tab = { id: 7, windowId: 1, url: 'https://www.ebay.com/sl/prelist', status: 'complete' };
  const b = await turnedOn({ shared: {
    local: { bulkRun: { on: false, note: 'signed_out', workerId: 'w', browser: 'x', windowId: 1, current: { claimId: 'c', item: { id: 'i' }, phase: 'uploading', tabId: 7 } } },
    session: { bulkRun: 'x' }, tabs: new Map([[7, tab]]), windows: new Set([1]),
  } });
  await b.minute();
  assert.equal(b.of('claim').length, 0);
  assert.ok(b.tabs.has(7));
  b.tabs.delete(7);
  await b.minute();
  assert.equal(b.of('save').length, 1);
});

test('listing starts during a check: the tab closes, nothing is saved or reported', async () => {
  const b = await turnedOn({ page: () => new Promise(() => {}) });
  const check = b.minute();
  await until(() => b.opened.length, 'reading');
  await b.runner.wake({ userId: 'u' });
  await check;
  assert.deepEqual(b.sent.map((m) => m.action), ['switch', 'claim']);
  assert.equal([...b.tabs.values()].some((t) => t.url === URL_A), false);
  assert.equal(b.windows.size, 1, 'the window stays: the Bulk Lister works in it now');
  assert.deepEqual(await says(b), [true, null]);
});

test('listing starts and ends again while the check is being closed: nothing is saved and nothing is wrong', async () => {
  const b = await turnedOn({ page: () => new Promise(() => {}) });
  const { busy } = b.runner;
  let looks = 0;
  const check = b.minute();
  await until(() => b.opened.length, 'reading');
  b.runner.busy = async () => ++looks === 1; // a run with nothing to do: over when it is asked again
  await check;
  b.runner.busy = busy;
  assert.ok(looks > 1);
  assert.deepEqual(b.sent.map((m) => m.action), ['switch', 'claim']);
  assert.deepEqual(await says(b), [true, null]);
});

test('the checker and the Bulk Lister open a page at the same time: one window', async () => {
  const b = browser({ windowDelay: 20 });
  const { openTab, closeTab, closeWindow } = b.runner.browser;
  const both = () => Promise.all([openTab(URL_A), wait(5).then(() => openTab('https://www.ebay.com/'))]);
  await both();
  assert.equal(b.windows.size, 1);
  b.tabs.clear(); b.windows.clear(); // the owner closed it: its old number is still known
  const ids = await both();
  assert.equal(b.windows.size, 1);
  await Promise.all(ids.map(closeTab));
  await closeWindow();
  assert.deepEqual([b.tabs.size, b.windows.size], [0, 0]);
});

test('listing starts just as the page answers: nothing is saved', async () => {
  const b = await turnedOn({ page: async () => { await b.runner.wake({ userId: 'u' }); return { success: true, data: PRODUCT }; } });
  await b.minute();
  assert.equal(b.of('save').length, 0);
});

for (const [name, page] of Object.entries({
  'CAPTCHA page': (tab) => { tab.url = 'https://www.amazon.com/errors/validateCaptcha'; return null; },
  'CAPTCHA the page reader reports': () => ({ success: false, error: 'Amazon CAPTCHA detected' }),
  'CAPTCHA in the middle of a scan': () => ({ success: true, data: { ...PRODUCT, variantScanBlocked: true } }),
})) {
  test(`${name}: sends problem "captcha", closes the tab, opens no other page`, async () => {
    const b = await turnedOn({ page, server: { claim: (_b, sent) => (sent.some((m) => m.action === 'problem') ? { status: 200, data: { status: 'paused', code: 'captcha' } } : null) } });
    await b.minute();
    await b.minute();
    assert.deepEqual(b.of('problem').map((m) => m.code), ['captcha']);
    assert.match(b.of('problem')[0].message, /Amazon asks you to confirm you are human/);
    assert.equal(b.of('save').length, 0);
    assert.equal(b.opened.length, 1);
    assert.equal(b.tabs.size, 0);
    assert.deepEqual(await says(b), [true, null], 'it goes on by itself after Continue in admin');
  });
}

for (const [name, page, says] of [
  ['prices in another currency', () => ({ success: true, data: { ...PRODUCT, currency: 'AUD' } }), /^Amazon showed the price in AUD.*US ZIP code/],
  ['a sold-out page in another currency', () => ({ success: true, data: { ...PRODUCT, currency: 'AUD', inStock: false, stockCount: 0 } }), /^Amazon showed the price in AUD.*US ZIP code/],
  ['the Amazon shop of another country', (tab) => { tab.url = 'https://www.amazon.com.au/dp/B0AAAAAAAA'; return null; }, /^Amazon opened amazon\.com\.au.*US ZIP code/],
]) {
  test(`${name}: the whole list waits for the owner, because it is not about this product`, async () => {
    const b = await turnedOn({ page });
    await b.minute();
    assert.deepEqual(b.of('problem').map((m) => m.code), ['captcha'], 'the only code that makes the server wait');
    assert.match(b.of('problem')[0].message, says);
    assert.ok(b.of('problem')[0].message.length <= 300, 'the server cuts it there');
    assert.equal(b.of('save').length, 0);
    assert.equal(b.tabs.size, 0);
  });
}

test('a page without a currency is only about that product', async () => {
  const b = await turnedOn({ page: () => ({ success: true, data: { ...PRODUCT, currency: null } }) });
  await b.minute();
  assert.deepEqual([b.of('save').length, b.of('problem').length], [1, 0]);
});

test('a CAPTCHA report that did not arrive is sent again, and no other page opens before that', async () => {
  let down = true;
  const shared = {};
  const options = { shared, page: () => ({ success: false, error: 'Amazon CAPTCHA detected' }), server: { problem: () => (down ? { status: 503, error: 'x' } : { status: 200, data: { result: 'paused' } }) } };
  const b = await turnedOn(options);
  await b.minute();
  await b.minute();
  assert.deepEqual([b.opened.length, b.of('claim').length, b.of('problem').length, await says(b)], [1, 1, 2, [true, 'offline']]);
  b.kill(); // also after Chrome stopped the worker
  const later = browser(options);
  await later.minute();
  assert.deepEqual([later.opened.length, later.of('claim').length], [1, 1]);
  down = false;
  await later.minute();
  const reports = later.of('problem');
  assert.equal(new Set(reports.map((m) => m.claimId)).size, 2, 'the old one arrived, so it asked for the next product');
  assert.deepEqual([reports[0].claimId, reports[0].message], [reports[3].claimId, reports[3].message]);
  assert.equal(later.of('claim').length, 2);
});

test('sign-out forgets an unsent CAPTCHA report', async () => {
  const b = await turnedOn({ page: () => ({ success: false, error: 'Amazon CAPTCHA detected' }), server: { problem: () => ({ status: 503, error: 'x' }) } });
  await b.minute();
  assert.ok('mustSellCaptcha' in b.local);
  await b.checker.signOut();
  assert.equal('mustSellCaptcha' in b.local, false);
});

test('a page for another product: sends problem "wrong_page"', async () => {
  const b = await turnedOn({ page: () => ({ success: true, data: { ...PRODUCT, asin: 'B0OTHER000' } }) });
  await b.minute();
  assert.deepEqual([b.of('problem').map((m) => m.code), b.of('save').length], [['wrong_page'], 0]);
  assert.match(b.of('problem')[0].message, /different product/);
});

test('a page that cannot be read: its reason is reported', async () => {
  const b = await turnedOn({ page: () => ({ success: false, error: 'Cannot find buybox' }) });
  await b.minute();
  assert.deepEqual(b.of('problem').map((m) => m.code), ['page_failed']);
});

test('the owner closed the window: the product is not blamed', async () => {
  const b = await turnedOn({ page: (tab) => { b.tabs.delete(tab.id); return null; } });
  await b.minute();
  assert.deepEqual(b.sent.map((m) => m.action), ['switch', 'claim']);
  assert.deepEqual(await says(b), [true, null]);
});

test('nothing to do yet: stays on', async () => {
  for (const status of ['idle', 'wait', 'paused']) {
    const b = await turnedOn({ server: { claim: () => ({ status: 200, data: { status, seconds: 5 } }) } });
    await b.minute();
    assert.deepEqual([await says(b), b.opened.length], [[true, null], 0], status);
  }
});

test('server says off: switches itself off with note other_computer', async () => {
  const b = await turnedOn({ server: { claim: () => ({ status: 200, data: { status: 'off' } }) } });
  await b.minute();
  assert.deepEqual(await says(b), [false, 'other_computer']);
  assert.equal(b.alarms.has(ALARM), false);
  assert.equal(b.of('switch').length, 1, 'the other computer keeps its place');
});

test('403: switches itself off with note not_admin', async () => {
  const b = await turnedOn({ server: { claim: () => ({ status: 403, error: 'x' }) } });
  await b.minute();
  assert.deepEqual(await says(b), [false, 'not_admin']);
  assert.equal(b.alarms.has(ALARM), false);
});

test('403 when switching on: stays off', async () => {
  const b = browser({ server: { switch: () => ({ status: 403, error: 'x' }) } });
  assert.deepEqual(await b.checker.turnOn(), { success: false, on: false, note: 'not_admin', version: '1.6.0' });
  assert.equal(b.alarms.has(ALARM), false);
});

test('signed out: switches itself off with note signed_out', async () => {
  const b = await turnedOn();
  b.token = false;
  await b.minute();
  assert.deepEqual(await says(b), [false, 'signed_out']);
  for (const user of [401, 403]) {
    const refused = await turnedOn({ auth: { user }, server: { claim: () => ({ status: 401, error: 'x' }) } });
    await refused.minute();
    assert.deepEqual([await says(refused), refused.of('claim').length, refused.signIns], [[false, 'signed_out'], 2, 0], 'asked again once');
  }
});

test('401 while the sign-in is good, or while nobody can tell: stays on', async () => {
  for (const user of [200, 429, 500, 503]) {
    let down = true;
    const b = await turnedOn({ auth: { user }, server: { claim: () => (down ? { status: 401, error: 'x' } : null) } });
    await b.minute();
    assert.deepEqual([await says(b), b.alarms.has(ALARM), b.of('claim').length], [[true, 'offline'], true, 2], String(user));
    down = false;
    await b.minute();
    assert.deepEqual([await says(b), b.of('save').length], [[true, null], 1]);
  }
});

test('the sign-in service is down while the sign-in must be renewed: stays on', async () => {
  const b = await turnedOn({ auth: { health: 503 } });
  b.token = false;
  await b.minute();
  assert.deepEqual([await says(b), b.signIns], [[true, 'offline'], 0]);
});

test('a sign-in that ran out is renewed once', async () => {
  let n = 0;
  const b = await turnedOn({ server: { claim: () => {
    if (++n > 1) return null;
    b.token = false;
    return { status: 401, error: 'x' };
  } } });
  b.renews = true;
  await b.minute();
  assert.deepEqual([b.signIns, b.of('save').length, await says(b)], [1, 1, [true, null]]);
});

test('temporary trouble: stays on with note offline, tries at the next alarm', async () => {
  for (const status of [0, 429, 500, 503]) {
    let down = true;
    const b = await turnedOn({ server: { claim: () => (down ? { status, error: 'x' } : null) } });
    await b.minute();
    assert.deepEqual(await says(b), [true, 'offline'], String(status));
    assert.ok(b.alarms.has(ALARM));
    down = false;
    await b.minute();
    assert.deepEqual([await says(b), b.of('save').length], [[true, null], 1]);
  }
});

test('a save the server did not take: the tab closes and the next alarm goes on', async () => {
  const b = await turnedOn({ server: { save: () => ({ status: 503, error: 'x' }) } });
  await b.minute();
  assert.deepEqual([await says(b), b.tabs.size, b.of('problem').length], [[true, 'offline'], 0, 0]);
});

test('no connection while the sign-in must be renewed is not "signed out"', async () => {
  const shared = {};
  await turnedOn({ shared });
  const b = browser({ shared, token: false, online: false });
  await b.minute();
  assert.deepEqual([await says(b), b.signIns], [[true, 'offline'], 0]);
});

test('switching on without a connection: stays off and says so', async () => {
  const b = browser({ server: { switch: () => ({ status: 0, error: 'x' }) } });
  assert.deepEqual(await b.checker.turnOn(), { success: false, on: false, note: 'offline', version: '1.6.0' });
});

test('switching off: stops the check, tells the server, and works without a connection', async () => {
  const b = await turnedOn({ page: () => new Promise(() => {}) });
  const check = b.minute();
  await until(() => b.opened.length, 'reading');
  assert.deepEqual(await b.checker.turnOff(), { success: true, on: false, note: null, version: '1.6.0' });
  await check;
  assert.deepEqual(b.sent.map((m) => [m.action, m.on]), [['switch', true], ['claim', undefined], ['switch', false]]);
  assert.deepEqual([b.tabs.size, b.alarms.has(ALARM)], [0, false]);

  const lost = await turnedOn({ server: { switch: (m) => (m.on ? null : { status: 0, error: 'x' }) } });
  assert.deepEqual(await lost.checker.turnOff(), { success: true, on: false, note: 'offline', version: '1.6.0' });
});

test('off and on again at once: on, here and on the server', async () => {
  const b = await turnedOn();
  const [off, on] = await Promise.all([b.checker.turnOff(), b.checker.turnOn()]);
  assert.deepEqual([off.success, on.success, await says(b), b.alarms.has(ALARM)], [true, true, [true, null], true]);
  assert.deepEqual(b.of('switch').map((m) => m.on), [true, false, true]);
});

test('worker stopped during a read: the next alarm closes the old tab and claims again', async () => {
  const shared = {};
  const first = await turnedOn({ shared, page: () => new Promise(() => {}) });
  first.minute();
  await until(() => first.opened.length && Object.keys(shared.session).length > 1, 'reading');
  const [old] = [...shared.tabs.values()].filter((t) => t.url === URL_A);
  first.kill();
  const second = browser({ shared });
  await second.minute();
  assert.equal(shared.tabs.has(old.id), false);
  assert.deepEqual([second.of('claim').length, second.of('save').length], [2, 1]);
  assert.equal(new Set(second.sent.map((m) => m.workerId)).size, 1, 'the same computer');
  assert.deepEqual([shared.tabs.size, shared.windows.size], [0, 0]);
});

test('worker stopped during a read, then switched off: the old tab does not stay open', async () => {
  const shared = {};
  const first = await turnedOn({ shared, page: () => new Promise(() => {}) });
  first.minute();
  await until(() => Object.keys(shared.session).length > 1, 'reading');
  first.kill();
  await browser({ shared }).checker.turnOff();
  await until(() => !shared.tabs.size && !shared.windows.size, 'closed');
});

test('after Chrome restarts, old tab numbers are never touched and the alarm is back', async () => {
  const shared = {};
  const first = await turnedOn({ shared, page: () => new Promise(() => {}) });
  first.minute();
  await until(() => Object.keys(shared.session).length > 1, 'reading');
  const ids = [...shared.tabs.keys()];
  first.kill();
  shared.session = {}; shared.alarms = new Map(); // a new Chrome
  shared.tabs.clear(); shared.windows.clear();
  for (const id of ids) shared.tabs.set(id, { id, windowId: 1, url: 'https://mybank.example', status: 'complete' });
  const second = browser({ shared });
  await until(() => second.alarms.has(ALARM), 'the alarm is set again');
  await second.minute();
  assert.deepEqual([...shared.tabs.keys()], ids, 'the owner’s own pages stay open');
});

test('sign-out: switches off', async () => {
  const b = await turnedOn({ page: () => new Promise(() => {}) });
  const { workerId } = b.sent[0];
  const check = b.minute();
  await until(() => b.opened.length, 'reading');
  await b.checker.signOut();
  await check;
  assert.deepEqual([await says(b), b.alarms.has(ALARM), b.tabs.size], [[false, null], false, 0]);
  assert.deepEqual(b.sent.at(-1), { action: 'switch', on: false, workerId }, 'gives its place back while it still can');
  assert.equal('mustSellChecker' in b.local, false);
  await b.checker.turnOn();
  assert.equal(b.sent.at(-1).workerId, workerId, 'the number names the browser, not the person');
});

test('sign-out: a server that does not answer cannot hold it up, and the sign-in is not renewed', async () => {
  const b = await turnedOn({ server: { switch: (m) => (m.on ? null : new Promise(() => {})) } });
  const out = await Promise.race([b.checker.signOut().then(() => 'done'), wait(1500).then(() => 'stuck')]);
  assert.deepEqual([out, 'mustSellChecker' in b.local], ['done', false]);
  const refused = await turnedOn({ server: { switch: (m) => (m.on ? null : { status: 401, error: 'x' }) } });
  await refused.checker.signOut();
  assert.deepEqual([refused.of('switch').length, refused.renewals], [2, 0], 'a renewed sign-in would be saved after the person signed out');
});

// ── The message router ──────────────────────────────────────────────────────

function router() {
  const did = [];
  const removed = [];
  let listener;
  const answer = (what) => async () => { did.push(what); return { success: true }; };
  globalThis.getUrls = globalThis.getApiKeys = () => ({});
  globalThis.AuthHelper = { isUnlocked: () => false, setUnlocked() {}, setLastCheck() {}, clearNewAuthSession: async () => { did.push('session cleared'); } };
  globalThis.SSMustSellChecker = { status: answer('status'), turnOn: answer('on'), turnOff: answer('off'), signOut: answer('checker signed out') };
  globalThis.SSBulkRunner = { signOut: answer('bulk stopped') };
  globalThis.SSOrderSync = { signOut: async () => {} };
  const win = makeWindow();
  win.chrome = {
    runtime: { id: 'ext', onMessage: { addListener: (fn) => { listener = fn; } } },
    storage: { local: { remove: async (keys, done) => { removed.push(...keys); done?.(); } } },
  };
  loadInto(win, 'background/message-router.js');
  return { did, removed, send: (message, url, id = 'ext') => new Promise((resolve) => listener(message, { id, url }, resolve)) };
}

test('router: only the admin site can switch the checker or ask about it', async () => {
  const { did, send } = router();
  for (const site of ['https://admin.sellersuit.com/must-sell', 'http://localhost:3002/must-sell']) {
    for (const message of [{}, { on: true }, { on: false }]) assert.equal((await send({ action: 'MUST_SELL_CHECKER', ...message }, site)).success, true, site);
  }
  assert.deepEqual(did.splice(0), ['status', 'on', 'off', 'status', 'on', 'off']);
  for (const site of ['https://app.sellersuit.com/', 'https://admin.sellersuit.com.evil.example/', 'http://admin.sellersuit.com/', 'http://localhost:3001/', 'https://www.amazon.com/dp/1', '', undefined]) {
    assert.equal((await send({ action: 'MUST_SELL_CHECKER', on: true }, site)).success, false, String(site));
  }
  assert.equal((await send({ action: 'MUST_SELL_CHECKER', on: true }, 'https://admin.sellersuit.com/', 'other')).success, false);
  assert.deepEqual(did, []);
});

test('router: sign-out also stops the checker, before the sign-in is gone', async () => {
  for (const [action, first] of [['LOGOUT', ['bulk stopped']], ['LOGOUT_EXTENSION_SESSION', []]]) {
    const { did, removed, send } = router();
    assert.equal((await send({ action }, 'https://app.sellersuit.com/')).success, true);
    // The Bulk Lister first: it must not go on while the checker waits for the server.
    assert.deepEqual(did, [...first, 'checker signed out', 'session cleared'], action);
    assert.ok(removed.includes('mustSellChecker') && removed.includes('mustSellCaptcha'));
    assert.equal(removed.includes('mustSellWorkerId'), false);
  }
});
