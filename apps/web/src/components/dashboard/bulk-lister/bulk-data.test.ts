import { describe, expect, it } from "vitest";
import { canRetry, draftLink, inLine, isStranded, takesNewLinks, itemsToRetry, pauseOf, reasonOf, reportCsv, splitRun, tally, type BulkItem, type BulkQueue } from "./bulk-data";

const at = (minutes: number) => new Date(Date.UTC(2027, 0, 1, 12, minutes)).toISOString();
const item = (patch: Partial<BulkItem>) => ({ id: "1", status: "queued", draft_overrides: {}, supplier: "amazon", supplier_item_id: "B0", supplier_url: "https://x", finished_at: null, error_code: null, ...patch }) as BulkItem;
const queue = (patch: Partial<BulkQueue>) => ({ state: "running", started_at: at(0), seen_at: at(10), next_item_at: null, updated_at: at(0), ...patch }) as BulkQueue;

describe("this run", () => {
  it("leaves out results from earlier runs", () => {
    const items = [item({}), item({ status: "listed", finished_at: at(5) }), item({ status: "failed", finished_at: at(-5) }), item({ status: "needs_check", finished_at: at(6) })];
    const { run, earlier } = splitRun(items, queue({}));
    expect(earlier).toHaveLength(1);
    expect(tally(run)).toMatchObject({ total: 3, done: 2, saved: 1, check: 1, not: 0, waiting: 1 });
  });
  it("counts everything finished as earlier when there never was a run", () => {
    expect(splitRun([item({ status: "failed", finished_at: at(1) })], null).run).toHaveLength(0);
  });
});

it("sees when no computer works on a running queue", () => {
  const now = Date.parse(at(14));
  expect(isStranded(queue({}), now)).toBe(true);
  expect(isStranded(queue({ next_item_at: at(15) }), now)).toBe(false);
  expect(isStranded(queue({ state: "paused" }), now)).toBe(false);
});

it("starts a full run for new links when only Must Sell products are being listed", () => {
  expect(takesNewLinks(null)).toBe(false);
  expect(takesNewLinks(queue({ state: "idle" }))).toBe(false);
  expect(takesNewLinks(queue({ scope: "must_sell" }))).toBe(false);
  expect(takesNewLinks(queue({ scope: "all" }))).toBe(true);
  expect(takesNewLinks(queue({}))).toBe(true); // before the update of the database
  expect(takesNewLinks(queue({ state: "paused", scope: "must_sell" }))).toBe(true); // Continue runs everything
});

it("puts Must Sell first in line, as the server does", () => {
  const at0 = { created_at: at(0) };
  const items = [item({ id: "a", position: 1, ...at0 }), item({ id: "b", position: 9, source: "must_sell", ...at0 }), item({ id: "c", position: 0, status: "failed", ...at0 })];
  expect(inLine(items).map((i) => i.id)).toEqual(["b", "a"]);
});

it("never offers a new try for something that may be on eBay", () => {
  expect(reasonOf(item({ status: "needs_check", error: "Try again." }))).not.toMatch(/try again/i);
  expect(canRetry(item({ status: "needs_check" }))).toBe(false);
  expect(canRetry(item({ status: "failed", error_code: "bad_link" }))).toBe(false);
  const items = [item({ id: "a", status: "failed", error_code: "page_failed" }), item({ id: "b", status: "needs_check" }), item({ id: "c", status: "failed", error_code: "below_cost" })];
  expect(itemsToRetry(items)).toEqual(["a"]);
});

it("uses the worker's own words for a pause, and always has a button", () => {
  expect(pauseOf(queue({ state: "paused", pause_code: "captcha", pause_message: "Walmart asks you" }))).toMatchObject({ text: "Walmart asks you", button: "I’ve done it, continue" });
  expect(pauseOf(queue({ state: "paused", pause_code: "something_new" })).button).toBe("Continue");
});

it("opens only real eBay drafts, and keeps formulas out of the report", () => {
  expect(draftLink(item({ ebay_draft_id: "555" }))).toBe("https://www.ebay.com/lstng?draftId=555&mode=AddItem");
  expect(draftLink(item({ ebay_draft_id: "5&x=1" }))).toBe("https://www.ebay.com/sh/lst/drafts");
  expect(reportCsv([item({ status: "listed", title: "=HYPERLINK(1)" })])).toContain(`"'=HYPERLINK(1)"`);
});
