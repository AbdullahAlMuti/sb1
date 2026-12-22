BEGIN;
SELECT plan(23);

CREATE TEMP TABLE who AS
SELECT
  (SELECT user_id FROM public.user_roles WHERE role = 'admin' LIMIT 1) AS admin_id,
  (SELECT p.id FROM public.profiles p WHERE NOT public.is_admin(p.id) AND public.current_plan_id(p.id) IS NOT NULL LIMIT 1) AS customer_id;
ALTER TABLE who ADD COLUMN plan_id uuid, ADD COLUMN other_plan uuid;
UPDATE who SET plan_id = public.current_plan_id(customer_id);
UPDATE who SET other_plan = (SELECT id FROM public.plans WHERE id <> who.plan_id LIMIT 1);
GRANT SELECT ON who TO authenticated, anon;

SELECT ok(NOT has_function_privilege('anon', 'public.save_app_config_admin(text,jsonb,timestamptz)', 'EXECUTE'), 'signed-out visitors cannot save settings');
SELECT ok(NOT has_function_privilege('authenticated', 'public.listing_templates_for(uuid)', 'EXECUTE'), 'customers cannot ask for another customer');
SELECT ok(NOT has_function_privilege('authenticated', 'public.record_ai_result(text)', 'EXECUTE'), 'customers cannot raise warnings');
SELECT ok(NOT has_table_privilege('anon', 'public.app_config', 'SELECT') AND NOT has_table_privilege('authenticated', 'public.app_config', 'UPDATE'), 'settings are read only, and only for signed-in users');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT customer_id FROM who), 'role', 'authenticated')::text, true);
SELECT is((SELECT count(*) FROM public.app_config), 3::bigint, 'a customer reads the settings');
SELECT is((SELECT count(*) FROM public.listing_templates), 0::bigint, 'a customer does not read the template table');
SELECT is((SELECT string_agg(id || allowed, ',') FROM public.my_listing_templates()), 'default-professionaltrue', 'a customer gets the default template');
SELECT is((SELECT count(*) FROM public.admin_alerts), 0::bigint, 'a customer reads no warnings');
SELECT throws_ok('SELECT public.save_app_config_admin(''ebay_menu'', ''[]'', now())', '42501', 'Unauthorized', 'a customer cannot save settings');
SELECT throws_ok('SELECT public.save_listing_template_admin(NULL, ''{}'', NULL)', '42501', 'Unauthorized', 'a customer cannot save templates');

SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT admin_id FROM who), 'role', 'authenticated')::text, true);
SELECT throws_ok('SELECT public.save_app_config_admin(''ebay_menu'', ''[{"key":"orders","label":"","hidden":false}]'', (SELECT updated_at FROM public.app_config WHERE key = ''ebay_menu''))', '22023', NULL, 'a page needs a name');
SELECT throws_ok('SELECT public.save_app_config_admin(''pricing_defaults'', (SELECT value || ''{"minimumProfit": -1}'' FROM public.app_config WHERE key = ''pricing_defaults''), (SELECT updated_at FROM public.app_config WHERE key = ''pricing_defaults''))', '22023', NULL, 'a price cannot be negative');
SELECT throws_ok('SELECT public.save_app_config_admin(''extension'', ''{"minimumVersion":"latest","pausedSuppliers":[]}'', (SELECT updated_at FROM public.app_config WHERE key = ''extension''))', '22023', NULL, 'a version is made of numbers');
SELECT throws_ok('SELECT public.save_app_config_admin(''extension'', ''{"minimumVersion":"1.5.0","pausedSuppliers":[]}'', now() - interval ''1 day'')', 'P0001', 'changed_elsewhere', 'an outdated form cannot overwrite');
SELECT public.save_app_config_admin('extension', '{"minimumVersion":"1.5.0","pausedSuppliers":["walmart"]}', (SELECT updated_at FROM public.app_config WHERE key = 'extension'));
SELECT is((SELECT value ->> 'minimumVersion' FROM public.app_config WHERE key = 'extension'), '1.5.0', 'an admin saves');
SELECT is((SELECT old_value::jsonb ->> 'minimumVersion' FROM public.admin_audit_logs WHERE entity_type = 'app_config' AND entity_id = 'extension' ORDER BY created_at DESC LIMIT 1), '1.0.0', 'the old value is kept');

SELECT throws_ok('SELECT public.save_listing_template_admin(NULL, ''{"name":"X","html":"<p>no place</p>"}'', NULL)', '23514', NULL, 'a template needs a place for the description');
SELECT throws_ok('SELECT public.save_listing_template_admin(NULL, ''{"name":"X","html":"{description}<img src=x onerror=alert(1)>"}'', NULL)', '23514', NULL, 'a template cannot hold code');
SELECT throws_ok('SELECT public.save_listing_template_admin(''default-professional'', (SELECT to_jsonb(t) || ''{"is_default":false}'' FROM public.listing_templates t), (SELECT updated_at FROM public.listing_templates))', '22023', 'Make another template the default first.', 'there is always a default');
SELECT public.save_listing_template_admin(NULL, jsonb_build_object('name', 'Mine', 'html', '<b>{description}</b>', 'is_active', true, 'plan_ids', jsonb_build_array(plan_id)), NULL) FROM who;
SELECT public.save_listing_template_admin(NULL, jsonb_build_object('name', 'Other', 'html', '<b>{description}</b>', 'is_active', true, 'plan_ids', jsonb_build_array(other_plan)), NULL) FROM who;
RESET ROLE;

SELECT is(
  (SELECT string_agg(l.name, ',' ORDER BY l.name) FROM who, public.listing_templates_for(who.customer_id) t JOIN public.listing_templates l ON l.id = t.id),
  'Default Professional Template,Mine', 'the extension gets the default and the templates of the plan');
SELECT is((SELECT t.id FROM who, public.listing_templates_for(who.customer_id) t LIMIT 1), 'default-professional', 'the default comes first');

SELECT public.record_ai_result('limit');
SELECT public.record_ai_result('key');
SELECT is((SELECT message || (metadata ->> 'count') FROM public.admin_alerts WHERE alert_type = 'ai_writing' AND status = 'open'), 'key2', 'failures share one warning');
SELECT public.record_ai_result(NULL);
SELECT is((SELECT count(*) FROM public.admin_alerts WHERE alert_type = 'ai_writing' AND status = 'open'), 0::bigint, 'the next text that works closes it');

SELECT * FROM finish();
ROLLBACK;
