// May this seller create one more listing? Used before a bulk item starts and when a listing is saved.
export interface AllowanceClient {
  // deno-lint-ignore no-explicit-any
  from(table: string): any;
}

export async function validateListingAllowed(supabase: AllowanceClient, userId: string): Promise<{ allowed: boolean; reason?: string; current?: number; limit?: number }> {
  const { data: profile } = await supabase.from('profiles').select('credits,plan_id').eq('id', userId).maybeSingle();
  if (!profile) return { allowed: false, reason: 'User not found' };
  const { data: up } = await supabase.from('user_plans').select('is_blocked,blocked_reason,trial_end,current_period_end,status,admin_override_limits,plan_id').eq('user_id', userId).maybeSingle();
  const planId = profile.plan_id || up?.plan_id;
  let maxListings = 10;
  let isTrialPlan = false;
  if (planId) {
    const { data: plan } = await supabase.from('plans').select('max_listings,is_trial').eq('id', planId).maybeSingle();
    if (plan?.max_listings != null) maxListings = plan.max_listings;
    isTrialPlan = !!plan?.is_trial;
  }
  if (up?.admin_override_limits?.max_listings != null) maxListings = up.admin_override_limits.max_listings;
  if (up?.is_blocked) return { allowed: false, reason: up.blocked_reason || 'Account blocked' };
  const now = new Date();
  // trial_end is only a meaningful gate while the user is actually ON a trial plan.
  // It never gets cleared after converting to paid, so checking it unconditionally
  // permanently 402'd every paying customer who was ever on a trial — including
  // users with thousands of credits on an active "pro" subscription.
  const isCurrentlyTrialing = isTrialPlan || up?.status === 'trialing';
  if (isCurrentlyTrialing && up?.trial_end && new Date(up.trial_end) < now) return { allowed: false, reason: 'Trial expired' };
  if (up?.current_period_end && new Date(up.current_period_end) < now) return { allowed: false, reason: 'Subscription expired' };
  // Only rows that actually made it onto eBay count against the quota. Scanned/staged
  // drafts previously wrote status='active' with no ebay_item_id, which silently ate
  // the whole quota and then blocked the real post-upload dashboard sync with a 402.
  const { count } = await supabase.from('listings').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('status', 'active').not('ebay_item_id', 'is', null);
  const current = count ?? 0;
  if (maxListings !== -1 && current >= maxListings) return { allowed: false, reason: `Listing limit reached (${current}/${maxListings})`, current, limit: maxListings };
  const credits = profile.credits ?? 0;
  if (credits < 1) return { allowed: false, reason: `Insufficient credits (have ${credits})`, current: credits, limit: 1 };
  return { allowed: true, current, limit: maxListings };
}
