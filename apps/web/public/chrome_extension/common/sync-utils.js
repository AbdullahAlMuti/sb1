// ═══════════════════════════════════════════════════════════
// 🔄 SYNC UTILITIES - Centralized order sync and queue engine
// ═══════════════════════════════════════════════════════════

const SyncUtils = (() => {
  'use strict';

  const SUPABASE_URL =
    (typeof ExtensionConfig !== 'undefined' && ExtensionConfig.URLS?.SUPABASE_URL)
      ? ExtensionConfig.URLS.SUPABASE_URL
      : 'https://ojxzssooylmydystjvdo.supabase.co';

  const SUPABASE_ANON_KEY =
    (typeof ExtensionConfig !== 'undefined' && ExtensionConfig.API_KEYS?.SUPABASE_ANON)
      ? ExtensionConfig.API_KEYS.SUPABASE_ANON
      : 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9qeHpzc29veWxteWR5c3RqdmRvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjYzMzY3NTgsImV4cCI6MjA4MTkxMjc1OH0.lQcFC2HryZamOEbGYONHpY37K0kTK4OOAa9MlluV7Dc';

  // Debug mode flag - set to true for verbose logging
  const DEBUG_SYNC = true;

  function syncLog(level, message, data = null) {
    if (!DEBUG_SYNC && level === 'debug') return;
    
    const prefix = {
      debug: '🔍',
      info: 'ℹ️',
      success: '✅',
      warn: '⚠️',
      error: '❌'
    }[level] || '📝';
    
    const timestamp = new Date().toISOString().split('T')[1].split('.')[0];
    
    if (data) {
      console.log(`[${timestamp}] ${prefix} [SYNC] ${message}`, data);
    } else {
      console.log(`[${timestamp}] ${prefix} [SYNC] ${message}`);
    }

    // Broadcast to tabs for visual debugging
    try {
      chrome.tabs.query({}, (tabs) => {
        for (const tab of tabs) {
          chrome.tabs.sendMessage(tab.id, {
            action: 'SYNC_LOG',
            level: level,
            message: `[${timestamp}] ${prefix} [Sync] ${message}`,
            data: data
          }).catch(() => { });
        }
      });
    } catch (e) {}
  }

  function getSafeListingIdentity(listingData = {}) {
    return {
      sku: listingData.sku || listingData.ebaySku || null,
      asin: listingData.amazon_asin || listingData.amazonAsin || null
    };
  }

  async function recordListingSyncError({ source = 'sync_utils', status = null, error = 'Unknown sync error', details = null, listingData = {} } = {}) {
    try {
      const entry = {
        timestamp: new Date().toISOString(),
        status,
        source,
        error: String(error || 'Unknown sync error').slice(0, 500),
        ...getSafeListingIdentity(listingData)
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
      const nextErrors = [entry, ...errors].slice(0, 10);
      await chrome.storage.local.set({
        listingSyncLastError: entry,
        listingSyncErrors: nextErrors
      });
    } catch (err) {
      syncLog('warn', 'Failed to record listing sync error', err?.message || err);
    }
  }

  async function parseResponseBody(response) {
    const text = await response.text();
    if (!text) return null;

    try {
      return JSON.parse(text);
    } catch {
      return { message: text.slice(0, 500) };
    }
  }

  /**
   * Sync a listing to the backend with retry (uses create-listing function)
   * @param {object} listingData - The listing data to sync
   * @returns {Promise<{success: boolean, data: object|null, error: string|null}>}
   */
  async function syncListing(listingData) {
    if (typeof AuthHelper === 'undefined') {
      const error = 'AuthHelper is not available.';
      await recordListingSyncError({ source: 'sync_utils', error, listingData });
      return { success: false, source: 'sync_utils', status: 500, error };
    }

    try {
      // Ensure we always send a useful raw payload blob for backfill/debug in the dashboard.
      const enrichedListingData = {
        ...listingData,
        amazon_data: listingData?.amazon_data ?? {
          ...(listingData?.amazon_url ? { amazonUrl: listingData.amazon_url } : {}),
          ...(listingData?.amazon_asin ? { asin: listingData.amazon_asin } : {}),
          ...(listingData?.title ? { title: listingData.title } : {}),
          ...(listingData?.amazon_price != null ? { price: listingData.amazon_price } : {}),
          source: 'extension',
        },
        ebay_data: listingData?.ebay_data ?? {
          ...(listingData?.title ? { title: listingData.title } : {}),
          ...(listingData?.sku ? { sku: listingData.sku } : {}),
          ...(listingData?.ebay_price != null ? { price: listingData.ebay_price } : {}),
          ...(listingData?.ebay_item_id ? { ebayItemId: listingData.ebay_item_id } : {}),
          source: 'extension',
        },
      };

      syncLog('info', 'Syncing listing via create-listing...', { title: listingData.title, sku: listingData.sku });

      const response = await AuthHelper.callEdgeFunction('create-listing', enrichedListingData);
      const result = response.data;
      const status = response.status || 0;

      if (response.error) {
        const error = response.error || `create-listing failed with HTTP ${status}`;
        syncLog('error', 'Sync listing failed', { status, error });
        await recordListingSyncError({
          source: 'sync_utils',
          status,
          error,
          details: result,
          listingData
        });
        return {
          success: false,
          source: 'sync_utils',
          status,
          error,
          details: result
        };
      }

      syncLog('success', 'Listing synced', { action: result.action, id: result.listing?.id });
      return {
        success: true,
        source: 'sync_utils',
        listingId: result?.listing?.id,
        status,
        details: result
      };
    } catch (err) {
      syncLog('error', 'Sync listing error', err);
      const error = err?.message || 'Listing sync failed';
      await recordListingSyncError({ source: 'sync_utils', error, listingData });
      return { success: false, source: 'sync_utils', error };
    }
  }

  // Buyer PII policy (data minimization). The eBay orders CSV contains rich buyer
  // PII; collect ONLY fields with a concrete order-management need. buyer_email has
  // no fulfillment need (eBay handles buyer messaging), so it is off by default.
  // Flip only if a disclosed feature requires it AND it is in the privacy policy.
  const COLLECT_BUYER_EMAIL = false;

  function parseEbayCsv(text) {
    const firstLine = text.substring(0, 1000).split('\n')[0];
    let delimiter = ',';
    const commas = (firstLine.match(/,/g) || []).length;
    const semis = (firstLine.match(/;/g) || []).length;
    if (semis > commas) delimiter = ';';

    syncLog('debug', `CSV Parser detected delimiter: "${delimiter}"`);

    const rows = [];
    let row = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') { cur += '"'; i++; continue; }
        if (ch === '"') { inQuotes = false; continue; }
        cur += ch;
        continue;
      }
      if (ch === '"') { inQuotes = true; continue; }
      if (ch === delimiter) { row.push(cur); cur = ''; continue; }
      if (ch === '\n') { row.push(cur); cur = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; continue; }
      if (ch === '\r') continue;
      cur += ch;
    }
    if (cur.length || row.length) { row.push(cur); rows.push(row); }
    if (!rows.length) return [];

    let headerRowIndex = 0;
    for (let i = 0; i < Math.min(rows.length, 5); i++) {
      const lineStr = rows[i].join(' ').toLowerCase();
      if (lineStr.includes('order number') || lineStr.includes('sales record') || lineStr.includes('buyer name')) {
        headerRowIndex = i;
        break;
      }
    }

    const headers = rows[headerRowIndex].map(h => (h || '').trim());

    const rawOrders = rows.slice(headerRowIndex + 1).map(r => {
      const obj = {};
      for (let i = 0; i < headers.length; i++) {
        const key = headers[i] || `col_${i}`;
        obj[key] = r[i] ?? '';
      }
      return obj;
    });

    const pick = (obj, patterns) => {
      const keys = Object.keys(obj);
      for (const pattern of patterns) {
        const patternLower = pattern.toLowerCase();
        for (const k of keys) {
          if (k.toLowerCase() === patternLower) {
            const val = obj[k];
            if (typeof val !== 'undefined' && String(val).trim() !== '') return val;
          }
        }
        for (const k of keys) {
          if (k.toLowerCase().includes(patternLower) || patternLower.includes(k.toLowerCase())) {
            const val = obj[k];
            if (typeof val !== 'undefined' && String(val).trim() !== '') return val;
          }
        }
      }
      return '';
    };

    // Exact column names only: a loose match on "Status" picks up eBay's tax status.
    const columnOf = (names) => headers.find((h) => names.includes(h.toLowerCase()));
    const exact = (obj, names) => {
      const column = columnOf(names);
      return (column && String(obj[column] ?? '').trim()) || null;
    };
    const PAID_ON = ['paid on date', 'date paid'];

    const aggregatedOrdersMap = new Map();

    rawOrders.forEach(o => {
      const orderId = pick(o, [
        'Order Number', 'Order number', 'Order', 'Order ID', 'OrderNumber',
        'Order #', 'Order no.', 'Order No'
      ]);

      // The report ends with an "N, record(s) downloaded" line.
      if (!/^\d[\d-]{5,}/.test(String(orderId).trim())) return;

      const shippedOn = exact(o, ['shipped on date', 'dispatched on date', 'shipped date', 'date shipped']);
      const trackingNumber = exact(o, ['tracking number']);

      const transactionId = pick(o, ['Transaction ID', 'PayPal Transaction ID', 'Paypal Transaction ID']);
      const salesRecordNumber = pick(o, ['Sales Record Number', 'Sales record number', 'Sales Record', 'Sales Record #']);
      const itemTitle = pick(o, ['Item Title', 'Item title', 'Title']);
      const itemNumber = pick(o, ['Item Number', 'Item number', 'Item ID']);
      const customLabel = pick(o, ['Custom Label', 'Custom label', 'SKU']);

      const qtyRaw = pick(o, ['Quantity', 'Qty']);
      const parsedQty = parseInt(String(qtyRaw).replace(/[^0-9]/g, ''), 10) || 1;

      const subtotalRaw = pick(o, ['Sold For', 'Subtotal', 'Item price']);
      const totalRaw = pick(o, ['Total Price', 'Total price', 'Total']);
      const parsePrice = (v) => v ? parseFloat(String(v).replace(/[^0-9.-]/g, '')) : 0;

      const lineItem = {
        title: itemTitle,
        sku: customLabel,
        item_number: itemNumber,
        quantity: parsedQty,
        transaction_id: transactionId,
      };

      if (!aggregatedOrdersMap.has(orderId)) {
        aggregatedOrdersMap.set(orderId, {
          ebay_order_id: orderId,
          sales_record_number: salesRecordNumber,
          buyer_name: pick(o, ['Buyer Name', 'Buyer name', 'Ship to name']),
          buyer_username: pick(o, ['Buyer Username', 'Buyer username', 'Buyer user ID']),
          buyer_email: COLLECT_BUYER_EMAIL ? pick(o, ['Buyer Email', 'Buyer email', 'Email']) : null,
          order_date: pick(o, ['Sale Date', 'Date sold', 'Sold date']),
          date_paid: pick(o, ['Paid On Date', 'Date paid', 'Paid on date']),
          ship_by_date: pick(o, ['Ship By Date', 'Ship by date']),
          order_status: exact(o, ['order status'])
            || (shippedOn ? 'shipped' : columnOf(PAID_ON) && !exact(o, PAID_ON) ? 'pending' : 'paid'),
          shipped_on_date: shippedOn,
          tracking_number: trackingNumber,
          total_amount: parsePrice(totalRaw),
          subtotal: parsePrice(subtotalRaw),
          currency: pick(o, ['Currency']) || 'USD',
          shipping_address: {
            name: pick(o, ['Ship To Name', 'Ship to name']),
            address1: pick(o, ['Ship To Address 1', 'Ship to address 1', 'Address']),
            address2: pick(o, ['Ship To Address 2', 'Ship to address 2']),
            city: pick(o, ['Ship To City', 'Ship to city', 'City']),
            state: pick(o, ['Ship To State', 'Ship to state', 'State']),
            postal_code: pick(o, ['Ship To Zip', 'Ship to zip', 'ZIP']),
            country: pick(o, ['Ship To Country', 'Ship to country']),
            phone: pick(o, ['Ship To Phone', 'Ship to phone']),
          },
          line_items: [lineItem],
          item_title: itemTitle,
          quantity: parsedQty,
          custom_label: customLabel,
        });
      } else {
        const existing = aggregatedOrdersMap.get(orderId);
        existing.line_items.push(lineItem);
        existing.quantity += parsedQty;
        existing.tracking_number = existing.tracking_number || trackingNumber;
        if (shippedOn && !existing.shipped_on_date) {
          existing.shipped_on_date = shippedOn;
          if (existing.order_status === 'paid') existing.order_status = 'shipped';
        }
      }
    });

    return Array.from(aggregatedOrdersMap.values());
  }

  // 📋 GOOGLE SHEET LOGGING (Moved from background.js)
  //
  // DATA FLOW / PRIVACY:
  //   Exporting listing data to a Google Sheet is an OPT-IN feature. The
  //   destination is ONLY the user's own Google Apps Script URL, which they
  //   paste into Settings. There is NO developer-owned default endpoint — if
  //   the user has not configured a URL, getGoogleSheetUrl() returns null and
  //   every sender below becomes a no-op. This guarantees no listing data is
  //   ever silently transmitted to a developer-controlled server (W2 fix).

  // Only accept a user-configured Google Apps Script webhook or Hyperagent webhook.
  // Anything else (empty, http, other host) is rejected so we never POST user data to an unexpected origin.
  function isValidGoogleScriptUrl(url) {
    return typeof url === 'string' && (
      /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec(?:\?.*)?$/.test(url) ||
      /^https:\/\/hyperagent\.com\/api\/webhooks\/[A-Za-z0-9_-]+\/receive(?:\?.*)?$/.test(url)
    );
  }

  async function getGoogleSheetUrl() {
    const read = async () => {
      const result = await chrome.storage.local.get([
        'googleAppsScriptUrl',
        'googleSheetUrl'
      ]);
      const url = result['googleAppsScriptUrl'] || result['googleSheetUrl'] || null;

      // No developer-owned fallback. Reject anything that is not the user's
      // own valid Apps Script webhook.
      if (!isValidGoogleScriptUrl(url)) {
        syncLog('info', 'Sheet export skipped: user must configure an export endpoint in Settings');
        return null;
      }
      return url;
    };

    if (typeof PerformanceUtils !== 'undefined') {
      return PerformanceUtils.withCache('googleSheetUrl', read, 5 * 60 * 1000);
    }
    return read();
  }

  function todayISO() {
    const d = new Date();
    const pad = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  async function logToSheetMinimal({ title, sku, ebayPrice, supplierPrice, supplierUrl }) {
    try {
      const payload = {
        date: todayISO(),
        title,
        sku,
        ebay_price: (ebayPrice !== undefined && ebayPrice !== null) ? String(ebayPrice) : '',
        supplier_price: (supplierPrice !== undefined && supplierPrice !== null) ? String(supplierPrice) : '',
        supplier: (supplierUrl !== undefined && supplierUrl !== null) ? String(supplierUrl) : ''
      };

      const endpoint = await getGoogleSheetUrl();
      if (!endpoint) return; // no user-configured export endpoint → local-only, nothing sent
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000);

      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        if (!res.ok) {
          const errorText = await res.text();
          throw new Error(`Google Sheets request failed: ${res.status} ${res.statusText} - ${errorText}`);
        }
      } catch (fetchError) {
        clearTimeout(timeoutId);
        throw fetchError;
      }
    } catch (err) {
      console.error('❌ ERROR IN logToSheetMinimal()', err);
      throw err;
    }
  }

  async function logToSheet(data) {
    try {
      const endpoint = await getGoogleSheetUrl();
      if (!endpoint) return; // no user-configured export endpoint → local-only, nothing sent
      await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      if (typeof ExtensionConfig !== 'undefined' && ExtensionConfig.FEATURES.DEBUG_MODE) console.log("✅ Logged to sheet (data hidden in prod)", data);
    } catch (err) {
      console.error("❌ Sheet logging failed:", err);
    }
  }

  async function logProductToSheet({ sku, title, amazon_price, ebay_price, amazon_url }) {
    try {
      const endpoint = await getGoogleSheetUrl();
      if (!endpoint) return; // no user-configured export endpoint → local-only, nothing sent
      await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sku, title, amazon_price, ebay_price, amazon_url })
      });
    } catch (err) {
      console.error("Sheet Logging Failed:", err);
    }
  }

  // ⏳ QUEUE MECHANISM FOR OFFLINE/FAILED SYNCS

  const syncQueue = {
    QUEUE_KEY: 'pendingSyncQueue',
    
    async add(item) {
      try {
        const data = await chrome.storage.local.get(this.QUEUE_KEY);
        const queue = data[this.QUEUE_KEY] || [];
        queue.push({
          ...item,
          queuedAt: Date.now(),
          attempts: 0
        });
        await chrome.storage.local.set({ [this.QUEUE_KEY]: queue });
        syncLog('info', 'Item added to sync queue', { type: item.type, queueSize: queue.length });
      } catch (err) {
        syncLog('error', 'Failed to add to sync queue', err);
      }
    },
    
    async processQueue() {
      try {
        const data = await chrome.storage.local.get(this.QUEUE_KEY);
        const queue = data[this.QUEUE_KEY] || [];
        
        if (queue.length === 0) return;
        
        syncLog('info', `Processing sync queue (${queue.length} items)`);
        
        const remaining = [];
        
        for (const item of queue) {
          if (item.type === 'listing') {
            const result = await syncListing(item.data);
            if (!result.success && item.attempts < 5) {
              remaining.push({ ...item, attempts: item.attempts + 1 });
            }
          }
        }
        
        await chrome.storage.local.set({ [this.QUEUE_KEY]: remaining });
        syncLog('info', `Queue processed, ${remaining.length} items remaining`);
        
      } catch (err) {
        syncLog('error', 'Failed to process sync queue', err);
      }
    },
    
    async clear() {
      await chrome.storage.local.remove(this.QUEUE_KEY);
    }
  };

  return {
    syncListing,
    syncQueue,
    recordListingSyncError,
    syncLog,
    parseEbayCsv,
    getGoogleSheetUrl,
    logToSheetMinimal,
    logToSheet,
    logProductToSheet,
    // Delegate auth functions to AuthHelper for window.SyncUtils backwards compatibility
    getAuthToken: () => {
      if (typeof AuthHelper !== 'undefined') return AuthHelper.getAuthToken();
      return getAuthToken(); // local fallback
    },
    verifyToken: (token) => {
      if (typeof AuthHelper !== 'undefined') return AuthHelper.verifyAuthStatus();
      return { valid: true };
    },
    saveAuthData: (token, user) => {
      if (typeof AuthHelper !== 'undefined') return AuthHelper.setNewAuthSession({ access_token: token, user });
      return Promise.resolve();
    },
    clearAuthData: () => {
      if (typeof AuthHelper !== 'undefined') return AuthHelper.clearNewAuthSession();
      return Promise.resolve();
    },
    SUPABASE_URL,
    SUPABASE_ANON_KEY
  };
})();

// Export for window context
if (typeof window !== 'undefined') {
  window.SyncUtils = SyncUtils;
}

// For service workers (background.js)
if (typeof self !== 'undefined') {
  self.SyncUtils = SyncUtils;
}

// For module systems
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SyncUtils;
}
