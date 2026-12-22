import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@repo/ui/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
import { Button } from "@repo/ui/components/ui/button";
import { Input } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import { Switch } from "@repo/ui/components/ui/switch";
import { Textarea } from "@repo/ui/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import { isPublished, publishProblems } from "./lib";
import { ProductImagesField } from "./ProductImagesField";
import { type CatalogProduct, type ProductCategory, type ProductSupplier } from "./types";

const NONE = "__none__";

/** Countries offered on the user-facing profitable-products page. */
const COUNTRIES = ["US", "UK", "DE", "AU", "CA"];

export interface ProductFormResult {
  record: Record<string, unknown>;
  images: string[];
}

interface ProductFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: CatalogProduct | null;
  images: string[];
  suppliers: ProductSupplier[];
  categories: ProductCategory[];
  submitting?: boolean;
  onSubmit: (result: ProductFormResult) => void;
}

interface FormState {
  title: string;
  sku: string;
  description: string;
  category: string;
  supplier_id: string;
  country: string;
  ebay_url: string;
  cost_price: string;
  price: string;
  discount_price: string;
  discount: string;
  shipping_cost: string;
  user_cost: string;
  ship_from: string;
  handling_days: string;
  delivery_min_days: string;
  delivery_max_days: string;
  return_days: string;
  profit: string;
  stock: string;
  low_stock_threshold: string;
  total_sold: string;
  priority: string;
  position: string;
  tags: string;
  images: string[];
  status: string;
  /** On the user dashboard. Saved as is_active, kept in step with status. */
  published: boolean;
  is_must_sell: boolean;
  pinned: boolean;
  exclude_from_auto: boolean;
}

const OFFER_NUMBERS = ["user_cost", "handling_days", "delivery_min_days", "delivery_max_days", "return_days"] as const;

/**
 * Cost and delivery facts users see. An empty field is sent only when the
 * column exists on the loaded row, so saving works before the migration runs.
 */
function offerFields(form: FormState, product: CatalogProduct | null): Record<string, unknown> {
  const values: Record<string, unknown> = { ship_from: form.ship_from.trim() || null };
  for (const key of OFFER_NUMBERS) {
    const n = Number(form[key]);
    values[key] = form[key].trim() === "" || !Number.isFinite(n) ? null : key === "user_cost" ? n : Math.round(n);
  }
  return Object.fromEntries(Object.entries(values).filter(([key, v]) => v !== null || (product && key in product)));
}

function toFormState(p: CatalogProduct | null, images: string[]): FormState {
  const photos = images.length > 0 ? images : p?.image_url ? [p.image_url] : [];
  return {
    title: p?.title ?? "",
    sku: p?.sku ?? "",
    description: p?.description ?? "",
    category: p?.category?.trim() || NONE,
    supplier_id: p?.supplier_id ?? NONE,
    country: p?.country ?? "US",
    ebay_url: p?.ebay_url ?? "",
    cost_price: p?.cost_price != null ? String(p.cost_price) : "",
    price: p ? String(p.price) : "",
    discount_price: p?.discount_price ? String(p.discount_price) : "",
    discount: p?.discount ? String(p.discount) : "",
    shipping_cost: p ? String(p.shipping_cost) : "0",
    user_cost: p?.user_cost != null ? String(p.user_cost) : "",
    ship_from: p?.ship_from != null ? String(p.ship_from) : "",
    handling_days: p?.handling_days != null ? String(p.handling_days) : "",
    delivery_min_days: p?.delivery_min_days != null ? String(p.delivery_min_days) : "",
    delivery_max_days: p?.delivery_max_days != null ? String(p.delivery_max_days) : "",
    return_days: p?.return_days != null ? String(p.return_days) : "",
    profit: p ? String(p.profit) : "0",
    stock: p ? String(p.stock) : "0",
    low_stock_threshold: p ? String(p.low_stock_threshold) : "5",
    total_sold: p ? String(p.total_sold) : "0",
    priority: p ? String(p.priority) : "0",
    position: p ? String(p.position) : "0",
    tags: p?.tags?.join(", ") ?? "",
    images: photos,
    status: p?.status ?? "active",
    published: p ? isPublished(p) : true,
    is_must_sell: p?.is_must_sell ?? false,
    pinned: p?.pinned ?? false,
    exclude_from_auto: p?.exclude_from_auto ?? false,
  };
}

/**
 * Full product create/edit form. Wider + scrollable than the generic
 * EntityFormDialog because the catalog record carries pricing, sourcing,
 * stock, and automation-override fields in one place.
 */
export function ProductFormDialog({
  open,
  onOpenChange,
  product,
  images,
  suppliers,
  categories,
  submitting,
  onSubmit,
}: ProductFormDialogProps) {
  const [form, setForm] = useState<FormState>(() => toFormState(product, images));
  const [uploading, setUploading] = useState(false);
  const [showProblems, setShowProblems] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(toFormState(product, images));
    setShowProblems(false);
  }, [open, product, images]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const num = (s: string): number => (s.trim() === "" ? 0 : Number(s) || 0);

  // Vocabulary + whatever the product already uses (may predate the vocabulary).
  const categoryOptions = [
    ...new Set([
      ...categories.filter((c) => c.is_active).map((c) => c.name),
      ...(product?.category?.trim() ? [product.category.trim()] : []),
    ]),
  ].sort((a, b) => a.localeCompare(b));

  const problems = publishProblems({
    title: form.title,
    price: num(form.price),
    images: form.images,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const wasMustSell = product?.is_must_sell ?? false;
    if (form.published && problems.length > 0) {
      setShowProblems(true);
      return;
    }
    // One switch decides visibility, so a hidden product never stays "active"
    // and a published one never stays "inactive" or "archived".
    const status = form.published
      ? form.status === "clearance" ? "clearance" : "active"
      : form.status === "archived" ? "archived" : "inactive";
    onSubmit({
      record: {
        title: form.title.trim(),
        sku: form.sku.trim() || null,
        description: form.description.trim() || null,
        category: form.category === NONE ? null : form.category,
        supplier_id: form.supplier_id === NONE ? null : form.supplier_id,
        country: form.country,
        ebay_url: form.ebay_url.trim() || null,
        image_url: form.images[0] ?? null,
        cost_price: form.cost_price.trim() === "" ? null : num(form.cost_price),
        price: num(form.price),
        discount_price: form.discount_price.trim() === "" ? null : num(form.discount_price),
        discount: num(form.discount),
        shipping_cost: num(form.shipping_cost),
        profit: num(form.profit),
        ...offerFields(form, product),
        stock: Math.max(0, Math.round(num(form.stock))),
        low_stock_threshold: Math.max(0, Math.round(num(form.low_stock_threshold))),
        total_sold: Math.max(0, Math.round(num(form.total_sold))),
        priority: Math.round(num(form.priority)),
        position: Math.round(num(form.position)),
        tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean),
        status,
        archived_at: status === "archived" ? new Date().toISOString() : null,
        is_active: form.published,
        is_must_sell: form.is_must_sell,
        must_sell_source: form.is_must_sell ? (wasMustSell ? (product?.must_sell_source ?? "manual") : "manual") : null,
        pinned: form.pinned,
        exclude_from_auto: form.exclude_from_auto,
      },
      images: form.images,
    });
  };

  const numberField = (key: keyof FormState, label: string, placeholder?: string, required = false) => (
    <div className="space-y-1.5">
      <Label htmlFor={key}>{label}</Label>
      <Input
        id={key}
        type="number"
        step="0.01"
        required={required}
        placeholder={placeholder}
        value={form[key] as string}
        onChange={(e) => set(key, e.target.value as FormState[typeof key])}
      />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{product ? "Edit Product" : "New Product"}</DialogTitle>
          <DialogDescription>
            Add photos and a price, then choose whether users can see it.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <FormSection title="Photos">
            <div className="sm:col-span-2">
              <ProductImagesField
                images={form.images}
                onChange={(update) => setForm((f) => ({ ...f, images: update(f.images) }))}
                onUploadingChange={setUploading}
              />
            </div>
          </FormSection>

          <FormSection title="Product">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="title">Title</Label>
              <Input id="title" required value={form.title} onChange={(e) => set("title", e.target.value)} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" rows={4} value={form.description} onChange={(e) => set("description", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={form.category} onValueChange={(v) => set("category", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Uncategorized</SelectItem>
                  {categoryOptions.map((name) => (
                    <SelectItem key={name} value={name}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sku">SKU</Label>
              <Input id="sku" value={form.sku} onChange={(e) => set("sku", e.target.value)} />
            </div>
          </FormSection>

          <FormSection title="Price">
            {numberField("price", "Suggested sale price", undefined, true)}
            {numberField("user_cost", "What users pay you", "per unit")}
            {numberField("shipping_cost", "Shipping users pay you")}
            {numberField("cost_price", "Your supplier cost", "leave empty if unknown")}
            {form.user_cost.trim() === "" && numberField("profit", "Estimated profit shown to users")}
            <p className="text-sm text-slate-600 sm:col-span-2">
              {form.user_cost.trim() === ""
                ? "Enter what users pay you and their profit is calculated for them, with every cost shown."
                : "Users see their profit after your price, shipping and the eBay fee."}
            </p>
          </FormSection>

          <FormSection title="Stock and supplier">
            {numberField("stock", "Stock quantity")}
            <div className="space-y-1.5">
              <Label>Supplier</Label>
              <Select value={form.supplier_id} onValueChange={(v) => set("supplier_id", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>No supplier</SelectItem>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Country</Label>
              <Select value={form.country} onValueChange={(v) => set("country", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {COUNTRIES.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </FormSection>

          <FormSection title="Delivery">
            <div className="space-y-1.5">
              <Label htmlFor="ship_from">Ships from</Label>
              <Input id="ship_from" value={form.ship_from} onChange={(e) => set("ship_from", e.target.value)} placeholder="United States" />
            </div>
            {numberField("handling_days", "Days to send out", "1")}
            {numberField("delivery_min_days", "Fastest delivery (days)", "3")}
            {numberField("delivery_max_days", "Slowest delivery (days)", "5")}
            {numberField("return_days", "Return window (days)", "30")}
          </FormSection>

          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button type="button" variant="ghost" size="sm" className="group -ml-3">
                <ChevronDown className="mr-1 h-4 w-4 transition-transform group-data-[state=open]:rotate-180" />
                More options
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-4 pt-3">
              <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tags">Tags (comma-separated)</Label>
              <Input id="tags" value={form.tags} onChange={(e) => set("tags", e.target.value)} placeholder="trending, summer" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ebay_url">eBay URL</Label>
              <Input id="ebay_url" placeholder="https://www.ebay.com/itm/…" value={form.ebay_url} onChange={(e) => set("ebay_url", e.target.value)} />
            </div>
            {numberField("discount_price", "Discount price", "optional")}
            {numberField("discount", "Discount % (badge)", "0")}
            {numberField("low_stock_threshold", "Low-stock threshold")}
            {numberField("total_sold", "Total sold (lifetime)")}
            {numberField("priority", "Priority (admin ranking)")}
            {numberField("position", "Position (user page, lowest first)")}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <SwitchRow id="is_must_sell" label="Must-sell" checked={form.is_must_sell} onChange={(v) => set("is_must_sell", v)} />
                <SwitchRow id="clearance" label="Clearance" checked={form.status === "clearance"} onChange={(v) => set("status", v ? "clearance" : "active")} />
                <SwitchRow id="pinned" label="Pinned (automation never changes it)" checked={form.pinned} onChange={(v) => set("pinned", v)} />
                <SwitchRow id="exclude_from_auto" label="Exclude from auto-ranking" checked={form.exclude_from_auto} onChange={(v) => set("exclude_from_auto", v)} />
              </div>
            </CollapsibleContent>
          </Collapsible>

          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <SwitchRow id="published" label="Show on the user dashboard" checked={form.published} onChange={(v) => set("published", v)} />
            <p className="text-sm text-slate-600">
              {form.published
                ? "Users will see this on their Profitable Products page after you save."
                : "Only admins can see this. Turn it on when the product is ready."}
            </p>
            {form.published && num(form.stock) <= 0 && (
              <p className="text-sm text-amber-700">Stock is 0, so users will see it as out of stock.</p>
            )}
            {showProblems && form.published && problems.length > 0 && (
              <p role="alert" className="text-sm font-medium text-red-700">
                Before users can see it, add {problems.join(", ")}.
              </p>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || uploading}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {form.published ? "Save and show to users" : "Save as hidden"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold text-slate-900">{title}</legend>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

function SwitchRow({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
      <Label htmlFor={id} className="text-sm">{label}</Label>
    </div>
  );
}
