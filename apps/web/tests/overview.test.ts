// Run: node --test apps/web/tests/overview.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { dedupe, seriesOf, totalsOf } from "../src/components/dashboard/ebay-orders/order-metrics.ts";
import { presetRange, previousRange, rangeName, spanText, yearBefore } from "../src/components/dashboard/ebay-orders/period.ts";
import { axisTicks, chartPoints, compareSpans, lastKnownDay, orderSizes, placeOf, pointValue, recentOrders, sameDays, topPlaces, topProducts, within, type OverviewRow } from "../src/components/dashboard/overview/overview-data.ts";

const row = (o: Partial<OverviewRow>): OverviewRow => ({
  id: "x", ebay_order_id: "1", total_amount: 10, quantity: 1, order_status: "paid", order_date: "2026-11-02T12:00:00Z",
  add_fee: null, synced_at: null, item_title: "A", item_number: null, item_image_url: null, sales_record_number: "1", state: "CA", country: "United States", ...o,
});
const NOV = presetRange("month:2026-11")!;
const now = new Date(2026, 11, 22);

test("a month is compared with the whole month before it", () => {
  const p = previousRange(NOV.from, NOV.to);
  assert.equal(rangeName(p.from, p.to, now), "October");
  assert.deepEqual([p.to.getDate(), p.to.getHours()], [31, 23]);
  const jan = presetRange("month:2027-01")!;
  assert.equal(rangeName(...(Object.values(previousRange(jan.from, jan.to)) as [Date, Date]), new Date(2027, 0, 5)), "December 2026");
});

test("a year is compared with the year before, other ranges with the same number of days", () => {
  const y = presetRange("thisyear", now)!;
  const py = previousRange(y.from, y.to);
  assert.equal(rangeName(py.from, py.to, now), "2025");
  const p = previousRange(new Date(2026, 10, 10), new Date(2026, 10, 16, 23, 59, 59, 999));
  assert.equal(rangeName(p.from, p.to, now), "Nov 3 – Nov 9");
  const d = previousRange(new Date(2026, 10, 10), new Date(2026, 10, 10, 23, 59, 59, 999));
  assert.equal(rangeName(d.from, d.to, now), "Nov 9");
});

test("totals and top products leave out cancelled, $0 and duplicate rows", () => {
  const rows = dedupe([
    row({ ebay_order_id: "1", total_amount: 10 }), row({ ebay_order_id: "1", total_amount: 10 }),
    row({ ebay_order_id: "2", total_amount: 30, quantity: 2, item_title: "B" }),
    row({ ebay_order_id: "3", total_amount: 99, order_status: "Cancelled", item_title: "C" }),
    row({ ebay_order_id: "4", total_amount: 0, item_title: "D" }),
    row({ ebay_order_id: "5", total_amount: 5 }),
  ]);
  const t = totalsOf(rows);
  assert.deepEqual([t.sales, t.orders, t.items, t.average], [45, 3, 4, 15]);
  assert.deepEqual(topProducts(rows, 5).map((p) => [p.title, p.units, p.sales]), [["B", 2, 30], ["A", 2, 15]]);
});

test("recent orders are newest first", () => {
  const rows = [row({ id: "a", sales_record_number: "9" }), row({ id: "b", sales_record_number: "10" }), row({ id: "c", order_date: "2026-11-05T00:00:00Z" }), row({ id: "d", order_date: null })];
  assert.deepEqual(recentOrders(rows, 5).map((r) => r.id), ["c", "b", "a"]);
});

test("the chart stops at the last known day instead of dropping to $0", () => {
  const points = chartPoints(seriesOf([row({ synced_at: "2026-11-04T12:00:00Z" })], NOV.from, NOV.to, "day"), NOV, "day");
  assert.equal(points.length, 30);
  assert.equal(points[1].point?.sales, 10);
  assert.equal(points[10].point, null);
  assert.equal(points[29].label, "Nov 30");
  assert.equal(pointValue(points[0].point, "average"), null);
  const y = presetRange("thisyear", now)!;
  assert.equal(chartPoints(seriesOf([row({})], y.from, y.to, "month"), y, "month").at(-1)?.label, "Dec 2026");
});

const NOV17 = new Date(2026, 10, 17);

test("orders are complete through today, or through the day before an older sync", () => {
  assert.deepEqual(lastKnownDay(new Date(2026, 10, 17, 9), new Date(2026, 10, 18, 4), now), NOV17);
  assert.deepEqual(lastKnownDay(new Date(2026, 10, 2), new Date(2026, 10, 18, 4), now), NOV17);
  assert.deepEqual(lastKnownDay(new Date(2026, 10, 18, 3), new Date(2026, 10, 18, 4), now), new Date(2026, 10, 18));
  assert.deepEqual(lastKnownDay(new Date(2026, 10, 2), new Date(2026, 11, 22), now), now);
  assert.equal(lastKnownDay(null, null, now), null);
});

test("a period in progress is compared with the same days, a finished one in full", () => {
  const oct = previousRange(NOV.from, NOV.to);
  const p = sameDays(NOV, oct, NOV17)!;
  assert.equal(spanText(p.from, p.to, now), "Oct 1 – Oct 17");
  assert.deepEqual(sameDays(NOV, oct, now), oct);
  assert.equal(sameDays(presetRange("month:2026-12")!, NOV, NOV17), null, "nothing is known about December yet");
  const mar = presetRange("month:2026-03")!;
  const feb = sameDays(mar, previousRange(mar.from, mar.to), new Date(2026, 2, 30))!;
  assert.equal(spanText(feb.from, feb.to, now), "Feb 1 – Feb 28");
  const y = yearBefore(new Date(2029, 1, 1), presetRange("month:2029-02")!.to);
  assert.equal(y.to.getDate(), 29);
  assert.equal(spanText(new Date(2025, 11, 30), new Date(2026, 0, 2), now), "Dec 30, 2025 – Jan 2, 2026");
});

test("compared periods count back from the last known day", () => {
  assert.deepEqual(compareSpans(NOV17, now).map((s) => [s.label, spanText(s.from, s.to, now)]), [
    ["Latest day", "Nov 17"], ["Latest 7 days", "Nov 11 – Nov 17"], ["November so far", "Nov 1 – Nov 17"], ["October", "Oct 1 – Oct 31"],
  ]);
  assert.equal(compareSpans(now, now)[0].label, "Today");
  assert.equal(within([row({ order_date: "2026-10-31T12:00:00Z" }), row({}), row({ order_date: null })], NOV).length, 1);
});

test("places join spellings of the same place and count unknown addresses", () => {
  assert.equal(placeOf({ state: "P.R.", country: "Puerto Rico" }), "Puerto Rico");
  assert.equal(placeOf({ state: "PR", country: "United States" }), "Puerto Rico");
  assert.equal(placeOf({ state: "ca", country: "United States" }), "California");
  assert.equal(placeOf({ state: "Ontario", country: "Canada" }), "Canada");
  assert.equal(placeOf({ state: "", country: "" }), null);
  const r = topPlaces([row({}), row({ state: "TX", total_amount: 30 }), row({ state: null, country: null }), row({ state: "NY", order_status: "cancelled" })], 5);
  assert.deepEqual(r, { places: [{ name: "Texas", orders: 1, sales: 30 }, { name: "California", orders: 1, sales: 10 }], unknown: 1 });
});

test("order sizes put a price on the edge in the higher group and skip $0", () => {
  assert.deepEqual(orderSizes([14.99, 15, 30, 50, 100, 0].map((total_amount) => row({ total_amount }))).map((s) => s.orders), [1, 1, 1, 1, 1]);
});

test("the axis uses round steps and covers the highest value", () => {
  assert.deepEqual(axisTicks(321.29, true), [0, 100, 200, 300, 400]);
  assert.deepEqual(axisTicks(13), [0, 5, 10, 15]);
  assert.deepEqual(axisTicks(1), [0, 1]);
  assert.deepEqual(axisTicks(0), [0, 1]);
  assert.deepEqual(axisTicks(400, true), [0, 100, 200, 300, 400]);
});
