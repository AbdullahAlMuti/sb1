// eBay Order Detail Scraper - Robust V3
// Saves the amounts and earnings of an order the seller opens, only after they agreed.
// The question itself is in the SellerSuit button on this page (order_sync_control.js).

(function () {
    'use strict';

    const DEBUG = false;

    function log(msg, data = null) {
        if (!DEBUG) return;
        console.log(`[eBay Scraper V3] ${msg}`, data || '');
    }

    // Messages show in the SellerSuit button on this page (order_sync_control.js).
    const say = (text, look) => window.SSOrderSyncControl?.note(text, look);

    // --- Data Extraction ---
    function safeParseFloat(text) {
        if (!text) return null;
        const clean = text.replace(/[^0-9.-]/g, '');
        const val = parseFloat(clean);
        return isNaN(val) ? null : val;
    }

    async function waitForElement(selector, timeout = 10000) {
        return new Promise((resolve) => {
            if (document.querySelector(selector)) return resolve(document.querySelector(selector));
            const observer = new MutationObserver(() => {
                if (document.querySelector(selector)) {
                    observer.disconnect();
                    resolve(document.querySelector(selector));
                }
            });
            observer.observe(document.body, { childList: true, subtree: true });
            setTimeout(() => { observer.disconnect(); resolve(null); }, timeout);
        });
    }

    function extractOrderDetails() {
        const urlParams = new URLSearchParams(window.location.search);
        const data = {
            orderId: urlParams.get('orderid'),
            datePaid: null,
            image: null,
            quantity: null, // unknown until read: a guess would overwrite the real one
            sku: null,
            shipping: 0,
            transaction: null,
            transactionId: null,
            salesRecordNumber: null,
            addFee: null,
            currency: 'USD'
        };

        try {
            // Basic Info
            const datePaidEl = document.querySelector('.order-summary-row .value, .sh-order-details__summary-table .value');
            if (datePaidEl) data.datePaid = datePaidEl.textContent.trim();

            const imageEl = document.querySelector('.orders-image-control__ctrl img, .item-image img, .sh-order-details__image img');
            if (imageEl) data.image = imageEl.src;

            const skuEl = document.querySelector('.item-sku, .custom-label-value, .sh-order-details__sku');
            if (skuEl) data.sku = skuEl.textContent.trim();

            const qtyEl = document.querySelector('.item-quantity, [class*="quantity"], .sh-order-details__quantity');
            if (qtyEl) {
                const qtyMatch = qtyEl.textContent.match(/\d+/);
                if (qtyMatch) data.quantity = parseInt(qtyMatch[0]);
            }

            // Financial Table
            document.querySelectorAll('.order-summary-row, .financial-row, .sh-order-details__row, dl.total').forEach(row => {
                const label = (row.querySelector('.label, dt')?.textContent || '').toLowerCase();
                const value = row.querySelector('.value, dd')?.textContent || '';

                if (label.includes('order total') || label.includes('buyer paid')) {
                    data.transaction = safeParseFloat(value);
                    if (value.includes('£')) data.currency = 'GBP';
                    if (value.includes('€')) data.currency = 'EUR';
                }
                if (label.includes('shipping')) data.shipping = safeParseFloat(value) || 0;
            });

            // "Order earnings" extraction
            const earningsVal = document.querySelector('.earnings dl.total dd.amount .value, #earnings-details .amount, .sh-order-details__earnings-value, .total-row .amount');
            if (earningsVal) {
                data.addFee = safeParseFloat(earningsVal.textContent);
                log('✅ Earnings Scraped:', data.addFee);
            }

            // IDs
            const srnEl = document.querySelector('.sales-record-number, .sh-order-details__srn');
            if (srnEl) data.salesRecordNumber = srnEl.textContent.trim().replace(/[^0-9]/g, '');

            const txnEl = document.querySelector('.transaction-id, .sh-order-details__txn');
            if (txnEl) data.transactionId = txnEl.textContent.trim();

            return data;
        } catch (error) {
            log('Error extracting details:', error);
            return null;
        }
    }

    async function sendToDashboard(orderData) {
        if (!orderData || !orderData.orderId) return;

        const paid = new Date(orderData.datePaid || NaN);
        const datePaid = Number.isNaN(paid.getTime()) ? null : paid.toISOString();
        const payload = {
            orders: [{
                ebay_order_id: orderData.orderId,
                sales_record_number: orderData.salesRecordNumber,
                // No date on the page: leave it out, or the sync would move the order to today.
                order_date: datePaid,
                date_paid: datePaid,
                item_image_url: orderData.image,
                quantity: orderData.quantity,
                custom_label: orderData.sku,
                total_amount: orderData.transaction,
                shipping_cost: orderData.shipping,
                transaction_id: orderData.transactionId,
                add_fee: orderData.addFee,
                order_status: 'paid',
                platform: 'eBay',
                currency: orderData.currency
            }]
        };

        chrome.runtime.sendMessage({ action: 'sync_ebay_orders', payload }, (response) => {
            if (response?.ok) {
                say('Order saved', 'done');
            } else {
                say('This order was not saved', 'alert');
            }
        });
    }

    const CHOICE_KEYS = ['orderSync', 'orderPages'];
    const mayRead = async () =>
        window.SSOrderSyncView?.orderChoice(await chrome.storage.local.get(CHOICE_KEYS)) === 'yes';

    let isWaiting = false; // an order is open, but the seller has not agreed
    let isRunning = false;
    async function init() {
        if (isRunning) return;
        isRunning = true;

        const isOrderPage = (location.pathname.includes('/ord') || location.pathname.includes('/sh/ord')) && location.search.includes('orderid=');
        window.SSOrderSyncControl?.orderPage(isOrderPage);
        isWaiting = isOrderPage && !(await mayRead());
        if (!isOrderPage || isWaiting) { isRunning = false; return; }

        log('Initializing Scraper for Order Details...');

        // Random human-like delay (2-5 seconds)
        const delay = Math.floor(Math.random() * 3000) + 2000;
        log(`Waiting ${delay}ms to simulate human behavior...`);
        await new Promise(r => setTimeout(r, delay));

        // Try extraction with retries to handle slow-loading sections
        for (let attempt = 1; attempt <= 3; attempt++) {
            await waitForElement('.order-summary-row, .earnings, dl.total', 3000);
            const data = extractOrderDetails();

            if (data && data.addFee !== null) {
                await sendToDashboard(data);
                isRunning = false;
                return;
            }
            log(`Attempt ${attempt} - Waiting for earnings...`);
            if (attempt < 3) await new Promise(r => setTimeout(r, 2000));
        }

        say('This order was not saved', 'alert');
        isRunning = false;
    }

    // Run on load
    if (document.readyState === 'complete') init();
    else window.addEventListener('load', init);

    chrome.storage.onChanged.addListener((changes, area) => {
        if (isWaiting && area === 'local' && CHOICE_KEYS.some((key) => key in changes)) init();
    });

    // Watch for internal eBay navigation (SPA) using MutationObserver
    let lastUrl = location.href;
    const navObserver = new MutationObserver(() => {
        if (location.href !== lastUrl) {
            lastUrl = location.href;
            if (DEBUG) log('URL change detected (SPA)');
            init();
        }
    });
    navObserver.observe(document.body, { childList: true, subtree: true });

    log('eBay Scraper V3 Ready');
})();
