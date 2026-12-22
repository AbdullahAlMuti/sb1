import { format } from "date-fns";

/** Pure helpers behind the Listings page. */

export interface ListingRow {
  id: string;
  title: string | null;
  sku: string | null;
  status: string | null;
  ebay_item_id: string | null;
  ebay_price: number | null;
  amazon_price: number | null;
  amazon_asin: string | null;
  amazon_url: string | null;
  created_at: string;
  updated_at: string | null;
  has_variations: boolean | null;
  variation_count: number | null;
  price_low: number | null;
  price_high: number | null;
  amazon_stock_quantity: number | null;
}

export const STATUSES = [
  { value: "draft", label: "Draft", tab: "Drafts" },
  { value: "active", label: "Active", tab: "Active" },
  { value: "paused", label: "Paused", tab: "Paused" },
  { value: "out_of_stock", label: "Out of stock", tab: "Out of stock" },
] as const;

export const statusLabel = (status: string | null) =>
  STATUSES.find((s) => s.value === status?.toLowerCase())?.label ?? (status || "Unknown");

/** Every word has to appear in the title, SKU, ASIN or eBay item number. One filter per word. */
export function searchFilters(query: string): string[] {
  return query.trim().split(/\s+/).filter(Boolean).slice(0, 8).map((word) => {
    // Escaped twice: once for LIKE wildcards, once for the quoted value in the request.
    const like = word.replace(/[\\%_]/g, "\\$&").replace(/["\\]/g, "\\$&");
    return ["title", "sku", "amazon_asin", "ebay_item_id"].map((column) => `${column}.ilike."%${like}%"`).join(",");
  });
}

/** Left out when either price is missing, so an unknown cost never looks like full profit. */
export function marginOf(ebay: number | null, supplier: number | null): number | null {
  return ebay && supplier ? Math.round((ebay - supplier) * 100) / 100 : null;
}

/** Only real web addresses become links. */
export function supplierOf(url: string | null): { name: string; url: string } | null {
  let host: string;
  try {
    const parsed = new URL(url ?? "");
    if (!/^https?:$/.test(parsed.protocol)) return null;
    host = parsed.hostname;
  } catch {
    return null;
  }
  const name = /(^|\.)amazon\./.test(host) ? "Amazon" : /(^|\.)walmart\./.test(host) ? "Walmart" : /(^|\.)aliexpress\./.test(host) ? "AliExpress" : "Supplier";
  return { name, url: url! };
}

/** Where to look for the listing on eBay. An item number is certain; a SKU is a search. */
export function ebayLinks(listing: Pick<ListingRow, "ebay_item_id" | "sku">): { label: string; url: string }[] {
  if (listing.ebay_item_id) return [{ label: "View on eBay", url: `https://www.ebay.com/itm/${encodeURIComponent(listing.ebay_item_id)}` }];
  const links = [{ label: "Open eBay drafts", url: "https://www.ebay.com/sh/lst/drafts" }];
  if (listing.sku) links.unshift({ label: "Find in active listings", url: `https://www.ebay.com/sh/lst/active?sku=${encodeURIComponent(listing.sku)}&source=filterbar&action=search` });
  return links;
}

/** Small versions first: the full-size photo is many times larger than a thumbnail needs. */
export function thumbUrls(image: string | null | undefined, asin: string | null): string[] {
  const urls: string[] = [];
  if (image) {
    const amazon = /^(https:\/\/[^/]*amazon\.com\/images\/I\/[^./]+)\.(?:[^/]*\.)?(jpe?g|png|webp)$/i.exec(image);
    if (amazon) urls.push(`${amazon[1]}._AC_SL120_.${amazon[2]}`);
    else if (/^https:\/\/i5\.walmartimages\.com\//.test(image)) urls.push(`${image.split("?")[0]}?odnHeight=120&odnWidth=120&odnBg=FFFFFF`);
    if (/^(https?:|data:image\/)/.test(image)) urls.push(image);
  }
  if (asin && /^[A-Z0-9]{10}$/i.test(asin)) urls.push(`https://m.media-amazon.com/images/P/${asin}.01._SL120_.jpg`);
  return urls;
}

/** eBay variation SKUs are saved encoded; anything that doesn't decode to plain text is shown as it is. */
export function variationSku(encoded: string | null | undefined, fallback: string): string {
  if (!encoded || !/^[A-Za-z0-9+/]+=*$/.test(encoded)) return fallback;
  try {
    const text = atob(encoded);
    return /^[\x20-\x7e]+$/.test(text) ? text : fallback;
  } catch {
    return fallback;
  }
}

function cell(value: string | number | null): string {
  if (value === null) return "";
  if (typeof value === "number") return value.toFixed(2);
  // A leading = + - or @ would run as a formula in a spreadsheet.
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(rows: ListingRow[]): string {
  const head = ["Title", "SKU", "Status", "eBay price", "Supplier price", "Margin before eBay fees", "Supplier", "Supplier link", "ASIN", "eBay item number", "Added"];
  const lines = rows.map((r) => {
    const supplier = supplierOf(r.amazon_url);
    return [
      r.title, r.sku, statusLabel(r.status), r.ebay_price, r.amazon_price, marginOf(r.ebay_price, r.amazon_price),
      supplier?.name ?? null, supplier?.url ?? null, r.amazon_asin, r.ebay_item_id, format(new Date(r.created_at), "yyyy-MM-dd"),
    ].map(cell).join(",");
  });
  return [head.map(cell).join(","), ...lines].join("\r\n");
}
