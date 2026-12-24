/**
 * Opens a supplier page and asks it for the product. The only page reader: the Bulk
 * Lister and the Must Sell checker both use it.
 *
 * A CAPTCHA is reported, never avoided: the page is not asked again.
 */
(function (root) {
  'use strict';

  const Core = root.SSBulkCore;
  const { problem } = Core;

  const SCRAPE_LIMIT_MS = 150_000; // a page with many variations needs over a minute
  const NO_ANSWER_MS = 30_000;     // the page has loaded but is not a product page

  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

  /** Asks the page once. Null: nobody on the page can answer yet. */
  const askPage = (tabId, limit) => new Promise((done) => {
    const timer = setTimeout(done, limit, null);
    chrome.tabs.sendMessage(tabId, { action: 'SCRAPE_VARIANTS', options: { minQty: 0, allowLowQty: true } }, (answer) => {
      clearTimeout(timer);
      done(chrome.runtime.lastError ? null : answer || null);
    });
  });

  /**
   * Reads one product and closes its tab. Throws when that fails; SSBulkCore.outcomeOf explains the error.
   * onTab(tabId) runs once the tab is open. stillMine() turns false when the item was given to someone else.
   */
  async function read({ item, openTab, closeTab, onTab, stillMine }) {
    const tabId = await openTab(item.url);
    await onTab(tabId);
    const site = Core.siteName(item.supplier);
    const end = Date.now() + SCRAPE_LIMIT_MS;
    let loadedAt = 0;
    try {
      while (Date.now() < end) {
        if (!stillMine()) throw problem('interrupted', 'Another computer took over.', { outcome: 'requeue' });
        const tab = await chrome.tabs.get(tabId).catch(() => null);
        if (!tab) throw Core.windowClosed();
        if (Core.isBotPage(tab.url)) throw new Error('captcha');
        Core.checkShop(tab.url, item);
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

  root.SSPageReader = { read };
})(typeof window !== 'undefined' ? window : self);
