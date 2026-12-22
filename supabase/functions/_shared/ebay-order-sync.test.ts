// Runs under Node 22+ (node --experimental-strip-types --test) and Deno.
import test from "node:test";
import assert from "node:assert/strict";
import {
  changedFields, cleanErrorCode, cleanSyncResult, isEbayOrderId, newOrderRow, parseOrderDate, pickExistingOrder, planSave,
  resolveOrderStatus, scheduleRow,
} from "./ebay-order-sync.ts";

test("report footer is not an order", () => {
  assert.equal(isEbayOrderId("record(s) downloaded"), false);
  assert.equal(isEbayOrderId(""), false);
  assert.equal(isEbayOrderId(undefined), false);
  assert.equal(isEbayOrderId("12-34567-89012"), true);
});

test("a reused sales record number does not match another order", () => {
  // The caller only passes rows with the same order ID; a new order has none.
  assert.equal(pickExistingOrder([], "214"), null);
});

test("same order ID updates its own row, preferring the same sales record", () => {
  const rows = [{ id: "a", sales_record_number: 10 }, { id: "b", sales_record_number: 11 }];
  assert.equal(pickExistingOrder(rows, "11")?.id, "b");
  assert.equal(pickExistingOrder(rows, null)?.id, "a");
  assert.equal(pickExistingOrder(rows, "99")?.id, "a");
});

test("status moves forward only", () => {
  assert.equal(resolveOrderStatus("paid", 10, "shipped"), undefined);
  assert.equal(resolveOrderStatus("Shipped", 10, "paid"), "shipped");
  assert.equal(resolveOrderStatus("paid", 0, "paid"), "cancelled");
  assert.equal(resolveOrderStatus(undefined, null, "paid"), undefined);
});

const incoming = {
  ebay_order_id: "11-22222-33333", sales_record_number: "214", buyer_name: "A", total_amount: 12.84, quantity: 1,
  order_date: "Nov-17-26", date_paid: "Nov-17-26", order_status: "paid", shipping_address: { city: "X", name: "A" },
};
const stored = {
  id: "1", ebay_order_id: "11-22222-33333", sales_record_number: 214, buyer_name: "A", total_amount: "12.84", quantity: 1,
  order_date: "2026-11-17T00:00:00+00:00", date_paid: "2026-11-17T00:00:00+00:00", order_status: "paid",
  shipping_address: { name: "A", city: "X" }, add_fee: 9,
};

test("an order that has not changed writes nothing", () => {
  // Dates without a zone are read in the server's zone (UTC on Supabase), so use the same reading here.
  const same = { ...stored, order_date: parseOrderDate("Nov-17-26"), date_paid: parseOrderDate("Nov-17-26") };
  assert.deepEqual(changedFields(same, incoming), {});
});

test("only what changed is written, and blanks never erase", () => {
  const base = { ...stored, order_date: parseOrderDate("Nov-17-26"), date_paid: parseOrderDate("Nov-17-26") };
  const next = { ...incoming, buyer_name: "", tracking_number: "940", order_status: "shipped" };
  assert.deepEqual(changedFields(base, next), { tracking_number: "940", order_status: "shipped" });
});

test("new rows all have the same columns, so they can be inserted together", () => {
  const keys = (o: object) => Object.keys(o).sort().join();
  const a = newOrderRow(incoming, "u", "2026-12-01T00:00:00.000Z");
  const b = newOrderRow({ ebay_order_id: "11-1" }, "u", "2026-12-01T00:00:00.000Z");
  assert.equal(keys(a), keys(b));
  assert.equal(b.quantity, 1);
  assert.equal(b.currency, "USD");
  assert.equal(b.order_status, "paid");
  assert.equal(b.order_date, "2026-12-01T00:00:00.000Z");
});

test("eBay date formats", () => {
  assert.equal(parseOrderDate("2026-01-25T10:00:00Z"), "2026-01-25T10:00:00.000Z");
  assert.ok(parseOrderDate("Jan-25-26")?.startsWith("2026-01-2"));
  assert.ok(parseOrderDate("25-Jan-26")?.startsWith("2026-01-2"));
  assert.equal(parseOrderDate("not a date"), null);
  assert.equal(parseOrderDate(""), null);
});

test("logs keep counts and short codes only", () => {
  assert.deepEqual(cleanSyncResult({ total: 3, added: 1, buyer: "A", ms: "12.4" }), { total: 3, added: 1, ms: 12 });
  assert.equal(cleanErrorCode("ebay_refused"), "ebay_refused");
  assert.equal(cleanErrorCode("Failed for A Buyer"), "unknown");
  assert.equal(cleanErrorCode(null), null);
});

test("a batch is split into new, changed and unchanged orders", () => {
  const dates = { order_date: parseOrderDate("Nov-17-26"), date_paid: parseOrderDate("Nov-17-26") };
  const rows = new Map([
    ["11-22222-33333", [{ ...stored, ...dates }]],
    ["11-22222-44444", [{ ...stored, ...dates, id: "2", ebay_order_id: "11-22222-44444" }]],
  ]);
  const plan = planSave([
    incoming,
    { ...incoming, ebay_order_id: "11-22222-44444", tracking_number: "940" },
    { ...incoming, ebay_order_id: "11-22222-55555" },
  ], rows, "u", "2026-12-01T00:00:00.000Z");
  assert.equal(plan.unchanged, 1);
  assert.deepEqual(plan.changed, [{ tracking_number: "940", id: "2" }]);
  assert.deepEqual(plan.fresh.map((r) => [r.ebay_order_id, r.user_id]), [["11-22222-55555", "u"]]);
});

test("only a valid schedule is stored", () => {
  const now = "2026-12-01T00:00:00.000Z";
  assert.deepEqual(scheduleRow({ mode: "off", everyHours: 3 }, now), { is_sync_enabled: false, updated_at: now });
  assert.equal(scheduleRow({ mode: "interval", everyHours: 6 }, now)?.sync_every_hours, 6);
  assert.deepEqual(scheduleRow({ mode: "times", times: ["18:00", "09:00", "09:00"] }, now)?.sync_times, ["09:00", "18:00"]);
  for (const bad of [null, {}, { mode: "x" }, { mode: "interval", everyHours: 5 }, { mode: "interval", everyHours: "6" },
    { mode: "times", times: [] }, { mode: "times", times: ["24:00"] }, { mode: "times", times: [null] },
    { mode: "times", times: Array.from({ length: 13 }, (_, i) => `${10 + (i % 10)}:${10 + i}`) }]) {
    assert.equal(scheduleRow(bad, now), null, JSON.stringify(bad));
  }
});
