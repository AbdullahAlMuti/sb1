import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { rpc } from "@/core/data/resource";
import { keys } from "@/core/data/keys";
import { syncProblemsQuery } from "@/modules/overview/useOverview";

interface EbayStats {
  summary: { totalOrders: number; ordersLast7d: number; latestSyncedAt: string | null };
}

export interface Seller {
  user_id: string;
  email: string | null;
  full_name: string | null;
  total_orders: number;
  orders_last_7d: number;
  latest_synced_at: string | null;
}

export const ebayStatsQuery = queryOptions({
  queryKey: [...keys.syncHealth.all, "stats"],
  queryFn: async () => (await rpc<EbayStats>("get_ebay_admin_stats")).summary,
});

const LIMIT = 200;

/** Customers with orders, latest sync first; the server sorts accounts that never synced last. */
export const sellersQuery = queryOptions({
  queryKey: [...keys.syncHealth.all, "sellers"],
  queryFn: async () => {
    const rows = await rpc<Seller[]>("search_ebay_users_admin", { search_query: "", status_filter: "all", limit_val: LIMIT, offset_val: 0 });
    return rows.filter((r) => r.latest_synced_at);
  },
});

export function prefetchEbay(queryClient: QueryClient) {
  void queryClient.prefetchQuery(ebayStatsQuery);
  void queryClient.prefetchQuery(sellersQuery);
  void queryClient.prefetchQuery(syncProblemsQuery);
}
