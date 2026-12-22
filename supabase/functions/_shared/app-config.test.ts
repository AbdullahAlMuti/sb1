// node --experimental-strip-types --test
import test from "node:test";
import assert from "node:assert/strict";

import { isOlder, readConfig } from "./app-config.ts";
import { aiProblem } from "./ai-health.ts";

const client = (reply: unknown) => {
  const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => reply };
  return { from: () => chain };
};

test("the saved value wins, and missing parts keep the built-in value", async () => {
  assert.deepEqual(await readConfig(client({ data: { value: { a: 2 } }, error: null }), "k", { a: 1, b: 1 }), { a: 2, b: 1 });
});

test("an unreadable or missing setting falls back to the built-in value", async () => {
  assert.deepEqual(await readConfig(client({ data: null, error: { message: "down" } }), "k", { a: 1 }), { a: 1 });
  assert.deepEqual(await readConfig(client({ data: null, error: null }), "k", { a: 1 }), { a: 1 });
  assert.deepEqual(await readConfig({ from: () => { throw new Error("no table"); } }, "k", { a: 1 }), { a: 1 });
});

test("compares versions by number", () => {
  assert.equal(isOlder("1.9.0", "1.10.0"), true);
  assert.equal(isOlder("1.10.0", "1.9.0"), false);
  assert.equal(isOlder("1.5", "1.5.0"), false);
  assert.equal(isOlder("1.5.0", "1.5.0.1"), true);
});

test("names what is wrong with the AI service", () => {
  assert.equal(aiProblem(401), "key");
  assert.equal(aiProblem(402), "limit");
  assert.equal(aiProblem(429), "limit");
  assert.equal(aiProblem(500), "down");
});
