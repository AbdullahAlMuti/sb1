// Pure rules for writing synced eBay orders. Kept free of Deno/Supabase so they can be tested.

export interface ExistingOrder {
  id: string;
  sales_record_number: string | number | null;
  order_status?: string | null;
}

/** eBay's report ends with a "record(s) downloaded" line that must not become an order. */
export function isEbayOrderId(value: unknown): value is string {
  return typeof value === "string" && /^\d[\d-]{5,}/.test(value.trim());
}

/**
 * The stored row for an incoming order, out of the rows that share its eBay order ID.
 * Sales record numbers restart over time, so they may only choose between those rows,
 * never match on their own: that is how new orders used to overwrite old ones.
 */
export function pickExistingOrder<T extends ExistingOrder>(
  sameOrderId: T[],
  salesRecordNumber: string | number | null | undefined,
): T | null {
  const srn = salesRecordNumber === null || salesRecordNumber === undefined ? "" : String(salesRecordNumber).trim();
  return (srn && sameOrderId.find((r) => String(r.sales_record_number ?? "") === srn)) || sameOrderId[0] || null;
}

const PAST_PAID = new Set(["shipped", "completed", "cancelled", "refunded"]);

/** Status to store, or undefined to leave it alone. A plain "paid" never undoes later progress. */
export function resolveOrderStatus(
  incoming: string | null | undefined,
  totalAmount: number | null,
  stored?: string | null,
): string | undefined {
  if (totalAmount === 0) return "cancelled";
  const next = (incoming || "").trim().toLowerCase();
  if (!next) return undefined;
  if ((next === "paid" || next === "pending") && PAST_PAID.has((stored || "").trim().toLowerCase())) return undefined;
  return next;
}
