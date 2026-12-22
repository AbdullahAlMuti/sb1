// Run: node --test apps/web/tests/listings.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { ebayLinks, marginOf, searchFilters, statusLabel, supplierOf, thumbUrls, toCsv, variationSku, type ListingRow } from "../src/components/dashboard/listings/listings-data.ts";

const row = (o: Partial<ListingRow>): ListingRow => ({
  id: "x", title: "A", sku: "S", status: "draft", ebay_item_id: null, ebay_price: 10, amazon_price: 4, amazon_asin: null, amazon_url: null,
  created_at: "2026-11-12T10:00:00Z", updated_at: null, has_variations: false, variation_count: 0, price_low: null, price_high: null, amazon_stock_quantity: null, ...o,
});

test("each search word becomes its own filter, with wildcards and quotes escaped", () => {
  assert.deepEqual(searchFilters("  "), []);
  assert.equal(searchFilters("red  shoe").length, 2);
  assert.equal(searchFilters("red")[0], 'title.ilike."%red%",sku.ilike."%red%",amazon_asin.ilike."%red%",ebay_item_id.ilike."%red%"');
  assert.match(searchFilters('50%')[0], /^title\.ilike\."%50\\\\%%"/);
  assert.match(searchFilters('6",x)')[0], /^title\.ilike\."%6\\",x\)%"/);
});

test("margin is unknown when a price is missing", () => {
  assert.equal(marginOf(9.99, 4.5), 5.49);
  assert.equal(marginOf(5, 7), -2);
  assert.equal(marginOf(9.99, null), null);
  assert.equal(marginOf(9.99, 0), null);
});

test("suppliers are read from the link, and only web links are used", () => {
  assert.equal(supplierOf("https://www.amazon.com/dp/B000000000")?.name, "Amazon");
  assert.equal(supplierOf("https://www.walmart.com/ip/1")?.name, "Walmart");
  assert.equal(supplierOf("https://notamazon.com/x")?.name, "Supplier");
  assert.equal(supplierOf("javascript:alert(1)"), null);
  assert.equal(supplierOf(null), null);
});

test("an item number links straight to eBay, otherwise the SKU is searched", () => {
  assert.deepEqual(ebayLinks({ ebay_item_id: "123", sku: "S" }), [{ label: "View on eBay", url: "https://www.ebay.com/itm/123" }]);
  assert.equal(ebayLinks({ ebay_item_id: null, sku: "A B" }).length, 2);
  assert.match(ebayLinks({ ebay_item_id: null, sku: "A B" })[0].url, /sku=A%20B&/);
});

test("thumbnails ask for a small picture first", () => {
  const full = "https://m.media-amazon.com/images/I/71Ux-sS+aL._AC_SL1500_.jpg";
  assert.deepEqual(thumbUrls(full, "B0BDQXLT4C"), ["https://m.media-amazon.com/images/I/71Ux-sS+aL._AC_SL120_.jpg", full, "https://m.media-amazon.com/images/P/B0BDQXLT4C.01._SL120_.jpg"]);
  assert.equal(thumbUrls("https://m.media-amazon.com/images/I/71abc.jpg", null)[0], "https://m.media-amazon.com/images/I/71abc._AC_SL120_.jpg");
  assert.match(thumbUrls("https://i5.walmartimages.com/seo/a.jpeg?x=1", null)[0], /a\.jpeg\?odnHeight=120/);
  assert.deepEqual(thumbUrls("", null), []);
});

test("variation SKUs are decoded only when they are really encoded", () => {
  assert.equal(variationSku(btoa("B0BDQXLT4C"), "x"), "B0BDQXLT4C");
  assert.equal(variationSku("AB997953", "AB997953"), "AB997953");
  assert.equal(variationSku(null, "x"), "x");
});

test("the CSV keeps quotes, blanks unknown prices and disarms formulas", () => {
  const lines = toCsv([row({ title: '6" =pan' }), row({ title: "=1+1", amazon_price: null }), row({ ebay_price: 5, amazon_price: 7 })]).split("\r\n");
  assert.equal(lines.length, 4);
  assert.match(lines[1], /^"6"" =pan","S","Draft",10\.00,4\.00,6\.00,,,,,"2026-11-12"$/);
  assert.match(lines[2], /^"'=1\+1","S","Draft",10\.00,,,/);
  assert.match(lines[3], /,-2\.00,/);
});

test("unknown statuses are shown as they are", () => {
  assert.equal(statusLabel("out_of_stock"), "Out of stock");
  assert.equal(statusLabel("ended"), "ended");
  assert.equal(statusLabel(null), "Unknown");
});
