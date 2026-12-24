import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@repo/api-client/supabase/client";
import type { BulkItem } from "../bulk-lister/bulk-data";
import { useBulkExtension, useBulkQueue } from "../bulk-lister/useBulkLister";
import { buttonOf, canTick, clickLine, deviceOf, noticeOf, readAgain, sorryOf, type ListAnswer, type MustSellProduct, type Slept } from "./must-sell-data";

class NoAccess extends Error {}

async function loadProducts(): Promise<MustSellProduct[]> {
  const { data, error } = await supabase.functions.invoke<{ products: MustSellProduct[] }>("must-sell");
  if (error) throw error.context?.status === 403 ? new NoAccess() : error;
  return data!.products;
}

/** The page's products, the seller's queue and what the buttons do. */
export function useMustSell(userId: string) {
  const products = useQuery({
    queryKey: ["must-sell", userId],
    queryFn: loadProducts,
    refetchInterval: 5 * 60_000,
    refetchOnWindowFocus: "always",
    retry: (failures, error) => !(error instanceof NoAccess) && failures < 1,
  });
  const queue = useBulkQueue(userId);
  const { extension, worker, wake } = useBulkExtension(userId, queue.queue?.state === "running");
  const device = deviceOf(extension, navigator);

  /** Clicked, and the server has not answered yet. */
  const [sending, setSending] = useState<ReadonlySet<string>>(new Set());
  const [slept, setSlept] = useState<Slept | null>(null);
  const [rulesFor, setRulesFor] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  const known = useRef<Slept>({ worker, seenAt: null });
  known.current = { worker, seenAt: queue.queue?.seen_at ?? null };
  /** The seller went to another page. The clicks still go out, but nobody hears the extension's answer. */
  const left = useRef(false);
  useEffect(() => {
    left.current = false;
    return () => { left.current = true; };
  }, []);

  const release = (ids: string[]) => {
    setSending((all) => new Set([...all].filter((id) => !ids.includes(id))));
    if (!ids.length) setBusy(false);
  };

  const steps = {
    list: async (ids: string[], acceptRules: boolean) => {
      const { data, error } = await supabase.rpc("must_sell_list", { p_ids: ids, p_accept_rules: acceptRules });
      if (error) throw error;
      return data as unknown as ListAnswer;
    },
    wake: async () => {
      const started = await wake(() => left.current);
      setSlept(started ? null : known.current);
    },
    askRules: (ids: string[]) => setRulesFor((all) => [...(all ?? []), ...ids]),
    refresh: queue.refresh,
    done: async (ids: string[], { added, unavailable }: ListAnswer, read: Awaited<ReturnType<typeof readAgain>>) => {
      if (added >= ids.length) return;
      const list = await products.refetch();
      const gone = unavailable.length;
      if (gone) toast.info(ids.length === 1 ? "This product is out of stock or no longer on Must Sell." : `${gone} of ${ids.length} products are out of stock or no longer on Must Sell.`);
      // Mostly the card now shows why. A link that the seller pasted in the Bulk Lister does not show here.
      const items = read.data?.items ?? [];
      const silent = !read.isError && list.data?.some((p) => ids.includes(p.id) && !unavailable.includes(p.id) && canTick(buttonOf(p, items, "ready")));
      if (silent) toast.info("You already have this product in your Bulk Lister. Look there to see how it went.");
    },
    failed: (error: unknown) => {
      console.error("Must Sell", error);
      toast.error(sorryOf(error));
    },
    release,
  };
  // The line lives as long as the page, and uses the newest steps.
  const latest = useRef(steps);
  latest.current = steps;
  const line = useMemo(() => clickLine({
    list: (...a) => latest.current.list(...a),
    wake: () => latest.current.wake(),
    askRules: (ids) => latest.current.askRules(ids),
    refresh: (options) => latest.current.refresh(options),
    done: (...a) => latest.current.done(...a),
    failed: (error) => latest.current.failed(error),
    release: (ids) => latest.current.release(ids),
  }), []);

  /** No products: go on with what waits. */
  const list = (ids: string[], acceptRules = false) => {
    if (ids.length) setSending((all) => new Set([...all, ...ids]));
    else setBusy(true);
    void line.click(ids, acceptRules);
  };

  const running = queue.queue?.state === "running";
  /** The seller looked on eBay. True when the answer was saved. */
  const resolve = async (item: BulkItem, onEbay: boolean) => {
    setBusy(true);
    const { error } = await supabase.rpc("bulk_resolve", { p_id: item.id, p_on_ebay: onEbay });
    if (error) {
      console.error("Must Sell", error);
      toast.error("Your answer couldn’t be saved. Try again.");
    }
    await readAgain(queue.refresh);
    setBusy(false);
    // A paused run stays paused: the message at the top says why.
    if (!error && !onEbay && device === "ready" && !running && queue.queue?.state !== "paused") list([]);
    return !error;
  };

  return {
    products: products.data ?? [],
    items: queue.items,
    device,
    running,
    sending,
    busy,
    notice: noticeOf(queue.queue, queue.items, worker, slept),
    pauseCode: queue.queue?.state === "paused" ? queue.queue.pause_code : null,
    loading: products.isLoading || queue.loading,
    /** Without the queue a button could offer something that is already saved. */
    failed: !products.data || !queue.loaded,
    stale: products.isError || queue.failed,
    noAccess: products.error instanceof NoAccess,
    refresh: () => void Promise.all([products.refetch(), queue.refresh()]),
    list,
    resolve,
    rulesFor,
    closeRules: () => setRulesFor(null),
  };
}
