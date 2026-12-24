// Runs the function itself under Node 22+ (node --experimental-strip-types --test). The database is a stand-in.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { loadInto, makeWindow } from "../../../apps/extension/tests/helpers/load-global.js";

type Row = Record<string, unknown>;
type Failure = { message: string } | null;
type Handler = (req: Request) => Promise<Response>;

const product = {
  id: "a0000000-0000-4000-8000-000000000001", url: "https://www.amazon.com/dp/B000000001", supplier: "amazon", title: "Chair", image: "https://x/1.jpg",
  costMin: 18.4, costMax: 40, shippingCost: null, stock: "in_stock", stockCount: null, rating: 4.6, reviewCount: 120, variationCount: 3,
  change: null, checkedAt: "2026-12-23T10:00:00+00:00", sellers: null, listing: null,
};

let tables: Record<string, Row[]>;
let products: Row[];
/** Set: this table or database function fails. */
let failing: Record<string, Failure>;
let writes: string[];
let calls: [string, Row][];
let asked: number;
beforeEach(() => {
  tables = {
    user_pricing_settings: [],
    // Not the built-in starting prices.
    app_config: [{ key: "pricing_defaults", value: { profitMarginPercent: 31.5, minimumProfit: 6.35, marketplaceFeePercent: 12.9, roundingRule: "END_49" } }],
    user_roles: [{ user_id: "seller", role: "admin" }],
  };
  products = [product, { ...product, supplier: "walmart", shippingCost: 5 }];
  failing = {};
  writes = [];
  calls = [];
  asked = 1;
});

const client = {
  auth: { getUser: async (token: string) => ({ data: { user: ["seller", "starter"].includes(token) ? { id: token } : null } }) },
  from(table: string) {
    const filters: Row = {};
    const answer = () => {
      const rows = (tables[table] ?? []).filter((row) => Object.entries(filters).every(([column, value]) => row[column] === value));
      return { data: failing[table] ? null : rows, error: failing[table] ?? null };
    };
    const query = {
      select: () => query,
      order: () => query,
      is: () => query,
      eq: (column: string, value: unknown) => { filters[column] = value; return query; },
      maybeSingle: async () => ({ ...answer(), data: answer().data?.[0] ?? null }),
      upsert: async (rows: Row[]) => { writes.push(table); tables[table].push(...rows.map((row) => ({ ...row, updated_at: "2026-12-23" }))); return { error: null }; },
      then: (done: (result: unknown) => void) => done(answer()),
    };
    return query;
  },
  async rpc(name: string, args: Row) {
    calls.push([name, args]);
    if (failing[name]) return { data: null, error: failing[name] };
    if (name === "increment_rate_limit") return { data: asked, error: null };
    if (name === "has_feature") return { data: args.p_user_id === "seller" && args.p_feature_key === "top_selling_products", error: null };
    if (name === "must_sell_page") return { data: products, error: null };
    return { data: null, error: { message: `no such function: ${name}` } };
  },
};

const handlers: Handler[] = [];
Object.assign(globalThis, { testClient: client, Deno: { serve: (h: Handler) => handlers.push(h), env: { get: () => undefined } } });
const LIBRARY = "data:text/javascript,export const createClient = () => globalThis.testClient; export class SupabaseClient {}";
registerHooks({ resolve: (name, context, next) => (name.startsWith("https://esm.sh/") ? { url: LIBRARY, shortCircuit: true } : next(name, context)) });
await import("./index.ts");
await import("../pricing-rules-sync/index.ts");
const [mustSell, rulesSync] = handlers;

const ask = (token: string) => new Request("http://x/must-sell", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: "{}" });
// deno-lint-ignore no-explicit-any
const page = async (token = "seller"): Promise<[number, any]> => {
  const res = await mustSell(ask(token));
  return [res.status, await res.json()];
};

/** What the extension would ask for each product: its rules from pricing-rules-sync, its own code for the price. */
async function extensionPrices() {
  const res = await rulesSync(new Request("http://x/pricing-rules-sync", { headers: { Authorization: "Bearer seller" } }));
  assert.equal(res.status, 200);
  const rules = await res.json();
  const win = loadInto(loadInto(makeWindow(), "suppliers/core/pricing-core.js"), "common/pricing-apply.js");
  return products.map(({ supplier, costMin, costMax, shippingCost }) => [costMin, costMax].map((price) => {
    const item: Row = { price, shippingCost, currency: "USD" };
    win.SSPricingApply.applyWithRules(item, rules, supplier);
    return item.finalPrice;
  }));
}
// deno-lint-ignore no-explicit-any
const cardsOf = (body: any) => body.products.map((p: Row) => [p.ebayMin, p.ebayMax]);

test("only signed-in sellers with the feature get the page", async () => {
  assert.equal((await page("nobody"))[0], 401);
  assert.deepEqual(await page("starter"), [403, { error: "You do not have access to Must Sell." }]);
  assert.ok(!calls.some(([name]) => name === "must_sell_page"));
  assert.equal((await mustSell(new Request("http://x/must-sell"))).status, 405);
});

test("too many requests from one seller are refused before anything is read", async () => {
  asked = 31;
  assert.equal((await page())[0], 429);
  assert.deepEqual(calls.map(([name]) => name), ["increment_rate_limit"]);
});

test("a failed read is an outage: no 403, and no empty or unpriced page", async () => {
  for (const name of ["has_feature", "must_sell_page", "user_pricing_settings", "app_config"]) {
    failing = { [name]: { message: "upstream timeout" } };
    assert.deepEqual(await page(), [500, { error: "Must Sell is unavailable. Please try again." }], name);
  }
});

test("a card has everything the page shows, for the seller who asks", async () => {
  const [status, body] = await page();
  assert.equal(status, 200);
  const { shippingCost: _, ...shown } = product;
  const { ebayMin, ebayMax, profitMin, profitMax, ...rest } = body.products[0];
  assert.deepEqual(rest, { ...shown, shippingKnown: false, pricing: "ok" });
  for (const amount of [ebayMin, ebayMax, profitMin, profitMax]) assert.equal(typeof amount, "number");
  assert.equal(body.products[1].shippingKnown, true);
  assert.deepEqual(calls.at(-1), ["must_sell_page", { p_user_id: "seller" }]);
});

test("a seller without rules sees the extension's prices, and nothing is saved", async () => {
  const [, body] = await page();
  assert.deepEqual(writes, []);
  assert.deepEqual(cardsOf(body), await extensionPrices());
});

test("saved rules give the extension's prices too, and switched off stays off", async () => {
  const rule = {
    user_id: "seller", supplier_key: "amazon", is_enabled: true, rule_version: 4, profit_margin_percent: 20, minimum_profit: 3, shipping_buffer: 1.1, fixed_handling_fee: 0.45,
    marketplace_fee_percent: 13, currency_buffer_percent: 1.5, rounding_rule: "NONE", formula_version: 1, per_order_fee: 0.3, updated_at: "2026-12-01",
  };
  tables.user_pricing_settings = [rule, { ...rule, user_id: "other", profit_margin_percent: 90 }];
  const [, body] = await page();
  assert.deepEqual(cardsOf(body), await extensionPrices());

  tables.user_pricing_settings[0].is_enabled = false;
  const [, off] = await page();
  assert.equal(off.products[0].pricing, "off");
  assert.ok(!("ebayMin" in off.products[0]));
  assert.equal(off.products[1].pricing, "ok");
});
