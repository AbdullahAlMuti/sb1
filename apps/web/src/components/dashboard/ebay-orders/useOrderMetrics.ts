import { useEffect, useState } from "react";
import type { DateRange } from "react-day-picker";
import { dedupe, knownUntil, seriesOf, totalsOf, type MetricRow, type OrderMetrics } from "./order-metrics";
import { isRealOrder } from "./order-utils";
import { supabase } from "@repo/api-client/supabase/client";

const CHUNK = 1000;

export type { MetricPoint, OrderMetrics, Totals } from "./order-metrics";

const COLUMNS = "ebay_order_id,total_amount,quantity,order_status,order_date,add_fee,synced_at";

/** Every order row in the range. `extra` adds columns to the ones the totals need. */
export async function fetchRows<T extends MetricRow = MetricRow>(userId: string, from?: Date, to?: Date, extra = ""): Promise<T[]> {
  const page = (offset: number, withCount: boolean) => {
    let q = (supabase as any)
      .from("ebay_orders")
      .select(COLUMNS + extra, withCount ? { count: "exact" } : undefined)
      .eq("user_id", userId)
      .is("deleted_at", null);
    if (from) q = q.gte("order_date", from.toISOString());
    if (to) q = q.lte("order_date", to.toISOString());
    return q.order("order_date", { ascending: true }).order("id", { ascending: true }).range(offset, offset + CHUNK - 1);
  };

  const first = await page(0, true);
  if (first.error) throw first.error;
  const rows: T[] = first.data ?? [];
  const total = first.count ?? rows.length;
  const step = rows.length;
  if (step === 0 || step >= total) return rows;

  const offsets: number[] = [];
  for (let o = step; o < total; o += step) offsets.push(o);
  const rest = await Promise.all(offsets.map((o) => page(o, false)));
  for (const r of rest) {
    if (r.error) throw r.error;
    rows.push(...((r.data ?? []) as T[]).slice(0, step));
  }
  return rows;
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
