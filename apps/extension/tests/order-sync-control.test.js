// order-sync-control.test.js — what the button on eBay says, and who may use it.
// Run: node --test apps/extension/tests/order-sync-control.test.js

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeWindow, loadInto } from './helpers/load-global.js';

const win = makeWindow();
loadInto(win, 'background/order-sync-core.js');
loadInto(win, 'content_scripts/order_sync_view.js');
const { view, ending, isHidden, tomorrow, changedSchedule, orderChoice, when, ago } = win.SSOrderSyncView;
const NOW = new Date(2026, 11, 22, 10, 0).getTime();
const MIN = 60_000;
const HOUR = 60 * MIN;
const schedule = { enabled: true, mode: 'interval', everyHours: 6, times: [], savedAt: 0 };
const ready = { userId: 'u', schedule, lastSuccessAt: NOW - 12 * MIN, nextAt: NOW + 5 * HOUR, lastCode: null, newOrders: 0, lastResult: { status: 'synced', updated: 0 } };
const see = (state, more = {}) => view({ state: state && { ...ready, ...state }, ...more }, NOW);

describe('the button in each state', () => {
  test('ready: quiet, no words', () => {
    const v = see({});
    assert.deepEqual([v.look, v.text, v.canSync], ['idle', '', true]);
    assert.deepEqual(v.lines, ['Last synced 12 minutes ago', 'Everything is up to date']);
    assert.equal(v.next, 'Next sync today at 3:00 PM');
  });
  test('automatic sync off', () => {
    const v = see({ schedule: { ...schedule, enabled: false }, nextAt: null });
    assert.deepEqual([v.look, v.text], ['off', '']);
    assert.match(v.next, /only when you press Sync now/);
  });
  test('Sync now shows the real count; a scheduled sync only turns the icon', () => {
    const progress = { step: 'saving', done: 200, total: 640 };
    assert.equal(see({}, { progress: { ...progress, manual: true } }).text, 'Syncing 200 of 640');
    const auto = see({}, { progress });
    assert.deepEqual([auto.look, auto.text, auto.canSync], ['syncing', '', false]);
  });
  test('a sign-in the seller must do stays on the button, with the way to fix it', () => {
    for (const [code, open] of [['ebay_signed_out', 'ebay'], ['signed_out', 'app']]) {
      const v = see({ lastCode: code });
      assert.equal(v.look, 'alert');
      assert.match(v.text, /^Sign in to/);
      assert.equal(v.fix.open, open);
    }
  });
  test('every other failure stays inside the panel and says something', () => {
    for (const code of win.SSOrderSyncCore.CODES.filter((c) => !win.SSOrderSyncCore.NEEDS_SELLER.has(c) || c === 'not_allowed')) {
      const v = see({ lastCode: code });
      assert.deepEqual([v.look, v.text], ['idle', ''], code);
      assert.ok(v.lines[0].length > 20, code);
    }
  });
  test('nobody signed in to SellerSuit: no Sync now, one way forward', () => {
    const v = view({ state: null }, NOW);
    assert.deepEqual([v.canSync, v.fix.open, v.signedOut], [false, 'app', true]);
  });
  test('never says synced after a failure', () => {
    const v = see({ lastCode: 'server', lastSuccessAt: null, lastResult: { status: 'failed', code: 'server' } });
    assert.equal(v.lines[1], 'Orders have not been synced yet');
  });
});

describe('asking before an opened order is saved', () => {
  test('the button asks until the seller answers', () => {
    assert.deepEqual([see({}, { askOrder: true }).look, see({}, { askOrder: true }).text], ['idle', 'Save this order?']);
    assert.equal(see({}, { askOrder: false }).text, '');
  });
  test('a sign-in or a running sync comes first', () => {
    assert.match(see({ lastCode: 'ebay_signed_out' }, { askOrder: true }).text, /^Sign in/);
    assert.match(see({}, { askOrder: true, progress: { step: 'report', manual: true } }).text, /^Syncing/);
  });
  test('the answer belongs to one SellerSuit account', () => {
    const orderSync = { userId: 'a' };
    assert.equal(orderChoice({ orderSync }), 'ask');
    assert.equal(orderChoice({ orderSync, orderPages: { userId: 'a', on: true } }), 'yes');
    assert.equal(orderChoice({ orderSync, orderPages: { userId: 'a', on: false } }), 'no');
    assert.equal(orderChoice({ orderSync, orderPages: { userId: 'b', on: true } }), 'ask');
    assert.equal(orderChoice({ orderPages: { userId: 'a', on: true } }), null);
  });
  test('before the first sync the panel says what Sync now saves', () => {
    assert.match(see({ lastSuccessAt: null, lastResult: null }).lines.join(' '), /90 days.*buyer names, usernames and shipping addresses/);
    assert.doesNotMatch(see({}).lines.join(' '), /buyer names/);
  });
});

describe('the few words when a sync ends', () => {
  test('new orders are always told, nothing new only after Sync now', () => {
    assert.equal(ending({ status: 'synced', added: 1 }).text, '1 new order');
    assert.equal(ending({ status: 'synced', added: 3, manual: true }).text, '3 new orders');
    assert.equal(ending({ status: 'synced', added: 0, manual: true }).text, 'Orders are up to date');
    assert.equal(ending({ status: 'synced', added: 0 }), null);
  });
  test('failures: only after Sync now, and not on top of a sign-in message', () => {
    assert.equal(ending({ status: 'failed', code: 'server' }), null);
    assert.equal(ending({ status: 'failed', code: 'server', manual: true }).look, 'alert');
    assert.equal(ending({ status: 'failed', code: 'busy', manual: true }).text, 'Syncing on another computer');
    assert.equal(ending({ status: 'failed', code: 'ebay_signed_out', manual: true }), null);
  });
});

describe('choices', () => {
  test('hidden until tomorrow means until midnight', () => {
    assert.equal(tomorrow(NOW), new Date(2026, 11, 23).getTime());
    assert.equal(isHidden({ hideUntil: tomorrow(NOW) }, NOW), true);
    assert.equal(isHidden({ hideUntil: tomorrow(NOW) }, tomorrow(NOW)), false);
    assert.equal(isHidden({ hidden: true }, NOW), true);
    assert.equal(isHidden(undefined, NOW), false);
  });
  test('only a real change is saved', () => {
    const d = { on: true, mode: 'interval', everyHours: 6, times: ['09:00'] };
    assert.equal(changedSchedule(d, schedule), null);
    assert.deepEqual(changedSchedule({ ...d, everyHours: 3 }, schedule), { mode: 'interval', everyHours: 3 });
    assert.deepEqual(changedSchedule(d, { ...schedule, enabled: false }), { mode: 'interval', everyHours: 6 });
    assert.deepEqual(changedSchedule({ ...d, on: false }, schedule), { mode: 'off' });
    assert.equal(changedSchedule({ ...d, on: false }, undefined), null);
    assert.deepEqual(changedSchedule({ ...d, mode: 'times', times: ['18:00', '', '09:00', '09:00'] }, schedule), { mode: 'times', times: ['09:00', '18:00'] });
    assert.equal(changedSchedule({ ...d, mode: 'times', times: [''] }, schedule), null);
  });
  test('times read like speech', () => {
    assert.equal(when(NOW - 1, NOW), 'in a moment');
    assert.equal(when(NOW + 24 * HOUR, NOW), 'tomorrow at 10:00 AM');
    assert.equal(ago(NOW - 90 * MIN, NOW), '1 hour ago');
    assert.equal(ago(NOW, NOW), 'just now');
  });
});

describe('who may use it', () => {
  let listener;
  const did = [];
  const calls = [];
  let allowed = false;
  const opened = [];
  win.chrome = {
    runtime: { id: 'me', onMessage: { addListener: (fn) => { listener = fn; } } },
    storage: { local: { get: async () => ({}) } },
    tabs: { create: async ({ url }) => opened.push(url) },
  };
  const g = globalThis;
  g.getUrls = () => ({ WEB_APP_BASE: 'https://sellersuit.com' });
  g.getApiKeys = () => ({});
  g.AuthHelper = {
    isUnlocked: () => false, verifyAuthStatus: async () => false,
    callEdgeFunction: async (name) => { calls.push(name); return { data: {} }; },
  };
  g.SSEbayReport = { SELLER_HUB: 'https://www.ebay.com/sh/ord' };
  g.SSOrderSyncCore = win.SSOrderSyncCore;
  g.SSOrderSync = {
    sync: async (o) => { did.push(['sync', o]); return { status: 'synced', added: 1 }; },
    saveSchedule: async (s) => { did.push(['save', s]); },
    ensurePlan: async () => { did.push(['status']); },
    seen: async () => { did.push(['seen']); },
    saveOrderPages: async (on) => { did.push(['orderPages', on]); },
    orderPagesAllowed: async () => allowed,
  };
  loadInto(win, 'background/message-router.js');
  const send = (msg, sender) => new Promise((done) => listener({ action: 'ORDER_SYNC_CONTROL', ...msg }, sender, done));
  const hub = { id: 'me', frameId: 0, url: 'https://www.ebay.com/sh/ord?filter=status' };

  test('only our script, in the page itself, on Seller Hub', async () => {
    for (const bad of [
      { ...hub, id: 'other' }, { ...hub, frameId: 3 }, { ...hub, frameId: undefined },
      { ...hub, url: 'https://www.ebay.com/itm/1' }, { ...hub, url: 'https://www.ebay.com.evil.com/sh/ord' },
      { ...hub, url: 'http://www.ebay.com/sh/ord' }, { ...hub, url: 'https://www.amazon.com/sh/ord' }, {}, undefined,
    ]) {
      assert.equal((await send({ cmd: 'sync' }, bad)).ok, false, JSON.stringify(bad));
    }
    assert.deepEqual(did, []);
  });
  test('each command reaches the one engine', async () => {
    assert.equal((await send({ cmd: 'sync' }, hub)).ok, true);
    await send({ cmd: 'save', schedule: { mode: 'off' } }, hub);
    await send({ cmd: 'seen' }, hub);
    await send({ cmd: 'status' }, hub);
    assert.deepEqual(did, [['sync', { manual: true }], ['save', { mode: 'off' }], ['seen'], ['status']]);
    assert.equal((await send({ cmd: 'signOut' }, hub)).ok, false);
  });
  test('only a clear yes counts as an answer', async () => {
    did.length = 0;
    await send({ cmd: 'orderPages', on: true }, hub);
    await send({ cmd: 'orderPages', on: 'yes' }, hub);
    await send({ cmd: 'orderPages' }, hub);
    assert.deepEqual(did, [['orderPages', true], ['orderPages', false], ['orderPages', false]]);
  });
  test('an opened order goes to the server only while the seller agrees', async () => {
    const order = { action: 'sync_ebay_orders', payload: { orders: [{ ebay_order_id: '1' }] } };
    assert.equal((await send(order, hub)).ok, false);
    assert.deepEqual(calls, []);
    allowed = true;
    assert.equal((await send(order, hub)).ok, true);
    assert.deepEqual(calls, ['sync-ebay-orders']);
  });
  test('the page can name a place, never give an address', async () => {
    await send({ cmd: 'open', page: 'orders' }, hub);
    assert.deepEqual(opened, ['https://sellersuit.com/dashboard/ebay/orders']);
    for (const page of ['https://evil.com', 'constructor', undefined]) {
      const res = await send({ cmd: 'open', page }, hub);
      assert.equal(res.ok, false, String(page));
    }
    assert.equal(opened.length, 1);
  });
});

describe('where it runs', () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  test('Seller Hub only, the same in every build', () => {
    for (const m of ['manifest.json', 'manifest.dev.json', 'manifest.prod.json']) {
      const mine = JSON.parse(read(m)).content_scripts.filter((c) => c.js.some((f) => f.includes('order_sync')));
      assert.equal(mine.length, 1, m);
      assert.deepEqual(mine[0].matches, ['https://www.ebay.com/sh/*', 'https://www.ebay.com/mesh/ord*']);
      assert.ok(!mine[0].all_frames);
    }
  });
  test('it asks eBay for nothing and writes no HTML', () => {
    const src = read('content_scripts/order_sync_control.js');
    assert.doesNotMatch(src, /\bfetch\(|XMLHttpRequest|innerHTML|insertAdjacentHTML/);
    assert.match(src, /mode: 'closed'/);
  });
});
