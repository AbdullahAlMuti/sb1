import { useQuery } from "@tanstack/react-query";
import { planPatch } from "@repo/config/features";
import { useAdminMutation } from "@/core/data/mutate";
import { keys } from "@/core/data/keys";
import { list, rpc } from "@/core/data/resource";
import { mutateAdminPlanConfig } from "@/lib/adminPlanConfig";
import { type Draft, type PlanColumn } from "./featureDraft";

export function useFeatureTable() {
  return useQuery({
    queryKey: keys.plans.list({ features: true }),
    queryFn: async () => {
      const [plans, flags] = await Promise.all([
        list<PlanColumn & { user_plans: { count: number }[] }>("plans", {
          select: "id, display_name, max_listings, max_auto_orders, credits_per_month, auto_orders_enabled, seo_enabled, feature_flags, archived_at, user_plans(count)",
          filters: { is_active: true },
          order: { column: "sort_order", ascending: true },
        }),
        list<{ key: string; enabled: boolean }>("app_feature_flags", { select: "key, enabled" }),
      ]);
      return {
        plans: plans.rows.map((p) => ({ ...p, accounts: p.user_plans?.[0]?.count ?? 0 })),
        paused: new Set(flags.rows.filter((f) => !f.enabled && f.key.startsWith("feature:")).map((f) => f.key.slice(8))),
      };
    },
  });
}

export function useSaveFeatures(plans: PlanColumn[], onSaved: () => void) {
  return useAdminMutation<Draft>(
    async (draft) => {
      for (const plan of plans.filter((p) => draft[p.id])) {
        await mutateAdminPlanConfig({ resource: "plans", action: "update", id: plan.id, payload: planPatch(plan, draft[plan.id]) });
      }
    },
    { invalidate: [keys.plans.all, keys.audit.all], successMessage: "Plans updated", onSuccess: onSaved },
  );
}

export function usePauseFeature() {
  return useAdminMutation<{ key: string; paused: boolean; reason: string }>(
    ({ key, paused, reason }) => rpc("set_feature_paused_admin", { p_feature_key: key, p_paused: paused, p_reason: reason }),
    { invalidate: [keys.plans.all, keys.audit.all], successMessage: (_, v) => (v.paused ? "Paused for every customer" : "Back on") },
  );
}
