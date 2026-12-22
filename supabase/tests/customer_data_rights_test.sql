BEGIN;
SELECT plan(21);

-- Invented people only; everything is undone at the end.
CREATE TEMP TABLE who AS SELECT gen_random_uuid() AS boss, gen_random_uuid() AS customer, gen_random_uuid() AS other;
GRANT SELECT ON who TO authenticated, anon;
INSERT INTO auth.users (id, email, instance_id, aud, role)
  SELECT id, mail, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'
  FROM who, LATERAL (VALUES (boss, 'boss@example.test'), (customer, 'Customer@example.test'), (other, 'other@example.test')) v(id, mail);
INSERT INTO public.profiles (id, email) SELECT id, mail
  FROM who, LATERAL (VALUES (boss, 'boss@example.test'), (customer, 'Customer@example.test'), (other, 'other@example.test')) v(id, mail)
  ON CONFLICT (id) DO NOTHING;
INSERT INTO public.user_roles (user_id, role) SELECT boss, 'admin' FROM who ON CONFLICT DO NOTHING;
INSERT INTO public.ebay_orders (user_id, ebay_order_id) SELECT v.id, 'test-' || n FROM who, LATERAL (VALUES (customer), (other)) v(id), generate_series(1, 3) n;
INSERT INTO public.listings (user_id, title) SELECT v.id, 'Test' FROM who, LATERAL (VALUES (customer), (other)) v(id);
INSERT INTO public.publishing_destinations (user_id, destination_type, name, api_key) SELECT customer, 'wordpress', 'Test', 'hidden-key' FROM who;
INSERT INTO public.checkout_sessions (user_id, email, status) SELECT customer, 'customer@example.test', s FROM who, LATERAL (VALUES ('pending'), ('completed')) v(s);
INSERT INTO public.audit_logs (user_id, action, entity_type) SELECT customer, 'test', 'user' FROM who;
INSERT INTO public.admin_audit_logs (admin_id, target_user_id, action) SELECT boss, customer, 'test' FROM who;

-- Every table that points at a person is in the list, or known not to be about a customer.
SELECT is((
  SELECT string_agg(c.table_name || '.' || c.column_name, ', ' ORDER BY 1)
  FROM information_schema.columns c JOIN information_schema.tables b USING (table_schema, table_name)
  WHERE c.table_schema = 'public' AND b.table_type = 'BASE TABLE'
    AND c.column_name IN ('user_id', 'owner_user_id', 'target_user_id', 'approved_by_user_id')
    AND NOT EXISTS (SELECT 1 FROM public.customer_tables() t WHERE t.name = c.table_name AND t.owner_column = c.column_name)
), NULL, 'no table with customer data is forgotten');
SELECT ok(NOT has_function_privilege('anon', 'public.delete_customer_admin(uuid,text,text)', 'EXECUTE') AND NOT has_function_privilege('authenticated', 'public.customer_tables()', 'EXECUTE'), 'signed-out visitors reach nothing');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true) FROM who;
SELECT throws_ok(format('SELECT public.start_customer_download_admin(%L)', customer), '42501', 'Unauthorized', 'a customer cannot download') FROM who;
SELECT throws_ok(format('SELECT public.customer_download_part_admin(%L, ''profiles'', 0, 10)', customer), '42501', 'Unauthorized', 'a customer cannot read a part') FROM who;
SELECT throws_ok(format('SELECT public.delete_customer_admin(%L, ''Customer@example.test'', ''because'')', customer), '42501', 'Unauthorized', 'a customer cannot delete') FROM who;

SELECT set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true) FROM who;
SELECT ok(public.is_admin(boss) AND public.has_role(boss, 'admin') AND NOT public.is_admin(customer), 'only the admin is an admin') FROM who;
RESET ROLE;
SELECT ok((SELECT bool_and(allowed) FROM public.feature_state(boss)), 'the admin keeps the product itself') FROM who;
SET LOCAL ROLE authenticated;
SELECT is((SELECT row_count FROM who, public.start_customer_download_admin(customer) WHERE name = 'ebay_orders'), 3::bigint, 'the download counts the orders');
SELECT is((SELECT jsonb_array_length(public.customer_download_part_admin(customer, 'ebay_orders', 2, 2)) FROM who), 1, 'parts continue where the last one ended');
RESET ROLE;
CREATE TEMP TABLE parts AS SELECT name FROM public.customer_tables() WHERE in_download;
GRANT SELECT ON parts TO authenticated;
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*) FROM who, parts, LATERAL public.customer_download_part_admin(customer, parts.name, 0, 10) part WHERE jsonb_typeof(part) = 'array'), (SELECT count(*) FROM parts), 'every part can be read');
SELECT ok((SELECT part::text NOT LIKE '%hidden-key%' AND part -> 0 ->> 'name' = 'Test' FROM who, LATERAL (SELECT public.customer_download_part_admin(customer, 'publishing_destinations', 0, 10) AS part) p), 'keys stay out');
SELECT throws_ok(format('SELECT public.customer_download_part_admin(%L, ''auth_codes'', 0, 10)', customer), '22023', 'Unknown part', 'only listed parts can be read') FROM who;

SELECT throws_ok(format('SELECT public.delete_customer_admin(%L, ''wrong@example.test'', ''because'')', customer), '22023', NULL, 'the email must match') FROM who;
SELECT throws_ok(format('SELECT public.delete_customer_admin(%L, ''boss@example.test'', ''because'')', boss), '42501', 'A team account cannot be deleted here.', 'admins stay') FROM who;
RESET ROLE;
INSERT INTO public.user_plans (user_id, status, stripe_subscription_id) SELECT customer, 'active', 'sub_test' FROM who ON CONFLICT (user_id) DO UPDATE SET status = 'active', stripe_subscription_id = 'sub_test';
SET LOCAL ROLE authenticated;
SELECT throws_ok(format('SELECT public.delete_customer_admin(%L, ''Customer@example.test'', ''because'')', customer), '55000', NULL, 'a running Stripe subscription stops it') FROM who;
RESET ROLE;
UPDATE public.user_plans SET status = 'canceled' WHERE user_id = (SELECT customer FROM who);
SET LOCAL ROLE authenticated;
SELECT public.delete_customer_admin(customer, ' customer@example.test ', 'they asked') FROM who;
RESET ROLE;

CREATE FUNCTION pg_temp.left_behind(p uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE t record; n bigint; found text := '';
BEGIN
  FOR t IN SELECT * FROM public.customer_tables() c WHERE c.on_delete = 'delete' LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE %I = $1', t.name, t.owner_column) INTO n USING p;
    IF n > 0 THEN found := found || t.name || ' '; END IF;
  END LOOP;
  RETURN found;
END $$;
SELECT is(pg_temp.left_behind(customer), '', 'nothing of the customer is left') FROM who;
SELECT is((SELECT count(*) FROM auth.users WHERE id = customer), 0::bigint, 'the login is gone') FROM who;
SELECT is((SELECT count(*) FROM public.ebay_orders WHERE user_id = other) + (SELECT count(*) FROM public.listings WHERE user_id = other), 4::bigint, 'other customers keep everything') FROM who;
SELECT is((SELECT string_agg(status, ',') FROM public.checkout_sessions WHERE email = 'customer@example.test'), 'completed', 'the payment stays, the unfinished checkout goes');
SELECT is((SELECT string_agg(action, ',' ORDER BY action) FROM public.admin_audit_logs WHERE target_user_id = customer), 'customer_data_downloaded,customer_deleted,test', 'the audit log stays') FROM who;
SELECT is((SELECT count(*) FROM public.audit_logs WHERE user_id = customer), 1::bigint, 'the older audit log too') FROM who;

SELECT * FROM finish();
ROLLBACK;
