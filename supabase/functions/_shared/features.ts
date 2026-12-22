/**
 * Asks the database's one feature rule (public.has_feature): plan, the admin's
 * exceptions for one customer, features paused for everyone, suspended accounts.
 */
export interface FeatureClient {
  // deno-lint-ignore no-explicit-any
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: any; error: { message: string } | null }>;
}

/** Names the functions have always used -> the feature an admin sees. */
const FEATURE_OF: Record<string, string> = {
  description_generation: "ai_writer",
  title_generation: "ai_writer",
  ebay_order_sync: "auto_orders",
};

/** Off when the rule can't be read, so an outage never gives access away. */
export async function hasFeature(supabase: FeatureClient, userId: string, key: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("has_feature", {
    p_user_id: userId,
    p_feature_key: FEATURE_OF[key] ?? key,
  });
  if (error) {
    console.error(`[features] could not check ${key}: ${error.message}`);
    return false;
  }
  return data === true;
}
