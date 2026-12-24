import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@repo/api-client/supabase/client";
import { checkRows, productKey, type BulkRow, type CheckedRow } from "@repo/marketplace-core/bulk-links";
import type { BulkItem, BulkQueue } from "./bulk-data";

const FINISHED_SHOWN = 300;

async function loadQueue(userId: string): Promise<{ queue: BulkQueue | null; items: BulkItem[] }> {
  const items = () => supabase.from("bulk_job_items").select("*").eq("user_id", userId);
  const [queue, open, finished] = await Promise.all([
    supabase.from("bulk_queues").select("*").eq("user_id", userId).maybeSingle(),
    items().in("status", ["queued", "scraping", "uploading", "needs_check"]).order("position").order("created_at"),
    items().in("status", ["listed", "failed", "skipped"]).order("finished_at", { ascending: false, nullsFirst: false }).limit(FINISHED_SHOWN),
  ]);
  const error = queue.error ?? open.error ?? finished.error;
  if (error) throw error;
  const rows = [...(open.data ?? []), ...(finished.data ?? [])];
  // An item can finish between the two reads and come back twice.
  return { queue: queue.data, items: [...new Map(rows.map((r) => [r.id, r])).values()].sort((a, b) => a.position - b.position) };
}

export function useBulkQueue(userId: string) {
  const query = useQuery({
    queryKey: ["bulk-lister", userId],
    queryFn: () => loadQueue(userId),
    refetchInterval: (q) => {
      const d = q.state.data;
      return d && (d.queue?.state === "running" || d.items.some((i) => i.status === "scraping" || i.status === "uploading")) ? 3000 : 30_000;
    },
    refetchOnWindowFocus: "always",
  });
  return { queue: query.data?.queue ?? null, items: query.data?.items ?? [], loading: query.isLoading, loaded: query.data !== undefined, failed: query.isError, refresh: query.refetch };
}

export interface InboxItem { id: string; url: string; title?: string | null }
export interface WorkerState { success: boolean; error?: string; version?: string; on?: boolean; note?: string | null }
type Extension = "checking" | "missing" | "old" | "ready";

const post = (message: Record<string, unknown>) => window.postMessage(message, window.location.origin);
/** Extensions from before the server queue answer in another shape, or not at all. */
const isCurrent = (s: WorkerState | null) => typeof s?.on === "boolean" || !!s?.error;

export function useBulkExtension(userId: string, polling: boolean) {
  const [extension, setExtension] = useState<Extension>("checking");
  const [worker, setWorker] = useState<WorkerState | null>(null);
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  const waiting = useRef<((s: WorkerState) => void) | null>(null);
  const installed = useRef(false);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const { type, payload, items } = event.data ?? {};
      if (type === "SELLERSUIT_EXTENSION_PONG" || type === "SELLERSUIT_EXTENSION_READY") {
        installed.current = true;
        if (type.endsWith("READY")) post({ type: "GET_BULK_STATE" });
      } else if (type === "BULK_STATE") {
        installed.current = true;
        if (!isCurrent(payload)) return;
        if (payload.success) setExtension("ready");
        setWorker(payload);
        waiting.current?.(payload);
        waiting.current = null;
      } else if (type === "BULK_INBOX" && Array.isArray(items)) {
        setInbox(items.filter((i) => i && typeof i.id === "string" && typeof i.url === "string"));
      }
    };
    window.addEventListener("message", onMessage);
    post({ type: "SELLERSUIT_EXTENSION_PING" });
    post({ type: "GET_BULK_STATE" });
    post({ type: "GET_BULK_INBOX" });
    const timer = setTimeout(() => setExtension((e) => (e === "checking" ? (installed.current ? "old" : "missing") : e)), 3000);
    return () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!polling) return;
    const timer = setInterval(() => post({ type: "GET_BULK_STATE" }), 10_000);
    return () => clearInterval(timer);
  }, [polling]);

  /** Tells this browser's extension to work on the queue. False when it did not answer. `left`: the page is gone, so say nothing. */
  const wake = useCallback(async (left: () => boolean = () => false) => {
    const answer = await new Promise<WorkerState>((resolve) => {
      waiting.current = resolve;
      post({ type: "BULK_WAKE", userId });
      setTimeout(() => resolve({ success: false, error: "The extension did not answer. Refresh this page and press Continue." }), 6000);
    });
    if (!answer.success && !left()) toast.error(answer.error || "The extension could not start.");
    return answer.success;
  }, [userId]);

  const clearInbox = useCallback((ids: string[]) => {
    if (!ids.length) return;
    post({ type: "CLEAR_BULK_INBOX", ids });
    setInbox((all) => all.filter((i) => !ids.includes(i.id)));
  }, []);

  return { extension, worker, inbox, wake, clearInbox };
}

/** Supplier product numbers, from this list, that the seller already has in Listings. */
async function findListed(ids: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  // Numbers come from our own link reader, so they hold only letters and digits.
  for (let i = 0; i < ids.length; i += 100) {
    const some = ids.slice(i, i + 100).join(",");
    const { data, error } = await supabase
      .from("listings")
      .select("amazon_asin,supplier_product_id" as "amazon_asin")
      .or(`amazon_asin.in.(${some}),supplier_product_id.in.(${some})`)
      .limit(1000);
    if (error) throw error;
    for (const row of data as { amazon_asin: string | null; supplier_product_id?: string | null }[]) {
      if (row.amazon_asin) found.add(row.amazon_asin.toUpperCase());
      if (row.supplier_product_id) found.add(row.supplier_product_id.toUpperCase());
    }
  }
  return found;
}

export type Source = "paste" | "csv" | "extension";
export interface Draft extends CheckedRow { key: string; source: Source; inboxId?: string }

/** Checks new rows against each other, the queue, this list and the seller's listings. */
export async function checkDrafts(rows: (BulkRow & { inboxId?: string })[], source: Source, current: Draft[], queued: Set<string>): Promise<Draft[]> {
  const first = checkRows(rows, { queued, listed: new Set() });
  const ids = [...new Set(first.filter((r) => r.state !== "bad").map((r) => r.supplierItemId!))];
  const listed = await findListed(ids);
  const here = new Set(current.filter((d) => d.state !== "bad").map((d) => productKey(d.supplier, d.supplierItemId)));
  return first.map((row, i) => {
    const draft: Draft = { ...row, key: crypto.randomUUID(), source, inboxId: rows[i].inboxId };
    if (draft.state === "bad") return draft;
    if (here.has(productKey(draft.supplier, draft.supplierItemId))) return { ...draft, state: "bad", reason: "Repeated. The same product is already in this list." };
    if (listed.has(draft.supplierItemId!)) return { ...draft, state: "bad", reason: "You already have this product in your listings." };
    return draft;
  });
}
