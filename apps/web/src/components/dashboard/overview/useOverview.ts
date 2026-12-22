import { useEffect } from "react";
import { keepPreviousData, queryOptions, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { differenceInCalendarDays } from "date-fns";
import { supabase } from "@repo/api-client/supabase/client";
import { dedupe, seriesOf, totalsOf, unitFor, type Totals } from "../ebay-orders/order-metrics";
import { isRealOrder } from "../ebay-orders/order-utils";
import { loadOrdersStart, type OrdersStart } from "../ebay-orders/orders-start";
import { monthPreset, presetRange, previousRange, yearBefore, type Period } from "../ebay-orders/period";
import { fetchRows } from "../ebay-orders/useOrderMetrics";
import {
  chartPoints, compareSpans, lastKnownDay, orderSizes, recentOrders, sameDays, topPlaces, topProducts, within,
  type ChartPoint, type CompareSpan, type OverviewRow, type Slice, type Span, type TopProduct,
} from "./overview-data";

const EXTRA = ",id,item_title,item_number,item_image_url,sales_record_number,state:shipping_address->>state,country:shipping_address->>country";
/** Coming back to the page shows the last figures at once; older ones are refreshed behind them. */
const FRESH_FOR = 60_000;
const common = { staleTime: FRESH_FOR, retry: 1 };

export type CompareWith = "period" | "year" | "none";

export interface OverviewData {
  /** False when the whole period is later than the last synced orders. */
  known: boolean;
  current: Totals;
  previous: Totals | null;
  previousSpan: Span | null;
  points: ChartPoint[];
  products: TopProduct[];
  places: { places: Slice[]; unknown: number };
  sizes: Slice[];
  recent: OverviewRow[];
}

const startQuery = (userId: string) => queryOptions({ ...common, queryKey: ["overview", userId, "start"], queryFn: () => loadOrdersStart(userId) });

/** Rows are kept per range, so the page's sections share one request for the same month. */
const loadRows = (client: QueryClient, userId: string, range?: Span) =>
  client.fetchQuery({
    queryKey: ["overview", userId, "rows", range?.from.getTime(), range?.to.getTime()],
    queryFn: async () => dedupe((await fetchRows<OverviewRow>(userId, range?.from, range?.to, EXTRA)).filter(isRealOrder)),
    staleTime: FRESH_FOR,
  });

const knownDay = (start: OrdersStart) => lastKnownDay(start.latestOrder, start.lastSync);

const periodQuery = (client: QueryClient, userId: string, start: OrdersStart | undefined, range: Span | undefined, compare: CompareWith) => queryOptions({
  ...common,
  queryKey: ["overview", userId, "period", range?.from.getTime(), range?.to.getTime(), compare, start?.latestOrder?.getTime(), start?.lastSync?.getTime()],
  enabled: !!start,
  queryFn: async (): Promise<OverviewData> => {
    const known = knownDay(start!);
    const whole = !range || compare === "none" ? null : compare === "year" ? yearBefore(range.from, range.to) : previousRange(range.from, range.to);
    const [rows, beforeRows] = await Promise.all([loadRows(client, userId, range), whole ? loadRows(client, userId, whole) : []]);
    const previousSpan = range && whole && known ? sameDays(range, whole, known) : null;
    const previous = previousSpan ? totalsOf(within(beforeRows, previousSpan)) : null;
    const times = rows.flatMap((r) => (r.order_date ? [+new Date(r.order_date)] : []));
    const days = range
      ? differenceInCalendarDays(range.to, range.from)
      : times.length ? differenceInCalendarDays(times.reduce((a, b) => Math.max(a, b)), times.reduce((a, b) => Math.min(a, b))) : 0;
    const unit = unitFor(days + 1);
    const series = seriesOf(rows, range?.from, range?.to, unit);
    return {
      known: rows.length > 0 || !range || (!!known && known >= range.from),
      current: totalsOf(rows),
      previous,
      previousSpan,
      points: chartPoints(series, range, unit),
      products: topProducts(rows, 5),
      places: topPlaces(rows, 5),
      sizes: orderSizes(rows),
      recent: recentOrders(rows, 5),
    };
  },
});

const comparisonQuery = (client: QueryClient, userId: string, start: OrdersStart | undefined) => queryOptions({
  ...common,
  queryKey: ["overview", userId, "compare", start?.latestOrder?.getTime(), start?.lastSync?.getTime()],
  enabled: !!start,
  queryFn: async (): Promise<(CompareSpan & { totals: Totals })[]> => {
    const known = knownDay(start!);
    if (!known) return [];
    const spans = compareSpans(known);
    const [thisMonth, lastMonth] = await Promise.all(
      [presetRange(monthPreset(known))!, presetRange(monthPreset(spans[3].from))!].map((month) => loadRows(client, userId, month)),
    );
    return spans.map((s) => ({ ...s, totals: totalsOf(within([...lastMonth, ...thisMonth], s)) }));
  },
});

/** Draft listings and unread alerts. A count that couldn't be read is left out, never shown as 0. */
const openItemsQuery = (userId: string) => queryOptions({
  ...common,
  queryKey: ["overview", userId, "open"],
  queryFn: async () => {
    const count = async (table: string, status: string): Promise<number> => {
      const { count: n, error } = await (supabase as any).from(table).select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", status);
      if (error) console.error(`Failed to count ${table}`, error);
      return n ?? 0;
    };
    const [drafts, alerts] = await Promise.all([count("listings", "draft"), count("inventory_alerts", "UNREAD")]);
    return { drafts, alerts };
  },
});

/** The page opens on the most recent month that has orders, like the Orders page. */
export const firstPreset = (start: OrdersStart | undefined) =>
  monthPreset(start?.latestOrder && start.latestOrder < new Date() ? start.latestOrder : new Date());

/** Starts loading before the page itself is on screen. Failures are left for the page to report. */
export async function prefetchOverview(client: QueryClient, userId: string) {
  void client.prefetchQuery(openItemsQuery(userId));
  const start = await client.fetchQuery(startQuery(userId)).catch(() => undefined);
  if (!start) return;
  void client.prefetchQuery(periodQuery(client, userId, start, presetRange(firstPreset(start)), "period"));
  void client.prefetchQuery(comparisonQuery(client, userId, start));
}

export function useOverview(userId: string, period: Period | "first", compare: CompareWith) {
  const client = useQueryClient();
  const start = useQuery(startQuery(userId));
  const chosen = period === "first" ? presetRange(firstPreset(start.data)) : period;
  const range = chosen?.from && chosen.to ? { from: chosen.from, to: chosen.to } : undefined;
  // Another period never borrows the last one's figures while it loads.
  const overview = useQuery(periodQuery(client, userId, start.data, range, compare));
  const comparison = useQuery({ ...comparisonQuery(client, userId, start.data), placeholderData: keepPreviousData });
  const open = useQuery(openItemsQuery(userId));

  // A finished sync means every figure here may have changed.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source === window && e.origin === window.location.origin && e.data?.type === "SELLERSUIT_EBAY_SYNC_RESULT" && e.data.success) {
        void client.invalidateQueries({ queryKey: ["overview", userId] });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [client, userId]);

  return {
    start: start.data,
    data: overview.data,
    failed: (start.isError && !start.data) || (overview.isError && !overview.data),
    comparison: comparison.data,
    comparisonFailed: comparison.isError && !comparison.data,
    open: open.data,
    retry: () => void client.refetchQueries({ queryKey: ["overview", userId], type: "active" }),
  };
}
