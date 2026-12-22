import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { cardClass, StatCard, TabBar } from "@/core/ui/Card";
import { DataTable, type Column } from "@/core/ui/DataTable";
import { PageHeader } from "@/core/ui/PageHeader";
import { StatusBadge } from "@/core/ui/StatusBadge";
import { day, num } from "@/core/format";
import { CustomerCell } from "@/modules/users/CustomerCell";
import { isFailing, type SyncProblem } from "@/modules/overview/syncProblems";
import { syncProblemsQuery } from "@/modules/overview/useOverview";
import { ebayStatsQuery, sellersQuery, type Seller } from "./useEbay";

const PAGE_SIZE = 25;
const WEEK = 7 * 86_400_000;

type Row = Seller & { problem?: SyncProblem };

function SyncStatus({ row }: { row: Row }) {
  if (row.problem) return <StatusBadge value={row.problem.reason} tone="red" />;
  const recent = Date.now() - Date.parse(row.latest_synced_at!) < WEEK;
  return recent ? <StatusBadge value="Working" tone="green" /> : <StatusBadge value="Not synced this week" tone="gray" />;
}

const columns: Column<Row>[] = [
  { id: "customer", header: "Customer", cell: (r) => <CustomerCell id={r.user_id} name={r.full_name} email={r.email} /> },
  { id: "status", header: "Sync", cell: (r) => <SyncStatus row={r} /> },
  { id: "week", header: "Orders this week", from: "lg", className: "text-right tabular-nums", cell: (r) => num(r.orders_last_7d) },
  { id: "orders", header: "All orders", from: "sm", className: "text-right tabular-nums", cell: (r) => num(r.total_orders) },
  { id: "last", header: "Last sync", from: "sm", className: "tabular-nums", cell: (r) => day(r.latest_synced_at) },
];

/** Whether eBay orders reach the customers, and who is stuck. */
export default function EbayOrdersPage() {
  const navigate = useNavigate();
  const stats = useQuery(ebayStatsQuery);
  const sellers = useQuery(sellersQuery);
  const problems = useQuery(syncProblemsQuery);
  const [tab, setTab] = useState("all");
  const [page, setPage] = useState(1);

  const byUser = new Map(problems.data?.map((p) => [p.userId, p]));
  const all: Row[] = (sellers.data ?? []).map((s) => {
    const problem = byUser.get(s.user_id);
    return { ...s, problem: isFailing(problem, s.latest_synced_at) ? problem : undefined };
  });
  const failing = all.filter((r) => r.problem);
  const rows = tab === "failing" ? failing : all;
  const ready = sellers.isSuccess && problems.isSuccess;
  const value = (v: string) => (stats.data ? v : stats.isError ? "–" : "…");

  return (
    <div className="space-y-4">
      <PageHeader title="eBay orders" description="Orders the extension brings in from eBay" />
      <StatCard
        label="Key numbers"
        stats={[
          { label: "Orders this week", value: value(num(stats.data?.ordersLast7d)) },
          { label: "All orders", value: value(num(stats.data?.totalOrders)) },
          { label: "Sellers with orders", value: ready ? num(all.length) : sellers.isError ? "–" : "…" },
          { label: "Last sync", value: value(day(stats.data?.latestSyncedAt)) },
        ]}
      />
      <section className={cardClass}>
        <TabBar
          tabs={[
            { id: "all", label: "All sellers", count: ready ? all.length : undefined },
            { id: "failing", label: "Sync failing", count: ready ? failing.length : undefined },
          ]}
          value={tab}
          onChange={(t) => { setTab(t); setPage(1); }}
        />
        <DataTable<Row>
          columns={columns}
          rows={rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
          rowKey={(r) => r.user_id}
          isLoading={sellers.isLoading || problems.isLoading}
          isError={sellers.isError || problems.isError}
          onRetry={() => { void sellers.refetch(); void problems.refetch(); }}
          onRowClick={(r) => navigate(`/users/${r.user_id}`)}
          page={page}
          pageSize={PAGE_SIZE}
          total={rows.length}
          onPageChange={setPage}
          emptyTitle={tab === "failing" ? "Every sync is working" : "No seller has synced orders yet"}
        />
      </section>
    </div>
  );
}
