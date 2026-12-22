import { useState } from "react";
import DOMPurify from "dompurify";
import { Loader2 } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import { Input } from "@repo/ui/components/ui/input";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { useAdminMutation } from "@/core/data/mutate";
import { invokeFn } from "@/core/data/resource";
import { cardClass, CardHead, Note } from "@/core/ui/Card";
import { PageHeader } from "@/core/ui/PageHeader";
import { SettingRow } from "@/core/settings/SettingRow";

const FIELDS = [
  { key: "title", label: "Product title", hint: "As the supplier writes it" },
  { key: "brand", label: "Brand", hint: "Optional" },
  { key: "category", label: "Category", hint: "Optional" },
] as const;

/** Runs the saved rules on one product, the same way the extension does. */
export default function TryPage() {
  const [product, setProduct] = useState({ title: "", brand: "", category: "", details: "" });
  const input = () => ({ title: product.title.trim(), brand: product.brand.trim(), category: product.category.trim(), description: product.details.trim() });
  const title = useAdminMutation(async () => (await invokeFn<{ titles?: { title: string }[] }>("generate-titles", input())).titles?.[0]?.title ?? "");
  const description = useAdminMutation(async () => (await invokeFn<{ description?: string }>("generate-description-v2", input())).description ?? "");
  const ready = product.title.trim() !== "";

  return (
    <div className="space-y-4">
      <PageHeader title="Listing rules" description="How the extension writes titles and descriptions for eBay" />
      <section className={cardClass}>
        {FIELDS.map(({ key, label, hint }) => (
          <SettingRow key={key} htmlFor={`try-${key}`} label={label} hint={hint}>
            <Input id={`try-${key}`} value={product[key]} onChange={(e) => setProduct({ ...product, [key]: e.target.value })} className="h-9 text-[13px]" />
          </SettingRow>
        ))}
        <SettingRow htmlFor="try-details" label="Details" hint="Features, size, material">
          <Textarea id="try-details" value={product.details} onChange={(e) => setProduct({ ...product, details: e.target.value })} rows={5} className="text-[13px] leading-6" />
        </SettingRow>
        <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
          <Button size="sm" className="h-9 text-[13px]" disabled={!ready || title.isPending} onClick={() => title.mutate()}>
            {title.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Write a title
          </Button>
          <Button size="sm" variant="outline" className="h-9 text-[13px]" disabled={!ready || description.isPending} onClick={() => description.mutate()}>
            {description.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Write a description
          </Button>
          <span className="text-xs text-muted-foreground">Uses the saved rules and a little OpenAI credit</span>
        </div>
      </section>
      <section className={cardClass} aria-live="polite">
        <CardHead title="Result" />
        <div className="border-t border-border">
          {!title.data && !description.data && <Note title="Nothing written yet" />}
          {title.data && (
            <div className="px-4 py-4">
              <p className="text-sm font-medium">{title.data}</p>
              <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{title.data.length} of 80 characters</p>
            </div>
          )}
          {description.data && (
            <div className="border-t border-border px-4 pb-4 pt-2 text-[13px] leading-6 first:border-t-0 [&_h2]:mt-2 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:mt-4 [&_h3]:font-semibold [&_p]:mt-2 [&_td]:pr-6 [&_ul]:list-disc [&_ul]:pl-5" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(description.data) }} />
          )}
        </div>
      </section>
    </div>
  );
}
