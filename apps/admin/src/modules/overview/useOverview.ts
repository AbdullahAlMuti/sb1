import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { list } from "@/core/data/resource";
import { keys } from "@/core/data/keys";
import type { OpenAlert } from "./aiAlert";
import { groupSyncErrors, syncAlerts, type SyncError, type SyncState } from "./syncProblems";
import { prefetchUsers } from "@/modules/users/useUsers";

/** Failed syncs per customer, and the ones that need attention as of now. */
export const syncQuery = queryOptions({
  queryKey: [...keys.overview.all, "sync"],
  queryFn: async () => {
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const logs = { gte: { column: "created_at", value: since }, order: { column: "created_at" }, page: 1, pageSize: 500 };
    const [errors, worked, states] = await Promise.all([
      list<SyncError>("ebay_sync_logs", { ...logs, select: "user_id, created_at, metadata, profiles!inner(email, full_name)", filters: { status: "error" } }),
      list<{ user_id: string; created_at: string }>("ebay_sync_logs", { ...logs, select: "user_id, created_at", filters: { status: "success" } }),
      list<SyncState>("user_ebay_settings", { select: "user_id, is_sync_enabled, schedule_mode, schedule_saved_at, last_success_at, profiles!inner(email, full_name)" }),
    ]);
    return { problems: groupSyncErrors(errors.rows), alerts: syncAlerts(errors.rows, worked.rows, states.rows, Date.now()) };
  },
});

/** The open warning that AI writing stopped, if there is one. */
export const aiAlertQuery = queryOptions({
  queryKey: [...keys.overview.all, "ai"],
  queryFn: async () => (await list<OpenAlert>("admin_alerts", { select: "message, metadata", filters: { alert_type: "ai_writing", status: "open" }, page: 1, pageSize: 1 })).rows[0] ?? null,
});

export function prefetchOverview(queryClient: QueryClient) {
  prefetchUsers(queryClient);
  void queryClient.prefetchQuery(syncQuery);
  void queryClient.prefetchQuery(aiAlertQuery);
}
