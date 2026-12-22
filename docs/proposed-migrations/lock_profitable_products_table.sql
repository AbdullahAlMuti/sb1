-- Run only after the web app that reads profitable_products_catalog is live.
-- Before that, the deployed Profitable Products and Must Sell pages would be empty.
--
-- Until this runs, any signed-in user can read cost_price through the API.

DROP POLICY IF EXISTS "Enable read access for all users" ON public.profitable_products;
DROP POLICY IF EXISTS "Admins can read all products" ON public.profitable_products;
CREATE POLICY "Admins can read all products"
  ON public.profitable_products FOR SELECT TO authenticated
  USING ((SELECT public.is_admin(auth.uid())));
