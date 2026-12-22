import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { list } from "@/core/data/resource";
import { keys } from "@/core/data/keys";
import { groupSyncErrors, type SyncError } from "./syncProblems";
import { prefetchUsers } from "@/modules/users/useUsers";

/** Customers whose eBay sync failed in the last 7 days. */
export const syncProblemsQuery = queryOptions({
  queryKey: [...keys.overview.all, "sync"],
  queryFn: async () => {
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const { rows } = await list<SyncError>("ebay_sync_logs", {
      select: "user_id, created_at, metadata, profiles!inner(email, full_name)",
      filters: { status: "error" },
      gte: { column: "created_at", value: since },
      order: { column: "created_at" },
      page: 1,
      pageSize: 500,
    });
    return groupSyncErrors(rows);
  },
});

export function prefetchOverview(queryClient: QueryClient) {
  prefetchUsers(queryClient);
  void queryClient.prefetchQuery(syncProblemsQuery);
}
