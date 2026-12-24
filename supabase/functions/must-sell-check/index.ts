// The checker on the owner's computer talks to this: get the next product page, save what it says, report a problem.
// Admins only. The rules are in _shared/must-sell.ts and in the database, not in the extension.
import { resolveExtensionCors } from "../_shared/cors.ts";
import { createServiceClient, resolveExtensionOrLegacyAuth } from "../_shared/extension-session.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rate-limit.ts";
import { isUuid, judgeReading, problemArgs, protectedBrands, UNREADABLE } from "../_shared/must-sell.ts";

Deno.serve(async (req) => {
  const headers = resolveExtensionCors(req);
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { ...headers, "Content-Type": "application/json" } });

  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabase = createServiceClient();
  let userId: string;
  try {
    ({ userId } = await resolveExtensionOrLegacyAuth(supabase, req));
  } catch {
    return json({ error: "Please sign in again." }, 401);
  }

  // deno-lint-ignore no-explicit-any
  const call = async (name: string, args: Record<string, unknown>): Promise<any> => {
    const { data, error } = await supabase.rpc(name, args);
    if (error) throw new Error(`${name}: ${error.message}`);
    return data;
  };

  try {
    const limit = await checkRateLimit(supabase, { bucket: "must-sell-check:user", key: userId, limit: 120, windowSeconds: 60 });
    if (!limit.allowed) return rateLimitResponse(limit, headers);
    // Not isAdmin(): it says no when the read fails, and the checker switches itself off on 403.
    if (!(await call("is_admin", { _user_id: userId }))) return json({ error: "Only an admin can check Must Sell products." }, 403);

    const body = (await req.json().catch(() => null)) ?? {};
    if (!isUuid(body.workerId)) return json({ error: "Invalid workerId" }, 400);
    const worker = { p_worker: body.workerId };

    if (body.action === "switch") {
      if (typeof body.on !== "boolean") return json({ error: "Invalid on" }, 400);
      await call("must_sell_switch", { ...worker, p_on: body.on });
      return json({ ok: true });
    }
    if (body.action === "claim") return json(await call("must_sell_claim", worker));

    if (!isUuid(body.claimId)) return json({ error: "Invalid claimId" }, 400);
    const claim = { ...worker, p_claim: body.claimId };
    const report = async (problem: { code?: unknown; message?: unknown }) => json({ result: await call("must_sell_problem", { ...claim, ...problemArgs(problem) }) });

    if (body.action === "save") {
      const { data: config, error } = await supabase.from("description_config").select("exclusion_rules").eq("scope", "global").maybeSingle();
      const brands = error ? null : protectedBrands(config);
      if (!brands) {
        console.error("[must-sell-check] brand list unavailable", error?.message ?? "not a list");
        return json({ error: "The protected brand list is unavailable. Nothing was saved." }, 503);
      }
      const judged = judgeReading(body.reading, brands);
      if ("problem" in judged) return await report(judged.problem);
      try {
        return json({ result: await call("must_sell_save", { ...claim, p_reading: judged.reading }) });
      } catch (error) {
        // The database refused it and saved nothing. The page still needs an answer.
        if (!String(error).includes("bad_reading")) throw error;
        return await report(UNREADABLE);
      }
    }
    if (body.action === "problem") return await report(body);
    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    console.error("[must-sell-check] failed", error instanceof Error ? error.message : error);
    return json({ error: "The product checker is unavailable. Please try again." }, 500);
  }
});
