// common/panel-extended.js
// Supplier-agnostic extended panel: showSidebarExtended, _ssxRenderExtended, helpers.
// All data comes from currentProduct in chrome.storage.local — zero page scraping.
// Loaded by every supplier bundle; supplier-specific image processing stays in each injector.

// ─── Helpers ──────────────────────────────────────────────────────────────────

// 🧼 HTML sanitizer for the rich description preview (W5). Prefers the shared
// SSSanitizer global; otherwise self-contained so we never fall back to raw HTML.
function _ssxSanitizeHtml(html) {
    if (html == null) return '';
    if (typeof SSSanitizer !== 'undefined') return SSSanitizer.sanitizeHtml(html);
    try {
        const doc = new DOMParser().parseFromString(String(html), 'text/html');
        doc.body.querySelectorAll('script,iframe,object,embed,link,meta,style,base,form').forEach(el => el.remove());
        doc.body.querySelectorAll('*').forEach(el => {
            for (const attr of Array.from(el.attributes)) {
                const name = attr.name.toLowerCase();
                const value = String(attr.value).replace(/\s+/g, '').toLowerCase();
                if (name.startsWith('on')) el.removeAttribute(attr.name);
                else if (['href', 'src', 'action', 'formaction'].includes(name) &&
                    (value.startsWith('javascript:') || value.startsWith('data:') || value.startsWith('vbscript:'))) {
                    el.removeAttribute(attr.name);
                }
            }
        });
        return doc.body.innerHTML;
    } catch {
        return String(html).replace(/[<>&"']/g, char => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[char]));
    }
}

// Robust float cleaning helper for the panel
function _ssxCleanFloat(val) {
    if (val === null || val === undefined) return 0;
    if (typeof val === 'number') return val;
    const cleaned = String(val).replace(/[^\d.-]/g, '');
    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? 0 : parsed;
}

// Option names tried in this order when choosing which one to show in bold.
const _SSX_ATTR_PRIORITY = ['color','size','style','pattern','material','capacity','model','pack','flavor','scent'];

/** Text of an option value, which is a string or an object such as { productName }. */
function _ssxAttrToString(val) {
    if (val == null) return '';
    if (typeof val === 'object') return val.productName || val.value || val.name || '';
    return String(val);
}

/** The option to show in bold (primary) and all options as label/value pairs (chips). */
function _ssxVariantDetails(attrs) {
    const entries = Object.entries(attrs || {})
        .map(([label, value]) => [label, _ssxAttrToString(value)])
        .filter(([, value]) => value);
    if (entries.length === 0) return { primary: '—', chips: [] };
    let primaryIdx = -1;
    for (const pri of _SSX_ATTR_PRIORITY) {
        primaryIdx = entries.findIndex(([label]) => label.toLowerCase().includes(pri));
        if (primaryIdx !== -1) break;
    }
    if (primaryIdx === -1) primaryIdx = 0;
    return { primary: entries[primaryIdx][1], chips: entries };
}

/** Formats a number or price text as "$12.34". */
function _ssxMoney(amount) {
    const value = _ssxCleanFloat(amount);
    return '$' + value.toFixed(2);
}

function _ssxText(id, val) { const el = document.getElementById(id); if (el) el.textContent = val; }

// Supplier display meta from the adapter registry — single source of truth for
// "Amazon / ASIN", "Walmart / Item ID", etc. Fallback mirrors registry.getMeta
// for contexts where the suppliers bundle failed to load: never throws, renders
// a capitalized name + generic "ID" label for unknown suppliers.
function _ssxSupplierMeta(supplier) {
    if (window.SSSupplierRegistry?.getMeta) return window.SSSupplierRegistry.getMeta(supplier);
    const name = String(supplier || '');
    return {
        displayName: name ? name.charAt(0).toUpperCase() + name.slice(1) : 'Supplier',
        idLabel: 'ID'
    };
}
function _ssxImg(id, url) { const el = document.getElementById(id); if (el) { el.src = url || ''; el.style.visibility = url ? 'visible' : 'hidden'; } }

// ─── Save extended editor field values back to storage ────────────────────────

function _saveExtEdits() {
    chrome.storage.local.get(['currentProduct'], result => {
        const product = result.currentProduct || {};
        const titleField = document.getElementById('ext-title');
        const priceField = document.getElementById('ext-price');
        const skuField = document.getElementById('ext-sku');
        const quantityField = document.getElementById('ext-qty');
        if (titleField && titleField.value) product.title = titleField.value;
        // ext-price holds the eBay FINAL price (matches _handleSidebarUpload),
        // never the raw supplier price — writing p.price here corrupted margins.
        if (priceField && priceField.value && _ssxCleanFloat(priceField.value) > 0) {
            const newPrice = _ssxCleanFloat(priceField.value);
            // Mark manual only on a real change — _saveExtEdits also fires from
            // title/qty/spec edits while ext-price still holds the prefill.
            if (newPrice !== _ssxCleanFloat(product.finalPrice)) product.price_source = 'manual';
            product.finalPrice = newPrice;
        }
        if (skuField && skuField.value) product.ebaySku = skuField.value;
        if (quantityField && quantityField.value) product.quantity = parseInt(quantityField.value, 10) || 1;
        document.querySelectorAll('#ext-specs input[data-spec-key]').forEach(inp => {
            if (!product.specs) product.specs = {};
            product.specs[inp.dataset.specKey] = inp.value;
        });
        chrome.storage.local.set({ currentProduct: product });
    });
}

// ─── Upload validation ────────────────────────────────────────────────────────
// Pure: decides whether the editor may start an upload. Previously a missing
// eBay price was only console.warn'ed — the editor opened eBay, and the
// uploader failed there with "eBay Final Price is missing". The seller now gets
// the problem in the editor, on the field that needs fixing.
function ssxValidateUpload(input) {
    const fields = input || {};
    const errors = [];
    if (!String(fields.title || '').trim()) errors.push({ field: 'title', message: 'Add a title before uploading.' });
    if (!String(fields.sku || '').trim()) errors.push({ field: 'sku', message: 'Add a SKU before uploading.' });

    if (fields.isSingle) {
        const price = _ssxCleanFloat(fields.finalPrice) || 0;
        const cost = _ssxCleanFloat(fields.supplierPrice) || 0;
        if (!(price > 0)) {
            errors.push({
                field: 'price',
                message: fields.pricingMessage
                    ? `${fields.pricingMessage}. You can also type the eBay price here.`
                    : 'Enter an eBay price — none was calculated for this product.'
            });
        } else if (cost > 0 && price <= cost && fields.priceSource !== 'manual') {
            errors.push({ field: 'price', message: `eBay price $${price.toFixed(2)} is not above the supplier price $${cost.toFixed(2)}.` });
        }
    } else {
        const all = Array.isArray(fields.variants) ? fields.variants : [];
        const rows = [];
        let sellable = 0;
        all.forEach((variant, idx) => {
            if (!variant || variant.isDeleted === true || variant.deleted === true || variant.inStock === false || variant.priceVerified === false) return;
            sellable++;
            const price = _ssxCleanFloat(variant.ebayFinalPrice) || _ssxCleanFloat(variant.ebayPrice) || _ssxCleanFloat(variant.finalPrice) || 0;
            if (!(price > 0)) rows.push(idx);
        });
        if (sellable === 0) {
            errors.push({ field: 'variants', rows: [], message: 'No variation can be listed — each one is out of stock, removed, or has no verified price.' });
        } else if (rows.length) {
            errors.push({
                field: 'variants',
                rows,
                message: `${rows.length} variation${rows.length === 1 ? ' has' : 's have'} no eBay price` +
                    (fields.pricingMessage ? ` (${fields.pricingMessage})` : '') + '. Enter the price in the highlighted rows.'
            });
        }
    }
    return { ok: errors.length === 0, errors };
}

/** Why there is no calculated price, in the seller's words (null when unknown). */
function _ssxPricingMessage(product) {
    try {
        if (product && product.pricingIssue && window.SSListingReadiness && window.SSListingReadiness.describePricingIssue) {
            return window.SSListingReadiness.describePricingIssue(product.pricingIssue);
        }
    } catch (_) { /* fall through */ }
    return null;
}

/** Show (or clear, when errors is empty) the editor's inline error banner + field highlights. */
function _ssxShowUploadErrors(errors) {
    const host = document.getElementById('ss-extended-editor');
    if (!host) return;
    let box = document.getElementById('ssx-upload-errors');
    document.querySelectorAll('.ssx-field-error').forEach(el => el.classList.remove('ssx-field-error'));
    document.querySelectorAll('.ssx-row-error').forEach(el => el.classList.remove('ssx-row-error'));
    if (!errors || !errors.length) { if (box) box.remove(); return; }
    if (!box) {
        box = document.createElement('div');
        box.id = 'ssx-upload-errors';
        box.className = 'ssx-inline-alert';
        box.setAttribute('role', 'alert');
        const topbar = host.querySelector('.ssx-topbar');
        if (topbar && topbar.nextSibling) host.insertBefore(box, topbar.nextSibling); else host.prepend(box);
    }
    box.textContent = '';
    const title = document.createElement('strong');
    title.textContent = 'Not uploaded — fix this first:';
    box.appendChild(title);
    const list = document.createElement('ul');
    errors.forEach(error => { const item = document.createElement('li'); item.textContent = error.message; list.appendChild(item); });
    box.appendChild(list);

    const mark = id => { const el = document.getElementById(id); if (el) el.classList.add('ssx-field-error'); return el; };
    let focusEl = null;
    errors.forEach(error => {
        if (error.field === 'price') focusEl = focusEl || mark('ssx-single-ebay');
        if (error.field === 'sku') focusEl = focusEl || mark('ssx-single-sku');
        if (error.field === 'title') mark('ai-generated-title');
        if (error.field === 'variants') {
            const trs = document.querySelectorAll('#ssx-var-rows tr');
            (error.rows || []).forEach(rowIdx => {
                const rowEl = Array.from(trs).find(row => String(row.dataset.index) === String(rowIdx)) || trs[rowIdx];
                if (rowEl) rowEl.classList.add('ssx-row-error');
            });
        }
    });
    try { box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) { /* older engines */ }
    if (focusEl && typeof focusEl.focus === 'function') focusEl.focus();
}

// ─── Upload from extended editor ──────────────────────────────────────────────

/** Collects the edited fields, validates them, and asks the background script to upload to eBay. */
async function _handleSidebarUpload() {
    const btn = document.getElementById('opti-list-btn') || document.querySelector('[id="opti-list-btn"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Uploading…'; }
    try {
        _saveExtEdits();
        await new Promise(resolve => setTimeout(resolve, 80));

        let draft = null;
        if (typeof window.SSListingDraft !== 'undefined') {
            draft = await window.SSListingDraft.getDraft();
        }

        const result = await chrome.storage.local.get([
            'currentProduct', 'selectedEbayTitle', 'selectedEbayDescription',
            'generatedAt', 'selectedDescriptionTimestamp'
        ]);
        const product = result.currentProduct || {};
        // Stale guard: stored AI title/description from a previously scanned
        // product must not leak onto this one.
        const scannedAt = product.lastScannedAt || product.scrapedAt || 0;
        const storedTitleFresh = !scannedAt || (result.generatedAt || 0) >= scannedAt;
        const storedDescFresh = !scannedAt || (result.selectedDescriptionTimestamp || 0) >= scannedAt;

        // ext-title is prefilled with the scraped title at panel open, so its
        // value only counts as a manual edit when it differs from the original.
        const scrapedTitle = (product.title || '').trim();
        const extTitleRaw = document.getElementById('ext-title')?.value?.trim() || '';
        const extTitle = extTitleRaw && extTitleRaw !== scrapedTitle ? extTitleRaw : '';
        // The AI title box is contenteditable — read it directly so a generated
        // (or hand-tweaked) title wins over the stale scraped one.
        const aiTitleText = document.getElementById('ai-generated-title')?.textContent?.trim() || '';
        const aiTitle = (aiTitleText && !aiTitleText.startsWith('Click AI Generate') && aiTitleText !== scrapedTitle)
            ? aiTitleText : '';
        const draftTitle = draft && draft.title;
        const storedAiTitle = storedTitleFresh ? (result.selectedEbayTitle || '') : '';
        const finalTitle = extTitle || aiTitle || draftTitle || storedAiTitle || scrapedTitle || '';
        const titleSource = extTitle ? 'manual'
            : aiTitle || (!draftTitle && storedAiTitle) ? 'ai'
            : draftTitle ? (draft.title_source || 'scraped')
            : 'scraped';

        // Precedence: live field > edited/stored product > draft. The draft is
        // frozen at scan time (panel edits never patch it), so letting draftSku
        // win resurrected the auto-generated SKU over the user's edit.
        const extSku = document.getElementById('ext-sku')?.value?.trim();
        const draftSku = draft && draft.sku;
        const sku = extSku || product.ebaySku || draftSku || '';
        const skuSource = extSku ? 'manual'
            : product.ebaySku ? (product.sku_source || 'generated')
            : draftSku ? (draft.sku_source || 'generated')
            : 'generated';

        // Precedence: live field > stored product > scan-time draft (draft is
        // never patched by panel edits, so it must not outrank them).
        const extPriceStr = document.getElementById('ext-price')?.value?.trim();
        const extPrice = _ssxCleanFloat(extPriceStr) || 0;
        const storedPrice = _ssxCleanFloat(product.finalPrice) || 0;
        const draftFinalPrice = (draft && draft.pricing && _ssxCleanFloat(draft.pricing.finalPrice)) || 0;
        const finalPrice = extPrice > 0 ? extPrice : (storedPrice || draftFinalPrice || 0);
        // ext-price is prefilled with the stored price, so its presence alone is
        // not a manual edit — only a value differing from storage is.
        const priceSource = (extPrice > 0 && extPrice !== storedPrice) ? 'manual'
            : (product.price_source
                || (draftFinalPrice ? (draft.price_source || 'calculated') : 'calculated'));

        // AI description is stored under selectedEbayDescription by the
        // description generator. Prefer a fresh generated description over the
        // scan-time draft, otherwise uploads can silently use scraped copy.
        const aiDescription = storedDescFresh ? (result.selectedEbayDescription || '') : '';
        const description = aiDescription || (draft && draft.description) || product.description || '';
        const descSource = aiDescription ? 'ai'
            : (draft && draft.description) ? (draft.description_source || 'scraped')
            : 'scraped';

        // currentProduct.images is canonical (carries edited/deleted images);
        // the scan-time draft is the fallback only. Draft used to win here,
        // which uploaded the original scraped images over the edited ones.
        const images = (Array.isArray(product.images) && product.images.length > 0)
            ? product.images
            : ((draft && draft.images) || []);

        console.log('[SS Upload] title_source:', titleSource, '| title:', finalTitle.slice(0, 60));
        console.log('[SS Upload] price_source:', priceSource, '| finalPrice:', finalPrice);
        console.log('[SS Upload] sku_source:', skuSource, '| sku:', sku);
        console.log('[SS Upload] description_source:', descSource, '| desc length:', description.length);
        console.log('[SS Upload] images count:', images.length);

        const _isSingleUpload = product.isSingleMode || product.mode === 'single' || !Array.isArray(product.variants) || product.variants.length <= 1;
        const _check = ssxValidateUpload({
            title: finalTitle,
            sku,
            isSingle: _isSingleUpload,
            finalPrice,
            supplierPrice: _ssxCleanFloat(product.raw_supplier_price) || _ssxCleanFloat(product.price) || 0,
            priceSource,
            variants: product.variants,
            pricingMessage: _ssxPricingMessage(product)
        });
        _ssxShowUploadErrors(_check.errors);
        if (!_check.ok) {
            console.warn('[SS Upload] blocked in editor:', _check.errors.map(error => error.message).join(' | '));
            if (btn) { btn.disabled = false; btn.textContent = 'Upload'; }
            return;
        }

        const uploadProduct = {
            ...product,
            title: finalTitle,
            description,
            images,
            ebaySku: sku,
            supplierPrice: _ssxCleanFloat(product.price) || 0,
            ebayFinalPrice: finalPrice || _ssxCleanFloat(product.finalPrice) || 0,
            finalPrice: finalPrice || product.finalPrice || 0,
            price_source: priceSource,
            title_source: titleSource,
            description_source: descSource,
            sku_source: skuSource,
            useStoredWatermarkedImages: false
        };

        if (Array.isArray(product.variants)) {
            uploadProduct.variants = product.variants.map(variant => ({
                ...variant,
                supplierPrice: _ssxCleanFloat(variant.price) || 0,
                ebayFinalPrice: _ssxCleanFloat(variant.ebayPrice) || _ssxCleanFloat(variant.finalPrice) || 0
            }));
        }

        // Auto Edit Mode: ON rewrites title/description via the admin-configured AI
        // prompt; skip when the user already manually edited or already generated
        // fresh AI content, so we never clobber their edit or re-spend a credit.
        const { autoEditEnabled } = await chrome.storage.local.get('autoEditEnabled');
        if (autoEditEnabled) {
            if (titleSource === 'scraped') uploadProduct.useAiTitle = true;
            if (descSource === 'scraped') uploadProduct.useAiDescription = true;
        }

        chrome.runtime.sendMessage({
            action: 'import_ebay',
            product: uploadProduct,
            uploadType: 'classic'
        });
        if (btn) btn.textContent = 'Opening eBay…';
        setTimeout(() => { if (btn) { btn.disabled = false; btn.textContent = 'Upload'; } }, 3000);
    } catch (err) {
        console.error('[SidebarUpload] error:', err);
        if (btn) { btn.disabled = false; btn.textContent = 'Upload'; }
    }
}

// ─── Variant rows ─────────────────────────────────────────────────────────────

/** Draws one table row per variation; edits are written straight to storage. */
function _ssxRenderVariantRows(variants, product) {
    const tbody = document.getElementById('ssx-var-rows');
    if (!tbody) return;
    tbody.innerHTML = '';
    variants.forEach((variant, idx) => {
        const det = _ssxVariantDetails(variant.attrs);
        const supplier = _ssxCleanFloat(variant.raw_supplier_price ?? variant.price) || 0;
        const ebay = _ssxCleanFloat(variant.finalPrice) || 0;
        const profit = ebay - supplier;
        const profitPct = supplier > 0 ? (profit / supplier * 100) : 0;
        const stock = variant.quantity != null ? variant.quantity : 1;
        const _skuParent = product.sourceId || product.parentAsin || product.asin || product.productId || '';
        const sku = variant.sku || variant.ebaySku || (window.SSSkuEngine
            ? window.SSSkuEngine.buildReadable(_skuParent, variant.attrs, window.SSSkuEngine.prefixFor && window.SSSkuEngine.prefixFor(product.supplier))
            : (_skuParent + (Object.values(variant.attrs || {}).map(option => (option && typeof option === 'object' ? option.productName : option) || '').join('-') || '') || '—'));

        const row = document.createElement('tr');
        row.dataset.index = String(idx);

        const tdImg = document.createElement('td');
        const img = document.createElement('img');
        img.className = 'ssx-row-img';
        img.src = variant.img || (Array.isArray(product.images) ? product.images[0] : '') || '';
        img.alt = det.primary;
        img.onerror = () => { img.style.visibility = 'hidden'; };
        tdImg.appendChild(img);

        const tdDet = document.createElement('td');
        const wrap = document.createElement('div');
        wrap.className = 'ssx-vd';
        const prim = document.createElement('span');
        prim.className = 'ssx-vd-primary';
        prim.textContent = det.primary;
        wrap.appendChild(prim);
        det.chips.forEach(([label, val]) => {
            const chip = document.createElement('span');
            chip.className = 'ssx-vd-chip';
            chip.textContent = `${label}: ${val}`;
            wrap.appendChild(chip);
        });
        tdDet.appendChild(wrap);

        const tdSup = document.createElement('td');
        tdSup.className = 'ssx-cell-price';
        tdSup.textContent = _ssxMoney(supplier);

        const tdEbay = document.createElement('td');
        tdEbay.className = 'ssx-cell-ebay';
        const ebayInp = document.createElement('input');
        ebayInp.type = 'text';
        ebayInp.inputMode = 'decimal';
        ebayInp.value = ebay ? ebay.toFixed(2) : '';

        const tdProfit = document.createElement('td');
        tdProfit.className = 'ssx-cell-profit';
        tdProfit.textContent = `${_ssxMoney(profit)} (${profitPct.toFixed(1)}%)`;

        ebayInp.addEventListener('input', () => {
            const val = _ssxCleanFloat(ebayInp.value) || 0;
            // Stamp both: adaptProduct reads v.ebayPrice before v.finalPrice,
            // so an edit must win over any earlier auto-stamped ebayPrice.
            variant.finalPrice = val;
            variant.ebayPrice = val;
            // Provenance: mark the variant as manually priced so SSPricingApply
            // never overwrites this edit on a later re-price pass (rules-cache
            // refresh, re-render, PREPARE_EBAY_LISTING). Mirrors the parent
            // price handler, which stamps price_source = 'manual' the same way.
            variant.price_source = 'manual';
            const newProfit = val - supplier;
            const newProfitPct = supplier > 0 ? (newProfit / supplier * 100) : 0;
            tdProfit.textContent = `${_ssxMoney(newProfit)} (${newProfitPct.toFixed(1)}%)`;
            chrome.storage.local.set({ currentProduct: product });
        });
        tdEbay.appendChild(ebayInp);

        const tdSku = document.createElement('td');
        tdSku.className = 'ssx-cell-sku';
        const skuInp = document.createElement('input');
        skuInp.type = 'text';
        skuInp.maxLength = 50;
        skuInp.spellcheck = false;
        skuInp.value = sku;
        skuInp.addEventListener('input', () => {
            variant.sku = skuInp.value.trim();
            chrome.storage.local.set({ currentProduct: product });
        });
        tdSku.appendChild(skuInp);

        const tdStock = document.createElement('td');
        tdStock.textContent = String(stock);

        const tdStatus = document.createElement('td');
        const badge = document.createElement('span');
        badge.className = 'ssx-status-ready';
        badge.textContent = 'Ready';
        tdStatus.appendChild(badge);

        // Delete variation — removes from storage, upload payload, and dashboard
        // sync (all three read currentProduct.variants).
        const tdDel = document.createElement('td');
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'ssx-var-del';
        delBtn.title = 'Delete this variation';
        delBtn.setAttribute('aria-label', 'Delete variation');
        delBtn.textContent = '✕';
        delBtn.addEventListener('click', () => {
            const idx = product.variants.indexOf(variant);
            if (idx === -1) return;
            product.variants.splice(idx, 1);
            product.hasVariants = product.variants.length > 1;
            chrome.storage.local.set({ currentProduct: product }, () => {
                _ssxRenderVariantRows(product.variants, product);
                _ssxText('ssx-var-count', `(${product.variants.length})`);
                if (window.UIHelper?.showToast) window.UIHelper.showToast('Variation removed', 'success');
            });
        });
        tdDel.appendChild(delBtn);

        row.append(tdImg, tdDet, tdSup, tdEbay, tdProfit, tdSku, tdStock, tdStatus, tdDel);
        tbody.appendChild(row);
    });
}

// ─── Reference-layout renderer (UI only — reuses live nodes/handlers) ─────────

/** Fills the editor from the product and connects its buttons. Safe to call again for a new product. */
async function _ssxRenderExtended(product) {
    if (!product) return;
    const variants = Array.isArray(product.variants) ? product.variants : [];

    let variantsUpdated = false;
    const skuParentId = product.sourceId || product.parentAsin || product.asin || product.productId || '';
    const skuPrefix = window.SSSkuEngine?.prefixFor ? window.SSSkuEngine.prefixFor(product.supplier) : 'AMZ';
    variants.forEach(variant => {
        if (!variant.sku && variant.attrs) {
            variant.sku = window.SSSkuEngine
                ? window.SSSkuEngine.buildReadable(skuParentId, variant.attrs, skuPrefix)
                : (skuParentId + (Object.values(variant.attrs || {}).map(option => option?.productName || '').join('-') || ''));
            variantsUpdated = true;
        }
    });
    // Single products: auto-generate the SKU once so the panel always shows an
    // editable value and upload never falls back to an empty SKU.
    if (!product.ebaySku && variants.length <= 1 && skuParentId && window.SSSkuEngine) {
        product.ebaySku = window.SSSkuEngine.buildReadable(skuParentId, {}, skuPrefix);
        variantsUpdated = true;
    }
    
    // Price with the user's synced DASHBOARD Supplier Pricing rules
    // (SSPricingApply → SSPricingCore — same engine the backend verifies with).
    if (window.SSPricingApply) {
        const hashBefore = JSON.stringify({
            finalPrice: product.finalPrice,
            ebayPrice: product.ebayPrice,
            variants: variants.map(variant => ({ finalPrice: variant.finalPrice, ebayPrice: variant.ebayPrice }))
        });

        await window.SSPricingApply.applyToProduct(product, product.supplierKey || product.supplier || null);

        const hashAfter = JSON.stringify({
            finalPrice: product.finalPrice,
            ebayPrice: product.ebayPrice,
            variants: variants.map(variant => ({ finalPrice: variant.finalPrice, ebayPrice: variant.ebayPrice }))
        });
        if (hashBefore !== hashAfter) {
            variantsUpdated = true;
        }
    }
    if (variantsUpdated) {
        chrome.storage.local.set({ currentProduct: product });
    }

    const images = Array.isArray(product.images) ? product.images : [];
    const mainImg = images[0] || (variants[0] && variants[0].img) || product.mainImage || '';
    const productId = product.sourceId || product.asin || product.parentAsin || product.productId || '';
    const isSingle = product.isSingleMode || product.mode === 'single' || variants.length <= 1;
    const supplierMeta = _ssxSupplierMeta(product.supplier);

    _ssxImg('ssx-head-img', mainImg);
    _ssxText('ssx-head-title', product.title || 'Product');
    const supplierChip = document.getElementById('ssx-head-supplier');
    if (supplierChip) {
        const logo = supplierChip.querySelector('img, svg');
        supplierChip.textContent = '';
        if (logo) supplierChip.appendChild(logo);
        supplierChip.appendChild(document.createTextNode(supplierMeta.displayName));
    }
    _ssxText('ssx-head-asin', `${supplierMeta.idLabel}: ${productId || '—'}`);

    _ssxImg('ssx-sum-img', mainImg);
    _ssxText('ssx-sum-asin', productId || '—');
    _ssxText('ssx-sum-condition', product.condition || 'New');
    _ssxText('ssx-sum-varcount', String(variants.length));

    const supplierPrices = variants.map(variant => _ssxCleanFloat(variant.raw_supplier_price ?? variant.price)).filter(price => !isNaN(price));
    const ebayPrices     = variants.map(variant => _ssxCleanFloat(variant.finalPrice)).filter(price => !isNaN(price));
    const stocks         = variants.map(variant => parseInt(variant.quantity, 10)).filter(stock => !isNaN(stock));
    const baseSupplier   = _ssxCleanFloat(product.raw_supplier_price ?? product.price) || (supplierPrices[0] || 0);
    const baseEbay       = _ssxCleanFloat(product.finalPrice) || (ebayPrices[0] || 0);
    const avg = arr => arr.length ? arr.reduce((sum, value) => sum + value, 0) / arr.length : 0;
    const avgSupplier = supplierPrices.length ? avg(supplierPrices) : baseSupplier;
    const avgEbay     = ebayPrices.length ? avg(ebayPrices) : baseEbay;
    const avgProfit   = avgEbay - avgSupplier;
    const avgProfitPct = avgSupplier > 0 ? (avgProfit / avgSupplier * 100) : 0;
    const totalStock  = stocks.length ? stocks.reduce((sum, stock) => sum + stock, 0) : (parseInt(product.quantity, 10) || 0);

    _ssxText('ssx-stat-supplier', _ssxMoney(avgSupplier));
    _ssxText('ssx-stat-ebay', _ssxMoney(avgEbay));
    _ssxText('ssx-stat-profit', `${_ssxMoney(avgProfit)} (${avgProfitPct.toFixed(1)}%)`);
    _ssxText('ssx-stat-stock', String(totalStock));
    _ssxText('ssx-stat-varcount', String(variants.length));

    const moveNode = (nodeId, mountId) => {
        const node = document.getElementById(nodeId);
        const mount = document.getElementById(mountId);
        if (node && mount && node.parentElement !== mount) mount.appendChild(node);
    };
    moveNode('ai-title-container', 'ssx-title-mount');
    moveNode('description-preview', 'ssx-desc-mount');
    moveNode('snipe-image-gallery', 'ssx-gallery-mount');

    const singleBlock = document.getElementById('ssx-single-block');
    const varBlock = document.getElementById('ssx-var-block');

    function applyModeView(mode) {
        const single = mode === 'single';
        if (singleBlock) singleBlock.style.display = single ? 'block' : 'none';
        if (varBlock) varBlock.style.display = single ? 'none' : 'block';
        document.querySelectorAll('#ssx-mode-seg .ssx-mode-btn').forEach(modeBtn =>
            modeBtn.classList.toggle('active', modeBtn.dataset.mode === mode));
    }

    if (isSingle) {
        const firstVariant = variants[0] || {};
        const singleCost = _ssxCleanFloat(firstVariant.raw_supplier_price ?? firstVariant.price ?? baseSupplier) || 0;
        _ssxText('ssx-single-supplier', _ssxMoney(singleCost));
        const ebayEl = document.getElementById('ssx-single-ebay');
        const singleEbay = _ssxCleanFloat(firstVariant.finalPrice ?? baseEbay) || 0;
        if (ebayEl && ebayEl.tagName === 'INPUT') {
            ebayEl.value = singleEbay ? singleEbay.toFixed(2) : '';
            // No calculated price → say why, right under the field.
            let hint = document.getElementById('ssx-single-price-hint');
            if (!hint && ebayEl.parentElement) {
                hint = document.createElement('div');
                hint.id = 'ssx-single-price-hint';
                hint.className = 'ssx-field-hint';
                ebayEl.parentElement.appendChild(hint);
            }
            if (hint) {
                hint.textContent = singleEbay ? '' : (_ssxPricingMessage(product) || 'No price calculated — type the eBay price');
                hint.style.display = singleEbay ? 'none' : 'block';
            }
            if (!ebayEl._ssxBound) {
                ebayEl._ssxBound = true;
                ebayEl.addEventListener('input', () => {
                    const val = _ssxCleanFloat(ebayEl.value) || 0;
                    const extPrice = document.getElementById('ext-price');
                    if (extPrice) extPrice.value = ebayEl.value.trim();
                    _ssxText('ssx-single-profit', val > 0 ? _ssxMoney(val - singleCost) : '—');
                    const priceHint = document.getElementById('ssx-single-price-hint');
                    if (priceHint && val > 0) priceHint.style.display = 'none';
                    if (val > 0) ebayEl.classList.remove('ssx-field-error');
                    _saveExtEdits();
                });
            }
        } else if (ebayEl) {
            ebayEl.textContent = _ssxMoney(singleEbay);
        }
        const sProfit = singleEbay - singleCost;
        // A profit of "-$109.99" when there is simply no price yet is misleading.
        _ssxText('ssx-single-profit', singleEbay > 0 ? _ssxMoney(sProfit) : '—');
        const skuEl = document.getElementById('ssx-single-sku');
        if (skuEl) {
            const skuVal = product.ebaySku || firstVariant.sku || '';
            if ('value' in skuEl && skuEl.tagName === 'INPUT') {
                skuEl.value = skuVal;
                const extSkuFld = document.getElementById('ext-sku');
                if (extSkuFld && !extSkuFld.value && skuVal) extSkuFld.value = skuVal;
                if (!skuEl._ssxBound) {
                    skuEl._ssxBound = true;
                    skuEl.addEventListener('input', () => {
                        const extSku = document.getElementById('ext-sku');
                        if (extSku) extSku.value = skuEl.value.trim();
                        _saveExtEdits();
                    });
                }
            } else {
                skuEl.textContent = skuVal || '—';
            }
        }
        _ssxText('ssx-single-stock', `${firstVariant.quantity || product.quantity || 1} · Ready`);
    } else {
        _ssxRenderVariantRows(variants, product);
    }
    _ssxText('ssx-var-count', `(${variants.length})`);
    applyModeView(isSingle ? 'single' : 'all');

    document.querySelectorAll('#ssx-mode-seg .ssx-mode-btn').forEach(btn => {
        if (btn._ssxBound) return;
        btn._ssxBound = true;
        btn.addEventListener('click', () => applyModeView(btn.dataset.mode));
    });

    // Custom AI triggering with advanced animation & typewriter flow
    const initAiTriggers = () => {
        const titleBtn = document.getElementById('ssx-ai-title-btn');
        const genTitleBtn = document.getElementById('generate-ai-titles-btn');
        if (titleBtn && genTitleBtn && !titleBtn._ssxAiBound) {
            titleBtn._ssxAiBound = true;
            titleBtn.addEventListener('click', () => {
                // Show fast spinning loader in header action wrap
                const actionWrap = document.getElementById('ssx-title-action-wrap');
                if (actionWrap) {
                    actionWrap.innerHTML = `
                        <div class="ssx-ai-loading-status" id="ssx-title-loading-status" style="display: flex; align-items: center; gap: 6px;">
                            <span class="ssx-ai-fast-spin" aria-hidden="true"></span>
                            <span style="font-size: 11px; font-weight: 600; color: var(--x-primary); text-transform: uppercase; letter-spacing: 0.04em;">AI Writing...</span>
                        </div>
                    `;
                }

                // Show blinking cursor loading state inside title text
                const titleDisplay = document.getElementById('ai-generated-title');
                if (titleDisplay) {
                    titleDisplay.innerHTML = '';
                    titleDisplay.classList.add('typing-active');
                    titleDisplay.textContent = 'Generating titles...';
                }

                // Trigger actual legacy generation button click
                genTitleBtn.click();
            });
        }

        const descBtn = document.getElementById('ssx-ai-desc-btn');
        const genDescBtn = document.getElementById('generate-description-btn');
        if (descBtn && genDescBtn && !descBtn._ssxAiBound) {
            descBtn._ssxAiBound = true;
            descBtn.addEventListener('click', () => {
                // Show fast spinning loader in header action wrap
                const actionWrap = document.getElementById('ssx-desc-action-wrap');
                if (actionWrap) {
                    actionWrap.innerHTML = `
                        <div class="ssx-ai-loading-status" id="ssx-desc-loading-status" style="display: flex; align-items: center; gap: 6px;">
                            <span class="ssx-ai-fast-spin" aria-hidden="true"></span>
                            <span style="font-size: 11px; font-weight: 600; color: var(--x-primary); text-transform: uppercase; letter-spacing: 0.04em;">AI Writing...</span>
                        </div>
                    `;
                }

                // Show blinking cursor loading state inside description area
                const descPreview = document.getElementById('description-preview');
                if (descPreview) {
                    descPreview.innerHTML = `
                        <div class="description-placeholder typing-active">
                            <span>AI is researching product data...</span>
                        </div>
                    `;
                }

                // Trigger actual legacy description generation click
                genDescBtn.click();
            });
        }
    };
    initAiTriggers();

    // Extend window.UIHelper with custom typewriter & description streaming logic
    if (window.UIHelper) {
        // Intercept inline title rendering for typewriter & pop effects
        const originalRenderInlineTitles = window.UIHelper.renderInlineTitles;
        window.UIHelper.renderInlineTitles = function(titles) {
            let normalizedTitles = [];
            if (Array.isArray(titles)) {
                normalizedTitles = titles;
            } else if (titles && Array.isArray(titles.titles)) {
                normalizedTitles = titles.titles;
            } else if (titles && titles.data && Array.isArray(titles.data.titles)) {
                normalizedTitles = titles.data.titles;
            }

            if (!normalizedTitles || normalizedTitles.length === 0) {
                if (originalRenderInlineTitles) originalRenderInlineTitles(titles);
                return;
            }

            const bestTitleStr = typeof normalizedTitles[0] === 'object' ? normalizedTitles[0].title : normalizedTitles[0];

            // Save to storage immediately
            chrome.storage.local.set({
                selectedEbayTitle: bestTitleStr,
                savedTitles: normalizedTitles,
                generatedAt: Date.now()
            });

            // Populate static selection slots first (handled by original logic)
            if (originalRenderInlineTitles) {
                originalRenderInlineTitles(titles);
            }

            // Animate main title view with typing cursor and scaling pop effect
            const titleDisplay = document.getElementById('ai-generated-title');
            if (titleDisplay) {
                titleDisplay.innerHTML = '';
                titleDisplay.classList.add('typing-active');

                let i = 0;
                const typingSpeed = 25; // realistic typewriter speed
                const timer = setInterval(() => {
                    if (i < bestTitleStr.length) {
                        i++;
                        titleDisplay.textContent = bestTitleStr.slice(0, i);
                    } else {
                        clearInterval(timer);
                        titleDisplay.classList.remove('typing-active');
                        titleDisplay.classList.add('has-title');

                        // Clear loading status and restore button in header action wrap
                        const actionWrap = document.getElementById('ssx-title-action-wrap');
                        if (actionWrap) {
                            actionWrap.innerHTML = `
                                <button class="ssx-btn ssx-btn-ai" id="ssx-ai-title-btn" type="button">Regenerate</button>
                            `;
                            // Re-bind click event to the new button
                            setTimeout(() => initAiTriggers(), 50);
                        }

                        // Gentle pop transition on completion (scale 0.98 -> 1)
                        titleDisplay.style.transition = 'transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.3s ease';
                        titleDisplay.style.transform = 'scale(0.98)';
                        titleDisplay.style.opacity = '0.9';
                        requestAnimationFrame(() => {
                            titleDisplay.style.transform = 'scale(1)';
                            titleDisplay.style.opacity = '1';
                        });
                    }
                }, typingSpeed);
            }
        };

        // Instant render for AI descriptions — a per-character typewriter made long
        // descriptions take tens of seconds to appear. Render immediately and keep
        // only the completion polish (paragraph-flash highlight, button restore).
        window.UIHelper.streamDescription = function(fullHtml) {
            const descPreview = document.getElementById('description-preview');
            const copyBtn = document.getElementById('copy-description-btn');
            if (!descPreview) return;

            descPreview.classList.remove('typing-active');
            descPreview.innerHTML = (typeof _ssxSanitizeHtml === 'function') ? _ssxSanitizeHtml(fullHtml) : fullHtml;

            // Clear loading status and restore button in header action wrap
            const actionWrap = document.getElementById('ssx-desc-action-wrap');
            if (actionWrap) {
                actionWrap.innerHTML = `
                    <button class="ssx-btn ssx-btn-ai" id="ssx-ai-desc-btn" type="button">Regenerate description</button>
                `;
                // Re-bind click event to the new button
                setTimeout(() => initAiTriggers(), 50);
            }

            // Apply paragraph-flash highlights on completion
            Array.from(descPreview.children).forEach(child => {
                child.classList.add('paragraph-flash');
                setTimeout(() => {
                    child.classList.remove('paragraph-flash');
                }, 1500);
            });

            if (copyBtn) copyBtn.disabled = false;
        };
    }

    // Auto-edit toggle — shared top-level storage key with the side panel.
    const autoEditCb = document.getElementById('ssx-autoedit-toggle');
    if (autoEditCb && !autoEditCb._ssxBound) {
        autoEditCb._ssxBound = true;
        chrome.storage.local.get('autoEditEnabled', stored => { autoEditCb.checked = !!stored.autoEditEnabled; });
        autoEditCb.addEventListener('change', () => {
            chrome.storage.local.set({ autoEditEnabled: autoEditCb.checked });
        });
        chrome.storage.onChanged.addListener((changes, area) => {
            if (area === 'local' && changes.autoEditEnabled) {
                autoEditCb.checked = !!changes.autoEditEnabled.newValue;
            }
        });
    }

    ['ssx-upload-top', 'ssx-upload-bot'].forEach(id => {
        const uploadBtn = document.getElementById(id);
        if (uploadBtn && !uploadBtn._ssxBound) {
            uploadBtn._ssxBound = true;
            uploadBtn.addEventListener('click', _handleSidebarUpload);
        }
    });
    ['ssx-save-draft-top', 'ssx-save-draft-bot'].forEach(id => {
        const draftBtn = document.getElementById(id);
        if (draftBtn && !draftBtn._ssxBound) {
            draftBtn._ssxBound = true;
            draftBtn.addEventListener('click', () => {
                _saveExtEdits();
                if (window.UIHelper?.showToast) window.UIHelper.showToast('Draft saved', 'success');
            });
        }
    });
    ['ssx-preview-top', 'ssx-preview-bot'].forEach(id => {
        const previewBtn = document.getElementById(id);
        if (previewBtn && !previewBtn._ssxBound) {
            previewBtn._ssxBound = true;
            previewBtn.addEventListener('click', () => {
                const panelPreviewBtn = document.getElementById('scrape-preview-btn');
                if (panelPreviewBtn) panelPreviewBtn.click();
            });
        }
    });
    const cancelBtn = document.getElementById('ssx-cancel-btn');
    if (cancelBtn && !cancelBtn._ssxBound) {
        cancelBtn._ssxBound = true;
        cancelBtn.addEventListener('click', () => {
            const closeBtn = document.getElementById('panel-close-btn');
            if (closeBtn) closeBtn.click();
        });
    }
    const backBtn = document.getElementById('ssx-back-btn');
    if (backBtn && !backBtn._ssxBound) {
        backBtn._ssxBound = true;
        backBtn.addEventListener('click', () => {
            const closeBtn = document.getElementById('panel-close-btn');
            if (closeBtn) closeBtn.click();
        });
    }
    const copyIdBtn = document.getElementById('ssx-copy-asin');
    if (copyIdBtn && !copyIdBtn._ssxBound) {
        copyIdBtn._ssxBound = true;
        copyIdBtn.addEventListener('click', () => {
            if (productId) navigator.clipboard?.writeText(productId);
        });
    }
}

// ─── Title meter ──────────────────────────────────────────────────────────────
// Live character count + eBay title tips under the title. Also fixes the
// counter reading "0 / 80" until the first keystroke: it was only updated by
// an input listener, never when the title was first filled in.
function _ssxUpdateTitleMeter() {
    const titleEl = document.getElementById('ai-generated-title');
    const counter = document.getElementById('ai-title-counter');
    if (!titleEl || !counter || !window.SSTitleQuality) return;
    const text = ('value' in titleEl && titleEl.tagName !== 'DIV' ? titleEl.value : (titleEl.innerText || titleEl.textContent || '')).replace(/\s+/g, ' ').trim();
    const result = window.SSTitleQuality.check(text);
    counter.textContent = `${result.counter} characters`;
    counter.classList.remove('ssx-count-ok', 'ssx-count-warn', 'ssx-count-over');
    counter.classList.add(result.level === 'over' ? 'ssx-count-over' : result.level === 'warn' ? 'ssx-count-warn' : 'ssx-count-ok');
    counter.style.color = '';

    let tips = document.getElementById('ssx-title-tips');
    if (!tips) {
        tips = document.createElement('ul');
        tips.id = 'ssx-title-tips';
        tips.className = 'ssx-title-tips';
        tips.setAttribute('aria-live', 'polite');
        const mount = document.getElementById('ssx-title-mount') || titleEl.parentElement;
        if (mount) mount.appendChild(tips);
    }
    tips.textContent = '';
    result.tips.forEach(tip => {
        const item = document.createElement('li');
        if (tip.level === 'block') item.className = 'is-block';
        item.textContent = tip.message;
        tips.appendChild(item);
    });
}

function _ssxBindTitleMeter() {
    const titleEl = document.getElementById('ai-generated-title');
    if (!titleEl || titleEl._ssxMeterBound) { _ssxUpdateTitleMeter(); return; }
    titleEl._ssxMeterBound = true;
    titleEl.addEventListener('input', _ssxUpdateTitleMeter);
    try {
        // AI generation replaces the text without firing "input".
        new MutationObserver(_ssxUpdateTitleMeter).observe(titleEl, { childList: true, characterData: true, subtree: true });
    } catch (_) { /* observer unavailable — input listener still covers typing */ }
    _ssxUpdateTitleMeter();
}

// ─── Main entry: show extended editor from sidebar state ──────────────────────

// opts.force — render whenever currentProduct exists, regardless of panelSource.
// Used by the standalone panel.html tab (universal editor); the inline-injected
// path keeps the panelSource === 'sidebar' guard.
async function showSidebarExtended(opts = {}) {
    const stored = await chrome.storage.local.get(['currentProduct', 'panelSource']);
    if (!stored.currentProduct) return;
    if (opts.force !== true && stored.panelSource !== 'sidebar') return;
    const product = stored.currentProduct;

    const wrap = document.getElementById('ss-extended-editor');
    if (!wrap) { console.warn('[showSidebarExtended] #ss-extended-editor not in DOM'); return; }
    wrap.style.display = 'block';

    const shell = document.querySelector('.ss-panel-shell');
    if (shell) shell.classList.add('ssx-active');
    ['ss-header', 'snipe-main-container'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    });
    ['.ss-image-overview', '.ss-action-bar.bottom-action-toolbar'].forEach(sel => {
        const el = document.querySelector(sel);
        if (el) el.style.display = 'none';
    });

    const setField = (id, val) => { const el = document.getElementById(id); if (el && val != null) el.value = val; };
    setField('ext-title', product.title);
    setField('ext-price', product.finalPrice); // eBay final price — NOT supplier price (upload reads this as final)
    setField('ext-sku',   product.ebaySku);
    setField('ext-qty',   product.quantity || 1);

    const mainTitle = document.getElementById('ai-generated-title');
    if (mainTitle && product.title) { mainTitle.textContent = product.title; }
    _ssxBindTitleMeter();

    // Load and populate saved description
    const descDisplay = document.getElementById('description-preview');
    if (descDisplay) {
        chrome.storage.local.get([
            'selectedEbayDescription', 
            'generatedDescription', 
            'selectedDescriptionTimestamp'
        ], async (result) => {
            let draft = null;
            if (window.SSListingDraft) {
                try {
                    draft = await window.SSListingDraft.getDraft();
                } catch (e) {
                    console.warn('[showSidebarExtended] Failed to get draft:', e);
                }
            }
            
            const scannedAt = product.lastScannedAt || product.scrapedAt || 0;
            const storedDescFresh = !scannedAt || (result.selectedDescriptionTimestamp || 0) >= scannedAt;
            const aiDescription = storedDescFresh ? (result.selectedEbayDescription || result.generatedDescription || '') : '';
            const description = aiDescription || (draft && draft.description) || product.description || '';
            
            if (description) {
                // Rich-HTML preview of an untrusted (scraped/templated) description → sanitize (W5).
                descDisplay.innerHTML = _ssxSanitizeHtml(description);
                descDisplay.classList.remove('description-empty-state');
                
                const copyBtn = document.getElementById('copy-description-btn');
                if (copyBtn) {
                    copyBtn.disabled = false;
                    copyBtn.style.display = 'inline-flex';
                }
                
                const descCounter = document.querySelector('.ss-desc-counter');
                if (descCounter) {
                    const currentText = descDisplay.innerText || '';
                    descCounter.innerHTML = `${currentText.length} / 5000 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" style="width: 12px; height: 12px; color: #22c55e;"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
                }
            } else {
                if (!descDisplay.querySelector('.description-placeholder')) {
                    descDisplay.innerHTML = `
                        <div class="ss-desc-empty description-placeholder description-empty-state" contenteditable="false">
                          <svg class="ss-empty-icon" viewBox="0 0 24 24" fill="none" stroke="var(--ss-green)" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>
                          <h4 class="ss-empty-title">No description yet</h4>
                          <p class="ss-empty-subtitle">Select “Write description” to generate one.</p>
                        </div>
                    `;
                }
                const descCounter = document.querySelector('.ss-desc-counter');
                if (descCounter) {
                    descCounter.innerHTML = `0 / 5000 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" style="width: 12px; height: 12px; color: #22c55e;"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
                }
                const copyBtn = document.getElementById('copy-description-btn');
                if (copyBtn) {
                    copyBtn.disabled = true;
                    copyBtn.style.display = 'none';
                }
            }
        });
    }

    const variations = product.variations || [];
    const varWrap = document.getElementById('ext-variations-wrap');
    const varContainer = document.getElementById('ext-variations');
    if (variations.length > 0 && varWrap && varContainer) {
        varWrap.style.display = 'block';
        varContainer.innerHTML = '';
        variations.forEach(dim => {
            const dimEl = document.createElement('div');
            dimEl.style.cssText = 'margin-bottom:8px;';
            const hdr = document.createElement('div');
            hdr.style.cssText = 'font-size:11px;color:var(--ss-muted,#94a3b8);margin-bottom:4px;font-weight:600;';
            hdr.textContent = dim.label || '';
            dimEl.appendChild(hdr);
            const chips = document.createElement('div');
            chips.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;';
            (dim.values || []).forEach(val => {
                const chip = document.createElement('span');
                chip.textContent = val;
                const isSelected = product.selectedVariation &&
                    Object.values(product.selectedVariation).some(selected => String(selected).toLowerCase() === String(val).toLowerCase());
                chip.style.cssText = `padding:2px 10px;border-radius:12px;font-size:11px;border:1px solid ${isSelected ? 'var(--ss-green,#22c55e)' : 'var(--ss-border,#334155)'};background:var(--ss-bg,#0f172a);color:${isSelected ? 'var(--ss-green,#22c55e)' : 'var(--ss-muted,#94a3b8)'};`;
                chips.appendChild(chip);
            });
            dimEl.appendChild(chips);
            varContainer.appendChild(dimEl);
        });
    }

    const specs = product.specs || product.specifications || {};
    const specKeys = Object.keys(specs);
    const specWrap = document.getElementById('ext-specs-wrap');
    const specContainer = document.getElementById('ext-specs');
    if (specKeys.length > 0 && specWrap && specContainer) {
        specWrap.style.display = 'block';
        specContainer.innerHTML = '';

        const details = document.createElement('details');
        details.style.cssText = 'border:1px solid var(--ss-border,#334155);border-radius:6px;overflow:hidden;';

        const summary = document.createElement('summary');
        summary.style.cssText = 'padding:6px 10px;font-size:12px;font-weight:600;cursor:pointer;color:var(--ss-muted,#94a3b8);list-style:none;display:flex;align-items:center;gap:6px;user-select:none;';
        summary.innerHTML = `<span style="font-size:10px;transition:transform 0.2s;" class="ext-specs-arrow">▶</span> Item Specifics <span style="font-size:10px;opacity:0.6;">(${specKeys.length})</span>`;
        details.addEventListener('toggle', () => {
            const arrow = details.querySelector('.ext-specs-arrow');
            if (arrow) arrow.style.transform = details.open ? 'rotate(90deg)' : 'rotate(0deg)';
        });

        const body = document.createElement('div');
        body.style.cssText = 'padding:8px 10px;display:flex;flex-direction:column;gap:4px;';

        specKeys.forEach(key => {
            const row = document.createElement('div');
            row.style.cssText = 'display:flex;gap:8px;align-items:center;';
            const lbl = document.createElement('span');
            lbl.textContent = key;
            lbl.style.cssText = 'flex:0 0 130px;font-size:11px;color:var(--ss-muted,#94a3b8);';
            const inp = document.createElement('input');
            inp.type = 'text'; inp.value = specs[key] || '';
            inp.dataset.specKey = key;
            inp.style.cssText = 'flex:1;padding:4px 6px;border-radius:4px;border:1px solid var(--ss-border,#334155);background:var(--ss-bg,#0f172a);color:inherit;font-size:12px;';
            inp.addEventListener('input', _saveExtEdits);
            row.appendChild(lbl); row.appendChild(inp);
            body.appendChild(row);
        });

        details.appendChild(summary);
        details.appendChild(body);
        specContainer.appendChild(details);
    }

    ['ext-title','ext-price','ext-sku','ext-qty'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', _saveExtEdits);
    });
    const extTitle = document.getElementById('ext-title');
    if (extTitle && mainTitle) {
        extTitle.addEventListener('input', () => { mainTitle.textContent = extTitle.value; });
    }

    const origBtn = document.getElementById('opti-list-btn');
    if (origBtn) {
        const newBtn = origBtn.cloneNode(true);
        newBtn.textContent = 'Upload';
        origBtn.parentNode.replaceChild(newBtn, origBtn);
        newBtn.addEventListener('click', _handleSidebarUpload);
    }

    await _ssxRenderExtended(product);
}

// Explicit window exposure. Required: the bundler treeshakes side-effect-free
// modules out of the content-script bundles even with treeshake disabled —
// without these assignments the whole file is dropped and the injectors'
// showSidebarExtended() calls throw ReferenceError. Also lets panel.html
// (classic script context) and the injectors share one definition.
window.showSidebarExtended = showSidebarExtended;
window._ssxRenderExtended = _ssxRenderExtended;
window._saveExtEdits = _saveExtEdits;
window._handleSidebarUpload = _handleSidebarUpload;
window.ssxValidateUpload = ssxValidateUpload;
window._ssxUpdateTitleMeter = _ssxUpdateTitleMeter;
