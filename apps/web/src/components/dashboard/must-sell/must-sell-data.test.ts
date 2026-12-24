import { afterEach, describe, expect, it } from "vitest";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import type { BulkItem, BulkQueue } from "../bulk-lister/bulk-data";
import {
  buttonOf, clickLine, deviceOf, canTick, noticeOf, pricesOf, range, shown, sorryOf, stockText, type ListAnswer, type MustSellProduct, type Slept,
} from "./must-sell-data";

const at = (minutes: number) => new Date(Date.UTC(2027, 0, 1, 12, minutes)).toISOString();
const product = (patch: Partial<MustSellProduct> = {}) => ({
  id: "p1", url: "https://www.amazon.com/dp/B0", supplier: "amazon", title: "Desk lamp", image: "", costMin: 18.4, costMax: 18.4, shippingKnown: true,
  stock: "in_stock", stockCount: null, rating: null, reviewCount: null, variationCount: null, change: null, checkedAt: at(0), sellers: null, listing: null,
  pricing: "ok", ebayMin: 29.99, ebayMax: 29.99, profitMin: 7.21, profitMax: 7.21, ...patch,
}) as MustSellProduct;
const item = (patch: Partial<BulkItem> = {}) => ({
  id: "i1", must_sell_product_id: "p1", source: "must_sell", status: "queued", position: 10, created_at: at(0), draft_overrides: {}, supplier: "amazon",
  supplier_url: "https://www.amazon.com/dp/B0", supplier_price: null, ebay_price: null, variation_count: null, error: null, error_code: null, ...patch,
}) as BulkItem;
const other = (id: string, position: number, patch: Partial<BulkItem> = {}) => item({ id, must_sell_product_id: id, position, ...patch });
const queue = (patch: Partial<BulkQueue> = {}) => ({ state: "running", seen_at: at(10), next_item_at: null, updated_at: at(10), pause_code: null, pause_message: null, ...patch }) as BulkQueue;

describe("the button", () => {
  it("starts with List it", () => {
    expect(buttonOf(product(), [], "ready")).toEqual({ kind: "list", label: "List it", note: null });
  });
  it("says how many products come first, in the order the server uses", () => {
    const before = [other("a", 1), other("b", 2), other("later", 30), other("pasted", 3, { source: "paste", must_sell_product_id: null })];
    expect(buttonOf(product(), [item(), ...before], "ready")).toEqual({ kind: "waiting", label: "Waiting", note: "2 products before this one" });
    expect(buttonOf(product(), [item()], "ready").note).toBe("Next");
    // The one being listed is not in its way, but it does count for the ones after it.
    const busy = other("now", 50, { status: "scraping" });
    expect(buttonOf(product(), [item(), busy], "ready").note).toBe("Next");
    expect(buttonOf(product(), [item(), busy, other("a", 1)], "ready").note).toBe("2 products before this one");
  });
  it("orders products added in the same moment by position, then time", () => {
    expect(buttonOf(product(), [item(), other("a", 10, { created_at: at(-1) }), other("b", 10, { created_at: at(1) }), other("c", 1)], "ready").note).toBe("2 products before this one");
  });
  it("shows the step while it works", () => {
    expect(buttonOf(product(), [item({ status: "scraping" })], "ready")).toEqual({ kind: "busy", label: "Listing...", note: "Reading the product" });
    expect(buttonOf(product(), [item({ status: "uploading" })], "ready").note).toBe("Saving the draft on eBay");
  });
  it("never calls a draft listed", () => {
    const saved = buttonOf(product({ listing: "draft" }), [item({ status: "listed" })], "ready");
    expect(saved).toEqual({ kind: "draft", label: "Open draft", note: "Saved on eBay. Publish it there." });
    expect(buttonOf(product({ listing: "draft" }), [], "ready")).toEqual({ kind: "listed", label: "In your listings", note: "Draft" });
  });
  it("lets a live listing win over everything", () => {
    for (const status of ["listed", "failed", "queued", "needs_check"]) {
      expect(buttonOf(product({ listing: "live" }), [item({ status })], "ready")).toEqual({ kind: "listed", label: "In your listings", note: "Live" });
    }
  });
  it("offers a new try with the reason", () => {
    for (const status of ["failed", "skipped"]) {
      expect(buttonOf(product(), [item({ status, error: "Out of stock on Amazon." })], "ready")).toEqual({ kind: "retry", label: "Try again", note: "Out of stock on Amazon." });
    }
  });
  it("offers no new try when a draft exists: the server refuses it", () => {
    expect(buttonOf(product({ listing: "draft" }), [item({ status: "skipped", error_code: "duplicate" })], "ready")).toMatchObject({ kind: "listed", note: "Draft" });
  });
  it("asks when the result is unclear, on every device", () => {
    for (const device of ["ready", "missing", "phone"] as const) {
      const b = buttonOf(product({ listing: "draft" }), [item({ status: "needs_check", error: "Try again." })], device);
      expect(b).toMatchObject({ kind: "check", label: "Check on eBay" });
      expect(b.note).not.toMatch(/try again/i);
    }
  });
  it("is off when the product is out of stock, but a saved draft can be opened", () => {
    const soldOut = product({ stock: "out_of_stock" });
    expect(buttonOf(soldOut, [], "ready")).toEqual({ kind: "off", label: "Out of stock", note: null });
    expect(buttonOf(soldOut, [], "missing").kind).toBe("off");
    expect(buttonOf(soldOut, [item({ status: "failed" })], "ready").kind).toBe("off");
    expect(buttonOf(soldOut, [item({ status: "listed" })], "ready").kind).toBe("draft");
  });
  it("says what is missing when the extension cannot run", () => {
    expect(buttonOf(product(), [], "missing")).toMatchObject({ kind: "get", label: "Get the extension" });
    expect(buttonOf(product(), [], "old")).toMatchObject({ kind: "update", label: "Update the extension" });
    expect(buttonOf(product(), [], "phone")).toMatchObject({ kind: "phone", label: "Open on your computer" });
    expect(buttonOf(product(), [], "checking")).toMatchObject({ kind: "checking", label: "List it" });
    expect(buttonOf(product(), [item({ status: "failed", error: "Why" })], "phone")).toEqual({ kind: "phone", label: "Open on your computer", note: "Why" });
    expect(buttonOf(product(), [item({ status: "listed" })], "phone").label).toBe("Open draft");
    expect(buttonOf(product(), [item()], "phone").label).toBe("Waiting");
  });
  it("lets the newest of two items decide", () => {
    const old = item({ id: "old", status: "failed", created_at: at(0) }), fresh = item({ id: "new", status: "listed", created_at: at(5) });
    expect(buttonOf(product(), [old, fresh], "ready").kind).toBe("draft");
    expect(buttonOf(product(), [fresh, old], "ready").kind).toBe("draft");
  });
  it("waits from the click on, so a second click does nothing", () => {
    expect(buttonOf(product(), [], "ready", true)).toEqual({ kind: "waiting", label: "Waiting", note: null });
    expect(buttonOf(product(), [item({ status: "failed" })], "ready", true).kind).toBe("waiting");
  });
});

it("knows phones and tablets, unless the extension answers there", () => {
  const android = { userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140 Mobile Safari/537.36", maxTouchPoints: 5 };
  const iPad = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", maxTouchPoints: 5 };
  const touchLaptop = { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140 Safari/537.36", maxTouchPoints: 10 };
  expect(deviceOf("missing", android)).toBe("phone");
  expect(deviceOf("checking", iPad)).toBe("phone");
  expect(deviceOf("ready", android)).toBe("ready");
  expect(deviceOf("missing", touchLaptop)).toBe("missing");
  expect(deviceOf("old", touchLaptop)).toBe("old");
});

describe("prices", () => {
  it("shows a range only when there is one, and nothing when it is unknown", () => {
    expect(range(24.99, 39.99)).toBe("$24.99 to $39.99");
    expect(range(5, 5)).toBe("$5.00");
    expect(range(-1.2, -1.2)).toBe("-$1.20");
    expect(range(null, 5)).toBeNull();
  });
  it("calls the profit an estimate, and shows none without a price", () => {
    expect(pricesOf(product(), [])).toEqual({ cost: "$18.40", ebay: "$29.99", profit: "about $7.21" });
    expect(pricesOf(product({ pricing: "off", ebayMin: undefined, ebayMax: undefined, profitMin: undefined, profitMax: undefined }), [])).toEqual({ cost: "$18.40", ebay: null, profit: null });
  });
  it("shows the price that was used, without the profit of another price", () => {
    const used = item({ status: "listed", supplier_price: 20, ebay_price: 32.99, variation_count: 1 });
    expect(pricesOf(product(), [used])).toEqual({ cost: "$20.00", ebay: "$32.99", profit: null });
    expect(pricesOf(product(), [{ ...used, supplier_price: 18.4, ebay_price: 29.99 }]).profit).toBe("about $7.21");
    // With variations it is the lowest one that was used.
    expect(pricesOf(product({ ebayMax: 39.99 }), [{ ...used, variation_count: 10 }])).toEqual({ cost: "from $20.00", ebay: "from $32.99", profit: null });
    expect(pricesOf(product(), [{ ...used, variation_count: 10, supplier_price: null }]).cost).toBe(null);
    expect(pricesOf(product(), [{ ...used, status: "failed" }]).ebay).toBe("$29.99");
  });
});

it("says only what the supplier's page said about stock", () => {
  expect(stockText(product())).toBe("In stock");
  expect(stockText(product({ stockCount: 3 }))).toBe("Only 3 left");
  expect(stockText(product({ supplier: "aliexpress", stockCount: 1482 }))).toBe("1,482 in stock");
  expect(stockText(product({ stock: "out_of_stock" }))).toBe("Out of stock");
});

describe("search, filter and sort", () => {
  const list = [
    product({ id: "low", title: "Blue desk lamp", profitMin: 2 }),
    product({ id: "gone", title: "Lamp gone", profitMin: 50, stock: "out_of_stock" }),
    product({ id: "none", title: "Lamp without price", pricing: "off", profitMin: undefined }),
    product({ id: "high", title: "Red LAMP", profitMin: 9, supplier: "walmart" }),
  ];
  const ids = (search: string, supplier: string, sort: "profit" | "picks") => shown(list, { search, supplier, sort }).map((p) => p.id);
  it("puts the highest profit first, and out of stock always last", () => {
    expect(ids("", "all", "profit")).toEqual(["high", "low", "none", "gone"]);
    expect(ids("", "all", "picks")).toEqual(["low", "none", "high", "gone"]);
  });
  it("finds every word, in any order", () => {
    expect(ids(" lamp BLUE ", "all", "profit")).toEqual(["low"]);
    expect(ids("", "walmart", "profit")).toEqual(["high"]);
    expect(ids("chair", "all", "profit")).toEqual([]);
  });
});

describe("the message at the top", () => {
  const now = Date.parse(at(11));
  const paused = queue({ state: "paused", pause_code: "captcha", pause_message: "Amazon asks" });
  const notice = (q: BulkQueue | null, items: BulkItem[], worker: { on?: boolean; note?: string | null } | null = null, slept: Slept | null = null) => noticeOf(q, items, worker, slept, now);
  it("uses the Bulk Lister's words for a pause", () => {
    expect(notice(paused, [item()])).toMatchObject({ text: "Amazon asks", button: "I’ve done it, continue", next: { id: "i1" } });
  });
  it("is silent when nothing from Must Sell waits: Continue would do nothing", () => {
    expect(notice(paused, [])).toBeNull();
    expect(notice(paused, [item({ source: "paste", must_sell_product_id: null })])).toBeNull();
    expect(notice(null, [])).toBeNull();
    expect(notice(queue(), [item()])).toBeNull();
  });
  it("tells when no computer works on it", () => {
    expect(noticeOf(queue(), [item({ status: "scraping" })], null, null, Date.parse(at(20)))).toMatchObject({ title: "No computer is working on your list", button: "Continue" });
    expect(notice(queue(), [item()], { on: false, note: "offline" })!.text).toMatch(/cannot reach SellerSuit/);
    const slept = { worker: null, seenAt: at(10) };
    expect(notice(queue(), [item()], null, slept)!.title).toBe("No computer is working on your list");
    expect(notice(queue(), [item({ status: "scraping" })], null, slept)).toBeNull();
  });
  it("forgets a failed start once the work goes on", () => {
    const before = { on: true, note: null };
    const slept = { worker: before, seenAt: at(9) };
    const old = queue({ seen_at: at(9) });
    // This answer is from before the failed start.
    expect(notice(old, [item()], before, slept)).not.toBeNull();
    expect(notice(old, [item()], { on: true, note: null }, slept)).toBeNull();
    expect(notice(old, [item()], { on: true, note: "offline" }, slept)).not.toBeNull();
    // Another computer works on it.
    expect(notice(queue({ seen_at: at(10) }), [item()], before, slept)).toBeNull();
    expect(notice(queue({ seen_at: at(10) }), [item()], null, { worker: null, seenAt: null })).toBeNull();
    expect(notice(queue({ seen_at: null }), [item()], null, { worker: null, seenAt: null })).not.toBeNull();
  });
  it("lets the seller start what still waits after a stop", () => {
    expect(notice(queue({ state: "idle" }), [item()])).toMatchObject({ title: "1 product is waiting", button: "Continue" });
  });
});

it("keeps a tick only while the product can be listed", () => {
  expect(canTick({ kind: "list" })).toBe(true);
  expect(canTick({ kind: "retry" })).toBe(true);
  for (const kind of ["waiting", "check", "draft", "off", "get"] as const) expect(canTick({ kind })).toBe(false);
});

it("explains a refused click", () => {
  expect(sorryOf(new Error("queue_full"))).toMatch(/full/);
  expect(sorryOf(new Error("not_allowed"))).toMatch(/plan/);
  expect(sorryOf(new TypeError("Failed to fetch"))).toBe("That didn’t work. Try again.");
});

describe("clicks", () => {
  const tick = () => new Promise((r) => setTimeout(r));
  function setup(answer: (ids: string[], accept: boolean) => ListAnswer | Error = (ids) => ({ added: ids.length, unavailable: [] })) {
    const log: string[] = [];
    const release: (() => void)[] = [];
    const line = clickLine({
      list: async (ids, accept) => {
        log.push(`send ${ids.join("+")}${accept ? " accept" : ""}`);
        await tick();
        const a = answer(ids, accept);
        if (a instanceof Error) throw a;
        return a;
      },
      wake: () => { log.push("wake"); return new Promise<void>((r) => release.push(r)); },
      askRules: (ids) => log.push(`rules ${ids.join("+")}`),
      refresh: async () => { log.push("read"); return { fetchStatus: "idle", isError: false, data: { items: [] } }; },
      done: async (ids, a) => { log.push(`done ${ids.join("+")} ${a.added}`); },
      failed: (e) => log.push(`failed ${(e as Error).message}`),
      release: (ids) => log.push(`free ${ids.join("+")}`),
    });
    return { log, line, release };
  }

  it("sends quick clicks one after another, in their order", async () => {
    const { log, line } = setup();
    await Promise.all([line.click(["a"]), line.click(["b"]), line.click(["c"])]);
    expect(log.filter((l) => l !== "wake")).toEqual(["a", "b", "c"].flatMap((id) => [`send ${id}`, "read", `done ${id} 1`, `free ${id}`]));
  });
  it("wakes the extension for the last click too, but never twice at once", async () => {
    const { log, line, release } = setup();
    await Promise.all([line.click(["a"]), line.click(["b"]), line.click(["c"])]);
    expect(log.filter((l) => l === "wake")).toHaveLength(1);
    release[0]();
    await tick();
    expect(log.filter((l) => l === "wake")).toHaveLength(2);
    release[1]();
    await tick();
    expect(log.filter((l) => l === "wake")).toHaveLength(2);
  });
  it("wakes for Continue, and not when nothing was added", async () => {
    const { log, line } = setup(() => ({ added: 0, unavailable: [] }));
    await line.click(["a"]);
    expect(log).not.toContain("wake");
    await line.click([]);
    expect(log).toContain("wake");
  });
  it("asks for the rules once, then sends again with the answer", async () => {
    const { log, line } = setup((ids, accept) => (accept ? { added: ids.length, unavailable: [] } : new Error("rules_not_accepted")));
    await line.click(["a"]);
    expect(log).toEqual(["send a", "rules a", "free a"]);
    // This click left before the seller agreed.
    const late = line.click(["b"]);
    await Promise.resolve();
    await Promise.all([late, line.click(["a"], true)]);
    expect(log.filter((l) => l.startsWith("rules"))).toEqual(["rules a"]);
    expect(log.filter((l) => l.startsWith("done"))).toEqual(["done b 1", "done a 1"]);
  });
  it("goes on after a click that failed", async () => {
    const { log, line } = setup((ids) => (ids[0] === "a" ? new Error("queue_full") : { added: 1, unavailable: [] }));
    await Promise.all([line.click(["a"]), line.click(["b"])]);
    expect(log.slice(0, 4)).toEqual(["send a", "failed queue_full", "read", "free a"]);
    expect(log).toContain("done b 1");
  });
});

describe("a click, with the real React Query and a slow queue", () => {
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  const client = new QueryClient();
  afterEach(() => client.clear());

  /** The queue takes 60 ms to read. Everything else takes 5 ms. */
  function page(patch: { wake?: () => Promise<unknown>; read?: () => Promise<{ items: BulkItem[] }> } = {}) {
    const server: BulkItem[] = [];
    const observer = new QueryObserver(client, {
      queryKey: ["queue"], retry: false, initialData: { items: [] as BulkItem[] }, staleTime: Infinity,
      queryFn: patch.read ?? (async () => { const items = [...server]; await wait(60); return { items }; }),
    });
    const stop = observer.subscribe(() => {});
    const button = () => buttonOf(product(), observer.getCurrentResult().data!.items, "ready").kind;
    const freed: string[] = [];
    const seen: number[] = [];
    const line = clickLine({
      list: async (ids) => { await wait(5); server.push(...ids.map((id) => item({ must_sell_product_id: id }))); return { added: ids.length, unavailable: [] }; },
      wake: patch.wake ?? (() => wait(5)),
      askRules: () => {},
      refresh: observer.refetch,
      done: async (_ids, _answer, read) => { seen.push(read.data!.items.length); },
      failed: () => {},
      release: () => freed.push(button()),
    });
    return { observer, line, freed, seen, stop };
  }

  it("keeps Waiting until the new item is known, also when a newer read cancels the first one", async () => {
    const { observer, line, freed, seen, stop } = page({ wake: async () => { await wait(5); void observer.refetch(); await wait(20); void observer.refetch(); } });
    await line.click(["p1"]);
    expect(freed).toEqual(["waiting"]);
    expect(seen).toEqual([1]);
    stop();
  });
  it("does not wait for ever when the read is thrown away", async () => {
    const { line, freed, stop } = page({ wake: async () => { await wait(5); client.clear(); } });
    await line.click(["p1"]);
    expect(freed).toHaveLength(1);
    stop();
  });
  it("gives the button back when the queue cannot be read", async () => {
    const { line, freed, stop } = page({ read: () => Promise.reject(new Error("offline")) });
    await line.click(["p1"]);
    expect(freed).toHaveLength(1);
    stop();
  });
});
