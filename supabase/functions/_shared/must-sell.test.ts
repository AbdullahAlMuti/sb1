// Runs under Node 22+ (node --experimental-strip-types --test) and Deno.
import test from "node:test";
import assert from "node:assert/strict";
import { cardPrices, isUuid, judgeReading, problemArgs, protectedBrands } from "./must-sell.ts";
import { defaultRuleForSupplier } from "./pricing-service.ts";
import { loadInto, makeWindow } from "../../../apps/extension/tests/helpers/load-global.js";

const good = { title: "Chair", images: ["https://x/1.jpg"], currency: "USD", condition: "New", priceMin: 18.4, priceMax: 18.4, stockState: "in_stock", stockCount: null };

const read = (raw: unknown, brands: unknown = []) => {
  const judged = judgeReading(raw, brands);
  assert.ok("reading" in judged, `refused: ${JSON.stringify(judged)}`);
  return judged.reading;
};
const refused = (raw: unknown, brands: unknown = []) => {
  const judged = judgeReading(raw, brands);
  assert.ok("problem" in judged, `accepted: ${JSON.stringify(judged)}`);
  return judged.problem;
};

test("a good page passes, and what it did not say stays empty", () => {
  assert.deepEqual(read(good), {
    title: "Chair", images: ["https://x/1.jpg"], supplierIds: [], priceMin: 18.4, priceMax: 18.4, shippingCost: null,
    stockState: "in_stock", stockCount: null, rating: null, reviewCount: null, variationCount: null,
  });
});

test("everything the page said is kept", () => {
  const reading = read({
    ...good, title: "  Chair ", supplierIds: ["B0AAAAAAA1", "B0AAAAAAA2"], priceMax: 25.999, shippingCost: 0, stockCount: 3,
    rating: 4.56, reviewCount: 0, variationCount: 12, currency: " usd ", condition: "new", extra: "x",
  });
  assert.deepEqual(reading, {
    title: "Chair", images: ["https://x/1.jpg"], supplierIds: ["B0AAAAAAA1", "B0AAAAAAA2"], priceMin: 18.4, priceMax: 26, shippingCost: 0,
    stockState: "in_stock", stockCount: 3, rating: 4.56, reviewCount: 0, variationCount: 12,
  });
});

test("something that is not a reading is refused", () => {
  for (const raw of [null, undefined, "x", 5, [], {}]) assert.equal(refused(raw).code, "page_failed");
  assert.equal(refused({ ...good, title: "  " }).code, "page_failed");
  assert.equal(refused({ ...good, title: { a: 1 } }).code, "page_failed");
  assert.equal(refused({ ...good, stockState: "maybe" }).code, "page_failed");
  assert.equal(refused({ ...good, stockState: undefined }).code, "page_failed");
});

test("US dollars only", () => {
  assert.deepEqual(refused({ ...good, currency: "CAD" }), { code: "not_usd", message: "Price shown in CAD, not US dollars." });
  // A price without a currency may be anything.
  assert.equal(refused({ ...good, currency: null }).code, "page_failed");
  assert.equal(refused({ ...good, currency: "<b>" }).code, "page_failed");
  assert.equal(read({ ...good, currency: null, priceMin: null, priceMax: null, stockState: "out_of_stock" }).stockState, "out_of_stock");
});

test("new items only", () => {
  assert.deepEqual(refused({ ...good, condition: "Renewed" }), { code: "not_new", message: "Condition is Renewed, not new." });
  // Walmart and AliExpress pages do not name a condition. The lister takes that as new too.
  for (const none of [undefined, null, "", " "]) assert.equal(read({ ...good, condition: none }).title, "Chair");
  // One that is there but is not text may be anything.
  for (const bad of [["Used"], { v: "Renewed" }, 5, false]) assert.equal(refused({ ...good, condition: bad }).code, "page_failed", JSON.stringify(bad));
});

test("a protected brand is refused by name", () => {
  assert.deepEqual(refused({ ...good, title: "Apple charger" }, ["Apple"]), { code: "brand", message: "Protected brand: Apple." });
  assert.equal(read({ ...good, title: "Pineapple slicer" }, ["Apple"]).title, "Pineapple slicer");
  // It is refused while sold out too, and at the end of a long title.
  assert.equal(refused({ ...good, title: `${"x".repeat(400)} Apple`, stockState: "out_of_stock" }, ["Apple"]).code, "brand");
});

test("in stock needs a price", () => {
  assert.equal(refused({ ...good, priceMin: null, priceMax: null }).code, "no_price");
  for (const bad of [0, -5, NaN, Infinity, 1e9, 0.001, "18.40", [18.4]]) {
    assert.equal(refused({ ...good, priceMin: bad, priceMax: bad }).code, "no_price", String(bad));
  }
  // Half a price range is not a price.
  assert.equal(refused({ ...good, priceMax: null }).code, "no_price");
  assert.equal(refused({ ...good, priceMin: 20, priceMax: 10 }).code, "page_failed");
});

test("sold out: no price and no photos are fine, and 0 is never sent as a price", () => {
  const reading = read({ ...good, priceMin: 0, priceMax: 0, images: [], stockState: "out_of_stock", stockCount: 5 });
  assert.equal(reading.priceMin, null);
  assert.equal(reading.priceMax, null);
  assert.deepEqual(reading.images, []);
  assert.equal(reading.stockCount, null);
  assert.equal(read({ ...good, priceMin: null, priceMax: null, stockState: "out_of_stock" }).priceMin, null);
});

test("photos: https only, no repeats, 24 at most", () => {
  assert.equal(refused({ ...good, images: ["javascript:x"] }).code, "photos");
  assert.equal(refused({ ...good, images: "https://x/1.jpg" }).code, "photos");
  assert.deepEqual(
    read({ ...good, images: ["http://x/0.jpg", "data:image/png;base64,AA", 7, null, "https://", "https://x/1.jpg", "https://x/1.jpg", `https://x/${"a".repeat(2000)}`, "https://x/2.jpg"] }).images,
    ["https://x/1.jpg", "https://x/2.jpg"],
  );
  assert.equal(read({ ...good, images: Array.from({ length: 90 }, (_, n) => `https://x/${n}.jpg`) }).images.length, 24);
});

test("a number that makes no sense is unknown, never a guess", () => {
  for (const bad of ["many", "3", -1, 2.5, 1e12, NaN, true]) assert.equal(read({ ...good, stockCount: bad }).stockCount, null, String(bad));
  for (const bad of [undefined, null, -1, "5", 1e9]) assert.equal(read({ ...good, shippingCost: bad }).shippingCost, null, String(bad));
  for (const bad of [0, 5.1, -1, "4.5"]) assert.equal(read({ ...good, rating: bad }).rating, null, String(bad));
  for (const bad of [-1, 1.5, 1e12]) assert.equal(read({ ...good, reviewCount: bad }).reviewCount, null, String(bad));
  for (const bad of [0, 1.5, 10000]) assert.equal(read({ ...good, variationCount: bad }).variationCount, null, String(bad));
});

test("in stock with 0 left: the page contradicts itself", () => {
  assert.deepEqual(refused({ ...good, stockCount: 0 }), { code: "page_failed", message: "The page says in stock, but also that 0 are left." });
  assert.equal(read({ ...good, stockState: "out_of_stock", stockCount: 0 }).stockCount, null);
});

test("a shipping cost counts only in US dollars", () => {
  const soldOut = { ...good, priceMin: null, priceMax: null, stockState: "out_of_stock", shippingCost: 5 };
  assert.equal(read(soldOut).shippingCost, 5);
  assert.equal(read({ ...soldOut, currency: null }).shippingCost, null);
});

test("supplier numbers: letters and digits only, no repeats, 1000 at most", () => {
  assert.deepEqual(read({ ...good, supplierIds: ["B0AAAAAAA1", "B0AAAAAAA1", " 12000031234567890 ", 1005006, 12000031234567890, "a b", "", null, {}] }).supplierIds,
    ["B0AAAAAAA1", "12000031234567890", "1005006"]);
  assert.deepEqual(read({ ...good, supplierIds: "B0AAAAAAA1" }).supplierIds, []);
  assert.equal(read({ ...good, supplierIds: Array.from({ length: 5000 }, (_, n) => `id${n}`) }).supplierIds.length, 1000);
});

test("text the database cannot store is cleaned", () => {
  assert.equal(read({ ...good, title: "Chair\u0000 red\ud83d" }).title, "Chair  red");
  // Cut in the middle of an emoji.
  const title = read({ ...good, title: `${"x".repeat(499)}\u{1F600}` }).title;
  assert.equal(title, "x".repeat(499));
});

test("a reported problem is cleaned", () => {
  assert.deepEqual(problemArgs({ code: "captcha", message: " Solve it. " }), { p_code: "captcha", p_message: "Solve it." });
  assert.deepEqual(problemArgs({ code: "Bad Code!", message: "x".repeat(900) }), { p_code: "adode", p_message: "x".repeat(500) });
  const unreadable = { p_code: "page_failed", p_message: "The page could not be read." };
  assert.deepEqual(problemArgs({}), unreadable);
  assert.deepEqual(problemArgs({ code: 5, message: {} }), unreadable);
});

test("the brand list: none saved is empty, a broken one is not", () => {
  assert.deepEqual(protectedBrands({ exclusion_rules: { vero_brands: ["Apple"] } }), ["Apple"]);
  assert.deepEqual(protectedBrands(null), []);
  assert.deepEqual(protectedBrands({ exclusion_rules: {} }), []);
  assert.deepEqual(protectedBrands({ exclusion_rules: null }), []);
  assert.deepEqual(protectedBrands({ exclusion_rules: { vero_brands: null } }), []);
  assert.equal(protectedBrands({ exclusion_rules: { vero_brands: "Apple" } }), null);
  // One entry that cannot be read would let its brand through.
  assert.equal(protectedBrands({ exclusion_rules: { vero_brands: ["Nike", { brand: "Apple" }] } }), null);
  for (const broken of ["Apple", ["Apple"], 5, false]) assert.equal(protectedBrands({ exclusion_rules: broken }), null, JSON.stringify(broken));
});

test("ids are text", () => {
  const id = "10000000-0000-4000-8000-000000000001";
  assert.equal(isUuid(id), true);
  for (const bad of [[id], `${id}x`, "", null, undefined]) assert.equal(isUuid(bad), false);
});

const { calculatePrice } = loadInto(makeWindow(), "suppliers/core/pricing-core.js").SSPricingCore;
const v2 = defaultRuleForSupplier("u", "amazon");
/** Older rules, and numbers as text: the database may send either. */
const v1 = { ...v2, formula_version: 1, marketplace_fee_percent: "13", profit_margin_percent: "17.5", minimum_profit: "4.25", rounding_rule: "NONE" };
/** The same rule as the extension keeps it. */
const synced = (r: typeof v1 | typeof v2) => ({
  profitMarginPercent: Number(r.profit_margin_percent), minimumProfit: Number(r.minimum_profit), shippingBuffer: r.shipping_buffer, fixedHandlingFee: r.fixed_handling_fee,
  marketplaceFeePercent: Number(r.marketplace_fee_percent), currencyBufferPercent: r.currency_buffer_percent, roundingRule: r.rounding_rule, formulaVersion: r.formula_version, perOrderFee: r.per_order_fee,
});

test("the card's price and profit are the extension's, to the cent", () => {
  for (const rule of [v1, v2]) for (const shippingCost of [null, 5]) {
    const [low, high] = [18.4, 40].map((cost) => calculatePrice(synced(rule), cost, shippingCost ?? 0));
    assert.deepEqual(cardPrices(rule, { supplier: "amazon", priceMin: 18.4, priceMax: 40, shippingCost }), {
      pricing: "ok", ebayMin: Number(low.finalPrice), ebayMax: Number(high.finalPrice), profitMin: Number(low.profit), profitMax: Number(high.profit),
    }, `version ${rule.formula_version}, shipping ${shippingCost}`);
  }
});

test("rounding can leave more profit on the cheaper variation: the lowest still comes first", () => {
  const product = { supplier: "amazon", priceMin: 18, priceMax: 18.4, shippingCost: null };
  const [low, high] = [18, 18.4].map((cost) => calculatePrice(synced(v2), cost, 0));
  assert.ok(Number(low.profit) > Number(high.profit), "the example has to show it");
  const card = cardPrices(v2, product);
  assert.ok(card.pricing === "ok");
  assert.deepEqual([card.profitMin, card.profitMax], [Number(high.profit), Number(low.profit)]);
});

test("no price when the seller switched pricing off, or the rule cannot be used", () => {
  const product = { supplier: "amazon", priceMin: 18.4, priceMax: 40, shippingCost: null };
  assert.deepEqual(cardPrices({ ...v2, is_enabled: false }, product), { pricing: "off" });
  assert.deepEqual(cardPrices({ ...v2, marketplace_fee_percent: 90 }, product), { pricing: "error" });
  assert.deepEqual(cardPrices({ ...v2, rounding_rule: "END_00" }, product), { pricing: "error" });
});
