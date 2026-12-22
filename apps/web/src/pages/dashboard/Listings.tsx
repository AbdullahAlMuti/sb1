import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, Download, MoreHorizontal, Plus, RefreshCw, Search, Sheet, X } from "lucide-react";
import { endOfDay, format, startOfDay } from "date-fns";
import { toast } from "sonner";
import { useAuth } from "@repo/auth/hooks/useAuth";
import { Button } from "@repo/ui/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@repo/ui/components/ui/dropdown-menu";
import { cn } from "@repo/ui/lib/utils";
import { PeriodPicker } from "@/components/dashboard/ebay-orders/PeriodPicker";
import { presetLabel, presetRange, recentMonths, type Period } from "@/components/dashboard/ebay-orders/period";
import { CreateListingDialog, DeleteListingsDialog, EditSkuDialog, primary } from "@/components/dashboard/listings/ListingDialogs";
import { ListingsTable } from "@/components/dashboard/listings/ListingsTable";
import { STATUSES, toCsv, type ListingRow } from "@/components/dashboard/listings/listings-data";
import { deleteListings, fetchAllListings, FIRST_VIEW, useListingsPage, type ListingQuery, type SortKey } from "@/components/dashboard/listings/useListingsPage";
import { cardClass } from "@/components/dashboard/overview/Card";
import { useAutoSyncListingsToSheets } from "@/hooks/useAutoSyncListingsToSheets";
import { useGoogleSheetsSync } from "@/hooks/useGoogleSheetsSync";

const PAGE_SIZES = [25, 50, 100];
const outline = "h-9 gap-2 rounded-lg border-border bg-card px-3 text-[13px] font-medium hover:bg-muted hover:text-foreground";
const pager = "h-8 w-8 rounded-md hover:bg-muted hover:text-foreground";
const n = (v: number) => v.toLocaleString("en-US");
const listings = (v: number) => `${n(v)} ${v === 1 ? "listing" : "listings"}`;

export default function Listings() {
  const { user } = useAuth();
  return user ? <ListingsPage key={user.id} userId={user.id} /> : null;
}

function ListingsPage({ userId }: { userId: string }) {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [query, setQuery] = useState<ListingQuery>(FIRST_VIEW);
  const [searchInput, setSearchInput] = useState("");
  const [period, setPeriod] = useState<{ preset: string; range?: Period }>({ preset: "all" });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<ListingRow | null>(null);
  const [deleting, setDeleting] = useState<{ ids: string[]; title?: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const months = useMemo(() => recentMonths(), []);

  const { syncListings, getSettings, isSyncing } = useGoogleSheetsSync();
  const settings = getSettings();
  const sheets = useAutoSyncListingsToSheets({ enabled: !!settings?.google_sheets_url && !!settings?.auto_sync_listings });

  const { rows, total, counts, images, imagesReady, gone, loading, changing, refreshing, failed, stale, refresh } =
    useListingsPage(userId, query, (payload) => sheets.enqueue(payload as Parameters<typeof sheets.enqueue>[0]));

  /** Any new filter starts again from the first page. */
  const filter = (patch: Partial<ListingQuery>) => {
    setQuery((q) => ({ ...q, page: 1, ...patch }));
    setSelected(new Set());
  };
  const isFiltered = query.status !== "all" || !!query.search || !!query.from;
  const clearFilters = () => {
    setSearchInput("");
    setPeriod({ preset: "all" });
    filter({ status: "all", search: "", from: undefined, to: undefined });
  };

  // Wait for a pause in typing before searching.
  useEffect(() => {
    const next = searchInput.trim();
    if (next === query.search) return;
    const t = setTimeout(() => {
      setQuery((q) => ({ ...q, page: 1, search: next }));
      setSelected(new Set());
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput, query.search]);

  useEffect(() => {
    if (gone) setQuery((q) => ({ ...q, page: 1 }));
  }, [gone]);

  // "Create inside app" on the New listing page comes back here.
  useEffect(() => {
    if (!(location.state as { openManualCreate?: boolean } | null)?.openManualCreate) return;
    setCreating(true);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  const applyPeriod = (preset: string, range: Period | undefined) => {
    setPeriod({ preset, range });
    filter({ from: range?.from, to: range?.to });
  };

  const sortBy = (sort: SortKey) => filter({ sort, ascending: query.sort === sort ? !query.ascending : sort === "title" });

  const select = (ids: string[], on: boolean) => setSelected((s) => {
    const next = new Set(s);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    return next;
  });

  const exportCsv = async () => {
    setBusy(true);
    try {
      const all = await fetchAllListings(userId, query);
      // The mark at the start tells Excel the text is UTF-8.
      const url = URL.createObjectURL(new Blob(["\ufeff", toCsv(all)], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `listings-${format(new Date(), "yyyy-MM-dd")}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(`${listings(all.length)} exported`);
    } catch (e) {
      console.error("Couldn't export listings", e);
      toast.error("Your listings couldn’t be exported. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const sendToSheets = async () => {
    try {
      await syncListings((await fetchAllListings(userId, FIRST_VIEW)) as unknown as Record<string, unknown>[]);
    } catch (e) {
      console.error("Couldn't read listings for Google Sheets", e);
      toast.error("Your listings couldn’t be sent to Google Sheets. Try again.");
    }
  };

  const confirmDelete = async () => {
    const ids = deleting!.ids;
    setDeleting(null);
    setBusy(true);
    try {
      const removed = await deleteListings(userId, ids);
      toast.success(`${listings(removed)} deleted`);
      setSelected(new Set());
      setQuery((q) => ({ ...q, page: Math.max(1, Math.min(q.page, Math.ceil((total - removed) / q.size))) }));
    } catch (e) {
      console.error("Couldn't delete listings", e);
      const { code, removed } = e as { code?: string; removed?: number };
      const why = code === "23503" ? "One of them belongs to an automatic order, so it has to stay." : "Try again.";
      toast.error(removed ? `${listings(removed)} deleted, the rest couldn’t be. ${why}` : `Nothing was deleted. ${why}`);
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  const tabs = [
    { value: "all", label: "All" },
    ...STATUSES.filter((s) => s.value === "draft" || s.value === "active" || s.value === query.status || !!counts?.[s.value]).map((s) => ({ value: s.value, label: s.tab })),
  ];
  const pages = Math.max(1, Math.ceil(total / query.size));
  const first = (query.page - 1) * query.size + 1;

  const empty = isFiltered ? (
    <div className="px-6 py-16 text-center">
      <h2 className="font-[inherit] text-sm font-semibold">No listings match</h2>
      <p className="mb-4 mt-1 text-[13px] text-foreground/65">Try another word, status or date.</p>
      <Button variant="outline" size="sm" className={outline} onClick={clearFilters}>Show all listings</Button>
    </div>
  ) : (
    <div className="px-6 py-16 text-center">
      <h2 className="font-[inherit] text-base font-semibold">Your listings will show here</h2>
      <p className="mx-auto mb-5 mt-1 max-w-sm text-[13px] leading-5 text-foreground/70">Open a product on Amazon or Walmart and list it with the SellerSuit extension. It appears here right away.</p>
      <Button size="sm" className={cn("h-9 px-4 text-[13px]", primary)} onClick={() => navigate("/dashboard/ebay/listings/new")}>New listing</Button>
    </div>
  );

  return (
    <div className="space-y-3 sm:space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="font-[inherit] text-lg font-semibold leading-7">Listings</h1>
          <p className="min-h-5 text-[13px] leading-5 text-foreground/65">
            {counts && `${listings(counts.all)} saved in SellerSuit`}
            {sheets.lastAutoSyncAt && ` · Google Sheets updated ${format(new Date(sheets.lastAutoSyncAt), "h:mm a")}`}
            {sheets.lastAutoSyncError && <span className="text-red-700 dark:text-red-400"> · Google Sheets couldn’t be updated</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className={outline} onClick={exportCsv} disabled={busy || !total} title={isFiltered ? "Exports every listing that matches your filters" : "Exports every listing"}>
            <Download className="h-4 w-4 text-foreground/60" />Export
          </Button>
          <Button asChild size="sm" className={cn("h-9 gap-1.5 px-3 text-[13px]", primary)}><Link to="/dashboard/ebay/listings/new"><Plus className="h-4 w-4" />New listing</Link></Button>
          {settings?.google_sheets_url && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className={cn(outline, "w-9 px-0")} aria-label="More actions"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="rounded-lg">
                <DropdownMenuItem className="gap-2 text-[13px] focus:bg-muted focus:text-foreground" disabled={isSyncing || !counts?.all} onSelect={sendToSheets}><Sheet className="h-4 w-4" />Send all to Google Sheets</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>

      <section aria-label="Listings" className={cardClass}>
        <div className="flex flex-col gap-x-6 border-b border-border px-4 lg:flex-row lg:items-center lg:justify-between">
          <div role="group" aria-label="Filter by status" className="flex gap-5 overflow-x-auto [scrollbar-width:none] lg:shrink-0">
            {tabs.map((t) => (
              <button
                key={t.value}
                type="button"
                aria-pressed={query.status === t.value}
                onClick={() => filter({ status: t.value })}
                className={cn("h-12 shrink-0 border-b-2 text-[13px] font-medium", query.status === t.value ? "border-blue-600 dark:border-blue-400" : "border-transparent text-foreground/65 hover:text-foreground")}
              >
                {t.label}{counts && <span className="ml-1.5 font-normal tabular-nums text-foreground/65">{n(counts[t.value] ?? 0)}</span>}
              </button>
            ))}
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-1 pb-2 pt-2 sm:flex-nowrap lg:max-w-[34rem] lg:flex-1 lg:py-1.5">
            <div className="relative min-w-0 basis-full sm:flex-1 sm:basis-0">
              <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/45" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search title, SKU or ASIN"
                aria-label="Search listings by title, SKU, ASIN or eBay item number"
                className="h-9 w-full rounded-lg border border-border bg-transparent pl-8 pr-8 text-base outline-none placeholder:text-foreground/55 focus:border-foreground/40 sm:text-[13px] [&::-webkit-search-cancel-button]:hidden"
              />
              {searchInput && <button type="button" aria-label="Clear search" onClick={() => setSearchInput("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-foreground/50 hover:text-foreground"><X className="h-4 w-4" /></button>}
            </div>
            <PeriodPicker
              value={period.preset}
              label={presetLabel(period.preset, period.range)}
              range={period.range?.from ? { from: period.range.from, to: period.range.to } : undefined}
              months={months}
              align="end"
              onPreset={(v) => applyPeriod(v, presetRange(v))}
              onCustom={(r) => applyPeriod("custom", { from: startOfDay(r.from), to: endOfDay(r.to) })}
            />
            <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0 rounded-lg text-foreground/60 hover:bg-muted hover:text-foreground" aria-label="Refresh" title="Refresh" disabled={refreshing} onClick={() => void refresh()}>
              <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
            </Button>
          </div>
        </div>

        {stale && <p role="status" className="border-b border-border bg-amber-500/10 px-4 py-2 text-[13px]">These listings may be out of date: the last refresh didn’t go through.</p>}
        {failed ? (
          <div role="alert" className="px-6 py-16 text-center text-[13px]">
            <p className="mb-4 text-foreground/75">Your listings couldn’t be loaded. Nothing has been lost.</p>
            <Button variant="outline" size="sm" className={outline} onClick={() => void refresh()}>Try again</Button>
          </div>
        ) : (
          <ListingsTable
            rows={rows} images={images} imagesReady={imagesReady} loading={loading || gone} changing={changing}
            selected={selected} sort={query.sort} ascending={query.ascending}
            onSort={sortBy} onSelect={select} onEditSku={setEditing} onDelete={(r) => setDeleting({ ids: [r.id], title: r.title })} empty={empty}
          />
        )}

        {total > 0 && (
          <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5 text-[13px] text-foreground/65">
            <label className="flex items-center gap-2">
              Rows
              <select value={query.size} onChange={(e) => filter({ size: Number(e.target.value) })} className="h-8 rounded-md border border-border bg-card px-1.5 text-foreground">
                {PAGE_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <div className="flex items-center gap-3">
              <span className="tabular-nums">{n(first)}–{n(Math.min(total, first + query.size - 1))} of {n(total)}</span>
              <div className="flex gap-1">
                <Button variant="outline" size="icon" className={pager} aria-label="Previous page" disabled={query.page <= 1} onClick={() => setQuery((q) => ({ ...q, page: q.page - 1 }))}><ChevronLeft className="h-4 w-4" /></Button>
                <Button variant="outline" size="icon" className={pager} aria-label="Next page" disabled={query.page >= pages || changing} onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}><ChevronRight className="h-4 w-4" /></Button>
              </div>
            </div>
          </div>
        )}
      </section>

      {selected.size > 0 && (
        <div role="status" className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-lg bg-foreground p-1.5 pl-4 text-[13px] text-background shadow-lg">
          <span className="mr-2 font-medium tabular-nums">{n(selected.size)} selected</span>
          <button type="button" disabled={busy} className="rounded-md px-3 py-1.5 font-medium hover:bg-background/15" onClick={() => setDeleting({ ids: [...selected] })}>Delete</button>
          <button type="button" className="rounded-md px-3 py-1.5 hover:bg-background/15" onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}

      {editing && <EditSkuDialog listing={editing} userId={userId} onClose={() => setEditing(null)} onSaved={() => void refresh()} />}
      {deleting && <DeleteListingsDialog count={deleting.ids.length} title={deleting.title} onClose={() => setDeleting(null)} onConfirm={() => void confirmDelete()} />}
      {creating && <CreateListingDialog userId={userId} credits={profile?.credits ?? 0} onClose={() => setCreating(false)} onCreated={() => void refresh()} />}
    </div>
  );
}
