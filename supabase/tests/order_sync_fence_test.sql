BEGIN;
SELECT plan(24);

-- A customer without orders; every change is rolled back.
CREATE TEMP TABLE t AS
SELECT p.id AS u, '00000000-0000-4000-8000-00000000000a'::uuid AS a, '00000000-0000-4000-8000-00000000000b'::uuid AS b
FROM public.profiles p WHERE NOT EXISTS (SELECT 1 FROM public.ebay_orders o WHERE o.user_id = p.id) LIMIT 1;
DELETE FROM public.user_ebay_settings s USING t WHERE s.user_id = t.u;
CREATE TEMP TABLE o1 AS SELECT '[{"ebay_order_id":"99-00000-00001","sales_record_number":"7","buyer_name":"A","total_amount":5.5,"quantity":1,"currency":"USD","order_status":"paid","platform":"eBay","shipping_address":{"city":"X"},"order_date":"2026-12-01T00:00:00Z"}]'::jsonb AS j;

SELECT ok(NOT has_function_privilege('authenticated', 'public.save_ebay_orders(uuid,uuid,jsonb,jsonb)', 'EXECUTE'), 'customers cannot call save');
SELECT ok(NOT has_function_privilege('anon', 'public.save_ebay_orders(uuid,uuid,jsonb,jsonb)', 'EXECUTE'), 'visitors cannot call save');
SELECT ok(NOT has_function_privilege('authenticated', 'public.begin_order_sync(uuid,boolean,timestamptz,uuid)', 'EXECUTE'), 'customers cannot call begin');

SELECT is((SELECT public.begin_order_sync(p_user_id => u, p_manual => true, p_due_since => null, p_run_id => a) FROM t), (SELECT jsonb_build_object('status','started','runId',a) FROM t), 'the browser names its run');
SELECT is((SELECT public.begin_order_sync(p_user_id => u, p_manual => true, p_due_since => null, p_run_id => b)->>'status' FROM t), 'busy', 'a second run waits');
SELECT is((SELECT public.save_ebay_orders(u, b, j, '[]')->>'status' FROM t, o1), 'lost', 'a run without the lease is refused');
SELECT is((SELECT count(*) FROM public.ebay_orders o, t WHERE o.user_id = t.u), 0::bigint, 'and wrote nothing');

SELECT is((SELECT public.save_ebay_orders(u, a, j, '[]') FROM t, o1), '{"status":"saved","added":1,"updated":0,"failed":0,"exists":[]}'::jsonb, 'the running sync saves');
SELECT is((SELECT row(o.sales_record_number, o.total_amount, o.shipping_address->>'city', o.deleted_at)::text FROM public.ebay_orders o, t WHERE o.user_id = t.u), '(7,5.50,X,)', 'with the right values');
SELECT is((SELECT public.save_ebay_orders(u, a, j, '[]')->'exists' FROM t, o1), '["99-00000-00001"]'::jsonb, 'an order saved a moment ago is reported, not doubled');

UPDATE public.user_ebay_settings s SET sync_lease_until = now() + interval '1 second' FROM t WHERE s.user_id = t.u;
SELECT is((SELECT public.save_ebay_orders(u, a, '[]', jsonb_build_array(jsonb_build_object('id', o.id, 'order_status', 'shipped', 'tracking_number', '940')))->>'updated' FROM t, public.ebay_orders o WHERE o.user_id = t.u), '1', 'changes are saved');
SELECT is((SELECT row(o.order_status, o.tracking_number, o.buyer_name)::text FROM public.ebay_orders o, t WHERE o.user_id = t.u), '(shipped,940,A)', 'fields that were not sent stay');
SELECT ok((SELECT s.sync_lease_until > now() + interval '4 minutes' FROM public.user_ebay_settings s, t WHERE s.user_id = t.u), 'each batch extends the lease');

SELECT is((SELECT (r->>'added') || (r->>'failed') FROM (SELECT public.save_ebay_orders(u, a, '[{"ebay_order_id":"99-00000-00002","quantity":"many"},{"ebay_order_id":"99-00000-00003","quantity":2}]', '[]') r FROM t) x), '11', 'one bad order does not block the others');

CREATE TEMP TABLE other AS SELECT o.id, o.order_status FROM public.ebay_orders o, t WHERE o.user_id <> t.u LIMIT 1;
SELECT is((SELECT public.save_ebay_orders(u, a, '[]', jsonb_build_array(jsonb_build_object('id', other.id, 'order_status', 'x')))->>'failed' FROM t, other), '1', 'another seller''s order is refused');
SELECT ok((SELECT o.order_status IS NOT DISTINCT FROM other.order_status FROM public.ebay_orders o JOIN other USING (id)), 'and stays as it was');
CREATE TEMP TABLE spoof AS SELECT public.save_ebay_orders(u, a, jsonb_build_array(jsonb_build_object('ebay_order_id','99-00000-00009','user_id', o.user_id)), '[]') FROM t, public.ebay_orders o JOIN other USING (id);
SELECT is((SELECT n.user_id FROM public.ebay_orders n WHERE n.ebay_order_id = '99-00000-00009'), (SELECT u FROM t), 'a user id inside an order is ignored');

-- Computer A sleeps, its lease runs out, computer B takes over, A wakes up.
UPDATE public.user_ebay_settings s SET sync_lease_until = now() - interval '1 minute' FROM t WHERE s.user_id = t.u;
SELECT is((SELECT public.begin_order_sync(u, true, null, b)->>'status' FROM t), 'started', 'an expired run can be taken over');
SELECT is((SELECT public.save_ebay_orders(u, a, j, '[]')->>'status' FROM t, o1), 'lost', 'the old run cannot write any more');
SELECT ok(NOT (SELECT public.finish_order_sync(u, a, null, null) FROM t), 'nor end the new run');
SELECT is((SELECT s.sync_run_id FROM public.user_ebay_settings s, t WHERE s.user_id = t.u), (SELECT b FROM t), 'the new run goes on');

-- Chrome stopped the extension: it ends its own run and starts again at once.
SELECT ok((SELECT public.finish_order_sync(u, b, 'stopped', null) FROM t), 'a cut-off run can be ended');
SELECT is((SELECT public.begin_order_sync(u, true, null, a)->>'status' FROM t), 'started', 'and the next one starts at once');
SELECT is((SELECT public.save_ebay_orders(u, null, '[{"ebay_order_id":"99-00000-00004"}]', '[]')->>'status' FROM t), 'saved', 'saves without a run still work for older extensions');

SELECT * FROM finish();
ROLLBACK;
