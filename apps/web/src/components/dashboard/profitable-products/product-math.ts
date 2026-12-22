import type { CatalogItem } from "./catalog";

/** eBay.com's rate for most categories; same figures as our profit calculator. */
export const EBAY_FEE_PERCENT = 13.6;
export const EBAY_FEE_FIXED = 0.3;

const NEW_FOR_DAYS = 14;
const DAY_MS = 86_400_000;

export interface ProfitBreakdown {
  salePrice: number;
  productCost: number;
  shipping: number;
  ebayFee: number;
  profit: number;
}

const cents = (n: number) => Math.round(n * 100) / 100;

/** Full breakdown at a given sale price, or null when the user's cost is unknown. */
export function breakdown(item: CatalogItem, salePrice: number = item.price): ProfitBreakdown | null {
  if (item.user_cost == null) return null;
  const ebayFee = salePrice > 0 ? cents((salePrice * EBAY_FEE_PERCENT) / 100 + EBAY_FEE_FIXED) : 0;
  return {
    salePrice,
    productCost: item.user_cost,
    shipping: item.shipping_cost,
    ebayFee,
    profit: cents(salePrice - item.user_cost - item.shipping_cost - ebayFee),
  };
}

/** Profit to show on a card: calculated when possible, else the admin's estimate. */
export function itemProfit(item: CatalogItem): number | null {
  const full = breakdown(item);
  if (full) return full.profit;
  return item.profit > 0 ? item.profit : null;
}

export function isNew(item: Pick<CatalogItem, "created_at">, now = Date.now()): boolean {
  return now - new Date(item.created_at).getTime() < NEW_FOR_DAYS * DAY_MS;
}

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** "3–5 days", or null when delivery time hasn't been entered. */
export function deliveryText(item: CatalogItem): string | null {
  const min = item.delivery_min_days;
  const max = item.delivery_max_days;
  if (min == null && max == null) return null;
  if (min == null || max == null || min === max) return days((max ?? min)!);
  return `${Math.min(min, max)}–${days(Math.max(min, max))}`;
}

export function handlingText(item: CatalogItem): string | null {
  if (item.handling_days == null) return null;
  return item.handling_days === 0 ? "Same day" : `Within ${days(item.handling_days)}`;
}

export function itemImages(item: CatalogItem): string[] {
  if (item.images?.length) return item.images;
  return item.image_url ? [item.image_url] : [];
}

/** Small version of a photo for cards. The full photo is the fallback. */
export function thumbUrl(url: string): string {
  if (url.includes("/storage/v1/object/public/product-images/catalog/")) {
    return url.replace(/\.(jpg|png|webp)$/, ".thumb.webp");
  }
  if (url.startsWith("https://images.unsplash.com/")) {
    const small = new URL(url);
    small.searchParams.set("w", "480");
    small.searchParams.set("q", "70");
    small.searchParams.set("auto", "format");
    return small.toString();
  }
  return url;
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const money = (n: number) => usd.format(n);

export type SortKey = "featured" | "newest" | "profit" | "price";

export interface CatalogFilters {
  search: string;
  category: string;
  country: string;
  inStockOnly: boolean;
  sort: SortKey;
}

/** Filter and sort. Sold-out products always come after ones that can be sold. */
export function selectProducts(items: CatalogItem[], f: CatalogFilters): CatalogItem[] {
  const words = f.search.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = items.filter((i) => {
    const text = `${i.title} ${i.sku ?? ""} ${i.category ?? ""}`.toLowerCase();
    return (
      words.every((w) => text.includes(w)) &&
      (f.category === "all" || i.category?.trim() === f.category) &&
      (f.country === "all" || i.country === f.country) &&
      (!f.inStockOnly || i.stock > 0)
    );
  });
  const by: Record<SortKey, (a: CatalogItem, b: CatalogItem) => number> = {
    featured: (a, b) => Number(b.is_must_sell) - Number(a.is_must_sell),
    newest: (a, b) => b.created_at.localeCompare(a.created_at),
    profit: (a, b) => (itemProfit(b) ?? -Infinity) - (itemProfit(a) ?? -Infinity) || 0,
    price: (a, b) => a.price - b.price,
  };
  return matches.sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0) || by[f.sort](a, b));
}
