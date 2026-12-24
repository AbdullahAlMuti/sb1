// Runs under Node 22+ (node --experimental-strip-types --test) and Deno.
import test from "node:test";
import assert from "node:assert/strict";
import { draftId, finishArgs } from "./bulk-lister.ts";
import { validateListingAllowed } from "./listing-allowance.ts";

test("a result is cleaned before it is saved", () => {
  const args = finishArgs({
    outcome: "listed", pause: "own_code", code: "Bad Code!", message: "x".repeat(900),
    result: { title: " Chair ", image: "javascript:alert(1)", ebayPrice: 12.349, supplierPrice: "9", variationCount: 2.5, draftId: 5551, listingId: "nope" },
  });
  assert.equal(args?.p_message?.length, 500);
  assert.equal(args?.p_pause_code, null);
  assert.equal(args?.p_code, "adode");
  assert.deepEqual(args?.p_result, {
    title: "Chair", image: null, ebayPrice: 12.35, supplierPrice: null, sku: null, variationCount: null, draftId: "5551", listingId: null,
  });
});

test("an unknown outcome is refused", () => {
  assert.equal(finishArgs({ outcome: "active" }), null);
  assert.equal(finishArgs({}), null);
});

test("known pauses pass through", () => assert.equal(finishArgs({ outcome: "requeue", pause: "captcha" })?.p_pause_code, "captcha"));

test("a draft number is letters and digits only", () => {
  assert.equal(draftId("123-ab"), "123-ab");
  assert.equal(draftId("1&mode=x"), null);
  assert.equal(draftId(undefined), null);
});

// A database that answers each table with one row.
const db = (rows: Record<string, unknown>, listings = 0) => ({
  from: (table: string) => {
    // deno-lint-ignore no-explicit-any
    const q: any = { select: () => q, eq: () => q, not: () => q, maybeSingle: () => Promise.resolve({ data: rows[table] ?? null }), then: (f: (r: unknown) => void) => f({ count: listings }) };
    return q;
  },
});

test("no credits or a full plan stops an item before eBay is contacted", async () => {
  const plans = { max_listings: 5, is_trial: false };
  const ok = await validateListingAllowed(db({ profiles: { credits: 3, plan_id: "p" }, plans }, 4), "u");
  assert.equal(ok.allowed, true);
  assert.match((await validateListingAllowed(db({ profiles: { credits: 0, plan_id: "p" }, plans }), "u")).reason!, /credits/);
  assert.match((await validateListingAllowed(db({ profiles: { credits: 3, plan_id: "p" }, plans }, 5), "u")).reason!, /limit/);
});
