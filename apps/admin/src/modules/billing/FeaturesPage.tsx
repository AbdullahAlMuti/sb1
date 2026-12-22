import { useState } from "react";
import { FEATURES, featureLabel, type Feature } from "@repo/config/features";
import { Input } from "@repo/ui/components/ui/input";
import { Switch } from "@repo/ui/components/ui/switch";
import { cn } from "@repo/ui/lib/utils";
import { cardClass } from "@/core/ui/Card";
import { ConfirmDialog } from "@/core/ui/ConfirmDialog";
import { PageHeader } from "@/core/ui/PageHeader";
import { StateLayout } from "@/core/ui/StateLayout";
import { SaveBar } from "@/core/settings/SaveBar";
import { describeDraft, editDraft, planValue, type Draft, type PlanColumn } from "./featureDraft";
import { useFeatureTable, usePauseFeature, useSaveFeatures } from "./useFeatures";

const GROUPS: { title: string; rows: Feature[] }[] = [
  { title: "Limits", rows: FEATURES.filter((f) => f.kind === "limit") },
  { title: "Features", rows: FEATURES.filter((f) => f.kind !== "limit") },
];
const cell = "px-4 py-2 align-middle";

export default function FeaturesPage() {
  const { data, isLoading, isError, refetch } = useFeatureTable();
  const [draft, setDraft] = useState<Draft>({});
  const [reviewing, setReviewing] = useState(false);
  const [pausing, setPausing] = useState<{ key: string; paused: boolean } | null>(null);
  const plans = data?.plans ?? [];
  const save = useSaveFeatures(plans, () => setDraft({}));
  const pause = usePauseFeature();

  const changes = describeDraft(draft, plans);
  const count = changes.reduce((n, c) => n + c.lines.length, 0);
  const reach = changes.reduce((n, c) => n + c.accounts, 0);

  return (
    <div className="space-y-4">
      <PageHeader title="Features" description="What each plan includes. The customer's pages, the server and the plan cards all follow this table." />
      <section className={cardClass}>
        <StateLayout isLoading={isLoading} isError={isError} isEmpty={plans.length === 0} onRetry={() => refetch()} emptyTitle="No plans yet">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-[13px]">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th scope="col" className={cn(cell, "w-64 font-medium")}>Feature</th>
                  {plans.map((p) => (
                    <th key={p.id} scope="col" className={cn(cell, "font-medium")}>
                      <span className="block text-foreground">{p.display_name}</span>
                      <span className="font-normal tabular-nums">{p.accounts} {p.accounts === 1 ? "account" : "accounts"}</span>
                    </th>
                  ))}
                  <th scope="col" className={cn(cell, "border-l border-border font-medium")}>
                    <span className="block text-foreground">Everyone</span>
                    <span className="font-normal">Off stops it at once</span>
                  </th>
                </tr>
              </thead>
              {GROUPS.map((g) => (
                <tbody key={g.title}>
                  <tr><th scope="colgroup" colSpan={plans.length + 2} className="bg-muted/50 px-4 py-1.5 text-left text-xs font-medium text-muted-foreground">{g.title}</th></tr>
                  {g.rows.map((f) => {
                    const paused = !!data?.paused.has(f.key);
                    return (
                      <tr key={f.key} className="border-t border-border">
                        <th scope="row" className={cn(cell, "text-left font-normal")}>
                          <span className="block font-medium">{f.label}</span>
                          <span className="block text-xs text-muted-foreground">{f.hint}</span>
                        </th>
                        {plans.map((p) => (
                          <td key={p.id} className={cn(cell, draft[p.id]?.[f.key] !== undefined && "bg-blue-50 dark:bg-blue-950/40")}>
                            <Cell plan={p} feature={f} value={draft[p.id]?.[f.key] ?? planValue(p, f.key)} onChange={(v) => setDraft((d) => editDraft(d, p, f.key, v))} />
                          </td>
                        ))}
                        <td className={cn(cell, "border-l border-border")}>
                          {f.kind === "switch" && (
                            <div className="flex items-center gap-2">
                              <Switch checked={!paused} aria-label={`${f.label} for everyone`} onCheckedChange={(on) => setPausing({ key: f.key, paused: !on })} />
                              {paused && <span className="text-xs font-medium text-red-700 dark:text-red-400">Paused</span>}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </div>
        </StateLayout>
      </section>

      <SaveBar
        dirty={count > 0}
        saving={save.isPending}
        saveLabel={`Save ${count} ${count === 1 ? "change" : "changes"}`}
        note={`Reaches ${reach.toLocaleString("en-US")} ${reach === 1 ? "account" : "accounts"}`}
        onSave={() => setReviewing(true)}
        onDiscard={() => setDraft({})}
      />
      <ConfirmDialog
        open={reviewing}
        onOpenChange={setReviewing}
        title="Save these changes?"
        description={
          <span className="block space-y-3">
            {changes.map((c) => (
              <span key={c.id} className="block">
                <span className="block font-medium text-foreground">{c.plan} · {c.accounts} {c.accounts === 1 ? "account" : "accounts"}</span>
                {c.lines.map((line) => <span key={line} className="block">{line}</span>)}
              </span>
            ))}
            <span className="block">Customers on these plans get the change right away.</span>
          </span>
        }
        confirmLabel="Save"
        onConfirm={async () => { await save.mutateAsync(draft); }}
      />
      <ConfirmDialog
        open={!!pausing}
        onOpenChange={(o) => !o && setPausing(null)}
        title={pausing ? `${pausing.paused ? "Pause" : "Turn on"} ${featureLabel(pausing.key).toLowerCase()} for everyone?` : ""}
        description={pausing?.paused ? "No customer can use it, whatever their plan. Admins still can, so you can test it." : "Each customer's plan decides again."}
        destructive={pausing?.paused}
        reasonRequired
        confirmLabel={pausing?.paused ? "Pause" : "Turn on"}
        onConfirm={async (reason) => { if (pausing) await pause.mutateAsync({ ...pausing, reason }); }}
      />
    </div>
  );
}

function Cell({ plan, feature, value, onChange }: { plan: PlanColumn; feature: Feature; value: boolean | number; onChange: (v: boolean | number) => void }) {
  const label = `${feature.label}, ${plan.display_name}`;
  if (feature.kind !== "limit") return <Switch checked={value === true} aria-label={label} onCheckedChange={onChange} />;
  const unlimited = value === -1;
  return (
    <div className="flex items-center gap-2">
      <Input
        type="number"
        min={0}
        aria-label={label}
        disabled={unlimited}
        placeholder={unlimited ? "Unlimited" : undefined}
        value={unlimited ? "" : String(value)}
        onChange={(e) => onChange(Math.max(0, Math.trunc(Number(e.target.value)) || 0))}
        className="h-9 w-24 rounded-lg text-[13px] tabular-nums"
      />
      {(feature.key === "max_listings" || feature.key === "max_auto_orders") && (
        <label className="flex items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground">
          <input type="checkbox" checked={unlimited} onChange={(e) => onChange(e.target.checked ? -1 : 0)} aria-label={`${label}: no limit`} />
          No limit
        </label>
      )}
    </div>
  );
}
