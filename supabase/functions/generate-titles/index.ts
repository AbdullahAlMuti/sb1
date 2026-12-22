import { resolveExtensionCors } from "../_shared/cors.ts";
import { fallbackTitle, guardTitle } from "../_shared/title-guard.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { resolveExtensionOrLegacyAuth, requireFeatureEntitlement, createServiceClient } from "../_shared/extension-session.ts";
import { checkRateLimit, getClientIp, rateLimitResponse } from "../_shared/rate-limit.ts";
import { aiProblem, reportAi } from "../_shared/ai-health.ts";
import { validateUserPlan, deductUsage, refundUsage, createLimitExceededResponse } from "../_shared/plan-middleware.ts";


interface TitleGenerationRequest {
  title?: string;
  description?: string;
  category?: string;
  price?: string;
  brand?: string;
  specifications?: any;
  bulletPoints?: string[];
  provider?: "lovable" | "openai";
  test?: boolean;
}

interface RankedTitle {
  rank: string;
  title: string;
}

const TITLE_GENERATION_CREDIT_COST = 1;

const DEFAULT_PROMPT = `Generate 3 distinct, keyword-optimized eBay titles (under 80 chars each).
Return ONLY a JSON object exactly like this:
{"titles":[{"rank":"best","title":"..."},{"rank":"recommended","title":"..."},{"rank":"powerful","title":"..."}]}

PRODUCT DATA:
Title: {title}
Brand: {brand}
Category: {category}

OUTPUT CONTRACT:
- Return ONLY a single valid JSON object. No markdown, no code fences, no commentary.
- Exact shape:
  {"title":"..."}

TITLE RULES:
- The title MUST NOT exceed 80 characters (including spaces). 80 is a hard limit.
- Words MUST be separated by normal single spaces. NEVER concatenate words or remove spaces to fit more keywords.
- Aim to use as much of the 80-character limit as the available keywords genuinely justify. Prefer longer, information-rich titles, but NEVER pad with filler, repeated words, or invented terms just to reach a length.
- DO NOT include the brand name or any manufacturer/supplier/marketplace name.
- Use the Category to decide which keywords matter most and order them accordingly (for example: compatibility first for parts/accessories; type, size, color, material for apparel; model and capacity for electronics).
- Front-load the highest-intent search terms; least important details last.
- Include only details supported by the source data: product type, key specs, model/type descriptor, size, color, material, quantity, compatibility, primary use.
- Use natural Title Case. No ALL CAPS words, no emojis, no symbols (no !, *, |, /), no quotes.
- No keyword stuffing, no repeated words, no comma spam. Read like a clean, scannable title.
- Do NOT invent specs, sizes, or features not present in the source data.
- Do NOT include prices, currency, condition tags like "NEW", URLs, or identifiers (ASIN/UPC/EAN/ISBN/GTIN).

BEFORE RETURNING:
- Count the characters. If over 80, shorten until it fits. Only then output the JSON.`;

serve(async (req) => {
  const corsHeaders = resolveExtensionCors(req);
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // BILLING-P1-002: track a reserved credit so it can be refunded if generation
  // fails after reservation (declared outside try so early returns/catch see it).
  let creditReserved = false;
  let reservedUserId: string | null = null;

  try {
    // SECURITY: Authenticate user before processing
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      console.log("[generate-titles] No auth header provided");
      return new Response(
        JSON.stringify({ success: false, error: "Authentication required" }),
        {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // Create service role client for database operations
    const supabase = createServiceClient();
    const ipLimit = await checkRateLimit(supabase, {
      bucket: "generate-titles:ip",
      key: getClientIp(req),
      limit: 30,
      windowSeconds: 60,
    });
    if (!ipLimit.allowed) return rateLimitResponse(ipLimit, corsHeaders);
    
    // Authenticate user before processing using dual-auth
    const authContext = await resolveExtensionOrLegacyAuth(supabase, req);
    const userId = authContext.userId;
    
    console.log(`[generate-titles] User authenticated: ${userId} (${authContext.authMode})`);

    const userLimit = await checkRateLimit(supabase, {
      bucket: "generate-titles:user",
      key: userId,
      limit: 60,
      windowSeconds: 60,
    });
    if (!userLimit.allowed) return rateLimitResponse(userLimit, corsHeaders);
    
    // Verify feature entitlement
    const hasAccess = await requireFeatureEntitlement(supabase, userId, authContext.workspaceId, "title_generation");
    if (!hasAccess) {
      console.warn(`[generate-titles] User ${userId} missing title_generation entitlement`);
      return new Response(
        JSON.stringify({ success: false, error: "Feature not entitled or subscription inactive" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const creditCheck = await validateUserPlan(supabase, userId, "credit", TITLE_GENERATION_CREDIT_COST);
    if (!creditCheck.allowed) return createLimitExceededResponse(creditCheck, corsHeaders);

    const rawBody = await req.json();
    console.log("[generate-titles] Received body:", JSON.stringify(rawBody));

    // Handle both old format (productInfo) and new format (direct fields)
    const requestData: TitleGenerationRequest = rawBody.productInfo
      ? {
          title: rawBody.productInfo.title,
          description: rawBody.productInfo.description,
          category: rawBody.productInfo.category,
          brand: rawBody.productInfo.brand,
          bulletPoints:
            rawBody.productInfo.keywords || rawBody.productInfo.bulletPoints,
        }
      : rawBody;

    // SECURITY: Input validation and sanitization
    const title = String(requestData.title || "").slice(0, 500);
    const category = String(requestData.category || "").slice(0, 200);
    const brand = String(requestData.brand || "").slice(0, 200);
    // Limit to 3 bullet points for speed
    const bulletPoints = Array.isArray(requestData.bulletPoints)
      ? requestData.bulletPoints
          .slice(0, 3)
          .map((bp) => String(bp).slice(0, 200))
      : [];
    const provider = requestData.provider === "openai" ? "openai" : "lovable";
    const test = Boolean(requestData.test);

    console.log("Generating titles for:", {
      title: title.slice(0, 50),
      brand,
      category,
      provider,
    });

    // Default settings
    let promptTemplate = DEFAULT_PROMPT;
    let model = "gpt-4o-mini"; // Changed to ultra-fast model
    let adminApiKey = "";
    let apiProvider = "openai"; // default to openai
    let titleCount = 3;

    // Fetch AI settings from admin_settings (ext_* keys from AdminExtension page)
    try {
      const { data: settingsData } = await supabase
        .from("admin_settings")
        .select("key, value")
        .in("key", [
          "ext_ai_provider",
          "ext_ai_api_key",
          "ext_ai_model",
          "ext_title_prompt",
          "ext_title_count",
        ]);

      if (settingsData) {
        settingsData.forEach((item: { key: string; value: string | null }) => {
          if (item.key === "ext_ai_provider" && item.value) {
            apiProvider = item.value;
          }
          if (item.key === "ext_ai_model" && item.value) {
            model = item.value;
          }
          if (item.key === "ext_title_prompt" && item.value) {
            promptTemplate = item.value;
          }
          if (item.key === "ext_ai_api_key" && item.value) {
            adminApiKey = item.value;
          }
          if (item.key === "ext_title_count" && item.value) {
            titleCount = parseInt(item.value, 10) || 3;
          }
        });
      }
    } catch (dbError) {
      console.log(
        "Using default settings (admin_settings not available):",
        dbError,
      );
    }

    // Fallback if the user's config was still pointing to an old slow model or gpt-4o-mini
    if (model === "gpt-5-nano") {
      model = "gpt-4o-mini";
    }

    if (!adminApiKey || !adminApiKey.startsWith("sk-") || adminApiKey.length <= 20) {
      await reportAi(supabase, "key");
      return new Response(
        JSON.stringify({
          success: false,
          error: "OpenAI API key not configured. Add your key in Admin → Extension Settings (ext_ai_api_key).",
        }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    console.log(`[generate-titles] Calling OpenAI with model: ${model}`);

    // Replace placeholders in prompt
    const prompt = promptTemplate
      .replace(/{title}/g, title)
      .replace(/{category}/g, category)
      .replace(/{brand}/g, brand);

    // BILLING-P1-002: reserve the credit atomically BEFORE the paid LLM call so
    // concurrent requests on a single credit cannot each trigger a paid
    // generation. Refunded on any failure path below. Admins are exempt.
    if (creditCheck.planName !== "admin") {
      const reserved = await deductUsage(supabase, userId, "credit", TITLE_GENERATION_CREDIT_COST, {
        description: "AI title generation (reserved)",
        feature: "generate-titles",
        phase: "reserve",
      });
      if (!reserved) {
        return new Response(
          JSON.stringify({
            success: false,
            error: "Unable to reserve a credit for this generation. Please try again.",
            code: "CREDIT_DEDUCTION_FAILED",
          }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      creditReserved = true;
      reservedUserId = userId;
    }

    let responseContent = "";

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: model.startsWith("openai/") ? model.replace("openai/", "") : model,
        messages: [
          {
            role: "system",
            content:
              `You are an expert eBay SEO title copywriter. You MUST follow ALL instructions in the user's prompt exactly. Do not add conversational filler. Always respond with valid JSON only, exactly matching the requested shape of {"title":"..."}. Do not use markdown code blocks or wrapper backticks.\n\nCRITICAL CONSTRAINTS (these override anything in the user's prompt):\n1. At most 80 characters including spaces. Count before answering; shorten if longer.\n2. Describe the item only: brand, product type, key attribute, size/quantity/colour — most important words first.\n3. Use only facts present in the product data. Never invent features, compatibility, materials or quantities.\n4. No promotional or condition claims: no "free shipping", "best", "hot", "sale", "premium quality", "top rated", "brand new", "limited".\n5. No supplier or marketplace names (Amazon, Walmart, AliExpress, Temu, Alibaba).\n6. Title Case. No ALL CAPS words except real model codes and acronyms. No emoji, no symbols such as ! * ~ |.\n7. Do not repeat a word unless it is part of the product name. Do not end on a connector such as "and", "with", "for".`,
          },
          { role: "user", content: prompt },
        ],
        response_format: { type: "json_object" },
        max_tokens: 800,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("OpenAI API error:", response.status, errorText);
      await reportAi(supabase, aiProblem(response.status));
      if (response.status === 401) {
        throw new Error("Invalid OpenAI API key. Please update ext_ai_api_key in Admin → Extension Settings.");
      }
      if (response.status === 429) {
        // Non-thrown early return: refund the reserved credit before bailing.
        if (creditReserved && reservedUserId) {
          await refundUsage(supabase, reservedUserId, "credit", TITLE_GENERATION_CREDIT_COST, {
            description: "Refund: AI title generation rate-limited",
            feature: "generate-titles",
          }).catch((e) => console.error("[generate-titles] refund failed:", e));
        }
        return new Response(
          JSON.stringify({ success: false, error: "OpenAI rate limit exceeded. Please wait a moment and try again." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      throw new Error(`OpenAI API error: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    responseContent = data.choices?.[0]?.message?.content || "";
    await reportAi(supabase, responseContent ? null : "down");

    console.log("AI response content:", responseContent);

    let aiResponse: RankedTitle[] = [];

    // Parse the JSON response
    try {
      // Remove any markdown code blocks if present
      const cleanContent = responseContent
        .replace(/```json\n?/g, "")
        .replace(/```\n?/g, "")
        .trim();
      const jsonMatch = cleanContent.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.title) {
          aiResponse = [{ rank: "best", title: parsed.title }];
        } else if (Array.isArray(parsed.titles)) {
          aiResponse = parsed.titles;
        } else {
          aiResponse = [];
        }
        console.log("Parsed titles:", aiResponse);
      }
    } catch (parseError) {
      console.error("Error parsing AI response:", parseError);
      console.log("Raw content:", responseContent);

      // Fallback titles if parsing fails
      const baseTitle = title || "Product";
      // Never pad with marketing copy — the cleaned product title is the honest fallback.
      aiResponse = [{ rank: "best", title: fallbackTitle(baseTitle, brand) }];
    }

    // Deterministic final pass on EVERY title (AI output and fallbacks): length,
    // promotional wording, supplier names, shouting, symbols, dangling endings.
    aiResponse = (Array.isArray(aiResponse) ? aiResponse : [])
      .map((t) => ({ ...t, title: guardTitle(typeof t === "string" ? t : t?.title) }))
      .filter((t) => t.title.length > 0);

    // Nothing usable from the model: one honest title built from the product's
    // own title. The old fallbacks appended "Free Shipping", "Top Rated" and
    // "Best Deal" — claims the listing may not honour.
    if (aiResponse.length === 0) {
      const honest = fallbackTitle(title, brand);
      aiResponse = honest ? [{ rank: "best", title: honest }] : [];
    }

    // Map AI response to ranked structure up to titleCount
    const rankedTitles = aiResponse.slice(0, titleCount).map((t, idx) => ({
      rank: t.rank || (idx === 0 ? "best" : idx === 1 ? "recommended" : "powerful"),
      title: t.title || t || "",
    }));

    // Format response for frontend compatibility
    const apiName = "openai";
    const titlesArray = rankedTitles.map((t) => t.title);

    // Credit was already reserved before generation (BILLING-P1-002); nothing to
    // deduct here. The reservation is refunded only if generation fails.

    return new Response(
      JSON.stringify({
        success: true,
        results: [
          {
            api: apiName,
            titles: titlesArray,
            success: true,
          },
        ],
        titles: rankedTitles,
        provider: "openai",
        model,
        test,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    console.error("Error in generate-titles function:", error);
    // Refund the credit reserved before generation so a failure never burns it.
    if (creditReserved && reservedUserId) {
      try {
        const sb = createServiceClient();
        await refundUsage(sb, reservedUserId, "credit", TITLE_GENERATION_CREDIT_COST, {
          description: "Refund: AI title generation failed",
          feature: "generate-titles",
        });
      } catch (refundErr) {
        console.error("[generate-titles] Failed to refund reserved credit:", refundErr);
      }
    }
    return new Response(
      JSON.stringify({
        success: false,
        error: "Failed to generate titles. Please try again.",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
