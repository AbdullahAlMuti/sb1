import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { featureLabel, SWITCHES } from "@repo/config/features";
import { Button } from "@repo/ui/components/ui/button";
import { keys } from "@/core/data/keys";
import { useAdminMutation } from "@/core/data/mutate";
import { rpc } from "@/core/data/resource";
import { EntityFormDialog } from "@/core/entity/EntityFormDialog";
import { type FieldDef, type FormValues } from "@/core/entity/types";
import { day } from "@/core/format";
import { cardClass, CardHead } from "@/core/ui/Card";
import { StateLayout } from "@/core/ui/StateLayout";
import { StatusBadge } from "@/core/ui/StatusBadge";
import { endDate, why, type FeatureRow } from "./featureAccess";

const FIELDS: FieldDef[] = [
  { name: "access", label: "Access", type: "select", options: [{ value: "on", label: "Give access" }, { value: "off", label: "Block" }, { value: "plan", label: "Follow the plan" }] },
  { name: "days", label: "For how long (not used with Follow the plan)", type: "select", options: [{ value: "7", label: "7 days" }, { value: "14", label: "14 days" }, { value: "30", label: "30 days" }, { value: "0", label: "Until I change it" }] },
  { name: "reason", label: "Reason (saved in the audit log)", type: "textarea", required: true, rows: 2 },
];

/** What this customer can use and why, with an exception for just them. */
export function UserFeatures({ userId }: { userId: string }) {
  const [editing, setEditing] = useState<{ key: string; initial: FormValues } | null>(null);
  const queryKey = [...keys.users.detail(userId), "features"];
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey,
    queryFn: () => rpc<FeatureRow[]>("get_user_features_admin", { p_user_id: userId }),
  });
  const save = useAdminMutation<{ key: string; values: FormValues }>(
    ({ key, values }) =>
      rpc("set_user_feature_admin", {
        p_user_id: userId,
        p_feature_key: key,
        p_enabled: values.access === "plan" ? null : values.access === "on",
        p_expires_at: endDate(values),
        p_reason: String(values.reason ?? "").trim(),
      }),
    { invalidate: [queryKey, keys.audit.all], successMessage: "Access updated", onSuccess: () => setEditing(null) },
  );

  return (
    <section className={cardClass}>
      <CardHead title="Features" />
      <div className="border-t border-border">
        <StateLayout isLoading={isLoading} isError={isError} isEmpty={data?.length === 0} onRetry={() => refetch()}>
          <ul className="divide-y divide-border">
            {SWITCHES.map(({ key, label }) => {
              const row = data?.find((r) => r.feature_key === key);
              if (!row) return null;
              return (
                <li key={key} className="flex min-h-[52px] items-center justify-between gap-4 px-4 py-1.5">
                  <div className="min-w-0">
                    <span className="block font-medium">{label}</span>
                    <span className="block truncate text-xs text-muted-foreground" title={row.reason ?? undefined}>{why(row, day)}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StatusBadge value={row.allowed ? "On" : "Off"} tone={row.allowed ? "green" : "gray"} />
                    {row.source !== "admin" && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-9 text-[13px]"
                        aria-label={`Change ${label}`}
                        onClick={() => setEditing({ key, initial: { access: row.source === "customer" ? "plan" : row.allowed ? "off" : "on", days: "7" } })}
                      >
                        Change
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </StateLayout>
      </div>
      {editing && (
        <EntityFormDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={featureLabel(editing.key)}
          description="Only for this customer. Their plan does not change."
          fields={FIELDS}
          initialValues={editing.initial}
          submitting={save.isPending}
          onSubmit={(values) => save.mutate({ key: editing.key, values })}
        />
      )}
    </section>
  );
}
