import { Link, useNavigate } from "react-router-dom";
import { Button } from "@repo/ui/components/ui/button";
import { cardClass } from "@/core/ui/Card";
import { DataTable, type Column } from "@/core/ui/DataTable";
import { PageHeader } from "@/core/ui/PageHeader";
import { StatusBadge } from "@/core/ui/StatusBadge";
import { useFeatureTable } from "@/modules/billing/useFeatures";
import { useTemplates, type Template } from "./useTemplates";

/** The looks a customer can choose for the description of their listings. */
export default function TemplatesPage() {
  const navigate = useNavigate();
  const { data = [], isLoading, isError, refetch } = useTemplates();
  const plans = useFeatureTable().data?.plans ?? [];
  const columns: Column<Template>[] = [
    { id: "name", header: "Template", cell: (t) => <span className="font-medium">{t.name}</span> },
    { id: "status", header: "Status", cell: (t) => (t.is_default ? <StatusBadge value="Default" tone="green" /> : t.is_active ? <StatusBadge value="Shown" tone="green" /> : <StatusBadge value="Hidden" tone="gray" />) },
    { id: "plans", header: "Plans", from: "sm", cell: (t) => (t.plan_ids.length ? t.plan_ids.map((id) => plans.find((p) => p.id === id)?.display_name ?? "Old plan").join(", ") : "Every plan") },
  ];

  return (
    <div className="space-y-4">
      <PageHeader title="Listing rules" description="How the extension writes titles and descriptions for eBay" actions={<Button size="sm" className="h-9 text-[13px]" asChild><Link to="/listing-rules/templates/new">Add template</Link></Button>} />
      <section className={cardClass}>
        <DataTable<Template> columns={columns} rows={data} rowKey={(t) => t.id} isLoading={isLoading} isError={isError} onRetry={() => refetch()} onRowClick={(t) => navigate(`/listing-rules/templates/${t.id}`)} emptyTitle="No template yet" />
      </section>
    </div>
  );
}
