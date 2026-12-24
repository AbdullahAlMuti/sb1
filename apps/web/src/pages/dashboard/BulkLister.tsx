import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { useAuth } from "@repo/auth/hooks/useAuth";
import { supabase } from "@repo/api-client/supabase/client";
import { Button } from "@repo/ui/components/ui/button";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { Switch } from "@repo/ui/components/ui/switch";
import { cn } from "@repo/ui/lib/utils";
import { productKey, type BulkRow } from "@repo/marketplace-core/bulk-links";
import { AddLinks, CheckedLinks } from "@/components/dashboard/bulk-lister/AddLinks";
import { CheckOnEbayDialog, EditItemDialog, RulesDialog, type ItemEdit } from "@/components/dashboard/bulk-lister/BulkDialogs";
import { LongList, outline, Pill, ProductRow, Tabs } from "@/components/dashboard/bulk-lister/BulkParts";
import {
  canRemove, count, EBAY_DRAFTS, EXTENSION_PAGE, inLine, isBusy, isStranded, itemsToRetry, nameOf, needsSeller, NO_COMPUTER, noteText, PACE, pauseOf, reportCsv, saveFile, splitRun, statusOf, supplierName, takesNewLinks, tally, type BulkItem,
} from "@/components/dashboard/bulk-lister/bulk-data";
import { checkDrafts, useBulkExtension, useBulkQueue, type Draft, type Source } from "@/components/dashboard/bulk-lister/useBulkLister";
import { primary } from "@/components/dashboard/listings/ListingDialogs";
import { cardClass } from "@/components/dashboard/overview/Card";

const strong = cn("h-9 px-4 text-[13px]", primary);
type Tab = "all" | "waiting" | "saved" | "you" | "earlier";

export default function BulkLister() {
  const { user } = useAuth();
  return user ? <BulkListerPage key={user.id} userId={user.id} /> : null;
}

function BulkListerPage({ userId }: { userId: string }) {
  const { queue, items, loading, failed, refresh } = useBulkQueue(userId);
  const active = queue?.state === "running" || queue?.state === "paused";
  /** New links need no Start. */
  const goesOn = takesNewLinks(queue);
  const { extension, worker, inbox, wake, clearInbox } = useBulkExtension(userId, queue?.state === "running");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [adding, setAdding] = useState(false);
  const [pace, setPace] = useState<number | null>(null);
  const [aiTitle, setAiTitle] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [busy, setBusy] = useState(false);
  const [rulesFor, setRulesFor] = useState<Draft[] | null>(null);
  const [editing, setEditing] = useState<BulkItem | null>(null);
  const [checking, setChecking] = useState<BulkItem | null>(null);

  const { run, earlier } = useMemo(() => splitRun(items, queue), [items, queue]);
  const t = tally(run);
  const waitingItems = items.filter((i) => i.status === "queued");
  const current = items.find(isBusy);
  const queuedKeys = useMemo(() => new Set(items.filter((i) => ["queued", "scraping", "uploading", "needs_check"].includes(i.status)).map((i) => productKey(i.supplier, i.supplier_item_id))), [items]);

  /** Runs one change on the server, shows a plain message if it fails, then reads the list again. */
  const change = async <T,>(call: PromiseLike<{ data: T; error: { message: string } | null }>, sorry: string): Promise<{ ok: boolean; data: T | null }> => {
    setBusy(true);
    try {
      const { data, error } = await call;
      if (error) {
        console.error("Bulk Lister", error);
        toast.error(error.message.includes("not_allowed") ? "Your plan does not include the Bulk Lister." : `${sorry} Try again.`);
        return { ok: false, data: null };
      }
      return { ok: true, data };
    } catch (e) {
      console.error("Bulk Lister", e);
      toast.error(`${sorry} Try again.`);
      return { ok: false, data: null };
    } finally {
      await refresh();
      setBusy(false);
    }
  };

  // ── Checking links ──────────────────────────────────────────────────────
  const check = async (rows: (BulkRow & { inboxId?: string })[], source: Source) => {
    try {
      const checked = await checkDrafts(rows, source, drafts, queuedKeys);
      setDrafts((all) => [...all, ...checked]);
      return true;
    } catch (e) {
      console.error("Couldn't check links", e);
      toast.error("Your links couldn’t be checked. Try again.");
      return false;
    }
  };

  // "+ Bulk" on supplier pages. They stay in the extension until they are in the queue or removed.
  const taken = useRef(new Set<string>());
  const checkRef = useRef(check);
  checkRef.current = check;
  useEffect(() => {
    if (loading || failed) return;
    const fresh = inbox.filter((i) => !taken.current.has(i.id));
    if (!fresh.length) return;
    fresh.forEach((i) => taken.current.add(i.id));
    setAdding(true);
    // The title here is the supplier's own, so it is not used as the seller's title.
    void checkRef.current(fresh.map((i) => ({ url: i.url, inboxId: i.id })), "extension");
  }, [inbox, loading, failed]);

  const dropDrafts = (keys: string[]) => {
    const gone = drafts.filter((d) => keys.includes(d.key));
    clearInbox(gone.flatMap((d) => (d.inboxId ? [d.inboxId] : [])));
    setDrafts((all) => all.filter((d) => !keys.includes(d.key)));
  };

  // ── Adding and running ──────────────────────────────────────────────────
  const start = async (accept = false) => {
    const { ok } = await change(supabase.rpc("bulk_start", {
      p_accept_rules: accept, p_interval_seconds: pace ?? undefined, p_use_ai_title: aiTitle ?? undefined,
    }), "The run couldn’t be started.");
    if (!ok) return;
    setTab("all");
    await wake();
    void refresh();
  };

  const addToQueue = async (ready: Draft[]) => {
    let refused: string[] = [];
    let full = false;
    for (const source of ["paste", "csv", "extension"] as const) {
      const rows = ready.filter((d) => d.source === source);
      if (!rows.length) continue;
      const { ok, data } = await change(supabase.rpc("bulk_add", {
        p_items: rows.map((d) => ({ url: d.url!, title: d.title ?? null, price: d.price ?? null, sku: d.sku ?? null })), p_source: source,
      }), "Your products couldn’t be added.");
      if (!ok) return false;
      const answer = data as { refused: string[]; waiting: number; limit: number };
      refused = [...refused, ...answer.refused];
      full ||= answer.waiting >= answer.limit;
      dropDrafts(rows.filter((d) => !answer.refused.includes(d.url!)).map((d) => d.key));
    }
    if (refused.length && !full) {
      setDrafts((all) => all.map((d) => (d.url && refused.includes(d.url) && d.state === "ready" ? { ...d, state: "bad", reason: "This product is already in your queue." } : d)));
    } else if (refused.length) toast.info(`Your queue is full. ${count(refused.length, "product")} stayed here for later.`);
    return true;
  };

  const go = async (ready: Draft[], accept = false) => {
    if (!accept && !queue?.rules_accepted_at) return setRulesFor(ready);
    setRulesFor(null);
    if (ready.length && !(await addToQueue(ready))) return;
    if (goesOn && ready.length) {
      toast.success(`${count(ready.length, "product")} added`);
      setAdding(false);
      return;
    }
    await start(accept);
    setAdding(false);
  };

  const pause = async () => {
    const { ok } = await change(supabase.rpc("bulk_pause"), "The run couldn’t be paused.");
    if (ok) toast.success(current ? "It stops after the current product" : "Paused");
  };
  const retry = async (ids: string[]) => {
    const { ok, data } = await change(supabase.rpc("bulk_retry", { p_ids: ids }), "Nothing was put back.");
    if (!ok) return;
    if (!data) return void toast.info("Those products are already waiting.");
    if (goesOn) return void toast.success(`${count(data, "product")} will be tried again`);
    await go([]);
  };
  const remove = (ids: string[]) => change(supabase.rpc("bulk_remove", { p_ids: ids }), "Nothing was removed.");
  const saveEdit = async (item: BulkItem, e: ItemEdit) => {
    const { ok, data } = await change(supabase.rpc("bulk_edit", { p_id: item.id, p_title: e.title, p_price: e.price, p_sku: e.sku, p_price_confirmed: e.confirmed, p_retry: e.retry }), "Your change couldn’t be saved.");
    if (ok && !data) toast.error("This product is being listed or is already waiting, so it can’t be changed now.");
    if (ok && data && e.retry && !goesOn) void go([]);
    return ok;
  };
  const resolve = async (item: BulkItem, onEbay: boolean) => {
    const { ok } = await change(supabase.rpc("bulk_resolve", { p_id: item.id, p_on_ebay: onEbay }), "Your answer couldn’t be saved.");
    if (!ok) return;
    setChecking(null);
    if (!onEbay && !goesOn) void go([]);
  };
  const copyLinks = () => navigator.clipboard.writeText(run.filter(needsSeller).map((i) => i.supplier_url).join("\n"))
    .then(() => toast.success("Links copied"), () => toast.error("Your browser blocked copying."));

  // ── What the page shows ─────────────────────────────────────────────────
  if (loading) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-12 w-64" /><Skeleton className="h-64 w-full rounded-xl" /></div>;
  if (failed && !items.length) return (
    <div role="alert" className={cn(cardClass, "px-6 py-16 text-center text-[13px]")}>
      <p className="mb-4 text-foreground/75">Your Bulk Lister couldn’t be loaded. Nothing has been lost.</p>
      <Button variant="outline" size="sm" className={outline} onClick={() => void refresh()}>Try again</Button>
    </div>
  );

  const blocked = extension === "missing" ? "Install the SellerSuit extension in this browser to start."
    : extension === "old" ? "Update the SellerSuit extension, then refresh this page." : null;
  const stranded = isStranded(queue) || (queue?.state === "running" && !current && worker?.on === false && !!worker.note);
  const showAdd = !active || adding;
  const done = !active && t.done > 0 && t.waiting === 0;
  const retryIds = itemsToRetry(run);
  const pauseInfo = queue?.state === "paused" ? pauseOf(queue) : null;
  const next = inLine(items)[0];

  const filters: Record<Tab, BulkItem[]> = {
    all: run, waiting: run.filter((i) => i.status === "queued" || isBusy(i)), saved: run.filter((i) => i.status === "listed"), you: run.filter(needsSeller), earlier,
  };
  const labels: [Tab, string][] = [["all", "This run"], ["waiting", "Waiting"], ["saved", "Saved"], ["you", "Need you"], ["earlier", "Earlier"]];
  const shownTab = !run.length && earlier.length ? "earlier" : tab;
  const removable = earlier.filter((i) => canRemove(i) && i.status !== "needs_check").map((i) => i.id);

  return (
    <div className="space-y-3 sm:space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="font-[inherit] text-lg font-semibold leading-7">Bulk Lister</h1>
          <p className="text-[13px] leading-5 text-foreground/65">
            {active ? "You can close this page. Keep Chrome open and your computer awake." : "Add supplier links. We check each one, then save them as eBay drafts one by one."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {extension === "ready" && <Pill tone="good">Extension connected</Pill>}
          {blocked && <Button asChild variant="outline" size="sm" className={outline}><Link to={EXTENSION_PAGE}>{extension === "old" ? "Update the extension" : "Get the extension"}</Link></Button>}
          {active && !adding && <Button variant="outline" size="sm" className={outline} onClick={() => setAdding(true)}>Add more links</Button>}
        </div>
      </header>

      {active && (
        <section aria-label="Current run" className={cardClass}>
          {(pauseInfo || stranded) && (
            <div role="status" className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-amber-500/10 px-4 py-3.5">
              <div className="min-w-0 flex-1 basis-72">
                <h2 className="font-[inherit] text-sm font-semibold">{pauseInfo?.title ?? NO_COMPUTER.title}</h2>
                <p className="text-[13px] leading-5 text-foreground/80">
                  {pauseInfo?.text ?? noteText(worker?.note) ?? NO_COMPUTER.text}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {queue?.pause_code === "captcha" && next && <Button asChild variant="outline" size="sm" className={outline}><a href={next.supplier_url} target="_blank" rel="noreferrer">Open {supplierName(next.supplier)}<ExternalLink className="h-3.5 w-3.5" /></a></Button>}
                {queue?.pause_code === "ebay_signed_out" && <Button asChild variant="outline" size="sm" className={outline}><a href="https://www.ebay.com/sh/ovw" target="_blank" rel="noreferrer">Open eBay<ExternalLink className="h-3.5 w-3.5" /></a></Button>}
                <Button size="sm" className={strong} disabled={busy || !!blocked} onClick={() => start()}>{pauseInfo?.button ?? "Continue"}</Button>
              </div>
            </div>
          )}
          <div className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-[inherit] text-base font-semibold tabular-nums" aria-live="polite">{t.done} of {t.total} finished</h2>
              {queue?.state === "running" && !stranded && <Button variant="outline" size="sm" className={outline} disabled={busy} onClick={pause}>{current ? "Pause after this product" : "Pause"}</Button>}
            </div>
            <Progress {...t} />
            <Numbers {...t} />
            <p className="mt-3 truncate text-[13px] text-foreground/80">
              {current ? <><span className="font-medium text-foreground">{statusOf(current).label}:</span> {nameOf(current)}</>
                : stranded || pauseInfo ? null
                : noteText(worker?.note) ?? (t.waiting ? "The next product starts in a moment." : "Finishing…")}
            </p>
          </div>
        </section>
      )}

      {done && (
        <section aria-label="Report" className={cn(cardClass, "p-4")}>
          <h2 className="font-[inherit] text-base font-semibold">
            {t.saved ? `${count(t.saved, "draft")} saved on eBay` : "No draft was saved"}{t.check + t.not > 0 && `, ${count(t.check + t.not, "product needs", "products need")} you`}
          </h2>
          <p className="text-[13px] leading-5 text-foreground/75">Buyers can’t see drafts. Open them on eBay, check them and publish.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {t.saved > 0 && <Button asChild size="sm" className={strong}><a href={EBAY_DRAFTS} target="_blank" rel="noreferrer">Open my eBay drafts<ExternalLink className="ml-2 h-3.5 w-3.5" /></a></Button>}
            {retryIds.length > 0 && <Button variant="outline" size="sm" className={outline} disabled={busy || !!blocked} onClick={() => retry(retryIds)}>Try {retryIds.length} again</Button>}
            {t.check + t.not > 0 && <Button variant="outline" size="sm" className={outline} onClick={copyLinks}>Copy links that need you</Button>}
            <Button variant="outline" size="sm" className={outline} onClick={() => saveFile(reportCsv(run), `bulk-lister-${format(new Date(), "yyyy-MM-dd")}.csv`)}>Download report</Button>
          </div>
        </section>
      )}

      {!active && waitingItems.length > 0 && (
        <section aria-label="Waiting products" className={cn(cardClass, "flex flex-wrap items-center justify-between gap-3 p-4")}>
          <div>
            <h2 className="font-[inherit] text-sm font-semibold">{count(waitingItems.length, "product is", "products are")} waiting</h2>
            <p className="text-[13px] text-foreground/75">{blocked ?? "Nothing is being listed yet."}</p>
          </div>
          <Button size="sm" className={strong} disabled={busy || !!blocked} onClick={() => go([])}>Start</Button>
        </section>
      )}

      {showAdd && (
        <div className={cn("grid gap-3 sm:gap-4", !active && "lg:grid-cols-[minmax(0,1.7fr)_minmax(260px,1fr)]")}>
          <AddLinks onRows={check} />
          {!active && (
            <section aria-label="Options" className={cn(cardClass, "p-4")}>
              <h2 className="font-[inherit] text-sm font-semibold">How to list them</h2>
              <p className="mt-1 text-[13px] leading-5 text-foreground/75">Each product is saved as a draft on eBay.com. You check it and publish it yourself.</p>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-border py-3">
                <label htmlFor="bulk-pace" className="text-[13px] font-medium">Pause between products</label>
                <select id="bulk-pace" value={pace ?? queue?.interval_seconds ?? PACE[0].value} onChange={(e) => setPace(Number(e.target.value))} className="h-9 rounded-lg border border-border bg-card px-2 text-base sm:text-[13px]">
                  {PACE.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-border py-3">
                <label htmlFor="bulk-ai" className="text-[13px] font-medium">Write titles with AI<span className="block text-xs font-normal text-foreground/65">Uses credits. Your own titles stay as they are.</span></label>
                <Switch id="bulk-ai" checked={aiTitle ?? queue?.use_ai_title ?? false} onCheckedChange={setAiTitle} />
              </div>
              <p className="border-t border-border pt-3 text-xs leading-5 text-foreground/65">SellerSuit works in your own browser, where you are signed in to eBay. We never see or store your eBay password.</p>
            </section>
          )}
        </div>
      )}

      {showAdd && drafts.length > 0 && (
        <CheckedLinks
          drafts={drafts} waiting={waitingItems.length} busy={busy} blocked={active ? null : blocked}
          action={(n) => (active ? `Add ${count(n, "product")}` : `Save ${count(n, "draft")}`)}
          onChange={(d) => setDrafts((all) => all.map((x) => (x.key === d.key ? d : x)))} onRemove={dropDrafts} onGo={(ready) => go(ready)}
        />
      )}

      {items.length > 0 && (
        <section aria-label="Products" className={cardClass}>
          <Tabs<Tab> label="Filter products" value={shownTab} onChange={setTab} tabs={labels.filter(([k]) => k !== "earlier" || earlier.length).map(([value, label]) => ({ value, label, count: filters[value].length }))} />
          {shownTab === "earlier" && removable.length > 0 && (
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2 text-xs text-foreground/65">
              Results from before this run. Your eBay drafts stay on eBay.
              <Button variant="outline" size="sm" className={cn(outline, "h-8")} disabled={busy} onClick={() => remove(removable)}>Clear these</Button>
            </div>
          )}
          <LongList key={shownTab} items={filters[shownTab]} empty="Nothing here."
            render={(i) => <ProductRow key={i.id} item={i} disabled={busy} actions={{ edit: setEditing, check: setChecking, retry: (x) => void retry([x.id]), remove: (x) => void remove([x.id]) }} />} />
        </section>
      )}

      {rulesFor && <RulesDialog onClose={() => setRulesFor(null)} onAccept={() => void go(rulesFor, true)} />}
      {editing && <EditItemDialog key={editing.id} item={editing} onClose={() => setEditing(null)} onSave={(e) => saveEdit(editing, e)} />}
      {checking && <CheckOnEbayDialog item={checking} busy={busy} onClose={() => setChecking(null)} onAnswer={(yes) => void resolve(checking, yes)} />}
    </div>
  );
}

type Totals = ReturnType<typeof tally>;

function Progress({ total, done, saved, check, not }: Totals) {
  const part = (n: number) => ({ width: `${total ? (n / total) * 100 : 0}%` });
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label="Finished products" className="my-3 flex h-2.5 overflow-hidden rounded-full bg-muted">
      <span className="bg-emerald-600 transition-[width] motion-reduce:transition-none" style={part(saved)} />
      <span className="bg-amber-500 transition-[width] motion-reduce:transition-none" style={part(check)} />
      <span className="bg-red-600/70 transition-[width] motion-reduce:transition-none" style={part(not)} />
    </div>
  );
}

function Numbers({ saved, check, not, waiting }: Totals) {
  const parts: [number, string][] = [[saved, "saved"], [check, "to check on eBay"], [not, "not listed"], [waiting, "waiting"]];
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-1 text-[13px]">
      {parts.map(([n, label]) => <div key={label} className="flex gap-1.5"><dd className="font-semibold tabular-nums">{n}</dd><dt className="text-foreground/75">{label}</dt></div>)}
    </dl>
  );
}
