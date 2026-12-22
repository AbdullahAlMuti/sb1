import { resolveExtensionCors } from "../_shared/cors.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { resolveExtensionOrLegacyAuth, createServiceClient } from '../_shared/extension-session.ts';

Deno.serve(async (req) => {
  const corsHeaders = resolveExtensionCors(req);
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createServiceClient();
    
    // Resolve auth
    const authContext = await resolveExtensionOrLegacyAuth(supabase, req);
    const userId = authContext.userId;

    console.log(`[auth-status] User authenticated: ${userId} (${authContext.authMode})`);

    // Fetch user profile with plan info
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select(`
        *,
        plans!profiles_plan_id_fkey (
          name,
          display_name,
          credits_per_month,
          max_listings,
          max_auto_orders
        )
      `)
      .eq('id', userId)
      .maybeSingle();

    if (profileError) {
      console.error('[auth-status] Profile error:', profileError);
    }

    const { data: listingTemplates, error: templatesError } = await supabase.rpc('listing_templates_for', { p_user_id: userId });
    if (templatesError) {
      console.error('[auth-status] Templates error:', templatesError);
    }

    const planName = profile?.plans?.name || 'none';
    const planDisplayName = profile?.plans?.display_name || 'No Plan';

    const response = {
      success: true,
      user: {
        id: userId,
        email: profile?.email || '',
        full_name: profile?.full_name || '',
        plan: planName,
        plan_display_name: planDisplayName,
        credits: profile?.credits || 0,
        max_credits: profile?.plans?.credits_per_month || 5,
        max_listings: profile?.plans?.max_listings || 10,
        max_auto_orders: profile?.plans?.max_auto_orders || 0,
        is_active: profile?.is_active ?? true,
        selectedListingTemplateId: (profile?.settings as any)?.selected_listing_template_id || 'default-professional',
        // Missing when they can't be read; the extension then keeps the ones it has.
        ...(listingTemplates ? { listingTemplates } : {}),
      }
    };

    console.log(`[auth-status] Returning user data for ${profile?.email || userId}`);

    return new Response(
      JSON.stringify(response),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('[auth-status] Error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ success: false, error: errorMessage }),
      { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
