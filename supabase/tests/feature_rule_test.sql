-- One feature rule: plan, exception for one customer, end date, pause, notices.
-- Run with: supabase test db
BEGIN;
SET LOCAL lock_timeout = '3s';
SELECT plan(24);

CREATE TEMP TABLE t (who text PRIMARY KEY, id uuid);
GRANT SELECT ON t TO authenticated;
INSERT INTO t VALUES ('admin', gen_random_uuid()), ('pro', gen_random_uuid()), ('starter', gen_random_uuid()),
  ('trial', gen_random_uuid()), ('ended', gen_random_uuid()), ('none', gen_random_uuid());
INSERT INTO auth.users (id, email, aud, role)
  SELECT id, who || '-' || id || '@feature-test.invalid', 'authenticated', 'authenticated' FROM t;
INSERT INTO public.profiles (id, email) SELECT id, who || '@feature-test.invalid' FROM t ON CONFLICT (id) DO NOTHING;
UPDATE public.plans SET feature_flags = '{"bulk_lister":true,"price_monitoring":true,"top_selling_products":true,"ai_product_research":true,"profitable_products":true}' WHERE name = 'pro';
UPDATE public.plans SET feature_flags = '{"bulk_lister":true,"price_monitoring":true,"top_selling_products":true,"ai_product_research":false,"profitable_products":false}' WHERE name = 'starter';
UPDATE public.profiles p SET payment_status = 'paid', subscription_status = 'active',
    plan_id = (SELECT id FROM public.plans WHERE name = CASE t.who WHEN 'ended' THEN 'trial' ELSE t.who END)
  FROM t WHERE t.id = p.id AND t.who IN ('pro', 'starter', 'trial', 'ended');
DELETE FROM public.user_plans WHERE user_id IN (SELECT id FROM t);
INSERT INTO public.user_plans (user_id, plan_id, status, trial_end, current_period_end)
  SELECT p.id, p.plan_id, CASE WHEN t.who IN ('trial', 'ended') THEN 'trialing' ELSE 'active' END,
    CASE t.who WHEN 'trial' THEN now() + interval '3 days' WHEN 'ended' THEN now() - interval '1 day' END,
    CASE t.who WHEN 'ended' THEN now() - interval '1 day' ELSE now() + interval '3 days' END
  FROM t JOIN public.profiles p ON p.id = t.id WHERE t.who IN ('pro', 'starter', 'trial', 'ended');
INSERT INTO public.user_roles (user_id, role) SELECT id, 'admin' FROM t WHERE who = 'admin' ON CONFLICT DO NOTHING;
INSERT INTO public.profitable_products (title, price, is_must_sell) VALUES ('feature-test normal', 10, false), ('feature-test must', 10, true);
INSERT INTO public.notices (title, content, target_audience, target_plan_id) VALUES
  ('ft-all', 'x', 'all', NULL), ('ft-paid', 'x', 'paid', NULL), ('ft-trial', 'x', 'trial', NULL), ('ft-free', 'x', 'free', NULL),
  ('ft-pro', 'x', 'plan', (SELECT id FROM public.plans WHERE name = 'pro'));

CREATE FUNCTION pg_temp.can(p_who text, p_key text) RETURNS boolean LANGUAGE sql AS
  $$ SELECT public.has_feature((SELECT id FROM t WHERE who = p_who), p_key) $$;
CREATE FUNCTION pg_temp.sign_in(p_who text) RETURNS void LANGUAGE sql AS
  $$ SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT id FROM t WHERE who = p_who), 'role', 'authenticated')::text, true) $$;
CREATE FUNCTION pg_temp.titles() RETURNS text LANGUAGE sql AS
  $$ SELECT string_agg(title, ',' ORDER BY title) FROM public.profitable_products WHERE title LIKE 'feature-test %' $$;
CREATE FUNCTION pg_temp.notices() RETURNS text LANGUAGE sql AS
  $$ SELECT string_agg(title, ',' ORDER BY title) FROM public.notices WHERE title LIKE 'ft-%' $$;

SELECT ok(pg_temp.can('pro', 'profitable_products'), 'pro has profitable products');
SELECT ok(NOT pg_temp.can('starter', 'profitable_products'), 'starter does not');
SELECT ok(pg_temp.can('starter', 'top_selling_products'), 'starter has top selling');
SELECT ok(pg_temp.can('trial', 'bulk_lister') AND pg_temp.can('trial', 'ai_writer'), 'a running trial has its features');
SELECT ok(NOT pg_temp.can('ended', 'bulk_lister'), 'an ended trial has none');
SELECT ok(NOT pg_temp.can('none', 'ebay_listing_create'), 'no plan, no listing');
SELECT ok(pg_temp.can('admin', 'profitable_products'), 'an admin has everything');
SELECT ok(NOT public.has_feature(gen_random_uuid(), 'bulk_lister') AND NOT pg_temp.can('pro', 'no_such_feature'), 'unknown customer or feature is off');

SET LOCAL ROLE authenticated;
SELECT pg_temp.sign_in('pro');
SELECT is(pg_temp.titles(), 'feature-test must,feature-test normal', 'pro reads every product');
SELECT is(pg_temp.notices(), 'ft-all,ft-paid,ft-pro', 'pro notices');
SELECT pg_temp.sign_in('starter');
SELECT is(pg_temp.titles(), 'feature-test must', 'starter reads only top sellers');
SELECT is(pg_temp.notices(), 'ft-all,ft-paid', 'starter notices');
SELECT is(public.my_features() ->> 'profitable_products', 'off', 'the page is told it is off');
SELECT throws_ok($$ SELECT public.set_user_feature_admin(auth.uid(), 'profitable_products', true, NULL, 'x') $$, 'P0001', 'Unauthorized', 'a customer cannot give themself a feature');
SELECT pg_temp.sign_in('trial');
SELECT is(pg_temp.notices(), 'ft-all,ft-trial', 'trial notices');
SELECT pg_temp.sign_in('none');
SELECT is(pg_temp.notices(), 'ft-all,ft-free', 'notices without a plan');

SELECT pg_temp.sign_in('admin');
SELECT throws_ok($$ SELECT public.set_user_feature_admin((SELECT id FROM t WHERE who = 'starter'), 'profitable_products', true, now() - interval '1 day', 'x') $$, 'P0001', 'The end date must be in the future.', 'an end date in the past is refused');
SELECT public.set_user_feature_admin((SELECT id FROM t WHERE who = 'starter'), 'profitable_products', true, now() + interval '7 days', 'test');
SELECT pg_temp.sign_in('starter');
SELECT is(pg_temp.titles(), 'feature-test must,feature-test normal', 'seven days of extra access work');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.admin_audit_logs WHERE target_user_id = (SELECT id FROM t WHERE who = 'starter')), 1, 'the change is in the audit log');
UPDATE public.feature_overrides SET expires_at = now() - interval '1 second' WHERE user_id = (SELECT id FROM t WHERE who = 'starter');
SELECT ok(NOT pg_temp.can('starter', 'profitable_products'), 'and stop by themselves');

SET LOCAL ROLE authenticated;
SELECT pg_temp.sign_in('admin');
SELECT public.set_feature_paused_admin('profitable_products', true, 'test');
RESET ROLE;
SELECT ok(NOT pg_temp.can('pro', 'profitable_products'), 'a pause stops pro too');
SELECT ok(pg_temp.can('admin', 'profitable_products'), 'but not an admin');
UPDATE public.profiles SET account_status = 'Suspended' WHERE id = (SELECT id FROM t WHERE who = 'pro');
SELECT ok(NOT pg_temp.can('pro', 'bulk_lister'), 'a suspended account has nothing');

SET LOCAL ROLE authenticated;
SELECT pg_temp.sign_in('ended');
SELECT throws_ok($$ INSERT INTO public.bulk_job_items (user_id, supplier_url) VALUES (auth.uid(), 'https://example.invalid') $$, '42501', NULL, 'the queue refuses items without the bulk lister');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
