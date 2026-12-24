import { useState } from "react";
import { Link } from "react-router-dom";
import { Package, Star } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import { Checkbox } from "@repo/ui/components/ui/checkbox";
import { cn } from "@repo/ui/lib/utils";
import { primary } from "../listings/ListingDialogs";
import { cardClass, linkClass } from "../overview/Card";
import { count, supplierName, type BulkItem } from "../bulk-lister/bulk-data";
import { outline } from "../bulk-lister/BulkParts";
import { canTick, checkedText, linkOf, PRICING_PAGE, stockText, type ButtonKind, type CardButton, type MustSellProduct, type pricesOf } from "./must-sell-data";

const MAIN: ButtonKind[] = ["list", "draft", "retry", "check"];
const WORKS: ButtonKind[] = ["list", "retry", "check"];

export interface CardProps {
  product: MustSellProduct;
  button: CardButton;
  item: BulkItem | null;
  prices: ReturnType<typeof pricesOf>;
  ticked: boolean;
  onTick: (on: boolean) => void;
  onPress: () => void;
}

export function MustSellCard({ product: p, button, item, prices, ticked, onTick, onPress }: CardProps) {
  const [broken, setBroken] = useState<string | null>(null);
  const supplier = supplierName(p.supplier);
  const soldOut = p.stock === "out_of_stock";
  const facts = [
    p.reviewCount ? count(p.reviewCount, "review") : null,
    (p.variationCount ?? 0) > 1 ? `${p.variationCount} variations` : null,
  ].filter(Boolean).join(" · ");

  return (
    <li className={cn(cardClass, "relative flex flex-col")}>
      <a
        href={p.url} target="_blank" rel="noreferrer" aria-label={`Open ${p.title} on ${supplier}`}
        className="relative grid aspect-[4/3] place-items-center overflow-hidden border-b border-border bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
      >
        {p.image && broken !== p.image
          ? <img src={p.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(p.image)} className={cn("absolute inset-0 h-full w-full object-contain p-3", soldOut && "opacity-60 grayscale")} />
          : <Package aria-hidden className="h-10 w-10 text-neutral-400" />}
      </a>
      {canTick(button) && (
        <label className="absolute left-0 top-0 grid h-11 w-11 cursor-pointer place-items-center">
          <Checkbox checked={ticked} onCheckedChange={(v) => onTick(v === true)} aria-label={`Select ${p.title}`} className="h-5 w-5 rounded border-neutral-500 bg-white data-[state=checked]:border-neutral-900 data-[state=checked]:bg-neutral-900 data-[state=checked]:text-white" />
        </label>
      )}

      <div className="flex flex-1 flex-col p-4 pb-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-foreground/75">{supplier}</span>
          <span className={cn("font-medium", soldOut ? "text-foreground/75" : "text-emerald-800 dark:text-emerald-300")}>{stockText(p)}</span>
        </div>
        <h2 title={p.title} className={cn("mt-1.5 line-clamp-2 min-h-10 break-words font-[inherit] text-sm font-semibold leading-5", soldOut && "text-foreground/75")}>{p.title}</h2>
        {(p.rating || facts) && (
          <p className="mt-1 text-xs leading-5 text-foreground/75">
            {p.rating && <><Star aria-hidden className="mr-1 inline h-3.5 w-3.5 -translate-y-px fill-amber-500 text-amber-500" /><span className="sr-only">Rating </span>{p.rating.toFixed(1)}{facts && " · "}</>}
            {facts}
          </p>
        )}

        <dl className={cn("mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs tabular-nums", soldOut && "text-foreground/75")}>
          {prices.cost && <Price label="Cost" value={prices.cost} />}
          {prices.ebay && <Price label="eBay price" value={prices.ebay} />}
          {prices.profit && (
            <div className="col-span-2 flex flex-wrap items-baseline justify-between gap-x-2 border-t border-border pt-2">
              <dt className="text-foreground/75">Your profit</dt>
              <dd className={cn("text-sm font-semibold", !soldOut && "text-emerald-800 dark:text-emerald-300")}>{prices.profit}</dd>
            </div>
          )}
        </dl>

        <div className="mb-3 mt-2 space-y-0.5 text-xs leading-5 text-foreground/75">
          {p.pricing !== "ok" && (
            <p>
              {p.pricing === "off" ? `You switched off pricing for ${supplier}.` : "Your pricing rules give no price for this product."}{" "}
              <Link to={PRICING_PAGE} className={cn(linkClass, "text-xs underline")}>Supplier Pricing</Link>
            </p>
          )}
          {!p.shippingKnown && <p>Supplier shipping not included</p>}
          {p.change && <p className="font-medium text-foreground">{p.change === "down" ? "Price dropped" : "Price went up"}</p>}
          {p.sellers && <p>{count(p.sellers, "SellerSuit seller")} listed this</p>}
          <p>{checkedText(p.checkedAt)}</p>
        </div>

        <div className="mt-auto">
          <CardAction button={button} item={item} title={p.title} onPress={onPress} />
          <p className="mt-1.5 min-h-5 break-words text-center text-xs leading-5 text-foreground/75">{button.note}</p>
        </div>
      </div>
    </li>
  );
}

const Price = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0">
    <dt className="text-foreground/75">{label}</dt>
    <dd className="mt-0.5 break-words text-base font-semibold leading-5">{value}</dd>
  </div>
);

function CardAction({ button: { kind, label }, item, title, onPress }: { button: CardButton; item: BulkItem | null; title: string; onPress: () => void }) {
  const style = cn(MAIN.includes(kind) ? primary : cn(outline, "dark:border-foreground/25"), "h-11 w-full text-[13px] font-medium focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 sm:h-10");
  const name = `${label}: ${title}`;
  const link = linkOf(kind, item);
  if (link) {
    return (
      <Button asChild variant="outline" className={style}>
        {kind === "draft" ? <a href={link} target="_blank" rel="noreferrer" aria-label={name}>{label}</a> : <Link to={link} aria-label={name}>{label}</Link>}
      </Button>
    );
  }
  const works = WORKS.includes(kind);
  // Not `disabled`: the keyboard would lose its place when a click changes the button.
  return (
    <Button variant="outline" aria-label={name} aria-disabled={!works} onClick={() => works && onPress()} className={cn(style, !works && "cursor-default border-transparent bg-muted text-foreground/75 shadow-none hover:bg-muted hover:text-foreground/75")}>
      {label}
    </Button>
  );
}
