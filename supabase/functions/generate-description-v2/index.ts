import { resolveExtensionCors } from "../_shared/cors.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { resolveExtensionOrLegacyAuth, requireFeatureEntitlement, createServiceClient } from '../_shared/extension-session.ts';
import { checkRateLimit, getClientIp, rateLimitResponse } from '../_shared/rate-limit.ts';
import { buildPrompt, renderSections, sanitize, ensureMinimumLength, DescriptionConfig } from '../_shared/description.ts';
import { aiProblem, reportAi } from '../_shared/ai-health.ts';
import { validateUserPlan, deductUsage, refundUsage, createLimitExceededResponse } from '../_shared/plan-middleware.ts';


interface DescriptionRequest {
  title?: string;
  description?: string;
  bulletPoints?: string[];
  category?: string;
  price?: string;
  brand?: string;
  features?: string[];
  specifications?: Record<string, string>;
  condition?: string;
}

const DESCRIPTION_GENERATION_CREDIT_COST = 1;

serve(async (req) => {
  const corsHeaders = resolveExtensionCors(req);
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // BILLING-P1-002: track a reserved credit so the catch can refund it if
  // generation fails after reservation (declared outside try for catch scope).
  let creditReserved = false;
  let reservedUserId: string | null = null;

  try {
    const lovableApiKey = Deno.env.get('LOVABLE_API_KEY');
    const openaiApiKeyEnv = Deno.env.get('OPENAI_API_KEY');

    // Create service role client for database operations
    const supabase = createServiceClient();
    const ipLimit = await checkRateLimit(supabase, {
      bucket: 'generate-description-v2:ip',
      key: getClientIp(req),
      limit: 30,
      windowSeconds: 60,
    });
    if (!ipLimit.allowed) return rateLimitResponse(ipLimit, corsHeaders);

    // Authenticate user before processing using dual-auth
    const authContext = await resolveExtensionOrLegacyAuth(supabase, req);
    const userId = authContext.userId;

    console.log(`[generate-description-v2] User authenticated: ${userId} (${authContext.authMode})`);

    const userLimit = await checkRateLimit(supabase, {
      bucket: 'generate-description-v2:user',
      key: userId,
      limit: 60,
      windowSeconds: 60,
    });
    if (!userLimit.allowed) return rateLimitResponse(userLimit, corsHeaders);

    // Verify feature entitlement
    const hasAccess = await requireFeatureEntitlement(supabase, userId, authContext.workspaceId, "description_generation");
    if (!hasAccess) {
      console.warn(`[generate-description-v2] User ${userId} missing description_generation entitlement`);
      return new Response(JSON.stringify({ success: false, error: 'Feature not entitled or subscription inactive' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const creditCheck = await validateUserPlan(supabase, userId, 'credit', DESCRIPTION_GENERATION_CREDIT_COST);
    if (!creditCheck.allowed) return createLimitExceededResponse(creditCheck, corsHeaders);

    // 1) Fetch database-driven description config (global)
    const { data: configData, error: configError } = await supabase
      .from('description_config')
      .select('*')
      .eq('scope', 'global')
      .maybeSingle();

    if (configError) {
      console.error('[generate-description-v2] Database error reading config:', configError);
    }

    const requestData: DescriptionRequest = await req.json();
    
    // SECURITY: Input validation and sanitization
    const title = String(requestData.title || '').slice(0, 1000);
    const description = String(requestData.description || '').slice(0, 10000);
    const bulletPoints = Array.isArray(requestData.bulletPoints) 
      ? requestData.bulletPoints.slice(0, 20).map(bp => String(bp).slice(0, 1000))
      : [];
    const brand = String(requestData.brand || '').slice(0, 200);
    const category = String(requestData.category || '').slice(0, 500);
    const price = String(requestData.price || '').slice(0, 50);
    const condition = String(requestData.condition || 'New').slice(0, 50);
    const features = Array.isArray(requestData.features) 
      ? requestData.features.slice(0, 20).map(f => String(f).slice(0, 1000))
      : [];
    const specifications = typeof requestData.specifications === 'object' && requestData.specifications !== null
      ? Object.fromEntries(
          Object.entries(requestData.specifications).slice(0, 30).map(([k, v]) => [String(k).slice(0, 100), String(v).slice(0, 500)])
        )
      : {};

    if (!title) {
      return new Response(JSON.stringify({ success: false, error: 'Missing title' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('Generating description-v2 for:', { title: title.slice(0, 50), brand });

    // Fallback default config if DB config is missing
    const defaultSections = [
      { key: "title", type: "opening", order: 1, title: "Title", enabled: true, ai_guidance: "Produce a clean, readable buyer-facing product heading based on {title}. Remove keyword stuffing, duplicate words, and any supplier or marketplace references. Do not add a brand that is not present in the source data.", static_html: null },
      { key: "opening", type: "opening", order: 2, title: "Introduction", enabled: true, ai_guidance: "Write a plain 2-3 sentence introduction: what the item is, who it is for, and its main use. Use only facts in the source data. No superlatives, no promises, no supplier or marketplace names.", static_html: null },
      { key: "features", type: "features", order: 3, title: "Key features", enabled: true, ai_guidance: "Return 4-8 short factual bullet points as an array of strings, each one feature stated in the source data. One feature per item, no leading symbols, no marketing adjectives.", static_html: null },
      { key: "specifications", type: "specifications", order: 4, title: "Specifications", enabled: true, ai_guidance: "Return an array of label/value objects for technical specifications found in the source data only. Do not invent values.", static_html: null },
      { key: "shipping", type: "shipping", order: 5, title: "Shipping", enabled: true, ai_guidance: null, static_html: "<p>Shipping cost, handling time and the delivery estimate are shown in the Shipping section of this listing.</p>" },
      { key: "returns", type: "returns", order: 6, title: "Returns", enabled: true, ai_guidance: null, static_html: "<p>Our return policy for this item is shown in the Returns section of this listing.</p>" },
      { key: "contact", type: "contact", order: 7, title: "Questions", enabled: true, ai_guidance: null, static_html: "<p>Questions about this item? Send us a message through eBay and we will reply as soon as we can.</p>" },
    ];

    const defaultExclusions = {
      strip_supplier_names: true,
      supplier_names: ["Amazon", "Walmart", "AliExpress"],
      strip_product_ids: true,
      strip_prices: true,
      strip_urls: true,
      strip_images: true,
      blocked_terms: ["Prime", "Subscribe & Save", "Amazon's Choice", "Sold by", "Fulfilled by", "Available at", "ASIN", "UPC", "ISBN", "Seller Rank", "Sales Rank"],
      banned_claim_phrases: ["lifetime warranty", "100% satisfaction guaranteed", "100% guaranteed"],
      vero_brands: ["Apple", "Nike", "Adidas", "Sony"]
    };

    const config: DescriptionConfig = configData || {
      sections: defaultSections,
      exclusion_rules: defaultExclusions,
      prompt_skeleton: `You are a professional eBay listing description copywriter.
Generate structured description data for the product: {title}.

OUTPUT CONTRACT:
- Return ONLY a single valid JSON object. No markdown code fences, no HTML, no commentary before or after the JSON.
- The JSON must match this exact shape:
  {
    "title": "clean buyer-facing product heading",
    "opening": "introduction paragraph text",
    "features": ["feature line", "feature line"],
    "specifications": [{"label": "Spec name", "value": "Spec value"}]
  }

SECTION REQUIREMENTS:
{sections_guidance}

CONTENT & POLICY RULES:
- Use ONLY facts found in PRODUCT DATA below. Never invent specifications, materials, dimensions, certifications, compatibility, or claims that are not supported by the source data.
- DO NOT mention any supplier, retailer, or marketplace name (for example: Amazon, Walmart, AliExpress, eBay) or any of these blocked terms or brands: {blocked_terms}.
- DO NOT include unsupported or exaggerated claims, including: {banned_claim_phrases}.
- DO NOT mention prices, discounts, or any currency values.
- DO NOT include any HTTP/HTTPS links, domain names, email addresses, phone numbers, or social handles.
- DO NOT mention product identifiers such as ASIN, UPC, EAN, ISBN, or GTIN.
- DO NOT make medical, safety, legal, or guaranteed-result claims.
- Write professional, benefit-led, scannable copy with short mobile-friendly sentences.
- The "opening" value must be detailed, original, and at least 500 characters of high-quality copy.

PRODUCT DATA:
Title: {title}
Brand: {brand}
Category: {category}
Original Description: {description}
Bullet Points: {bulletPoints}
Features: {features}
Specifications: {specifications}
Condition: {condition}`,
      output_format: 'html_ebay_safe'
    };

    // Initialize model & provider variables
    let model = 'gpt-4o-mini';
    let adminApiKey = '';
    let apiProvider = 'openai';

    // Fetch Admin AI credentials from admin_settings
    try {
      const { data: settingsData } = await supabase
        .from('admin_settings')
        .select('key, value')
        .in('key', ['ext_ai_provider', 'ext_ai_api_key', 'ext_ai_model']);

      if (settingsData) {
        settingsData.forEach((item) => {
          if (item.key === 'ext_ai_provider' && item.value) apiProvider = item.value;
          if (item.key === 'ext_ai_model' && item.value) model = item.value;
          if (item.key === 'ext_ai_api_key' && item.value) adminApiKey = item.value;
        });
      }
    } catch (dbError) {
      console.log('Using default settings:', dbError);
    }
    
    // Fallback to Env variable for OpenAI key if not in DB config
    if (!adminApiKey && openaiApiKeyEnv) {
      adminApiKey = openaiApiKeyEnv;
      apiProvider = 'openai';
    }

    if (model === 'gpt-5-nano') {
      model = 'gpt-4o-mini';
    }

    // 2) Build description generation prompt via shared module
    const normalizedProduct = {
      title,
      description,
      bulletPoints,
      brand,
      category,
      price,
      condition,
      features,
      specifications
    };

    const prompt = buildPrompt(config, normalizedProduct);

    const useDirectOpenAI = apiProvider === 'openai' && adminApiKey && adminApiKey.startsWith('sk-') && adminApiKey.length > 20;
    console.log(`[generate-description-v2] Using ${useDirectOpenAI ? 'Direct OpenAI' : 'Lovable AI Gateway'} with model: ${model}`);

    // BILLING-P1-002: reserve the credit atomically BEFORE the paid LLM call so
    // that N concurrent requests on a single credit cannot each trigger a paid
    // generation. Refunded in the catch below if generation fails. Admins are
    // exempt (validateUserPlan reports planName 'admin').
    if (creditCheck.planName !== 'admin') {
      const reserved = await deductUsage(supabase, userId, 'credit', DESCRIPTION_GENERATION_CREDIT_COST, {
        description: 'AI description generation (reserved)',
        feature: 'generate-description-v2',
        phase: 'reserve',
      });
      if (!reserved) {
        return new Response(JSON.stringify({
          success: false,
          error: 'Unable to reserve a credit for this generation. Please try again.',
          code: 'CREDIT_DEDUCTION_FAILED',
        }), {
          status: 402,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      creditReserved = true;
      reservedUserId = userId;
    }

    let responseContent = '';

    if (useDirectOpenAI) {
      console.log('[generate-description-v2] Calling OpenAI directly');
      let response;
      let retries = 2;
      
      while (retries >= 0) {
        response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${adminApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: model.startsWith('openai/') ? model.replace('openai/', '') : model,
            messages: [
              { 
                role: 'system', 
                content: 'You are an expert product listing generator. You MUST follow ALL instructions in the user\'s prompt exactly. Always respond with valid JSON only, exactly matching the requested structure. NEVER output markdown code blocks or wrapper backticks.' 
              },
              { role: 'user', content: prompt }
            ],
            response_format: { type: "json_object" },
            max_tokens: 1000
          }),
        });

        if (response.ok) break;

        if (response.status >= 500 && retries > 0) {
          await new Promise(r => setTimeout(r, 1000));
          retries--;
        } else {
          break;
        }
      }

      if (!response || !response.ok) {
        const errorText = await (response ? response.text() : 'No response');
        console.error('OpenAI API error:', response?.status, errorText);
        await reportAi(supabase, aiProblem(response?.status ?? 0));
        throw new Error(`OpenAI API error: ${response?.status}`);
      }

      const data = await response.json();
      responseContent = data.choices?.[0]?.message?.content || '';
    } else {
      // Lovable AI Gateway
      if (!lovableApiKey) {
        await reportAi(supabase, 'key');
        throw new Error('AI gateway credentials not configured.');
      }

      console.log('[generate-description-v2] Calling Lovable AI Gateway');
      const gatewayModel = model.startsWith('gpt') ? `openai/${model}` : model;

      const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${lovableApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: gatewayModel,
          messages: [
            { role: 'user', content: prompt }
          ],
          response_format: { type: "json_object" },
          max_tokens: 1000
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Lovable AI Gateway error:', response.status, errorText);
        await reportAi(supabase, aiProblem(response.status));
        throw new Error(`AI gateway error: ${response.status}`);
      }

      const data = await response.json();
      responseContent = data.choices?.[0]?.message?.content || '';
    }

    await reportAi(supabase, responseContent ? null : 'down');

    // 3) Process and render sections
    let aiJson: Record<string, any> = {};
    try {
      const cleanJsonStr = responseContent
        .replace(/```json\n?/gi, '')
        .replace(/```\n?/gi, '')
        .trim();
      aiJson = JSON.parse(cleanJsonStr);
    } catch (e) {
      console.warn('[generate-description-v2] JSON parsing failed, using safe fallback:', e);
      aiJson = {
        opening: description?.slice(0, 500) || 'Premium product, high quality.',
        features: bulletPoints.length > 0 ? bulletPoints : features,
        specifications: specifications
      };
    }

    // 4) Render sections via shared module (HTML or Plaintext)
    const renderedDescription = renderSections(config, aiJson, normalizedProduct);

    // 5) Post-generation sanitation via shared module
    let finalDescription = sanitize(renderedDescription, config.exclusion_rules);

    // 6) Enforce minimum length of 500 characters
    finalDescription = ensureMinimumLength(finalDescription, config.output_format);

    // Credit was already reserved before generation (BILLING-P1-002); nothing to
    // deduct here. The reservation is only refunded if generation throws (catch).

    return new Response(JSON.stringify({ 
      success: true, 
      description: finalDescription,
      provider: useDirectOpenAI ? 'openai' : 'lovable',
      model,
      length: finalDescription.length,
      config_version: (config as DescriptionConfig & { version?: unknown }).version
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in generate-description-v2 function:', error);
    // Refund the credit reserved before generation so a failure never burns it.
    if (creditReserved && reservedUserId) {
      try {
        const sb = createServiceClient();
        await refundUsage(sb, reservedUserId, 'credit', DESCRIPTION_GENERATION_CREDIT_COST, {
          description: 'Refund: AI description generation failed',
          feature: 'generate-description-v2',
        });
      } catch (refundErr) {
        console.error('[generate-description-v2] Failed to refund reserved credit:', refundErr);
      }
    }
    return new Response(JSON.stringify({
      success: false,
      error: 'Failed to generate description. Please try again.'
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
