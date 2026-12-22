import { useCallback, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { PackageSearch, Search, Calculator } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@repo/api-client/supabase/client";
import { Button } from "@repo/ui/components/ui/button";
import { Input } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@repo/ui/components/ui/select";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { Switch } from "@repo/ui/components/ui/switch";
import { cn } from "@repo/ui/lib/utils";
import { FeatureGate, TeaserWrapper, useFeatureGate } from "@/components/FeatureGate";
import { fetchCatalog, type CatalogItem } from "@/components/dashboard/profitable-products/catalog";
import { addToEbay } from "@/components/dashboard/profitable-products/add-to-ebay";
import { ProductCard, type AddState } from "@/components/dashboard/profitable-products/ProductCard";
import { EBAY_FEE_FIXED, EBAY_FEE_PERCENT, money, selectProducts, type CatalogFilters, type SortKey } from "@/components/dashboard/profitable-products/product-math";

const PAGE_SIZE = 20;
const GRID = "grid grid-cols-[repeat(auto-fill,minmax(min(100%,250px),1fr))] items-start gap-4";
const NO_FILTERS: CatalogFilters = { search: "", category: "all", country: "all", inStockOnly: false, sort: "featured" };

const SORTS: Record<SortKey, string> = {
  featured: "Featured",
  newest: "Newest",
  profit: "Highest profit",
  price: "Lowest price",
};

const COUNTRY_NAMES: Record<string, string> = {
  US: "United States", UK: "United Kingdom", DE: "Germany", AU: "Australia", CA: "Canada",
};

// Demand counts for the admin product analytics. Views are counted once per
// session; a tracking failure must never affect the page.
const seen = new Set<string>();
function track(productId: string, event: "view" | "click") {
  if (event === "view") {
    if (seen.has(productId)) return;
    seen.add(productId);
  }
  void (supabase.rpc as any)("record_product_event", { p_product_id: productId, p_event: event }).then(
    () => undefined,
    () => undefined,
  );
}

const trackView = (id: string) => track(id, "view");

export default function ProfitableProducts() {
  return (
    <FeatureGate flag="profitable_products">
      <ProfitableProductsContent />
    </FeatureGate>
  );
}

function ProfitableProductsContent() {
  const { gateAction } = useFeatureGate();
  const [filters, setFilters] = useState<CatalogFilters>(NO_FILTERS);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const navigate = useNavigate();
  const [adding, setAdding] = useState<Record<string, AddState>>({});

  const { data: items = [], isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["profitable-products"],
    queryFn: () => fetchCatalog(),
    // Coming back to the page shows the products at once, without a new request.
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });

  const categories = useMemo(
    () => [...new Set(items.flatMap((i) => i.category?.trim() || []))].sort((a, b) => a.localeCompare(b)),
    [items],
  );
  const countries = useMemo(() => [...new Set(items.map((i) => i.country))].sort(), [items]);
  const results = useMemo(() => selectProducts(items, filters), [items, filters]);
  const visible = useMemo(() => results.slice(0, limit), [results, limit]);

  const filtered = filters.search || filters.country !== "all" || filters.category !== "all" || filters.inStockOnly;

  const change = (patch: Partial<CatalogFilters>) =>
    gateAction(() => {
      setFilters((f) => ({ ...f, ...patch }));
      setLimit(PAGE_SIZE);
    });

  const add = (item: CatalogItem) =>
    gateAction(async () => {
      track(item.id, "click");
      setAdding((s) => ({ ...s, [item.id]: "adding" }));
      const result = await addToEbay(item);
      setAdding((s) => ({ ...s, [item.id]: result.status === "opened" ? "added" : undefined }));
      if (result.status === "opened") {
        toast.success("Opened on eBay. Check the draft there, then publish it.");
      } else if (result.status === "failed") {
        toast.error(`Couldn't add this product. ${result.error}`);
      } else {
        toast.error("Install or update the SellerSuit extension to add products.", {
          action: { label: "Get extension", onClick: () => navigate("/dashboard/ebay/extension") },
        });
      }
    });
  // Stable handler, so adding one product re-renders one card and not the grid.
  const latestAdd = useRef(add);
  latestAdd.current = add;
  const onAdd = useCallback((item: CatalogItem) => latestAdd.current(item), []);

  return (
    <div className="mx-auto max-w-[1600px] space-y-5 pb-12">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-[inherit] text-2xl font-semibold tracking-tight">Profitable Products</h1>
          <p className="mt-1 text-sm text-foreground/70">Compare profit per sale in USD. Review each draft on eBay before publishing.</p>
        </div>
        <details className="max-w-sm text-sm">
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg border bg-card px-3 py-2 font-medium hover:bg-muted [&::-webkit-details-marker]:hidden">
            <Calculator className="h-4 w-4" aria-hidden />
            How profit is estimated
          </summary>
          <p className="mt-2 text-xs leading-5 text-foreground/75">
            We subtract your cost, shipping and an estimated eBay fee ({EBAY_FEE_PERCENT}% + {money(EBAY_FEE_FIXED)}) from the sale price.
            When cost is unknown, we show the catalog estimate if available.
            Actual fees vary. Taxes, ads and returns are excluded from our calculation.
          </p>
        </details>
      </header>

      {items.length > 0 && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 items-center gap-2 rounded-xl border bg-card p-3 sm:flex sm:flex-wrap">
            <div className="relative col-span-2 min-w-0 flex-1 basis-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/60" aria-hidden />
              <Input
                type="search"
                value={filters.search}
                onChange={(e) => change({ search: e.target.value })}
                placeholder="Search products or SKU"
                aria-label="Search products"
                className="bg-card pl-10"
              />
            </div>
            {countries.length > 1 && (
              <Select value={filters.country} onValueChange={(country) => change({ country })}>
                <SelectTrigger className="w-full min-w-0 bg-card sm:w-44" aria-label="Country"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All countries</SelectItem>
                  {countries.map((c) => <SelectItem key={c} value={c}>{COUNTRY_NAMES[c] ?? c}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            <Select value={filters.sort} onValueChange={(sort) => change({ sort: sort as SortKey })}>
              <SelectTrigger className="w-full min-w-0 bg-card sm:w-40" aria-label="Sort by"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(SORTS).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className={cn("flex h-9 items-center gap-2 whitespace-nowrap sm:px-2", countries.length > 1 && "col-span-2")}>
              <Switch id="in-stock" checked={filters.inStockOnly} onCheckedChange={(inStockOnly) => change({ inStockOnly })} />
              <Label htmlFor="in-stock" className="text-xs font-normal sm:text-sm">In stock only</Label>
            </div>
          </div>

          {categories.length > 1 && (
            <div className="-m-1 flex gap-2 overflow-x-auto p-1 [scrollbar-width:none]" role="group" aria-label="Category">
              {["all", ...categories].map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={filters.category === c}
                  onClick={() => change({ category: c })}
                  className={cn(
                    "h-9 shrink-0 rounded-full border px-4 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    filters.category === c
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-card text-foreground hover:border-foreground/40",
                  )}
                >
                  {c === "all" ? "All" : c}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {isLoading ? (
        <div role="status" aria-label="Loading products" className="space-y-5">
          <Skeleton className="h-40 rounded-xl sm:h-16" />
          <Skeleton className="h-9 w-2/3 rounded-full" />
          <Skeleton className="h-5 w-40" />
          <div className={GRID}>
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="overflow-hidden rounded-2xl border border-border bg-card">
                <Skeleton className="aspect-[5/3] w-full rounded-none" />
                <div className="space-y-4 p-4">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : isError ? (
        <Message title="Products didn't load" text="Check your connection and try again.">
          <Button variant="outline" onClick={() => void refetch()} disabled={isFetching}>Try again</Button>
        </Message>
      ) : items.length === 0 ? (
        <Message title="New products are on the way" text="Products appear here as soon as we add them." />
      ) : results.length === 0 ? (
        <Message title="No products match" text="Try a different search or clear your filters.">
          <Button variant="outline" onClick={() => change(NO_FILTERS)}>Clear filters</Button>
        </Message>
      ) : (
        <>
          <div className="flex items-center justify-between text-sm">
            <p className="text-foreground/70" aria-live="polite">
              Showing {visible.length} of {results.length} {results.length === 1 ? "product" : "products"}
            </p>
            {filtered && <button type="button" className="font-medium underline underline-offset-4" onClick={() => change(NO_FILTERS)}>Clear filters</button>}
          </div>
          <TeaserWrapper totalCount={results.length} feature="profitable products" containerClassName={GRID}>
            {visible.map((item, i) => (
              <ProductCard key={item.id} item={item} state={adding[item.id]} onAdd={onAdd} onView={trackView} eager={i === 0} />
            ))}
          </TeaserWrapper>
          {results.length > limit && (
            <div className="flex justify-center">
              <Button variant="outline" onClick={() => gateAction(() => setLimit((n) => n + PAGE_SIZE))}>Show more</Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Message({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-border bg-card px-6 py-16 text-center">
      <PackageSearch className="h-8 w-8 text-foreground/50" aria-hidden />
      <h2 className="mt-4 text-base font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-foreground/70">{text}</p>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}
