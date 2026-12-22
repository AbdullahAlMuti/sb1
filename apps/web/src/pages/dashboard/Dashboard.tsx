import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronDown, CircleAlert } from "lucide-react";
import { endOfDay, format, isToday, startOfDay } from "date-fns";
import type { DateRange } from "react-day-picker";
import { useAuth } from "@repo/auth/hooks/useAuth";
import { Button } from "@repo/ui/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@repo/ui/components/ui/dropdown-menu";
import { cn } from "@repo/ui/lib/utils";
import { syncErrorText } from "@/lib/order-sync";
import { formatCurrency, formatDay, orderNumber } from "@/components/dashboard/ebay-orders/order-utils";
import { syncedText, type OrdersStart } from "@/components/dashboard/ebay-orders/orders-start";
import { Status } from "@/components/dashboard/ebay-orders/OrdersTable";
import { presetLabel, presetRange, spanText } from "@/components/dashboard/ebay-orders/period";
import { PeriodPicker } from "@/components/dashboard/ebay-orders/PeriodPicker";
import { Breakdown } from "@/components/dashboard/overview/Breakdown";
import { Card, cardClass, linkClass, LoadingRows, Note } from "@/components/dashboard/overview/Card";
import { SalesCard } from "@/components/dashboard/overview/SalesCard";
import { firstPreset, useOverview, type CompareWith } from "@/components/dashboard/overview/useOverview";

const SYNC_SETTINGS = "/dashboard/ebay/settings/connectors";
const COMPARE: { value: CompareWith; label: string }[] = [
  { value: "period", label: "Previous period" },
  { value: "year", label: "Same dates last year" },
  { value: "none", label: "No comparison" },
];

function freshness({ latestOrder, lastSync }: OrdersStart) {
  if (!lastSync) return latestOrder ? `Orders up to ${format(latestOrder, "MMM d, yyyy")}` : "";
  const synced = syncedText(lastSync);
  return latestOrder && !isToday(latestOrder)
    ? `Orders up to ${format(latestOrder, "MMM d, yyyy")}. ${synced}.`
    : `${synced}.`;
}

export default function Dashboard() {
  const { user } = useAuth();
  return user ? <Overview key={user.id} userId={user.id} /> : null;
}

function Overview({ userId }: { userId: string }) {
  // Nothing chosen yet means the most recent month that has orders.
  const [chosen, setChosen] = useState<{ preset: string; range: DateRange | undefined } | null>(null);
  const [compare, setCompare] = useState<CompareWith>("period");
  const { start, data, failed, comparison, comparisonFailed, open, retry } = useOverview(userId, chosen ? chosen.range ?? {} : "first", compare);

  const preset = chosen?.preset ?? firstPreset(start);
  const range = chosen ? chosen.range : presetRange(preset);
  const neverSynced = !!start && !start.latestOrder && !start.lastSync;
  const errorCode = start?.sync?.errorCode;
  const tasks = [
    !!open?.alerts && { text: `${open.alerts.toLocaleString("en-US")} unread ${open.alerts === 1 ? "alert" : "alerts"}`, to: "/dashboard/ebay/alerts" },
    !!open?.drafts && { text: `${open.drafts.toLocaleString("en-US")} draft ${open.drafts === 1 ? "listing" : "listings"}`, to: "/dashboard/ebay/listings" },
  ].filter((t) => !!t);

  return (
    <div className="space-y-3 sm:space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="font-[inherit] text-lg font-semibold leading-7">Overview</h1>
          <p className="min-h-5 text-[13px] leading-5 text-foreground/65">
            {start && (neverSynced ? "No orders synced yet" : freshness(start))}
            {!neverSynced && start?.sync?.mode === "off" && !errorCode && (
              <> Automatic sync is off. <Link to={SYNC_SETTINGS} className={linkClass}>Turn on</Link></>
            )}
            {start && tasks.map(({ text, to }) => (
              <span key={to}> · <Link to={to} className="whitespace-nowrap underline decoration-foreground/30 underline-offset-4 hover:text-foreground hover:decoration-current">{text}</Link></span>
            ))}
          </p>
        </div>
        {!neverSynced && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-lg border border-border bg-card">
              <PeriodPicker
                value={preset}
                label={start || chosen ? presetLabel(preset, range) : "Loading…"}
                range={range}
                align="end"
                onPreset={(v) => setChosen({ preset: v, range: presetRange(v) })}
                onCustom={(r) => setChosen({ preset: "custom", range: { from: startOfDay(r.from), to: endOfDay(r.to) } })}
              />
            </div>
            {range && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-[38px] gap-2 rounded-lg border-border bg-card px-3 text-[13px] font-medium hover:bg-muted hover:text-foreground">
                    {compare === "none" ? "No comparison" : data?.previousSpan ? `vs ${spanText(data.previousSpan.from, data.previousSpan.to)}` : "Compare"}
                    <ChevronDown className="h-3.5 w-3.5 text-foreground/50" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  {COMPARE.map((c) => (
                    <DropdownMenuItem key={c.value} onSelect={() => setCompare(c.value)} className={cn("justify-between focus:bg-muted focus:text-foreground", compare === c.value && "font-medium")}>
                      {c.label}{compare === c.value && <Check className="h-4 w-4" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        )}
      </header>

      {errorCode && (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-[13px]">
          <CircleAlert aria-hidden className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
          <span className="min-w-0 flex-1">{syncErrorText(errorCode)}</span>
          <Link to={SYNC_SETTINGS} className={linkClass}>Open sync settings</Link>
        </div>
      )}

      {neverSynced ? (
        <section className="rounded-xl border border-border bg-card px-4 py-14 text-center">
          <h2 className="font-[inherit] text-base font-semibold">See your eBay sales here</h2>
          <p className="mx-auto mb-5 mt-1 max-w-sm text-[13px] leading-5 text-foreground/70">Sync your eBay orders once and this page fills in with your sales, best sellers and recent orders.</p>
          <Link to={SYNC_SETTINGS} className="inline-flex h-9 items-center rounded-lg bg-foreground px-4 text-[13px] font-medium text-background hover:bg-foreground/85">Set up order sync</Link>
        </section>
      ) : failed ? (
        <section role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border bg-card px-4 py-6 text-[13px]">
          <span className="text-foreground/75">Your sales figures couldn’t be loaded. Your orders are safe.</span>
          <button type="button" onClick={retry} className={linkClass}>Try again</button>
        </section>
      ) : (
        <>
          <SalesCard data={data} />

          <div className={cn(cardClass, "grid divide-y divide-border lg:grid-cols-2 lg:divide-x lg:divide-y-0")}>
            <Card title="Compare periods" bare>
              {comparisonFailed ? (
                <Note>These figures couldn’t be loaded. <button type="button" onClick={retry} className={linkClass}>Try again</button></Note>
              ) : !comparison ? <LoadingRows rows={4} /> : (
                <table className="w-full text-[13px] tabular-nums">
                  <thead>
                    <tr className="text-xs text-foreground/65 [&>th]:pb-1 [&>th]:font-medium">
                      <th className="pl-4 text-left">Period</th><th className="px-2 text-right">Orders</th><th className="hidden px-2 text-right sm:table-cell">Average</th><th className="pr-4 text-right">Sales</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparison.map((c) => (
                      <tr key={c.label} className="border-b border-border/60 last:border-0">
                        <th scope="row" className="py-2.5 pl-4 text-left font-normal"><span className="mr-2 whitespace-nowrap">{c.label}</span>{" "}<span className="whitespace-nowrap text-xs text-foreground/65">{spanText(c.from, c.to)}</span></th>
                        <td className="px-2 text-right">{c.totals.orders.toLocaleString("en-US")}</td>
                        <td className="hidden px-2 text-right sm:table-cell">{c.totals.orders ? formatCurrency(c.totals.average) : "–"}</td>
                        <td className="pr-4 text-right font-medium">{formatCurrency(c.totals.sales)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
            <Breakdown data={data} />
          </div>
        </>
      )}

      {!neverSynced && !failed && (
        <Card title="Recent orders" action={<Link to="/dashboard/ebay/orders" className={linkClass}>View all</Link>}>
          {!data ? <LoadingRows rows={5} /> : data.recent.length === 0 ? <Note>No orders in this period</Note> : (
            <div className="divide-y divide-border/60">
              {data.recent.map((o) => (
                <Link
                  key={o.id}
                  to="/dashboard/ebay/orders"
                  state={{ search: o.ebay_order_id }}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-2.5 text-[13px] hover:bg-foreground/[0.03] sm:grid-cols-[4.5rem_4rem_minmax(0,1fr)_auto_5rem]"
                >
                  <span className="truncate font-semibold tabular-nums">{orderNumber(o)}</span>
                  <span className="hidden whitespace-nowrap text-foreground/65 sm:block">{formatDay(o.order_date, "MMM d")}</span>
                  <span className="order-3 truncate text-foreground/80 sm:order-none" title={o.item_title ?? undefined}>{o.item_title || `Order ${o.ebay_order_id}`}</span>
                  <span className="order-4 justify-self-end sm:order-none"><Status status={o.order_status} plain /></span>
                  <span className="order-2 text-right font-medium tabular-nums sm:order-none">{formatCurrency(Number(o.total_amount || 0))}</span>
                </Link>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
