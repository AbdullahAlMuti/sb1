import { describe, expect, it } from "vitest";
import { FEATURES, featureStatus, planBullets, planPatch } from "./features";

const starter = {
  max_listings: 500, max_auto_orders: 250, credits_per_month: 500, auto_orders_enabled: true, seo_enabled: true,
  feature_flags: { bulk_lister: true, price_monitoring: true, profitable_products: false, max_ebay_accounts: 1 },
  features: ["500 active listings", "250 auto-orders/mo", "500 AI credits/mo", "Bulk lister", "Price monitoring", "1 eBay account"],
};

describe("planBullets", () => {
  it("says what the plan includes and nothing it does not", () => {
    expect(planBullets(starter)).toEqual([
      "500 active listings", "250 auto-orders/mo", "500 AI credits/mo", "Bulk lister", "Price monitoring",
      "AI titles and descriptions", "1 eBay account",
    ]);
  });

  it("follows the switch, not the old text", () => {
    const text = planBullets({ ...starter, max_listings: 700, feature_flags: { ...starter.feature_flags, bulk_lister: false, profitable_products: true } });
    expect(text).toContain("700 active listings");
    expect(text).toContain("Profitable products");
    expect(text).not.toContain("500 active listings");
    expect(text).not.toContain("Bulk lister");
  });

  it("keeps lines that are not about a known feature", () => {
    expect(planBullets({ features: ["7-day full trial for $1", "Bulk lister"] })).toEqual(["7-day full trial for $1"]);
  });

  it("shows -1 as unlimited and drops auto orders when they are off", () => {
    expect(planBullets({ max_auto_orders: -1, auto_orders_enabled: true })).toEqual(["Unlimited auto-orders"]);
    expect(planBullets({ max_auto_orders: 250, auto_orders_enabled: false })).toEqual([]);
  });
});

describe("planPatch", () => {
  it("writes columns and flags where each value lives, keeping other flags", () => {
    expect(planPatch({ feature_flags: { bulk_lister: true, old: 1 } }, { max_listings: 9, ai_writer: false, profitable_products: true })).toEqual({
      max_listings: 9, seo_enabled: false, feature_flags: { bulk_lister: true, old: 1, profitable_products: true },
    });
  });

  it("leaves flags alone when none changed", () => {
    expect(planPatch({ feature_flags: { a: 1 } }, { max_listings: 9 })).toEqual({ max_listings: 9 });
  });
});

describe("featureStatus", () => {
  const me = { plan: starter, hasPlan: true };

  it("believes the server first", () => {
    expect(featureStatus("bulk_lister", { ...me, states: { bulk_lister: "paused" } })).toBe("paused");
    expect(featureStatus("profitable_products", { ...me, states: { profitable_products: "on" } })).toBe("on");
  });

  it("goes by the plan while the server has not answered", () => {
    expect(featureStatus("bulk_lister", me)).toBe("on");
    expect(featureStatus("profitable_products", me)).toBe("off");
    expect(featureStatus("auto_orders", { plan: { feature_flags: {} }, hasPlan: true })).toBe("on");
  });

  it("is off without a plan, and on for an admin", () => {
    expect(featureStatus("bulk_lister", { plan: starter, hasPlan: false })).toBe("off");
    expect(featureStatus("bulk_lister", { plan: null, hasPlan: true })).toBe("off");
    expect(featureStatus("no_such_feature", me)).toBe("off");
    expect(featureStatus("bulk_lister", { plan: null, hasPlan: false, isAdmin: true })).toBe("on");
  });
});

it("has one entry per key", () => {
  expect(new Set(FEATURES.map((f) => f.key)).size).toBe(FEATURES.length);
});
