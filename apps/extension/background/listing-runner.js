/**
 * SellerSuit Bulk Lister worker.
 *
 * The server keeps the queue and hands out one item at a time. This file opens the
 * supplier page, checks the product and passes it to the SAME uploader the side panel
 * uses (SellerSuitUploader in the eBay tab). There is no second uploader here.
 *
 * Two rules keep a product from being listed twice:
 * 1. The eBay tab asks before it creates a draft (beforeDraft). The server must say yes.
 * 2. What this browser is doing is written down first, so after a crash it reports
 *    "interrupted" and the server decides: before the draft the item waits again,
 *    after it only the seller can tell.
 *
 * eBay is only used through the seller's own signed-in browser. Nothing that can sign in
 * to eBay is read, stored or sent.
 */
(function (root) {
  'use strict';

  const Core = root.SSBulkCore;
  const { problem } = Core;

  const KEY = 'bulkRun';
  const ALARM = 'ss-bulk-run';
  const OLD_KEYS = ['bulkJobStateV2', 'bulkUploadLock'];
  const LOST_LIST = 'sb1BulkQueue'; // where "+ Bulk" on product cards used to save; nothing read it
  const OLD_ALARMS = ['ss-bulk-next', 'ss-bulk-resume'];
  const RENEW_MS = 20_000;
  const SCRAPE_LIMIT_MS = 150_000; // a page with many variations needs over a minute
  const NO_ANSWER_MS = 30_000;     // the page has loaded but is not a product page
  const UPLOAD_LIMIT_MS = 300_000;

  // { on, userId, workerId, note, browser, windowId, infoTabId, current }
  // current: the one item in hand { claimId, item, phase, sessionId, tabId, summary, uploaded, answer }
  let state = null;
  let running = null;
  let uploadDone = null; // wakes up the upload that is being waited for
  let session = 0;       // goes up on sign-out
  let wakes = 0;         // goes up when the seller presses Start

  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

  let loading = null;
  const load = () => (loading ||= (async () => {
    state = (await chrome.storage.local.get(KEY))[KEY] || { on: false };
    if (!state.workerId) state.workerId = crypto.randomUUID();
    // Window and tab numbers start again when Chrome restarts, so an old number may now
    // belong to a page of the seller. Session storage is emptied then: forget them too.
    const { [KEY]: browser } = await chrome.storage.session.get(KEY);
    if (!browser || browser !== state.browser) {
      state.browser = browser || crypto.randomUUID();
      await chrome.storage.session.set({ [KEY]: state.browser });
      state.windowId = null;
      state.infoTabId = null;
      if (state.current) state.current = { ...state.current, tabId: null };
    }
    return state;
  })());
  async function save(patch) {
    await load();
    Object.assign(state, patch);
    await chrome.storage.local.set({ [KEY]: state });
  }
  async function saveCurrent(patch) {
    if (!state.current) throw problem('interrupted', 'Signed out.', { outcome: 'requeue' });
    await save({ current: { ...state.current, ...patch } });
  }

  /** Talks to the server. Renews the SellerSuit sign-in once when it has run out. */
  async function call(body, retried = false) {
    const res = await root.AuthHelper.callEdgeFunction('bulk-lister', body, { timeout: 20_000 });
    if (!res.error) return res.data;
    if (res.status === 401 && !retried) {
      await root.SSOrderSync.ensureSignedIn();
      return call(body, true);
    }
    const err = new Error(`bulk-lister ${body.action} ${res.status}`);
    err.status = res.status;
    err.code = { 401: 'signed_out', 409: 'account_changed' }[res.status];
    throw err;
  }

  // ── Tabs ──────────────────────────────────────────────────────────────────
  // All work happens in one SellerSuit window, so it never covers what the seller is doing.

  async function openTab(url) {
    if (state.windowId) {
      const tab = await chrome.tabs.create({ windowId: state.windowId, url, active: true }).catch(() => null);
      if (tab) return tab.id;
    }
    // The first tab only explains the window and keeps it open between items.
    const win = await chrome.windows.create({ url: chrome.runtime.getURL('ui/bulk-window.html'), focused: false, width: 1100, height: 800 }).catch(() => null);
    await save({ windowId: win?.id || null, infoTabId: win?.tabs?.[0]?.id || null });
    const tab = await chrome.tabs.create({ ...(win ? { windowId: win.id } : {}), url, active: true });
    return tab.id;
  }

  const closeTab = (id) => (id ? chrome.tabs.remove(id).catch(() => {}) : undefined);

  /** Closes only our own tab. The window goes with it, unless the seller put pages in it. */
  async function closeWindow() {
    await closeTab(state.infoTabId);
    await save({ windowId: null, infoTabId: null });
  }

  const WINDOW_CLOSED = () => problem('window_closed', 'The SellerSuit window was closed. Continue when you are ready.', { outcome: 'requeue', pause: 'window_closed' });

  // ── Reading the supplier page ─────────────────────────────────────────────

  /** Asks the page once. Null: nobody on the page can answer yet. */
  const askPage = (tabId, limit) => new Promise((done) => {
    const timer = setTimeout(done, limit, null);
    chrome.tabs.sendMessage(tabId, { action: 'SCRAPE_VARIANTS', options: { minQty: 0, allowLowQty: true } }, (answer) => {
      clearTimeout(timer);
      done(chrome.runtime.lastError ? null : answer || null);
    });
  });

  async function readProduct(item, stillMine) {
    const tabId = await openTab(item.url);
    await saveCurrent({ tabId });
    const site = Core.siteName(item.supplier);
    const end = Date.now() + SCRAPE_LIMIT_MS;
    let loadedAt = 0;
    try {
      while (Date.now() < end) {
        if (!stillMine()) throw problem('interrupted', 'Another computer took over.', { outcome: 'requeue' });
        const tab = await chrome.tabs.get(tabId).catch(() => null);
        if (!tab) throw WINDOW_CLOSED();
        if (Core.isBotPage(tab.url)) throw new Error('captcha');
        const answer = await askPage(tabId, end - Date.now());
        if (answer) {
          if (answer.success && answer.data) return answer.data;
          throw new Error(answer.error || 'The page could not be read');
        }
        if (tab.status !== 'complete') loadedAt = 0;
        else if (!loadedAt) loadedAt = Date.now();
        else if (Date.now() - loadedAt > NO_ANSWER_MS) {
          throw problem('page_failed', `${site} did not show a product page for this link. Open it to see if the product still exists.`);
        }
        await sleep(700);
      }
      throw problem('page_failed', `${site} took too long to answer. Try again.`);
    } finally {
      await closeTab(tabId);
    }
  }

  async function refuseDuplicate(product) {
    const id = product.parentAsin || product.asin || product.sourceId;
    if (!id) return;
    const res = await root.AuthHelper.callEdgeFunction('check-duplicate', { asin: id });
    if (res.error || typeof res.data?.duplicate !== 'boolean') throw new Error('Duplicate check could not run');
    if (res.data.duplicate) throw new Error('Duplicate: you already listed this product');
  }

  // ── The eBay tab ──────────────────────────────────────────────────────────

  async function upload(product) {
    const uploadSessionId = crypto.randomUUID();
    const bulkItemId = state.current.item.id;
    await saveCurrent({ phase: 'uploading', sessionId: uploadSessionId, tabId: null });
    await chrome.storage.local.set({
      [uploadSessionId]: {
        product: { ...product, bulkMode: true },
        isImported: false,
        uploadType: 'classic',
        bulkMode: true,
        bulkItemId,
        stagedAt: Date.now()
      }
    });
    const tabId = await openTab(`https://www.ebay.com/sl/prelist/suggest?sr=shBulkLister&uploadSessionId=${uploadSessionId}`);
    await saveCurrent({ tabId, uploadEnd: Date.now() + UPLOAD_LIMIT_MS });
    return waitForUpload();
  }

  /** Waits for the eBay tab's own answer, for its end, or for the time limit. */
  async function waitForUpload() {
    const { tabId, sessionId } = state.current;
    try {
      while (!state.current?.uploaded) {
        if (Date.now() > state.current.uploadEnd) return { success: false, error: problem('page_failed', 'eBay took too long to answer. Try again.') };
        if (!(await chrome.tabs.get(tabId).catch(() => null))) {
          await sleep(500); // the answer may be on its way
          if (state.current?.uploaded) break;
          return { success: false, error: WINDOW_CLOSED() };
        }
        await Promise.race([new Promise((done) => { uploadDone = done; }), sleep(2000)]);
      }
      return state.current.uploaded;
    } finally {
      uploadDone = null;
      await closeTab(tabId);
      await chrome.storage.local.remove(sessionId).catch(() => {});
    }
  }

  const isCurrentUpload = (msg) => !!state?.current && state.current.phase === 'uploading' && state.current.sessionId === msg.uploadSessionId;

  /** The eBay tab asks: may I create the draft now? Anything but a clear yes means no. */
  async function beforeDraft(msg) {
    await load();
    if (!isCurrentUpload(msg) || state.current.asked) return { ok: false };
    await saveCurrent({ asked: true });
    try {
      return { ok: (await call({ action: 'before-draft', claimId: state.current.claimId })).ok === true };
    } catch (err) {
      console.warn('[bulk] before-draft', err.message);
      return { ok: false };
    }
  }

  /** eBay gave the draft a number. Keep it, whatever happens to the rest. */
  async function draftCreated(msg) {
    await load();
    if (!isCurrentUpload(msg) || !msg.draftId) return { ok: false };
    const { claimId } = state.current;
    await saveCurrent({ draftId: String(msg.draftId) });
    await call({ action: 'draft-created', claimId, draftId: String(msg.draftId) }).catch(() => {}); // sent again with the result
    return { ok: true };
  }

  /** The eBay tab is done, well or badly. */
  async function itemResult(msg) {
    await load();
    if (!isCurrentUpload(msg)) return { success: false };
    if (!state.current.uploaded) {
      await saveCurrent({
        uploaded: {
          success: !!msg.success, error: msg.error || null, draftId: msg.draftId || null,
          listingId: msg.listingId || null, variationCount: msg.variationCount || null, syncOk: msg.syncOk !== false,
        },
      });
    }
    if (uploadDone) uploadDone();
    else kick(); // Chrome restarted the worker while the tab was uploading
    return { success: true };
  }

  // ── One item ──────────────────────────────────────────────────────────────

  async function work({ claimId, item, useAiTitle }) {
    await save({ current: { claimId, item, phase: 'reading' } });
    let mine = true;
    // Says "still working" to the server, which also keeps Chrome from stopping this worker.
    const renew = setInterval(() => {
      call({ action: 'renew', claimId }).then((r) => { mine = r.ok === true; }).catch(() => {});
    }, RENEW_MS);
    try {
      let answer;
      try {
        let product = Core.applyOverrides(await readProduct(item, () => mine), item.overrides);
        await saveCurrent({ summary: Core.summarizeProduct(product) });
        Core.checkProduct(product, item);
        await refuseDuplicate(product);
        // Checked here, so the uploader need not ask again.
        product = { ...product, forceDuplicateOverride: true, useAiTitle: !!useAiTitle && product.title_source !== 'manual' };
        answer = answerOf(await upload(product));
      } catch (err) {
        console.warn('[bulk] item stopped:', err.message);
        answer = Core.outcomeOf(err, item.supplier);
      }
      return await report(answer);
    } finally {
      clearInterval(renew);
    }
  }

  const answerOf = (uploaded) => Core.uploadOutcome(
    uploaded.error?.bulk ? { ...uploaded, bulk: uploaded.error.bulk } : { ...uploaded, message: uploaded.error },
    state.current.item.supplier,
  );

  /** Tells the server how the item ended. Kept here until the server has it. */
  async function report(answer) {
    if (!state.current) return; // signed out meanwhile
    const { claimId, summary, draftId, uploaded } = state.current;
    const body = {
      action: 'finish', claimId, outcome: answer.outcome, code: answer.code, message: answer.message, pause: answer.pause,
      result: {
        ...summary, ...answer.result, draftId: answer.result?.draftId || draftId || null,
        ...(uploaded?.variationCount ? { variationCount: uploaded.variationCount } : {}),
      },
    };
    await saveCurrent({ answer: body });
    return sendAnswer();
  }

  async function sendAnswer() {
    for (let tries = 0; ; tries++) {
      try {
        await call(state.current.answer);
        break;
      } catch (err) {
        if (err.status === 400) { console.error('[bulk] refused result', state.current.answer); break; }
        if (err.code || tries >= 3) throw err; // the alarm tries again, with the same answer
        await sleep(2000 * 2 ** tries);
      }
    }
    await save({ current: null });
  }

  /** Something was in hand when this worker was stopped. End it before taking a new item. */
  async function endLeftover() {
    const c = state.current;
    if (!c) return;
    if (c.answer) return sendAnswer();
    if (c.phase === 'uploading' && c.tabId && c.uploadEnd) {
      const uploaded = c.uploaded || await waitForUpload();
      return report(answerOf(uploaded));
    }
    await closeTab(c.tabId);
    return report({ outcome: 'requeue', code: 'interrupted', message: 'Chrome was closed while this item was being worked on.' });
  }

  // ── The run ───────────────────────────────────────────────────────────────

  async function loop() {
    const mine = session;
    await load();
    let troubles = 0;
    while (state.on && mine === session) {
      let reply;
      const asked = wakes;
      try {
        await root.SSOrderSync.ensureSignedIn();
        await endLeftover();
        if (!state.on || mine !== session) return;
        reply = await call({ action: 'claim', workerId: state.workerId, userId: state.userId, version: chrome.runtime.getManifest().version });
        troubles = 0;
        if (reply.status === 'item') {
          if (state.note) await save({ note: null });
          await work(reply);
          continue;
        }
      } catch (err) {
        if (mine !== session) return;
        const code = err.code === 'signed_out' || err.code === 'account_changed' ? err.code : null;
        if (code) return stop(code);
        console.warn('[bulk]', err.message);
        await save({ note: 'offline' });
        if (++troubles >= 3) return; // the alarm starts again within a minute
        await sleep(5000);
        continue;
      }
      if (reply.status === 'wait') await sleep(Math.min(Math.max(reply.seconds, 1), 600) * 1000);
      else if (reply.status === 'busy') return save({ note: 'busy' }); // another computer; the alarm asks again
      else if (wakes === asked) return stop(null); // idle or paused, and Start was not pressed since
    }
  }

  async function stop(note) {
    await save({ on: false, note });
    await chrome.alarms.clear(ALARM);
    await closeWindow();
  }

  function kick() {
    if (running) return running;
    // Goes on after a crash: a stopped worker is started again within a minute.
    chrome.alarms.create(ALARM, { periodInMinutes: 1 });
    // Chrome stops an idle worker after 30 seconds; this keeps it up during a run only.
    const awake = setInterval(() => { chrome.runtime.getPlatformInfo().catch(() => {}); }, 20_000);
    running = loop()
      .catch((err) => console.error('[bulk]', err))
      .finally(() => { clearInterval(awake); running = null; });
    return running;
  }

  /** The dashboard pressed Start or Continue, or was opened while the queue is running. */
  async function wake({ userId } = {}) {
    await load();
    wakes++;
    await save({ on: true, userId: userId || null, note: null });
    if (running) running.then(() => (state.on ? kick() : undefined)); // it may just be ending
    else kick();
    return status();
  }

  async function status() {
    await load();
    return {
      success: true,
      version: chrome.runtime.getManifest().version,
      on: !!state.on,
      note: state.note || null,
      itemId: state.current?.item?.id || null,
      phase: state.current?.phase || null,
    };
  }

  async function signOut() {
    session++;
    await load();
    await closeTab(state.current?.tabId);
    await stop(null);
    // The server knows how far the item was and sorts it out by itself.
    await save({ current: null, userId: null });
  }

  chrome.alarms.onAlarm.addListener((alarm) => { if (alarm.name === ALARM) load().then(() => (state.on ? kick() : chrome.alarms.clear(ALARM))); });

  /** Every time the worker starts: go on if a run was cut off, and tidy up after older versions. */
  async function restore() {
    const { [LOST_LIST]: lost, bulkInbox } = await chrome.storage.local.get([LOST_LIST, 'bulkInbox']);
    if (Array.isArray(lost) && lost.length) {
      const inbox = Array.isArray(bulkInbox) ? bulkInbox : [];
      const found = lost.filter((it) => it?.url && !inbox.some((x) => x.url === it.url))
        .map((it) => ({ id: crypto.randomUUID(), url: it.url, title: it.title || null, image: it.image || null, supplier: it.supplier || null, addedAt: it.addedAt || Date.now() }));
      await chrome.storage.local.set({ bulkInbox: [...inbox, ...found] });
    }
    await chrome.storage.local.remove([...OLD_KEYS, LOST_LIST]);
    await Promise.all(OLD_ALARMS.map((name) => chrome.alarms.clear(name)));
    await load();
    if (state.on) kick();
  }

  root.SSBulkRunner = { ALARM, wake, status, signOut, restore, beforeDraft, draftCreated, itemResult };
  restore().catch((err) => console.warn('[bulk] restore', err.message));
})(typeof window !== 'undefined' ? window : self);

chrome.alarms.onAlarm.addListener((alarm) => {
  if (window.SSSyncQueue && alarm.name === window.SSSyncQueue.ALARM) {
    flushListingSyncQueue();
  }
});

// Retry parked dashboard syncs (see background/sync-queue.js).
async function flushListingSyncQueue() {
  try {
    const out = await window.SSSyncQueue.flush(
      (payload) => postCreateListing(payload, 'sync-queue', { fromQueue: true })
    );
    if (out.sent) console.log(`[listing-sync] retry queue: ${out.sent} synced, ${out.remaining} remaining`);
  } catch (e) {
    console.warn('[listing-sync] retry queue flush failed:', e?.message || e);
  }
}

// A restart must not strand queued syncs until the next failure.
(async () => {
  try {
    if (!window.SSSyncQueue) return;
    const data = await chrome.storage.local.get(window.SSSyncQueue.STORAGE_KEY);
    const q = data[window.SSSyncQueue.STORAGE_KEY];
    if (Array.isArray(q) && q.length) chrome.alarms.create(window.SSSyncQueue.ALARM, { delayInMinutes: 1 });
  } catch (_) { /* non-fatal */ }
})();

// ═══════════════════════════════════════════════════════════
// LISTING SYNC HELPERS (shared with message-router / panel paths)
// ═══════════════════════════════════════════════════════════

async function parseListingSyncResponse(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text.slice(0, 500) };
  }
}

function getSafeListingSyncIdentity(payload = {}) {
  return {
    sku: payload.sku || payload.ebaySku || null,
    asin: payload.amazon_asin || payload.amazonAsin || null
  };
}

async function recordListingSyncError({ source = 'background', status = null, error = 'Unknown sync error', details = null, payload = {} } = {}) {
  try {
    const entry = {
      timestamp: new Date().toISOString(),
      status,
      source,
      error: String(error || 'Unknown sync error').slice(0, 500),
      ...getSafeListingSyncIdentity(payload)
    };

    if (details && typeof details === 'object') {
      entry.details = {
        action: details.action || undefined,
        code: details.code || undefined,
        message: details.message ? String(details.message).slice(0, 300) : undefined
      };
    }

    const data = await chrome.storage.local.get(['listingSyncErrors']);
    const errors = Array.isArray(data.listingSyncErrors) ? data.listingSyncErrors : [];
    await chrome.storage.local.set({
      listingSyncLastError: entry,
      listingSyncErrors: [entry, ...errors].slice(0, 10)
    });
  } catch (err) {
    console.warn('[listing-sync] Failed to record sync error:', err?.message || err);
  }
}

async function postCreateListing(payload, source = 'background', opts = {}) {
  if (typeof AuthHelper === 'undefined') {
    const error = 'AuthHelper is not defined.';
    await recordListingSyncError({ source, status: 500, error, payload });
    return { success: false, source, status: 500, error };
  }

  const response = await AuthHelper.callEdgeFunction('create-listing', payload);
  const data = response.data;
  const status = response.status || 0;

  if (response.error) {
    const error = response.error || `create-listing failed with HTTP ${status}`;
    await recordListingSyncError({ source, status, error, details: data, payload });
    const failure = { success: false, source, status, error, details: data, retryAfter: response.retryAfter || null };
    // The listing may already exist on eBay — park transient failures for an
    // automatic retry instead of losing the dashboard row.
    if (!opts.fromQueue && window.SSSyncQueue) {
      try {
        failure.queued = await window.SSSyncQueue.add(payload, failure);
      } catch (e) {
        console.warn('[listing-sync] could not queue retry:', e?.message || e);
      }
    }
    return failure;
  }

  return {
    success: true,
    source,
    status,
    listingId: data?.listing?.id,
    data
  };
}

globalThis.postCreateListing = postCreateListing;
globalThis.recordListingSyncError = recordListingSyncError;
