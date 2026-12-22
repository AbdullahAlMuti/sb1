import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { cardClass, Note, TabBar } from "@/core/ui/Card";
import { DataTable, type Column } from "@/core/ui/DataTable";
import { PageHeader } from "@/core/ui/PageHeader";
import { StatusBadge } from "@/core/ui/StatusBadge";
import { list } from "@/core/data/resource";
import { keys } from "@/core/data/keys";
import { day } from "@/core/format";
import { CustomerCell } from "@/modules/users/CustomerCell";

const EMPTY = {
  all: "No payments yet",
  upcoming: "No upcoming renewals",
  failed: "No failed payments",
  refunds: "No refunds",
} as const;

const TABS = [
  { id: "all", label: "All" },
  { id: "upcoming", label: "Upcoming renewals" },
  { id: "failed", label: "Failed" },
  { id: "refunds", label: "Refunds" },
  { id: "checkouts", label: "Checkouts" },
];

interface Checkout {
  id: string;
  user_id: string | null;
  email: string | null;
  status: string | null;
  stripe_checkout_session_id: string | null;
  created_at: string;
  plans: { display_name: string } | null;
}

const PAGE_SIZE = 25;

const columns: Column<Checkout>[] = [
  { id: "customer", header: "Customer", cell: (r) => <CustomerCell id={r.user_id} name={null} email={r.email} /> },
  { id: "plan", header: "Plan", from: "sm", cell: (r) => (r.plans ? `eBay ${r.plans.display_name}` : "–") },
  {
    id: "status",
    header: "Status",
    cell: (r) => (r.status === "completed" ? <StatusBadge value="Completed" /> : <StatusBadge value={!r.status || r.status === "pending" ? "Not finished" : r.status} tone="gray" />),
  },
  { id: "mode", header: "Mode", from: "lg", cell: (r) => (r.stripe_checkout_session_id?.startsWith("cs_test_") ? "Test" : "Live") },
  { id: "started", header: "Started", from: "sm", className: "tabular-nums", cell: (r) => day(r.created_at) },
];

/** Checkouts customers started, finished or not. */
function Checkouts() {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: keys.checkoutSessions.list({ page }),
    queryFn: () =>
      list<Checkout>("checkout_sessions", {
        select: "id, user_id, email, status, stripe_checkout_session_id, created_at, plans(display_name)",
        order: { column: "created_at" },
        page,
        pageSize: PAGE_SIZE,
        withCount: true,
      }),
    placeholderData: keepPreviousData,
  });
  return (
    <DataTable<Checkout>
      columns={columns}
      rows={data?.rows ?? []}
      rowKey={(r) => r.id}
      isLoading={isLoading}
      isError={isError}
      onRetry={() => refetch()}
      page={page}
      pageSize={PAGE_SIZE}
      total={data?.count}
      onPageChange={setPage}
      emptyTitle="No checkouts yet"
    />
  );
}

export default function PaymentsPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.id === params.get("view"))?.id ?? "all";
  return (
    <div className="space-y-4">
      <PageHeader title="Payments" description="Stripe is not connected yet" />
      <section className={cardClass}>
        <TabBar tabs={TABS} value={tab} onChange={(view) => setParams(view === "all" ? {} : { view }, { replace: true })} />
        {tab === "checkouts" ? <Checkouts /> : <Note title={EMPTY[tab as keyof typeof EMPTY]}>They show here once Stripe is connected.</Note>}
      </section>
    </div>
  );
}
