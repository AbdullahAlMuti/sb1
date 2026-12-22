import { describe, expect, it } from "vitest";
import type { CatalogItem } from "./catalog";
import { breakdown, deliveryText, isNew, itemProfit, selectProducts, thumbUrl } from "./product-math";

const item = (over: Partial<CatalogItem> = {}): CatalogItem => ({
  id: "1", title: "Desk Lamp", description: null, image_url: null, price: 25, shipping_cost: 3, profit: 0,
  stock: 5, sku: "L1", country: "US", category: "Home", created_at: "2026-12-01T00:00:00Z", is_must_sell: false, ...over,
});
const all = { search: "", category: "all", country: "all", inStockOnly: false, sort: "featured" as const };

describe("profit", () => {
  it("subtracts cost, shipping and the eBay fee", () => {
    expect(breakdown(item({ user_cost: 10 }))).toEqual({ salePrice: 25, productCost: 10, shipping: 3, ebayFee: 3.7, profit: 8.3 });
  });
  it("can show a loss at a lower price", () => {
    expect(breakdown(item({ user_cost: 10 }), 12)!.profit).toBeLessThan(0);
  });
  it("uses the admin estimate only when cost is unknown", () => {
    expect(itemProfit(item({ profit: 9 }))).toBe(9);
    expect(itemProfit(item({ profit: 9, user_cost: 10 }))).toBe(8.3);
    expect(itemProfit(item())).toBeNull();
  });
});

describe("facts", () => {
  it("only states a delivery time that was entered", () => {
    expect(deliveryText(item())).toBeNull();
    expect(deliveryText(item({ delivery_min_days: 3, delivery_max_days: 5 }))).toBe("3–5 days");
    expect(deliveryText(item({ delivery_max_days: 1 }))).toBe("1 day");
  });
  it("marks products new for 14 days", () => {
    expect(isNew(item(), Date.parse("2026-12-10T00:00:00Z"))).toBe(true);
    expect(isNew(item(), Date.parse("2026-12-20T00:00:00Z"))).toBe(false);
  });
  it("uses small photos only for hosts that have them", () => {
    const own = "https://x.supabase.co/storage/v1/object/public/product-images/catalog/a1.jpg";
    expect(thumbUrl(own)).toBe(own.replace(".jpg", ".thumb.webp"));
    expect(new URL(thumbUrl("https://images.unsplash.com/photo-1?w=2000")).searchParams.get("w")).toBe("480");
    expect(thumbUrl("https://example.com/a.jpg")).toBe("https://example.com/a.jpg");
  });
});

describe("selectProducts", () => {
  it("puts sold-out products last whatever the sort", () => {
    const out = selectProducts([item({ id: "a", stock: 0, price: 1 }), item({ id: "b" })], { ...all, sort: "price" });
    expect(out.map((i) => i.id)).toEqual(["b", "a"]);
  });
  it("searches title, SKU and category and filters", () => {
    const list = [item({ id: "a" }), item({ id: "b", title: "Drill", sku: "D9", category: "Tools", stock: 0 })];
    expect(selectProducts(list, { ...all, search: "d9 tools" }).map((i) => i.id)).toEqual(["b"]);
    expect(selectProducts(list, { ...all, inStockOnly: true }).map((i) => i.id)).toEqual(["a"]);
  });
});
