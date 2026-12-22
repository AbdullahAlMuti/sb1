-- The admin search (Ctrl+K) finds the customer behind an eBay order number.
-- Admins only, read only, and without any buyer details.
CREATE INDEX IF NOT EXISTS idx_ebay_orders_number_prefix
  ON public.ebay_orders (ebay_order_id text_pattern_ops);

CREATE OR REPLACE FUNCTION public.find_ebay_order_admin(p_order_number text)
RETURNS TABLE (order_id text, user_id uuid, customer text, item_title text, order_date timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;
  -- Digits and dashes only, so the text can never act as a pattern.
  IF p_order_number IS NULL OR p_order_number !~ '^[0-9-]{5,20}$' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT o.ebay_order_id::text, o.user_id, COALESCE(p.full_name, p.email)::text, o.item_title::text, o.order_date::timestamptz
  FROM public.ebay_orders o
  LEFT JOIN public.profiles p ON p.id = o.user_id
  WHERE o.ebay_order_id LIKE p_order_number || '%'
    AND o.deleted_at IS NULL
  ORDER BY o.order_date DESC NULLS LAST
  LIMIT 6;
END;
$$;

REVOKE ALL ON FUNCTION public.find_ebay_order_admin(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_ebay_order_admin(text) TO authenticated;
