import { useState, type ReactNode } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { cn } from "@repo/ui/lib/utils";
import { SHOW_NET_EARNINGS, formatCurrency } from "./order-utils";
import type { MetricPoint, OrderMetrics } from "./useOrderMetrics";

type MetricKey = "sales" | "orders" | "items" | "average" | "cancelled" | "earnings";

/** Below this many earlier orders a percentage is noise (11 → 67 orders reads as "+509%"). */
const MIN_ORDERS_TO_COMPARE = 30;

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

const ALL_METRICS: { key: MetricKey; label: string; money: boolean }[] = [
  { key: "sales", label: "Gross sales", money: true },
  { key: "orders", label: "Orders", money: false },
  { key: "items", label: "Items sold", money: false },
  { key: "average", label: "Average order", money: true },
  { key: "cancelled", label: "Cancelled", money: false },
  { key: "earnings", label: "Net earnings", money: true },
];
const METRICS = ALL_METRICS.filter((m) => SHOW_NET_EARNINGS || m.key !== "earnings");

function Change({ now, before, neutral }: { now: number; before: number; neutral?: boolean }) {
  if (!before) return null;
  const pct = ((now - before) / Math.abs(before)) * 100;
  const text = `${Math.abs(pct) >= 100 ? Math.abs(pct).toFixed(0) : Math.abs(pct).toFixed(1)}%`;
  return (
    <span className={cn("text-xs font-medium tabular-nums", neutral ? "text-foreground/60" : pct >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400")}>
      <span className="sr-only">{pct >= 0 ? "Up" : "Down"} </span>
      <span aria-hidden>{pct >= 0 ? "↑" : "↓"} </span>
      {text}
    </span>
  );
}

function ChartTooltip({ active, payload, metric }: { active?: boolean; payload?: { payload: MetricPoint }[]; metric: (typeof ALL_METRICS)[number] }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-md">
      <div className="text-foreground/60">{point.tooltip}</div>
      <div className="mt-1 text-sm font-semibold tabular-nums text-foreground">
        {metric.money ? formatCurrency(point[metric.key]) : point[metric.key].toLocaleString("en-US")}
      </div>
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(...values);
  const y = (v: number) => (max > 0 ? 22 - (v / max) * 20 : 22);
  const points = values.length > 1 ? values.map((v, i) => `${(i / (values.length - 1)) * 80},${y(v)}`) : ["0,22", "80,22"];
  return (
    <svg viewBox="0 0 80 24" preserveAspectRatio="none" aria-hidden className="hidden h-6 min-w-0 text-blue-600 dark:text-blue-400 max-w-20 flex-1 min-[1500px]:block">
      <polyline points={points.join(" ")} fill="none" stroke="currentColor" strokeWidth={1.25} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function OrdersMetrics(props: { period: ReactNode; metrics: OrderMetrics | null; isLoading: boolean; failed: boolean; onRetry: () => void }) {
  const { metrics, isLoading, failed } = props;
  const [selected, setSelected] = useState<MetricKey | null>(null);
  const metric = METRICS.find((m) => m.key === selected);
  const show = metrics !== null;

  return (
    <section aria-label="Sales summary" className="px-2 sm:px-4">
      <div className="flex flex-col sm:flex-row sm:items-center">
        <div className="shrink-0 sm:border-r sm:border-border sm:pr-2">{props.period}</div>
        {failed ? (
          <div className="flex flex-1 items-center gap-3 px-4 py-4 text-[13px]">
            <span className="text-foreground/70">Sales figures couldn’t be loaded.</span>
            <button type="button" onClick={props.onRetry} className="font-medium underline underline-offset-4">Try again</button>
          </div>
        ) : (
          <div className={cn("relative flex min-w-0 flex-1 gap-1 overflow-x-auto py-1 transition-opacity [scrollbar-width:none] sm:pl-2", isLoading && show && "opacity-60")}>
            {METRICS.map((m) => {
              const cur = metrics?.current;
              const prev = metrics?.previous;
              const value = cur?.[m.key] ?? 0;
              const unknown = m.key === "earnings" && cur?.earningsKnown === 0;
              return (
                <button
                  key={m.key}
                  type="button"
                  title={[
                    m.key === "sales" && "Before eBay fees.",
                    m.key === "orders" && "Cancelled, $0 and duplicate rows are not counted.",
                    prev && `${m.money ? formatCurrency(prev[m.key]) : prev[m.key].toLocaleString("en-US")} in the same number of days just before.`,
                    selected === m.key ? "Click to hide the chart." : "Click to see the chart.",
                  ].filter(Boolean).join(" ")}
                  aria-expanded={selected === m.key}
                  onClick={() => setSelected(selected === m.key ? null : m.key)}
                  className={cn(
                    "flex min-w-[152px] flex-1 items-end justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors",
                    selected === m.key ? "bg-foreground/[0.06]" : "hover:bg-foreground/[0.03]",
                  )}
                >
                  <span className="shrink-0">
                    <span className="block truncate text-[13px] text-foreground/70">{m.label}</span>
                    {show ? (
                      <span className="mt-0.5 flex items-baseline gap-1.5 whitespace-nowrap">
                        <span className="text-sm font-semibold tabular-nums">
                          {unknown ? "—" : m.money ? formatCurrency(value) : value.toLocaleString("en-US")}
                        </span>
                        {prev && prev.orders >= MIN_ORDERS_TO_COMPARE && !unknown && <Change now={value} before={prev[m.key]} neutral={m.key === "cancelled"} />}
                      </span>
                    ) : (
                      <Skeleton className="mt-1 h-4 w-20" />
                    )}
                  </span>
                  {show && <Sparkline values={metrics.series.map((p) => p[m.key])} />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {metric && !failed && (
      <div className="flex min-w-0 flex-col px-2 pb-3 pt-3">
        <div className="mb-2 text-[13px] font-medium">{metric.label}</div>
        <div className="h-[180px] text-blue-600 dark:text-blue-400 lg:h-[200px]">
        {!show ? (
          <Skeleton className="h-full w-full" />
        ) : metrics.series.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-foreground/60">No sales in this period</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={metrics.series} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={36} tickMargin={8} tick={{ fontSize: 11, fill: "hsl(var(--foreground) / 0.6)" }} />
              <YAxis
                width={48}
                tickLine={false}
                axisLine={false}
                tickCount={4}
                allowDecimals={metric.money}
                tick={{ fontSize: 11, fill: "hsl(var(--foreground) / 0.6)" }}
                tickFormatter={(v: number) => (metric.money ? `$${compact.format(v)}` : compact.format(v))}
              />
              <Tooltip content={<ChartTooltip metric={metric} />} cursor={{ stroke: "hsl(var(--foreground) / 0.25)" }} />
              <Area
                type="linear"
                dataKey={metric.key}
                stroke="currentColor"
                strokeWidth={1.75}
                fill="currentColor"
                fillOpacity={0.07}
                dot={metrics.series.length === 1}
                activeDot={{ r: 3.5, strokeWidth: 0 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
        </div>
      </div>
      )}
    </section>
  );
}
