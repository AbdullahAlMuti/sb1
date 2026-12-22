// node --experimental-strip-types --test
import test from "node:test";
import assert from "node:assert/strict";

import { hasFeature } from "./features.ts";

const client = (data: unknown, error: { message: string } | null = null) => {
  const calls: unknown[] = [];
  return { calls, rpc: async (fn: string, args: Record<string, unknown>) => (calls.push([fn, args]), { data, error }) };
};

test("asks the database rule under the feature's admin name", async () => {
  const db = client(true);
  assert.equal(await hasFeature(db, "u1", "title_generation"), true);
  assert.deepEqual(db.calls, [["has_feature", { p_user_id: "u1", p_feature_key: "ai_writer" }]]);
});

test("passes other names through", async () => {
  const db = client(false);
  assert.equal(await hasFeature(db, "u1", "ai_product_research"), false);
  assert.deepEqual(db.calls, [["has_feature", { p_user_id: "u1", p_feature_key: "ai_product_research" }]]);
});

test("is off when the rule can't be read", async () => {
  assert.equal(await hasFeature(client(null, { message: "down" }), "u1", "bulk_lister"), false);
  assert.equal(await hasFeature(client(null), "u1", "bulk_lister"), false);
});
