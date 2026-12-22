import { memo, useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Loader2, Package, Plus, ChevronDown } from "lucide-react";
import { cn } from "@repo/ui/lib/utils";
import type { CatalogItem } from "./catalog";
import { breakdown, deliveryText, handlingText, isNew, itemImages, itemProfit, money, thumbUrl } from "./product-math";

export type AddState = "adding" | "added" | undefined;

interface ProductCardProps {
  item: CatalogItem;
  state: AddState;
  onAdd: (item: CatalogItem) => void;
  onView: (id: string) => void;
  /** First row: load its photos straight away. */
  eager?: boolean;
  className?: string;
}

const ARROW =
  "absolute top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-neutral-900 shadow-md opacity-0 transition-opacity hover:bg-white focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100 [@media(hover:none)]:opacity-100";

/** One product with everything a seller needs, so nothing has to be opened. */
export const ProductCard = memo(function ProductCard({ item, state, onAdd, onView, eager, className }: ProductCardProps) {
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!card.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        onView(item.id);
      }
    });
    observer.observe(card.current);
    return () => observer.disconnect();
  }, [item.id, onView]);

  const images = itemImages(item);
  const [photo, setPhoto] = useState(0);
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const full = images[photo];
  // Small copy first, then the full photo, then the placeholder icon.
  const src = full && [thumbUrl(full), full].find((url) => !failed.has(url));

  const profit = itemProfit(item);
  const costs = breakdown(item);
  const delivery = deliveryText(item);
  const handling = handlingText(item);
  const soldOut = item.stock <= 0;
  const tag = soldOut ? "Sold out" : item.is_must_sell ? "Our pick" : isNew(item) ? "New" : null;
  const description = item.description?.trim();
  const step = (by: number) => setPhoto((p) => (p + by + images.length) % images.length);

  const numbers = [
    ["Your cost", item.user_cost != null ? money(item.user_cost) : null],
    ["Shipping", item.shipping_cost > 0 ? money(item.shipping_cost) : "Free"],
    ["eBay fee", costs ? `~${money(costs.ebayFee)}` : null],
  ].filter((row): row is [string, string] => Boolean(row[1]));

  const shipping = [
    item.ship_from && `From ${item.ship_from}`,
    handling && `Ships ${handling.toLowerCase()}`,
    delivery && `${delivery} delivery`,
    item.return_days ? `${item.return_days}-day returns` : null,
  ].filter(Boolean).join(" Â· ");

  return (
    <article
      ref={card}
      className={cn(
        "group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-colors hover:border-foreground/25",
        className,
      )}
    >
      <div className="relative aspect-[5/3] overflow-hidden border-b border-border bg-white">
        {src ? (
          <img
            src={src}
            alt={item.title}
            width={480}
            height={480}
            decoding="async"
            loading={eager ? "eager" : "lazy"}
            onError={() => setFailed((urls) => new Set(urls).add(src))}
            className={cn("h-full w-full object-contain p-3", soldOut && "opacity-60 grayscale")}
          />
        ) : (
          <Package className="absolute inset-0 m-auto h-10 w-10 text-foreground/40" aria-hidden />
        )}

        {tag && (
          <span
            className={cn(
              "absolute left-2 top-2 rounded-full px-2.5 py-1 text-xs font-semibold shadow-sm",
              soldOut ? "bg-neutral-900 text-white" : item.is_must_sell ? "bg-amber-100 text-amber-950" : "bg-emerald-700 text-white",
            )}
          >
            {tag}
          </span>
        )}

        {images.length > 1 && (
          <>
            <button type="button" onClick={() => step(-1)} aria-label="Previous photo" className={cn(ARROW, "left-2")}>
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </button>
            <button type="button" onClick={() => step(1)} aria-label="Next photo" className={cn(ARROW, "right-2")}>
              <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
            <span className="absolute bottom-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-xs tabular-nums text-white">
              {photo + 1}/{images.length}
            </span>
          </>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-foreground/70">
          <span className="truncate">{[item.country, item.category].filter(Boolean).join(" / ")}</span>
          <span className={cn("shrink-0", soldOut ? "text-red-700 dark:text-red-300" : "text-emerald-800 dark:text-emerald-300")}>
            {soldOut ? "Sold out" : `${item.stock} in stock`}
          </span>
        </div>
        <h2 title={item.title} className="mt-2 line-clamp-2 min-h-10 break-words font-[inherit] text-sm font-semibold leading-5">
          {item.title}
        </h2>
        <dl className="my-3 grid grid-cols-2 gap-2 rounded-lg bg-muted/60 px-3 py-2.5 text-xs tabular-nums">
          <div>
            <dt className="text-foreground/70">Sale price</dt>
            <dd className="mt-0.5 break-words text-lg font-semibold tracking-tight">{money(item.price)}</dd>
          </div>
          <div className="text-right">
            <dt className="text-foreground/70">Est. profit</dt>
            <dd className={cn("mt-0.5 break-words text-lg font-semibold tracking-tight",
              profit != null && profit > 0 && "text-emerald-700 dark:text-emerald-300",
              profit != null && profit < 0 && "text-red-700 dark:text-red-300")}>
              {profit == null ? "—" : money(profit)}
            </dd>
          </div>
        </dl>
        <details className="mb-3 text-xs [&[open]>summary>svg]:rotate-180">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-1 font-medium [&::-webkit-details-marker]:hidden">
            Costs &amp; details
            <ChevronDown className="h-4 w-4" aria-hidden />
          </summary>
          <dl className="mt-2 space-y-1.5 tabular-nums">
            {numbers.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-2">
                <dt className="text-foreground/70">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-2 space-y-2 break-words leading-5 text-foreground/75">
            <p className="font-medium text-foreground">{item.title}</p>
            {!costs && <p>{profit == null ? "Cost and profit unavailable." : "Catalog estimate. Product cost unavailable."}</p>}
            {shipping && <p>{shipping}</p>}
            {item.sku && <p>SKU {item.sku}</p>}
            {description && description !== item.title.trim() && <p>{description}</p>}
          </div>
        </details>
        <button
          type="button"
          onClick={() => onAdd(item)}
          disabled={soldOut || state === "adding"}
          className="mt-auto flex h-10 items-center justify-center gap-2 rounded-lg bg-foreground text-sm font-medium text-background transition-colors hover:bg-foreground/85 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50"
        >
          {soldOut ? "Sold out" : state === "adding" ? (
            <><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Opening…</>
          ) : state === "added" ? (
            <><Check className="h-4 w-4" aria-hidden /> Draft opened</>
          ) : (
            <><Plus className="h-4 w-4" aria-hidden /> Create eBay draft</>
          )}
        </button>
      </div>
    </article>
  );
});
