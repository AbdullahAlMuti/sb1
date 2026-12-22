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

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** ISO date from an ISO string or eBay's report formats (Jan-25-26, 25-Jan-26), or null. */
export function parseOrderDate(value: unknown): string | null {
  if (!value) return null;
  const text = String(value);
  const standard = new Date(text);
  if (!isNaN(standard.getTime())) return standard.toISOString();
  const parts = text.trim().toLowerCase().replace(/,/g, "").split(/[- /]+/);
  const first = MONTHS.indexOf(parts[0]);
  const second = MONTHS.indexOf(parts[1]);
  if (parts.length < 3 || (first < 0 && second < 0)) return null;
  const month = first >= 0 ? first : second;
  const day = parseInt(parts[first >= 0 ? 1 : 0], 10);
  let year = parseInt(parts[2], 10);
  if (isNaN(day) || isNaN(year)) return null;
  if (year < 100) year += 2000;
  return new Date(Date.UTC(year, month, day)).toISOString();
}

export function parseOrderNumber(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const num = typeof value === "number" ? value : parseFloat(String(value).replace(/[^0-9.-]/g, ""));
  return isNaN(num) ? null : num;
}

const TEXT_FIELDS = [
  "sales_record_number", "buyer_name", "buyer_username", "buyer_email", "currency", "shipping_address",
  "line_items", "item_number", "item_title", "custom_label", "sold_via", "discount_info", "buyer_zip",
  "item_image_url", "transaction_id",
];
const NUMBER_FIELDS = ["total_amount", "subtotal", "quantity", "shipping_cost", "ad_fee", "add_fee", "net_profit"];
const DATE_FIELDS = ["date_paid", "ship_by_date", "delivery_date"];

/** Columns to read before comparing an incoming order with the stored one. */
export const ORDER_COLUMNS = [
  "id", "ebay_order_id", "order_date", "order_status", "shipped_at", "tracking_number",
  ...TEXT_FIELDS, ...NUMBER_FIELDS, ...DATE_FIELDS,
].join(", ");

type Row = Record<string, any>;

/** Only what the payload really contains, so a sync never blanks stored values. */
export function providedFields(order: Row, storedStatus?: string | null): Row {
  const out: Row = {};
  for (const key of TEXT_FIELDS) if (order[key] !== undefined && order[key] !== null && order[key] !== "") out[key] = order[key];
  for (const key of NUMBER_FIELDS) {
    const n = parseOrderNumber(order[key]);
    if (n !== null) out[key] = n;
  }
  for (const key of DATE_FIELDS) {
    const d = parseOrderDate(order[key]);
    if (d) out[key] = d;
  }
  const orderDate = parseOrderDate(order.order_date) || parseOrderDate(order.date_sold);
  if (orderDate) out.order_date = orderDate;
  const shippedAt = parseOrderDate(order.shipped_on_date);
  if (shippedAt) out.shipped_at = shippedAt;
  if (order.tracking_number) out.tracking_number = String(order.tracking_number).slice(0, 200);
  const status = resolveOrderStatus(order.order_status, parseOrderNumber(order.total_amount), storedStatus);
  if (status) out.order_status = status;
  return out;
}

export function newOrderRow(order: Row, userId: string, now: string): Row {
  const provided = providedFields(order);
  // Every row carries the same columns: a bulk insert would otherwise fill the gaps with nulls.
  const blank = Object.fromEntries([...TEXT_FIELDS, ...NUMBER_FIELDS, ...DATE_FIELDS].map((k) => [k, null]));
  return {
    ...blank,
    shipped_at: null,
    tracking_number: null,
    currency: "USD",
    order_status: "paid",
    order_date: now,
    ...provided,
    quantity: provided.quantity || 1,
    user_id: userId,
    ebay_order_id: order.ebay_order_id,
    platform: order.platform || "eBay",
    date_sold: parseOrderDate(order.date_sold),
    synced_at: now,
    deleted_at: null,
  };
}

// jsonb does not keep key order, so objects are compared with sorted keys.
function stable(value: any): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stable(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

function same(key: string, stored: any, next: any): boolean {
  if (stored === null || stored === undefined) return false;
  if (key === "order_date" || key === "shipped_at" || DATE_FIELDS.includes(key)) {
    return new Date(stored).getTime() === new Date(next).getTime();
  }
  if (NUMBER_FIELDS.includes(key)) return Number(stored) === Number(next);
  if (typeof next === "object") return stable(stored) === stable(next);
  return String(stored) === String(next);
}

/** The fields that differ from the stored row; empty when there is nothing to write. */
export function changedFields(stored: Row, order: Row): Row {
  return Object.fromEntries(
    Object.entries(providedFields(order, stored.order_status)).filter(([key, value]) => !same(key, stored[key], value)),
  );
}

/** Splits incoming orders into new rows, changes to stored rows, and orders that need no write. */
export function planSave(orders: Row[], stored: Map<string, Row[]>, userId: string, now: string) {
  const fresh: Row[] = [];
  const changed: Row[] = [];
  let unchanged = 0;
  for (const order of orders) {
    const row = pickExistingOrder((stored.get(order.ebay_order_id) ?? []) as ExistingOrder[], order.sales_record_number);
    if (!row) {
      fresh.push(newOrderRow(order, userId, now));
      continue;
    }
    const changes = changedFields(row, order);
    if (Object.keys(changes).length > 0) changed.push({ ...changes, id: row.id });
    else unchanged++;
  }
  return { fresh, changed, unchanged };
}

export const RUN_ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/** The columns to store for a schedule chosen in the extension, or null if it is not valid. */
export function scheduleRow(input: unknown, now: string): Row | null {
  const { mode, everyHours, times } = (input ?? {}) as Row;
  if (mode === "off") return { is_sync_enabled: false, updated_at: now };
  const on = { is_sync_enabled: true, schedule_mode: mode, schedule_saved_at: now, updated_at: now };
  if (mode === "interval") {
    return [1, 2, 3, 4, 6, 8, 12, 24].includes(everyHours) ? { ...on, sync_every_hours: everyHours } : null;
  }
  if (mode !== "times" || !Array.isArray(times)) return null;
  const list = [...new Set(times)].sort();
  const valid = list.length >= 1 && list.length <= 12 &&
    list.every((t) => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t));
  return valid ? { ...on, sync_times: list } : null;
}

export function cleanErrorCode(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  return /^[a-z_]{1,40}$/.test(String(value)) ? String(value) : "unknown";
}

/** Counts only: nothing about buyers or orders reaches the logs. */
export function cleanSyncResult(value: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const key of ["total", "added", "updated", "unchanged", "ms"]) {
    const n = Number((value as Row | null)?.[key]);
    if (Number.isFinite(n) && n >= 0) out[key] = Math.round(n);
  }
  return out;
}
