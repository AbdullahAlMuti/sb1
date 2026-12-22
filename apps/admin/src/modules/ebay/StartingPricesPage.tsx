import { useMemo } from "react";
import { Input } from "@repo/ui/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@repo/ui/components/ui/select";
import { cardClass } from "@/core/ui/Card";
import { PageHeader } from "@/core/ui/PageHeader";
import { StateLayout } from "@/core/ui/StateLayout";
import { configRef, useAppConfig, useSaveAppConfig } from "@/core/settings/appConfig";
import { EarlierVersions } from "@/core/settings/EarlierVersions";
import { SaveBar } from "@/core/settings/SaveBar";
import { SettingRow } from "@/core/settings/SettingRow";
import { useDraft } from "@/core/settings/useDraft";
import { fromForm, PRICE_FIELDS, priceProblem, ROUNDING, toForm, type PriceForm, type StartingPrices } from "./controls";
import { examplePrice } from "./examplePrice";

const EMPTY = Object.fromEntries([...PRICE_FIELDS.map(({ key }) => [key, ""]), ["roundingRule", "END_99"]]) as PriceForm;
const EXAMPLES = [10, 30, 100];

/** What a new customer's selling prices start with. */
export default function StartingPricesPage() {
  const { data, isLoading, isError, refetch } = useAppConfig<StartingPrices>("pricing_defaults");
  const saved = useMemo(() => (data ? toForm(data.value) : EMPTY), [data]);
  const draft = useDraft(saved, data?.version ?? "");
  const save = useSaveAppConfig<StartingPrices>("pricing_defaults", "Saved. New customers start with it.", draft.discard);
  const problem = priceProblem(draft.value);

  return (
    <div className="space-y-4">
      <PageHeader title="Starting prices" description="How a new customer's selling prices are worked out until they choose their own" actions={data && <EarlierVersions<StartingPrices> of={configRef("pricing_defaults")} onPick={(v) => draft.set(toForm(v))} />} />
      <section className={cardClass}>
        <StateLayout isLoading={isLoading} isError={isError} onRetry={() => refetch()}>
          {PRICE_FIELDS.map(({ key, label, hint, unit }) => (
            <SettingRow key={key} label={label} hint={hint} htmlFor={key}>
              <span className="flex items-center gap-2">
                <Input id={key} inputMode="decimal" value={draft.value[key]} onChange={(e) => draft.set({ ...draft.value, [key]: e.target.value })} className="h-9 w-28 text-[13px] tabular-nums" />
                <span className="text-[13px] text-muted-foreground">{unit}</span>
              </span>
            </SettingRow>
          ))}
          <SettingRow label="Rounding" hint="How the final price ends" htmlFor="rounding">
            <Select value={draft.value.roundingRule} onValueChange={(roundingRule) => draft.set({ ...draft.value, roundingRule })}>
              <SelectTrigger id="rounding" className="h-9 text-[13px]"><SelectValue /></SelectTrigger>
              <SelectContent>{ROUNDING.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
            </Select>
          </SettingRow>
          <SettingRow label="With these values" hint="Supplier price and the eBay price it becomes">
            <dl className="space-y-1 text-[13px] tabular-nums">
              {EXAMPLES.map((cost) => (
                <div key={cost} className="flex gap-3">
                  <dt className="w-20 text-muted-foreground">${cost}.00</dt>
                  <dd className="font-medium">{(!problem && examplePrice(fromForm(draft.value), cost)) || "–"}</dd>
                </div>
              ))}
            </dl>
          </SettingRow>
        </StateLayout>
      </section>
      <SaveBar
        dirty={draft.dirty}
        saving={save.isPending}
        problem={problem}
        note="Only for customers who have no price settings yet. Existing customers keep theirs."
        onDiscard={draft.discard}
        onSave={() => save.mutate({ value: fromForm(draft.value), base: draft.base })}
      />
    </div>
  );
}
