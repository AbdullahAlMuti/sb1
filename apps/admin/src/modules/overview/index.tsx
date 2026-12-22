import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { cardClass, CardHead, linkClass, Note, StatCard } from "@/core/ui/Card";
import { PageHeader } from "@/core/ui/PageHeader";
import { StateLayout } from "@/core/ui/StateLayout";
import { day, num } from "@/core/format";
import { planName } from "@/modules/users/status";
import { useUserCounts, useUsers } from "@/modules/users/useUsers";
import { aiAlertItem } from "./aiAlert";
import { aiAlertQuery, syncQuery } from "./useOverview";

function Item({ to, title, sub, end }: { to: string; title: string; sub: string; end: string }) {
  return (
    <Link to={to} className="flex min-h-[52px] items-center justify-between gap-4 border-t border-border px-4 py-1.5 hover:bg-muted/60">
      <span className="min-w-0">
        <span className="block truncate font-medium" title={title}>{title}</span>
        <span className="block truncate text-xs text-muted-foreground" title={sub}>{sub}</span>
      </span>
      <span className="shrink-0 tabular-nums text-muted-foreground">{end}</span>
    </Link>
  );
}

/** Every number here comes from a query; money stays empty until Stripe is connected. */
export default function OverviewPage() {
  const counts = useUserCounts();
  const sync = useQuery(syncQuery);
  const ai = useQuery(aiAlertQuery);
  const latest = useUsers({ tab: "all", search: "", page: 1 });

  const c = counts.data;
  const attention = [
    ...(ai.data ? [aiAlertItem(ai.data)] : []),
    ...(sync.data?.alerts ?? []).map(({ userId, ...s }) => ({ to: `/users/${userId}`, ...s })),
    ...(c?.unconfirmed ? [{ to: "/users?view=unconfirmed", title: "Plans without a confirmed payment", sub: "On a plan, but Stripe has not confirmed it", end: num(c.unconfirmed) }] : []),
    ...(c?.ended ? [{ to: "/users?view=ended", title: "Trials ended without buying", sub: "A message could bring them back", end: num(c.ended) }] : []),
  ];
  const noStripe = "Stripe not connected yet";

  return (
    <div className="space-y-4">
      <PageHeader title="Home" description={format(new Date(), "EEEE, MMMM d")} />
      <StatCard
        label="Key numbers"
        stats={[
          { label: "Paid customers", value: c ? num(c.paid) : counts.isError ? "–" : "…", note: c ? `${num(c.trial)} on trial, ${num(c.all)} accounts` : "\u00a0", to: "/users?view=paid" },
          { label: "Received this month", value: "–", note: noStripe, to: "/payments" },
          { label: "Expected next month", value: "–", note: noStripe, to: "/payments?view=upcoming" },
          { label: "Refunds this month", value: "–", note: noStripe, to: "/payments?view=refunds" },
        ]}
      />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className={cardClass}>
          <CardHead title="Needs attention" />
          <StateLayout
            isLoading={counts.isLoading || sync.isLoading || ai.isLoading}
            isError={counts.isError || sync.isError || ai.isError}
            onRetry={() => { void counts.refetch(); void sync.refetch(); void ai.refetch(); }}
          >
            {attention.length ? attention.map((a) => <Item key={a.to} {...a} />) : <Note title="Nothing needs you today" />}
          </StateLayout>
        </section>
        <section className={cardClass}>
          <CardHead title="New customers"><Link to="/users" className={linkClass}>View all</Link></CardHead>
          <StateLayout isLoading={latest.isLoading} isError={latest.isError} isEmpty={latest.data?.rows.length === 0} onRetry={() => latest.refetch()}>
            {latest.data?.rows.slice(0, 6).map((u) => (
              <Item key={u.id} to={`/users/${u.id}`} title={u.full_name || u.email || "No name"} sub={u.plan ? planName(u.plan) : "No plan"} end={day(u.created_at)} />
            ))}
          </StateLayout>
        </section>
      </div>
    </div>
  );
}
