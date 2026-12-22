import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { cardClass, SearchBox, TabBar } from "@/core/ui/Card";
import { DataTable, type Column } from "@/core/ui/DataTable";
import { PageHeader } from "@/core/ui/PageHeader";
import { StatusBadge } from "@/core/ui/StatusBadge";
import { day, num } from "@/core/format";
import { CustomerCell } from "./CustomerCell";
import { planName, planState, STATE_LABEL } from "./status";
import { USERS_PAGE_SIZE, useUserCounts, useUsers, type UserRow, type UserTab } from "./useUsers";

const TABS: { id: UserTab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "paid", label: "Paid" },
  { id: "trial", label: "Trial" },
  { id: "ended", label: "Trial ended" },
  { id: "unconfirmed", label: "Payment not confirmed" },
];

const columns: Column<UserRow>[] = [
  { id: "customer", header: "Customer", cell: (r) => <CustomerCell id={r.id} name={r.full_name} email={r.email} /> },
  { id: "plan", header: "Plan", from: "sm", cell: (r) => planName(r.plan) },
  { id: "status", header: "Status", cell: (r) => <UserStatus user={r} /> },
  { id: "credits", header: "Credits", from: "lg", className: "text-right tabular-nums", cell: (r) => num(r.credits) },
  { id: "joined", header: "Joined", from: "sm", className: "tabular-nums", cell: (r) => day(r.created_at) },
];

function UserStatus({ user }: { user: UserRow }) {
  if (user.is_active === false) return <StatusBadge value="Suspended" />;
  const { text, tone } = STATE_LABEL[planState(user.plan)];
  return <StatusBadge value={text} tone={tone} />;
}

export default function UsersPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.id === params.get("view"))?.id ?? "all";
  const search = params.get("q") ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const [input, setInput] = useState(search);

  const go = (next: { view?: string; q?: string; page?: number }) => {
    const p = { view: tab as string, q: search, page: 1, ...next };
    setParams(
      { ...(p.view !== "all" && { view: p.view }), ...(p.q && { q: p.q }), ...(p.page > 1 && { page: String(p.page) }) },
      { replace: true },
    );
  };

  // Search after a short pause in typing.
  useEffect(() => {
    if (input === search) return;
    const t = setTimeout(() => go({ q: input }), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input]);

  const users = useUsers({ tab, search, page });
  const { data: counts } = useUserCounts();

  return (
    <div className="space-y-4">
      <PageHeader title="Customers" description={counts ? `${num(counts.all)} accounts, ${num(counts.paid)} paying` : "\u00a0"} />
      <section className={cardClass}>
        <TabBar tabs={TABS.map((t) => ({ ...t, count: counts?.[t.id] }))} value={tab} onChange={(view) => go({ view })}>
          <SearchBox value={input} onChange={setInput} placeholder="Search name or email" />
        </TabBar>
        <DataTable<UserRow>
          columns={columns}
          rows={users.data?.rows ?? []}
          rowKey={(r) => r.id}
          isLoading={users.isLoading}
          isError={users.isError}
          onRetry={() => users.refetch()}
          onRowClick={(r) => navigate(`/users/${r.id}`)}
          page={page}
          pageSize={USERS_PAGE_SIZE}
          total={users.data?.total}
          onPageChange={(n) => go({ page: n })}
          emptyTitle={search ? "No customer matches this search" : "No customers here"}
        />
      </section>
    </div>
  );
}
