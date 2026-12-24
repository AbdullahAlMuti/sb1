/* global structuredClone, setTimeout */
// order-sync.test.js — the sync engine against a fake browser, eBay and server.
// Run: node --test apps/extension/tests/order-sync.test.js

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeWindow, loadInto } from './helpers/load-global.js';

const HOUR = 3_600_000;
const HEAD = 'Order Number,Sales Record Number,Buyer Name,Total Price,Sale Date,Paid On Date';
const csv = (n) => [HEAD, ...Array.from({ length: n }, (_, i) => `11-22222-${10000 + i},${i},A,$5.00,Nov-17-26,Nov-17-26`)].join('\n');

function area(data = {}) {
  return {
    data,
    get: async (keys) => {
      if (keys === null) return { ...data };
      return structuredClone(Object.fromEntries([keys].flat().filter((k) => k in data).map((k) => [k, data[k]])));
    },
    set: async (o) => { Object.assign(data, structuredClone(o)); },
    remove: async (keys) => { for (const k of [keys].flat()) delete data[k]; },
  };
}

function setup({ settings = {}, orders = 3, tabs = [], pages, server = {}, token = 'jwt', storage = {}, session = {} } = {}) {
  const row = { is_sync_enabled: true, schedule_mode: 'interval', sync_every_hours: 6, ...settings };
  const t = { row, calls: [], bodies: [], alarms: {}, tabs: [...tabs], opened: [], closed: [], saved: [], lease: null, runs: 0, token, userId: 'user-a' };
  const answers = [...(pages || [])];
  let nextTab = 100;
  const win = makeWindow();
  let uuid = 0;
  win.crypto = { randomUUID: () => `run-${++uuid}` };
  win.getUrls = () => ({ WEB_APP_DASHBOARD: 'https://sellersuit.com/dashboard' });
  win.chrome = {
    storage: { local: area(storage), session: area(session) },
    runtime: { getPlatformInfo: async () => ({}) },
    alarms: {
      get: async (n) => t.alarms[n],
      create: async (n, o) => { t.alarms[n] = o; },
      clear: async (n) => delete t.alarms[n],
    },
    tabs: {
      query: async () => t.tabs,
      get: async (id) => {
        const tab = t.tabs.find((x) => x.id === id);
        if (!tab) throw new Error(`No tab with id: ${id}.`);
        t.onTabGet?.(tab);
        return tab;
      },
      create: async ({ url, active }) => {
        const tab = { id: nextTab++, url: t.redirect || url, active, status: 'complete' };
        t.tabs.push(tab); t.opened.push(url);
        return tab;
      },
      remove: async (id) => { t.closed.push(id); t.tabs = t.tabs.filter((x) => x.id !== id); },
    },
    scripting: {
      executeScript: async ({ target }) => {
        t.runs++;
        await new Promise((r) => setTimeout(r, 5));
        const a = answers.length ? answers.shift() : { ok: true, csv: csv(orders) };
        t.onDownload?.(target.tabId);
        if (a instanceof Error) throw a;
        return [{ result: a }];
      },
    },
  };
  win.AuthHelper = {
    getAuthToken: async () => ({ token: t.token }),
    callEdgeFunction: async (name, body) => {
      const key = body.action || 'save';
      t.calls.push(key); t.bodies.push(body);
      if (!t.token) return { error: 'x', status: 401 };
      const custom = await server[key]?.(body, t);
      if (custom) return custom;
      const ok = (data) => ({ data, error: null, status: 200 });
      if (key === 'settings') return ok({ userId: t.userId, now: new Date().toISOString(), settings: { ...row } });
      if (key === 'begin') {
        if (t.lease) return ok({ status: 'busy' });
        t.lease = body.runId;
        return ok({ status: 'started', runId: t.lease });
      }
      if (key === 'save-schedule') {
        Object.assign(row, body.schedule.mode === 'off' ? { is_sync_enabled: false }
          : { is_sync_enabled: true, schedule_mode: body.schedule.mode, sync_every_hours: body.schedule.everyHours, sync_times: body.schedule.times });
        return ok({ success: true, userId: t.userId });
      }
      if (key === 'finish') {
        if (t.lease !== body.runId) return ok({ ended: false });
        t.finished = body; t.lease = null;
        if (!body.errorCode) row.last_success_at = new Date().toISOString();
        return ok({ ended: true });
      }
      if (body.run_id !== t.lease) return { error: 'replaced', status: 423 };
      t.saved.push(...body.orders);
      return ok({ synced: body.orders.length, updated: 0, unchanged: 0, failed: 0 });
    },
  };
  for (const f of ['common/sync-utils.js', 'background/order-sync-core.js', 'background/ebay-report.js', 'background/order-sync.js']) loadInto(win, f);
  t.sync = win.SSOrderSync;
  t.state = () => win.chrome.storage.local.data.orderSync;
  t.area = win.chrome.storage.local;
  t.local = t.area.data;
  t.alarmIn = () => t.alarms['ebay-order-sync'] && t.alarms['ebay-order-sync'].when - Date.now();
  return t;
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 3000, `${a} is not near ${b}`);
const ago = (ms) => new Date(Date.now() - ms).toISOString();

describe('one sync at a time', () => {
  test('many triggers at once share a single run and all get its real result', async () => {
    const t = setup();
    const results = await Promise.all([t.sync.sync(), t.sync.sync({ manual: true }), t.sync.sync(), t.sync.sync({ manual: true })]);
    assert.equal(t.runs, 1);
    assert.equal(t.saved.length, 3);
    for (const r of results) assert.equal(r.status, 'synced');
  });
  test('Sync now pressed while a scheduled check finds nothing to do still syncs once', async () => {
    const t = setup({ settings: { last_success_at: ago(HOUR) } });
    const [scheduled, a, b] = await Promise.all([t.sync.sync(), t.sync.sync({ manual: true }), t.sync.sync({ manual: true })]);
    assert.equal(scheduled.status, 'skipped');
    assert.equal(a.status, 'synced');
    assert.equal(b.status, 'synced');
    assert.equal(t.runs, 1);
  });
  test('another computer holding the lease: nothing is downloaded, retried in 15 minutes', async () => {
    const t = setup();
    t.lease = 'other';
    const r = await t.sync.sync();
    assert.equal(r.code, 'busy');
    assert.equal(t.runs, 0);
    near(t.alarmIn(), 15 * 60_000);
  });
  test('a failed run does not block the next one', async () => {
    const t = setup({ pages: [{ ok: false, code: 'ebay_failed' }] });
    assert.equal((await t.sync.sync()).code, 'ebay_failed');
    assert.equal((await t.sync.sync()).status, 'synced');
  });
});

describe('only on schedule', () => {
  test('opening the dashboard never downloads anything, only plans', async () => {
    const t = setup({ settings: { last_success_at: ago(2 * HOUR) } });
    for (let i = 0; i < 5; i++) await t.sync.refresh();
    assert.equal(t.runs, 0);
    near(t.alarmIn(), 4 * HOUR);
  });
  test('no saved schedule means no alarm and no automatic sync, but Sync now works', async () => {
    const t = setup({ settings: { schedule_mode: null } });
    await t.sync.refresh();
    assert.equal(t.alarmIn(), undefined);
    assert.equal((await t.sync.sync()).status, 'skipped');
    assert.equal((await t.sync.sync({ manual: true })).status, 'synced');
    assert.equal(t.alarmIn(), undefined);
  });
  test('an alarm that fires early does nothing', async () => {
    const t = setup({ settings: { last_success_at: ago(HOUR) } });
    assert.equal((await t.sync.sync()).status, 'skipped');
    assert.equal(t.runs, 0);
    near(t.alarmIn(), 5 * HOUR);
  });
  test('after a sync the next one is a full interval away', async () => {
    const t = setup();
    await t.sync.sync();
    near(t.alarmIn(), 6 * HOUR);
  });
  test('opening the dashboard keeps a planned retry where it was', async () => {
    const t = setup({ pages: [{ ok: false, code: 'ebay_failed' }] });
    await t.sync.sync();
    await t.sync.refresh();
    near(t.alarmIn(), 15 * 60_000);
  });
  test('a server clock ahead or behind does not cause repeat syncs', async () => {
    for (const skew of [-10 * 60_000, 10 * 60_000]) {
      const t = setup({ settings: { sync_every_hours: 1, last_success_at: new Date(Date.now() + skew - 30 * 60_000).toISOString() } });
      t.now = () => new Date(Date.now() + skew).toISOString();
      const t2 = setup({
        settings: t.row,
        server: { settings: () => ({ data: { userId: 'user-a', now: t.now(), settings: t.row }, error: null, status: 200 }) },
      });
      assert.equal((await t2.sync.sync()).status, 'skipped');
      near(t2.alarmIn(), 30 * 60_000);
    }
  });
  test('a restarted worker puts back a missing alarm and leaves a present one alone', async () => {
    const at = Date.now() + HOUR;
    const t = setup({ storage: { orderSync: { nextAt: at } } });
    await t.sync.restore();
    near(t.alarmIn(), HOUR);
    t.alarms['ebay-order-sync'] = { when: 1 };
    await t.sync.restore();
    assert.equal(t.alarms['ebay-order-sync'].when, 1);
  });
  test('the old 15-minute repeating alarm is removed', async () => {
    const t = setup();
    t.alarms['ebay-order-sync'] = { periodInMinutes: 15 };
    await t.sync.restore();
    assert.equal(t.alarms['ebay-order-sync'], undefined);
  });
});

describe('eBay access', () => {
  const shop = { id: 1, url: 'https://www.ebay.com/itm/1', status: 'complete' };
  const hub = { id: 2, url: 'https://www.ebay.com/sh/ord', status: 'complete' };
  test('an open eBay tab is used and left open', async () => {
    const t = setup({ tabs: [shop, hub] });
    let used;
    t.onDownload = (id) => { used = id; };
    await t.sync.sync();
    assert.equal(used, 2);
    assert.deepEqual([t.opened, t.closed], [[], []]);
  });
  test('refused or closed page: one retry in a background tab, which is then closed', async () => {
    for (const first of [{ ok: false, code: 'ebay_refused' }, new Error('Frame with ID 0 was removed.')]) {
      const t = setup({ tabs: [shop], pages: [first] });
      assert.equal((await t.sync.sync()).status, 'synced');
      assert.equal(t.runs, 2);
      assert.deepEqual(t.closed, [100]);
    }
  });
  test('signed out of eBay: tab closed, clear message, no quick retry', async () => {
    const t = setup();
    t.redirect = 'https://signin.ebay.com/ws';
    const r = await t.sync.sync();
    assert.equal(r.code, 'ebay_signed_out');
    assert.match(r.error, /Sign in to eBay/);
    assert.equal(t.finished.errorCode, 'ebay_signed_out');
    assert.deepEqual(t.closed, [100]);
    near(t.alarmIn(), 6 * HOUR);
  });
  test('a web page instead of a report is a failure, not "no orders"', async () => {
    const t = setup({ pages: [{ ok: true, csv: '<html>Order number</html>' }] });
    assert.equal((await t.sync.sync()).code, 'ebay_failed');
  });
  test('a report with no orders is a success', async () => {
    const t = setup({ orders: 0 });
    assert.deepEqual(await t.sync.sync(), { status: 'synced', total: 0, added: 0, updated: 0, unchanged: 0 });
  });
  test('a tab left behind by a stopped worker is closed on the next start', async () => {
    const left = (active) => setup({ session: { orderSyncTempTab: 9 }, tabs: [{ ...hub, id: 9, active }, { ...shop, active: false }] });
    const t = left(false);
    await t.sync.restore();
    assert.deepEqual(t.closed, [9]);
    const inUse = left(true); // the seller has switched to it
    await inUse.sync.restore();
    assert.deepEqual(inUse.closed, []);
  });
});

describe('saving', () => {
  test('orders go up in batches of 200 for the account that started the run', async () => {
    const t = setup({ orders: 450, server: { save: (b, x) => { (x.sizes ??= []).push([b.orders.length, b.expected_user_id]); } } });
    assert.equal((await t.sync.sync()).added, 450);
    assert.deepEqual(t.sizes, [[200, 'user-a'], [200, 'user-a'], [50, 'user-a']]);
  });
  test('orders the server could not save make the run fail', async () => {
    const t = setup({ server: { save: () => ({ data: { synced: 2, failed: 1 }, error: null, status: 200 }) } });
    const r = await t.sync.sync();
    assert.equal(r.code, 'server');
    assert.equal(t.state().lastSuccessAt, null);
    near(t.alarmIn(), 15 * 60_000);
  });
  test('account changed on the server side: stops at once', async () => {
    const t = setup({ orders: 450, server: { save: () => ({ error: 'changed', status: 409 }) } });
    assert.equal((await t.sync.sync()).code, 'account_changed');
    assert.equal(t.calls.filter((c) => c === 'save').length, 1);
  });
  test('signing out during a sync saves nothing and leaves nothing behind', async () => {
    const t = setup();
    t.onDownload = () => { t.token = null; t.sync.signOut(); };
    assert.equal((await t.sync.sync()).status, 'failed');
    assert.equal(t.saved.length, 0);
    assert.equal(t.state(), undefined);
    assert.equal(t.alarmIn(), undefined);
  });
  test('a run whose result never reached the server is not called a success', async () => {
    const t = setup({ server: { finish: () => ({ error: 'net', status: 0 }) } });
    assert.equal((await t.sync.sync()).code, 'network');
  });
});

describe('a run that lost its place', () => {
  test('every batch names its run', async () => {
    const t = setup({ orders: 250 });
    await t.sync.sync();
    const begun = t.bodies.find((b) => b.action === 'begin').runId;
    assert.deepEqual(t.bodies.filter((b) => b.orders).map((b) => b.run_id), [begun, begun]);
  });
  test('another computer took over during the download: nothing is saved, no success is claimed', async () => {
    const t = setup({ orders: 450 });
    t.onDownload = () => { t.lease = 'other'; };
    const r = await t.sync.sync({ manual: true });
    assert.equal(r.code, 'busy');
    assert.equal(t.saved.length, 0);
    assert.equal(t.calls.filter((c) => c === 'save').length, 1);
    assert.equal(t.lease, 'other');
    assert.equal(t.state().lastSuccessAt, null);
  });
  test('Chrome stopped the extension half way: Sync now works at once', async () => {
    const t = setup({ storage: { orderSyncRun: 'dead', orderSyncProgress: { step: 'saving' } } });
    t.lease = 'dead';
    assert.equal((await t.sync.sync({ manual: true })).status, 'synced');
    assert.equal(t.bodies.find((b) => b.action === 'finish').errorCode, 'stopped');
  });
  test('a restarted worker ends the dead run and shows no false progress', async () => {
    const t = setup({ storage: { orderSyncRun: 'dead', orderSyncProgress: { step: 'saving' }, orderSync: { userId: 'user-a', nextAt: 5 } } });
    t.lease = 'dead';
    await t.sync.restore();
    assert.equal(t.lease, null);
    assert.equal(t.local.orderSyncRun, undefined);
    assert.equal(t.local.orderSyncProgress, undefined);
    assert.equal(t.state().lastCode, 'stopped');
  });
  test('restart and Sync now at the same moment do not end the new run', async () => {
    const t = setup({ storage: { orderSyncRun: 'dead' } });
    t.lease = 'dead';
    const [, r] = await Promise.all([t.sync.restore(), t.sync.sync({ manual: true })]);
    assert.equal(r.status, 'synced');
    assert.equal(t.runs, 1);
  });
  test('the answer to "begin" is lost: the run is still ended', async () => {
    const t = setup({ server: { begin: (b, x) => { x.lease = b.runId; return { error: 'net', status: 0 }; } } });
    assert.equal((await t.sync.sync()).code, 'network');
    assert.equal(t.lease, null);
  });
  test('nothing is left behind after a normal run', async () => {
    const t = setup();
    await t.sync.sync();
    assert.equal(t.local.orderSyncRun, undefined);
    assert.equal(t.local.orderSyncProgress, undefined);
  });
  test('signing out during a sync frees the account for the next sync', async () => {
    const t = setup();
    let out;
    t.onDownload = () => { out = t.sync.signOut().then(() => { t.token = null; }); };
    await t.sync.sync();
    await out;
    assert.equal(t.lease, null);
    assert.equal(t.saved.length, 0);
    assert.equal(t.local.orderSyncRun, undefined);
    assert.equal(t.state(), undefined);
  });
});

describe('signing out', () => {
  test('at any moment of a schedule refresh, nothing comes back afterwards', async () => {
    for (let wait = 0; wait < 14; wait++) {
      const t = setup({ storage: { orderSync: { userId: 'user-a', newOrders: 2, schedule: {} } } });
      const work = Promise.allSettled([t.sync.refresh(), t.sync.seen()]);
      for (let i = 0; i < wait; i++) await null;
      await t.sync.signOut();
      await work;
      assert.equal(t.state(), undefined, `state after ${wait}`);
      assert.equal(t.alarmIn(), undefined, `alarm after ${wait}`);
    }
  });
  test('does not wait for a slow server', async () => {
    const t = setup({ server: { settings: () => new Promise(() => {}) } });
    t.sync.refresh();
    await null;
    const r = await Promise.race([t.sync.signOut().then(() => 'done'), new Promise((x) => setTimeout(() => x('stuck'), 200))]);
    assert.equal(r, 'done');
  });
});

describe('saving orders the seller opens', () => {
  test('off until this account says yes, and off again after a no', async () => {
    const t = setup();
    await t.sync.refresh();
    assert.equal(await t.sync.orderPagesAllowed(), false);
    await t.sync.saveOrderPages(true);
    assert.equal(await t.sync.orderPagesAllowed(), true);
    assert.equal(t.local.orderPages.userId, 'user-a');
    near(t.local.orderPages.at, Date.now());
    await t.sync.saveOrderPages(false);
    assert.equal(await t.sync.orderPagesAllowed(), false);
  });
  test('one account never answers for another', async () => {
    const t = setup();
    await t.sync.refresh();
    await t.sync.saveOrderPages(true);
    await t.sync.signOut();
    assert.equal(await t.sync.orderPagesAllowed(), false);
    t.userId = 'user-b';
    await t.sync.refresh();
    assert.equal(await t.sync.orderPagesAllowed(), false);
  });
  test('needs a SellerSuit sign-in', async () => {
    const t = setup();
    await assert.rejects(t.sync.saveOrderPages(true));
    assert.equal(t.local.orderPages, undefined);
  });
});

describe('schedule changes', () => {
  test('saved from eBay: stored on the server and planned at once', async () => {
    const t = setup({ settings: { schedule_mode: null, last_success_at: ago(HOUR) } });
    await t.sync.saveSchedule({ mode: 'interval', everyHours: 3 });
    assert.equal(t.row.sync_every_hours, 3);
    assert.equal(t.state().schedule.enabled, true);
    near(t.alarmIn(), 2 * HOUR);
  });
  test('changed while a sync is running: the next sync follows the new schedule', async () => {
    const t = setup();
    let saving;
    t.onDownload = () => { saving = t.sync.saveSchedule({ mode: 'interval', everyHours: 12 }); };
    await t.sync.sync();
    await saving;
    assert.equal(t.state().schedule.everyHours, 12);
    near(t.alarmIn(), 12 * HOUR);
  });
  test('turned off while a sync is running: no next sync', async () => {
    const t = setup();
    let saving;
    t.onDownload = () => { saving = t.sync.saveSchedule({ mode: 'off' }); };
    await t.sync.sync();
    await saving;
    assert.equal(t.alarmIn(), undefined);
  });
  test('changed on another computer: the next run picks it up', async () => {
    const t = setup();
    await t.sync.refresh();
    t.row.sync_every_hours = 8;
    await t.sync.sync();
    near(t.alarmIn(), 8 * HOUR);
  });
  test('two changes at once: the plan matches what the server kept', async () => {
    const t = setup({ settings: { last_success_at: ago(0) } });
    await Promise.all([t.sync.saveSchedule({ mode: 'interval', everyHours: 2 }), t.sync.saveSchedule({ mode: 'interval', everyHours: 4 }), t.sync.refresh()]);
    assert.equal(t.state().schedule.everyHours, t.row.sync_every_hours);
    near(t.alarmIn(), t.row.sync_every_hours * HOUR);
  });
});

describe('what the seller sees', () => {
  const watch = (t) => {
    const seen = [];
    const { set } = t.area;
    t.area.set = async (o) => { if (o.orderSyncProgress) seen.push(structuredClone(o.orderSyncProgress)); return set(o); };
    return seen;
  };
  test('real progress: report first, then saved orders out of all', async () => {
    const t = setup({ orders: 450 });
    const seen = watch(t);
    await t.sync.sync({ manual: true });
    assert.deepEqual(seen.map((p) => [p.step, p.done, p.total]),
      [['report', 0, 0], ['saving', 0, 450], ['saving', 200, 450], ['saving', 400, 450], ['saving', 450, 450]]);
    assert.ok(seen.every((p) => p.manual));
  });
  test('Sync now during a scheduled run makes that run the seller\'s own', async () => {
    const t = setup();
    const seen = watch(t);
    let joined;
    t.onDownload = () => { joined = t.sync.sync({ manual: true }); };
    await t.sync.sync();
    await joined;
    assert.equal(seen[0].manual, false);
    assert.equal(seen.at(-1).manual, true);
    assert.equal(t.state().lastResult.manual, true);
    assert.equal(t.runs, 1);
  });
  test('the result is kept, and new orders add up until the seller looks', async () => {
    const t = setup();
    await t.sync.sync();
    await t.sync.sync({ manual: true });
    const { lastResult, newOrders } = t.state();
    assert.deepEqual([lastResult.status, lastResult.added, lastResult.manual, newOrders], ['synced', 3, true, 6]);
    await t.sync.seen();
    assert.equal(t.state().newOrders, 0);
  });
});

describe('SellerSuit sign-in', () => {
  test('an expired sign-in is renewed by the dashboard in a background tab', async () => {
    const t = setup({ token: null, storage: { saasRefreshToken: 'r', dashboardOrigin: 'https://app.sellersuit.com' }, tabs: [] });
    t.onTabGet = () => { t.token = 'new'; };
    assert.equal((await t.sync.sync()).status, 'synced');
    assert.equal(t.opened[0], 'https://app.sellersuit.com/dashboard');
    assert.ok(t.closed.includes(100));
  });
  test('never signed in: fails without opening anything', async () => {
    const t = setup({ token: null });
    assert.equal((await t.sync.sync({ manual: true })).code, 'signed_out');
    assert.deepEqual(t.opened, []);
  });
});

describe('nothing else can start a sync', () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  test('only the alarm and the two Sync now buttons (dashboard, eBay) call the engine', () => {
    const calls = (f) => (read(f).match(/SSOrderSync\.sync\(/g) || []).length;
    assert.equal(calls('background/alarm-handler.js'), 1);
    assert.equal(calls('background/message-router.js'), 2);
    assert.equal(calls('background/order-sync.js'), 0);
  });
  test('no content script asks for a full sync except the dashboard bridge', () => {
    for (const m of ['manifest.json', 'manifest.dev.json', 'manifest.prod.json']) {
      const scripts = JSON.parse(read(m)).content_scripts.flatMap((c) => c.js);
      assert.ok(!scripts.some((s) => /sync_trigger/.test(s)), m);
      for (const s of new Set(scripts)) if (!s.endsWith('bridge.js')) assert.ok(!read(s).includes('trigger_ebay_sync'), s);
    }
  });
});
