import type { MenuEntry } from "@repo/config/ebayMenu";
import type { Device } from "@/modules/extension/devices";

/** The list with one item moved up (-1) or down (1). */
export function moved<T>(items: T[], from: number, by: -1 | 1): T[] {
  const to = from + by;
  if (to < 0 || to >= items.length) return items;
  const next = [...items];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

export const menuProblem = (menu: MenuEntry[]) =>
  menu.some((m) => !m.label.trim() || m.label.trim().length > 30) ? "Every page needs a name of 1 to 30 letters." : null;

export interface StartingPrices {
  profitMarginPercent: number;
  minimumProfit: number;
  shippingBuffer: number;
  fixedHandlingFee: number;
  marketplaceFeePercent: number;
  currencyBufferPercent: number;
  perOrderFee: number;
  roundingRule: string;
}
export type PriceKey = Exclude<keyof StartingPrices, "roundingRule">;
/** Numbers as typed, so "1." is not cleaned away while typing. */
export type PriceForm = Record<PriceKey, string> & { roundingRule: string };

export const PRICE_FIELDS: { key: PriceKey; label: string; hint: string; unit: "%" | "$"; most: number }[] = [
  { key: "profitMarginPercent", label: "Profit", hint: "What the seller keeps after costs and fees, as a share of the cost", unit: "%", most: 500 },
  { key: "minimumProfit", label: "Minimum profit", hint: "Cheap products still earn at least this much", unit: "$", most: 1000 },
  { key: "shippingBuffer", label: "Shipping reserve", hint: "Added to the cost of every product", unit: "$", most: 1000 },
  { key: "fixedHandlingFee", label: "Handling", hint: "Added to the cost of every product", unit: "$", most: 1000 },
  { key: "marketplaceFeePercent", label: "eBay fee", hint: "The share eBay keeps of each sale", unit: "%", most: 50 },
  { key: "perOrderFee", label: "eBay fee per order", hint: "The fixed amount eBay adds to each order", unit: "$", most: 10 },
  { key: "currencyBufferPercent", label: "Currency reserve", hint: "Covers exchange rate changes", unit: "%", most: 50 },
];

export const ROUNDING: { value: string; label: string }[] = [
  { value: "END_99", label: "End in .99" },
  { value: "END_95", label: "End in .95" },
  { value: "END_49", label: "End in .49" },
  { value: "ROUND_UP", label: "Round up to a whole dollar" },
  { value: "NONE", label: "Leave as calculated" },
];

export const toForm = (p: StartingPrices) =>
  Object.fromEntries([...PRICE_FIELDS.map(({ key }) => [key, String(p[key])]), ["roundingRule", p.roundingRule]]) as PriceForm;
export const fromForm = (f: PriceForm) =>
  Object.fromEntries([...PRICE_FIELDS.map(({ key }) => [key, Number(f[key])]), ["roundingRule", f.roundingRule]]) as unknown as StartingPrices;

export function priceProblem(form: PriceForm): string | null {
  const bad = PRICE_FIELDS.find(({ key, most }) => !/^\d+(\.\d{1,2})?$/.test(form[key].trim()) || Number(form[key]) > most);
  return bad ? `${bad.label} must be a number from 0 to ${bad.most}, with at most two decimals.` : null;
}

export interface ExtensionAccess {
  minimumVersion: string;
  pausedSuppliers: string[];
}
export const SUPPLIERS = [{ key: "amazon", label: "Amazon" }, { key: "walmart", label: "Walmart" }, { key: "aliexpress", label: "AliExpress" }];

export const versionProblem = (v: string) => (/^\d{1,4}(\.\d{1,4}){1,3}$/.test(v.trim()) ? null : "Write the version like 1.5.0.");

/** Is version `a` older than `b`? "1.10.0" is newer than "1.9.0". */
export function isOlder(a: string, b: string): boolean {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const diff = (x[i] || 0) - (y[i] || 0);
    if (diff !== 0) return diff < 0;
  }
  return false;
}

/** Connected devices that would have to update first. */
export const olderDevices = (devices: Device[], minimum: string) =>
  devices.filter((d) => d.status === "active" && !!d.extensionVersion && isOlder(d.extensionVersion, minimum)).length;
