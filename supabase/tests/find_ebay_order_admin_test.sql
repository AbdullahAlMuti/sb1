BEGIN;
SELECT plan(8);

CREATE TEMP TABLE who AS
SELECT
  (SELECT user_id FROM public.user_roles WHERE role = 'admin' LIMIT 1) AS admin_id,
  (SELECT p.id FROM public.profiles p WHERE NOT public.is_admin(p.id) LIMIT 1) AS customer_id,
  (SELECT ebay_order_id FROM public.ebay_orders WHERE deleted_at IS NULL AND ebay_order_id ~ '^[0-9-]{10,20}$' LIMIT 1) AS order_id;
GRANT SELECT ON who TO authenticated, anon;

SELECT ok(NOT has_function_privilege('anon', 'public.find_ebay_order_admin(text)', 'EXECUTE'), 'signed-out visitors cannot call it');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT customer_id FROM who), 'role', 'authenticated')::text, true);
SELECT throws_ok('SELECT * FROM public.find_ebay_order_admin(''12345'')', '42501', 'Unauthorized', 'a customer is refused');

SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT admin_id FROM who), 'role', 'authenticated')::text, true);
SELECT ok(EXISTS (SELECT 1 FROM who, public.find_ebay_order_admin(who.order_id) f WHERE f.order_id = who.order_id), 'a whole number finds its order');
SELECT ok((SELECT count(*) FROM who, public.find_ebay_order_admin(left(who.order_id, 6))) BETWEEN 1 AND 6, 'the start of a number finds at most six');
SELECT is((SELECT count(*) FROM public.find_ebay_order_admin('%')), 0::bigint, 'a pattern finds nothing');
SELECT is((SELECT count(*) FROM public.find_ebay_order_admin('_____')), 0::bigint, 'an underscore pattern finds nothing');
SELECT is((SELECT count(*) FROM public.find_ebay_order_admin('123')), 0::bigint, 'a short number finds nothing');
SELECT is((SELECT count(*) FROM public.find_ebay_order_admin(NULL)), 0::bigint, 'no number finds nothing');

SELECT * FROM finish();
ROLLBACK;
