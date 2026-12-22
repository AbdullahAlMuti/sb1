export const EVERY_HOURS = [1, 2, 3, 4, 6, 8, 12, 24];
export const MAX_TIMES = 12;

export type SyncMode = "off" | "interval" | "times";

export interface OrderSyncSettings {
  is_sync_enabled?: boolean | null;
  schedule_mode?: string | null;
  sync_every_hours?: number | null;
  sync_times?: string[] | null;
  last_success_at?: string | null;
  last_error_code?: string | null;
}

/** Automatic sync is off until the seller has saved a schedule. */
export function syncMode(row: OrderSyncSettings | null): SyncMode {
  if (!row || row.is_sync_enabled === false) return "off";
  return row.schedule_mode === "interval" || row.schedule_mode === "times" ? row.schedule_mode : "off";
}

const MESSAGES: Record<string, string> = {
  ebay_signed_out: "You were signed out of eBay. Sign in to eBay in this browser, then press Sync now.",
  ebay_refused: "eBay refused the orders report. Open Seller Hub Orders once, then press Sync now.",
  signed_out: "The extension was signed out of SellerSuit. Keep this page open for a moment, then press Sync now.",
  not_allowed: "Your plan does not include order sync.",
  server: "Some orders could not be saved. SellerSuit will try again.",
};

export const syncErrorText = (code: string) =>
  MESSAGES[code] || "The last sync did not finish. SellerSuit will try again.";
