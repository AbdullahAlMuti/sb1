// ebay-report.js — downloads the seller's own orders report from Seller Hub, from
// inside an eBay tab so it uses the seller's eBay sign-in.
(function (root) {
  'use strict';

  const SELLER_HUB = 'https://www.ebay.com/sh/ord';
  const TEMP_TAB_KEY = 'orderSyncTempTab';
  const LOAD_TIMEOUT = 30_000;
  const REPORT_TIMEOUT = 150_000;
  const { fail } = root.SSOrderSyncCore;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Runs inside the eBay page, so it must not use anything from this file.
  async function downloadInPage(days) {
    const bad = (code, detail) => ({ ok: false, code, detail });
    const get = (url, options = {}, ms = 30000) =>
      fetch(url, { credentials: 'include', signal: AbortSignal.timeout(ms), ...options });
    const tokenIn = (html) => {
      for (const re of [
        /downloadCsrfToken['"]?\s*[:=]\s*['"]([A-Za-z0-9_-]+)['"]/,
        /['"]srt['"]\s*[:=]\s*['"]([A-Za-z0-9_-]+)['"]/,
        /name=['"]srt['"][^>]*value=['"]([A-Za-z0-9_-]+)['"]/i,
        /"csrftoken"\s*:\s*['"]([A-Za-z0-9_-]+)['"]/i,
      ]) {
        const m = html.match(re);
        if (m) return m[1];
      }
      return null;
    };

    try {
      // A tab that has been open for a while holds an old token, so ask eBay for a new one.
      const tokens = [];
      try {
        const page = await get('https://www.ebay.com/sh/ord');
        if (page.ok) tokens.push(tokenIn(await page.text()));
      } catch (e) {
        if (e.name === 'TimeoutError') return bad('ebay_timeout', 'orders page');
        // Signed out: eBay redirects to its sign-in site, which fetch cannot follow.
        const probe = await get('https://www.ebay.com/sh/ord', { redirect: 'manual' }).catch(() => null);
        if (!probe) return bad('network', 'orders page');
        if (probe.type === 'opaqueredirect') return bad('ebay_signed_out');
      }
      if (location.pathname.startsWith('/sh/')) {
        try {
          tokens.push(window.raptor.require('ebay.raptor.engine.Context').get('csrftoken'));
        } catch (_) { /* not on this page */ }
        tokens.push(tokenIn(document.documentElement.innerHTML));
      }
      const candidates = [...new Set(tokens.filter(Boolean))];
      if (!candidates.length) return bad('ebay_refused', 'no token');

      const end = new Date();
      end.setHours(23, 59, 59, 999);
      const start = new Date();
      start.setDate(start.getDate() - days);
      start.setHours(0, 0, 0, 0);

      let created = null;
      for (const srt of candidates) {
        created = await get('https://www.ebay.com/sh/fpp/createreporttask', {
          method: 'POST',
          headers: {
            'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'x-ebay-client-name': 'sh-orders',
            'x-requested-with': 'XMLHttpRequest',
          },
          body: new URLSearchParams({
            feedType: 'sh-orders-summary',
            domainServiceQueryParameters:
              `filter=status:ALL_ORDERS,timerange:CUSTOM&startDate=${start.toISOString()}&endDate=${end.toISOString()}`,
            srt,
          }),
        });
        if (created.status !== 401 && created.status !== 403) break;
      }
      if (created.status === 401 || created.status === 403) return bad('ebay_refused', `create ${created.status}`);
      if (!created.ok) return bad('ebay_failed', `create ${created.status}`);
      const task = await created.json().catch(() => null);
      if (!task?.taskId || task.status === 'ERROR') return bad('ebay_failed', 'create');
      const raw = String(task.taskId);
      const id = raw.split('-')[1] || raw;

      // Reports are usually ready in a few seconds: check often at first, then ease off.
      const deadline = Date.now() + 75000;
      for (let wait = 600; ; wait = Math.min(wait * 1.4, 2500)) {
        if (Date.now() > deadline) return bad('ebay_timeout', 'report');
        await new Promise((r) => setTimeout(r, wait));
        const status = await get(`https://www.ebay.com/sh/fpp/gettask?client=sh-orders&taskId=task-${id}`, {
          headers: { 'x-requested-with': 'XMLHttpRequest' },
        }, 15000).then((r) => r.json()).then((j) => j?.status).catch(() => null);
        if (status === 'COMPLETED') break;
        if (status === 'ERROR') return bad('ebay_failed', 'report');
      }

      const file = await get(
        `https://www.ebay.com/sh/fpp/getfiledetails?client=sh-orders&requestId=${id}&filetype=output`, {}, 60000);
      if (!file.ok) return bad('ebay_failed', `download ${file.status}`);
      return { ok: true, csv: await file.text() };
    } catch (e) {
      return bad(e.name === 'TimeoutError' ? 'ebay_timeout' : 'network', e.name);
    }
  }

  async function downloadFrom(tabId, days) {
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(fail('ebay_timeout', 'tab')), REPORT_TIMEOUT);
    });
    let result;
    try {
      const run = chrome.scripting.executeScript({ target: { tabId }, world: 'MAIN', func: downloadInPage, args: [days] });
      result = (await Promise.race([run, timeout]))?.[0]?.result;
    } finally {
      clearTimeout(timer);
    }
    if (!result) throw fail('tab_closed');
    if (!result.ok) throw fail(result.code, result.detail);
    // An error or sign-in page must never be read as "no orders".
    if (/^\s*</.test(result.csv) || !/order number/i.test(result.csv.slice(0, 5000))) {
      throw fail('ebay_failed', 'not a report');
    }
    return result.csv;
  }

  async function waitUntilLoaded(tabId, timeoutMs = LOAD_TIMEOUT) {
    for (const end = Date.now() + timeoutMs; Date.now() < end; await sleep(300)) {
      const tab = await chrome.tabs.get(tabId); // throws if the seller closed it
      if (tab.status === 'complete' && tab.url && tab.url !== 'about:blank') return tab;
    }
    throw fail('ebay_timeout', 'page load');
  }

  /** Opens a background tab for the length of `work` and always closes it again. */
  async function withTempTab(url, work) {
    const tab = await chrome.tabs.create({ url, active: false });
    try {
      await chrome.storage.session.set({ [TEMP_TAB_KEY]: tab.id });
      return await work(tab.id);
    } finally {
      await chrome.tabs.remove(tab.id).catch(() => {});
      await chrome.storage.session.remove(TEMP_TAB_KEY).catch(() => {});
    }
  }

  /** If the browser stopped the worker mid-sync, its background tab is still open. */
  async function closeLeftoverTab() {
    const id = (await chrome.storage.session.get(TEMP_TAB_KEY))[TEMP_TAB_KEY];
    if (id === undefined) return;
    await chrome.storage.session.remove(TEMP_TAB_KEY);
    const tab = await chrome.tabs.get(id).catch(() => null);
    // Leave it alone if the seller is using it.
    if (tab && !tab.active) await chrome.tabs.remove(id).catch(() => {});
  }

  function downloadInOwnTab(days) {
    return withTempTab(SELLER_HUB, async (tabId) => {
      const tab = await waitUntilLoaded(tabId);
      if (new URL(tab.url).hostname !== 'www.ebay.com') throw fail('ebay_signed_out');
      return downloadFrom(tabId, days);
    });
  }

  async function download(days) {
    const open = (await chrome.tabs.query({ url: 'https://www.ebay.com/*' }))
      .filter((t) => t.status === 'complete' && !t.discarded)
      .sort((a, b) => Number(b.url.includes('/sh/')) - Number(a.url.includes('/sh/')));
    if (open.length) {
      try {
        return await downloadFrom(open[0].id, days);
      } catch (err) {
        // The seller may have closed or left that page, or it is too old: use our own tab once.
        if (!['ebay_refused', 'tab_closed'].includes(root.SSOrderSyncCore.failureCode(err))) throw err;
      }
    }
    return downloadInOwnTab(days);
  }

  root.SSEbayReport = { SELLER_HUB, download, withTempTab, closeLeftoverTab, sleep };
})(typeof window !== 'undefined' ? window : self);
