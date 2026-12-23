// ═══════════════════════════════════════════════════════════
// Auth Helper Module
// Provides auth token retrieval for panel and content scripts
// ═══════════════════════════════════════════════════════════

const AuthHelper = (() => {
  'use strict';

  const DEBUG = false;
  const SUPABASE_URL =
    (typeof ExtensionConfig !== 'undefined' && ExtensionConfig.URLS?.SUPABASE_URL)
      ? ExtensionConfig.URLS.SUPABASE_URL
      : 'https://ojxzssooylmydystjvdo.supabase.co';

  const SUPABASE_ANON_KEY =
    (typeof ExtensionConfig !== 'undefined' && ExtensionConfig.API_KEYS?.SUPABASE_ANON)
      ? ExtensionConfig.API_KEYS.SUPABASE_ANON
      : undefined;

  let remoteConfigCache = null;
  let remoteConfigTimestamp = 0;
  let remoteConfigPromise = null;

  function log(level, message, data = null) {
    if (!DEBUG && level === 'debug') return;
    const prefix = { debug: '🔍', info: 'ℹ️', success: '✅', warn: '⚠️', error: '❌' }[level] || '📝';
    const logMessage = `[AuthHelper] ${prefix} ${message}`;
    data ? console.log(logMessage, data) : console.log(logMessage);
  }

  const SUPPLIER_NAMES = { amazon: 'Amazon', walmart: 'Walmart', aliexpress: 'AliExpress' };

  /** Is version `a` older than `b`? "1.10.0" is newer than "1.9.0". */
  function isOlder(a, b) {
    const x = String(a).split('.').map(Number);
    const y = String(b).split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const diff = (x[i] || 0) - (y[i] || 0);
      if (diff !== 0) return diff < 0;
    }
    return false;
  }

  /** Why uploads are stopped, ready to show: for everything, or per supplier. */
  function uploadStopFrom(config, version) {
    const old = config.minimum_extension_version && isOlder(version, config.minimum_extension_version);
    return {
      all: old ? 'This version of SellerSuit is too old to list. Open chrome://extensions, turn on Developer mode, press Update, then try again.' : null,
      suppliers: Object.fromEntries((config.paused_suppliers || []).map((key) => [
        key, `Listing from ${SUPPLIER_NAMES[key] || key} is paused for the moment. Please try again later.`,
      ])),
    };
  }

  /**
   * Safe fetching of feature flags
   */
  async function getRemoteConfig() {
    if (remoteConfigCache && (Date.now() - remoteConfigTimestamp < 5 * 60 * 1000)) {
      return remoteConfigCache;
    }
    
    if (remoteConfigPromise) {
      return remoteConfigPromise;
    }

    remoteConfigPromise = (async () => {
      const defaults = {
        extension_new_auth_enabled: false,
        extension_legacy_fallback_enabled: true,
        extension_pairing_fallback_enabled: true,
        extension_auto_connect_enabled: false
      };

    try {
      // Try fetching from a safe public endpoint if it exists
      // If it 404s or fails, we fallback to defaults silently.
      const url = `${SUPABASE_URL}/functions/v1/extension-config`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(SUPABASE_ANON_KEY ? { apikey: SUPABASE_ANON_KEY } : {})
        },
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      if (res.ok) {
        const data = await res.json();
        remoteConfigCache = { ...defaults, ...data };
        remoteConfigTimestamp = Date.now();
        chrome.storage.local.set({ uploadStop: uploadStopFrom(data, chrome.runtime.getManifest().version) });
        return remoteConfigCache;
      }
    } catch (e) {
      log('debug', 'Remote config fetch failed, using safe defaults');
    }
    
    // In Dev/Test, if config.js explicitly turns it on, we can respect it if it was overriden locally.
    // But as per rules, config.js provides safe fallbacks.
    const configDefaults = (typeof ExtensionConfig !== 'undefined' && ExtensionConfig.FEATURES) ? {
      extension_new_auth_enabled: ExtensionConfig.FEATURES.EXTENSION_NEW_AUTH_ENABLED,
      extension_legacy_fallback_enabled: ExtensionConfig.FEATURES.EXTENSION_LEGACY_FALLBACK_ENABLED,
      extension_pairing_fallback_enabled: ExtensionConfig.FEATURES.EXTENSION_PAIRING_FALLBACK_ENABLED,
      extension_auto_connect_enabled: ExtensionConfig.FEATURES.EXTENSION_AUTO_CONNECT_ENABLED
    } : defaults;

      remoteConfigCache = configDefaults;
      remoteConfigTimestamp = Date.now();
      return remoteConfigCache;
    })();

    const result = await remoteConfigPromise;
    remoteConfigPromise = null;
    return result;
  }

  /**
   * Create local storage backup if it doesn't exist
   */
  async function createLegacyBackupIfNeeded() {
    return new Promise((resolve) => {
      chrome.storage.local.get(null, (items) => {
        const backupKey = 'legacyExtensionStorageBackup_v1';
        if (!items[backupKey]) {
          log('info', 'Creating legacy storage backup V1');
          chrome.storage.local.set({ [backupKey]: items }, () => resolve());
        } else {
          resolve();
        }
      });
    });
  }

  /**
   * Map the flat response shared by extension-token-redeem and
   * extension-token-refresh to the session shape setNewAuthSession stores.
   * The server sends an ISO expiry; getAuthToken compares epoch seconds.
   * @returns {object|null} null when the response carries no usable session
   */
  function sessionFromTokenResponse(data) {
    if (!data?.accessToken || !data?.refreshToken) return null;
    const expiresAtMs = Date.parse(data.accessTokenExpiresAt);
    return {
      access_token: data.accessToken,
      refresh_token: data.refreshToken,
      // null (not undefined, which storage ignores) so an old expiry is overwritten
      expires_at: Number.isNaN(expiresAtMs) ? null : Math.floor(expiresAtMs / 1000),
      device_id: data.deviceId
    };
  }

  /**
   * Save new auth session
   */
  async function setNewAuthSession(sessionData) {
    await createLegacyBackupIfNeeded();
    return new Promise((resolve) => {
      const updates = {
        extensionAccessToken: sessionData.access_token,
        extensionRefreshToken: sessionData.refresh_token,
        extensionTokenExpiresAt: sessionData.expires_at,
        extensionDeviceId: sessionData.device_id
      };
      if (sessionData.user) {
        updates.saasUser = sessionData.user;
        updates.userId = sessionData.user.id;
        updates.userEmail = sessionData.user.email;
        updates.authTimestamp = Date.now();
      }
      chrome.storage.local.set(updates, resolve);
    });
  }

  /**
   * Clear new auth session (if invalid)
   */
  async function clearNewAuthSession() {
    return new Promise((resolve) => {
      chrome.storage.local.remove([
        'extensionAccessToken', 
        'extensionRefreshToken', 
        'extensionTokenExpiresAt',
        'extensionBootstrapCache'
      ], resolve);
    });
  }

  /**
   * Get the current auth token from extension storage
   * Refreshes an extension session whose access token has expired. When that
   * refresh could not reach the server, the result has refreshUnavailable: true
   * (the session is kept and the next call tries again).
   * @returns {Promise<{token: string|null, user: object|null, isValid: boolean}>}
   */
  async function getAuthToken() {
    const config = await getRemoteConfig();
    let refreshUnavailable = false;

    if (config.extension_new_auth_enabled) {
      const stored = await chrome.storage.local.get([
        'saasUser', 'extensionAccessToken', 'extensionTokenExpiresAt'
      ]);
      if (stored.extensionAccessToken) {
        const isExpired = stored.extensionTokenExpiresAt && (Date.now() / 1000) > stored.extensionTokenExpiresAt;
        const outcome = isExpired ? await runExtensionRefresh(stored.extensionAccessToken) : 'current';
        if (outcome === 'current' || outcome === 'refreshed') {
          const token = isExpired
            ? (await chrome.storage.local.get('extensionAccessToken')).extensionAccessToken
            : stored.extensionAccessToken;
          if (token) {
            log('debug', 'Using new extension session token');
            return { token, user: stored.saasUser, isValid: true, type: 'new' };
          }
        }
        refreshUnavailable = outcome === 'unavailable';
      }
    }

    // EXT-P2-001: decode a JWT's `exp` claim to enforce token expiry
    // client-side. Returns false for anything that isn't a decodable JWT so the
    // existing checks still apply.
    const isJwtExpired = (jwt) => {
      try {
        const part = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        const payload = JSON.parse(atob(part));
        return typeof payload.exp === 'number' && (Date.now() / 1000) >= payload.exp;
      } catch (_e) {
        return false;
      }
    };

    return new Promise((resolve) => {
      chrome.storage.local.get([
        'saasToken', 'saasUser', 'authTimestamp'
      ], (result) => {
        // Fallback to Legacy Auth
        const token = result.saasToken;
        const user = result.saasUser;
        const timestamp = result.authTimestamp || 0;
        
        if (config.extension_legacy_fallback_enabled && token) {
          // EXT-P2-001: reject tokens that are actually expired (by JWT exp)
          // instead of reporting them valid.
          if (isJwtExpired(token)) {
            log('warn', 'Legacy token is expired (JWT exp); treating as invalid');
            return resolve({ token: null, user: null, isValid: false, type: 'none', refreshUnavailable });
          }
          const isRecent = Date.now() - timestamp < 60 * 60 * 1000;
          if (!isRecent) {
            log('warn', 'Legacy token past freshness window; server revalidation required');
          }
          log('debug', 'Token retrieved from storage (legacy)', { hasUser: !!user });
          return resolve({ token, user, isValid: true, type: 'legacy' });
        }
        
        log('debug', 'No valid auth token found');
        resolve({ token: null, user: null, isValid: false, type: 'none', refreshUnavailable });
      });
    });
  }

  /**
   * Check if user is authenticated
   * @returns {Promise<boolean>}
   */
  async function isAuthenticated() {
    const { token, isValid } = await getAuthToken();
    return !!token && isValid;
  }

  /**
   * Get auth headers for API calls
   * @returns {Promise<{Authorization?: string}>}
   */
  async function getAuthHeaders() {
    const { token } = await getAuthToken();
    if (token) {
      return { 'Authorization': `Bearer ${token}` };
    }
    return {};
  }

  /**
   * Make an authenticated API call to Supabase edge function
   * @param {string} functionName - Edge function name
   * @param {object} body - Request body
   * @param {object} options - Additional fetch options
   * @returns {Promise<{data: any, error: string|null}>}
   */
  async function callEdgeFunction(functionName, body = {}, options = {}) {
    return performEdgeFunctionCall(functionName, body, options, false);
  }

  // The session is still stored but could not be renewed right now. Reported as
  // status 0 (connection problem) so callers do not treat the user as signed out.
  function refreshUnavailableResult(functionName) {
    log('warn', `Cannot call ${functionName}: session refresh unavailable`);
    return {
      data: null,
      error: 'Could not renew your session. Please check your connection and try again.',
      status: 0
    };
  }

  async function performEdgeFunctionCall(functionName, body, options, isRetry) {
    const { token, type, refreshUnavailable } = await getAuthToken();
    
    if (refreshUnavailable && !token) return refreshUnavailableResult(functionName);

    if (!token) {
      log('warn', `Cannot call ${functionName}: No auth token`);
      return { 
        data: null, 
        error: 'Not authenticated. Please log in to your SellerSuit account.',
        status: 401
      };
    }

    const url = `${SUPABASE_URL}/functions/v1/${functionName}`;
    
    log('info', `Calling edge function: ${functionName}`, { hasToken: true });

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), options.timeout || 30000);
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(SUPABASE_ANON_KEY ? { apikey: SUPABASE_ANON_KEY } : {}),
          'Authorization': `Bearer ${token}`,
          ...options.headers
        },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        let serverMessage = '';

        try {
          const parsed = JSON.parse(errorText);
          serverMessage =
            parsed?.error?.message ||
            parsed?.error ||
            parsed?.message ||
            parsed?.detail ||
            '';
        } catch {
          // Non-JSON error body
        }

        const message = (serverMessage || errorText || '').toString().trim();
        const clipped = message.length > 400 ? message.slice(0, 400) + '…' : message;

        log('error', `API error: ${response.status}`, clipped);

        if (response.status === 401) {
          // If using new session, try refresh once
          if (type === 'new' && !isRetry) {
            log('info', 'Token expired, attempting refresh...');
            const outcome = await runExtensionRefresh(token);
            if (outcome === 'refreshed') {
              log('success', 'Refresh succeeded, retrying original request');
              return performEdgeFunctionCall(functionName, body, options, true);
            }
            if (outcome === 'unavailable') return refreshUnavailableResult(functionName);
            // Rejected: the session was cleared. A subsequent call will
            // automatically try the legacy fallback if enabled.
            log('error', 'Refresh rejected, session cleared');
          }

          // If using legacy session, try refresh once
          if (type === 'legacy' && !isRetry) {
            log('info', 'Legacy token expired, attempting refresh...');
            const refreshSuccess = await refreshLegacyToken();
            if (refreshSuccess) {
              log('success', 'Legacy refresh succeeded, retrying original request');
              return performEdgeFunctionCall(functionName, body, options, true);
            } else {
              log('error', 'Legacy refresh failed');
            }
          }

          return {
            data: null,
            error: clipped || 'Session expired. Please log in again.',
            status: response.status
          };
        }

        if (response.status === 429) {
          return {
            data: null,
            error: clipped || 'Rate limit exceeded. Please try again in a moment.',
            status: response.status,
            // Seconds the server asked us to wait (used by the sync retry queue).
            retryAfter: Number(response.headers.get('Retry-After')) || null
          };
        }

        if (response.status === 402) {
          return {
            data: null,
            error: clipped || 'AI credits exhausted. Please add funds to your account.',
            status: response.status
          };
        }

        return {
          data: null,
          error: clipped || `API error: ${response.status}`,
          status: response.status
        };
      }

      const data = await response.json();
      log('success', `${functionName} completed`, { success: data.success });
      
      return { data, error: null, status: response.status };

    } catch (error) {
      log('error', `Network error calling ${functionName}`, error.message);
      return { 
        data: null, 
        error: 'Network error. Please check your connection.',
        status: 0
      };
    }
  }

  /**
   * Refresh legacy Supabase session token
   */
  async function refreshLegacyToken() {
    return new Promise((resolve) => {
      chrome.storage.local.get(['saasRefreshToken'], async (result) => {
        if (!result.saasRefreshToken) {
          log('warn', 'No legacy refresh token available in storage');
          return resolve(false);
        }

        try {
          const url = `${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`;
          const response = await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(SUPABASE_ANON_KEY ? { apikey: SUPABASE_ANON_KEY } : {})
            },
            body: JSON.stringify({ refresh_token: result.saasRefreshToken })
          });

          if (response.ok) {
            const data = await response.json();
            if (data.access_token) {
              log('success', 'Legacy Supabase token refreshed successfully');
              await chrome.storage.local.set({
                saasToken: data.access_token,
                saasRefreshToken: data.refresh_token,
                authTimestamp: Date.now()
              });
              return resolve(true);
            }
          } else {
            log('error', `Legacy refresh failed with status: ${response.status}`);
          }
        } catch (e) {
          log('error', 'Legacy token refresh exception', e);
        }
        resolve(false);
      });
    });
  }

  let extensionRefreshInFlight = null;

  /**
   * Refresh the extension session, one request at a time. Refresh tokens are
   * single-use and the server revokes the whole session when one is reused, so
   * callers in this context share a promise, and the service worker and
   * extension pages (each with their own AuthHelper) queue on a Web Lock.
   * @param {string} [staleAccessToken] token the caller found expired or
   *   rejected; if storage already holds a newer one, no request is made.
   * @returns {Promise<'refreshed'|'rejected'|'unavailable'>} 'rejected' means
   *   the session is dead and was cleared; 'unavailable' means it was kept.
   */
  function runExtensionRefresh(staleAccessToken) {
    if (!extensionRefreshInFlight) {
      extensionRefreshInFlight = (async () => {
        const stale = staleAccessToken ||
          (await chrome.storage.local.get('extensionAccessToken')).extensionAccessToken;
        const locks = typeof navigator !== 'undefined' ? navigator.locks : null;
        return locks
          ? locks.request('sellersuit-extension-token-refresh', () => requestExtensionRefresh(stale))
          : requestExtensionRefresh(stale);
      })().catch((e) => {
        log('error', 'Token refresh exception', e);
        return 'unavailable';
      }).finally(() => { extensionRefreshInFlight = null; });
    }
    return extensionRefreshInFlight;
  }

  async function requestExtensionRefresh(staleAccessToken) {
    const { extensionAccessToken, extensionRefreshToken } =
      await chrome.storage.local.get(['extensionAccessToken', 'extensionRefreshToken']);
    if (extensionAccessToken && extensionAccessToken !== staleAccessToken) return 'refreshed';
    if (!extensionRefreshToken) {
      await clearNewAuthSession();
      return 'rejected';
    }

    let response;
    let session = null;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);
    try {
      response = await fetch(`${SUPABASE_URL}/functions/v1/extension-token-refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(SUPABASE_ANON_KEY ? { apikey: SUPABASE_ANON_KEY } : {})
        },
        body: JSON.stringify({ refreshToken: extensionRefreshToken }),
        signal: controller.signal
      });
      if (response.ok) session = sessionFromTokenResponse(await response.json());
    } finally {
      clearTimeout(timeoutId);
    }

    // Logged out or paired again while the request was running: leave storage alone.
    const latest = await chrome.storage.local.get('extensionRefreshToken');
    if (latest.extensionRefreshToken !== extensionRefreshToken) {
      return latest.extensionRefreshToken ? 'refreshed' : 'rejected';
    }

    if (session) {
      await setNewAuthSession(session);
      return 'refreshed';
    }
    if (response.status === 401 || response.status === 403) {
      await clearNewAuthSession();
      return 'rejected';
    }
    log('warn', `Token refresh unavailable (HTTP ${response.status}); keeping session`);
    return 'unavailable';
  }

  /**
   * Refresh extension token
   * @returns {Promise<boolean>} whether storage now holds a fresh access token
   */
  async function refreshExtensionToken(staleAccessToken) {
    return (await runExtensionRefresh(staleAccessToken)) === 'refreshed';
  }

  /**
   * Get current user info
   */
  async function getCurrentUser() {
    return new Promise((resolve) => {
      chrome.storage.local.get(['saasUser', 'userId', 'userEmail', 'userPlan'], (result) => {
        if (result.saasUser) {
          resolve(result.saasUser);
        } else if (result.userId) {
          resolve({
            id: result.userId,
            email: result.userEmail || '',
            plan: result.userPlan || 'free'
          });
        } else {
          resolve(null);
        }
      });
    });
  }

  /**
   * Show login prompt to user
   */
  function promptLogin() {
    if (typeof UIHelper !== 'undefined') {
      UIHelper.showToast('Please log in to your SellerSuit account to use this feature.', 'warning');
    } else {
      alert('Please log in to your SellerSuit account to use this feature.');
    }
  }

  let isExtensionUnlocked = false;
  let lastAuthCheck = 0;
  const AUTH_CHECK_INTERVAL = 5 * 60 * 1000; // 5 minutes default

  /**
   * Verify Auth with Backend (Enhanced)
   * Centralized from background.js
   */
  async function verifyAuthStatus(forceRefresh = false, allowGrace = true) {
    // allowGrace=false (passed for write/state-changing actions) forces a fresh
    // backend verification and fails CLOSED on any error: no in-memory unlock
    // cache, no "just synced" trust, no offline grace window. Reads/UI keep the
    // grace behavior so the panel still works on flaky networks. (M4)
    if (allowGrace && !forceRefresh && Date.now() - lastAuthCheck < AUTH_CHECK_INTERVAL && isExtensionUnlocked) {
      log('debug', 'Skipping auth check (recently verified)');
      return true;
    }

    try {
      const { token, type, isValid } = await getAuthToken();

      if (!token || !isValid) {
        log('warn', 'LOCKDOWN: No valid auth token found');
        isExtensionUnlocked = false;
        return false;
      }

      // Call Backend Authority
      const response = await callEdgeFunction('auth-status');
      const result = response.data || {};

      if (!response.error && result.success && result.user) {
        log('success', 'Session verified');

        // SYNC: Update Extension Storage with fresh data
        await chrome.storage.local.set({
          userId: result.user.id,
          userPlan: result.user.plan,
          userCredits: result.user.credits,
          userEmail: result.user.email,
          selectedListingTemplateId: result.user.selectedListingTemplateId || 'default-professional',
          ...(Array.isArray(result.user.listingTemplates) ? { listingTemplates: result.user.listingTemplates } : {}),
          authTimestamp: Date.now()
        });

        isExtensionUnlocked = true;
        lastAuthCheck = Date.now();
        return true;
      }

      // Auth failed
      log('warn', 'LOCKDOWN: Invalid session', { status: response.status, error: result.error || response.error });
      
      // If it's a network error or edge function timeout, and we JUST got this token from the web app
      if (allowGrace) {
        const storage = await chrome.storage.local.get('authTimestamp');
        const justSynced = storage.authTimestamp && (Date.now() - storage.authTimestamp < 60 * 1000);
        if (response.error && justSynced) {
           isExtensionUnlocked = true;
           lastAuthCheck = Date.now();
           return true;
        }
      }
      
      isExtensionUnlocked = false;
      return false;

    } catch (e) {
      log('error', 'Auth Check Error', { message: e.message });

      if (allowGrace) {
        const storage = await chrome.storage.local.get('authTimestamp');
        const justSynced = storage.authTimestamp && (Date.now() - storage.authTimestamp < 60 * 1000);

        // If network error but we have recent valid auth, stay unlocked temporarily
        if ((isExtensionUnlocked && Date.now() - lastAuthCheck < 30 * 60 * 1000) || justSynced) {
          log('info', 'Network error but using cached/synced auth status');
          isExtensionUnlocked = true;
          lastAuthCheck = Date.now();
          return true;
        }
      }

      isExtensionUnlocked = false;
      return false;
    }
  }

  // Public API
  return {
    getRemoteConfig,
    uploadStopFrom,
    createLegacyBackupIfNeeded,
    sessionFromTokenResponse,
    setNewAuthSession,
    clearNewAuthSession,
    refreshExtensionToken,
    refreshLegacyToken,
    getAuthToken,
    isAuthenticated,
    getAuthHeaders,
    callEdgeFunction,
    getCurrentUser,
    promptLogin,
    SUPABASE_URL,
    verifyAuthStatus,
    isUnlocked: () => isExtensionUnlocked,
    setUnlocked: (val) => { isExtensionUnlocked = val; },
    getLastCheck: () => lastAuthCheck,
    setLastCheck: (val) => { lastAuthCheck = val; }
  };
})();

// Expose on the global so consumers resolve `AuthHelper` regardless of how this
// file is loaded — classic <script> (shared global lexical scope), an ES-module
// bundle (module-local const, NOT global), or a service worker. Without this,
// any context whose load order/bundling differs throws
// "ReferenceError: AuthHelper is not defined" (e.g. generate title/description).
try {
  const _ssGlobal =
    (typeof globalThis !== 'undefined' && globalThis) ||
    (typeof self !== 'undefined' && self) ||
    (typeof window !== 'undefined' && window) ||
    null;
  if (_ssGlobal) _ssGlobal.AuthHelper = AuthHelper;
} catch (_) { /* non-writable global — bare const still covers same-scope use */ }

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = AuthHelper;
}

