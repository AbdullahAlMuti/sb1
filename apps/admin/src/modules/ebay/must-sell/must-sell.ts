import { formatDistanceStrict } from "date-fns";
import { checkRows, readPaste, type SupplierKey } from "@repo/marketplace-core/bulk-links";
import { type Tone } from "@/core/ui/StatusBadge";
import type { CheckerState } from "./useChecker";

export interface MustSellProduct {
  id: string;
  supplier: SupplierKey;
  supplier_item_id: string;
  url: string;
  title: string | null;
  images: string[];
  /** Empty: not known. */
  price_min: number | null;
  price_max: number | null;
  stock_state: "in_stock" | "out_of_stock" | null;
  stock_count: number | null;
  status: "reading" | "showing" | "out_of_stock" | "needs_you";
  reason: string | null;
  hidden: boolean;
  failed_checks: number;
  /** The last good reading. */
  last_checked_at: string | null;
  created_at: string;
  /** How many sellers listed it. */
  sellers: number;
}

export interface MustSellSettings {
  check_hours: number;
  /** The one computer that checks. Empty: checking is off. */
  worker_id: string | null;
  last_worked_at: string | null;
  pause_code: string | null;
  pause_message: string | null;
}

const DAY = 24 * 3_600_000;
const olderThan = (iso: string, ms: number, now: number) => now - Date.parse(iso) > ms;

/** The server hides a product from sellers after 7 days without a good reading. */
const isStale = (p: MustSellProduct, now: number) =>
  (p.status === "showing" || p.status === "out_of_stock") && (!p.last_checked_at || olderThan(p.last_checked_at, 7 * DAY, now));

export function statusOf(p: MustSellProduct, now = Date.now()): { label: string; tone: Tone } {
  if (p.hidden || isStale(p, now)) return { label: "Hidden", tone: "gray" };
  if (p.status === "showing") return { label: "Showing", tone: "green" };
  if (p.status === "out_of_stock") return { label: "Out of stock", tone: "gray" };
  if (p.status === "needs_you") return { label: "Needs you", tone: "red" };
  return { label: "Reading", tone: "blue" };
}

/** Why a product has its status, when that needs words. */
export function reasonOf(p: MustSellProduct, now = Date.now()): string | null {
  if (p.hidden) return null;
  if (isStale(p, now)) return "Not checked for 7 days. It comes back after the next check.";
  if (p.status === "needs_you") return p.reason ?? "The page could not be read.";
  if (p.status === "reading" && p.failed_checks > 0) return "The page could not be read. It is tried again.";
  if (p.status === "out_of_stock" && p.price_min == null) return "No price yet. Sellers see it when it is back in stock.";
  return null;
}

/** Only what the supplier's page said. */
export function stockText(p: MustSellProduct): string {
  if (p.stock_state === "out_of_stock") return "Out of stock";
  if (p.stock_state !== "in_stock") return "";
  return p.stock_count == null ? "In stock" : `${p.stock_count.toLocaleString("en-US")} left`;
}

const dollars = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });

export function priceText(p: MustSellProduct): string {
  if (p.price_min == null) return "";
  return p.price_max == null || p.price_max === p.price_min ? dollars(p.price_min) : `${dollars(p.price_min)} to ${dollars(p.price_max)}`;
}

export function ago(iso: string | null, now = Date.now()): string {
  if (!iso) return "";
  const then = Date.parse(iso);
  return now - then < 60_000 ? "just now" : `${formatDistanceStrict(then, now)} ago`;
}

/** The first check comes a few minutes after checking was switched on. */
const START_MS = 10 * 60_000;

/** The one thing that keeps prices from being checked. `startedAt`: when checking was switched on or continued on this page. */
export function checkerWarning(settings: MustSellSettings, now: number, products: Pick<MustSellProduct, "created_at" | "status" | "hidden">[], startedAt = 0): string | null {
  if (!settings.worker_id) {
    const unread = products.filter((p) => p.status === "reading" && !p.hidden).length;
    const what = !unread ? "Prices are not being checked."
      : unread === 1 ? "1 new product is not read yet, so sellers do not see it."
      : `${unread} new products are not read yet, so sellers do not see them.`;
    return `${what} Turn checking on, on one computer.`;
  }
  if (settings.pause_code) return settings.pause_message ?? "The supplier wants to check you are not a robot. Open the supplier's page, complete the check, then continue.";
  if (now - startedAt < START_MS) return null;
  // A new list has not been checked yet, and that is fine for a day.
  const since = settings.last_worked_at ?? products.map((p) => p.created_at).sort()[0];
  return products.length && olderThan(since, DAY, now) ? "Nothing was checked for a day. Open Chrome on the computer that checks prices." : null;
}

/** The settings, with a switch on this computer that is newer than the last read (`readAt`). */
export function withSwitch(settings: MustSellSettings, readAt: number, { on, switchedAt }: CheckerState): MustSellSettings {
  if (switchedAt === null || readAt > switchedAt) return settings;
  return { ...settings, worker_id: on ? settings.worker_id ?? "this computer" : null };
}

export const checkSoon = (settings: MustSellSettings) =>
  settings.worker_id && !settings.pause_code ? "It will be checked soon" : "It will be checked when checking is on again";

/** Added products must be read before sellers see them. This computer starts that, unless a computer does it already. */
export const startsHere = (settings: MustSellSettings, checker: CheckerState) => !settings.worker_id && checker.extension === "ready";

/** What happens with the products that were just added. */
export function afterAdding(settings: MustSellSettings, checker: CheckerState, now: number): string {
  const { asked, on, note } = checker;
  if (asked && !settings.pause_code) return "This computer starts reading the pages. Keep Chrome open.";
  if (asked) return "They are read after you press Continue above.";
  if (!settings.worker_id) return "Not read yet, so sellers do not see them. Turn on “This computer checks prices” above.";
  if (settings.pause_code) return "They are read after you press Continue above.";
  // The server keeps the name of a computer that stopped by itself, so a name alone is no promise.
  const isWorking = on ? note !== "offline"
    : !["signed_out", "not_admin", "offline"].includes(note ?? "") && !!settings.last_worked_at && !olderThan(settings.last_worked_at, DAY, now);
  if (!isWorking) return "They are read once the computer that checks prices works again. Until then sellers do not see them.";
  return "Each page is read in a minute or two, one after another. Then sellers see the product.";
}

/** What to know about the switch on this computer. `workerId`: the computer that checks, from the server. */
export function checkerNote(checker: CheckerState, workerId: string | null): string | null {
  const { extension, asked, error, on, note } = checker;
  if (extension === "looking") return "Looking for the extension…";
  if (extension === "missing") return "Install the SellerSuit extension on this computer first. If you have it, update it and refresh this page.";
  if (asked !== null) return `Turning ${asked ? "on" : "off"}. This can take a minute.`;
  if (error) return error;
  if (note === "not_admin") return "The extension uses an account that is not an admin. Refresh this page, then turn it on again.";
  if (note === "signed_out") return "The extension is signed out. Refresh this page, then turn it on again.";
  if (note === "offline") return on ? "No connection right now. It tries again every minute." : "It is off here, but SellerSuit could not be reached. Check your internet, then try again.";
  if (!on && workerId) return "Another computer checks the prices. Turn this on to use this computer instead.";
  return null;
}

export interface RefusedLink {
  input: string;
  reason: string;
}

/** The links in pasted text. Words around them are left out, links we cannot use come back with the reason. */
export function readLinks(text: string): { urls: string[]; refused: RefusedLink[] } {
  const rows = checkRows(readPaste(text), { queued: new Set(), listed: new Set() }).filter((r) => !/\s/.test(r.input) && /[./]/.test(r.input));
  return {
    urls: rows.filter((r) => r.state === "ready").map((r) => r.url!),
    refused: rows.filter((r) => r.state === "bad").map((r) => ({ input: r.input, reason: r.reason! })),
  };
}
