-- Return totals only to the owner of the listings, an admin or the server.
CREATE OR REPLACE FUNCTION public.get_dashboard_listings_stats(p_user_id uuid)
 RETURNS TABLE(inventory_value numeric, total_cost numeric, active_listings_count bigint)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    COALESCE(SUM(ebay_price), 0)::numeric AS inventory_value,
    COALESCE(SUM(amazon_price), 0)::numeric AS total_cost,
    COUNT(CASE WHEN status = 'active' THEN 1 END)::bigint AS active_listings_count
  FROM public.listings
  WHERE user_id = p_user_id
    AND (
      p_user_id = (SELECT auth.uid())
      OR (SELECT auth.role()) = 'service_role'
      OR (SELECT public.has_role(auth.uid(), 'admin'::public.app_role))
    );
$function$;
