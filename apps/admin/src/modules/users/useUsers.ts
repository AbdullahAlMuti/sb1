import { keepPreviousData, queryOptions, useQuery, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@repo/api-client/supabase/client";
import { rpc } from "@/core/data/resource";
import { keys } from "@/core/data/keys";
import { cleanSearch, type PlanState, type UserPlan } from "./status";

export const USERS_PAGE_SIZE = 25;
export type UserTab = "all" | Exclude<PlanState, "none">;

export interface UserRow {
  id: string;
  email: string | null;
  full_name: string | null;
  credits: number | null;
  is_active: boolean | null;
  created_at: string;
  plan: UserPlan | null;
}

export interface UsersQuery {
  tab: UserTab;
  search: string;
  page: number;
}

const PLAN = "status, stripe_subscription_id, current_period_end, trial_end, plans(display_name)";
const USER = "id, email, full_name, credits, is_active, created_at";

// The generated types do not cover filters on embedded tables.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = any;

/** `planState` as a server filter; needs `user_plans!inner` in the select. */
function applyState(query: Query, tab: UserTab): Query {
  const now = new Date().toISOString();
  const p = { referencedTable: "user_plans" };
  switch (tab) {
    case "paid":
      return query.neq("user_plans.status", "trialing").not("user_plans.stripe_subscription_id", "is", null).gt("user_plans.current_period_end", now);
    case "trial":
      return query.eq("user_plans.status", "trialing").gt("user_plans.trial_end", now);
    case "ended":
      return query.eq("user_plans.status", "trialing").or(`trial_end.is.null,trial_end.lte."${now}"`, p);
    case "unconfirmed":
      return query
        .neq("user_plans.status", "trialing")
        .or(`stripe_subscription_id.is.null,current_period_end.is.null,current_period_end.lte."${now}"`, p);
    default:
      return query;
  }
}

function toRow({ user_plans, ...user }: Query): UserRow {
  return { ...user, plan: (Array.isArray(user_plans) ? user_plans[0] : user_plans) ?? null };
}

async function fetchUsers({ tab, search, page }: UsersQuery) {
  const from = (page - 1) * USERS_PAGE_SIZE;
  let query: Query = supabase
    .from("profiles")
    .select(`${USER}, user_plans${tab === "all" ? "" : "!inner"}(${PLAN})`, { count: "exact" });
  query = applyState(query, tab);
  const q = cleanSearch(search);
  if (q) query = query.or(`email.ilike."%${q}%",full_name.ilike."%${q}%"`);
  const { data, error, count } = await query
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + USERS_PAGE_SIZE - 1);
  if (error) throw error;
  return { rows: (data as Query[]).map(toRow), total: (count as number | null) ?? 0 };
}

export const usersQuery = (q: UsersQuery) => queryOptions({ queryKey: keys.users.list({ ...q }), queryFn: () => fetchUsers(q) });

export const useUsers = (q: UsersQuery) => useQuery({ ...usersQuery(q), placeholderData: keepPreviousData });

const TABS: UserTab[] = ["all", "paid", "trial", "ended", "unconfirmed"];

const countsQuery = queryOptions({
  queryKey: [...keys.users.all, "counts"],
  queryFn: async () => {
    const counts = await Promise.all(
      TABS.map(async (tab) => {
        const select = tab === "all" ? "id" : "id, user_plans!inner(status)";
        const { count, error } = await applyState(supabase.from("profiles").select(select, { count: "exact", head: true }), tab);
        if (error) throw error;
        return [tab, count ?? 0] as const;
      }),
    );
    return Object.fromEntries(counts) as Record<UserTab, number>;
  },
});

export const useUserCounts = () => useQuery(countsQuery);

export function prefetchUsers(queryClient: QueryClient) {
  void queryClient.prefetchQuery(usersQuery({ tab: "all", search: "", page: 1 }));
  void queryClient.prefetchQuery(countsQuery);
}

/** One account. */
export function useUser(userId: string) {
  return useQuery({
    queryKey: [...keys.users.detail(userId), "profile"],
    queryFn: async () => {
      const { data, error } = await (supabase.from("profiles") as Query).select(`${USER}, user_plans(${PLAN})`).eq("id", userId).maybeSingle();
      if (error) throw error;
      return data ? toRow(data) : null;
    },
  });
}

interface UserActivity {
  user_id: string;
  total_orders: number;
  latest_synced_at: string | null;
}

/** Orders and last sync, which only the server may read for another user. */
/** Active listings. Separate from the activity above, so one failing does not hide the other. */
export function useUserListings(userId: string) {
  return useQuery({
    queryKey: [...keys.users.detail(userId), "listings"],
    queryFn: async () => {
      const stats = await rpc<{ active_listings: number }>("get_ebay_user_dashboard_stats_admin", { p_user_id: userId });
      return stats.active_listings;
    },
  });
}

export function useUserActivity(userId: string) {
  return useQuery({
    queryKey: [...keys.users.detail(userId), "activity"],
    queryFn: async () => {
      const rows = await rpc<UserActivity[]>("search_ebay_users_admin", { search_query: userId, status_filter: "all", limit_val: 1, offset_val: 0 });
      return rows.find((r) => r.user_id === userId) ?? null;
    },
  });
}
