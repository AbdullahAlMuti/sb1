// The extension's order sync talks to this: read or save the schedule, start a run, end a run.
import { resolveExtensionCors } from "../_shared/cors.ts";
import { createServiceClient, requireFeatureEntitlement, resolveExtensionOrLegacyAuth } from "../_shared/extension-session.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rate-limit.ts";
import { cleanErrorCode, cleanSyncResult, RUN_ID, scheduleRow } from "../_shared/ebay-order-sync.ts";

const SETTINGS =
  "is_sync_enabled, schedule_mode, sync_every_hours, sync_times, schedule_saved_at, sync_state, last_success_at, last_error_code";

Deno.serve(async (req) => {
  const headers = resolveExtensionCors(req);
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { ...headers, "Content-Type": "application/json" } });

  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabase = createServiceClient();
  let auth;
  try {
    auth = await resolveExtensionOrLegacyAuth(supabase, req);
  } catch {
    return json({ error: "Please sign in again." }, 401);
  }
  const { userId } = auth;

  try {
    const limit = await checkRateLimit(supabase, { bucket: "order-sync:user", key: userId, limit: 60, windowSeconds: 60 });
    if (!limit.allowed) return rateLimitResponse(limit, headers);

    const body = await req.json().catch(() => null);

    if (body?.action === "settings") {
      const { data, error } = await supabase.from("user_ebay_settings").select(SETTINGS).eq("user_id", userId).maybeSingle();
      if (error) throw error;
      return json({ success: true, userId, now: new Date().toISOString(), settings: data });
    }

    if (body?.action === "save-schedule") {
      const row = scheduleRow(body.schedule, new Date().toISOString());
      if (!row) return json({ error: "Choose how often to sync." }, 400);
      const { error } = await supabase.from("user_ebay_settings").upsert({ ...row, user_id: userId }, { onConflict: "user_id" });
      if (error) throw error;
      return json({ success: true, userId });
    }

    if (body?.action === "begin") {
      // The browser names the run, so it can end it even if this answer never arrives.
      if (body.runId !== undefined && !RUN_ID.test(String(body.runId))) return json({ error: "Invalid runId" }, 400);
      if (!(await requireFeatureEntitlement(supabase, userId, auth.workspaceId, "ebay_order_sync"))) {
        return json({ error: "Your plan does not include order sync." }, 403);
      }
      const due = body.dueSince ? new Date(body.dueSince) : null;
      if (due && Number.isNaN(due.getTime())) return json({ error: "Invalid dueSince" }, 400);
      const { data, error } = await supabase.rpc("begin_order_sync", {
        p_user_id: userId,
        p_manual: body.manual === true,
        p_due_since: due ? due.toISOString() : null,
        p_run_id: body.runId ?? null,
      });
      if (error) throw error;
      return json({ success: true, ...data });
    }

    if (body?.action === "finish") {
      if (!RUN_ID.test(String(body.runId ?? ""))) return json({ error: "Invalid runId" }, 400);
      const errorCode = cleanErrorCode(body.errorCode);
      const result = cleanSyncResult(body.result);
      const { data: ended, error } = await supabase.rpc("finish_order_sync", {
        p_user_id: userId,
        p_run_id: body.runId,
        p_error_code: errorCode,
        p_result: result,
      });
      if (error) throw error;
      // This run was already ended, or another one took over: nothing to report.
      if (!ended) return json({ success: true, ended, now: new Date().toISOString() });
      const { error: logError } = await supabase.from("ebay_sync_logs").insert({
        user_id: userId,
        status: errorCode ? "error" : "success",
        error_category: errorCode ? "order_sync" : null,
        metadata: {
          message: errorCode ? "extension_sync_failed" : "extension_sync_completed",
          error: errorCode,
          source: body.manual === true ? "manual" : "schedule",
          ...result,
        },
      });
      if (logError) console.error("[order-sync] log failed", logError.message);
      return json({ success: true, ended, now: new Date().toISOString() });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    console.error("[order-sync] failed", error instanceof Error ? error.message : error);
    return json({ error: "Order sync is unavailable. Please try again." }, 500);
  }
});
