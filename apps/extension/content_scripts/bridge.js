/**
 * SellerSuit Dashboard and Auth Bridge
 * Injected into the sellersuit.com (and local dev) dashboard web application.
 * Connects the React App's window.postMessage with the Extension's chrome.runtime.sendMessage,
 * and handles token syncing and handshake logic.
 */

(function () {
    'use strict';

    const DEBUG = false;
    const PROJECT_ID = 'ojxzssooylmydystjvdo';
    const TOKEN_KEY = `sb-${PROJECT_ID}-auth-token`;

    function log(level, message, data = null) {
        if (!DEBUG && level === 'debug') return;
        const prefix = { debug: '🔍', info: 'ℹ️', success: '✅', warn: '⚠️', error: '❌' }[level] || '📝';
        const timestamp = new Date().toISOString().split('T')[1].split('.')[0];
        if (data) {
            console.log(`[${timestamp}] ${prefix} [Bridge] ${message}`, data);
        } else {
            console.log(`[${timestamp}] ${prefix} [Bridge] ${message}`);
        }
    }

    log('info', 'SellerSuit Bridge Initialized on ' + window.location.hostname);

    // Flag to let the web app know the extension is installed and ready
    window.__SELLERSUIT_EXTENSION_INSTALLED__ = true;
    window.__SELLERSUIT_EXTENSION_VERSION__ = chrome.runtime?.getManifest?.()?.version || 'unknown';

    // Dispatch custom event for immediate detection
    window.dispatchEvent(new CustomEvent('sellersuit-extension-ready', {
        detail: {
            installed: true,
            version: window.__SELLERSUIT_EXTENSION_VERSION__
        }
    }));

    window.postMessage({ type: 'SELLERSUIT_EXTENSION_READY' }, window.location.origin);

    /**
     * Reads the JWT Session from the website's LocalStorage.
     */
    function extractTokenData() {
        try {
            const storedData = localStorage.getItem(TOKEN_KEY);
            if (!storedData) {
                log('debug', 'No token found in localStorage (User not logged in?)');
                return null;
            }

            const parsed = JSON.parse(storedData);
            const expiresAt = parsed.expires_at;
            if (expiresAt && Date.now() / 1000 > expiresAt) {
                log('warn', 'Token is expired', { expiresAt: new Date(expiresAt * 1000).toISOString() });
                return null;
            }

            return {
                accessToken: parsed.access_token,
                refreshToken: parsed.refresh_token,
                expiresAt: parsed.expires_at,
                user: parsed.user
            };
        } catch (e) {
            log('error', 'Failed to parse token data', e);
            return null;
        }
    }

    /**
     * Sends the retrieved token to the Chrome Extension.
     */
    function syncTokenToExtension(tokenData, retryCount = 0) {
        if (!tokenData || !tokenData.accessToken) {
            log('debug', 'No valid token to sync');
            return;
        }

        if (!chrome?.runtime?.sendMessage) {
            log('warn', 'Chrome extension API not available');
            return;
        }

        log('info', 'Syncing token to extension...', {
            hasUser: !!tokenData.user,
            expiresIn: tokenData.expiresAt ? Math.round(tokenData.expiresAt - Date.now() / 1000) + 's' : 'unknown'
        });

        try {
            chrome.runtime.sendMessage(
                {
                    action: 'SYNC_TOKEN',
                    token: tokenData.accessToken,
                    refreshToken: tokenData.refreshToken,
                    user: tokenData.user,
                    expiresAt: tokenData.expiresAt
                },
                (response) => {
                    if (chrome.runtime.lastError) {
                        const errorMsg = chrome.runtime.lastError.message;

                        if (errorMsg.includes('Extension context invalidated') ||
                            errorMsg.includes('Could not establish connection')) {
                            log('warn', 'Extension not ready, will retry...', { error: errorMsg });

                            if (retryCount < 3) {
                                const delay = Math.pow(2, retryCount) * 1000;
                                setTimeout(() => syncTokenToExtension(tokenData, retryCount + 1), delay);
                            }
                        } else {
                            log('error', 'Extension sync failed', { error: errorMsg });
                        }
                    } else if (response) {
                        if (response.success) {
                            log('success', 'Token synced to extension', { verified: response.verified });
                        } else {
                            log('warn', 'Extension reported sync issue', response);
                        }
                    }
                }
            );
        } catch (e) {
            log('error', 'Failed to send message to extension', e);
        }
    }

    /**
     * Handle logout - clear extension auth
     */
    function notifyLogout() {
        if (!chrome?.runtime?.sendMessage) return;

        try {
            chrome.runtime.sendMessage({ action: 'LOGOUT' }, (response) => {
                if (chrome.runtime.lastError) {
                    log('debug', 'Could not notify extension of logout');
                } else {
                    log('info', 'Extension notified of logout');
                }
            });
        } catch (e) {
            log('debug', 'Logout notification failed', e);
        }
    }

    /**
     * Initial sync check.
     */
    function initialSync() {
        const tokenData = extractTokenData();
        if (tokenData) {
            setTimeout(() => syncTokenToExtension(tokenData), 500);
        }
        try {
            const templateId = localStorage.getItem('selected_listing_template_id');
            if (templateId && chrome?.storage?.local) {
                chrome.storage.local.set({ selectedListingTemplateId: templateId });
                log('info', 'Initial template synced to extension', { templateId });
            }
        } catch (e) {
            log('debug', 'Failed to perform initial template sync', e);
        }
    }

    /**
     * Watches for changes to `localStorage` in other tabs.
     */
    function watchStorageChanges() {
        window.addEventListener('storage', (e) => {
            if (!e.key || !e.key.includes('auth-token')) return;

            log('debug', 'Storage change detected', { key: e.key });

            if (e.newValue) {
                const tokenData = extractTokenData();
                if (tokenData) {
                    syncTokenToExtension(tokenData);
                }
            } else if (!e.newValue && e.oldValue) {
                log('info', 'Token removed, notifying extension');
                notifyLogout();
            }
        });
    }

    /**
     * Listen for messages from the Web Dashboard (React App)
     */
    window.addEventListener('message', (event) => {
        if (event.source !== window) return;

        const allowedOrigins = [
            'https://sellersuit.com', 
            'https://www.sellersuit.com', 
            'http://localhost:3000', 
            'http://localhost:3001'
        ];
        if (!allowedOrigins.includes(event.origin)) {
            return;
        }

        const data = event.data;
        if (!data) return;

        // react app pinging to check connection
        if (data.type === 'PING_EXTENSION') {
            window.postMessage({ type: 'SELLERSUIT_EXTENSION_READY' }, window.location.origin);
            return;
        }

        // Respond to extension detection pings
        if (data.type === 'SELLERSUIT_EXTENSION_PING') {
            log('debug', 'Extension ping received');
            window.postMessage({
                type: 'SELLERSUIT_EXTENSION_PONG',
                version: window.__SELLERSUIT_EXTENSION_VERSION__,
                installed: true
            }, window.location.origin);
        }

        // Check eBay Connection Status
        if (data.type === 'CHECK_EBAY_CONNECTION') {
            log('debug', 'Checking eBay connection status...');
            if (chrome?.runtime?.sendMessage) {
                chrome.runtime.sendMessage({ action: 'CHECK_EBAY_CONNECTION' }, (resp) => {
                    window.postMessage({
                        type: 'SELLERSUIT_EBAY_STATUS',
                        connected: resp?.connected || false,
                        lastSyncTime: resp?.lastSyncTime || null
                    }, window.location.origin);
                });
            } else {
                window.postMessage({
                    type: 'SELLERSUIT_EBAY_STATUS',
                    connected: false,
                    lastSyncTime: null
                }, window.location.origin);
            }
        }

        // Order sync: run now, tell the extension the schedule changed, or ask how it stands.
        const orderSync = {
            TRIGGER_EBAY_SYNC: ['trigger_ebay_sync', 'SELLERSUIT_EBAY_SYNC_RESULT'],
            SS_ORDER_SYNC_SCHEDULE_SAVED: ['ORDER_SYNC_SCHEDULE_SAVED', 'SS_ORDER_SYNC_STATUS'],
            SS_GET_ORDER_SYNC_STATUS: ['GET_ORDER_SYNC_STATUS', 'SS_ORDER_SYNC_STATUS']
        }[data.type];
        if (orderSync) {
            const [action, replyType] = orderSync;
            const reply = (resp) => window.postMessage(
                { ...resp, type: replyType, success: resp.ok === true }, window.location.origin);
            try {
                chrome.runtime.sendMessage({ action }, (resp) => {
                    const lost = chrome.runtime.lastError || !resp;
                    reply(lost ? { ok: false, error: 'The extension stopped before it could answer. Please try again.' } : resp);
                });
            } catch (_) {
                reply({ ok: false, error: 'The extension was updated. Refresh this page and try again.' });
            }
        }

        // One-click "Add to eBay" for SellerSuit's own catalog products.
        // 'received' is sent at once so the page can tell a missing or outdated
        // extension (no answer) from one that is still working.
        if (data.type === 'SS_ADD_CATALOG_PRODUCT') {
            const report = (status, error = null) => window.postMessage(
                { type: 'SS_CATALOG_PRODUCT_STATUS', requestId: data.requestId, status, error }, window.location.origin);
            try {
                chrome.runtime.sendMessage({ action: 'import_ebay', product: data.product }, (resp) => {
                    const lost = chrome.runtime.lastError || !resp;
                    if (resp?.success) report('opened');
                    else report('failed', lost ? 'The extension stopped before it could answer. Please try again.' : resp.error);
                });
                report('received');
            } catch (_) {
                report('failed', 'The extension was updated. Refresh this page and try again.');
            }
        }

        // Forward token refresh requests
        if (data.type === 'REFRESH_EXTENSION_TOKEN') {
            const tokenData = extractTokenData();
            if (tokenData) {
                syncTokenToExtension(tokenData);
            }
        }

        // Sync active listing template
        if (data.type === 'SYNC_LISTING_TEMPLATE') {
            log('info', 'Syncing listing template to extension:', data.templateId);
            if (chrome?.storage?.local) {
                chrome.storage.local.set({ selectedListingTemplateId: data.templateId });
            }
        }

        // Dashboard saved Supplier Pricing settings — refresh the synced rules
        // immediately so the next scan/import prices with the new values
        // (otherwise the alarm-based sync could lag up to 10 minutes).
        if (data.type === 'SS_PRICING_RULES_UPDATED') {
            log('info', 'Supplier Pricing updated in dashboard — forcing rule sync');
            try {
                chrome.runtime.sendMessage({ action: 'FORCE_PRICING_SYNC' }, () => void chrome.runtime.lastError);
            } catch (_) { /* extension context invalidated — alarm sync will catch up */ }
        }

        // Forward background tab requests
        if (data.type === 'OPEN_BACKGROUND_TAB') {
            log('info', 'Background tab requested', { url: data.url });
            if (chrome?.runtime?.sendMessage) {
                chrome.runtime.sendMessage({ action: 'OPEN_BACKGROUND_TAB', url: data.url });
            }
        }

        // Forward Amazon Fulfillment Request
        if (data.type === 'TRIGGER_AMAZON_FULFILLMENT') {
            const AMAZON_AUTO_ORDER_ENABLED = false;
            if (!AMAZON_AUTO_ORDER_ENABLED) {
                log('info', 'Amazon fulfillment requested, but feature is disabled in this build');
                return;
            }

            log('info', 'Amazon fulfillment requested', { orderId: data.order?.id });
            if (chrome?.runtime?.sendMessage) {
                chrome.runtime.sendMessage({
                    action: 'START_FULFILLMENT',
                    order: data.order
                }, (response) => {
                    if (chrome.runtime.lastError) {
                        log('error', 'Failed to start fulfillment', chrome.runtime.lastError);
                    } else {
                        log('success', 'Fulfillment task sent to extension');
                    }
                });
            }
        }

        // Forward extension bulk job commands
        if (data.type === 'START_BULK_JOB') {
            console.debug('[Dashboard Bridge] Forwarding START_BULK_JOB to background script');
            
            chrome.runtime.sendMessage({
                action: 'START_BULK_JOB',
                payload: data.payload
            }, (response) => {
                if (chrome.runtime.lastError) {
                    console.error('[Dashboard Bridge] Error starting bulk job:', chrome.runtime.lastError);
                    window.postMessage({ 
                        type: 'BULK_JOB_ERROR', 
                        error: chrome.runtime.lastError.message 
                    }, window.location.origin);
                } else if (response && response.success === false) {
                    console.error('[Dashboard Bridge] Background rejected job:', response);
                    window.postMessage({ 
                        type: 'BULK_JOB_ERROR', 
                        error: response.error || response.message || 'Unknown error'
                    }, window.location.origin);
                } else {
                    console.debug('[Dashboard Bridge] Background accepted job:', response);
                }
            });
        }

        if (data.type === 'PAUSE_BULK_JOB') {
            chrome.runtime.sendMessage({ action: 'PAUSE_BULK_JOB' });
        }

        if (data.type === 'RESUME_BULK_JOB') {
            chrome.runtime.sendMessage({ action: 'RESUME_BULK_JOB', payload: data.payload });
        }

        if (data.type === 'STOP_BULK_JOB') {
            chrome.runtime.sendMessage({ action: 'STOP_BULK_JOB' });
        }

        // Dashboard asks the worker for its persisted job state (page reload resync)
        if (data.type === 'GET_BULK_STATE') {
            chrome.runtime.sendMessage({ action: 'GET_BULK_STATE' }, (response) => {
                if (chrome.runtime.lastError) {
                    window.postMessage({ type: 'BULK_JOB_STATE', payload: { active: false, error: chrome.runtime.lastError.message } }, window.location.origin);
                    return;
                }
                window.postMessage({ type: 'BULK_JOB_STATE', payload: response || { active: false } }, window.location.origin);
            });
        }

        // "Add to Bulk List" inbox — items queued from the extension side panel.
        // The bridge content script reads chrome.storage directly.
        if (data.type === 'GET_BULK_INBOX') {
            chrome.storage.local.get('bulkInbox', (d) => {
                window.postMessage({ type: 'BULK_INBOX', items: Array.isArray(d.bulkInbox) ? d.bulkInbox : [] }, window.location.origin);
            });
        }

        if (data.type === 'CLEAR_BULK_INBOX') {
            const ids = Array.isArray(data.ids) ? data.ids : null;
            chrome.storage.local.get('bulkInbox', (d) => {
                const items = Array.isArray(d.bulkInbox) ? d.bulkInbox : [];
                const remaining = ids ? items.filter(it => !ids.includes(it.id)) : [];
                chrome.storage.local.set({ bulkInbox: remaining });
            });
        }
    });

    // Push side-panel "Add to Bulk List" items to the dashboard live
    try {
        chrome.storage.onChanged.addListener((changes, area) => {
            if (area === 'local' && changes.bulkInbox) {
                const items = Array.isArray(changes.bulkInbox.newValue) ? changes.bulkInbox.newValue : [];
                if (items.length > 0) {
                    window.postMessage({ type: 'BULK_INBOX', items }, window.location.origin);
                }
            }
        });
    } catch (e) {
        log('debug', 'bulkInbox storage watcher unavailable', e);
    }

    /**
     * Listen for messages from the Extension Background Script and forward to Web Dashboard
     */
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.type === 'BULK_JOB_PROGRESS_UPDATE') {
            console.debug('[Dashboard Bridge] Bridge received PROGRESS_UPDATE: ' + JSON.stringify(request.payload));
            window.postMessage({
                type: 'BULK_JOB_PROGRESS_UPDATE',
                payload: request.payload
            }, window.location.origin);
        }
        
        if (request.type === 'BULK_JOB_PROGRESS_UPDATE' || request.type === 'BULK_JOB_FINISHED' || request.type === 'BULK_JOB_DEBUG' || request.type === 'BULK_JOB_PAUSED') {
            window.postMessage(request, window.location.origin);
        }
        
        if (request.type === 'BULK_JOB_FINISHED') {
            window.postMessage({
                type: 'BULK_JOB_FINISHED'
            }, window.location.origin);
        }

        if (request.action === 'ORDER_COMPLETED_BROADCAST') {
            log('success', 'Received ORDER_COMPLETED broadcast', request.payload);
            window.postMessage({
                type: 'ORDER_COMPLETED_EVENT',
                payload: request.payload
            }, window.location.origin);
        }
        
        return true;
    });

    /**
     * Periodic token check
     */
    function startPeriodicSync() {
        let lastToken = extractTokenData()?.accessToken; // initialSync sends this one

        const check = () => {
            const tokenData = extractTokenData();
            const currentToken = tokenData?.accessToken;

            if (currentToken && currentToken !== lastToken) {
                log('info', 'Token changed, re-syncing to extension');
                syncTokenToExtension(tokenData);
                lastToken = currentToken;
            }
        };
        setInterval(check, 60000);
        // The web app renews an expired sign-in as the page opens; pass it on straight away.
        const early = setInterval(check, 1000);
        setTimeout(() => clearInterval(early), 40000);
    }

    // Initialize
    initialSync();
    watchStorageChanges();
    startPeriodicSync();

})();
