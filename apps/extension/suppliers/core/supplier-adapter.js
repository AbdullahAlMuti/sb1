// supplier-adapter.js — base contract every supplier (Amazon, Walmart, AliExpress,
// Temu, ...) must satisfy. Suppliers are DATA PROVIDERS only: they scrape + normalize
// into the universal product shape consumed by listing-draft / pricing / sku / eBay
// upload. No marketplace or UI logic belongs here.
//
// A supplier adapter is a plain object implementing:
//   supplierId: string                      — 'amazon', 'walmart', 'aliexpress', ...
//   matchUrl(url): boolean                  — does this adapter own the page?
//   scrapeProduct(opts): Promise<raw>       — single-item scrape (DOM)
//   scrapeVariants(opts): Promise<raw>      — variation scrape (DOM)
//   normalize(raw): NormalizedProduct       — raw scraper output → universal shape
//   validate(product): { valid, errors[] }  — completeness check
//
// NormalizedProduct (universal — the ONLY shape downstream code sees):
//   { sourceId, supplier, title, price, currency, images[], variants[],
//     hasVariants, specs, description, url, ...passthrough }

window.SSSupplierAdapter = (() => {
  'use strict';

  // Required keys a normalized product must carry for the universal pipeline.
  const REQUIRED_FIELDS = ['sourceId', 'supplier', 'title'];

  /**
   * Validate a normalized product has the minimum fields the universal pipeline
   * (productToDraft → adaptProduct) needs. Does NOT validate marketplace rules —
   * that is the MarketplaceAdapter's job.
   * @param {object} product normalized product
   * @returns {{ valid: boolean, errors: string[] }}
   */
  function validate(product) {
    const errors = [];
    if (!product || typeof product !== 'object') {
      return { valid: false, errors: ['product is not an object'] };
    }
    for (const key of REQUIRED_FIELDS) {
      const v = product[key];
      if (v === undefined || v === null || v === '') errors.push(`missing ${key}`);
    }
    if (!Array.isArray(product.images)) errors.push('images must be an array');
    if (!Array.isArray(product.variants)) errors.push('variants must be an array');
    return { valid: errors.length === 0, errors };
  }

  /**
   * Assert an object looks like a supplier adapter. Throws on contract violation —
   * called by the registry at register() time so a broken adapter fails loud.
   * @param {object} adapter
   */
  function assertContract(adapter) {
    if (!adapter || typeof adapter !== 'object') throw new Error('adapter must be an object');
    if (!adapter.supplierId || typeof adapter.supplierId !== 'string') {
      throw new Error('adapter.supplierId must be a non-empty string');
    }
    for (const fn of ['matchUrl', 'normalize']) {
      if (typeof adapter[fn] !== 'function') throw new Error(`adapter.${fn} must be a function`);
    }
    return true;
  }

  // Words for goods that are not new. "Used", "restored" and "renewed" are ordinary words too,
  // so a title must use them as a label, or name goods that are sold that way.
  const REFURBISHED = 'refurbished|reconditioned|recertified';
  const RESTORED = 'restored|renewed';
  const PRE_OWNED = 'pre[ -]?owned';
  const SECOND_HAND = 'second[ -]?hand';
  const OPEN_BOX = 'open[ -]box';
  // "not refurbished", "never been used", "never used or refurbished", "for used cars", "can be used", "widely used".
  const NOT_BEFORE =
    '(?<!\\b(?:(?:not|never)(?: been)?|non?|for|be|widely|commonly|most|often|easily)[\\s-]+(?:an?\\s+|\\w+\\s+n?or\\s+)?)';
  // "refurbished-look lamp", "restored vintage style", "refurbished label stickers", but not a label printer.
  const NOT_AFTER = '(?!(?:[\\s-]+\\w+)?[\\s-]+(?:look|looking|style|stickers?|labels?(?!\\s+(?:printers?|makers?)))\\b)';
  const NOT_CARS = '(?!\\s+(?:cars?|vehicles?)\\b)';
  // "used by professionals", "used outdoors", "used oil drain", "used book sale", "used razor blade case".
  const NOT_AFTER_USED =
    '(?!\\s+(?:by|for|in|on|to|as|with|outdoors|indoors|vertically|horizontally|(?:(?:cooking|motor|engine|frying|fryer|gear)\\s+)?(?:oil|grease)|books?|coffee\\s+(?:grounds?|grinds|filters?|pods?|capsules?)|syringes?|needles?|batter(?:y|ies)|clothes|clothing|tires?|razors?|blades?)\\b)';
  // "tool kit for iPhone refurbished screens" is about other goods.
  const NOT_FOR_PARTS = '(?:(?<!\\bfor\\s+(?:[\\w-]+\\s+){1,3}\\S+)|(?!\\s+(?:screens|parts|displays|phones|devices|items|goods|electronics)\\b))';

  const word = (list, after = '') => `${NOT_BEFORE}\\b(?:${list})\\b${NOT_AFTER}${after}`;
  const used = word('used', NOT_CARS + NOT_AFTER_USED);
  const preOwned = word(PRE_OWNED, NOT_CARS + NOT_FOR_PARTS);
  const refurbished = word(REFURBISHED, NOT_FOR_PARTS);
  const nearlyNew = word('[5-9]\\d% new');
  const QUALITY = 'very|good|great|excellent|fair|mint|perfect|acceptable|working';
  const usedCondition = `${NOT_BEFORE}\\bused\\s+(?:in\\s+)?(?:(?:${QUALITY})\\s+)*condition\\b`;

  // Not "makes earbuds look like new".
  const likeNew = `(?<!\\b(?:looks?|makes?|keeps?|restores?|cleans?|cleaner)\\b.*)${word('like new')}`;

  const START = '^\\W*(?:certified\\s+)?';
  const END = `(?:\\s+(?:premium|like|new|grade|condition|[abc]\\+?|${QUALITY}))*\\W*$`;
  /** In brackets, between dashes, or behind a dash or comma at the end. */
  const label = (words) =>
    `[([]\\s*(?:certified\\s+)?(?:${words})|[-–—|,:]\\s+(?:${words})${END}|[-–—|]\\s+(?:${words})\\s*[-–—|]\\s`;
  const any = (...patterns) => new RegExp(patterns.join('|'), 'i');

  // Goods that are often sold used or refurbished.
  const GOODS = '(?:apple|iphone|ipad|ipod|airpods|macbook|imac|samsung|galaxy|google pixel|motorola|xiaomi|huawei|oneplus|dell|hp|lenovo|thinkpad|elitebook|asus|acer|microsoft|sony|canon|nikon|gopro|bose|beats|jbl|nintendo|playstation|ps[2-5]|xbox|garmin|fitbit|dyson|shark|bissell|irobot|roomba|kitchenaid|ninja|keurig|vitamix|cuisinart|dewalt|makita|milwaukee|ryobi|(?:smart|cell)?phones?|laptop|notebook|chromebook|tablet|computer|desktop|monitor|printer|console|camera|lens|headphones|earbuds|speaker|vacuum|mixer|blender|\\d+ ?[gt]b)';
  const GOODS_RE = new RegExp(`\\b(?:${GOODS}|(?:smart)?watch)\\b`, 'i');
  const MODEL_NUMBER = /\b[A-Z]{1,5}-?\d{2,5}[A-Z]{0,3}\b/;
  // On a watch or clock it is a part.
  const secondHandLabel = `^(?!.*\\b(?:watch|clock)).*(?:${label(word(SECOND_HAND))})`;

  // Labels at the start that can also be something else: "open box cutter", "second hand clock movement".
  const FIRST_WORDS = any(
    `${START}${word(OPEN_BOX)}(?!\\s+(?:storage|shel(?:f|ves)|display|frame|bins?|organizer|cutters?)\\b)`,
    `^\\W*${word(SECOND_HAND)}(?!.*\\b(?:watch|clock)\\b.*\\b(?:movements?|mechanisms?|kits?|parts?|replacement|repair)\\b)`);

  const NOT_NEW = [
    {
      name: 'Refurbished',
      title: any(refurbished, label(word(RESTORED))),
      goodsTitle: any(START + word(RESTORED), word(RESTORED) + END),
      goodsWords: any(word(RESTORED)),
      strong: any(word(`${REFURBISHED}|${RESTORED}`)),
      details: any(word(`${REFURBISHED}|${RESTORED}`)),
    },
    {
      name: 'Used',
      title: any(preOwned, nearlyNew, usedCondition, label(used), label(word(`${OPEN_BOX}|like new`)),
        secondHandLabel, `${word(SECOND_HAND)}\\s+${GOODS}\\b`),
      firstWords: FIRST_WORDS,
      goodsTitle: any(START + used, used + END),
      goodsWords: any(used, word(OPEN_BOX), likeNew),
      strong: any(word(`${PRE_OWNED}|${OPEN_BOX}|${SECOND_HAND}`)),
      details: any(used, usedCondition, nearlyNew, word(`${PRE_OWNED}|${OPEN_BOX}|${SECOND_HAND}|like new`)),
    },
  ];
  /** "Used" at either end of a title for other goods. Counts only when the page itself does not say New. */
  const MAYBE_USED = any(START + used, used + END);
  const SAYS_NEW = /^\W*(?:100% )?(?:brand[ -]?)?new\b/i;

  /**
   * The condition the page's own data or the title names: 'New', 'Used' or 'Refurbished'.
   * Null when they name none. The uploader lists only New.
   * @param {any} raw scraper output
   * @returns {string|null}
   */
  function conditionOf(raw) {
    const title = String(raw.title || '');
    const details = [
      raw.conditionType,
      ...Object.entries({ ...raw.specifications, ...raw.specs })
        .filter(([key]) => /^\s*(?:item |product )?condition\s*:?\s*$/i.test(key))
        .map(([, value]) => value),
    ].filter((value) => typeof value === 'string');
    // What comes after "for" is not what is sold: "case for iPhone". A diecast car is a toy.
    const goods = title.split(/\b(?:for|compatible with)\b/i)[0];
    const isGoods = (GOODS_RE.test(goods) || MODEL_NUMBER.test(goods)) && !/\bdie[ -]?cast\b/i.test(title);
    // Tested on the whole title, so "used for travel" is seen as such.
    const inGoods = (pattern) => {
      const at = title.search(pattern);
      return at >= 0 && at < goods.length;
    };
    // "Used" in a title can be a verb, so the page's own New wins over it. Only a clear label is stronger.
    const saysNew = details.some((value) => SAYS_NEW.test(value));

    for (const kind of NOT_NEW) {
      const inTitle = kind.title.test(title) || ((isGoods || !saysNew) && kind.firstWords?.test(title)) || (isGoods && !saysNew && (kind.goodsTitle.test(title) || inGoods(kind.goodsWords)));
      // "New, can be used immediately" is new; "New, open box" is not.
      if (inTitle || details.some((value) => (SAYS_NEW.test(value) ? kind.strong : kind.details).test(value))) return kind.name;
    }
    if (details.some((value) => /\bnew\b/i.test(value))) return 'New';
    return MAYBE_USED.test(title) ? 'Used' : null;
  }

  return { REQUIRED_FIELDS, validate, assertContract, conditionOf };
})();
