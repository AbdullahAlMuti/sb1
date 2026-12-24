// Runs the function itself under Node 22+ (node --experimental-strip-types --test). The database is a stand-in.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

type Answer = { data?: unknown; error?: { message: string } | null };
type Args = Record<string, unknown>;

const WORKER = "a0000000-0000-4000-8000-000000000001", CLAIM = "b0000000-0000-4000-8000-000000000001";
const good = { title: "Chair", images: ["https://x/1.jpg"], currency: "USD", condition: "New", priceMin: 18.4, priceMax: 18.4, stockState: "in_stock", stockCount: null };

let brandList: Answer;
/** Set: the admin check fails with this, however it is asked. */
let adminCheckError: { message: string } | null;
let answers: Record<string, Answer>;
/** The must_sell_* calls that were made. */
let calls: [string, Args][];
beforeEach(() => {
  brandList = { data: { exclusion_rules: { vero_brands: ["Apple"] } } };
  adminCheckError = null;
  answers = {
    increment_rate_limit: { data: 1 },
    must_sell_switch: { data: null },
    must_sell_claim: { data: { status: "off" } },
    must_sell_save: { data: "saved" },
    must_sell_problem: { data: "retry" },
  };
  calls = [];
});

const client = {
  auth: { getUser: async (token: string) => ({ data: { user: ["admin", "seller"].includes(token) ? { id: token } : null } }) },
  from(table: string) {
    let user = "";
    const query = {
      select: () => query,
      eq: (column: string, value: string) => { if (column === "user_id") user = value; return query; },
      is: () => query,
      maybeSingle: async () => ({ data: null, error: null, ...(table === "description_config" ? brandList : {}) }),
      // The list of roles.
      in: async () => (adminCheckError ? { data: null, error: adminCheckError } : { data: user === "admin" ? [{ role: "admin" }] : [], error: null }),
    };
    return query;
  },
  async rpc(name: string, args: Args) {
    if (name.startsWith("must_sell_")) calls.push([name, args]);
    const answer = name === "is_admin" ? { data: adminCheckError ? null : args._user_id === "admin", error: adminCheckError } : answers[name];
    return { data: null, error: null, ...(answer ?? { error: { message: `no such function: ${name}` } }) };
  },
};

let handler: (req: Request) => Promise<Response>;
Object.assign(globalThis, {
  testClient: client,
  Deno: { serve: (h: typeof handler) => { handler = h; }, env: { get: () => undefined } },
});
const LIBRARY = "data:text/javascript,export const createClient = () => globalThis.testClient; export class SupabaseClient {}";
registerHooks({ resolve: (name, context, next) => (name.startsWith("https://esm.sh/") ? { url: LIBRARY, shortCircuit: true } : next(name, context)) });
await import("./index.ts");

const send = async (body: Args, token = "admin"): Promise<[number, { error?: string; result?: string }]> => {
  const res = await handler(new Request("http://x/must-sell-check", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ workerId: WORKER, claimId: CLAIM, ...body }),
  }));
  return [res.status, await res.json()];
};
const ACTIONS: Args[] = [{ action: "switch", on: true }, { action: "claim" }, { action: "save", reading: good }, { action: "problem", code: "captcha" }, { action: "nope" }];

test("a seller gets 403 on every action, and nothing reaches the database", async () => {
  for (const body of ACTIONS) assert.deepEqual(await send(body, "seller"), [403, { error: "Only an admin can check Must Sell products." }]);
  assert.equal((await send({ action: "claim" }, "nobody"))[0], 401);
  assert.deepEqual(calls, []);
});

test("a failed admin check is an outage, not a 403: the checker switches itself off on 403", async () => {
  adminCheckError = { message: "upstream timeout" };
  for (const body of ACTIONS) assert.equal((await send(body))[0], 500);
  assert.deepEqual(calls, []);
});

test("an admin can switch, claim, save and report", async () => {
  assert.deepEqual(await send({ action: "switch", on: true }), [200, { ok: true }]);
  assert.deepEqual(await send({ action: "claim" }), [200, { status: "off" }]);
  assert.deepEqual(await send({ action: "save", reading: good }), [200, { result: "saved" }]);
  assert.deepEqual(await send({ action: "problem", code: "captcha", message: "Solve it." }), [200, { result: "retry" }]);
  assert.deepEqual(calls.map(([name]) => name), ["must_sell_switch", "must_sell_claim", "must_sell_save", "must_sell_problem"]);
  assert.deepEqual(calls[3][1], { p_worker: WORKER, p_claim: CLAIM, p_code: "captcha", p_message: "Solve it." });
});

test("no usable brand list: 503, nothing saved or reported", async () => {
  for (const broken of [{ error: { message: "down" } }, { data: { exclusion_rules: { vero_brands: [{ brand: "Apple" }] } } }]) {
    brandList = broken;
    assert.equal((await send({ action: "save", reading: good }))[0], 503);
  }
  assert.deepEqual(calls, []);
});

test("a page that may not be shown is reported, not saved", async () => {
  answers.must_sell_problem = { data: "needs_you" };
  assert.deepEqual(await send({ action: "save", reading: { ...good, currency: "CAD" } }), [200, { result: "needs_you" }]);
  assert.deepEqual(calls, [["must_sell_problem", { p_worker: WORKER, p_claim: CLAIM, p_code: "not_usd", p_message: "Price shown in CAD, not US dollars." }]]);
});

test("the database refuses a reading: reported as page_failed. Any other error is not", async () => {
  answers.must_sell_save = { error: { message: "bad_reading" } };
  assert.deepEqual(await send({ action: "save", reading: good }), [200, { result: "retry" }]);
  assert.deepEqual(calls.map(([name, args]) => [name, args.p_code]), [["must_sell_save", undefined], ["must_sell_problem", "page_failed"]]);

  calls = [];
  answers.must_sell_save = { error: { message: "connection lost" } };
  assert.equal((await send({ action: "save", reading: good }))[0], 500);
  assert.deepEqual(calls.map(([name]) => name), ["must_sell_save"]);
});
