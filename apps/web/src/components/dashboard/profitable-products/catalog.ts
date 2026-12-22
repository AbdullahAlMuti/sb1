import { supabase } from "@repo/api-client/supabase/client";

export interface CatalogItem {
  id: string;
  title: string;
  description: string | null;
  image_url: string | null;
  images?: string[];
  price: number;
  shipping_cost: number;
  /** Profit typed in by an admin. Used only when user_cost is unknown. */
  profit: number;
  stock: number;
  sku: string | null;
  country: string;
  category: string | null;
  created_at: string;
  is_must_sell: boolean;
  user_cost?: number | null;
  ship_from?: string | null;
  handling_days?: number | null;
  delivery_min_days?: number | null;
  delivery_max_days?: number | null;
  return_days?: number | null;
}

const PRODUCT_COLUMNS =
  "id,title,description,image_url,price,shipping_cost,profit,stock,sku,country,category,created_at,is_must_sell";
const CATALOG_COLUMNS =
  PRODUCT_COLUMNS + ",images,user_cost,ship_from,handling_days,delivery_min_days,delivery_max_days,return_days";

const TABLE_COLUMNS =
  "id, title, description, image_url, price, shipping_cost, profit, stock, sales_count, total_sold, sku, tags, discount, country, category, ebay_url, position, created_at, is_must_sell";

/** PostgREST / Postgres codes for "that view does not exist". */
const MISSING_VIEW = new Set(["PGRST205", "42P01"]);
/** Remembered so only the first load pays for the extra request. */
let viewMissing = false;

/**
 * Products users may see. Reads the catalog view; falls back to the table so
 * the page keeps working if it is deployed before the view's migration runs.
 */
export async function fetchCatalog<T = CatalogItem>(options: { mustSell?: boolean } = {}): Promise<T[]> {
  const db = supabase as any;
  const run = (query: any) => {
    const scoped = options.mustSell ? query.eq("is_must_sell", true) : query;
    return scoped.order("position", { ascending: true }).order("created_at", { ascending: false }).limit(500);
  };

  if (!viewMissing) {
    const { data, error } = await run(db.from("profitable_products_catalog").select(options.mustSell ? "*" : CATALOG_COLUMNS));
    if (!error) return (data ?? []) as T[];
    if (!MISSING_VIEW.has(error.code)) throw error;
    viewMissing = true;
  }
  const { data, error } = await run(
    db.from("profitable_products").select(options.mustSell ? TABLE_COLUMNS : PRODUCT_COLUMNS).eq("is_active", true).in("status", ["active", "clearance"]),
  );
  if (error) throw error;
  const rows: { id: string; image_url: string | null }[] = data ?? [];
  const photos = rows.length ? await fetchPhotos() : new Map<string, string[]>();
  return rows.map((row) => ({ ...row, images: photos.get(row.id) ?? [] })) as T[];
}

/**
 * Extra photos per product. Its own request: the two tables have no foreign
 * key, so they can't be joined. A failure here only hides the extra photos.
 */
async function fetchPhotos(): Promise<Map<string, string[]>> {
  const photos = new Map<string, string[]>();
  const { data } = await (supabase as any)
    .from("profitable_product_images")
    .select("product_id, image_url, position")
    .order("position", { ascending: true })
    .limit(1000);
  for (const { product_id, image_url } of data ?? []) {
    photos.set(product_id, [...(photos.get(product_id) ?? []), image_url]);
  }
  return photos;
}
