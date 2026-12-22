import { format, formatDistanceToNow } from "date-fns";
import { supabase } from "@repo/api-client/supabase/client";
import { syncMode, type SyncMode } from "@/lib/order-sync";

export interface OrdersStart {
  latestOrder: Date | null;
  lastSync: Date | null;
  /** Null when the sync settings couldn't be read. */
  sync: { mode: SyncMode; errorCode: string | null } | null;
}

/** What a page needs before it can pick a period: the newest order and the state of syncing. */
export async function loadOrdersStart(userId: string): Promise<OrdersStart> {
  const newest = async (column: "order_date" | "synced_at") => {
    const { data, error } = await (supabase as any)
      .from("ebay_orders")
      .select(column)
      .eq("user_id", userId)
      .is("deleted_at", null)
      .not(column, "is", null)
      .order(column, { ascending: false })
      .limit(1);
    if (error) throw error;
    return data?.[0]?.[column] ? new Date(data[0][column]) : null;
  };
  const [latestOrder, lastChange, settings] = await Promise.all([
    newest("order_date"),
    newest("synced_at"),
    (supabase as any).from("user_ebay_settings").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  // A sync that found nothing new writes no orders, so its own time counts too.
  const lastRun = settings.data?.last_success_at ? new Date(settings.data.last_success_at) : null;
  return {
    latestOrder,
    lastSync: lastRun && (!lastChange || lastRun > lastChange) ? lastRun : lastChange,
    sync: settings.error ? null : { mode: syncMode(settings.data), errorCode: settings.data?.last_error_code ?? null },
  };
}

export function syncedText(lastSync: Date) {
  return Date.now() - lastSync.getTime() < 86_400_000
    ? `Synced from eBay ${formatDistanceToNow(lastSync, { addSuffix: true })}`
    : `Last synced ${format(lastSync, "MMM d, yyyy")}`;
}
