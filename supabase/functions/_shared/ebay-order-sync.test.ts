// Runs under Node 22+ (node --experimental-strip-types --test) and Deno.
import test from "node:test";
import assert from "node:assert/strict";
import { isEbayOrderId, pickExistingOrder, resolveOrderStatus } from "./ebay-order-sync.ts";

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
