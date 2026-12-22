import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { cn } from "@repo/ui/lib/utils";
import { formatCurrency } from "../ebay-orders/order-utils";
import { axisTicks, pointValue, type ChartPoint, type OverviewMetric } from "./overview-data";
import { cardClass } from "./Card";
import type { OverviewData } from "./useOverview";

const METRICS: { key: OverviewMetric; label: string; money: boolean; note: string }[] = [
  { key: "sales", label: "Sales", money: true, note: "Before eBay fees. Cancelled orders are not counted." },
  { key: "orders", label: "Orders", money: false, note: "Cancelled, $0 and duplicate rows are not counted." },
  { key: "items", label: "Items sold", money: false, note: "Units in the orders counted." },
  { key: "average", label: "Average order", money: true, note: "Sales divided by orders." },
];
type Metric = (typeof METRICS)[number];

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const show = (m: Metric, v: number) => (m.money ? formatCurrency(v) : v.toLocaleString("en-US"));
const tick = { fontSize: 11, fill: "hsl(var(--foreground) / 0.65)" };

function ChartTooltip({ active, payload, metric }: { active?: boolean; payload?: { payload: ChartPoint }[]; metric: Metric }) {
  const point = payload?.[0]?.payload.point;
  if (!active || !point) return null;
  const value = pointValue(point, metric.key);
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs text-foreground shadow-md">
      <div className="text-foreground/65">{point.tooltip}</div>
      <div className="mt-0.5 text-sm font-semibold tabular-nums">{value === null ? "No orders" : show(metric, value)}</div>
      {metric.key !== "orders" && value !== null && <div className="tabular-nums text-foreground/65">{point.orders.toLocaleString("en-US")} {point.orders === 1 ? "order" : "orders"}</div>}
    </div>
  );
}

/** The earlier figure itself, so nobody has to work out what a percentage was measured against. */
function Before({ data, metric }: { data: OverviewData; metric: Metric }) {
  if (!data.previous) return null;
  const none = data.previous.orders === 0;
  return (
    <span className="block truncate text-xs leading-5 tabular-nums text-foreground/65">
      {none ? (data.known ? "No earlier orders" : "") : `from ${show(metric, data.previous[metric.key])}`}
    </span>
  );
}

export function SalesCard({ data }: { data: OverviewData | undefined }) {
  const [selected, setSelected] = useState<OverviewMetric>("sales");
  const metric = METRICS.find((m) => m.key === selected)!;
  const ticks = axisTicks(Math.max(0, ...(data?.points ?? []).map((p) => pointValue(p.point, selected) ?? 0)), metric.money);

  return (
    <section aria-label="Sales summary" aria-busy={!data} className={cardClass}>
      <div className="grid grid-cols-2 lg:grid-cols-4">
        {METRICS.map((m) => (
          <button
            key={m.key}
            type="button"
            title={m.note}
            aria-pressed={selected === m.key}
            onClick={() => setSelected(m.key)}
            className={cn(
              "relative flex min-w-0 flex-col px-4 pb-3 pt-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              selected === m.key ? "after:absolute after:bottom-0 after:left-4 after:h-0.5 after:w-8 after:bg-blue-600 dark:after:bg-blue-400" : "hover:bg-foreground/[0.03]",
            )}
          >
            <span className="block text-[13px] text-foreground/70">{m.label}</span>
            {data ? (
              <>
                <span className="mt-0.5 block truncate text-xl font-semibold leading-8 tracking-tight tabular-nums sm:text-2xl sm:leading-8">
                  {!data.known || (m.key === "average" && data.current.orders === 0) ? "–" : show(m, data.current[m.key])}
                </span>
                <Before data={data} metric={m} />
              </>
            ) : (
              <>
                <Skeleton className="mb-2 mt-1.5 h-6 w-24" />
                <Skeleton className="h-4 w-20" />
              </>
            )}
          </button>
        ))}
      </div>

      <div>
        <div className="h-[220px] px-3 pb-3 pt-4 text-blue-600 dark:text-blue-400 sm:h-[260px]">
          {!data ? (
            <Skeleton className="h-full w-full" />
          ) : data.current.orders === 0 ? (
            <div className="flex h-full items-center justify-center px-4 text-center text-[13px] text-foreground/65">
              {data.known ? "No sales in this period" : "Orders from this period haven’t been synced yet"}
            </div>
          ) : (
            <>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.points} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap="18%">
                  <CartesianGrid vertical={false} stroke="hsl(var(--border) / 0.6)" />
                  <XAxis dataKey="index" tickFormatter={(i: number) => data.points[i]?.label ?? ""} tickLine={false} axisLine={{ stroke: "hsl(var(--border))" }} minTickGap={36} tickMargin={8} tick={tick} />
                  <YAxis width={44} tickLine={false} axisLine={false} ticks={ticks} domain={[0, ticks[ticks.length - 1]]} interval={0} tick={tick} tickFormatter={(v: number) => (metric.money ? `$${compact.format(v)}` : compact.format(v))} />
                  <Tooltip content={<ChartTooltip metric={metric} />} cursor={{ fill: "hsl(var(--foreground) / 0.05)" }} isAnimationActive={false} />
                  <Bar dataKey={(p: ChartPoint) => pointValue(p.point, metric.key)} fill="currentColor" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
              <table className="sr-only">
                <caption>{metric.label} over time</caption>
                <tbody>
                  {data.points.map((p) => p.point && <tr key={p.index}><th scope="row">{p.point.tooltip}</th><td>{show(metric, pointValue(p.point, metric.key) ?? 0)}</td></tr>)}
                </tbody>
              </table>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
