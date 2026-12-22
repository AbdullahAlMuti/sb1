-- Profitable Products: what users may see, and the delivery facts they need.
--
-- Additive and safe to run before the web app is deployed. The follow-up that
-- closes direct table access is docs/proposed-migrations/
-- lock_profitable_products_table.sql and must run AFTER the deploy.

ALTER TABLE public.profitable_products
  ADD COLUMN IF NOT EXISTS user_cost numeric CHECK (user_cost >= 0),
  ADD COLUMN IF NOT EXISTS ship_from text,
  ADD COLUMN IF NOT EXISTS handling_days integer CHECK (handling_days >= 0),
  ADD COLUMN IF NOT EXISTS delivery_min_days integer CHECK (delivery_min_days >= 0),
  ADD COLUMN IF NOT EXISTS delivery_max_days integer CHECK (delivery_max_days >= 0),
  ADD COLUMN IF NOT EXISTS return_days integer CHECK (return_days >= 0);

COMMENT ON COLUMN public.profitable_products.cost_price IS 'What SellerSuit pays the supplier. Never expose to users.';
COMMENT ON COLUMN public.profitable_products.user_cost IS 'What a user pays SellerSuit per unit, before shipping.';

-- Runs with the owner's rights on purpose: users read this view, not the table,
-- so supplier cost, supplier and scoring columns stay private.
CREATE OR REPLACE VIEW public.profitable_products_catalog
WITH (security_barrier = true) AS
SELECT
  p.id, p.title, p.description, p.image_url, p.price, p.shipping_cost, p.profit,
  p.stock, p.sales_count, p.total_sold, p.sku, p.tags, p.discount, p.country,
  p.category, p.ebay_url, p.position, p.created_at, p.is_must_sell,
  p.user_cost, p.ship_from, p.handling_days, p.delivery_min_days,
  p.delivery_max_days, p.return_days,
  ARRAY(
    SELECT i.image_url FROM public.profitable_product_images i
    WHERE i.product_id = p.id ORDER BY i.position
  ) AS images
FROM public.profitable_products p
WHERE p.is_active AND p.status IN ('active', 'clearance');

-- A simple view is writable, and this one would write as its owner. Read only.
REVOKE ALL ON public.profitable_products_catalog FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.profitable_products_catalog TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
