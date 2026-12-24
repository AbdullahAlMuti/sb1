import type { Database } from "@repo/types/supabase";
import type { SupplierKey } from "@repo/marketplace-core/bulk-links";

export type BulkItem = Database["public"]["Tables"]["bulk_job_items"]["Row"];
export type BulkQueue = Database["public"]["Tables"]["bulk_queues"]["Row"];
export type Tone = "good" | "warn" | "bad" | "busy" | "plain";
export interface Overrides { title?: string; price?: number; sku?: string }

export const WAITING_LIMIT = 200;
export const PACE = [
  { value: 15, label: "15 seconds" },
  { value: 30, label: "30 seconds" },
  { value: 60, label: "1 minute" },
  { value: 300, label: "5 minutes" },
];
export const SUPPLIER_NAME: Record<SupplierKey, string> = { amazon: "Amazon", walmart: "Walmart", aliexpress: "AliExpress" };
export const supplierName = (key: string | null | undefined) => SUPPLIER_NAME[key as SupplierKey] ?? "Supplier";
export const EBAY_DRAFTS = "https://www.ebay.com/sh/lst/drafts";
export const EXTENSION_PAGE = "/dashboard/ebay/extension";

export const money = (v: number | null | undefined) => (v == null ? "" : `$${v.toFixed(2)}`);
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
export const overridesOf = (item: BulkItem) => (item.draft_overrides ?? {}) as Overrides;
export const nameOf = (item: BulkItem) => overridesOf(item).title || item.title || `${supplierName(item.supplier)} product ${item.supplier_item_id ?? ""}`.trim();

const STATUS: Record<string, { tone: Tone; label: string }> = {
  queued: { tone: "plain", label: "Waiting" },
  scraping: { tone: "busy", label: "Reading the product" },
  uploading: { tone: "busy", label: "Saving the draft on eBay" },
  listed: { tone: "good", label: "Draft saved" },
  failed: { tone: "bad", label: "Not listed" },
  skipped: { tone: "plain", label: "Skipped" },
  needs_check: { tone: "warn", label: "Check on eBay" },
};
export const statusOf = (item: BulkItem) =>
  item.status === "listed" && item.error_code === "not_saved" ? { tone: "warn" as Tone, label: "Draft saved" } : STATUS[item.status] ?? STATUS.failed;

export const isBusy = (i: BulkItem) => i.status === "scraping" || i.status === "uploading";
const isWaiting = (i: BulkItem) => i.status === "queued" || isBusy(i);
const time = (i: BulkItem) => Date.parse(i.created_at);
const picked = (i: BulkItem) => i.source === "must_sell";
/** Waiting items in the order bulk_claim hands them out. */
export const inLine = (items: BulkItem[]) => items.filter((i) => i.status === "queued")
  .sort((a, b) => Number(picked(b)) - Number(picked(a)) || a.position - b.position || time(a) - time(b) || (a.id < b.id ? -1 : 1));
/** Links that are added now are listed without a new Start. A run from the Must Sell page leaves them waiting. */
export const takesNewLinks = (queue: BulkQueue | null) =>
  queue?.state === "paused" || (queue?.state === "running" && queue.scope !== "must_sell");
/** Never "try again" for an open question: that is how a second draft is made. */
export const reasonOf = (i: BulkItem) =>
  i.status === "needs_check" ? "The connection stopped while eBay was saving this draft. Look in your eBay drafts before you list it again." : i.error;
export const needsSeller = (i: BulkItem) => i.status === "needs_check" || i.status === "failed" || i.status === "skipped";
/** A broken or repeated link gives the same result every time. */
export const canRetry = (i: BulkItem) => (i.status === "failed" || i.status === "skipped") && i.error_code !== "bad_link" && i.error_code !== "repeated";
export const canEdit = (i: BulkItem) => i.status === "queued" || canRetry(i);
export const canRemove = (i: BulkItem) => !isBusy(i);

export function draftLink(item: BulkItem): string {
  return item.ebay_draft_id && /^\d+$/.test(item.ebay_draft_id)
    ? `https://www.ebay.com/lstng?draftId=${item.ebay_draft_id}&mode=AddItem`
    : EBAY_DRAFTS;
}

/** This run: what is still open, and what ended since it began. The rest is from earlier runs. */
export function splitRun(items: BulkItem[], queue: BulkQueue | null) {
  const began = queue?.started_at ? Date.parse(queue.started_at) : Infinity;
  const inRun = (i: BulkItem) => isWaiting(i) || (i.finished_at !== null && Date.parse(i.finished_at) >= began);
  return { run: items.filter(inRun), earlier: items.filter((i) => !inRun(i)) };
}

export function tally(items: BulkItem[]) {
  const n = (test: (i: BulkItem) => boolean) => items.filter(test).length;
  const saved = n((i) => i.status === "listed");
  const check = n((i) => i.status === "needs_check");
  const not = n((i) => i.status === "failed" || i.status === "skipped");
  return { total: items.length, saved, check, not, waiting: n(isWaiting), done: saved + check + not };
}

/** No browser has worked on a running queue for a while. */
export function isStranded(queue: BulkQueue | null, now = Date.now()): boolean {
  if (queue?.state !== "running") return false;
  const last = Math.max(...[queue.seen_at, queue.next_item_at, queue.updated_at].map((t) => (t ? Date.parse(t) : 0)));
  return now - last > 180_000;
}

export const NO_COMPUTER = { title: "No computer is working on your list", text: "Chrome may have been closed or your computer asleep. Nothing is lost. Continue here to go on." };

const PAUSES: Record<string, { title: string; text: string; button?: string }> = {
  seller: { title: "Paused", text: "Waiting products are safe. Continue whenever you like." },
  captcha: { title: "The supplier wants to check you are not a robot", text: "Open the supplier’s page, complete the check, then continue. The product went back to waiting.", button: "I’ve done it, continue" },
  ebay_signed_out: { title: "You are signed out of eBay", text: "Sign in on eBay.com in this browser, then continue. The product went back to waiting." },
  ebay_limit: { title: "eBay’s selling limit is reached", text: "Ask eBay for a higher limit, or continue later." },
  limit: { title: "Your plan has no listings or credits left", text: "Upgrade your plan or wait for the next month, then continue." },
  window_closed: { title: "The SellerSuit window was closed", text: "Supplier and eBay pages open in that window. Continue to open it again." },
  repeated_errors: { title: "Five products in a row did not work", text: "We stopped so the rest is not wasted. Read the reasons below, then continue." },
  update_extension: { title: "Update your SellerSuit extension", text: "This version is too old for the Bulk Lister. Update it, refresh this page, then continue." },
  not_allowed: { title: "Your plan does not include the Bulk Lister", text: "Your products stay here. Upgrade to continue." },
  supplier_paused: { title: "This supplier is paused for now", text: "We are fixing a problem with it. Your products stay here." },
};
export function pauseOf(queue: BulkQueue) {
  const known = PAUSES[queue.pause_code ?? "seller"] ?? PAUSES.seller;
  // The worker's own text names the supplier.
  return { button: "Continue", ...known, text: queue.pause_message || known.text };
}

const NOTES: Record<string, string> = {
  signed_out: "The extension was signed out of SellerSuit. Keep this page open for a moment, then continue.",
  account_changed: "The extension is signed in to another SellerSuit account. Sign out of the extension, refresh this page, then continue.",
  offline: "The extension cannot reach SellerSuit. It tries again every minute.",
  busy: "Another computer is working on your list. This one takes over if that stops.",
};
export const noteText = (note: string | null | undefined) => (note ? NOTES[note] ?? null : null);

export function itemsToRetry(items: BulkItem[]): string[] {
  // These end the same way until the seller changes a price or a title.
  const pointless = new Set(["below_cost", "brand", "duplicate", "not_new"]);
  return items.filter((i) => canRetry(i) && !pointless.has(i.error_code ?? "")).map((i) => i.id);
}

function cell(value: string | number | null | undefined): string {
  if (value == null) return "";
  if (typeof value === "number") return String(value);
  // A leading = + - or @ would run as a formula in a spreadsheet.
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${text.replace(/"/g, '""')}"`;
}

export function reportCsv(items: BulkItem[]): string {
  const head = ["Supplier link", "Title", "Result", "Reason", "Supplier price", "eBay price", "SKU", "eBay draft", "Finished"];
  const lines = items.map((i) => [
    i.supplier_url, nameOf(i), statusOf(i).label, reasonOf(i), i.supplier_price, i.ebay_price ?? overridesOf(i).price, i.sku ?? overridesOf(i).sku,
    i.status === "listed" ? draftLink(i) : null, i.finished_at,
  ].map(cell).join(","));
  return [head.map(cell).join(","), ...lines].join("\r\n");
}

export const SAMPLE_CSV = [
  "url,title,price,sku",
  "https://www.amazon.com/dp/B0XXXXXXXX,My own title (you can leave it empty),29.99,SHELF-1",
  "https://www.walmart.com/ip/1234567890,,,",
].join("\r\n");

export function saveFile(text: string, name: string) {
  // The mark at the start tells Excel the text is UTF-8.
  const url = URL.createObjectURL(new Blob(["\ufeff", text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
