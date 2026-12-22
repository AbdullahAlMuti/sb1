import { useMemo } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import { Input } from "@repo/ui/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@repo/ui/components/ui/select";
import { Switch } from "@repo/ui/components/ui/switch";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { cardClass, CardHead } from "@/core/ui/Card";
import { PageHeader } from "@/core/ui/PageHeader";
import { StateLayout } from "@/core/ui/StateLayout";
import { EarlierVersions } from "@/core/settings/EarlierVersions";
import { SaveBar } from "@/core/settings/SaveBar";
import { SettingRow } from "@/core/settings/SettingRow";
import { useDraft } from "@/core/settings/useDraft";
import { FieldList } from "./FieldList";
import { addSection, DESCRIPTION_FIELDS, isBuiltIn, isFixedText, isHeading, layoutProblem, moveSection, removeSection, type Layout, type Section } from "./rules";
import { LAYOUT_REF, useDescriptionRules, useSaveDescriptionRules, useWriterReach } from "./useListingRules";

const EMPTY: Layout = { sections: [], prompt_skeleton: "", output_format: "html_ebay_safe" };
const icon = "h-9 w-9 text-muted-foreground";

/** What every description contains, in which order. */
export default function DescriptionsPage() {
  const { data, isLoading, isError, refetch } = useDescriptionRules();
  const saved = useMemo<Layout>(
    () => (data ? { sections: data.sections, prompt_skeleton: data.prompt_skeleton, output_format: data.output_format } : EMPTY),
    [data],
  );
  const draft = useDraft(saved, String(data?.version ?? ""));
  const save = useSaveDescriptionRules<Layout>(LAYOUT_REF, (v) => v, draft.discard);
  const reach = useWriterReach();
  const { sections } = draft.value;
  const setSections = (next: Section[]) => draft.set({ ...draft.value, sections: next });

  return (
    <div className="space-y-4">
      <PageHeader title="Listing rules" description="How the extension writes titles and descriptions for eBay" actions={data && <EarlierVersions<Layout> of={LAYOUT_REF} onPick={draft.set} />} />
      <section className={cardClass}>
        <CardHead title="Parts of a description" />
        <StateLayout isLoading={isLoading} isError={isError} isEmpty={!data} onRetry={() => refetch()} emptyTitle="No description rules saved">
          <ol>
            {sections.map((s, i) => (
              <Part
                key={s.key}
                section={s}
                onChange={(patch) => setSections(sections.map((x) => (x.key === s.key ? { ...x, ...patch } : x)))}
                onUp={i > 0 ? () => setSections(moveSection(sections, i, -1)) : undefined}
                onDown={i < sections.length - 1 ? () => setSections(moveSection(sections, i, 1)) : undefined}
                onRemove={isBuiltIn(s) ? undefined : () => setSections(removeSection(sections, s.key))}
              />
            ))}
          </ol>
          <div className="flex flex-wrap gap-2 border-t border-border px-4 py-3">
            <Button variant="outline" size="sm" className="h-9 text-[13px]" onClick={() => setSections(addSection(sections, "fixed"))}>Add fixed text</Button>
            <Button variant="outline" size="sm" className="h-9 text-[13px]" onClick={() => setSections(addSection(sections, "ai"))}>Add a part the AI writes</Button>
          </div>
        </StateLayout>
      </section>

      {data && (
        <section className={cardClass}>
          <SettingRow label="Format" htmlFor="format" hint="Headings and lists, or plain text only">
            <Select value={draft.value.output_format} onValueChange={(output_format) => draft.set({ ...draft.value, output_format })}>
              <SelectTrigger id="format" className="h-9 text-[13px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="html_ebay_safe">Headings and lists</SelectItem>
                <SelectItem value="plaintext">Plain text</SelectItem>
              </SelectContent>
            </Select>
          </SettingRow>
          <SettingRow wide htmlFor="main-rules" label="Main instructions" hint={<>Rules for the whole description. Change them with care: the parts above are placed inside them.<FieldList fields={DESCRIPTION_FIELDS} /></>}>
            <Textarea id="main-rules" value={draft.value.prompt_skeleton} onChange={(e) => draft.set({ ...draft.value, prompt_skeleton: e.target.value })} rows={16} className="text-[13px] leading-6" />
          </SettingRow>
        </section>
      )}
      <SaveBar
        dirty={draft.dirty}
        saving={save.isPending}
        problem={layoutProblem(draft.value)}
        note={reach}
        onDiscard={draft.discard}
        onSave={() => save.mutate({ value: draft.value, old: saved, base: draft.base })}
      />
    </div>
  );
}

interface PartProps {
  section: Section;
  onChange: (patch: Partial<Section>) => void;
  onUp?: () => void;
  onDown?: () => void;
  onRemove?: () => void;
}

function Part({ section: s, onChange, onUp, onDown, onRemove }: PartProps) {
  const heading = isHeading(s);
  const fixed = isFixedText(s);
  const name = s.title || "New part";
  return (
    <li className="grid gap-x-8 gap-y-3 border-t border-border px-4 py-4 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)_auto]">
      <div className="space-y-1">
        {heading ? (
          <span className="block py-2 text-[13px] font-medium">Product title</span>
        ) : (
          <Input aria-label="Name of this part" placeholder="Name of this part" value={s.title} onChange={(e) => onChange({ title: e.target.value })} className="h-9 text-[13px] font-medium" />
        )}
        <span className="block text-xs text-muted-foreground">{heading ? "On top of the description" : fixed ? "Fixed text, the same in every listing" : "Written by the AI"}</span>
      </div>
      {heading ? (
        <div className="hidden md:block" />
      ) : fixed ? (
        <Textarea aria-label={`Text of ${name}`} placeholder="Text the buyer reads. Simple HTML such as <p> is fine." value={s.static_html ?? ""} onChange={(e) => onChange({ static_html: e.target.value })} rows={3} className="text-[13px] leading-6" />
      ) : (
        <Textarea aria-label={`Instructions for ${name}`} placeholder="Tell the AI what to write here" value={s.ai_guidance ?? ""} onChange={(e) => onChange({ ai_guidance: e.target.value })} rows={3} className="text-[13px] leading-6" />
      )}
      <div className="flex items-start gap-1">
        <span className="flex h-9 items-center pr-2"><Switch checked={s.enabled} aria-label={`Show ${heading ? "product title" : name}`} onCheckedChange={(enabled) => onChange({ enabled })} /></span>
        <Button variant="ghost" size="icon" className={icon} aria-label={`Move ${name} up`} disabled={!onUp} onClick={onUp}><ArrowUp className="h-4 w-4" /></Button>
        <Button variant="ghost" size="icon" className={icon} aria-label={`Move ${name} down`} disabled={!onDown} onClick={onDown}><ArrowDown className="h-4 w-4" /></Button>
        <Button variant="ghost" size="icon" className={icon} aria-label={`Remove ${name}`} disabled={!onRemove} onClick={onRemove}><Trash2 className="h-4 w-4" /></Button>
      </div>
    </li>
  );
}
