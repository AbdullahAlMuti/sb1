import { resolveExtensionCors } from "../_shared/cors.ts";
import { resolveExtensionOrLegacyAuth, requireFeatureEntitlement, createServiceClient } from "../_shared/extension-session.ts";
import { isEbayOrderId, ORDER_COLUMNS, planSave, RUN_ID } from "../_shared/ebay-order-sync.ts";
import { checkRateLimit, getClientIp as getRateLimitIp, rateLimitResponse } from "../_shared/rate-limit.ts";

interface EbayOrderPayload {
  ebay_order_id: string;
  sales_record_number?: string;
  buyer_name?: string;
  buyer_username?: string;
  buyer_email?: string;
  order_date?: string;
  order_status?: string;
  total_amount?: number;
  subtotal?: number;
  currency?: string;
  shipping_address?: Record<string, unknown>;
  line_items?: Record<string, unknown>[];
  platform?: string;
  // New fields
  item_number?: string;
  item_title?: string;
  custom_label?: string;
  quantity?: number;
  sold_via?: string;
  discount_info?: string;
  ship_by_date?: string;
  date_sold?: string;
  date_paid?: string;
  buyer_zip?: string;
  item_image_url?: string;
  // Financial tracking fields
  shipping_cost?: number;
  ad_fee?: number;
  transaction_id?: string;
  add_fee?: number;

  // eBay dashboard value (from CSV/extension) - optional
  net_profit?: number;
  delivery_date?: string;
  shipped_on_date?: string;
  tracking_number?: string;
}

interface SyncRequest {
  orders: EbayOrderPayload[];
  /** The account the sync was started for; saving to any other one is refused. */
  expected_user_id?: string;
  /** The full sync these orders belong to. Without it: one order, or an older extension. */
  run_id?: string;
}

// -------------------------------------------------------------------------------------------------
// SYNC LOGGING HELPER
// -------------------------------------------------------------------------------------------------
async function logSyncEvent(
  supabase: any,
  userId: string | null,
  status: 'success' | 'warning' | 'error' | 'info',
  error_category: string | null,
  message: string,
  rawPayload: any = null,
  metadata: any = null
) {
  if (!userId) return; // Cannot log without a user

  try {
    // Sanitize payload preview (remove PII, limit length)
    let payloadPreview: any = null;
    if (rawPayload) {
      // Clone if it's an object to avoid mutating original
      let p = JSON.parse(JSON.stringify(rawPayload));
      
      // If array, limit to 2 items
      if (Array.isArray(p)) {
        p = p.slice(0, 2);
        p.forEach((item: any) => maskPII(item));
      } else if (typeof p === 'object') {
        maskPII(p);
      } else {
        // String or other
        p = String(p).substring(0, 500);
      }
      payloadPreview = p;
    }

    await supabase.from('ebay_sync_logs').insert({
      user_id: userId,
      status: status,
      error_category: error_category,
      payload_preview: payloadPreview,
      metadata: metadata ? { message, ...metadata } : { message }
    });
  } catch (err) {
    console.error("[sync-ebay-orders] Failed to write sync log:", err);
  }
}

function maskPII(obj: any) {
  if (!obj || typeof obj !== 'object') return;
  const sensitiveKeys = ['buyer_name', 'buyer_username', 'buyer_email', 'shipping_address', 'buyer_zip', 'phone', 'csrf', 'token', 'cookie', 'authorization', 'secret', 'password', 'jwt'];
  for (const key of Object.keys(obj)) {
    if (sensitiveKeys.includes(key.toLowerCase()) || key.toLowerCase().includes('token')) {
      obj[key] = '***MASKED***';
    } else if (typeof obj[key] === 'object') {
      maskPII(obj[key]);
    }
  }
}
// -------------------------------------------------------------------------------------------------

Deno.serve(async (req) => {
  const corsHeaders = resolveExtensionCors(req);
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log("[sync-ebay-orders] Request received");

    const supabase = createServiceClient();
    const ipLimit = await checkRateLimit(supabase, {
      bucket: "sync-ebay-orders:ip",
      key: getRateLimitIp(req),
      limit: 30,
      windowSeconds: 60,
    });
    if (!ipLimit.allowed) return rateLimitResponse(ipLimit, corsHeaders);
    
    // Authenticate using the shared dual-auth resolver
    let authContext;
    try {
      authContext = await resolveExtensionOrLegacyAuth(supabase, req);
    } catch {
      return new Response(
        JSON.stringify({ success: false, error: "Please sign in again." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const userId = authContext.userId;

    console.log(`[sync-ebay-orders] Authenticated user: ${userId} (Mode: ${authContext.authMode})`);
    await logSyncEvent(supabase, userId, 'info', null, 'sync_received', null, { authMode: authContext.authMode });

    const userLimit = await checkRateLimit(supabase, {
      bucket: "sync-ebay-orders:user",
      key: userId,
      limit: 60,
      windowSeconds: 60,
    });
    if (!userLimit.allowed) return rateLimitResponse(userLimit, corsHeaders);

    // Verify feature entitlement
    const hasAccess = await requireFeatureEntitlement(supabase, userId, authContext.workspaceId, "ebay_order_sync");
    if (!hasAccess) {
      console.warn(`[sync-ebay-orders] User ${userId} missing ebay_order_sync entitlement`);
      return new Response(
        JSON.stringify({ success: false, error: "Feature not entitled or subscription inactive" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Parse request body
    let body: SyncRequest;
    try {
      body = await req.json();
    } catch (e: any) {
      console.error("[sync-ebay-orders] Payload parse failed:", e.message);
      await logSyncEvent(supabase, userId, 'error', 'backend_sync', 'payload_parse_failed', null, { error: 'invalid_json_body' });
      return new Response(
        JSON.stringify({ success: false, error: "Invalid JSON body" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    
    const { orders } = body;

    if (body.expected_user_id && body.expected_user_id !== userId) {
      return new Response(
        JSON.stringify({ success: false, error: "The signed-in account changed" }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (body.run_id !== undefined && !RUN_ID.test(String(body.run_id))) {
      return new Response(
        JSON.stringify({ success: false, error: "Invalid run_id" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!Array.isArray(orders) || orders.length > 500) {
      console.error("[sync-ebay-orders] Invalid payload: orders array required (max 500)");
      await logSyncEvent(supabase, userId, 'error', 'backend_sync', 'validation_failed', null, { reason: 'orders array required (max 500)' });
      return new Response(
        JSON.stringify({ success: false, error: "Invalid payload: orders array required (max 500)" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (orders.length === 0) {
      console.log("[sync-ebay-orders] No orders to sync");
      await logSyncEvent(supabase, userId, 'info', null, 'sync_completed', null, { message: 'No orders provided' });
      return new Response(
        JSON.stringify({ success: true, synced: 0, skipped: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(`[sync-ebay-orders] Processing ${orders.length} orders`);
    await logSyncEvent(supabase, userId, 'info', null, 'orders_upsert_started', null, { count: orders.length });

    let synced = 0;
    let updated = 0;
    let unchanged = 0;
    let skipped = 0;
    let failed = 0;
    const now = new Date().toISOString();

    // Last one wins if an order appears twice in the same request.
    const incoming = new Map<string, EbayOrderPayload>();
    for (const order of orders) {
      if (isEbayOrderId(order?.ebay_order_id)) incoming.set(order.ebay_order_id, order);
      else skipped++;
    }

    const storedRows = async (ids: string[]) => {
      const byId = new Map<string, any[]>();
      const { data, error } = await supabase
        .from("ebay_orders")
        .select(ORDER_COLUMNS)
        .eq("user_id", userId)
        .in("ebay_order_id", ids)
        .order("created_at", { ascending: true });
      if (error) throw error;
      for (const row of (data ?? []) as any[]) byId.set(row.ebay_order_id, [...(byId.get(row.ebay_order_id) ?? []), row]);
      return byId;
    };

    // Planned here, written by the database in one go: it first checks that this run is
    // still the current one, so a run that was replaced cannot write anything.
    const save = async (list: EbayOrderPayload[], again: boolean): Promise<boolean> => {
      const stored = await storedRows(list.map((o) => o.ebay_order_id));
      const plan = planSave(list, stored, userId, now);
      const { data, error } = await supabase.rpc("save_ebay_orders", {
        p_user_id: userId,
        p_run_id: body.run_id ?? null,
        p_new: plan.fresh,
        p_changed: plan.changed,
      });
      if (error) throw error;
      if (data.status === "lost") return false;
      synced += data.added;
      updated += data.updated;
      unchanged += plan.unchanged;
      failed += data.failed;
      // Another request saved these a moment ago: compare with the stored rows once more.
      const late = list.filter((o) => data.exists.includes(o.ebay_order_id));
      if (late.length === 0) return true;
      if (again) return save(late, false);
      failed += late.length;
      return true;
    };

    if (incoming.size > 0 && !(await save([...incoming.values()], true))) {
      await logSyncEvent(supabase, userId, 'info', null, 'sync_replaced_by_newer_run');
      return new Response(
        JSON.stringify({ success: false, error: "Another sync took over" }),
        { status: 423, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    await logSyncEvent(supabase, userId, failed > 0 ? 'warning' : 'success', null, 'orders_upsert_completed', null, { 
      synced, updated, unchanged, skipped, error_count: failed 
    });

    return new Response(
      JSON.stringify({ success: true, synced, updated, unchanged, skipped, failed }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (error: any) {
    console.error("[sync-ebay-orders] Fatal error:", error);
    // Since we might not have a reliable supabase client or userId if auth failed, 
    // we only log to DB if we successfully initialized them.
    // Auth failures themselves shouldn't normally log to ebay_sync_logs unless we want to.
    return new Response(
      JSON.stringify({ success: false, error: "Unable to sync eBay orders. Please try again." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
