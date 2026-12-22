import { useQuery } from "@tanstack/react-query";
import { fetchAudit } from "@/core/data/audit";
import { keys } from "@/core/data/keys";
import { day } from "@/core/format";
import { StateLayout } from "./StateLayout";

/** What admins did to one customer, and why. */
export function AuditTrailList({ userId, limit = 10 }: { userId: string; limit?: number }) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: keys.audit.list({ userId, limit }),
    queryFn: () => fetchAudit({ userId, page: 1, pageSize: limit }),
  });
  return (
    <div className="border-t border-border">
      <StateLayout isLoading={isLoading} isError={isError} isEmpty={data?.rows.length === 0} onRetry={() => refetch()} emptyTitle="No admin actions yet">
        <ul className="divide-y divide-border">
          {data?.rows.map((r) => (
            <li key={r.id} className="flex min-h-[52px] items-center justify-between gap-4 px-4 py-1.5">
              <div className="min-w-0">
                <span className="block font-medium first-letter:uppercase">{r.action.replace(/_/g, " ").toLowerCase()}</span>
                {r.reason && <p className="truncate text-xs text-muted-foreground" title={r.reason}>{r.reason}</p>}
              </div>
              <span className="shrink-0 tabular-nums text-muted-foreground">{day(r.createdAt)}</span>
            </li>
          ))}
        </ul>
      </StateLayout>
    </div>
  );
}
