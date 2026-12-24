import { useState, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@repo/ui/components/ui/dropdown-menu";
import { cn } from "@repo/ui/lib/utils";
import { canEdit, canRemove, canRetry, draftLink, money, nameOf, overridesOf, reasonOf, statusOf, supplierName, type BulkItem, type Tone } from "./bulk-data";

export const outline = "h-9 gap-2 rounded-lg border-border bg-card px-3 text-[13px] font-medium hover:bg-muted hover:text-foreground";

const TONES: Record<Tone, string> = {
  good: "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
  warn: "bg-amber-500/15 text-amber-900 dark:text-amber-200",
  bad: "bg-red-600/10 text-red-800 dark:text-red-300",
  busy: "bg-blue-600/10 text-blue-800 dark:text-blue-300",
  plain: "bg-muted text-foreground/75",
};
export const Pill = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <span className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium", TONES[tone])}>{children}</span>
);

export function Tabs<T extends string>({ label, tabs, value, onChange }: { label: string; tabs: { value: NoInfer<T>; label: string; count: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex gap-5 overflow-x-auto border-b border-border px-4 [scrollbar-width:none]">
      {tabs.map((t) => (
        <button
          key={t.value} type="button" aria-pressed={value === t.value} onClick={() => onChange(t.value)}
          className={cn("h-11 shrink-0 border-b-2 text-[13px] font-medium", value === t.value ? "border-blue-600 dark:border-blue-400" : "border-transparent text-foreground/65 hover:text-foreground")}
        >
          {t.label}<span className="ml-1.5 font-normal tabular-nums text-foreground/65">{t.count}</span>
        </button>
      ))}
    </div>
  );
}

/** One line for a link or a product. The reason sits under the status, never in a tooltip. */
export function Row({ image, supplier, title, sub, tone, status, reason, children }: {
  image?: string | null; supplier?: string | null; title: string; sub: ReactNode; tone: Tone; status: string; reason?: string | null; children?: ReactNode;
}) {
  const [broken, setBroken] = useState(false);
  return (
    <li className="grid grid-cols-[40px_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[40px_minmax(0,1.4fr)_minmax(0,1.3fr)_152px]">
      <div className="grid h-10 w-10 place-items-center overflow-hidden rounded-lg bg-muted text-xs font-semibold text-foreground/65">
        {image && !broken
          ? <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-contain" onError={() => setBroken(true)} />
          : <span aria-hidden>{supplier ? supplierName(supplier).slice(0, 2) : "?"}</span>}
      </div>
      <div className="min-w-0">
        <p className="truncate text-[13px] font-medium" title={title}>{title}</p>
        <div className="truncate text-xs leading-5 text-foreground/65">{sub}</div>
      </div>
      <div className="col-start-2 min-w-0 md:col-start-auto">
        <Pill tone={tone}>{status}</Pill>
        {reason && <p className="mt-1 text-xs leading-5 text-foreground/75">{reason}</p>}
      </div>
      <div className="col-start-2 flex items-center gap-1.5 md:col-start-auto md:justify-end">{children}</div>
    </li>
  );
}

export interface ItemActions { edit: (i: BulkItem) => void; retry: (i: BulkItem) => void; remove: (i: BulkItem) => void; check: (i: BulkItem) => void }

function details(item: BulkItem) {
  const cost = item.supplier_price, price = item.ebay_price ?? overridesOf(item).price;
  const variations = (item.variation_count ?? 0) > 1 ? `${item.variation_count} variations` : null;
  const prices = [cost ? `Cost ${money(cost)}` : null, price ? `eBay price ${money(price)}` : null, variations].filter(Boolean).join(" · ");
  return (
    <>
      {item.source === "must_sell" && <span className="font-medium text-foreground">Must Sell · </span>}
      <a href={item.supplier_url} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">
        {prices || item.supplier_url.replace(/^https:\/\/(www\.)?/, "")}
      </a>
    </>
  );
}

export function ProductRow({ item, actions, disabled }: { item: BulkItem; actions: ItemActions; disabled: boolean }) {
  const { tone, label } = statusOf(item);
  const small = cn(outline, "h-8 px-2.5");
  // Trying these again without a change ends the same way.
  const mustChange = ({ below_cost: "Change price", no_price: "Change price", brand: "Change title" } as Record<string, string>)[item.error_code ?? ""];
  const menu = [
    canEdit(item) && !mustChange && { label: "Change title, price or SKU", run: () => actions.edit(item) },
    canRemove(item) && { label: "Remove from this list", run: () => actions.remove(item) },
  ].filter((m): m is { label: string; run: () => void } => !!m);
  return (
    <Row image={item.image_url} supplier={item.supplier} title={nameOf(item)} sub={details(item)} tone={tone} status={label} reason={reasonOf(item)}>
      {item.status === "needs_check" && <Button size="sm" variant="outline" className={small} disabled={disabled} onClick={() => actions.check(item)}>Check now</Button>}
      {item.status === "listed" && <Button asChild size="sm" variant="outline" className={small}><a href={draftLink(item)} target="_blank" rel="noreferrer">Open on eBay</a></Button>}
      {canRetry(item) && (mustChange
        ? <Button size="sm" variant="outline" className={small} disabled={disabled} onClick={() => actions.edit(item)}>{mustChange}</Button>
        : <Button size="sm" variant="outline" className={small} disabled={disabled} onClick={() => actions.retry(item)}>Try again</Button>)}
      {menu.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="h-8 w-8 rounded-lg hover:bg-muted hover:text-foreground" disabled={disabled} aria-label={`More for ${nameOf(item)}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="rounded-lg">
            {menu.map((m) => <DropdownMenuItem key={m.label} className="text-[13px] focus:bg-muted focus:text-foreground" onSelect={m.run}>{m.label}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </Row>
  );
}

const STEP = 50;
/** Long lists open 50 lines at a time. */
export function LongList<T>({ items, render, empty }: { items: T[]; render: (item: T) => ReactNode; empty: string }) {
  const [shown, setShown] = useState(STEP);
  if (!items.length) return <p className="px-4 py-8 text-center text-[13px] text-foreground/65">{empty}</p>;
  return (
    <>
      <ul className="divide-y divide-border">{items.slice(0, shown).map(render)}</ul>
      {items.length > shown && <div className="border-t border-border p-3 text-center"><Button variant="outline" size="sm" className={outline} onClick={() => setShown(shown + STEP)}>Show {Math.min(STEP, items.length - shown)} more</Button></div>}
    </>
  );
}
