import { useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Search } from "lucide-react";
import { useAuth } from "@repo/auth/hooks/useAuth";
import { Button } from "@repo/ui/components/ui/button";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { cn } from "@repo/ui/lib/utils";
import { CheckOnEbayDialog, RulesDialog } from "@/components/dashboard/bulk-lister/BulkDialogs";
import { outline, Pill } from "@/components/dashboard/bulk-lister/BulkParts";
import { count, EXTENSION_PAGE, SUPPLIER_NAME, supplierName, type BulkItem } from "@/components/dashboard/bulk-lister/bulk-data";
import { primary } from "@/components/dashboard/listings/ListingDialogs";
import { MustSellCard } from "@/components/dashboard/must-sell/MustSellCard";
import { buttonOf, canTick, itemOf, pricesOf, shown, type Device, type Notice, type Sort, type View } from "@/components/dashboard/must-sell/must-sell-data";
import { useMustSell } from "@/components/dashboard/must-sell/useMustSell";
import { cardClass } from "@/components/dashboard/overview/Card";

// In the dark the normal border cannot be seen on a card.
const quiet = cn(outline, "h-11 dark:border-foreground/25 sm:h-9");
const strong = cn("h-11 px-4 text-[13px] sm:h-9", primary);
const field = "h-11 rounded-lg border border-border bg-card px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 sm:h-10 sm:text-[13px]";
const grid = "grid grid-cols-[repeat(auto-fill,minmax(min(100%,230px),1fr))] gap-3 sm:gap-4";
const EVERYTHING: View = { search: "", supplier: "all", sort: "profit" };

export default function MustSellItems() {
  const { user } = useAuth();
  return user ? <MustSellPage key={user.id} userId={user.id} /> : null;
}

function MustSellPage({ userId }: { userId: string }) {
  const page = useMustSell(userId);
  const { products, items, device, sending } = page;
  const [view, setView] = useState(EVERYTHING);
  const [ticked, setTicked] = useState<string[]>([]);
  const [checking, setChecking] = useState<BulkItem | null>(null);
  const change = (patch: Partial<View>) => setView((v) => ({ ...v, ...patch }));

  if (page.loading) return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-12 w-64" />
      <div className={grid}>{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-96 rounded-xl" />)}</div>
    </div>
  );
  if (page.failed) return (
    <div role="alert" className={cn(cardClass, "px-6 py-16 text-center text-[13px]")}>
      <p className="mb-4 text-foreground/75">{page.noAccess ? "Your plan does not include Must Sell." : "Must Sell couldn’t be loaded. Nothing has been lost."}</p>
      <Button variant="outline" size="sm" className={quiet} onClick={page.refresh}>Try again</Button>
    </div>
  );

  const buttons = new Map(products.map((p) => [p.id, buttonOf(p, items, device, sending.has(p.id))]));
  const picked = ticked.filter((id) => canTick(buttons.get(id) ?? { kind: "off" }));
  const visible = shown(products, view);
  const tick = (id: string, on: boolean) => setTicked((all) => (on ? [...all, id] : all.filter((x) => x !== id)));
  const press = (id: string) => {
    if (buttons.get(id)?.kind === "check") setChecking(items.find((i) => i.must_sell_product_id === id && i.status === "needs_check") ?? null);
    else {
      // Or it is selected again by itself when it fails later.
      tick(id, false);
      page.list([id]);
    }
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="font-[inherit] text-lg font-semibold leading-7">Must Sell</h1>
          <p className="text-[13px] leading-5 text-foreground/75">
            {page.running ? "You can close this page. Keep Chrome open and your computer awake." : "One click saves a product as a draft on eBay. You check it and publish it there."}
          </p>
        </div>
        {device === "ready" && <Pill tone="good">Extension connected</Pill>}
      </header>

      {page.notice && <Message notice={page.notice} pauseCode={page.pauseCode} device={device} busy={page.busy} onContinue={() => page.list([])} />}

      {page.stale && (
        <div role="status" className={cn(cardClass, "flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px]")}>
          <p>This page could not be refreshed. What you see may be old.</p>
          <Button variant="outline" size="sm" className={quiet} onClick={page.refresh}>Try again</Button>
        </div>
      )}

      {products.length === 0 ? (
        <div className={cn(cardClass, "px-6 py-16 text-center text-sm font-medium")}>New products are on the way.</div>
      ) : (
        <>
          <div role="search" className="grid grid-cols-2 gap-2 sm:flex">
            <div className="relative col-span-2 sm:w-72">
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/60" />
              <input type="search" value={view.search} onChange={(e) => change({ search: e.target.value })} placeholder="Search" aria-label="Search products" className={cn(field, "w-full pl-9 placeholder:text-foreground/65")} />
            </div>
            <select aria-label="Supplier" value={view.supplier} onChange={(e) => change({ supplier: e.target.value })} className={field}>
              <option value="all">All suppliers</option>
              {Object.entries(SUPPLIER_NAME).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
            <select aria-label="Sort" value={view.sort} onChange={(e) => change({ sort: e.target.value as Sort })} className={field}>
              <option value="profit">Highest profit</option>
              <option value="picks">Our order</option>
            </select>
          </div>

          {visible.length === 0 ? (
            <div className={cn(cardClass, "px-6 py-16 text-center")}>
              <h2 className="mb-4 font-[inherit] text-sm font-semibold">No products match</h2>
              <Button variant="outline" size="sm" className={quiet} onClick={() => setView(EVERYTHING)}>Show all products</Button>
            </div>
          ) : (
            <ul aria-label="Products" className={grid}>
              {visible.map((p) => (
                <MustSellCard
                  key={p.id} product={p} button={buttons.get(p.id)!} item={itemOf(p, items)} prices={pricesOf(p, items)}
                  ticked={picked.includes(p.id)} onTick={(on) => tick(p.id, on)} onPress={() => press(p.id)}
                />
              ))}
            </ul>
          )}
        </>
      )}

      {picked.length > 0 && (
        <div role="region" aria-label="Selected products" className={cn(cardClass, "sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 px-4 py-3 shadow-lg")}>
          <p className="text-[13px] font-medium" aria-live="polite">{count(picked.length, "product")} selected</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" className={quiet} onClick={() => setTicked([])}>Clear</Button>
            <Button size="sm" className={strong} onClick={() => { page.list(picked); setTicked([]); }}>List selected</Button>
          </div>
        </div>
      )}

      {page.rulesFor && <RulesDialog onClose={page.closeRules} onAccept={() => { page.list(page.rulesFor!, true); page.closeRules(); }} />}
      {checking && <CheckOnEbayDialog item={checking} busy={page.busy} onClose={() => setChecking(null)} onAnswer={async (yes) => { if (await page.resolve(checking, yes)) setChecking(null); }} />}
    </div>
  );
}

function Message({ notice, pauseCode, device, busy, onContinue }: { notice: Notice; pauseCode: string | null; device: Device; busy: boolean; onContinue: () => void }) {
  const { next } = notice;
  return (
    <section role="status" className={cn(cardClass, "flex flex-wrap items-center justify-between gap-3 bg-amber-500/10 px-4 py-3.5")}>
      <div className="min-w-0 flex-1 basis-72">
        <h2 className="font-[inherit] text-sm font-semibold">{notice.title}</h2>
        <p className="text-[13px] leading-5 text-foreground/80">{notice.text}{device === "phone" && " Open this page on your computer to continue."}</p>
      </div>
      {device !== "phone" && (
        <div className="flex flex-wrap gap-2">
          {pauseCode === "captcha" && next && <Button asChild variant="outline" size="sm" className={quiet}><a href={next.supplier_url} target="_blank" rel="noreferrer">Open {supplierName(next.supplier)}<ExternalLink className="h-3.5 w-3.5" /></a></Button>}
          {pauseCode === "ebay_signed_out" && <Button asChild variant="outline" size="sm" className={quiet}><a href="https://www.ebay.com/sh/ovw" target="_blank" rel="noreferrer">Open eBay<ExternalLink className="h-3.5 w-3.5" /></a></Button>}
          {device === "missing" || device === "old"
            ? <Button asChild size="sm" className={strong}><Link to={EXTENSION_PAGE}>{device === "old" ? "Update the extension" : "Get the extension"}</Link></Button>
            : <Button size="sm" className={strong} disabled={busy || device === "checking"} onClick={onContinue}>{notice.button}</Button>}
        </div>
      )}
    </section>
  );
}
