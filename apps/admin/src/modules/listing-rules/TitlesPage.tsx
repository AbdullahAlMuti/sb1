import { Textarea } from "@repo/ui/components/ui/textarea";
import { cardClass } from "@/core/ui/Card";
import { PageHeader } from "@/core/ui/PageHeader";
import { StateLayout } from "@/core/ui/StateLayout";
import { EarlierVersions } from "@/core/settings/EarlierVersions";
import { SaveBar } from "@/core/settings/SaveBar";
import { SettingRow } from "@/core/settings/SettingRow";
import { useStoredSetting } from "@/core/settings/store";
import { useDraft } from "@/core/settings/useDraft";
import { FieldList } from "./FieldList";
import { TITLE_FIELDS, titleProblem } from "./rules";
import { TITLE_KEY, TITLE_REF, useSaveTitleRules, useWriterReach } from "./useListingRules";

/** How the AI writes eBay titles. */
export default function TitlesPage() {
  const { data, isLoading, isError, refetch } = useStoredSetting(TITLE_KEY);
  const saved = data?.value ?? "";
  const draft = useDraft(saved, data?.version ?? "");
  const save = useSaveTitleRules(draft.discard);
  const reach = useWriterReach();

  return (
    <div className="space-y-4">
      <PageHeader title="Listing rules" description="How the extension writes titles and descriptions for eBay" actions={data && <EarlierVersions<string> of={TITLE_REF} onPick={draft.set} />} />
      <section className={cardClass}>
        <StateLayout isLoading={isLoading} isError={isError} onRetry={() => refetch()}>
          <SettingRow
            wide
            htmlFor="title-rules"
            label="Title instructions"
            hint={
              <>
                What the AI follows for every title. Whatever you write, a title stays within 80 characters and never names a supplier.
                <FieldList fields={TITLE_FIELDS} />
              </>
            }
          >
            <Textarea id="title-rules" value={draft.value} onChange={(e) => draft.set(e.target.value)} rows={24} className="text-[13px] leading-6" />
          </SettingRow>
        </StateLayout>
      </section>
      <SaveBar
        dirty={draft.dirty}
        saving={save.isPending}
        problem={titleProblem(draft.value)}
        note={reach}
        onDiscard={draft.discard}
        onSave={() => save.mutate({ value: draft.value, old: saved, base: draft.base })}
      />
    </div>
  );
}
