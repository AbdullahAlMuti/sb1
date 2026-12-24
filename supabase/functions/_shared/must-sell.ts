// Must Sell: checks what the owner's extension read from a supplier page before it reaches the database,
// and works out a seller's own price for it.
// What the page did not say stays empty. Nothing is guessed.
import { UUID } from "./bulk-lister.ts";
import { matchVeroBrands } from "./listing-checks.ts";
import { computeFromRule, PricingError } from "./pricing-service.ts";

export interface Reading {
  title: string;
  images: string[];
  supplierIds: string[];
  /** Both empty: the page showed no price. */
  priceMin: number | null;
  priceMax: number | null;
  /** Empty: the page did not say. */
  shippingCost: number | null;
  stockState: "in_stock" | "out_of_stock";
  /** Empty: unknown. */
  stockCount: number | null;
  rating: number | null;
  reviewCount: number | null;
  variationCount: number | null;
}
export interface Problem {
  code: string;
  message: string;
}

/** Also used when the database refuses a reading. */
export const UNREADABLE: Problem = { code: "page_failed", message: "The page could not be read." };

export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** Without control characters and halves of an emoji: the database cannot store those. */
const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max).replace(/[\p{Cc}\p{Cs}]/gu, " ").trim() : "";
const list = (value: unknown, max: number): unknown[] => (Array.isArray(value) ? value.slice(0, max) : []);
const money = (value: unknown) => (typeof value === "number" && value >= 0 && value < 1e6 ? Math.round(value * 100) / 100 : null);
const count = (value: unknown, min: number, max: number) =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : null;

function photo(value: unknown): string | null {
  if (typeof value !== "string" || !URL.canParse(value)) return null;
  const { protocol, href } = new URL(value);
  return protocol === "https:" && href.length <= 1000 ? href : null;
}

function supplierId(value: unknown): string | null {
  const id = Number.isSafeInteger(value) ? String(value) : text(value, 100);
  return /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : null;
}

const known = <T>(values: (T | null)[], max: number): T[] => [...new Set(values.filter((v): v is T => v !== null))].slice(0, max);

/** The reading to save, or why this product cannot be shown to sellers. */
export function judgeReading(raw: unknown, brands: unknown): { reading: Reading } | { problem: Problem } {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const refuse = (code: string, message: string) => ({ problem: { code, message } });

  const title = text(r.title, 500);
  if (!title) return { problem: UNREADABLE };
  const stockState = r.stockState;
  if (stockState !== "in_stock" && stockState !== "out_of_stock") return refuse("page_failed", "The page did not say if it is in stock.");
  const inStock = stockState === "in_stock";

  const protectedNames = matchVeroBrands(title, brands).map((match) => match.brand);
  if (protectedNames.length) return refuse("brand", `Protected brand: ${protectedNames.join(", ")}.`);

  // Pages often do not name a condition. The lister takes that as new too.
  if (typeof (r.condition ?? "") !== "string") return refuse("page_failed", "The condition on the page could not be read.");
  const condition = text(r.condition, 40);
  if (condition && condition.toLowerCase() !== "new") return refuse("not_new", `Condition is ${condition}, not new.`);

  const currency = text(r.currency, 10).toUpperCase();
  const isCurrency = /^[A-Z]{3}$/.test(currency);
  if (isCurrency && currency !== "USD") return refuse("not_usd", `Price shown in ${currency}, not US dollars.`);

  if (inStock && r.stockCount === 0) return refuse("page_failed", "The page says in stock, but also that 0 are left.");

  // 0 is not a price, and half a range is not one either.
  const low = money(r.priceMin) || null;
  const high = money(r.priceMax) || null;
  const priced = low !== null && high !== null;
  if (priced && !isCurrency) return refuse("page_failed", "The page did not show the currency.");
  if (priced && high < low) return refuse("page_failed", "The prices on the page could not be read.");
  if (!priced && inStock) return refuse("no_price", "No price was found on the page.");

  // Sold out pages often show no photos. The database then keeps the old ones.
  const images = known(list(r.images, 200).map(photo), 24);
  if (!images.length && inStock) return refuse("photos", "No product photo was found on the page.");

  const rating = typeof r.rating === "number" && r.rating > 0 && r.rating <= 5 ? Math.round(r.rating * 100) / 100 : null;
  return {
    reading: {
      title,
      images,
      supplierIds: known(list(r.supplierIds, 5000).map(supplierId), 1000),
      priceMin: priced ? low : null,
      priceMax: priced ? high : null,
      // Without a currency it may be anything.
      shippingCost: isCurrency ? money(r.shippingCost) : null,
      stockState,
      stockCount: inStock ? count(r.stockCount, 1, 1e6) : null,
      rating,
      reviewCount: count(r.reviewCount, 0, 1e9),
      variationCount: count(r.variationCount, 1, 9999),
    },
  };
}

/** The arguments for must_sell_problem. A report without a reason still counts. */
export function problemArgs(body: { code?: unknown; message?: unknown }) {
  return {
    p_code: text(body.code, 40).replace(/[^a-z_]/g, "") || UNREADABLE.code,
    p_message: text(body.message, 500) || UNREADABLE.message,
  };
}

/** The owner's list from description_config. Null: it is there but cannot be used, so nothing may pass as checked. */
export function protectedBrands(config: { exclusion_rules?: unknown } | null): unknown[] | null {
  const rules = config?.exclusion_rules ?? {};
  if (typeof rules !== "object" || Array.isArray(rules)) return null;
  const brands = (rules as { vero_brands?: unknown }).vero_brands ?? [];
  // matchVeroBrands skips an entry that is not text, and its brand would pass.
  return Array.isArray(brands) && brands.every((brand) => typeof brand === "string") ? brands : null;
}

type SavedRule = Parameters<typeof computeFromRule>[0];
/** A seller's saved rule, or the default one, which was never saved. */
export type PricingRule = Omit<SavedRule, "id" | "updated_at">;

/** off: the seller switched pricing off for this supplier. error: the rule gives no price. */
export type CardPrices =
  | { pricing: "ok"; ebayMin: number; ebayMax: number; profitMin: number; profitMax: number }
  | { pricing: "off" | "error" };

/** One product as the seller's page gets it. */
export type MustSellProduct = CardPrices & {
  id: string;
  url: string;
  supplier: "amazon" | "walmart" | "aliexpress";
  title: string;
  /** Can be empty: sold out before a photo was read. */
  image: string;
  costMin: number;
  costMax: number;
  shippingKnown: boolean;
  stock: "in_stock" | "out_of_stock";
  stockCount: number | null;
  rating: number | null;
  reviewCount: number | null;
  variationCount: number | null;
  /** The price in the last 7 days. */
  change: "up" | "down" | null;
  checkedAt: string;
  /** Empty below 5. */
  sellers: number | null;
  /** The seller's own. */
  listing: "draft" | "live" | null;
};

/** The price the extension would ask, and the profit. Unknown shipping counts as 0, as it does there. */
export function cardPrices(
  rule: PricingRule,
  { supplier, priceMin, priceMax, shippingCost }: { supplier: string; priceMin: number; priceMax: number; shippingCost: number | null },
): CardPrices {
  try {
    const [low, high] = [priceMin, priceMax].map((supplierPrice) =>
      computeFromRule(rule as SavedRule, { supplierKey: supplier, supplierPrice, supplierShippingCost: shippingCost ?? 0 }));
    // Rounding can leave more profit on the cheaper one.
    const profits = [Number(low.profit), Number(high.profit)];
    return { pricing: "ok", ebayMin: Number(low.finalPrice), ebayMax: Number(high.finalPrice), profitMin: Math.min(...profits), profitMax: Math.max(...profits) };
  } catch (error) {
    return { pricing: error instanceof PricingError && error.code === "RULE_DISABLED" ? "off" : "error" };
  }
}
