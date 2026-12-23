// The extension's bulk worker talks to this: get the next item, say how it goes, save the result.
// The server never contacts eBay and never receives anything that can sign in to eBay.
import { resolveExtensionCors } from "../_shared/cors.ts";
import { createServiceClient, requireFeatureEntitlement, resolveExtensionOrLegacyAuth } from "../_shared/extension-session.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rate-limit.ts";
import { EXTENSION_OPEN, isOlder, readConfig } from "../_shared/app-config.ts";
import { validateListingAllowed } from "../_shared/listing-allowance.ts";
import { draftId, finishArgs, UUID } from "../_shared/bulk-lister.ts";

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

  // deno-lint-ignore no-explicit-any
  const call = async (name: string, args: Record<string, unknown>): Promise<any> => {
    const { data, error } = await supabase.rpc(name, { p_user_id: userId, ...args });
    if (error) throw new Error(`${name}: ${error.message}`);
    return data;
  };
  const hold = async (code: string, message: string | null = null) => {
    await call("bulk_hold", { p_code: code, p_message: message });
    return json({ status: "paused", code });
  };

  try {
    const limit = await checkRateLimit(supabase, { bucket: "bulk-lister:user", key: userId, limit: 120, windowSeconds: 60 });
    if (!limit.allowed) return rateLimitResponse(limit, headers);

    const body = await req.json().catch(() => ({}));

    if (body.action === "claim") {
      if (!UUID.test(String(body.workerId))) return json({ error: "Invalid workerId" }, 400);
      // The browser may be signed in as someone else than the page that pressed Start.
      if (body.userId && body.userId !== userId) return json({ error: "Another account is signed in." }, 409);
      const control = await readConfig(supabase, "extension", EXTENSION_OPEN);
      if (isOlder(String(body.version ?? "0"), control.minimumVersion)) return await hold("update_extension");
      if (!(await requireFeatureEntitlement(supabase, userId, auth.workspaceId, "bulk_lister"))) return await hold("not_allowed");
      // Checked before the item starts, so no draft is made that could not be saved.
      const allowance = await validateListingAllowed(supabase, userId);
      if (!allowance.allowed) return await hold("limit", allowance.reason ?? null);
      return json(await call("bulk_claim", { p_worker_id: body.workerId, p_paused_suppliers: control.pausedSuppliers }));
    }

    if (!UUID.test(String(body.claimId))) return json({ error: "Invalid claimId" }, 400);
    const claim = { p_claim_id: body.claimId };

    if (body.action === "renew") return json({ ok: await call("bulk_renew", claim) });
    if (body.action === "before-draft") return json({ ok: await call("bulk_before_draft", claim) });
    if (body.action === "draft-created") {
      const id = draftId(body.draftId);
      if (!id) return json({ error: "Invalid draftId" }, 400);
      return json({ ok: await call("bulk_draft_created", { ...claim, p_draft_id: id }) });
    }
    if (body.action === "finish") {
      const args = finishArgs(body);
      if (!args) return json({ error: "Invalid outcome" }, 400);
      return json(await call("bulk_finish", { ...claim, ...args }));
    }
    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    console.error("[bulk-lister] failed", error instanceof Error ? error.message : error);
    return json({ error: "The bulk lister is unavailable. Please try again." }, 500);
  }
});
