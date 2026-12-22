/**
 * Everything a plan can include, in the order customers read it.
 *
 * The admin Features table, the plan cards and the page gates all come from
 * this list. The rule itself lives in the database (public.feature_state);
 * keep the switch keys here in step with it.
 */
export type SwitchKey =
  | "auto_orders"
  | "ai_writer"
  | "bulk_lister"
  | "price_monitoring"
  | "top_selling_products"
  | "ai_product_research"
  | "profitable_products";

/** The parts of a plan row that say what it includes. */
export interface PlanRules {
  max_listings?: number | null;
  max_auto_orders?: number | null;
  credits_per_month?: number | null;
  auto_orders_enabled?: boolean | null;
  seo_enabled?: boolean | null;
  feature_flags?: Record<string, unknown> | null;
}

type Column = "max_listings" | "max_auto_orders" | "credits_per_month" | "auto_orders_enabled" | "seo_enabled";

interface Base {
  key: string;
  label: string;
  hint: string;
  /** Plan column that holds the value; without one it is in `feature_flags`. */
  column?: Column;
  /** Finds the same promise in older, hand-written plan text. */
  matches: RegExp;
}
export interface SwitchFeature extends Base { kind: "switch"; key: SwitchKey }
/** Only changes what the plan card says; nothing in the product checks it. */
export interface PromiseFeature extends Base { kind: "promise" }
export interface LimitFeature extends Base { kind: "limit"; enforced: boolean; text: (value: string, amount: number) => string }
export type Feature = SwitchFeature | PromiseFeature | LimitFeature;

export const FEATURES: Feature[] = [
  { kind: "limit", key: "max_listings", column: "max_listings", label: "Active listings", hint: "Most live eBay listings at once", enforced: true, matches: /active listings|^[\d,]+ listings/i, text: (v) => `${v} active listings` },
  { kind: "limit", key: "max_auto_orders", column: "max_auto_orders", label: "Auto orders per month", hint: "Shown on the plan card only. Orders are not counted yet.", enforced: false, matches: /auto[- ]orders?/i, text: (v, n) => (n === -1 ? "Unlimited auto-orders" : `${v} auto-orders/mo`) },
  { kind: "limit", key: "credits_per_month", column: "credits_per_month", label: "AI credits per month", hint: "Each listing or AI text uses credits", enforced: true, matches: /credits/i, text: (v) => `${v} AI credits/mo` },
  { kind: "switch", key: "ai_product_research", label: "AI product research", hint: "Product Research page", matches: /product research/i },
  { kind: "switch", key: "profitable_products", label: "Profitable products", hint: "Profitable Products page", matches: /profitable products/i },
  { kind: "promise", key: "priority_support", label: "Priority support + onboarding", hint: "Shown on the plan card only", matches: /priority support/i },
  { kind: "switch", key: "bulk_lister", label: "Bulk lister", hint: "Bulk Lister page", matches: /bulk lister/i },
  { kind: "switch", key: "price_monitoring", label: "Price monitoring", hint: "Price and stock alerts", matches: /price monitoring/i },
  { kind: "switch", key: "top_selling_products", label: "Top selling products", hint: "Must Sell page", matches: /top selling/i },
  { kind: "switch", key: "ai_writer", column: "seo_enabled", label: "AI titles and descriptions", hint: "In the extension", matches: /ai (titles?|descriptions?)/i },
  { kind: "switch", key: "auto_orders", column: "auto_orders_enabled", label: "Auto orders", hint: "Order sync and the Auto Orders page", matches: /^$/ },
  { kind: "limit", key: "max_ebay_accounts", label: "eBay accounts", hint: "Shown on the plan card only", enforced: false, matches: /ebay accounts?/i, text: (v, n) => `${v} eBay account${n === 1 ? "" : "s"}` },
];

export const SWITCHES = FEATURES.filter((f): f is SwitchFeature => f.kind === "switch");

export type FeatureStatus = "on" | "off" | "paused";

/**
 * May the signed-in customer use this feature? `states` is the server's answer
 * (my_features). Until it is there, the plan they are on decides; the server
 * still refuses whatever it should.
 */
export function featureStatus(
  key: string,
  { states, plan, hasPlan, isAdmin }: { states?: Record<string, FeatureStatus> | null; plan?: PlanRules | null; hasPlan: boolean; isAdmin?: boolean },
): FeatureStatus {
  if (isAdmin) return "on";
  if (states?.[key]) return states[key];
  const feature = FEATURES.find((f) => f.key === key);
  if (!feature || !plan || !hasPlan) return "off";
  // check-subscription does not send the plan's columns, and every plan has these on.
  if (feature.column && plan[feature.column] === undefined) return "on";
  return planHas(plan, feature) ? "on" : "off";
}

export const featureLabel = (key: string) => FEATURES.find((f) => f.key === key)?.label ?? key;

const stored = (plan: PlanRules, f: Feature): unknown => (f.column ? plan[f.column] : plan.feature_flags?.[f.key]);

export const planHas = (plan: PlanRules, f: Feature): boolean => stored(plan, f) === true;
export const planLimit = (plan: PlanRules, f: Feature): number => Number(stored(plan, f)) || 0;

/** The change to save on a plan row for new values, keeping its other flags. */
export function planPatch(plan: PlanRules, values: Record<string, boolean | number>): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  const flags: Record<string, unknown> = {};
  for (const f of FEATURES) {
    if (!(f.key in values)) continue;
    if (f.column) patch[f.column] = values[f.key];
    else flags[f.key] = values[f.key];
  }
  if (Object.keys(flags).length) patch.feature_flags = { ...plan.feature_flags, ...flags };
  return patch;
}

/** What a plan card says: any extra lines typed by hand, then what the plan really includes. */
export function planBullets(plan: PlanRules & { features?: string[] | null }): string[] {
  const extra = (plan.features ?? []).filter((line) => !FEATURES.some((f) => f.matches.test(line)));
  const ordersOn = plan.auto_orders_enabled !== false;
  const real = FEATURES.flatMap((f) => {
    if (f.kind !== "limit") return planHas(plan, f) && f.key !== "auto_orders" ? [f.label] : [];
    const n = planLimit(plan, f);
    if (n === 0 || (f.key === "max_auto_orders" && !ordersOn)) return [];
    return [f.text(n === -1 ? "Unlimited" : n.toLocaleString("en-US"), n)];
  });
  return [...extra, ...real];
}
