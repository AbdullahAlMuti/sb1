// order-sync.js — the only code that starts an eBay order sync.
//
// One run at a time: `running` lives in the worker's memory, so it cannot stay stuck
// after the browser stops the worker, and the server lease does the same across computers.
// Every save names its run, and the server refuses a run that another one has replaced.
// Opening the dashboard or eBay never starts a sync; it only refreshes the schedule.
(function (root) {
  'use strict';

  const Core = root.SSOrderSyncCore;
  const Report = root.SSEbayReport;
  const { fail } = Core;

  const ALARM = 'ebay-order-sync';
  const STATE_KEY = 'orderSync';
  const ORDER_PAGES_KEY = 'orderPages'; // the seller's answer: may an order they open be saved?
  const PROGRESS_KEY = 'orderSyncProgress';
  // The run this browser has open on the server. It outlives the worker, so a run that
  // Chrome cut off can be ended instead of blocking the account.
  const RUN_KEY = 'orderSyncRun';
  const OLD_KEYS = ['userEbaySettings', 'ebaySyncEnabled', 'ebaySyncInterval', 'ebaySyncDays',
    'ebaySessionRequired', 'ebay_orders_cache_v1'];
  const REPORT_DAYS = 90;
  const BATCH = 200;
  // Older reports are not worth saving, and the dashboard stops waiting after six minutes.
  const RUN_LIMIT = 330_000;

  let running = null;
  // Goes up on sign-out, so a run that is still finishing cannot write old state back.
  let session = 0;
  let currentRun = null;
  let ending = null;
  let progress = null;
  // The seller pressed Sync now for this run, or while it was already going.
  let asked = false;

  // Reading the schedule and writing it down happen one at a time, so an older
  // schedule can never be written over a newer one.
  let queue = Promise.resolve();
  const inTurn = (work) => {
    const mine = queue.then(work);
    queue = mine.catch(() => {});
    return mine;
  };

  const readState = async () => (await chrome.storage.local.get(STATE_KEY))[STATE_KEY] || null;
  const writeState = (state) => chrome.storage.local.set({ [STATE_KEY]: state, lastSyncTime: state.lastSuccessAt || null });

  async function call(name, body, timeout = 30_000) {
    const res = await root.AuthHelper.callEdgeFunction(name, body, { timeout });
    if (!res.error) return res.data;
    const code = { 0: 'network', 401: 'signed_out', 403: 'not_allowed', 409: 'account_changed', 423: 'busy' }[res.status] || 'server';
    const err = fail(code, `${name} ${res.status}`);
    err.status = res.status;
    err.retryAfter = res.retryAfter;
    throw err;
  }

  // ── Schedule ──────────────────────────────────────────────────────────────

  async function setAlarm(at) {
    if (!at) return chrome.alarms.clear(ALARM);
    return chrome.alarms.create(ALARM, { when: Math.max(at, Date.now() + 1000) });
  }

  /** Writes the plan down, unless the seller has signed out since `mine`. */
  async function store(state, mine, withAlarm) {
    if (mine !== session) return;
    await writeState(state);
    if (withAlarm && mine === session) await setAlarm(state.nextAt);
  }

  /** Reads the seller's schedule from the server. Times are turned into this computer's clock. */
  async function loadSettings() {
    const mine = session;
    const { userId, now, settings } = await call('order-sync', { action: 'settings' });
    const offset = Date.now() - Date.parse(now);
    const old = await readState();
    const sameUser = old?.userId === userId;
    const last = Date.parse(settings?.last_success_at || '');
    const state = {
      userId,
      schedule: Core.normalizeSchedule(settings),
      offset,
      lastSuccessAt: Number.isFinite(last) ? last + offset : null,
      resyncRequested: settings?.sync_state === 'reset_requested',
      failures: sameUser ? old.failures || 0 : 0,
      nextAt: sameUser ? old.nextAt || null : null,
      retry: sameUser ? !!old.retry : false,
      lastCode: sameUser ? old.lastCode || null : null,
      lastResult: sameUser ? old.lastResult || null : null,
      newOrders: sameUser ? old.newOrders || 0 : 0,
    };
    if (mine !== session) throw fail('account_changed');
    const changed = !sameUser || JSON.stringify(old.schedule) !== JSON.stringify(state.schedule);
    return { state, changed };
  }

  function dueSince(state, now) {
    if (state.schedule.enabled && state.resyncRequested) return 0;
    return Core.dueSince(state.schedule, state.lastSuccessAt, now);
  }

  /** Dashboard opened, schedule saved, or browser started: update the plan, sync nothing. */
  function refresh() {
    const mine = session;
    return inTurn(async () => {
      const { state, changed } = await loadSettings();
      // The run plans the next one when it ends, with the schedule stored here.
      if (running) return store(state, mine);
      const now = Date.now();
      // The run that was missed for want of a SellerSuit sign-in can happen now.
      if (state.lastCode === 'signed_out') state.retry = false;
      // Keep a planned retry: opening the dashboard must not bring it forward or push it back.
      if (changed || !state.retry || !state.nextAt) {
        state.retry = false;
        state.failures = 0;
        state.nextAt = state.schedule.enabled && state.resyncRequested
          ? now
          : Core.nextRunAt(state.schedule, state.lastSuccessAt, now);
      }
      await store(state, mine, true);
    });
  }

  /** The schedule chosen on eBay. It is stored in the same place as the dashboard's. */
  async function saveSchedule(schedule) {
    await ensureSignedIn();
    await call('order-sync', { action: 'save-schedule', schedule });
    await refresh();
  }

  /** Someone is looking: make sure there is a plan to show. Never starts a sync. */
  async function ensurePlan() {
    if (!(await readState()) && (await root.AuthHelper.getAuthToken()).token) await refresh();
  }

  /** The seller has looked at the result: stop counting those orders as new. */
  function seen() {
    const mine = session;
    return inTurn(async () => {
      const state = await readState();
      if (state?.newOrders) await store({ ...state, newOrders: 0 }, mine);
    });
  }

  /** Every time the worker starts: put the alarm back only if it is missing. */
  async function restore() {
    const alarm = await chrome.alarms.get(ALARM);
    if (alarm?.periodInMinutes) await chrome.alarms.clear(ALARM); // from older versions
    const state = await readState();
    if (state?.nextAt && (!alarm || alarm.periodInMinutes)) await setAlarm(state.nextAt);
    if (!running) {
      await chrome.storage.local.remove(PROGRESS_KEY);
      await Report.closeLeftoverTab();
      await endLeftoverRun().catch(() => {}); // offline: the next sync tries again
    }
    await chrome.storage.local.remove(OLD_KEYS);
  }

  /** Ends the run that was open when Chrome stopped the worker, if there is one. */
  function endLeftoverRun() {
    const mine = session;
    ending ||= (async () => {
      const id = (await chrome.storage.local.get(RUN_KEY))[RUN_KEY];
      if (!id || id === currentRun) return;
      await call('order-sync', { action: 'finish', runId: id, errorCode: 'stopped' }, 10_000);
      await chrome.storage.local.remove(RUN_KEY);
      await inTurn(async () => {
        const state = await readState();
        if (state && !running) await store({ ...state, lastCode: 'stopped' }, mine);
      });
    })().finally(() => { ending = null; });
    return ending;
  }

  // ── Running ───────────────────────────────────────────────────────────────

  /** What the button on eBay shows while a run is going. */
  async function report(step, done = 0, total = 0) {
    progress = { step, done, total };
    await showProgress();
  }
  const showProgress = () => chrome.storage.local.set({ [PROGRESS_KEY]: { ...progress, manual: asked, at: Date.now() } });

  /**
   * SellerSuit sign-ins last about an hour. The web app renews its own, and only the web
   * app: two renewers would sign the seller out. So when it has run out, open the
   * dashboard in the background and wait for it to hand over the new one.
   */
  async function ensureSignedIn() {
    if ((await root.AuthHelper.getAuthToken()).token) return;
    const { saasRefreshToken, dashboardOrigin } = await chrome.storage.local.get(['saasRefreshToken', 'dashboardOrigin']);
    if (!saasRefreshToken) throw fail('signed_out');
    // The sign-in belongs to the exact site the seller uses (sellersuit.com or app.sellersuit.com).
    const url = dashboardOrigin ? `${dashboardOrigin}/dashboard` : root.getUrls().WEB_APP_DASHBOARD;
    await Report.withTempTab(url, async (tabId) => {
      let signInPage = 0;
      for (const end = Date.now() + 40_000; Date.now() < end && signInPage < 6; await Report.sleep(500)) {
        if ((await root.AuthHelper.getAuthToken()).token) return;
        const tab = await chrome.tabs.get(tabId);
        if (tab.status === 'complete' && /\/auth\b/.test(tab.url || '')) signInPage++;
      }
      throw fail('signed_out');
    });
  }

  async function saveOrders(orders, userId, runId, deadline, stillMine) {
    const totals = { total: orders.length, added: 0, updated: 0, unchanged: 0 };
    let failed = 0;
    let done = 0;
    await report('saving', 0, orders.length);
    for (const batch of Core.batches(orders, BATCH)) {
      if (!stillMine()) throw fail('account_changed');
      if (Date.now() > deadline) throw fail('server', 'out of time');
      const send = () => call('sync-ebay-orders', { orders: batch, expected_user_id: userId, run_id: runId }, 60_000);
      let res;
      try {
        res = await send();
      } catch (err) {
        // Sending the same orders twice is safe, so one more try for a short hiccup.
        if (!(err.status === 0 || err.status === 429 || err.status >= 500)) throw err;
        await Report.sleep(Math.min(err.retryAfter || 2, 60) * 1000);
        res = await send();
      }
      totals.added += res.synced || 0;
      totals.updated += res.updated || 0;
      totals.unchanged += res.unchanged || 0;
      failed += res.failed || 0;
      done += batch.length;
      if (stillMine()) await report('saving', done, orders.length);
    }
    if (failed) throw fail('server', `${failed} orders`);
    return totals;
  }

  async function run(manual) {
    const mine = session;
    const startedAt = Date.now();
    let state = await readState();
    const stillMine = () => mine === session;
    // Writes the schedule down at once, so settle() can tell if it changed during the run.
    const load = () => inTurn(async () => {
      const loaded = (await loadSettings()).state;
      await store(loaded, mine);
      return loaded;
    });
    let runId = null;
    let result = null;
    let code = null;

    try {
      await ensureSignedIn();
      state = await load();
      let since = null;
      if (!manual) {
        since = dueSince(state, startedAt);
        if (since === null) return await settle({ status: 'skipped' });
      }
      await endLeftoverRun().catch(() => {});
      if (!stillMine()) throw fail('account_changed');
      // Named and written down before asking, so it can be ended even if the answer is lost.
      runId = currentRun = crypto.randomUUID();
      await chrome.storage.local.set({ [RUN_KEY]: runId });
      const begun = await begin({
        action: 'begin',
        runId,
        manual,
        dueSince: since ? new Date(since - state.offset).toISOString() : null,
      });
      if (begun.status === 'busy') throw fail('busy');
      if (begun.status !== 'started') {
        state = await load(); // another computer did this one
        return await settle({ status: 'skipped' });
      }

      await report('report');
      const orders = root.SyncUtils.parseEbayCsv(await Report.download(REPORT_DAYS));
      if (!stillMine()) throw fail('account_changed');
      result = await saveOrders(orders, state.userId, runId, startedAt + RUN_LIMIT, stillMine);
    } catch (err) {
      code = Core.failureCode(err);
      console.warn(`[order-sync] ${code}: ${err?.message || err}`);
    }

    if (runId) {
      const ms = Date.now() - startedAt;
      try {
        const done = await call('order-sync', { action: 'finish', runId, manual, errorCode: code, result: { ...result, ms } });
        if (!code && !done.ended) code = 'busy'; // another run took over the lease
        await forgetRun();
      } catch (err) {
        // The orders are saved, but the server does not know it: count it as failed and retry.
        code = code || Core.failureCode(err);
      }
    }
    return settle(code
      ? { status: 'failed', code, error: Core.messageFor(code) }
      : { status: 'synced', ...result });

    // Refused or not due: there is no run to end. After a lost answer there may be one.
    async function begin(body) {
      let begun = null;
      try {
        begun = await call('order-sync', body);
      } catch (err) {
        if (err.status > 0 && err.status < 500) await forgetRun();
        throw err;
      }
      if (begun.status !== 'started') await forgetRun();
      return begun;
    }

    async function forgetRun() {
      if (currentRun === runId) currentRun = null;
      runId = null;
      await chrome.storage.local.remove(RUN_KEY);
    }

    // Saves the outcome and plans the next run.
    function settle(outcome) {
      return inTurn(() => plan(outcome));
    }

    async function plan(outcome) {
      if (!state) return outcome;
      // The seller may have changed the schedule, or looked at the new orders, meanwhile.
      const stored = await readState();
      if (!stillMine()) return outcome;
      if (stored?.userId === state.userId) state = { ...state, schedule: stored.schedule, newOrders: stored.newOrders || 0 };
      const now = Date.now();
      if (outcome.status !== 'skipped') {
        state.lastResult = {
          at: now, manual: asked, status: outcome.status, code: outcome.code || null,
          total: outcome.total || 0, added: outcome.added || 0, updated: outcome.updated || 0,
        };
      }
      if (outcome.status === 'failed') {
        state.failures = (state.failures || 0) + 1;
        state.lastCode = outcome.code;
        state.nextAt = Core.nextAttemptAt(state.schedule, { failures: state.failures, code: outcome.code }, now);
        state.retry = true;
      } else {
        if (outcome.status === 'synced') {
          state.lastSuccessAt = now;
          state.lastCode = null;
          state.newOrders = (state.newOrders || 0) + (outcome.added || 0);
        }
        state.failures = 0;
        state.retry = false;
        state.resyncRequested = false;
        state.nextAt = Core.nextRunAt(state.schedule, state.lastSuccessAt, now);
      }
      await store(state, mine, true);
      return outcome;
    }
  }

  /** Starts a sync, or joins the one already going. Resolves with what really happened. */
  async function sync({ manual = false } = {}) {
    if (manual) asked = true;
    if (running) {
      if (manual && progress) await showProgress();
      const outcome = await running;
      // A scheduled check that found nothing to do is not an answer to "Sync now".
      return manual && outcome.status === 'skipped' ? sync({ manual }) : outcome;
    }
    // The browser stops an idle worker after 30 seconds; this keeps it up during a run only.
    const awake = setInterval(() => { chrome.runtime.getPlatformInfo().catch(() => {}); }, 20_000);
    running = run(manual)
      .catch((err) => {
        console.error('[order-sync]', err);
        return { status: 'failed', code: 'unknown', error: Core.messageFor('unknown') };
      })
      .finally(async () => {
        clearInterval(awake);
        progress = null;
        await chrome.storage.local.remove(PROGRESS_KEY).catch(() => {});
        currentRun = null;
        asked = false;
        running = null;
      });
    return running;
  }

  async function status() {
    const state = await readState();
    return {
      running: !!running,
      enabled: !!state?.schedule?.enabled,
      nextAt: state?.nextAt || null,
      lastSuccessAt: state?.lastSuccessAt || null,
      lastCode: state?.lastCode || null,
    };
  }

  async function saveOrderPages(on) {
    const state = await readState();
    if (!state?.userId) throw fail('signed_out');
    await chrome.storage.local.set({ [ORDER_PAGES_KEY]: { userId: state.userId, on, at: Date.now() } });
  }

  /** The last check before an opened order leaves this computer. */
  async function orderPagesAllowed() {
    const state = await readState();
    const answer = (await chrome.storage.local.get(ORDER_PAGES_KEY))[ORDER_PAGES_KEY];
    return !!state?.userId && answer?.userId === state.userId && answer.on === true;
  }

  async function signOut() {
    session++;
    // Give the account back now, while this browser still has its sign-in.
    if (currentRun) {
      await call('order-sync', { action: 'finish', runId: currentRun, errorCode: 'account_changed' }, 5_000).catch(() => {});
    }
    await chrome.storage.local.remove([STATE_KEY, PROGRESS_KEY, RUN_KEY, 'lastSyncTime', ...OLD_KEYS]);
    await chrome.alarms.clear(ALARM);
  }

  root.SSOrderSync = { ALARM, sync, refresh, saveSchedule, seen, ensurePlan, restore, status, saveOrderPages, orderPagesAllowed, signOut, ensureSignedIn };
})(typeof window !== 'undefined' ? window : self);
