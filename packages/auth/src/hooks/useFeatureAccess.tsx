import { useQuery } from '@tanstack/react-query';
import { supabase } from '@repo/api-client/supabase/client';
import { featureStatus, type FeatureStatus, type SwitchKey } from '@repo/config/features';
import { useAuth } from './useAuth';
import { useSubscription } from './useSubscription';

/** What the signed-in customer may use, by the same rule the server applies. */
export function useFeatureAccess() {
  const { user, isAdmin } = useAuth();
  const { plan, access, isLoading } = useSubscription();

  const states = useQuery({
    queryKey: ['my-features', user?.id],
    enabled: !!user && !isAdmin,
    staleTime: 60_000,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as any)('my_features');
      if (error) throw error;
      return data as Record<string, FeatureStatus>;
    },
  });

  return {
    status: (key: SwitchKey): FeatureStatus =>
      featureStatus(key, { states: states.data, plan, hasPlan: access === 'active' || access === 'trial', isAdmin }),
    // The server's answer is enough; only the fallback needs the subscription.
    isLoading: !isAdmin && (states.isLoading || (states.isError && isLoading)),
  };
}
