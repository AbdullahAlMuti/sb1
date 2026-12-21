import { useEffect, useState } from "react";
import {
  addDays, addMonths, addWeeks, differenceInCalendarDays, format,
  startOfDay, startOfMonth, startOfWeek,
} from "date-fns";
import type { DateRange } from "react-day-picker";
import { isRealOrder } from "./order-utils";
import { supabase } from "@repo/api-client/supabase/client";

const CHUNK = 1000;

interface MetricRow {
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

async function fetchRows(userId: string, from?: Date, to?: Date): Promise<MetricRow[]> {
  const page = (offset: number, withCount: boolean) => {
    let q = (supabase as any)
      .from("ebay_orders")
      .select("ebay_order_id,total_amount,quantity,order_status,order_date,add_fee,synced_at", withCount ? { count: "exact" } : undefined)
      .eq("user_id", userId)
      .is("deleted_at", null);
    if (from) q = q.gte("order_date", from.toISOString());
    if (to) q = q.lte("order_date", to.toISOString());
    return q.order("order_date", { ascending: true }).order("id", { ascending: true }).range(offset, offset + CHUNK - 1);
  };

  const first = await page(0, true);
  if (first.error) throw first.error;
  const rows: MetricRow[] = first.data ?? [];
  const total = first.count ?? rows.length;
  const step = rows.length;
  if (step === 0 || step >= total) return rows;

  const offsets: number[] = [];
  for (let o = step; o < total; o += step) offsets.push(o);
  const rest = await Promise.all(offsets.map((o) => page(o, false)));
  for (const r of rest) {
    if (r.error) throw r.error;
    rows.push(...((r.data ?? []) as MetricRow[]).slice(0, step));
  }
  return rows;
}

/** Same rule as get_ebay_order_summary: one row per order ID and amount. */
function dedupe(rows: MetricRow[]) {
  const seen = new Map<string, MetricRow>();
  for (const r of rows) {
    const key = `${r.ebay_order_id}|${r.total_amount}`;
    const prev = seen.get(key);
    if (!prev) seen.set(key, r);
    else if (prev.add_fee === null && r.add_fee !== null) seen.set(key, { ...prev, add_fee: r.add_fee });
  }
  return [...seen.values()];
}

/** Sales figures leave out cancelled and $0 orders. */
function totalsOf(rows: MetricRow[]): Totals {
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
function knownUntil(rows: MetricRow[], to: Date) {
  let last = 0;
  for (const r of rows) {
    if (r.synced_at) last = Math.max(last, new Date(r.synced_at).getTime());
    if (r.order_date) last = Math.max(last, new Date(r.order_date).getTime());
  }
  return new Date(Math.min(to.getTime(), Date.now(), last || Infinity));
}

function seriesOf(rows: MetricRow[], from?: Date, to?: Date): MetricPoint[] {
  const dated = rows.filter((r) => r.order_date);
  if (dated.length === 0) return [];
  const times = dated.map((r) => new Date(r.order_date!).getTime());
  const start = from ?? new Date(times.reduce((a, b) => Math.min(a, b)));
  const last = to ?? new Date(times.reduce((a, b) => Math.max(a, b)));
  const end = knownUntil(rows, last);
  const days = differenceInCalendarDays(end, start) + 1;

  const unit = days <= 62 ? "day" : days <= 185 ? "week" : "month";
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

export function useOrderMetrics(userId: string | undefined, range: DateRange | undefined, enabled: boolean, refreshKey: number) {
  const [metrics, setMetrics] = useState<OrderMetrics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const from = range?.from?.getTime();
  const to = range?.to?.getTime();

  useEffect(() => {
    if (!userId || !enabled) return;
    let stale = false;
    setIsLoading(true);
    setFailed(false);

    (async () => {
      try {
        const start = from === undefined ? undefined : new Date(from);
        const end = to === undefined ? undefined : new Date(to);
        const rows = (await fetchRows(userId, start, end)).filter(isRealOrder);
        // Compare like with like: a period we only have part of is measured
        // against the same stretch of time just before it.
        const elapsed = start && end ? knownUntil(rows, end).getTime() - start.getTime() : 0;
        const prevRows =
          start && elapsed > 0
            ? await fetchRows(userId, new Date(start.getTime() - elapsed - 1), new Date(start.getTime() - 1))
            : null;
        if (stale) return;

        const counts = new Map<string, number>();
        for (const r of rows) {
          const s = r.order_status || "";
          if (s) counts.set(s, (counts.get(s) || 0) + 1);
        }
        const unique = dedupe(rows);
        const prev = prevRows ? dedupe(prevRows) : [];
        setMetrics({
          current: totalsOf(unique),
          previous: prev.length ? totalsOf(prev) : null,
          series: seriesOf(unique, start, end),
          statusCounts: [...counts].map(([status, count]) => ({ status, count })).sort((a, b) => b.count - a.count),
          rowCount: rows.length,
        });
      } catch (e) {
        if (stale) return;
        console.error("Failed to load order metrics", e);
        setMetrics(null);
        setFailed(true);
      } finally {
        if (!stale) setIsLoading(false);
      }
    })();

    return () => {
      stale = true;
    };
  }, [userId, from, to, enabled, refreshKey]);

  return { metrics, isLoading, failed };
}
