/**
 * amazon-variant-scraper.js — isolated world content script.
 * Algorithm matches SuperDS amazon.ts getVariations() exactly.
 */
(function () {
  'use strict';

  // ─── JSON repair (matches SuperDS F + R functions) ────────────────────────────

  /** Escapes quotes that sit inside a string; a quote closes only before , ] } or a key's colon. */
  function _fixQuotes(raw) {
    let out = '', inStr = false, prevBackslash = false;
    for (let i = 0; i < raw.length; i++) {
      const char = raw[i];
      if (char === '\\') { out += char; prevBackslash = !prevBackslash; continue; }
      if (char === '"' && !prevBackslash) {
        if (!inStr) { inStr = true; out += char; }
        else {
          let j = i + 1;
          while (j < raw.length && /\s/.test(raw[j])) j++;
          const next = raw[j];
          let closes = next === undefined || next === ',' || next === ']' || next === '}';
          if (!closes && next === ':') {
            let afterColon = j + 1;
            while (afterColon < raw.length && /\s/.test(raw[afterColon])) afterColon++;
            const nextValueStart = raw[afterColon];
            closes = nextValueStart === '"' || nextValueStart === '{' || nextValueStart === '[' || nextValueStart === 't' || nextValueStart === 'f' ||
              nextValueStart === 'n' || nextValueStart === '-' || nextValueStart === undefined || (nextValueStart >= '0' && nextValueStart <= '9');
          }
          if (closes) { inStr = false; out += char; } else { out += '\\"'; }
        }
        prevBackslash = false; continue;
      }
      out += char; prevBackslash = false;
    }
    return out;
  }

  /** True when the quote at `pos` has an even number of backslashes before it. */
  function _isUnescaped(str, pos) {
    if (str[pos] !== '"') return false;
    let backslashes = 0, i = pos - 1;
    while (i >= 0 && str[i] === '\\') { backslashes++; i--; }
    return backslashes % 2 === 0;
  }

  /** Parses JSON; on failure escapes the quote before the reported position and tries again. */
  function _robustParse(raw, maxTries = 30) {
    let json = raw, lastPos = -1;
    for (let attempt = 0; attempt < maxTries; attempt++) {
      try { return JSON.parse(json); } catch (e) {
        const positionMatch = e.message && e.message.match(/position (\d+)/);
        if (!positionMatch) throw e;
        const pos = parseInt(positionMatch[1]);
        if (pos === lastPos) throw e;
        lastPos = pos;
        let quotePos = pos - 1;
        while (quotePos >= 0 && !_isUnescaped(json, quotePos)) quotePos--;
        if (quotePos < 0) throw e;
        json = json.substring(0, quotePos) + '\\"' + json.substring(quotePos + 1);
      }
    }
    throw new Error('Could not repair JSON');
  }

  /** Removes "key": value pairs whose value is not nested. */
  function _removeKey(json, key) {
    const pairPattern = new RegExp(`\\s*"${key}"\\s*:\\s*[^,}]+(?:,|\\s*)?`, 'g');
    return json.replace(pairPattern, '').replace(/,\s*}/g, '}').replace(/,\s*]/g, ']');
  }

  function _balanceBraces(json) {
    let open = 0, close = 0;
    for (const char of json) { if (char === '{') open++; if (char === '}') close++; }
    if (open > close) json += '}'.repeat(open - close);
    return json;
  }

  /** Full pre-parse cleanup — matches SuperDS normalization pipeline exactly. */
  function _prepareJson(raw) {
    let json = raw;
    json = json.replace(/\/\/\/\/\/[\s\S]*?\/\/\/\/\//g, '');
    json = json.replaceAll('"', "'").replaceAll("'", '"');
    json = json.replace(/,\s*\/\s*/g, ',');
    json = json.replace(/A\.\$\.(?:parseJSON|parse)\([\s\S]*?\)/g, '""');
    json = json.replaceAll('Date.now()', '0');
    json = json.replaceAll('Raw Data', '"Raw Data"');
    json = json.replace(/\r?\n/g, '');
    json = _removeKey(json, 'ajaxUrlParams');
    json = json.replace(/,\s*]/g, ']').replace(/,\s*}/g, '}');
    json = _removeKey(json, 'ajaxUrlParams'); // second pass after trailing comma cleanup
    json = _fixQuotes(json);
    json = json.trim();
    json = json.replace(/\/\/\/\/\/[\s\S]*?\/\/\/\/\//g, '');
    json = json.replace(/(['"])?([a-zA-Z0-9_]+)\1\s*:/g, '"$2":');
    json = json.replace(/"{2}https":\/\//g, '"https://');
    json = json.replace(/"{2}(\d{2})":(\d{2})"/g, '"$1:$2"');
    json = json.replace(/""([^"]+_[^"]+)"/g, '"$1');
    json = json.replace('"Your current selection "is": "', '""');
    json = json.replace(/\("([^"]+)":/g, '($1:');
    json = _balanceBraces(json);
    return json;
  }

  function _parseWindowJson(raw) {
    return _robustParse(_prepareJson(raw));
  }

  // ─── Window script data ────────────────────────────────────────────────────────

  /**
   * SuperDS getWindowScriptData() — finds 4 blocks:
   *  id 0 → jQuery.parseJSON sig "title"           → jqueryData  (has colorImages, visualDimensions)
   *  id 1 → dataToReturn sig "twister-js-init-dpx" → variationData
   *  id 2 → jQuery.parseJSON sig "ImageBlockBTF"   → btfData (secondary colorImages)
   *  id 3 → P.when ImageBlockATF                   → imageData (colorImages.initial hiRes)
   */
  function getWindowScriptData() {
    const PATTERNS = [
      { sig: 'title',                    re: /jQuery\.parseJSON\(\s*(['"])((?:\\.|(?!\1).)*?)\1\s*\)/ },
      { sig: 'twister-js-init-dpx-data', re: /dataToReturn\s*=\s*(\{[\s\S]*?\});/ },
      { sig: 'ImageBlockBTF',            re: /jQuery\.parseJSON\(\s*(['"])((?:\\.|(?!\1).)*?)\1\s*\)/ },
      { sig: 'ImageBlockATF',            re: /P\.when\('A'\)\.register\("ImageBlockATF",\s*function\(A\)\{\s*var data\s*=\s*(\{[\s\S]*?\});/ },
    ];

    const found = [null, null, null, null];

    document.querySelectorAll('script').forEach(script => {
      const txt = script.textContent;
      if (!txt) return;
      PATTERNS.forEach((pat, idx) => {
        if (found[idx]) return;
        if (pat.sig && !txt.includes(pat.sig)) return;
        const match = txt.match(pat.re);
        if (!match) return;
        // jQuery.parseJSON patterns capture in group 2; others in group 1
        const raw = match[2] !== undefined ? match[2] : match[1];
        if (!raw) return;
        try { found[idx] = _parseWindowJson(raw); } catch (_) {}
      });
    });

    const [jqueryData, variationData, btfData, imageData] = found;

    // variationData is needed for multi-variation; image blocks are optional.
    // Some Amazon page variants omit btfData/imageData — degrade gracefully.
    return { jqueryData: jqueryData || {}, variationData, imageData: imageData || {}, btfData: btfData || {} };
  }

  // ─── Async message helper (matches SuperDS async-message-DmoY4JtQ.js L()) ─────

  function waitForMessage(key, timeoutMs = 1500) {
    return new Promise((resolve, reject) => {
      const handler = event => {
        const message = event.data;
        if (message && message.for === key) {
          clearTimeout(timer);
          window.removeEventListener('message', handler);
          resolve(message.data);
        }
      };
      const timer = setTimeout(() => {
        window.removeEventListener('message', handler);
        reject(new Error('Timeout waiting for ' + key));
      }, timeoutMs);
      window.addEventListener('message', handler);
    });
  }

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  // ─── Buybox + quantity from DOM ────────────────────────────────────────────────

  function _cleanPriceText(str) {
    if (!str) return null;
    let decoded = str.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    decoded = decoded.replace(/&#x([0-9a-fA-F]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
                     .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)));
    const currencyRegex = /(A\$|C\$|R\$|\$|£|€|¥|₹)\s*(\d[\d.,\s]*\d|\d)|(\d[\d.,\s]*\d|\d)\s*(A\$|C\$|R\$|\$|£|€|¥|₹)/;
    const match = decoded.match(currencyRegex);
    if (match) {
      let rawNum = '';
      let sym = '$';
      if (match[2]) {
        rawNum = match[2].trim();
        sym = match[1];
      } else if (match[3]) {
        rawNum = match[3].trim();
        sym = match[4];
      }
      rawNum = rawNum.replace(/\s/g, '');
      let decimalSep = '.';
      const lastComma = rawNum.lastIndexOf(',');
      const lastDot = rawNum.lastIndexOf('.');
      if (lastComma !== -1 && lastDot !== -1) {
        decimalSep = lastComma > lastDot ? ',' : '.';
      } else if (lastComma !== -1) {
        if (rawNum.length - lastComma === 4) {
          decimalSep = '.';
        } else {
          decimalSep = ',';
        }
      } else if (lastDot !== -1) {
        if (rawNum.length - lastDot === 4) {
          decimalSep = ',';
        } else {
          decimalSep = '.';
        }
      }
      let priceStr = '';
      for (let i = 0; i < rawNum.length; i++) {
        const ch = rawNum[i];
        if (ch >= '0' && ch <= '9') {
          priceStr += ch;
        } else if (ch === decimalSep) {
          priceStr += '.';
        }
      }
      const price = parseFloat(priceStr);
      if (price > 0) {
        return { price, symbol: sym };
      }
    }
    return null;
  }

  // Strict per-ASIN lookup in the twister-plus price JSON — returns null unless
  // an entry explicitly matches, so callers can tell "this variant's price"
  // apart from "whatever the buybox currently shows".
  function twisterPlusEntryFor(asin) {
    try {
      const el = document.querySelector('.twister-plus-buying-options-price-data');
      if (!el || !el.textContent) return null;
      const offers = JSON.parse(el.textContent)?.desktop_buybox_group_1;
      if (!Array.isArray(offers)) return null;
      return offers.find(entry => entry && entry.asin && entry.asin.toUpperCase() === String(asin).toUpperCase()) || null;
    } catch (_) { return null; }
  }

  function getBuyboxFromDom(targetAsin) {
    const el = document.querySelector('.twister-plus-buying-options-price-data');
    if (el && el.textContent) {
      try {
        const priceData = JSON.parse(el.textContent);
        const offers = priceData && priceData.desktop_buybox_group_1;
        if (offers && offers.length > 0) {
          if (targetAsin) {
            const hit = offers.find(entry => entry && entry.asin && entry.asin.toUpperCase() === String(targetAsin).toUpperCase());
            if (hit) return hit;
          }
          return offers[0];
        }
      } catch (_) {}
    }
    const selectors = [
      '.priceToPay',
      '.apexPriceToPay',
      '#apex_price .a-price',        // 2025+ apex layout (no .priceToPay)
      '#apex_desktop .a-price',
      '#corePrice_feature_div .a-price',
      '#corePriceDisplay_desktop_feature_div .a-price',
      '#corePrice_desktop .a-price',
      '#price_inside_buybox',
      '#priceblock_ourprice',
      '#priceblock_dealprice',
      '#priceblock_saleprice',
      '#priceblock_businessprice',
      '#newBuyBoxPrice',
      '#sns-base-price',
      '#tp_price_block_total_price_ww .a-price',
      '.reinventPricePriceToPayMargin .a-price',
      '.a-price .a-offscreen'
    ];
    const priceEls = Array.from(document.querySelectorAll(selectors.join(', ')));
    for (const priceEl of priceEls) {
      const sym = (priceEl.querySelector?.('.a-price-symbol')?.textContent || '$').trim();
      const rawText = priceEl.querySelector?.('.a-offscreen')?.textContent || priceEl.textContent || '';
      const parsed = _cleanPriceText(rawText);
      if (parsed && parsed.price > 0) {
        return { priceAmount: parsed.price, currencySymbol: parsed.symbol || sym };
      }
      const whole = (priceEl.querySelector?.('.a-price-whole')?.textContent || '').replace(/[^\d]/g, '');
      const frac  = (priceEl.querySelector?.('.a-price-fraction')?.textContent || '00').trim().replace(/[^\d]/g, '').slice(0, 2);
      const price = parseFloat(`${whole || 0}.${frac || '00'}`);
      if (price > 0) return { priceAmount: price, currencySymbol: sym };
    }
    return null;
  }

  /** Largest quantity the page offers, used as the stock estimate; 1 when there is no picker. */
  function getQuantityFromDom() {
    const sel = document.querySelector('select[name="quantity"]');
    if (!sel) return 1;
    const opts = Array.from(sel.querySelectorAll('option'));
    if (!opts.length) return 1;
    return parseInt(opts[opts.length - 1].value) || 1;
  }

  /** Short fingerprint of the visible price, used to notice when it changes. */
  function buyboxSignature() {
    const buybox = getBuyboxFromDom();
    return buybox ? `${buybox.priceAmount}|${buybox.currencySymbol || ''}` : '';
  }

  // Amazon swaps the buybox via AJAX after a twister click — the hidden ASIN
  // input updates before the price nodes re-render. Wait until the buybox
  // reading is stable across consecutive polls (and, when the price actually
  // changes, differs from the pre-click signature) instead of a fixed sleep.
  async function waitForBuyboxSettle(prevSig, maxMs) {
    maxMs = maxMs || 1500;
    const priceRoot = document.querySelector(
      '#corePrice_feature_div, #corePriceDisplay_desktop_feature_div, #apex_desktop, #ppd'
    ) || document.body;
    let mutated = false;
    const priceObserver = new MutationObserver(() => { mutated = true; });
    try {
      priceObserver.observe(priceRoot, { subtree: true, childList: true, characterData: true });
    } catch (_) {}
    const start = Date.now();
    let last = buyboxSignature();
    let stable = 0;
    while (Date.now() - start < maxMs) {
      await sleep(75);
      const sig = buyboxSignature();
      if (sig === last && sig !== '') {
        stable++;
        if (stable >= 2 && (sig !== prevSig || mutated)) break;
        if (stable >= 5) break;
      } else {
        stable = 0;
        last = sig;
      }
    }
    priceObserver.disconnect();
  }

  // A bare "$" is ambiguous (amazon.ca / amazon.com.au print CAD / AUD with
  // it), so the storefront host decides. Mirrors amazon-scraper-v2.js.
  function currencyForHost(host) {
    const hostname = String(host || '').toLowerCase();
    if (/(^|\.)amazon\.ca$/.test(hostname)) return 'CAD';
    if (/(^|\.)amazon\.com\.au$/.test(hostname)) return 'AUD';
    if (/(^|\.)amazon\.co\.uk$/.test(hostname)) return 'GBP';
    if (/(^|\.)amazon\.de$/.test(hostname)) return 'EUR';
    return 'USD';
  }

  // Symbol OR already-resolved ISO code -> ISO code. Idempotent: callers
  // resolve at different layers, and re-resolving "GBP" used to yield "USD".
  function resolveCurrency(sym) {
    if (/^[A-Z]{3}$/.test(sym || '')) return sym;
    let host = '';
    try { host = location.hostname || location.host || ''; } catch (_) {}
    const hostCurrency = currencyForHost(host);
    if (!sym || sym === '$') return hostCurrency;
    return { '£': 'GBP', '€': 'EUR', '¥': 'JPY', 'A$': 'AUD', 'C$': 'CAD', '₹': 'INR', 'R$': 'BRL' }[sym] || hostCurrency;
  }

  // A variant is priced ONLY from a reading of its own price: the buybox once
  // the page has switched to it, or its own twister entry. Anything else is
  // price:null + priceVerified:false, which pricing and upload both exclude.
  // Never a placeholder, never the parent's price.
  function variantPrice({ matched, bb, hit }) {
    const own = matched ? bb : hit;
    if (own && own.priceAmount > 0) {
      return { price: own.priceAmount, currency: resolveCurrency(own.currencySymbol), priceVerified: true };
    }
    return { price: null, currency: resolveCurrency(''), priceVerified: false };
  }

  // Product-level price/currency/quantity: from a variant whose price was read.
  function baseFromVariants(variants) {
    const priced = (variants || []).filter(variant => variant && variant.priceVerified !== false && variant.price > 0);
    const selected = priced.find(variant => variant.quantity > 0) || priced[0];
    if (!selected) return { price: 0, currency: resolveCurrency(''), quantity: 0 };
    return { price: selected.price, currency: resolveCurrency(selected.currency), quantity: selected.quantity };
  }

  // ─── Stock check ───────────────────────────────────────────────────────────────

  function checkStock() {
    const el = document.querySelector('#availability');
    if (!el) return true;
    const txt = (el.querySelector('span') || el).innerText.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!txt) return true;
    return [
      /^in stock/, /^only \d+ left in stock/, /^available to ship/, /^usually ships within/,
      /^auf lager/, /^nur noch \d+ auf lager/, /^versandfertig in/,
      /^en stock/, /^solo quedan? \d+ en stock/,
      /^op voorraad/, /^nog maar \d+ op voorraad/,
      /^il ne reste plus que \d+/, /^disponibilit/,
    ].some(pattern => pattern.test(txt));
  }

  /** True only when the page itself says the item cannot be bought now. */
  function saysSoldOut() {
    const el = document.querySelector('#availability');
    return /(?:currently|temporarily) unavailable|out of stock|sold out|nicht verfügbar/i.test(el ? (el.querySelector('span') || el).innerText : '');
  }

  // ─── Text decode ───────────────────────────────────────────────────────────────

  function decodeText(str) {
    if (!str) return '';
    const ents = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&#39;': "'", '&nbsp;': ' ' };
    let out = str.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    out = out.replace(/&#x([0-9a-fA-F]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    out = out.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)));
    out = out.replace(/&(?:#(?:x[0-9a-fA-F]+|\d+)|[a-zA-Z]+);/gi, entity => ents[entity.toLowerCase()] ?? entity);
    return out;
  }

  function normalizeBrandText(text) {
    const brand = decodeText(String(text || ''))
      .replace(/\s+/g, ' ')
      .replace(/^Brand\s*:\s*/i, '')
      .replace(/^Visit\s+the\s+/i, '')
      .replace(/^Shop\s+the\s+/i, '')
      .replace(/\s+Store$/i, '')
      .trim();
    return /^(store|brand)$/i.test(brand) ? '' : brand;
  }

  // ─── getVariations — two-phase, matches SuperDS exactly ───────────────────────

  async function getVariations(windowData, minQty, allowLowQty) {
    const { variationData: twister, jqueryData: pageData } = windowData;
    minQty = minQty || 0;

    // ── Invert dimensionToAsinMap if needed ────────────────────────────────────
    if (twister && !twister.asinToDimensionIndexMap && twister.dimensionToAsinMap) {
      twister.asinToDimensionIndexMap = {};
      Object.keys(twister.dimensionToAsinMap).forEach(dimKey => {
        twister.asinToDimensionIndexMap[twister.dimensionToAsinMap[dimKey]] = dimKey.split('_').map(Number);
      });
    }

    // ── Single-variant (no variation data or only 1 ASIN) ─────────────────────
    if (!(twister && Object.keys(twister.asinToDimensionIndexMap || {}).length > 1)) {
      const buybox = getBuyboxFromDom();
      const qty = getQuantityFromDom() || 0;
      if (!buybox) throw new Error('Cannot find buybox');
      return [{
        attrs: {},
        price: buybox.priceAmount,
        priceVerified: true,
        currency: resolveCurrency(buybox.currencySymbol),
        quantity: qty,
        imgProp: undefined,
        img: undefined
      }];
    }

    const results = [];
    const dimLabels = twister.dimensions.map(dim => twister.variationDisplayLabels[dim] || dim);

    // ── Build option lists per variation container ─────────────────────────────
    // optionsByContainer[n] = ["#option-data-a-id", ..., liElement, ...]
    const varContainers = Array.from(document.querySelectorAll('div[id*="variation_"]'));
    const optionsByContainer = [];  // option list per dim index
    const dimKeyByContainer = {};  // inline-twister dim-key remapping: container index → dimension key

    varContainers.forEach((container, containerIdx) => {
      // Select options → ID selectors; then li elements
      const selectOpts = Array.from(container.querySelectorAll('option'))
        .filter(opt => !(opt.getAttribute('data-a-id') || '').includes('-1'))
        .map(opt => '#' + opt.getAttribute('data-a-id'));
      const liEls = Array.from(container.querySelectorAll('li'));
      optionsByContainer[containerIdx] = [...selectOpts, ...liEls];
    });

    // Fill missing containers from inline-twister-expander-content
    document.querySelectorAll('div[id*="inline-twister-expander-content"]').forEach((el, containerIdx) => {
      if (!optionsByContainer[containerIdx]) {
        optionsByContainer[containerIdx] = Array.from(el.querySelectorAll('li'));
        const suffix = el.id.replace('inline-twister-expander-content-', '');
        if (suffix) dimKeyByContainer[containerIdx] = suffix;
      }
    });

    // Save original ASIN to restore later
    const originalAsin = document.querySelector('input#asin, input#ASIN')?.value ||
      window.location.pathname.match(/\/(?:dp|gp\/aw\/d)\/([A-Z0-9]{10})/)?.[1] || '';

    /** Clicks the option for each dimension so the page switches to this ASIN. */
    async function selectVariant(asin) {
      const dimIndices = twister.asinToDimensionIndexMap[asin];
      if (!dimIndices) return;
      for (let containerIdx = 0; containerIdx < dimIndices.length; containerIdx++) {
        try {
          const remappedDimKey = dimKeyByContainer[containerIdx];
          const remappedDimIdx = remappedDimKey ? twister.dimensions.findIndex(dim => dim === remappedDimKey) : -1;
          if (remappedDimIdx < 0 && optionsByContainer[containerIdx] === undefined) continue;
          const optIdx = dimIndices[remappedDimIdx >= 0 ? remappedDimIdx : containerIdx];
          const optionsForDim = optionsByContainer[containerIdx];
          if (!optionsForDim) continue;
          const optEntry = optionsForDim[optIdx];
          if (!optEntry) continue;
          const container = varContainers[containerIdx];

          if (typeof optEntry === 'string') {
            const hasDropdown = container && container.querySelectorAll('option').length > 0;
            if (hasDropdown) {
              let optEl = document.querySelector(optEntry);
              let dropTries = 0;
              while (!optEl && dropTries++ < 40) {
                const dropBtn = container && container.querySelector('span[data-action="a-dropdown-button"]');
                if (dropBtn) dropBtn.click();
                await sleep(50);
                optEl = document.querySelector(optEntry);
              }
              if (optEl) optEl.click();
            }
          } else {
            const el = optEntry;
            const btn = el.querySelector('button');
            if (btn) btn.click();
            else {
              const inp = el.querySelector('input');
              if (inp) inp.click();
              else el.querySelector('a')?.click();
            }
          }
          await sleep(50);
        } catch (_) {}
      }
    }

    const colorImages = pageData.colorImages || {};
    const dims = twister.dimensions;
    const visualDimIndices = (pageData.visualDimensions || [])
      .map(visualDim => dims.findIndex(dim => dim === visualDim))
      .filter(dimIdx => dimIdx >= 0);

    // Inline-twister pages have NO div[id*="variation_"] containers and their
    // swatch clicks NAVIGATE to the sibling's /dp/ page, which would destroy
    // this content script mid-scan — never click there.
    const canClick = varContainers.length > 0;
    if (!canClick) console.log('[SS Scraper] inline twister page — skipping variant clicks (navigation risk)');

    for (const asin in twister.dimensionValuesDisplayData) {
      try {
        let priced = variantPrice({ matched: false, hit: null });
        let quantity = 0;
        let soldOut = false;

        try {
          const alreadySelected =
            (document.querySelector('input#ASIN, input#asin')?.value || '').toUpperCase() === asin.toUpperCase();
          const prevSig = buyboxSignature();
          if (!alreadySelected && canClick) await selectVariant(asin);
          let matched = alreadySelected;
          let retries = 0;
          while (!matched && canClick && retries++ < 10) {
            const currentAsin = document.querySelector('input#ASIN, input#asin')?.value;
            if (currentAsin && currentAsin.toUpperCase() === asin.toUpperCase()) {
              matched = true;
              break;
            }
            await sleep(100);
          }

          const isAvailable = checkStock();
          if (matched) {
            if (!alreadySelected) await waitForBuyboxSettle(prevSig);
            priced = variantPrice({ matched: true, bb: getBuyboxFromDom(asin) });
            quantity = isAvailable ? (getQuantityFromDom() || 1) : 0;
            soldOut = saysSoldOut();
          } else {
            // Page never switched to this ASIN — the visible buybox belongs to
            // a DIFFERENT variant. Trust only an explicit per-ASIN twister-plus
            // entry; otherwise the variant stays unpriced (priceVerified:false).
            console.warn(`[SS Scraper] ASIN never selected: ${asin} — using per-ASIN data or leaving unpriced`);
            priced = variantPrice({ matched: false, hit: twisterPlusEntryFor(asin) });
            quantity = !isAvailable ? 0 : (priced.priceVerified ? (getQuantityFromDom() || 1) : 1);
          }
        } catch (_) {}
        const { price, currency, priceVerified } = priced;

        // Build attrs: { "Color": { productName: "Red" }, "Size": { productName: "Large" } }
        const displayData = twister.dimensionValuesDisplayData[asin];
        const attrs = {};
        if (Array.isArray(displayData)) {
          displayData.forEach((val, dimIdx) => {
            if (dimLabels[dimIdx]) attrs[dimLabels[dimIdx]] = { productName: val };
          });
        }

        // Build color key for image lookup — same as SuperDS
        let colorKey = '';
        visualDimIndices.forEach(dimIdx => {
          const label = dimLabels[dimIdx];
          const attrVal = label && attrs[label];
          if (attrVal) colorKey += attrVal.productName + ' ';
        });
        colorKey = colorKey.trimEnd().replaceAll('/', '\\/');

        let img, imgProp;
        // Case-insensitive colorImages lookup — Amazon keys vary in casing (e.g. "BLACK" vs "Black")
        const colorImagesLower = Object.fromEntries(
          Object.entries(colorImages).map(([color, colorSet]) => [color.toLowerCase(), colorSet])
        );
        const ciKey = colorImagesLower[colorKey.toLowerCase()]
          ? colorKey.toLowerCase()
          : Object.keys(colorImagesLower).find(color =>
              color.startsWith(colorKey.split(' ')[0].toLowerCase()) ||
              colorKey.toLowerCase().startsWith(color.split(' ')[0])
            );
        if (ciKey && colorImagesLower[ciKey]) {
          const firstImage = colorImagesLower[ciKey][0];
          img = firstImage && (firstImage.hiRes || firstImage.large || firstImage.thumb || null);
          imgProp = dimLabels[visualDimIndices[visualDimIndices.length - 1]];
        }

        if (!img) console.warn('[SS Scraper] No img for ASIN', asin, 'colorKey:', colorKey, 'available keys:', Object.keys(colorImages).slice(0, 5));
        results.push({
          attrs, price, priceVerified, currency, quantity, img, imgProp, supplierVariantId: asin,
          // A quantity of 0 is not what the page says, unless it said so.
          ...(quantity ? {} : { stockState: soldOut ? 'out_of_stock' : null }),
        });
      } catch (asinErr) {
        console.warn('[SS Scraper] Skipped ASIN', asin, ':', asinErr.message);
      }
    }

    // Click back to the original ASIN to restore selection
    if (originalAsin && canClick) {
      try {
        await selectVariant(originalAsin);
      } catch (_) {}
    }

    // Filter by minQty (SuperDS: only include variants where quantity >= minQty)
    const qualified = results.filter(variant => (variant.quantity || 0) >= minQty);
    if (qualified.length === 0) {
      if (results.length > 0) {
        if (allowLowQty) return results;
        throw new Error('This product is low on quantity');
      }
      throw new Error('Zero variations found');
    }
    return qualified;
  }

  // ─── Images ───────────────────────────────────────────────────────────────────

  function getImages(windowData) {
    const { imageData, jqueryData: pageData } = windowData;
    const seen = new Set();
    const images = [];

    function push(url) { if (url && !seen.has(url)) { seen.add(url); images.push(url); } }

    // Primary: imageData.colorImages.initial hiRes
    const colorImages = imageData && imageData.colorImages;
    if (colorImages && Array.isArray(colorImages.initial)) {
      colorImages.initial.filter(img => img.hiRes).forEach(img => push(img.hiRes));
    }

    // Secondary: jqueryData.colorImages per-color first entry
    if (pageData && pageData.colorImages) {
      Object.keys(pageData.colorImages).forEach(key => {
        const arr = pageData.colorImages[key];
        if (Array.isArray(arr) && arr[0] && arr[0].hiRes) push(arr[0].hiRes);
      });
    }

    // Fallback: DOM
    if (images.length === 0) {
      document.querySelectorAll('#altImages li img, #imageBlock img').forEach(img => {
        let src = img.getAttribute('data-old-hires') || img.src || '';
        if (!src || src.includes('transparent-pixel') || src.includes('base64')) return;
        push(src.replace(/\._[A-Z0-9,_]+_\./g, '.'));
      });
      const landing = document.querySelector('#landingImage, #imgBlkFront');
      if (landing) {
        const src = landing.getAttribute('data-old-hires') || landing.src || '';
        if (src && !seen.has(src)) images.unshift(src);
      }
    }

    return images;
  }

  // ─── Images (single-mode) ─────────────────────────────────────────────────────
  // Uses ONLY imageData.colorImages.initial (ATF block = currently displayed variant).
  // Never reads jqueryData.colorImages — that contains all color variants.

  function getImagesSingle(windowData) {
    const { imageData } = windowData;
    const seen = new Set();
    const images = [];

    function push(url) { if (url && !seen.has(url)) { seen.add(url); images.push(url); } }

    // ATF block only — this is the current selected variant's image set
    const colorImages = imageData && imageData.colorImages;
    if (colorImages && Array.isArray(colorImages.initial)) {
      colorImages.initial.filter(img => img.hiRes).forEach(img => push(img.hiRes));
      // Also collect large/thumb fallbacks for initial set
      if (images.length === 0) {
        colorImages.initial.forEach(img => push(img.large || img.thumb || null));
      }
    }

    // DOM fallback (current page images only — already reflects selected variant)
    if (images.length === 0) {
      document.querySelectorAll('#altImages li img, #imageBlock img').forEach(img => {
        let src = img.getAttribute('data-old-hires') || img.src || '';
        if (!src || src.includes('transparent-pixel') || src.includes('base64')) return;
        push(src.replace(/\._[A-Z0-9,_]+_\./g, '.'));
      });
      const landing = document.querySelector('#landingImage, #imgBlkFront');
      if (landing) {
        const src = landing.getAttribute('data-old-hires') || landing.src || '';
        if (src && !seen.has(src)) images.unshift(src);
      }
    }

    return images;
  }

  // ─── Single-product scrape (no multi-ASIN loop) ───────────────────────────────
  // Scrapes only the currently selected variant. Images = ATF block (current selection).

  async function scrapeSingleProduct() {
    if (
      document.querySelector('form[action*="validateCaptcha"]') ||
      (document.body && document.body.innerText.includes('Type the characters you see in this image'))
    ) throw new Error('Amazon CAPTCHA detected — please solve it and try again');

    const windowData = getWindowScriptData();
    const { variationData, jqueryData } = windowData;

    const currentAsin = document.querySelector('input#ASIN, input#asin')?.value ||
      window.location.pathname.match(/\/(?:dp|gp\/aw\/d)\/([A-Z0-9]{10})/)?.[1] || '';

    const parentAsin = (variationData && (variationData.parentAsin || currentAsin)) ||
      (jqueryData && jqueryData.parentAsin) || currentAsin;

    const titleRaw = (jqueryData && jqueryData.title) ||
      (variationData && variationData.title) ||
      document.querySelector('#productTitle')?.textContent.trim() || '';
    const title = decodeText(titleRaw.trim());

    const brandEl = document.querySelector('#bylineInfo');
    const brand = brandEl ? normalizeBrandText(brandEl.textContent) : '';

    const bulletPoints = Array.from(
      document.querySelectorAll('#feature-bullets li span.a-list-item')
    ).map(el => el.textContent.trim()).filter(t => t.length > 5);

    const descEl = document.querySelector('#productDescription');
    const description = descEl ? descEl.textContent.trim().replace(/\s+/g, ' ') : '';

    const category = Array.from(
      document.querySelectorAll('#wayfinding-breadcrumbs_container li a, .a-breadcrumb a')
    ).map(el => el.textContent.trim()).filter(Boolean).join(' > ');

    // ── Images: ATF block only ─────────────────────────────────────────────────
    const images = getImagesSingle(windowData);

    // ── Attributes for current ASIN ────────────────────────────────────────────
    let attrs = {};
    if (variationData && variationData.asinToDimensionIndexMap && currentAsin) {
      const dimIndices = variationData.asinToDimensionIndexMap[currentAsin];
      if (dimIndices) {
        variationData.dimensions.forEach((dim, i) => {
          const idx = dimIndices[i];
          const label = variationData.variationDisplayLabels[dim] || dim;
          const valMap = variationData.variationValues && variationData.variationValues[dim];
          const valArr = variationData.dimensionValuesData && variationData.dimensionValuesData[dim];
          let raw = valArr ? valArr[idx] : (valMap ? Object.keys(valMap)[idx] : null);
          if (raw) attrs[label] = { productName: decodeText(String(raw)) };
        });
      }
    }
    // Fallback: read DOM swatch selection
    if (Object.keys(attrs).length === 0) {
      const selColor = document.querySelector('#variation_color_name .selection, #variation_color_name .a-color-base')?.textContent?.trim();
      const selSize  = document.querySelector('#variation_size_name .selection, #variation_size_name .a-color-base')?.textContent?.trim();
      if (selColor) attrs['Color'] = { productName: selColor };
      if (selSize)  attrs['Size']  = { productName: selSize };
    }

    // ── Price ──────────────────────────────────────────────────────────────────
    const buybox = getBuyboxFromDom();
    const price    = buybox ? buybox.priceAmount    : 0;
    const currency = buybox ? resolveCurrency(buybox.currencySymbol || '$') : 'USD';
    const quantity = getQuantityFromDom() || 0;
    const inStock  = checkStock();

    const specs = {};
    document.querySelectorAll(
      '#productOverview_feature_div tr, #productDetails_expanderTables_depthLeftSections tr, #productDetails_techSpec_section_1 tr'
    ).forEach(row => {
      const key = row.querySelector('th, .a-col-left')?.textContent.trim();
      const val = row.querySelector('td, .a-col-right')?.textContent.trim();
      if (key && val && !['Customer Reviews', 'Best Sellers Rank'].includes(key)) specs[key] = val;
    });

    const selectedVariant = { attrs, price, currency, quantity, img: images[0] || null, imgProp: undefined, supplierVariantId: currentAsin };

    // ── Guard logs ─────────────────────────────────────────────────────────────
    console.log('[SS Single] mode: single');
    console.log('[SS Single] currentAsin:', currentAsin);
    console.log('[SS Single] attrs:', attrs);
    console.log('[SS Single] imageCount:', images.length);
    console.log('[SS Single] images[0]:', images[0] || null);

    return {
      asin: currentAsin,
      parentAsin,
      title,
      brand,
      price,
      currency,
      quantity,
      marketplace: 'amazon',
      url: window.location.href,
      images,
      bulletPoints,
      description,
      category,
      specs,
      inStock,
      variants: [selectedVariant],
      hasVariants: false,
      isSingleMode: true,
      scrapedAt: Date.now()
    };
  }

  // ─── Main scrape ───────────────────────────────────────────────────────────────

  async function scrapeProductWithVariants(options) {
    options = options || {};
    const minQty = options.minQty || 0;
    const allowLowQty = options.allowLowQty || false;

    if (
      document.querySelector('form[action*="validateCaptcha"]') ||
      (document.body && document.body.innerText.includes('Type the characters you see in this image'))
    ) throw new Error('Amazon CAPTCHA detected — please solve it and try again');

    const windowData = getWindowScriptData();
    const { variationData, jqueryData } = windowData;

    const asin = document.querySelector('input#asin')?.value ||
      window.location.pathname.match(/\/(?:dp|gp\/aw\/d)\/([A-Z0-9]{10})/)?.[1] || '';

    const parentAsin = (variationData && (variationData.parentAsin || asin)) ||
      (jqueryData && jqueryData.parentAsin) || asin;

    const titleRaw = (jqueryData && jqueryData.title) ||
      (variationData && variationData.title) ||
      document.querySelector('#productTitle')?.textContent.trim() || '';
    const title = decodeText(titleRaw.trim());

    const brandEl = document.querySelector('#bylineInfo');
    const brand = brandEl ? normalizeBrandText(brandEl.textContent) : '';

    const bulletPoints = Array.from(
      document.querySelectorAll('#feature-bullets li span.a-list-item')
    ).map(el => el.textContent.trim()).filter(t => t.length > 5);

    const descEl = document.querySelector('#productDescription');
    const description = descEl ? descEl.textContent.trim().replace(/\s+/g, ' ') : '';

    const category = Array.from(
      document.querySelectorAll('#wayfinding-breadcrumbs_container li a, .a-breadcrumb a')
    ).map(el => el.textContent.trim()).filter(Boolean).join(' > ');

    const images = getImages(windowData);
    const inStock = checkStock();

    const specs = {};
    document.querySelectorAll(
      '#productOverview_feature_div tr, #productDetails_expanderTables_depthLeftSections tr, #productDetails_techSpec_section_1 tr'
    ).forEach(row => {
      const key = row.querySelector('th, .a-col-left')?.textContent.trim();
      const val = row.querySelector('td, .a-col-right')?.textContent.trim();
      if (key && val && !['Customer Reviews', 'Best Sellers Rank'].includes(key)) specs[key] = val;
    });

    const variants = await getVariations(windowData, minQty, allowLowQty);

    // Base price from a variant whose own price was actually read
    const base = baseFromVariants(variants);
    const basePrice    = base.price;
    const baseCurrency = base.currency;
    const baseQty      = base.quantity;

    return {
      asin,
      parentAsin,
      title,
      brand,
      price: basePrice,
      currency: baseCurrency,
      quantity: baseQty,
      marketplace: 'amazon',
      url: window.location.href,
      images,
      bulletPoints,
      description,
      category,
      specs,
      inStock,
      variants,
      hasVariants: variants.length > 1,
      scrapedAt: Date.now()
    };
  }

  window.SsAmazonVariantScraper = { scrapeProductWithVariants, scrapeSingleProduct };

  // Test-only surface — exposes the pure JSON-repair pipeline (no DOM) so the
  // brittle SuperDS-ported parsing can be regression-locked by node:test. These
  // are the same function references used by the scraper; nothing is altered.
  window.SsAmazonVariantScraper._internals = {
    _fixQuotes, _robustParse, _removeKey, _balanceBraces, _prepareJson, _parseWindowJson, _cleanPriceText, normalizeBrandText,
    _resolveCurrency: resolveCurrency, _variantPrice: variantPrice, _baseFromVariants: baseFromVariants,
  };
})();
