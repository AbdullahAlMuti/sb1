import { useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ExternalLink, MoreHorizontal, Package, Pencil, Trash2 } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import { Checkbox } from "@repo/ui/components/ui/checkbox";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/components/ui/tooltip";
import { cn } from "@repo/ui/lib/utils";
import { formatCurrency, formatDay } from "../ebay-orders/order-utils";
import { ebayLinks, marginOf, statusLabel, supplierOf, thumbUrls, variationSku, type ListingRow } from "./listings-data";
import { useVariations, type SortKey } from "./useListingsPage";

const box = "rounded-[4px] border-foreground/30 data-[state=checked]:border-foreground data-[state=checked]:bg-foreground data-[state=checked]:text-background data-[state=indeterminate]:border-foreground data-[state=indeterminate]:bg-foreground data-[state=indeterminate]:text-background [&_svg]:h-3 [&_svg]:w-3";
const menuItem = "gap-2 text-[13px] focus:bg-muted focus:text-foreground";
const money = (v: number | null) => (v === null ? <span className="text-foreground/50">–</span> : formatCurrency(v));

const STATUS_NOTE: Record<string, string> = {
  draft: "Saved as an eBay draft. SellerSuit can’t see whether you have published it on eBay since.",
};
const STATUS_DOT: Record<string, string> = {
  active: "bg-emerald-600 dark:bg-emerald-400", paused: "bg-amber-600 dark:bg-amber-400", out_of_stock: "bg-red-600 dark:bg-red-400",
};

function Thumb({ urls, waiting }: { urls: string[]; waiting: boolean }) {
  const [tried, setTried] = useState(0);
  const src = waiting ? undefined : urls[tried];
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-white">
      {src ? (
        <img
          key={src}
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain"
          onError={() => setTried((n) => n + 1)}
          // Amazon answers with a 1-pixel image when it has no photo.
          onLoad={(e) => { if (e.currentTarget.naturalWidth <= 1) setTried((n) => n + 1); }}
        />
      ) : <Package aria-hidden className="h-4 w-4 text-neutral-300" />}
    </span>
  );
}

/** Text that may be cut short. Pointing at it shows all of it, but only when something is really hidden. */
function Clipped({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const isCut = () => !!ref.current && (ref.current.scrollWidth > ref.current.clientWidth || ref.current.scrollHeight > ref.current.clientHeight + 1);
  return (
    <Tooltip open={open} onOpenChange={(o) => setOpen(o && isCut())} delayDuration={150} disableHoverableContent>
      <TooltipTrigger asChild><span ref={ref} className={cn("block truncate", className)}>{text}</span></TooltipTrigger>
      <TooltipContent side="top" align="start" className="max-w-sm whitespace-normal break-words rounded-lg text-[13px] leading-5">{text}</TooltipContent>
    </Tooltip>
  );
}

function Margin({ value }: { value: number | null }) {
  return <span className={cn("tabular-nums", value !== null && value < 0 && "font-medium text-red-700 dark:text-red-400")}>{money(value)}</span>;
}

function Status({ status }: { status: string | null }) {
  const key = status?.toLowerCase() ?? "";
  return (
    <span title={STATUS_NOTE[key]} className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground/80">
      <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", STATUS_DOT[key] ?? "bg-foreground/35")} />
      {statusLabel(status)}
    </span>
  );
}

const cellClass = "py-2 pl-[var(--gap)] align-middle";
const wide = "hidden xl:table-cell";
// Each column is as wide as its own text, and every gap between two columns is the same: the room left over,
// shared equally. The px in each sum is the checkbox, product, text and menu widths shown at that size.
const gaps = "[--gap:12px] md:[--gap:calc((100cqw_-_602px)/5)] xl:[--gap:calc((100cqw_-_842px)/7)] min-[1440px]:[--gap:calc((100cqw_-_922px)/7)] min-[1700px]:[--gap:calc((100cqw_-_1102px)/7)]";
const productWidth = "md:w-60 xl:w-[260px] min-[1440px]:w-[340px] min-[1700px]:w-[520px]";
const col = {
  sku: "w-[calc(var(--gap)+136px)]",
  ebay: "w-[calc(var(--gap)+70px)]",
  supplier: "w-[calc(var(--gap)+84px)]",
  margin: "w-[calc(var(--gap)+60px)]",
  status: "w-[calc(var(--gap)+56px)]",
  added: "w-[calc(var(--gap)+84px)]",
  menu: "w-[calc(var(--gap)+48px)]",
};

function VariationRows({ listingId }: { listingId: string }) {
  const { data, isError, refetch } = useVariations(listingId, true);
  if (!data?.length) {
    return (
      <tr className="border-t border-border/60 bg-muted/30">
        <td colSpan={9} className="py-2.5 pl-[92px] pr-4 text-xs text-foreground/65">
          {isError ? <>Variations couldn’t be loaded. <button type="button" className="font-medium text-foreground underline underline-offset-4" onClick={() => void refetch()}>Try again</button></>
            : data ? "No variations were saved for this listing." : "Loading variations…"}
        </td>
      </tr>
    );
  }
  return (
    <>
      {data.map((v) => {
        const name = Object.values(v.attributes ?? {}).map((a) => a?.productName).filter(Boolean).join(" / ") || v.variant_asin || "Variation";
        const sku = variationSku(v.ebay_sku_encoded, v.sku ?? "");
        return (
          <tr key={v.id} className="border-t border-border/60 bg-muted/30 text-xs">
            <td />
            <td className="py-2 pl-12"><Clipped text={name} /></td>
            <td className={cn(cellClass, wide)}><Clipped text={sku || "–"} className="text-foreground/65" /></td>
            <td className={cn(cellClass, "text-right tabular-nums")}>{money(v.final_price)}</td>
            <td className={cn(cellClass, "hidden text-right tabular-nums md:table-cell")}>{money(v.raw_supplier_price)}</td>
            <td className={cn(cellClass, "hidden text-right md:table-cell")}><Margin value={marginOf(v.final_price, v.raw_supplier_price)} /></td>
            <td className={cn(cellClass, "hidden whitespace-nowrap text-foreground/65 sm:table-cell")}>{v.stock_quantity === null ? "" : `${v.stock_quantity.toLocaleString("en-US")} in stock`}</td>
            <td className={wide} />
            <td />
          </tr>
        );
      })}
    </>
  );
}

export interface ListingsTableProps {
  rows: ListingRow[];
  images: Record<string, string | null> | undefined;
  imagesReady: boolean;
  loading: boolean;
  /** The next page or filter is on its way; what's shown belongs to the last one. */
  changing: boolean;
  selected: Set<string>;
  sort: SortKey;
  ascending: boolean;
  onSort: (key: SortKey) => void;
  onSelect: (ids: string[], on: boolean) => void;
  onEditSku: (row: ListingRow) => void;
  onDelete: (row: ListingRow) => void;
  empty: ReactNode;
}

export function ListingsTable(p: ListingsTableProps) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const ids = p.rows.map((r) => r.id);
  const picked = ids.filter((id) => p.selected.has(id)).length;

  if (!p.loading && !p.changing && p.rows.length === 0) return <>{p.empty}</>;

  const head = (key: SortKey, label: string, className: string, right = false) => {
    const on = p.sort === key;
    const Icon = p.ascending ? ArrowUp : ArrowDown;
    return (
      <th scope="col" aria-sort={on ? (p.ascending ? "ascending" : "descending") : "none"} className={cn("font-medium", key !== "title" && "pl-[var(--gap)]", right ? "text-right" : "text-left", className)}>
        <button type="button" onClick={() => p.onSort(key)} className={cn("inline-flex h-10 items-center gap-1 whitespace-nowrap hover:text-foreground", right && "flex-row-reverse", on && "text-foreground")}>
          {label}{on && <Icon aria-hidden className="h-3 w-3" />}
        </button>
      </th>
    );
  };

  return (
    <div className="[container-type:inline-size]">
    <table aria-busy={p.loading || p.changing} className={cn("w-full table-fixed text-[13px]", gaps)}>
      <caption className="sr-only">Your listings</caption>
      <thead>
        <tr className="border-b border-border text-xs text-foreground/65">
          <th scope="col" className="w-11 pl-4 text-left">
            <Checkbox className={box} aria-label="Select all on this page" disabled={!ids.length} checked={picked > 0 && picked === ids.length ? true : picked > 0 ? "indeterminate" : false} onCheckedChange={(on) => p.onSelect(ids, on === true)} />
          </th>
          {head("title", "Product", productWidth)}
          <th scope="col" className={cn("pl-[var(--gap)] text-left font-medium", col.sku, wide)}>SKU</th>
          {head("ebay_price", "eBay price", col.ebay, true)}
          {head("amazon_price", "Supplier price", cn("hidden md:table-cell", col.supplier), true)}
          <th scope="col" title="eBay price minus supplier price, before eBay fees and shipping" className={cn("hidden cursor-help pl-[var(--gap)] text-right font-medium md:table-cell", col.margin)}>Margin</th>
          <th scope="col" className={cn("hidden pl-[var(--gap)] text-left font-medium sm:table-cell", col.status)}>Status</th>
          {head("created_at", "Added", cn(col.added, wide))}
          <th scope="col" className={col.menu}><span className="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody className={cn("transition-opacity", p.changing && "opacity-50")}>
        {p.loading ? Array.from({ length: 12 }, (_, i) => (
          <tr key={i} className="border-t border-border/60 first:border-0">
            <td colSpan={9} className="px-4 py-2"><span className="flex h-9 items-center gap-3"><Skeleton className="h-9 w-9 shrink-0" /><Skeleton className="h-4 w-full max-w-md" /></span></td>
          </tr>
        )) : p.rows.flatMap((r) => {
          const supplier = supplierOf(r.amazon_url);
          const urls = thumbUrls(p.images?.[r.id], r.amazon_asin);
          const range = r.has_variations && r.price_low !== null && r.price_high !== null && r.price_low !== r.price_high;
          const expanded = open.has(r.id);
          const name = r.title || "Untitled listing";
          const row = (
            <tr key={r.id} className={cn("border-t border-border/60 first:border-0 hover:bg-foreground/[0.02]", p.selected.has(r.id) && "bg-muted/60")}>
              <td className="pl-4 align-middle"><Checkbox className={box} aria-label={`Select ${name}`} checked={p.selected.has(r.id)} onCheckedChange={(on) => p.onSelect([r.id], on === true)} /></td>
              <td className="py-2 align-middle">
                <div className="flex items-center gap-3">
                  <Thumb key={urls.join()} urls={urls} waiting={!p.imagesReady && !p.images?.[r.id]} />
                  <div className="min-w-0">
                    {/* A phone has nothing to hover with, so it gets a second line instead. */}
                    <Clipped text={name} className="line-clamp-2 whitespace-normal break-words md:line-clamp-1 md:break-all" />
                    <div className="flex min-w-0 items-center gap-1.5 text-xs leading-5 text-foreground/65">
                      {supplier && <a href={supplier.url} target="_blank" rel="noopener noreferrer" className="shrink-0 underline decoration-foreground/25 underline-offset-4 hover:text-foreground">{supplier.name}</a>}
                      {/* A phone has no room for the ASIN next to the variations button. */}
                      {supplier && r.amazon_asin && <span aria-hidden className={cn(r.has_variations && "hidden sm:inline")}>·</span>}
                      {r.amazon_asin && <span className={cn("truncate", r.has_variations && "hidden sm:inline")}>{r.amazon_asin}</span>}
                      {r.has_variations && (
                        <>
                          {(supplier || r.amazon_asin) && <span aria-hidden className={cn(!supplier && "hidden sm:inline")}>·</span>}
                          <button
                            type="button"
                            aria-expanded={expanded}
                            className="inline-flex shrink-0 items-center gap-0.5 font-medium text-foreground/80 hover:text-foreground"
                            onClick={() => setOpen((s) => { const n = new Set(s); if (!n.delete(r.id)) n.add(r.id); return n; })}
                          >
                            {r.variation_count ? `${r.variation_count.toLocaleString("en-US")} variations` : "Variations"}
                            <ChevronDown aria-hidden className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-180")} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </td>
              <td className={cn(cellClass, wide)}><Clipped text={r.sku || "–"} className="tabular-nums" /></td>
              <td className={cn(cellClass, "text-right font-medium tabular-nums")}>
                {range ? <>{formatCurrency(r.price_low!)}<span className="block text-xs font-normal text-foreground/65">to {formatCurrency(r.price_high!)}</span></> : money(r.ebay_price)}
              </td>
              <td className={cn(cellClass, "hidden text-right tabular-nums md:table-cell")}>{money(r.amazon_price)}</td>
              <td className={cn(cellClass, "hidden text-right md:table-cell")}>{range ? <span title="Open the variations to see each margin" className="text-foreground/50">–</span> : <Margin value={marginOf(r.ebay_price, r.amazon_price)} />}</td>
              <td className={cn(cellClass, "hidden sm:table-cell")}><Status status={r.status} /></td>
              <td className={cn(cellClass, "whitespace-nowrap text-foreground/65", wide)}>{formatDay(r.created_at)}</td>
              <td className="pr-3 text-right align-middle">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8 rounded-md text-foreground/60 hover:bg-muted hover:text-foreground" aria-label={`Actions for ${name}`}><MoreHorizontal className="h-4 w-4" /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52 rounded-lg">
                    {ebayLinks(r).map((l) => (
                      <DropdownMenuItem key={l.url} className={menuItem} asChild><a href={l.url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" />{l.label}</a></DropdownMenuItem>
                    ))}
                    <DropdownMenuItem className={menuItem} onSelect={() => p.onEditSku(r)}><Pencil className="h-4 w-4" />Edit SKU</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className={cn(menuItem, "text-red-700 focus:text-red-700 dark:text-red-400 dark:focus:text-red-400")} onSelect={() => p.onDelete(r)}><Trash2 className="h-4 w-4" />Delete</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </td>
            </tr>
          );
          return expanded ? [row, <VariationRows key={`${r.id}-variations`} listingId={r.id} />] : [row];
        })}
      </tbody>
    </table>
    </div>
  );
}
