import { useMemo } from "react";
import { Switch } from "@repo/ui/components/ui/switch";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { cardClass } from "@/core/ui/Card";
import { PageHeader } from "@/core/ui/PageHeader";
import { StateLayout } from "@/core/ui/StateLayout";
import { EarlierVersions } from "@/core/settings/EarlierVersions";
import { SaveBar } from "@/core/settings/SaveBar";
import { SettingRow } from "@/core/settings/SettingRow";
import { useDraft } from "@/core/settings/useDraft";
import { parseLines, toLines, type WordRules } from "./rules";
import { useDescriptionRules, useSaveDescriptionRules, useWriterReach, WORDS_REF } from "./useListingRules";

type ListKey = "blocked_terms" | "vero_brands" | "banned_claim_phrases" | "supplier_names";
type SwitchKey = Exclude<keyof WordRules, ListKey>;
/** The lists as typed, so a half-finished line is not cleaned away. */
type Form = Omit<WordRules, ListKey> & Record<ListKey, string>;

const LISTS: { key: ListKey; label: string; hint: string }[] = [
  { key: "blocked_terms", label: "Blocked words", hint: "Taken out of every description" },
  { key: "vero_brands", label: "Brand names", hint: "Brands that report listings to eBay. The name is taken out; the listing itself is not stopped." },
  { key: "banned_claim_phrases", label: "Promises", hint: "Claims a seller cannot keep, such as “lifetime warranty”" },
  { key: "supplier_names", label: "Supplier names", hint: "Taken out while “Remove supplier names” below is on" },
];
const SWITCHES: { key: SwitchKey; label: string; hint: string }[] = [
  { key: "strip_supplier_names", label: "Supplier names", hint: "The list above" },
  { key: "strip_product_ids", label: "Product codes", hint: "ASIN, UPC, EAN and ISBN" },
  { key: "strip_prices", label: "Prices", hint: "Amounts such as $19.99" },
  { key: "strip_urls", label: "Links", hint: "eBay does not allow outside links" },
  { key: "strip_images", label: "Pictures", hint: "Pictures placed inside the text" },
];

const toForm = (r: WordRules): Form => ({ ...r, ...(Object.fromEntries(LISTS.map(({ key }) => [key, toLines(r[key])])) as Record<ListKey, string>) });
const fromForm = (f: Form): WordRules => ({ ...f, ...(Object.fromEntries(LISTS.map(({ key }) => [key, parseLines(f[key])])) as Record<ListKey, string[]>) });
const NONE = {} as WordRules;

/** What never reaches a description. */
export default function WordsPage() {
  const { data, isLoading, isError, refetch } = useDescriptionRules();
  const rules = data?.exclusion_rules ?? NONE;
  const saved = useMemo(() => toForm(rules), [rules]);
  const draft = useDraft(saved, String(data?.version ?? ""));
  const save = useSaveDescriptionRules<WordRules>(WORDS_REF, (exclusion_rules) => ({ exclusion_rules }), draft.discard);
  const reach = useWriterReach();

  return (
    <div className="space-y-4">
      <PageHeader title="Listing rules" description="How the extension writes titles and descriptions for eBay" actions={data && <EarlierVersions<WordRules> of={WORDS_REF} onPick={(v) => draft.set(toForm(v))} />} />
      <section className={cardClass}>
        <StateLayout isLoading={isLoading} isError={isError} isEmpty={!data} onRetry={() => refetch()} emptyTitle="No description rules saved">
          {LISTS.map(({ key, label, hint }) => (
            <SettingRow key={key} htmlFor={key} label={label} hint={<>{hint}<br />One per line</>}>
              <Textarea id={key} value={draft.value[key]} onChange={(e) => draft.set({ ...draft.value, [key]: e.target.value })} rows={5} className="text-[13px] leading-6" />
            </SettingRow>
          ))}
        </StateLayout>
      </section>
      {data && (
        <section className={cardClass} aria-label="Always remove">
          {SWITCHES.map(({ key, label, hint }) => (
            <SettingRow key={key} label={`Remove ${label.toLowerCase()}`} hint={hint}>
              <Switch checked={!!draft.value[key]} aria-label={`Remove ${label.toLowerCase()}`} onCheckedChange={(on) => draft.set({ ...draft.value, [key]: on })} />
            </SettingRow>
          ))}
        </section>
      )}
      <SaveBar
        dirty={draft.dirty}
        saving={save.isPending}
        note={reach}
        onDiscard={draft.discard}
        onSave={() => save.mutate({ value: fromForm(draft.value), old: rules, base: draft.base })}
      />
    </div>
  );
}
