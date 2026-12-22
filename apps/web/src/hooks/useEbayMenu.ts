import { useQuery } from '@tanstack/react-query';
import { supabase } from '@repo/api-client/supabase/client';
import { ebayMenu } from '@repo/config/ebayMenu';

const LAST_MENU = 'ebay-menu';

/** The last menu seen, so names and order don't jump while the current one loads. */
function lastMenu(): unknown {
  try {
    return JSON.parse(localStorage.getItem(LAST_MENU) ?? 'null');
  } catch {
    return null;
  }
}

/** The side menu as the admin arranged it; the original one when it can't be read. */
export function useEbayMenu() {
  const { data } = useQuery({
    queryKey: ['app-config', 'ebay_menu'],
    staleTime: 5 * 60_000,
    placeholderData: lastMenu,
    queryFn: async () => {
      const { data, error } = await (supabase.from as any)('app_config').select('value').eq('key', 'ebay_menu').maybeSingle();
      if (error) throw error;
      const value: unknown = data?.value ?? [];
      localStorage.setItem(LAST_MENU, JSON.stringify(value));
      return value;
    },
  });
  return ebayMenu(data).filter((page) => !page.hidden);
}
