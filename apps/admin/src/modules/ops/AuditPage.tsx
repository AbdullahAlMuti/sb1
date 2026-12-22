import { useDeferredValue, useState } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { cardClass, linkClass, SearchBox } from "@/core/ui/Card";
import { DataTable, type Column } from "@/core/ui/DataTable";
import { PageHeader } from "@/core/ui/PageHeader";
import { fetchAudit, type AuditEntry } from "@/core/data/audit";
import { keys } from "@/core/data/keys";

const PAGE_SIZE = 25;

const columns: Column<AuditEntry>[] = [
  { id: "action", header: "Action", cell: (r) => <span className="block max-w-[220px] truncate font-medium first-letter:uppercase sm:max-w-[320px]" title={r.action}>{r.action.replace(/_/g, " ").toLowerCase()}</span> },
  { id: "reason", header: "Reason", from: "sm", cell: (r) => <span className="block max-w-[240px] truncate lg:max-w-[420px]" title={r.reason ?? undefined}>{r.reason || "–"}</span> },
  { id: "customer", header: "Customer", from: "lg", cell: (r) => (r.customerId ? <Link className={linkClass} to={`/users/${r.customerId}`}>Open</Link> : "–") },
  { id: "when", header: "When", className: "tabular-nums", cell: (r) => format(new Date(r.createdAt), "MMM d, HH:mm") },
];

/** Every admin action, newest first. Rows cannot be changed. */
export default function AuditPage() {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const search = useDeferredValue(q.trim().replace(/[%\\]/g, "").replace(/[\s_]+/g, "_"));

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: keys.audit.list({ view: "all", search, page }),
    queryFn: () => fetchAudit({ search, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Settings" description="Every admin action, newest first. Nothing here can be changed." />
      <section className={cardClass}>
        <div className="border-b border-border px-4">
          <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search action" />
        </div>
        <DataTable<AuditEntry>
          columns={columns}
          rows={data?.rows ?? []}
          rowKey={(r) => r.id}
          isLoading={isLoading}
          isError={isError}
          onRetry={() => refetch()}
          page={page}
          pageSize={PAGE_SIZE}
          total={data?.total}
          onPageChange={setPage}
          emptyTitle={q ? "No action matches this search" : "No admin actions yet"}
        />
      </section>
    </div>
  );
}
