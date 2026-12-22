import { useEffect, useRef } from "react";
import { keepPreviousData, queryOptions, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@repo/api-client/supabase/client";
import { useRealtimeSync } from "@repo/api-client/hooks/useRealtimeSync";
import { searchFilters, STATUSES, type ListingRow } from "./listings-data";

/** Only what a row shows. The saved product data is left out: it can be over 500 KB for one listing. */
const COLUMNS = "id,title,sku,status,ebay_item_id,ebay_price,amazon_price,amazon_asin,amazon_url,created_at,updated_at,has_variations,variation_count,price_low,price_high,amazon_stock_quantity";
const FRESH_FOR = 60_000;
const common = { staleTime: FRESH_FOR, retry: 1 };

export type SortKey = "created_at" | "title" | "ebay_price" | "amazon_price";
export interface ListingFilters {
  status: string;
  search: string;
  from?: Date;
  to?: Date;
  sort: SortKey;
  ascending: boolean;
}
export interface ListingQuery extends ListingFilters { page: number; size: number }
export const FIRST_VIEW: ListingQuery = { status: "all", search: "", sort: "created_at", ascending: false, page: 1, size: 25 };

export interface Variation {
  id: string;
  sku: string | null;
  ebay_sku_encoded: string | null;
  final_price: number | null;
  raw_supplier_price: number | null;
  stock_quantity: number | null;
  attributes: Record<string, { productName?: string } | null> | null;
  variant_asin: string | null;
  image_url: string | null;
}

function select(userId: string, f: ListingFilters, count?: "exact") {
  let q = supabase.from("listings").select(COLUMNS, { count }).eq("user_id", userId);
  if (f.status !== "all") q = q.eq("status", f.status);
  if (f.from) q = q.gte("created_at", f.from.toISOString());
  if (f.to) q = q.lte("created_at", f.to.toISOString());
  for (const words of searchFilters(f.search)) q = q.or(words);
  // The id settles ties, so a listing can't show up on two pages or on none.
  return q.order(f.sort, { ascending: f.ascending, nullsFirst: false }).order("id", { ascending: f.ascending });
}

const pageQuery = (userId: string, f: ListingQuery) => queryOptions({
  ...common,
  queryKey: ["listings", userId, "page", f.status, f.search, f.from?.getTime(), f.to?.getTime(), f.sort, f.ascending, f.page, f.size],
  queryFn: async () => {
    const start = (f.page - 1) * f.size;
    const { data, error, count } = await select(userId, f, "exact").range(start, start + f.size - 1);
    // The page no longer exists, for example after its last listings were deleted.
    if (error?.code === "PGRST103") return { rows: [] as ListingRow[], total: 0, gone: true };
    if (error) throw error;
    return { rows: (data ?? []) as unknown as ListingRow[], total: count ?? 0, gone: false };
  },
});

const countsQuery = (userId: string) => queryOptions({
  ...common,
  queryKey: ["listings", userId, "counts"],
  queryFn: async (): Promise<Record<string, number>> => {
    const names = ["all", ...STATUSES.map((s) => s.value)];
    const counts = await Promise.all(names.map(async (name) => {
      const q = supabase.from("listings").select("id", { count: "exact", head: true }).eq("user_id", userId);
      const { count, error } = await (name === "all" ? q : q.eq("status", name));
      if (error || count === null) throw error ?? new Error("Listings couldn't be counted");
      return [name, count] as const;
    }));
    return Object.fromEntries(counts);
  },
});

interface ImageRow { id: string; main: string | null; url: string | null; image: string | null; first: string | null }
// Typed as plain text: the generated types can't follow paths into saved JSON.
const IMAGE_COLUMNS: string = "id,main:amazon_data->>mainImage,url:amazon_data->>imageUrl,image:amazon_data->>image,first:amazon_data->allImages->>0";

/** Loaded after the rows, so a heavy picture never holds up the table. */
const imagesQuery = (ids: string[]) => queryOptions({
  queryKey: ["listing-images", ids],
  staleTime: Infinity,
  retry: 1,
  enabled: ids.length > 0,
  queryFn: async (): Promise<Record<string, string | null>> => {
    const { data, error } = await supabase
      .from("listings")
      .select(IMAGE_COLUMNS)
      .in("id", ids);
    if (error) throw error;
    return Object.fromEntries(((data ?? []) as unknown as ImageRow[]).map((r) => [r.id, r.main || r.url || r.image || r.first || null]));
  },
});

/** Starts loading before the page itself is on screen. Failures are left for the page to report. */
export function prefetchListings(client: QueryClient, userId: string) {
  void client.prefetchQuery(countsQuery(userId));
  void client.prefetchQuery(pageQuery(userId, FIRST_VIEW));
}

export function useListingsPage(userId: string, query: ListingQuery, onChange: (payload: unknown) => void) {
  const client = useQueryClient();
  const list = useQuery({ ...pageQuery(userId, query), placeholderData: keepPreviousData });
  const counts = useQuery(countsQuery(userId));
  const rows = list.data?.rows ?? [];
  const images = useQuery({ ...imagesQuery(rows.map((r) => r.id)), placeholderData: keepPreviousData });
  const total = list.data?.total ?? 0;

  const hasNext = !list.isPlaceholderData && query.page * query.size < total;
  useEffect(() => {
    if (hasNext) void client.prefetchQuery(pageQuery(userId, { ...query, page: query.page + 1 }));
  }, [client, userId, query, hasNext]);

  const refresh = () => client.invalidateQueries({ queryKey: ["listings", userId] });

  // A bulk upload changes many listings at once: wait for a pause, then refresh once.
  const latest = useRef({ onChange, refresh });
  useEffect(() => { latest.current = { onChange, refresh }; });
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useRealtimeSync([{
    table: "listings", event: "*", filter: `user_id=eq.${userId}`,
    callback: (payload) => {
      latest.current.onChange(payload);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void latest.current.refresh(), 1000);
    },
  }], [userId]);

  return {
    rows, total, counts: counts.data, images: images.data, imagesReady: !images.isPending || images.isError,
    gone: !!list.data?.gone, loading: list.isPending, changing: list.isPlaceholderData, refreshing: list.isFetching,
    failed: list.isError && !list.data, stale: list.isError && !!list.data, refresh,
  };
}

export function useVariations(listingId: string, enabled: boolean) {
  return useQuery({
    ...common,
    queryKey: ["listing-variations", listingId],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("listing_variations")
        .select("id,sku,ebay_sku_encoded,final_price,raw_supplier_price,stock_quantity,attributes,variant_asin,image_url")
        .eq("listing_id", listingId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as Variation[];
    },
  });
}

/** Every listing that matches, not only the page on screen. */
export async function fetchAllListings(userId: string, filters: ListingFilters): Promise<ListingRow[]> {
  const all: ListingRow[] = [];
  for (;;) {
    const { data, error } = await select(userId, filters).range(all.length, all.length + 999);
    if (error && error.code !== "PGRST103") throw error;
    all.push(...((data ?? []) as unknown as ListingRow[]));
    if (!data || data.length < 1000) return all;
  }
}

/** Returns how many were really removed. */
export async function deleteListings(userId: string, ids: string[]): Promise<number> {
  let removed = 0;
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase.from("listings").delete().eq("user_id", userId).in("id", ids.slice(i, i + 100)).select("id");
    if (error) throw Object.assign(new Error(error.message), { code: error.code, removed });
    removed += data?.length ?? 0;
  }
  return removed;
}
