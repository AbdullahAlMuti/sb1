import { format } from "date-fns";
import type { EbayOrder } from "./types";

/** Net earnings are hidden for now. Set to true to bring back the metric, column and actions. */
export const SHOW_NET_EARNINGS: boolean = false;

/** eBay's report ends with a "record(s) downloaded" line that was once saved as if it were an order. */
export function isRealOrder(order: { ebay_order_id: string }) {
  return /^\d[\d-]{5,}/.test(order.ebay_order_id);
}

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function formatCurrency(value: number, currency = "USD") {
  if (currency === "USD") return money.format(value);
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value);
  } catch {
    return money.format(value);
  }
}

export function formatDay(value: string | null | undefined, pattern = "MMM d, yyyy") {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : format(d, pattern);
}

const STATUS_LABELS: Record<string, string> = {
  paid: "Paid",
  "vat paid": "VAT paid",
  pending: "Pending",
  processing: "Processing",
  shipped: "Shipped",
  completed: "Completed",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export function isKnownStatus(status: string) {
  return status.trim().toLowerCase() in STATUS_LABELS;
}

/** A few synced rows carry raw eBay tax text ("CODE:PAID", ...) as their status. */
export function statusLabel(status: string | null | undefined) {
  const s = (status || "").trim().toLowerCase();
  return STATUS_LABELS[s] ?? (/\bpaid\b/.test(s) ? "Paid" : "Other");
}

export function ebayOrderUrl(order: Pick<EbayOrder, "ebay_order_id" | "sales_record_number">) {
  return `https://www.ebay.com/mesh/ord/details?mode=SH&srn=${order.sales_record_number || ""}&orderid=${encodeURIComponent(order.ebay_order_id)}&source=Orders&ru=https%3A%2F%2Fwww.ebay.com%2Fsh%2Ford`;
}

/** eBay's own short sales record number, e.g. #1102. Falls back to the long order ID. */
export function orderNumber(order: Pick<EbayOrder, "ebay_order_id" | "sales_record_number">) {
  return order.sales_record_number ? `#${order.sales_record_number}` : order.ebay_order_id;
}

export function orderTitle(order: EbayOrder) {
  const lineTitle = Array.isArray(order.line_items) ? order.line_items[0]?.title : null;
  return order.item_title || lineTitle || `Order ${order.ebay_order_id}`;
}

export function shipLocation(order: EbayOrder) {
  const ship = order.shipping_address || {};
  const place = [ship.city, ship.state].filter((v: unknown) => typeof v === "string" && v).join(", ");
  return place || (typeof ship.country === "string" ? ship.country : "");
}

const maskWords = (value: string | null | undefined) =>
  value ? value.trim().split(/\s+/).map((w) => `${w.charAt(0).toUpperCase()}••••`).join(" ") : null;

/** Copy of an order that is safe to show on a recording. */
export function maskBuyer(order: EbayOrder): EbayOrder {
  const ship = order.shipping_address;
  return {
    ...order,
    buyer_name: maskWords(order.buyer_name),
    buyer_username: order.buyer_username ? "••••••" : null,
    buyer_email: null,
    shipping_address: ship
      ? { name: maskWords(ship.name), state: ship.state, country: ship.country }
      : ship,
  };
}
