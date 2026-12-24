// Run: node --test packages/marketplace-core/tests/bulk-links.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { checkLink, checkRows, productKey, readCsv, readPaste, readPrice, settle } from "../src/bulk-links.ts";

const none = { queued: new Set<string>(), listed: new Set<string>() };
const U = "https://www.amazon.com/dp/B0ABCDEFGH";

test("product links from every launch supplier are recognised", () => {
  const good: Record<string, [string, string]> = {
    "https://www.amazon.com/Chair/dp/B0ABCDEFGH?tag=x&th=1": [U, "amazon"],
    "https://www.amazon.com/gp/product/b0abcdefgh/ref=x": [U, "amazon"],
    "https://www.amazon.com/gp/aw/d/B0ABCDEFGH": [U, "amazon"],
    "amazon.com/dp/B0ABCDEFGH": [U, "amazon"],
    "https://www.walmart.com/ip/Chair/123?x=1": ["https://www.walmart.com/ip/Chair/123", "walmart"],
    "https://www.walmart.com/ip/123": ["https://www.walmart.com/ip/123", "walmart"],
    "https://es.aliexpress.com/item/1005001.html?spm=a": ["https://www.aliexpress.com/item/1005001.html", "aliexpress"],
    "https://www.aliexpress.us/item/3256001.html": ["https://www.aliexpress.us/item/3256001.html", "aliexpress"],
  };
  for (const [input, [url, supplier]] of Object.entries(good)) {
    const r = checkLink(input);
    assert.ok(r.ok, input);
    assert.deepEqual([r.url, r.supplier], [url, supplier], input);
  }
});

test("links that cannot be listed say why", () => {
  const cases: Record<string, RegExp> = {
    "https://www.amazon.de/dp/B0ABCDEFGH": /US store/,
    "https://www.walmart.ca/ip/Chair/123": /US store/,
    "https://www.amazon.com/s?k=lamp": /not a product page/,
    "https://a.co/d/abc123": /short link/,
    "https://www.temu.com/x-g-601.html": /Temu/,
    "https://www.etsy.com/listing/1": /not supported/,
    "https://amazon.com.evil.example/dp/B0ABCDEFGH": /not supported/,
    "https://notamazon.com/dp/B0ABCDEFGH": /not supported/,
    "hello": /not a web link/,
  };
  for (const [input, reason] of Object.entries(cases)) {
    const r = checkLink(input);
    assert.match(r.ok === false ? r.reason : "accepted", reason, input);
  }
});

test("prices are read the American and the European way, never guessed", () => {
  const ok: Record<string, number> = {
    "1,299.00": 1299, "1.299,00": 1299, "12,99": 12.99, "49.99": 49.99, "$1,299.00": 1299, "US $20": 20, "20 USD": 20,
    "1 299,50": 1299.5, "1299": 1299, "1,234,567.89": NaN, "123,456.70": 123456.7, ".99": 0.99,
  };
  for (const [text, price] of Object.entries(ok)) {
    const r = readPrice(text);
    if (Number.isNaN(price)) assert.equal(r.state, "unclear", text);
    else assert.deepEqual(r, { state: "ok", price }, text);
  }
  for (const text of ["1,299", "1.299", "€12", "£5", "free", "-5", "0", "1,29.00", "12.9.9"]) {
    assert.equal(readPrice(text).state, "unclear", text);
  }
  assert.equal(readPrice("  ").state, "empty");
});

test("a CSV price of 1,299.00 is never read as 1 dollar", () => {
  const [row] = checkRows(readCsv(`url,title,price\n${U},"Chair, ""black""","1,299.00"`), none);
  assert.equal(row.state, "ready");
  assert.equal(row.price, 1299);
  assert.equal(row.title, 'Chair, "black"');
});

test("CSV files from Excel in Europe, tab files and files without a header work", () => {
  assert.deepEqual(readCsv(`\uFEFFurl;title;price\r\n${U};Stuhl;12,99\r\n`), [{ url: U, title: "Stuhl", price: "12,99", sku: undefined }]);
  assert.equal(readCsv(`Title\tProduct URL\tSKU\nChair\t${U}\tA-1`)[0].sku, "A-1");
  assert.deepEqual(readCsv(`${U}\nhttps://www.walmart.com/ip/1`).map((r) => r.url), [U, "https://www.walmart.com/ip/1"]);
  assert.equal(readCsv(`url,title\n${U},"two\nlines"`)[0].title, "two\nlines");
  assert.deepEqual(readCsv(""), []);
});

test("pasted text gives back every link, and lines that are not links", () => {
  const text = `Chair: ${U}, https://www.walmart.com/ip/1\n\nwww.aliexpress.com/item/1005.html\n(https://a.co/d/x).\nnot a link`;
  assert.deepEqual(readPaste(text).map((r) => r.url), [U, "https://www.walmart.com/ip/1", "www.aliexpress.com/item/1005.html", "https://a.co/d/x", "not a link"]);
});

test("links pasted right after each other are all found", () => {
  const read = (text: string) => readPaste(text).map((r) => r.url);
  const A = "https://www.amazon.com/Lamp/dp/B0TEST0001/ref=sr_1_1?th=1";
  const W = "https://www.walmart.com/ip/Mug/123?from=x";
  const E = "https://www.aliexpress.com/item/1005001.html?spm=a2g0o.1";
  assert.deepEqual(read(A + W + E + E), [A, W, E, E]);
  assert.deepEqual(read(`${U}http://www.walmart.com/ip/1`), [U, "http://www.walmart.com/ip/1"]);
  assert.deepEqual(read(`${U}/${U}`), [`${U}/`, U]);
  assert.deepEqual(read(`${U},amazon.com/dp/B0TEST0002|walmart.com/ip/1 | ${W}|${E}`), [U, "amazon.com/dp/B0TEST0002", "walmart.com/ip/1", W, E]);
});

test("a link inside another link's query, and commas in a link, stay as they are", () => {
  for (const url of [
    "https://www.google.com/url?q=https://www.amazon.com/dp/B0TEST0001&x=1",
    "https://www.google.com/url?q=https%3A%2F%2Fwww.amazon.com%2Fdp%2FB0TEST0001",
    "https://www.aliexpress.com/item/1005001.html?pdp=1,234.56,US|x",
  ]) assert.deepEqual(readPaste(url).map((r) => r.url), [url]);
});

test("a link without https from any country is found between words", () => {
  const rows = checkRows(readPaste(`2. amazon.in/dp/B0TEST0002\nLamp amzn.asia/d/abc\n${U} and amazon.co.jp/dp/B0TEST0003`), none);
  assert.deepEqual(rows.map((r) => r.input), ["amazon.in/dp/B0TEST0002", "amzn.asia/d/abc", U, "amazon.co.jp/dp/B0TEST0003"]);
  assert.deepEqual(rows.map((r) => r.state), ["bad", "bad", "ready", "bad"]);
  assert.match(rows[0].reason!, /US store/);
  assert.deepEqual(readPaste("Lamp and/or shade, 2.5/3 stars").map((r) => r.url), ["Lamp and/or shade, 2.5/3 stars"]);
});

test("every row gets one answer; repeats and known products are refused", () => {
  const rows = [U, `${U}?th=1`, "https://www.walmart.com/ip/1", "https://www.walmart.com/ip/2", "nope"].map((url) => ({ url }));
  const out = checkRows(rows, { queued: new Set([productKey("walmart", "1")]), listed: new Set([productKey("walmart", "2")]) });
  assert.equal(out.length, rows.length);
  assert.deepEqual(out.map((r) => r.state), ["ready", "bad", "bad", "bad", "bad"]);
  assert.match(out[1].reason!, /Repeated/);
  assert.match(out[2].reason!, /queue/);
  assert.match(out[3].reason!, /listings/);
});

test("an unclear price or long title waits for the seller, then becomes ready", () => {
  const [price] = checkRows([{ url: U, price: "1,299" }], none);
  assert.equal(price.state, "fix");
  assert.equal(price.price, undefined);
  assert.equal(settle({ ...price, rawPrice: undefined, price: 1299 }).state, "ready");
  const [title] = checkRows([{ url: U, title: "x".repeat(81) }], none);
  assert.equal(title.state, "fix");
  assert.equal(settle({ ...title, title: "x".repeat(80) }).state, "ready");
});
