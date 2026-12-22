import {
  addDays, addMonths, addWeeks, differenceInCalendarDays, format,
  startOfDay, startOfMonth, startOfWeek,
} from "date-fns";

export interface MetricRow {
  ebay_order_id: string;
  total_amount: number | null;
  quantity: number | null;
  order_status: string | null;
  order_date: string | null;
  add_fee: number | null;
  synced_at: string | null;
}

export interface MetricPoint {
  label: string;
  tooltip: string;
  sales: number;
  orders: number;
  items: number;
  cancelled: number;
  average: number;
  earnings: number;
}

export interface Totals {
  sales: number;
  orders: number;
  items: number;
  cancelled: number;
  average: number;
  earnings: number;
  /** Orders whose net earnings have been synced from eBay. */
  earningsKnown: number;
}

export interface OrderMetrics {
  current: Totals;
  previous: Totals | null;
  series: MetricPoint[];
  /** Row count per raw order_status, as stored. */
  statusCounts: { status: string; count: number }[];
  rowCount: number;
}

/** Same rule as get_ebay_order_summary: one row per order ID and amount. */
export function dedupe<T extends MetricRow>(rows: T[]): T[] {
  const seen = new Map<string, T>();
  for (const r of rows) {
    const key = `${r.ebay_order_id}|${r.total_amount}`;
    const prev = seen.get(key);
    if (!prev) seen.set(key, r);
    else if (prev.add_fee === null && r.add_fee !== null) seen.set(key, { ...prev, add_fee: r.add_fee });
  }
  return [...seen.values()];
}

/** Sales figures leave out cancelled and $0 orders. */
export function totalsOf(rows: MetricRow[]): Totals {
  let sales = 0;
  let orders = 0;
  let items = 0;
  let cancelled = 0;
  let earnings = 0;
  let earningsKnown = 0;
  for (const r of rows) {
    if ((r.order_status || "").toLowerCase() === "cancelled") {
      cancelled++;
      continue;
    }
    if (Number(r.total_amount || 0) === 0) continue;
    orders++;
    items += r.quantity ?? 1;
    sales += Number(r.total_amount);
    if (r.add_fee !== null) {
      earnings += Number(r.add_fee);
      earningsKnown++;
    }
  }
  return { sales, orders, items, cancelled, earnings, earningsKnown, average: orders ? sales / orders : 0 };
}

/** Last moment we have data for. Days after the last sync are unknown, not $0. */
export function knownUntil(rows: MetricRow[], to: Date) {
  let last = 0;
  for (const r of rows) {
    if (r.synced_at) last = Math.max(last, new Date(r.synced_at).getTime());
    if (r.order_date) last = Math.max(last, new Date(r.order_date).getTime());
  }
  return new Date(Math.min(to.getTime(), Date.now(), last || Infinity));
}

export type Unit = "day" | "week" | "month";

export function unitFor(days: number): Unit {
  return days <= 62 ? "day" : days <= 185 ? "week" : "month";
}

export function seriesOf(rows: MetricRow[], from?: Date, to?: Date, fixedUnit?: Unit): MetricPoint[] {
  const dated = rows.filter((r) => r.order_date);
  if (dated.length === 0) return [];
  const times = dated.map((r) => new Date(r.order_date!).getTime());
  const start = from ?? new Date(times.reduce((a, b) => Math.min(a, b)));
  const last = to ?? new Date(times.reduce((a, b) => Math.max(a, b)));
  const end = knownUntil(rows, last);
  const days = differenceInCalendarDays(end, start) + 1;

  const unit = fixedUnit ?? unitFor(days);
  const floor = (d: Date) =>
    unit === "day" ? startOfDay(d) : unit === "week" ? startOfWeek(d, { weekStartsOn: 1 }) : startOfMonth(d);
  const next = (d: Date) => (unit === "day" ? addDays(d, 1) : unit === "week" ? addWeeks(d, 1) : addMonths(d, 1));

  const buckets = new Map<number, MetricRow[]>();
  for (let d = floor(start); d <= end; d = next(d)) buckets.set(d.getTime(), []);
  for (const r of dated) {
    const key = floor(new Date(r.order_date!)).getTime();
    const bucket = buckets.get(key);
    if (bucket) bucket.push(r);
    else buckets.set(key, [r]);
  }

  const entries = [...buckets.entries()].sort((a, b) => a[0] - b[0]);
  // The day of the last sync is only partly covered; don't plot it as a $0 day.
  if (unit === "day" && entries.length > 1 && end < last && entries[entries.length - 1][1].length === 0) entries.pop();

  return entries
    .map(([time, bucketRows]) => {
      const d = new Date(time);
      const t = totalsOf(bucketRows);
      return {
        label: format(d, unit === "month" ? "MMM yyyy" : "MMM d"),
        tooltip: unit === "month" ? format(d, "MMMM yyyy") : unit === "week" ? `Week of ${format(d, "MMM d, yyyy")}` : format(d, "EEE, MMM d, yyyy"),
        sales: Math.round(t.sales * 100) / 100,
        orders: t.orders,
        items: t.items,
        cancelled: t.cancelled,
        average: Math.round(t.average * 100) / 100,
        earnings: Math.round(t.earnings * 100) / 100,
      };
    });
}
