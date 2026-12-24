import { formatDistanceStrict } from "date-fns";
import { count, draftLink, EXTENSION_PAGE, inLine, isBusy, isStranded, money, NO_COMPUTER, noteText, pauseOf, reasonOf, statusOf, type BulkItem, type BulkQueue } from "../bulk-lister/bulk-data";

export const PRICING_PAGE = "/dashboard/ebay/supplier-pricing";

/** One product from the must-sell function. The same shape as MustSellProduct in supabase/functions/_shared/must-sell.ts. */
export type MustSellProduct = {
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
  /** Empty: unknown. */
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
} & (
  | { pricing: "ok"; ebayMin: number; ebayMax: number; profitMin: number; profitMax: number }
  /** off: the seller switched pricing off for this supplier. error: the rule gives no price. */
  | { pricing: "off" | "error"; ebayMin?: undefined; ebayMax?: undefined; profitMin?: undefined; profitMax?: undefined }
);

export type Device = "ready" | "missing" | "old" | "phone" | "checking";
export type ButtonKind = "list" | "checking" | "waiting" | "busy" | "draft" | "listed" | "retry" | "check" | "off" | "get" | "update" | "phone";
export interface CardButton { kind: ButtonKind; label: string; note: string | null }

/** Chrome extensions do not run on phones and tablets. One that answers there works. */
export function deviceOf(extension: Exclude<Device, "phone">, { userAgent, maxTouchPoints }: Pick<Navigator, "userAgent" | "maxTouchPoints">): Device {
  // An iPad says it is a Mac, but a Mac has no touch screen.
  const phone = /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  return phone && (extension === "missing" || extension === "checking") ? "phone" : extension;
}

const time = (i: BulkItem) => Date.parse(i.created_at);
/** The seller's newest try with this product. */
export const itemOf = (p: MustSellProduct, items: BulkItem[]) =>
  items.filter((i) => i.must_sell_product_id === p.id).reduce<BulkItem | null>((newest, i) => (newest && time(newest) >= time(i) ? newest : i), null);

const mine = (i: BulkItem) => i.source === "must_sell";

function placeOf(item: BulkItem, items: BulkItem[]): string {
  const before = inLine(items).findIndex((i) => i.id === item.id);
  return before > 0 ? `${count(before + items.filter(isBusy).length, "product")} before this one` : "Next";
}

/** `sending`: clicked, but the server has not answered yet. */
export function buttonOf(p: MustSellProduct, items: BulkItem[], device: Device, sending = false): CardButton {
  const button = (kind: ButtonKind, label: string, note: string | null = null): CardButton => ({ kind, label, note });
  const item = itemOf(p, items);
  if (p.listing === "live") return button("listed", "In your listings", "Live");
  if (sending) return button("waiting", "Waiting");
  if (item?.status === "listed") return button("draft", "Open draft", "Saved on eBay. Publish it there.");
  if (item?.status === "queued") return button("waiting", "Waiting", placeOf(item, items));
  if (item && isBusy(item)) return button("busy", "Listing...", statusOf(item).label);
  if (item?.status === "needs_check") return button("check", "Check on eBay", reasonOf(item));
  // The server makes no second draft, so there is nothing to try again.
  if (p.listing === "draft") return button("listed", "In your listings", "Draft");
  if (p.stock === "out_of_stock") return button("off", "Out of stock");
  // It failed or was skipped.
  const why = item ? reasonOf(item) : null;
  if (device === "missing") return button("get", "Get the extension", why);
  if (device === "old") return button("update", "Update the extension", why);
  if (device === "phone") return button("phone", "Open on your computer", why);
  if (device === "checking") return button("checking", item ? "Try again" : "List it", why);
  return item ? button("retry", "Try again", why) : button("list", "List it");
}

/** Where a button that is a link goes. */
export function linkOf(kind: ButtonKind, item: BulkItem | null): string | null {
  if (kind === "draft" && item) return draftLink(item);
  return kind === "get" || kind === "update" ? EXTENSION_PAGE : null;
}

export const canTick = ({ kind }: Pick<CardButton, "kind">) => kind === "list" || kind === "retry";

const signed = (v: number) => (v < 0 ? `-${money(-v)}` : money(v));
/** Null: unknown. */
export function range(low: number | null | undefined, high: number | null | undefined): string | null {
  if (low == null || high == null) return null;
  return low === high ? signed(low) : `${signed(low)} to ${signed(high)}`;
}

/** What the card shows. The profit covers the lowest and the highest cost only, so it is an estimate. */
export function pricesOf(p: MustSellProduct, items: BulkItem[]): { cost: string | null; ebay: string | null; profit: string | null } {
  const item = itemOf(p, items);
  // The price can change between the card and the draft. The one that was used counts, and we do not know its profit.
  // With variations the lowest one is saved.
  const used = item && (item.status === "listed" || item.status === "uploading") && item.ebay_price ? item : null;
  const one = used?.variation_count === 1;
  if (used && !(one && used.supplier_price === p.costMin && used.ebay_price === p.ebayMin)) {
    const text = (price: number | null) => (price && !one ? `from ${money(price)}` : range(price, price));
    return { cost: text(used.supplier_price), ebay: text(used.ebay_price), profit: null };
  }
  const profit = range(p.profitMin, p.profitMax);
  return { cost: range(p.costMin, p.costMax), ebay: range(p.ebayMin, p.ebayMax), profit: profit && `about ${profit}` };
}

export function stockText(p: MustSellProduct): string {
  if (p.stock === "out_of_stock") return "Out of stock";
  if (!p.stockCount) return "In stock";
  const n = p.stockCount.toLocaleString("en-US");
  // Amazon only gives a number when few are left.
  return p.supplier === "amazon" ? `Only ${n} left` : `${n} in stock`;
}

export function checkedText(checkedAt: string, now = Date.now()): string {
  const then = Date.parse(checkedAt);
  return now - then < 60_000 ? "Checked just now" : `Checked ${formatDistanceStrict(then, now, { addSuffix: true })}`;
}

export type Sort = "profit" | "picks";
export interface View { search: string; supplier: string; sort: Sort }
/** The products come in the owner's order. That order stays within the same profit. */
export function shown(products: MustSellProduct[], { search, supplier, sort }: View): MustSellProduct[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const soldOut = (p: MustSellProduct) => Number(p.stock === "out_of_stock");
  const profit = (p: MustSellProduct) => p.profitMin ?? -1e9;
  return products
    .filter((p) => (supplier === "all" || p.supplier === supplier) && words.every((w) => p.title.toLowerCase().includes(w)))
    .sort((a, b) => soldOut(a) - soldOut(b) || (sort === "profit" ? profit(b) - profit(a) : 0));
}

interface Worker { on?: boolean; note?: string | null }
/** This browser's extension did not start when it was asked to, and what was known at that moment. */
export interface Slept { worker: Worker | null; seenAt: string | null }
/** It started late, or another computer does the work. An old answer proves nothing. */
const wokeAfter = (slept: Slept, queue: BulkQueue, worker: Worker | null) =>
  (worker !== slept.worker && worker?.on === true && !worker.note) || Date.parse(queue.seen_at ?? "") > (Date.parse(slept.seenAt ?? "") || 0);

export interface Notice { title: string; text: string; button: string; next: BulkItem | null }
/** The one message at the top, when Must Sell products wait and nothing works on them. */
export function noticeOf(queue: BulkQueue | null, items: BulkItem[], worker: Worker | null, slept: Slept | null, now = Date.now()): Notice | null {
  const waiting = inLine(items).filter(mine);
  const next = waiting[0] ?? null;
  const busy = items.some(isBusy);
  if (queue?.state === "running") {
    const stopped = !busy && ((slept && !wokeAfter(slept, queue, worker)) || (worker?.on === false && !!worker.note));
    const open = next || items.some((i) => mine(i) && isBusy(i));
    return open && (stopped || isStranded(queue, now)) ? { ...NO_COMPUTER, text: noteText(worker?.note) ?? NO_COMPUTER.text, button: "Continue", next } : null;
  }
  if (!next) return null;
  if (queue?.state === "paused") return { ...pauseOf(queue), next };
  return { title: `${count(waiting.length, "product is", "products are")} waiting`, text: "Nothing is being listed yet.", button: "Continue", next };
}

const says = (error: unknown, code: string) => String((error as { message?: unknown } | null)?.message).includes(code);
export function sorryOf(error: unknown): string {
  if (says(error, "not_allowed")) return "Your plan does not include one-click listing.";
  if (says(error, "queue_full")) return "Your queue is full, so nothing was added. Wait until some products are done, then try again.";
  return "That didn’t work. Try again.";
}

export interface ListAnswer { added: number; unavailable: string[] }
interface Read { fetchStatus: string; isError: boolean; data?: { items: BulkItem[] } }
type Refresh = (options?: { cancelRefetch?: boolean }) => Promise<Read>;

/**
 * Reads the queue again and waits until that answer is here. When a newer read cancels this one, React Query answers
 * with the old items at once. The newer read is the one to wait for then.
 */
export async function readAgain(refresh: Refresh): Promise<Read> {
  let read = await refresh();
  // The limit is for a read that was thrown away, such as at sign-out: it never ends.
  for (let i = 0; i < 5 && read.fetchStatus !== "idle"; i++) read = await refresh({ cancelRefetch: false });
  return read;
}

interface ClickSteps {
  list: (ids: string[], acceptRules: boolean) => Promise<ListAnswer>;
  wake: () => Promise<unknown>;
  askRules: (ids: string[]) => void;
  refresh: Refresh;
  /** `read`: the queue as it was after the answer. */
  done: (ids: string[], answer: ListAnswer, read: Read) => Promise<void>;
  failed: (error: unknown) => void;
  /** The cards show the queue again. Never before the queue was read, or a card offers "List it" for a product that waits. */
  release: (ids: string[]) => void;
}

/** Sends clicks one after another, in their order, and wakes the extension after them. No ids: "Continue". */
export function clickLine({ list, wake, askRules, refresh, done, failed, release }: ClickSteps) {
  let line: Promise<void> = Promise.resolve();
  let agreed = false;
  let waking: Promise<unknown> = Promise.resolve();
  let wakeWaits = false;

  // The extension answers one question at a time. A click during that needs one more, because the run may just have ended.
  const wakeNext = () => {
    if (wakeWaits) return;
    wakeWaits = true;
    waking = waking.then(() => {
      wakeWaits = false;
      return wake();
    });
  };

  const send = async (ids: string[]): Promise<void> => {
    const accept = agreed;
    try {
      const answer = await list(ids, accept);
      if (!ids.length || answer.added > 0) wakeNext();
      await done(ids, answer, await readAgain(refresh));
    } catch (error) {
      if (says(error, "rules_not_accepted")) {
        // The seller agreed while this click was on its way.
        if (agreed && !accept) return send(ids);
        askRules(ids);
      } else {
        failed(error);
        await readAgain(refresh);
      }
    }
    release(ids);
  };

  return {
    click: (ids: string[], acceptRules = false) => {
      agreed ||= acceptRules;
      line = line.then(() => send(ids));
      return line;
    },
  };
}
