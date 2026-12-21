-- Sales record numbers restart on eBay, so (user_id, sales_record_number) is not unique.
-- Apply BEFORE deploying sync-ebay-orders: with the old constraint in place, a new order
-- that reuses a number is rejected.
ALTER TABLE public.ebay_orders
  DROP CONSTRAINT IF EXISTS ebay_orders_user_id_sales_record_number_key;

CREATE UNIQUE INDEX IF NOT EXISTS ebay_orders_user_order_sale_key
  ON public.ebay_orders (user_id, ebay_order_id, sales_record_number) NULLS NOT DISTINCT;

ALTER TABLE public.ebay_orders
  ADD COLUMN IF NOT EXISTS shipped_at timestamptz,
  ADD COLUMN IF NOT EXISTS tracking_number text;

COMMENT ON COLUMN public.ebay_orders.shipped_at IS 'Shipped On Date from the eBay orders report';
COMMENT ON COLUMN public.ebay_orders.tracking_number IS 'Tracking number from the eBay orders report';
