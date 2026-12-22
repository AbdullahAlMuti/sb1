/**
 * SellerSuit Alarm Handler
 * Consolidates all alarm listeners and settings synchronization logic.
 */

// getUrls and getApiKeys are declared globally in background/index.js

async function syncSettings() {
  try {
    const data = await chrome.storage.local.get('saasToken');
    const token = data.saasToken;
    if (!token) return;

    const urls = getUrls();
    const apiKeys = getApiKeys();
    if (!urls || !apiKeys) return;

    const saasUrl = urls.SUPABASE_URL;
    const saasKey = apiKeys.SUPABASE_ANON;

    const response = await fetch(`${saasUrl}/rest/v1/admin_settings?select=*`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'apikey': saasKey,
        'Prefer': 'return=representation'
      }
    });

    if (response.ok) {
      const settingsData = await response.json();
      const updates = {};

      try {
        const profileRes = await fetch(`${saasUrl}/rest/v1/profiles?select=settings`, {
          method: 'GET',
          headers: { 'Authorization': `Bearer ${token}`, 'apikey': saasKey, 'Prefer': 'return=representation' }
        });
        if (profileRes.ok) {
          const profileData = await profileRes.json();
          if (profileData && profileData.length > 0 && profileData[0].settings) {
            const settings = profileData[0].settings;
            if (settings.selected_listing_template_id) {
              updates.selectedListingTemplateId = settings.selected_listing_template_id;
            }
          }
        }
      } catch(e) {
        console.error('🔄 SYNC: Profile settings fetch failed', e);
      }

      settingsData.forEach(setting => {
        if (setting.key === 'gemini_api_key') updates.geminiApiKey = setting.value;
      });

      if (Object.keys(updates).length > 0) {
        await chrome.storage.local.set(updates);
        console.log('🔄 SYNC: Settings updated from Admin Panel.', updates);
      }
    }
  } catch (error) {
    console.error('🔄 SYNC ERROR:', error);
  }
}

const ALARM_SYNC_SETTINGS = 'sync-settings';
const ALARM_PRICING_SYNC = 'pricing-rules-sync';
const ALARM_SESSION_SWEEP = 'session-sweep';

// ═══════════════════════════════════════════════════════════
// 🧹 STALE LISTING-SESSION SWEEP
// Upload staging blobs ({ product, isImported, ... } keyed by uploadSessionId
// UUID or legacy tabId) were never removed on the non-bulk path, so they
// accumulated forever and poisoned "most recent session" lookups
// (ebay_success.js draftId resolution). Remove entries older than 24h, plus
// pre-stagedAt legacy entries that already completed (isImported: true).
// ═══════════════════════════════════════════════════════════
const SESSION_SWEEP_TTL_MS = 24 * 60 * 60 * 1000;

async function sweepStaleListingSessions() {
  try {
    const storage = await chrome.storage.local.get(null);
    const now = Date.now();
    const staleKeys = [];
    for (const [key, entry] of Object.entries(storage)) {
      const isSessionBlob = entry && typeof entry === 'object' &&
        entry.product && typeof entry.product === 'object' &&
        Object.prototype.hasOwnProperty.call(entry, 'isImported');
      if (!isSessionBlob) continue;
      const expired = entry.stagedAt
        ? (now - entry.stagedAt) > SESSION_SWEEP_TTL_MS
        : entry.isImported === true; // legacy blob without stagedAt, already done
      if (expired) staleKeys.push(key);
    }
    if (staleKeys.length) {
      await chrome.storage.local.remove(staleKeys);
      console.log(`🧹 [Session Sweep] Removed ${staleKeys.length} stale listing session blob(s).`);
    }
    return staleKeys;
  } catch (err) {
    console.warn('🧹 [Session Sweep] failed:', err?.message || err);
    return [];
  }
}

// Exposed for unit tests (same window-global pattern as SSPricingRuleSync).
if (typeof window !== 'undefined') {
  window.SSSessionSweep = { sweepStaleListingSessions, SESSION_SWEEP_TTL_MS };
}

// ═══════════════════════════════════════════════════════════
// 🔔 ALARM LISTENER
// ═══════════════════════════════════════════════════════════
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === SSOrderSync.ALARM) {
    SSOrderSync.sync();
  } else if (alarm.name === ALARM_SYNC_SETTINGS) {
    syncSettings();
  } else if (alarm.name === ALARM_PRICING_SYNC) {
    if (typeof SSPricingRuleSync !== 'undefined') {
      SSPricingRuleSync.sync().catch(() => {});
    }
  } else if (alarm.name === ALARM_SESSION_SWEEP) {
    sweepStaleListingSessions();
  }
});

// ═══════════════════════════════════════════════════════════
// 🚀 LIFECYCLE EVENTS
// ═══════════════════════════════════════════════════════════

chrome.runtime.onStartup.addListener(async () => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  const isAuth = typeof AuthHelper !== 'undefined' ? await AuthHelper.verifyAuthStatus() : false;
  syncSettings();
  if (isAuth) {
    SSOrderSync.refresh().catch(() => {}); // plans the next sync; does not start one
    if (typeof SSPricingRuleSync !== 'undefined') {
      SSPricingRuleSync.sync().catch(() => {});
    }
  }
});

chrome.runtime.onInstalled.addListener(async (details) => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  const isAuth = typeof AuthHelper !== 'undefined' ? await AuthHelper.verifyAuthStatus() : false;
  syncSettings();
  if (isAuth) {
    SSOrderSync.refresh().catch(() => {}); // plans the next sync; does not start one
    if (typeof SSPricingRuleSync !== 'undefined') {
      SSPricingRuleSync.sync().catch(() => {});
    }
  }

  // First-install specific behavior
  if (details.reason === 'install') {
    await chrome.storage.local.set({ firstInstall: true });
    const onboardingUrl = (typeof ExtensionConstants !== 'undefined' && ExtensionConstants.WEB_BASE_URL) || 'https://sellersuit.com';
    console.log('🎉 [Background] First Install! Opening onboarding:', onboardingUrl);
    chrome.tabs.create({ url: onboardingUrl });
  }
});

// Create each repeating alarm only if it is missing. Creating it again on every worker
// start would reset its timer, and the longer ones would never fire.
async function ensureAlarm(name, options) {
  if (!(await chrome.alarms.get(name))) await chrome.alarms.create(name, options);
}
ensureAlarm(ALARM_SYNC_SETTINGS, { periodInMinutes: 30 });
ensureAlarm(ALARM_PRICING_SYNC, { periodInMinutes: 10 });
ensureAlarm(ALARM_SESSION_SWEEP, { periodInMinutes: 360, delayInMinutes: 2 });
SSOrderSync.restore().catch((err) => console.warn('[order-sync] restore failed:', err?.message || err));
