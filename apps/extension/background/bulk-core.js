// bulk-core.js — the Bulk Lister's decisions, without any browser calls, so they can be
// tested alone. listing-runner.js does the work; the server keeps the queue.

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
    const variants = Array.isArray(p.variants) ? p.variants : [];
    return {
      title: p.title || null,
      image: (Array.isArray(p.images) && p.images.find((u) => typeof u === 'string' && u.startsWith('http'))) || p.mainImage || null,
      variationCount: variants.length || (p.hasVariants ? null : 1),
      supplierPrice: Number.parseFloat(p.price) || null,
      ebayPrice: Number.parseFloat(p.finalPrice) || null,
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

  /** Throws when this product must not be listed. Runs before eBay is contacted. */
  function checkProduct(product, item) {
    const site = siteName(item.supplier);
    const want = String(item.supplierItemId || '').toUpperCase();
    const found = [product.asin, product.parentAsin, product.sourceId, ...(product.variants || []).flatMap((v) => [v.asin, v.supplierVariantId, v.sourceId])]
      .filter(Boolean).map((id) => String(id).toUpperCase());
    if (want && found.length && !found.includes(want) && !String(product.url || '').toUpperCase().includes(want)) {
      throw problem('wrong_page', `${site} opened a different product than the one in your link. Check the link.`);
    }
    if (!product.title) throw problem('page_failed', `The product page on ${site} could not be read. Open the link to see if the product still exists.`);

    const variations = hasVariations(product) ? product.variants : null;
    if (variations ? variations.every((v) => v.inStock === false) : product.inStock === false) {
      throw problem('out_of_stock', `Out of stock on ${site}.`, { outcome: 'skipped' });
    }
    const currency = String(product.currency || 'USD').toUpperCase();
    if (/^[A-Z]{3}$/.test(currency) && currency !== 'USD') {
      throw problem('not_usd', `${site} showed the price in ${currency}. Set ${site} to US dollars and a US delivery address, then try again.`);
    }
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

  return { applyOverrides, summarizeProduct, problem, checkProduct, outcomeOf, uploadOutcome, isBotPage, siteName };
})();
