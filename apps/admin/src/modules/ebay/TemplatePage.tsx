import { useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { TEMPLATE_FIELDS, templatePreview, templateProblem } from "@repo/config/listingTemplate";
import { Checkbox } from "@repo/ui/components/ui/checkbox";
import { Input } from "@repo/ui/components/ui/input";
import { Switch } from "@repo/ui/components/ui/switch";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { cardClass, CardHead, linkClass } from "@/core/ui/Card";
import { PageHeader } from "@/core/ui/PageHeader";
import { StateLayout } from "@/core/ui/StateLayout";
import { EarlierVersions } from "@/core/settings/EarlierVersions";
import { SaveBar } from "@/core/settings/SaveBar";
import { SettingRow } from "@/core/settings/SettingRow";
import { useDraft } from "@/core/settings/useDraft";
import { FieldList } from "@/modules/listing-rules/FieldList";
import { useFeatureTable } from "@/modules/billing/useFeatures";
import { useSaveTemplate, useTemplates, useTemplateUsers, type TemplateValue } from "./useTemplates";

const FIELDS = TEMPLATE_FIELDS.map((f) => `{${f.name}}`);
const NEW: TemplateValue = {
  name: "",
  description: "",
  html: '<div style="max-width: 800px; margin: 0 auto; font-family: Arial, sans-serif; color: #222;">\n  <h1 style="font-size: 22px;">{title}</h1>\n  <section>{description}</section>\n  <section><h2 style="font-size: 17px;">Features</h2>{features}</section>\n  <section><h2 style="font-size: 17px;">Details</h2>{specifications}</section>\n</div>',
  is_active: false,
  is_default: false,
  plan_ids: [],
};

/** One listing template: its text, who may use it, and how it looks. */
export default function TemplatePage() {
  const { id = "new" } = useParams();
  // A fresh form for every template.
  return <Editor key={id} id={id === "new" ? null : id} />;
}

function Editor({ id }: { id: string | null }) {
  const navigate = useNavigate();
  const { data, isLoading, isError, refetch } = useTemplates();
  const template = data?.find((t) => t.id === id);
  const saved = useMemo<TemplateValue>(() => {
    if (!template) return NEW;
    const { id: _id, updated_at: _version, ...value } = template;
    return value;
  }, [template]);
  const draft = useDraft(saved, template?.updated_at ?? "");
  const save = useSaveTemplate((savedId) => {
    draft.discard();
    if (!id) navigate(`/listing-rules/templates/${savedId}`, { replace: true });
  });
  const plans = useFeatureTable().data?.plans ?? [];
  const users = useTemplateUsers(template).data;
  const v = draft.value;
  const change = (patch: Partial<TemplateValue>) => draft.set({ ...v, ...patch });

  return (
    <div className="space-y-4">
      <Link to="/listing-rules/templates" className={`inline-flex items-center gap-1.5 ${linkClass}`}><ArrowLeft className="h-4 w-4" />Templates</Link>
      <PageHeader title={id ? (template?.name ?? "Template") : "New template"} description="How the description of a listing looks on eBay" actions={template && <EarlierVersions<TemplateValue> of={{ entityType: "listing_templates", entityId: template.id }} onPick={(old) => draft.set({ ...old, is_default: v.is_default })} />} />
      <StateLayout isLoading={!!id && isLoading} isError={!!id && isError} isEmpty={!!id && !!data && !template} onRetry={() => refetch()} emptyTitle="This template does not exist">
        <div className="space-y-4">
          <section className={cardClass}>
            <SettingRow label="Name" hint="Customers choose by this name" htmlFor="template-name">
              <Input id="template-name" value={v.name} maxLength={60} onChange={(e) => change({ name: e.target.value })} className="h-9 text-[13px]" />
            </SettingRow>
            <SettingRow label="Short description" htmlFor="template-description">
              <Input id="template-description" value={v.description} maxLength={200} onChange={(e) => change({ description: e.target.value })} className="h-9 text-[13px]" />
            </SettingRow>
            <SettingRow label="Customers can choose it" hint="Customers on a hidden template get the default one">
              <Switch checked={v.is_active} disabled={v.is_default} aria-label="Customers can choose it" onCheckedChange={(is_active) => change({ is_active })} />
            </SettingRow>
            <SettingRow label="Default" hint={saved.is_default ? "To change it, open another template and make that one the default" : "Used by everyone who has not chosen one. Open to every plan."}>
              <Switch checked={v.is_default} disabled={saved.is_default} aria-label="Default" onCheckedChange={(on) => change(on ? { is_default: true, is_active: true, plan_ids: [] } : { is_default: false, is_active: saved.is_active, plan_ids: saved.plan_ids })} />
            </SettingRow>
            {!v.is_default && (
              <SettingRow label="Plans" hint="Nothing ticked means every plan">
                <div className="space-y-2">
                  {plans.map((p) => (
                    <label key={p.id} className="flex items-center gap-2 text-[13px]">
                      <Checkbox checked={v.plan_ids.includes(p.id)} onCheckedChange={(on) => change({ plan_ids: on === true ? [...v.plan_ids, p.id] : v.plan_ids.filter((x) => x !== p.id) })} />
                      {p.display_name}
                    </label>
                  ))}
                </div>
              </SettingRow>
            )}
            <SettingRow wide label="Design (HTML)" htmlFor="template-html" hint={<>A &lt;section&gt; whose field is empty is left out. Pictures and links are removed.<FieldList fields={FIELDS} /></>}>
              <Textarea id="template-html" spellCheck={false} value={v.html} onChange={(e) => change({ html: e.target.value })} rows={16} className="font-mono text-xs leading-5" />
            </SettingRow>
          </section>
          <section className={cardClass}>
            <CardHead title="Preview" />
            <iframe title="Preview with a sample product" sandbox="" srcDoc={templatePreview(v.html)} className="h-[640px] w-full border-t border-border bg-white" />
          </section>
        </div>
      </StateLayout>
      <SaveBar
        dirty={draft.dirty}
        saving={save.isPending}
        problem={templateProblem(v.name, v.html)}
        note={template && users != null && `${users.toLocaleString("en-US")} ${users === 1 ? "customer uses" : "customers use"} it now. Published listings stay as they are.`}
        onDiscard={draft.discard}
        onSave={() => save.mutate({ id, value: v, base: template ? draft.base : null })}
      />
    </div>
  );
}
