import {
  addDays, addMonths, addWeeks, differenceInCalendarDays, endOfDay, endOfMonth, format,
  isSameDay, max, min, startOfDay, startOfMonth, startOfWeek, subDays, subMonths,
} from "date-fns";
import type { MetricPoint, MetricRow, Totals, Unit } from "../ebay-orders/order-metrics";

export type OverviewMetric = "sales" | "orders" | "items" | "average";
export interface Span { from: Date; to: Date }

export interface OverviewRow extends MetricRow {
  id: string;
  item_title: string | null;
  item_number: string | null;
  item_image_url: string | null;
  sales_record_number: string | null;
  state: string | null;
  country: string | null;
}

export interface TopProduct { key: string; title: string; image: string | null; units: number; sales: number }
/** One line of a breakdown list. */
export interface Slice { name: string; orders: number; sales: number }
export interface ChartPoint { index: number; label: string; point: MetricPoint | null }

const counts = (r: MetricRow) => (r.order_status || "").toLowerCase() !== "cancelled" && Number(r.total_amount || 0) !== 0;
const cents = (v: number) => Math.round(v * 100) / 100;

/**
 * The last day we have complete orders for. It is today when orders were synced today;
 * otherwise the day of the sync itself is only partly covered.
 */
export function lastKnownDay(latestOrder: Date | null, lastSync: Date | null, now = new Date()): Date | null {
  if (lastSync && isSameDay(lastSync, now)) return startOfDay(now);
  const days = [latestOrder && startOfDay(latestOrder), lastSync && startOfDay(subDays(lastSync, 1))].filter((d): d is Date => !!d);
  return days.length ? min([max(days), startOfDay(now)]) : null;
}

/** Cuts the earlier period to as many days as the current one has so far: Nov 1–17 against Oct 1–17. */
export function sameDays(range: Span, before: Span, known: Date): Span | null {
  const days = differenceInCalendarDays(known, range.from) + 1;
  if (days <= 0) return null;
  if (known >= startOfDay(range.to)) return before;
  return { from: before.from, to: min([before.to, endOfDay(addDays(before.from, days - 1))]) };
}

export const within = <T extends MetricRow>(rows: T[], { from, to }: Span) =>
  rows.filter((r) => r.order_date && new Date(r.order_date) >= from && new Date(r.order_date) <= to);

export interface CompareSpan extends Span { label: string }

/** The periods shown side by side, counted back from the last day with complete orders. */
export function compareSpans(known: Date, now = new Date()): CompareSpan[] {
  const to = endOfDay(known);
  const live = isSameDay(known, now);
  const before = subMonths(startOfMonth(known), 1);
  return [
    { label: live ? "Today" : "Latest day", from: startOfDay(known), to },
    { label: live ? "Last 7 days" : "Latest 7 days", from: startOfDay(subDays(known, 6)), to },
    { label: `${format(known, "MMMM")} so far`, from: startOfMonth(known), to },
    { label: format(before, "MMMM"), from: before, to: endOfMonth(before) },
  ];
}

/** Best sellers by sales, leaving out the same orders the totals leave out. */
export function topProducts(rows: OverviewRow[], limit: number): TopProduct[] {
  const products = new Map<string, TopProduct>();
  for (const r of rows) {
    if (!r.item_title || !counts(r)) continue;
    const key = r.item_number || r.item_title;
    const p = products.get(key) ?? { key, title: r.item_title, image: null, units: 0, sales: 0 };
    p.units += r.quantity ?? 1;
    p.sales += Number(r.total_amount);
    p.image ??= r.item_image_url;
    products.set(key, p);
  }
  return [...products.values()].sort((a, b) => b.sales - a.sales || b.units - a.units).slice(0, limit);
}

const STATES: Record<string, string> = Object.fromEntries(
  ("AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC Washington, DC|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming|" +
    "PR Puerto Rico|VI U.S. Virgin Islands|GU Guam|AS American Samoa|MP Northern Mariana Islands|AA Military (Americas)|AE Military (Europe)|AP Military (Pacific)")
    .split("|").map((s) => [s.slice(0, 2), s.slice(3)]),
);

/** State for US buyers, country for everyone else. Null when the address isn't known. */
export function placeOf(r: Pick<OverviewRow, "state" | "country">): string | null {
  const country = r.country?.trim() ?? "";
  if (country && !/^(united states|usa?)$/i.test(country)) return country;
  const state = r.state?.trim() ?? "";
  return (STATES[state.replace(/\./g, "").toUpperCase()] ?? state) || null;
}

export function topPlaces(rows: OverviewRow[], limit: number): { places: Slice[]; unknown: number } {
  const places = new Map<string, Slice>();
  let unknown = 0;
  for (const r of rows) {
    if (!counts(r)) continue;
    const name = placeOf(r);
    if (!name) { unknown++; continue; }
    const p = places.get(name) ?? { name, orders: 0, sales: 0 };
    p.orders++;
    p.sales += Number(r.total_amount);
    places.set(name, p);
  }
  return { places: [...places.values()].sort((a, b) => b.sales - a.sales || b.orders - a.orders).slice(0, limit), unknown };
}

const SIZES: [string, number][] = [["Under $15", 15], ["$15 to $29.99", 30], ["$30 to $49.99", 50], ["$50 to $99.99", 100], ["$100 and over", Infinity]];

export function orderSizes(rows: MetricRow[]): Slice[] {
  const sizes = SIZES.map(([name]) => ({ name, orders: 0, sales: 0 }));
  for (const r of rows) {
    if (!counts(r)) continue;
    const size = sizes[SIZES.findIndex(([, below]) => Number(r.total_amount) < below)];
    size.orders++;
    size.sales += Number(r.total_amount);
  }
  return sizes;
}

export function recentOrders(rows: OverviewRow[], limit: number): OverviewRow[] {
  return rows
    .filter((r) => r.order_date)
    .sort((a, b) => +new Date(b.order_date!) - +new Date(a.order_date!) || Number(b.sales_record_number || 0) - Number(a.sales_record_number || 0))
    .slice(0, limit);
}

/** Runs to the end of the period, so a month in progress looks unfinished rather than complete. */
export function chartPoints(series: MetricPoint[], range: Span | undefined, unit: Unit): ChartPoint[] {
  const points: ChartPoint[] = series.map((point, index) => ({ index, label: point.label, point }));
  if (!range || !series.length) return points;
  const step = unit === "day" ? addDays : unit === "week" ? addWeeks : addMonths;
  const first = unit === "day" ? startOfDay(range.from) : unit === "week" ? startOfWeek(range.from, { weekStartsOn: 1 }) : startOfMonth(range.from);
  for (let i = points.length, d = step(first, i); d <= range.to; d = step(first, ++i)) {
    points.push({ index: i, label: format(d, unit === "month" ? "MMM yyyy" : "MMM d"), point: null });
  }
  return points;
}

/** An average over no orders is unknown, not $0. */
export function pointValue(point: MetricPoint | null, metric: OverviewMetric): number | null {
  if (!point || (metric === "average" && point.orders === 0)) return null;
  return point[metric];
}

/** Round axis steps from 0 to just above the highest value: 0, 100, 200, 300, 400. */
export function axisTicks(highest: number, decimals = false): number[] {
  const rough = highest / 4 || 1;
  const size = 10 ** Math.floor(Math.log10(rough));
  let step = [1, 2, 2.5, 5, 10].map((m) => m * size).find((s) => s >= rough * 0.999)!;
  if (!decimals) step = Math.max(1, Math.ceil(step));
  return Array.from({ length: Math.max(1, Math.ceil(highest / step - 1e-9)) + 1 }, (_, i) => cents(i * step));
}
