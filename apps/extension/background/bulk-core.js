// bulk-core.js — the Bulk Lister's decisions, without any browser calls, so they can be
// tested alone. listing-runner.js does the work; the server keeps the queue.
// readingOf and checkPage also serve the Must Sell checker.

window.SSBulkCore = (() => {
  'use strict';

  /** What a seller typed always wins over what the supplier page says. */
  function applyOverrides(product, overrides) {
    if (!overrides || typeof overrides !== 'object') return product;
    const out = { ...product };
    const title = typeof overrides.title === 'string' ? overrides.title.trim() : '';
    if (title) {
      out.title = title;
      out.title_source = 'manual';
    }
    const sku = typeof overrides.sku === 'string' ? overrides.sku.trim() : '';
    if (sku) {
      out.ebaySku = sku;
      out.sku_source = 'manual';
    }
    const price = Number(overrides.price);
    // Variations keep the calculator's price for each one.
    if (price > 0 && !hasVariations(out)) {
      out.finalPrice = price;
      out.price_source = 'manual';
      delete out.ebayFinalPrice;
    }
    return out;
  }

  const hasVariations = (p) => !!p.hasVariants && Array.isArray(p.variants) && p.variants.length > 1;

  /** What the dashboard shows for a product. The photo stays on the supplier's site. */
  function summarizeProduct(product) {
    const p = product || {};
    const variants = (Array.isArray(p.variants) ? p.variants : []).filter((v) => v.inStock !== false && v.priceVerified !== false);
    // With variations: the lowest one, because the product itself shows the price of any of them.
    const lowest = (key) => (hasVariations(p) ? Math.min(...variants.map((v) => Number.parseFloat(v[key])).filter((n) => n > 0)) : Number.parseFloat(p[key]));
    const known = (n) => (Number.isFinite(n) && n > 0 ? n : null);
    return {
      title: p.title || null,
      image: (Array.isArray(p.images) && p.images.find((u) => typeof u === 'string' && u.startsWith('http'))) || p.mainImage || null,
      variationCount: variants.length || (p.hasVariants ? null : 1),
      supplierPrice: known(lowest('price')),
      ebayPrice: known(lowest('finalPrice')),
      sku: p.ebaySku || null,
    };
  }

  /** An error that already knows how the item ends. */
  function problem(code, message, { outcome = 'failed', pause = null } = {}) {
    const err = new Error(message);
    err.bulk = { outcome, code, message, pause };
    return err;
  }

  const SITE = { amazon: 'Amazon', walmart: 'Walmart', aliexpress: 'AliExpress' };
  const siteName = (supplier) => SITE[supplier] || 'the supplier';

  const windowClosed = () => problem('window_closed', 'The SellerSuit window was closed. Continue when you are ready.', { outcome: 'requeue', pause: 'window_closed' });

  /** Every number the supplier uses for this product and its variations. A listing is saved under one of them. */
  const supplierIds = (product) => [...new Set(
    [product.asin, product.parentAsin, product.sourceId, ...(product.variants || []).flatMap((v) => [v.asin, v.supplierVariantId, v.sourceId])]
      .filter(Boolean).map(String),
  )];

  /** True when the page shows another product than the one in the link. */
  function isWrongPage(product, item) {
    const want = String(item.supplierItemId || '').toUpperCase();
    const found = supplierIds(product).map((id) => id.toUpperCase());
    return !!want && found.length > 0 && !found.includes(want) && !String(product.url || '').toUpperCase().includes(want);
  }

  /** Throws when the page shows another product than the one in the link. */
  function checkPage(product, item) {
    if (isWrongPage(product, item)) {
      throw problem('wrong_page', `${siteName(item.supplier)} opened a different product than the one in your link. Check the link.`);
    }
  }

  /** A currency code, or '' for anything else. XXX: another sign than a dollar, so no code either. */
  const codeOf = (currency) => {
    const code = String(currency || '').toUpperCase();
    return /^[A-Z]{3}$/.test(code) && code !== 'XXX' ? code : '';
  };

  const notUsd = (site, saw) => problem('not_usd', `${saw} Set ${site} to US dollars and deliver to a US ZIP code first.`);

  /** Outside the US, amazon.com can send the browser to the shop of that country. Its prices and stock are not ours. */
  function checkShop(url, item) {
    const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
    const host = hostOf(url);
    if (hostOf(item.url) === 'amazon.com' && /^amazon\./.test(host) && host !== 'amazon.com') throw notUsd('Amazon', `Amazon opened ${host}, its shop for another country.`);
  }

  /** Throws when the site shows this browser another currency, also on a sold-out page: that stock is for another country too. */
  function checkSiteCurrency(product, supplier) {
    if (readingOf(product).currency === 'USD') return;
    const other = [product, ...(product.variants || [])].map((p) => codeOf(p.currency)).find((code) => code && code !== 'USD');
    if (other) throw notUsd(siteName(supplier), `${siteName(supplier)} showed the price in ${other}.`);
  }

  /** Throws when a price that would be used is not certainly in US dollars. */
  function checkCurrency(product, site) {
    const offers = hasVariations(product) ? product.variants.filter((v) => stockOf(v) !== 'out_of_stock' && v.priceVerified !== false) : [product];
    for (const p of offers) {
      // A reader without this field at all is one that only reads US pages.
      if (!(Number.parseFloat(p.price) > 0) || (p.currency === undefined && product.currency === undefined)) continue;
      const code = codeOf(p.currency || product.currency);
      if (code === 'USD') continue;
      throw code ? notUsd(site, `${site} showed the price in ${code}.`)
        : problem('not_usd', `${site} did not show the currency. Set it to US dollars, then try again.`);
    }
  }

  /** Marks the sold-out variations, so the uploader leaves them out, as the Must Sell card does. */
  function leaveOutSoldOut(product) {
    if (!hasVariations(product)) return product;
    const variants = product.variants.map((v) => (stockOf(v) === 'out_of_stock' ? { ...v, inStock: false } : v));
    const left = variants.filter((v) => v.inStock !== false && v.priceVerified !== false);
    if (left.length !== 1) return { ...product, variants };
    // A draft with one variation has no choice to show, so its details must say which one it is.
    const options = Object.entries(left[0].attrs || left[0].specs || {}).map(([name, value]) => [name, String(value?.productName ?? value)]);
    return { ...product, variants, specs: { ...(product.specs || product.specifications), ...Object.fromEntries(options) } };
  }

  /** Throws when this product must not be listed. Runs before eBay is contacted. */
  function checkProduct(product, item) {
    const site = siteName(item.supplier);
    checkPage(product, item);
    if (!product.title) throw problem('page_failed', `The product page on ${site} could not be read. Open the link to see if the product still exists.`);

    const variations = hasVariations(product) ? product.variants : null;
    if ((variations || [product]).every((p) => stockOf(p) === 'out_of_stock')) {
      throw problem('out_of_stock', `Out of stock on ${site}.`, { outcome: 'skipped' });
    }
    checkCurrency(product, site);
    if (!(product.images || []).some((u) => typeof u === 'string' && /^(https?:|data:image)/.test(u))) {
      throw problem('photos', `No product photo was found on ${site}.`);
    }
    if (!variations) {
      const cost = Number.parseFloat(product.price) || 0;
      const price = Number.parseFloat(product.finalPrice) || 0;
      if (!cost && !(price && item.priceConfirmed)) {
        throw problem('no_price', `No price was found on ${site}.`);
      }
      if (!price) throw problem('no_price', 'No eBay price could be worked out. Check your Supplier Pricing settings, or type a price.');
      if (price <= cost && !item.priceConfirmed) {
        throw problem('below_cost', `Your eBay price $${price.toFixed(2)} is not above the cost $${cost.toFixed(2)}.`);
      }
    }
  }

  /** 'in_stock', 'out_of_stock', or null when the page did not say. */
  function stockOf(p) {
    if (p.stockState !== undefined) return p.stockState;
    if (p.inStock === false || p.stockCount === 0) return 'out_of_stock';
    // AliExpress says it with a quantity of 0. The Amazon readers also give 0 to what they could not read.
    if (p.quantity === 0 && p.inStock !== true) return p.priceVerified === false ? null : 'out_of_stock';
    return 'in_stock';
  }

  /** What a page says about a product, as the Must Sell server wants it. Empty (null): the page did not say. */
  function readingOf(product) {
    const variations = hasVariations(product) ? product.variants : null;
    const all = variations || [product];
    const costOf = (p) => Number.parseFloat(p.price) || 0;
    // The variations the uploader would list, without the ones that are sold out.
    const offers = all.filter((p) => stockOf(p) !== 'out_of_stock' && p.priceVerified !== false && costOf(p) > 0);
    const costs = offers.map(costOf);
    const currencies = [...new Set(offers.map((p) => codeOf(p.currency || product.currency)))];
    const states = all.map(stockOf);
    const inStock = states.includes('in_stock');
    const soldOut = states.every((state) => state === 'out_of_stock');

    // The product's own number is about the variation on the screen, so variations need a number each.
    const counts = (variations ? offers : all).map((p) => p.stockCount);
    const counted = inStock && counts.length > 0 && counts.every((n) => Number.isInteger(n) && n > 0);

    return {
      title: product.title || null,
      images: (product.images || []).filter((u) => typeof u === 'string').map((u) => u.replace(/^(http:)?\/\//i, 'https://')).filter((u) => /^https:\/\//i.test(u)),
      supplierIds: supplierIds(product),
      priceMin: costs.length ? Math.min(...costs) : null,
      priceMax: costs.length ? Math.max(...costs) : null,
      currency: (currencies.length === 1 && currencies[0]) || null,
      condition: product.condition || null,
      shippingCost: product.shippingCost ?? null,
      stockState: inStock ? 'in_stock' : soldOut ? 'out_of_stock' : null,
      stockCount: counted ? counts.reduce((sum, n) => sum + n, 0) : null,
      rating: product.rating ?? null,
      reviewCount: product.reviewCount ?? null,
      variationCount: variations ? offers.length || variations.length : 1,
    };
  }

  // The uploader and the page readers report plain text. First match wins.
  const RULES = [
    [/^Bulk item stopped/i, () => ['interrupted', 'Stopped before eBay was contacted.', { outcome: 'requeue' }]],
    [/captcha|robot|are human/i, (s) => ['captcha', `${siteName(s)} asks you to confirm you are human. Open ${siteName(s)}, complete the check, then continue.`, { outcome: 'requeue', pause: 'captcha' }]],
    [/not logged into eBay|log ?in to eBay and try/i, () => ['ebay_signed_out', 'You are signed out of eBay. Sign in on eBay.com, then continue.', { outcome: 'requeue', pause: 'ebay_signed_out' }]],
    [/selling limit|exceed(ed)? .*(limit|number of items)/i, () => ['ebay_limit', 'eBay says you reached your selling limit. Ask eBay to raise it, or continue later.', { outcome: 'requeue', pause: 'ebay_limit' }]],
    [/limit reached|insufficient.credits|enough credits|subscription|trial expired/i, () => ['limit', 'Your plan has no listings or credits left.', { outcome: 'requeue', pause: 'limit' }]],
    [/VeRO risk/i, (_, m) => ['brand', `Protected brand: ${(m.match(/brand\(s\): (.+?)\. /) || [])[1] || 'see the title'}. Listing it can get your eBay account suspended.`, { outcome: 'skipped' }]],
    [/^Duplicate: you already listed/i, () => ['duplicate', 'You already have this product in your listings.', { outcome: 'skipped' }]],
    [/check could not run/i, () => ['check_failed', 'A safety check could not run, so nothing was listed. Try again in a few minutes.']],
    [/can only list items as New/i, () => ['not_new', 'This item is not new. SellerSuit only lists new items.', { outcome: 'skipped' }]],
    [/Failed to fetch|NetworkError|Load failed/i, () => ['connection', 'The connection was lost. Check your internet, then try again.']],
    [/^Cannot find buybox|product JSON not found|product parse failed|Not an AliExpress product page|product title not found|Could not repair JSON|No supplier adapter/i, (s) => ['page_failed', `${siteName(s)} did not show a product page for this link. Open it to see if the product still exists.`]],
    [/Could not read a price/i, (s) => ['no_price', `No price was found on ${siteName(s)}.`]],
    [/No (sellable|active) variations|Zero variations|low on quantity/i, () => ['out_of_stock', 'Every variation is out of stock or has no price.', { outcome: 'skipped' }]],
    [/(below|equal to) the (original )?Supplier Price/i, () => ['below_cost', 'The eBay price is not above the cost. Check your Supplier Pricing settings.']],
    [/Final Price is missing|no valid price|price is missing/i, () => ['no_price', 'No eBay price could be worked out. Check your Supplier Pricing settings, or type a price.']],
    [/image uploads to eBay failed/i, () => ['photos', 'eBay did not accept the product photos.']],
    [/No eBay categories/i, () => ['no_category', 'eBay did not suggest a category for this title. Try a clearer title.']],
    [/^eBay rejected (?:listing draft|variations): (.+)/i, (_, m) => ['ebay_refused', `eBay refused it: ${m.replace(/^eBay rejected [a-z ]+: /i, '').slice(0, 200)}`]],
    [/^Assertion failed|Duplicate variation combination/i, () => ['variations', 'The variations on the supplier page could not be matched to eBay.']],
  ];

  /** How an item ends after an error: { outcome, code, message, pause }. */
  function outcomeOf(error, supplier) {
    if (error && error.bulk) return error.bulk;
    const text = String((error && error.message) || error || '');
    for (const [pattern, answer] of RULES) {
      if (!pattern.test(text)) continue;
      const [code, message, extra] = answer(supplier, text);
      return { outcome: 'failed', pause: null, ...extra, code, message };
    }
    return { outcome: 'failed', code: 'unexpected', pause: null, message: `Something unexpected happened. Try again.${text ? ` (${text.slice(0, 160)})` : ''}` };
  }

  /** The result of a finished upload, as the server wants it. */
  function uploadOutcome(result, supplier) {
    const kept = { draftId: result.draftId || null, listingId: result.listingId || null };
    if (!result.success) return { ...outcomeOf(result, supplier), result: kept };
    // The draft is on eBay. If our own copy failed, say so instead of plain success.
    const saved = result.syncOk !== false;
    return {
      outcome: 'listed',
      code: saved ? null : 'not_saved',
      message: saved ? null : 'The draft is on eBay, but it is not in your SellerSuit listings yet. We keep trying to add it.',
      pause: null,
      result: kept,
    };
  }

  /** A page that will never show the product: the supplier's own check for robots. */
  const isBotPage = (url) => /\/errors\/validateCaptcha|walmart\.com\/blocked|\/_____tmd_____\/|\/punish/i.test(String(url || ''));

  return { applyOverrides, summarizeProduct, problem, windowClosed, isWrongPage, checkPage, checkShop, checkSiteCurrency, checkProduct, leaveOutSoldOut, readingOf, outcomeOf, uploadOutcome, isBotPage, siteName };
})();
