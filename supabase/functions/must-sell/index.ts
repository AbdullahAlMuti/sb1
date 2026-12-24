// The seller's Must Sell page: every visible product, with this seller's own eBay price, profit and listing.
// It only reads. A seller without pricing rules gets the defaults the extension uses, and they are not saved here.
import { resolveExtensionCors } from "../_shared/cors.ts";
import { createServiceClient, verifyWebUser } from "../_shared/extension-session.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rate-limit.ts";
import { cardPrices, type MustSellProduct, type PricingRule } from "../_shared/must-sell.ts";
import { defaultRuleForSupplier, readStartingPrices } from "../_shared/pricing-service.ts";

const RULE_COLUMNS =
  "supplier_key, is_enabled, rule_version, profit_margin_percent, minimum_profit, shipping_buffer, fixed_handling_fee, " +
  "marketplace_fee_percent, currency_buffer_percent, rounding_rule, formula_version, per_order_fee";

/** What must_sell_page gives. */
type PageRow = Omit<MustSellProduct, "shippingKnown" | "pricing"> & { shippingCost: number | null };

/** A database client that has this one row. */
const holding = (row: unknown) => {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: row, error: null }) };
  return { from: () => query };
};

Deno.serve(async (req) => {
  const headers = resolveExtensionCors(req);
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { ...headers, "Content-Type": "application/json" } });

  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabase = createServiceClient();
  let userId: string;
  try {
    userId = (await verifyWebUser(supabase, req)).id;
  } catch {
    return json({ error: "Please sign in again." }, 401);
  }

  // deno-lint-ignore no-explicit-any
  const read = async (name: string, query: PromiseLike<{ data: any; error: { message: string } | null }>): Promise<any> => {
    const { data, error } = await query;
    if (error) throw new Error(`${name}: ${error.message}`);
    return data;
  };

  try {
    const limit = await checkRateLimit(supabase, { bucket: "must-sell:user", key: userId, limit: 30, windowSeconds: 60 });
    if (!limit.allowed) return rateLimitResponse(limit, headers);
    // Not hasFeature(): it says no when the read fails, and a paying seller would be told to upgrade.
    const allowed = await read("has_feature", supabase.rpc("has_feature", { p_user_id: userId, p_feature_key: "top_selling_products" }));
    if (allowed !== true) return json({ error: "You do not have access to Must Sell." }, 403);

    const [rows, saved]: [PageRow[], PricingRule[]] = await Promise.all([
      read("must_sell_page", supabase.rpc("must_sell_page", { p_user_id: userId })),
      read("user_pricing_settings", supabase.from("user_pricing_settings").select(RULE_COLUMNS).eq("user_id", userId)),
    ]);

    const rules = new Map(saved.map((rule) => [rule.supplier_key, rule]));
    const missing = new Set(rows.map((row) => row.supplier).filter((supplier) => !rules.has(supplier)));
    if (missing.size) {
      // readStartingPrices gives the built-in prices when its read fails, and those are not this seller's.
      // So the row is read here, where a failure is an outage, and handed over.
      const row = await read("app_config", supabase.from("app_config").select("value").eq("key", "pricing_defaults").maybeSingle());
      const start = await readStartingPrices(holding(row));
      for (const supplier of missing) rules.set(supplier, defaultRuleForSupplier(userId, supplier, start));
    }

    const products: MustSellProduct[] = rows.map(({ shippingCost, ...row }) => ({
      ...row,
      shippingKnown: shippingCost !== null,
      ...cardPrices(rules.get(row.supplier)!, { supplier: row.supplier, priceMin: row.costMin, priceMax: row.costMax, shippingCost }),
    }));
    return json({ products });
  } catch (error) {
    console.error("[must-sell] failed", error instanceof Error ? error.message : error);
    return json({ error: "Must Sell is unavailable. Please try again." }, 500);
  }
});
