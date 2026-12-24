import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { afterAdding, ago, checkerNote, checkerWarning, checkSoon, priceText, readLinks, reasonOf, startsHere, statusOf, stockText, withSwitch, type MustSellProduct, type MustSellSettings } from "./must-sell";
import { connectChecker, NOT_ASKED, type CheckerState } from "./useChecker";

const NOW = Date.parse("2026-12-23T12:00:00Z");
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

const product = (over: Partial<MustSellProduct> = {}): MustSellProduct => ({
  id: "p1", supplier: "amazon", supplier_item_id: "B0TEST0001", url: "https://www.amazon.com/dp/B0TEST0001", title: "Lamp", images: [],
  price_min: 18.4, price_max: 18.4, stock_state: "in_stock", stock_count: null, status: "showing", reason: null, hidden: false,
  failed_checks: 0, last_checked_at: hoursAgo(2), created_at: hoursAgo(48), sellers: 0, ...over,
});
const settings = (over: Partial<MustSellSettings> = {}): MustSellSettings => ({
  check_hours: 12, worker_id: "w1", last_worked_at: hoursAgo(2), pause_code: null, pause_message: null, ...over,
});

describe("status", () => {
  const label = (over: Partial<MustSellProduct>) => statusOf(product(over), NOW).label;

  it("has one label for every status", () => {
    expect(label({ status: "reading" })).toBe("Reading");
    expect(label({ status: "showing" })).toBe("Showing");
    expect(label({ status: "out_of_stock" })).toBe("Out of stock");
    expect(label({ status: "needs_you" })).toBe("Needs you");
  });

  it("puts hidden before every other status", () => {
    for (const status of ["reading", "showing", "out_of_stock", "needs_you"] as const) expect(label({ status, hidden: true })).toBe("Hidden");
  });

  it("does not say Showing when sellers no longer see it", () => {
    const old = product({ last_checked_at: hoursAgo(24 * 7 + 1) });
    expect(statusOf(old, NOW).label).toBe("Hidden");
    expect(reasonOf(old, NOW)).toBe("Not checked for 7 days. It comes back after the next check.");
    expect(statusOf(product({ last_checked_at: hoursAgo(24 * 7 - 1) }), NOW).label).toBe("Showing");
    expect(reasonOf({ ...old, hidden: true }, NOW)).toBeNull();
  });

  it("gives the reason in words", () => {
    expect(reasonOf(product({ status: "needs_you", reason: "Protected brand: Acme." }), NOW)).toBe("Protected brand: Acme.");
    expect(reasonOf(product({ status: "needs_you" }), NOW)).toBe("The page could not be read.");
    expect(reasonOf(product({ status: "reading" }), NOW)).toBeNull();
    expect(reasonOf(product({ status: "reading", failed_checks: 1 }), NOW)).toBe("The page could not be read. It is tried again.");
    expect(reasonOf(product({ status: "out_of_stock", price_min: null }), NOW)).toBe("No price yet. Sellers see it when it is back in stock.");
    expect(reasonOf(product(), NOW)).toBeNull();
  });
});

describe("stock and price", () => {
  it("says only what the page said", () => {
    expect(stockText(product({ stock_count: 3 }))).toBe("3 left");
    expect(stockText(product({ stock_count: 1482 }))).toBe("1,482 left");
    expect(stockText(product())).toBe("In stock");
    expect(stockText(product({ stock_state: "out_of_stock", stock_count: 0 }))).toBe("Out of stock");
    expect(stockText(product({ stock_state: null }))).toBe("");
  });

  it("shows one price, a range, or nothing", () => {
    expect(priceText(product())).toBe("$18.40");
    expect(priceText(product({ price_max: 1239.5 }))).toBe("$18.40 to $1,239.50");
    expect(priceText(product({ price_min: null, price_max: null }))).toBe("");
  });
});

describe("the warning on top", () => {
  const warning = (over: Partial<MustSellSettings>, products = [product()]) => checkerWarning(settings(over), NOW, products);

  it("says so when no computer checks", () => {
    expect(warning({ worker_id: null })).toBe("Prices are not being checked. Turn checking on, on one computer.");
    expect(warning({ worker_id: null, pause_code: "captcha", pause_message: "Open Amazon." })).toBe("Prices are not being checked. Turn checking on, on one computer.");
  });

  it("says that sellers do not see new products while no computer checks", () => {
    const fresh = product({ status: "reading", last_checked_at: null });
    expect(warning({ worker_id: null }, [fresh])).toBe("1 new product is not read yet, so sellers do not see it. Turn checking on, on one computer.");
    expect(warning({ worker_id: null }, [fresh, fresh, product()])).toBe("2 new products are not read yet, so sellers do not see them. Turn checking on, on one computer.");
    expect(warning({ worker_id: null }, [{ ...fresh, hidden: true }])).toMatch(/^Prices are not being checked/);
  });

  it("shows the pause text", () => {
    expect(warning({ pause_code: "captcha", pause_message: "Amazon asks you to confirm you are human." })).toBe("Amazon asks you to confirm you are human.");
    expect(warning({ pause_code: "captcha" })).toMatch(/not a robot/);
  });

  it("warns when nothing was checked for a day", () => {
    const text = "Nothing was checked for a day. Open Chrome on the computer that checks prices.";
    expect(warning({ last_worked_at: hoursAgo(25) })).toBe(text);
    expect(warning({ last_worked_at: hoursAgo(2) })).toBeNull();
    expect(warning({ last_worked_at: hoursAgo(25) }, [])).toBeNull();
    expect(warning({ last_worked_at: null })).toBe(text);
    expect(warning({ last_worked_at: null }, [product({ created_at: hoursAgo(1) })])).toBeNull();
  });

  it("gives checking a few minutes to begin after it was switched on", () => {
    const old = settings({ last_worked_at: hoursAgo(72) });
    const minutesAgo = (m: number) => checkerWarning(old, NOW, [product()], NOW - m * 60_000);
    expect(minutesAgo(1)).toBeNull();
    expect(minutesAgo(-1)).toBeNull(); // the list was read before the switch
    expect(minutesAgo(11)).toMatch(/^Nothing was checked for a day/);
    expect(checkerWarning(settings({ pause_code: "captcha", pause_message: "Open Amazon." }), NOW, [product()], NOW)).toBe("Open Amazon.");
  });
});

describe("right after the switch, before the list is read again", () => {
  const at = (over: Partial<CheckerState>) => ({ ...NOT_ASKED, extension: "ready" as const, ...over });

  it("does not call this computer another computer", () => {
    const off = at({ on: false, switchedAt: NOW });
    expect(withSwitch(settings(), NOW - 1000, off).worker_id).toBeNull();
    expect(checkerNote(off, withSwitch(settings(), NOW - 1000, off).worker_id)).toBeNull();
    expect(checkerWarning(withSwitch(settings(), NOW - 1000, off), NOW, [])).toMatch(/^Prices are not being checked/);
  });

  it("does not say prices are not checked when it is on", () => {
    const on = at({ on: true, switchedAt: NOW });
    expect(checkerWarning(withSwitch(settings({ worker_id: null }), NOW - 1000, on), NOW, [])).toBeNull();
  });

  it("believes the server again after the next read", () => {
    const s = settings();
    expect(withSwitch(s, NOW + 1000, at({ switchedAt: NOW }))).toBe(s);
    expect(withSwitch(s, NOW, at({}))).toBe(s);
  });
});

it("promises a check only when a computer is checking", () => {
  expect(checkSoon(settings())).toBe("It will be checked soon");
  expect(checkSoon(settings({ worker_id: null }))).toBe("It will be checked when checking is on again");
  expect(checkSoon(settings({ pause_code: "captcha" }))).toBe("It will be checked when checking is on again");
});

describe("the note next to the switch", () => {
  const note = (state: Partial<CheckerState>, workerId: string | null = null) => checkerNote({ ...NOT_ASKED, extension: "ready", ...state }, workerId);

  it("tells what is wrong and what to do", () => {
    expect(note({ extension: "missing" })).toMatch(/^Install the SellerSuit extension on this computer first\./);
    expect(note({ note: "not_admin" })).toMatch(/not an admin/);
    expect(note({ note: "signed_out" })).toMatch(/signed out/);
    expect(note({ on: true, note: "offline" })).toMatch(/tries again every minute/);
    expect(note({ on: false, note: "offline" })).toMatch(/^It is off here/);
    expect(note({ error: "Refresh this page." })).toBe("Refresh this page.");
    expect(note({ asked: true, note: "signed_out" })).toMatch(/^Turning on/);
  });

  it("names another computer only while one is checking", () => {
    expect(note({ note: "other_computer" }, "w2")).toMatch(/^Another computer/);
    expect(note({ note: "other_computer" }, null)).toBeNull();
    expect(note({}, "w2")).toMatch(/^Another computer/);
    expect(note({ on: true }, "w1")).toBeNull();
  });
});

describe("after adding products", () => {
  const here = (over: Partial<CheckerState> = {}): CheckerState => ({ ...NOT_ASKED, extension: "ready", ...over });
  const nobody = settings({ worker_id: null });

  it("starts reading on this computer when no computer reads", () => {
    expect(startsHere(nobody, here())).toBe(true);
    expect(startsHere(nobody, here({ on: true }))).toBe(true); // the server does not know it: tell it again
    expect(startsHere(settings(), here())).toBe(false); // never takes over from another computer
    expect(startsHere(nobody, here({ extension: "missing" }))).toBe(false);
    expect(startsHere(nobody, here({ extension: "looking" }))).toBe(false);
  });

  it("says what happens next, and never promises a reading that will not come", () => {
    const now = Date.parse("2026-12-24T12:00:00Z");
    const says = (s: Partial<MustSellSettings>, c: Partial<CheckerState>) => afterAdding(settings({ last_worked_at: null, ...s }), here(c), now);
    const recent = { last_worked_at: "2026-12-24T03:00:00Z" };
    expect(says({ worker_id: null }, { asked: true })).toMatch(/^This computer starts reading/);
    expect(says({ worker_id: null, pause_code: "captcha" }, { asked: true })).toMatch(/after you press Continue/);
    expect(says({ pause_code: "captcha" }, { on: true })).toMatch(/after you press Continue/);
    expect(says({}, { on: true })).toMatch(/^Each page is read in a minute or two/);
    expect(says(recent, {})).toMatch(/^Each page is read in a minute or two/); // another computer, at work
    expect(says({ worker_id: null }, { note: "not_admin" })).toMatch(/^Not read yet/);
    expect(says({ worker_id: null }, { extension: "missing" })).toMatch(/^Not read yet/);
    // The server still names a computer, but it stopped.
    expect(says(recent, { note: "signed_out" })).toMatch(/once the computer .* works again/);
    expect(says(recent, { on: true, note: "offline" })).toMatch(/once the computer .* works again/);
    expect(says({ last_worked_at: "2026-12-22T03:00:00Z" }, {})).toMatch(/once the computer .* works again/);
  });
});

it("reads pasted links with text between them, and keeps the refused ones", () => {
  const read = readLinks(`Lamp for the desk
1. https://www.amazon.com/Some-Lamp/dp/B0TEST0001/ref=sr_1_1?th=1, https://www.walmart.com/ip/Mug/12345?from=x

Mug
amazon.com/dp/B0TEST0001
https://www.amazon.de/dp/B0TEST0002 and https://www.temu.com/x-1.html`);
  expect(read.urls).toEqual(["https://www.amazon.com/dp/B0TEST0001", "https://www.walmart.com/ip/Mug/12345"]);
  expect(read.refused).toEqual([
    { input: "amazon.com/dp/B0TEST0001", reason: "Repeated. The same product is already in this list." },
    { input: "https://www.amazon.de/dp/B0TEST0002", reason: "Only the US store works for now. Prices must be in US dollars." },
    { input: "https://www.temu.com/x-1.html", reason: "Temu is not supported yet." },
  ]);
  expect(readLinks("just some words\n")).toEqual({ urls: [], refused: [] });
});

it("reads links pasted right after each other", () => {
  const read = (text: string) => { const { urls, refused } = readLinks(text); return [urls, refused]; };
  const both = [["https://www.amazon.com/dp/B0TEST0001", "https://www.amazon.com/dp/B0TEST0002"], []];
  expect(read("https://www.amazon.com/Desk-Lamp/dp/B0TEST0001/ref=sr_1_1?th=1https://www.amazon.com/Mug/dp/B0TEST0002/ref=sr_1_2?th=1")).toEqual(both);
  expect(read("https://www.amazon.com/dp/B0TEST0001https://www.amazon.com/dp/B0TEST0002")).toEqual(both);
  expect(read("https://www.amazon.com/dp/B0TEST0001,amazon.com/dp/B0TEST0002")).toEqual(both);
});

it("refuses a link without https by name, also between words", () => {
  expect(readLinks("https://www.amazon.com/dp/B0TEST0001\n2. amazon.in/dp/B0TEST0002\nLamp amzn.asia/d/abc").refused).toEqual([
    { input: "amazon.in/dp/B0TEST0002", reason: "Only the US store works for now. Prices must be in US dollars." },
    { input: "amzn.asia/d/abc", reason: "This supplier is not supported yet." },
  ]);
});

it("says how long ago", () => {
  expect(ago(hoursAgo(2), NOW)).toBe("2 hours ago");
  expect(ago(new Date(NOW - 5 * 60_000).toISOString(), NOW)).toBe("5 minutes ago");
  expect(ago(new Date(NOW + 3000).toISOString(), NOW)).toBe("just now"); // the server's clock may be ahead
  expect(ago(null, NOW)).toBe("");
});

describe("talking to the extension", () => {
  const origin = "https://admin.example.com";
  let sent: Record<string, unknown>[];
  let listen: (event: unknown) => void;
  let state: CheckerState;
  const page = {
    location: { origin },
    postMessage: (message: Record<string, unknown>, to: string) => { if (to === origin) sent.push(message); },
    addEventListener: (_: string, f: typeof listen) => { listen = f; },
    removeEventListener: () => { listen = () => undefined; },
  } as unknown as Window;
  const answer = (payload: unknown, from: object = {}) => listen({ source: page, origin, data: { type: "MUST_SELL_CHECKER_STATE", payload }, ...from });
  const start = () => connectChecker(page, (s) => { state = s; });

  beforeEach(() => { vi.useFakeTimers(); sent = []; state = NOT_ASKED; });
  afterEach(() => { vi.useRealTimers(); });

  it("asks once, and says when no extension answers", () => {
    const link = start();
    expect(sent).toEqual([{ type: "GET_MUST_SELL_CHECKER" }]);
    vi.advanceTimersByTime(3000);
    expect(state).toMatchObject({ extension: "missing", on: false });
    answer({ success: true, on: true, note: null }); // a slow computer
    expect(state).toMatchObject({ extension: "ready", on: true });
    link.close();
  });

  it("believes only this page", () => {
    const link = start();
    answer({ success: true, on: true, note: null }, { source: {} });
    answer({ success: true, on: true, note: null }, { origin: "https://evil.example.com" });
    expect(state.on).toBe(false);
    link.close();
  });

  it("asks nothing else while an answer is pending, and is not fooled by an older answer", () => {
    const link = start();
    link.turn(true);
    link.turn(false);
    vi.advanceTimersByTime(61_000);
    expect(sent.slice(1)).toEqual([{ type: "SET_MUST_SELL_CHECKER", on: true }]);
    answer({ success: true, on: false, note: null }); // to the first question
    expect(state.asked).toBe(true);
    answer({ success: true, on: true, note: null });
    expect(state).toMatchObject({ asked: null, on: true });
    link.close();
  });

  it("remembers when it was switched here, until it changes by itself", () => {
    const link = start();
    answer({ success: true, on: false, note: null });
    expect(state.switchedAt).toBeNull();
    link.turn(true);
    answer({ success: true, on: true, note: null });
    const switchedAt = Date.now();
    expect(state.switchedAt).toBe(switchedAt);
    vi.advanceTimersByTime(60_000);
    answer({ success: true, on: true, note: null });
    expect(state.switchedAt).toBe(switchedAt);
    answer({ success: true, on: false, note: "other_computer" });
    expect(state.switchedAt).toBeNull();
    link.close();
  });

  it("shows why it could not switch", () => {
    const link = start();
    link.turn(true);
    answer({ success: false, on: false, note: "not_admin" });
    expect(state).toMatchObject({ asked: null, on: false, note: "not_admin" });
    link.turn(true);
    answer({ success: false, error: "Refresh this page." });
    expect(state).toMatchObject({ asked: null, error: "Refresh this page." });
    link.turn(true);
    vi.advanceTimersByTime(120_000);
    expect(state.asked).toBeNull();
    expect(state.error).toMatch(/did not answer/);
    link.close();
  });

  it("looks again every minute, because it can stop by itself", () => {
    const link = start();
    answer({ success: true, on: true, note: null });
    vi.advanceTimersByTime(60_000);
    expect(sent).toHaveLength(2);
    answer({ success: true, on: false, note: "signed_out" });
    expect(state).toMatchObject({ on: false, note: "signed_out" });
    link.close();
    vi.advanceTimersByTime(120_000);
    expect(sent).toHaveLength(2);
  });
});
