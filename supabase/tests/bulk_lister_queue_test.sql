-- Run on a database with all migrations. Every change is rolled back.
BEGIN;
SELECT plan(57);

CREATE TEMP TABLE t AS SELECT
  (SELECT p.id FROM public.profiles p WHERE public.has_feature(p.id, 'bulk_lister') ORDER BY p.id LIMIT 1) AS u,
  (SELECT p.id FROM public.profiles p WHERE public.has_feature(p.id, 'bulk_lister') ORDER BY p.id OFFSET 1 LIMIT 1) AS other,
  '00000000-0000-4000-8000-00000000000a'::uuid AS a, '00000000-0000-4000-8000-00000000000b'::uuid AS b;
GRANT SELECT ON t TO authenticated;
DELETE FROM public.bulk_job_items i USING t WHERE i.user_id IN (t.u, t.other);
DELETE FROM public.bulk_queues q USING t WHERE q.user_id IN (t.u, t.other);
CREATE TEMP TABLE c (id uuid);

CREATE FUNCTION pg_temp.sign_in(p uuid) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', jsonb_build_object('sub', p, 'role', 'authenticated')::text, true);
  SELECT set_config('request.jwt.claim.sub', p::text, true);
$$;
CREATE FUNCTION pg_temp.az(n int) RETURNS text LANGUAGE sql AS $$ SELECT 'https://www.amazon.com/dp/B' || lpad(n::text, 9, '0') $$;
CREATE FUNCTION pg_temp.add(VARIADIC n int[]) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.bulk_add((SELECT jsonb_agg(jsonb_build_object('url', pg_temp.az(x))) FROM unnest(n) x)) $$;
CREATE FUNCTION pg_temp.item(n int) RETURNS public.bulk_job_items LANGUAGE sql AS $$
  SELECT i.* FROM public.bulk_job_items i, t WHERE i.user_id = t.u AND i.supplier_url = pg_temp.az(n) $$;
CREATE FUNCTION pg_temp.claim(w text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb; BEGIN
  UPDATE public.bulk_queues q SET next_item_at = NULL FROM t WHERE q.user_id = t.u;
  SELECT public.bulk_claim(t.u, CASE w WHEN 'a' THEN t.a ELSE t.b END) INTO r FROM t;
  DELETE FROM c; INSERT INTO c VALUES ((r ->> 'claimId')::uuid);
  RETURN r; END $$;
CREATE FUNCTION pg_temp.finish(outcome text, code text DEFAULT NULL, pause text DEFAULT NULL) RETURNS text LANGUAGE sql AS $$
  SELECT (public.bulk_finish(t.u, c.id, outcome, code, 'msg', '{"title":"T","ebayPrice":12.5}', pause)) ->> 'item' FROM t, c $$;
CREATE FUNCTION pg_temp.expire() RETURNS void LANGUAGE sql AS $$
  UPDATE public.bulk_queues q SET lease_until = now() - interval '1 second' FROM t WHERE q.user_id = t.u $$;

-- Who may do what
SELECT ok(NOT has_function_privilege('authenticated', 'public.' || f, 'EXECUTE'), 'sellers cannot call ' || f)
FROM unnest(ARRAY['bulk_claim(uuid,uuid,text[])', 'bulk_finish(uuid,uuid,text,text,text,jsonb,text)', 'bulk_before_draft(uuid,uuid)',
  'bulk_draft_created(uuid,uuid,text)', 'bulk_renew(uuid,uuid)', 'bulk_hold(uuid,text,text)', 'lock_bulk_queue(uuid)']) f;
SELECT ok(NOT has_function_privilege('anon', 'public.bulk_add(jsonb,text)', 'EXECUTE'), 'visitors cannot add');

SET LOCAL ROLE authenticated;
SELECT pg_temp.sign_in(u) FROM t;
SELECT throws_ok($$ INSERT INTO public.bulk_job_items (user_id, supplier_url) SELECT u, 'https://x.invalid' FROM t $$, '42501', NULL, 'no direct inserts');
SELECT throws_ok($$ UPDATE public.bulk_job_items SET status = 'queued' $$, '42501', NULL, 'no direct updates');
SELECT throws_ok($$ UPDATE public.bulk_queues SET state = 'running' $$, '42501', NULL, 'the queue row is read only');

-- Adding
SELECT is(public.bulk_add(jsonb_build_array(
  jsonb_build_object('url', pg_temp.az(1), 'title', 'Chair', 'price', 1299, 'sku', 'S1'),
  jsonb_build_object('url', pg_temp.az(1)),
  jsonb_build_object('url', 'https://www.amazon.de/dp/B000000001'),
  jsonb_build_object('url', 'https://www.amazon.com.evil.example/dp/B000000001'),
  jsonb_build_object('url', pg_temp.az(9), 'price', -5),
  jsonb_build_object('url', 'https://www.walmart.com/ip/Lamp/77'),
  jsonb_build_object('url', 'https://www.aliexpress.com/item/1005.html')), 'csv') - 'refused',
  '{"added":3,"waiting":3,"limit":200}'::jsonb, 'good links are added once, the rest are refused');
SELECT is((pg_temp.item(1)).draft_overrides, '{"title":"Chair","price":1299,"sku":"S1"}'::jsonb, 'with the seller''s own values');
SELECT is((SELECT string_agg(supplier || ':' || supplier_item_id, ',' ORDER BY position) FROM public.bulk_job_items), 'amazon:B000000001,walmart:77,aliexpress:1005', 'in the order they were given');
SELECT is((public.bulk_add((SELECT jsonb_agg(jsonb_build_object('url', pg_temp.az(x))) FROM generate_series(1000, 1250) x))) ->> 'added', '197', 'at most 200 wait');
SELECT is(public.bulk_remove(ARRAY(SELECT id FROM public.bulk_job_items WHERE supplier_url <> pg_temp.az(1))), 199, 'waiting items can be removed');

SELECT pg_temp.sign_in(other) FROM t;
SELECT is((SELECT count(*) FROM public.bulk_job_items), 0::bigint, 'another seller sees nothing');
RESET ROLE;
CREATE TEMP TABLE first_id AS SELECT (pg_temp.item(1)).id; GRANT SELECT ON first_id TO authenticated;
SET LOCAL ROLE authenticated;
SELECT is(public.bulk_remove(ARRAY(SELECT id FROM first_id)), 0, 'and removes nothing');
SELECT ok(NOT public.bulk_edit((SELECT id FROM first_id), 'x', 1, 'x'), 'and edits nothing');

-- Starting
SELECT pg_temp.sign_in(u) FROM t;
SELECT throws_ok('SELECT public.bulk_start()', 'P0001', 'rules_not_accepted', 'the eBay rules come first');
SELECT is((public.bulk_start(true, 1)).interval_seconds, 10, 'the shortest pause is 10 seconds');
SELECT is((public.bulk_start()).state, 'running', 'the rules are asked once');
SELECT is(pg_temp.add(2, 3, 4) ->> 'added', '3', 'links can be added while it runs');
RESET ROLE;

-- One browser at a time
SELECT is(pg_temp.claim('a') -> 'item' ->> 'url', pg_temp.az(1), 'browser A gets the first item');
SELECT is((SELECT public.bulk_claim(u, b) ->> 'status' FROM t), 'busy', 'browser B waits');
SELECT is((SELECT public.bulk_claim(u, a) ->> 'status' FROM t), 'busy', 'and A gets no second item');
SELECT ok(public.bulk_remove('{}') IS NOT NULL, 'the queue is not stuck');
SELECT ok((SELECT public.bulk_renew(u, c.id) FROM t, c), 'A can go on');
SELECT ok((SELECT public.bulk_before_draft(u, c.id) FROM t, c), 'A may ask eBay for a draft');
SELECT ok(NOT (SELECT public.bulk_before_draft(u, c.id) FROM t, c), 'but only once');
SELECT ok((SELECT public.bulk_draft_created(u, c.id, '555') FROM t, c), 'the draft number is kept');
SELECT is(pg_temp.finish('listed'), 'listed', 'saved');
SELECT is(pg_temp.finish('failed', 'unexpected'), 'listed', 'a second answer changes nothing');
SELECT is(((pg_temp.item(1)).ebay_draft_id, (pg_temp.item(1)).ebay_price)::text, '(555,12.50)', 'with its draft number and price');
SELECT is((SELECT public.bulk_claim(u, b) ->> 'status' FROM t), 'wait', 'the pause between items counts for every browser');

-- Contact lost before eBay
SELECT is(pg_temp.claim('b') -> 'item' ->> 'url', pg_temp.az(2), 'browser B gets the next item');
CREATE TEMP TABLE old AS SELECT * FROM c; SELECT pg_temp.expire();
SELECT is(pg_temp.claim('a') -> 'item' ->> 'url', pg_temp.az(2), 'silent for three minutes: A gets it');
SELECT ok(NOT (SELECT public.bulk_before_draft(u, old.id) FROM t, old), 'B wakes up and may not contact eBay');
SELECT is((SELECT public.bulk_finish(u, old.id, 'listed', NULL, NULL) ->> 'status' FROM t, old), 'lost', 'nor save');
SELECT pg_temp.expire(); SELECT pg_temp.claim('a'); SELECT pg_temp.expire();
SELECT is(pg_temp.claim('a') -> 'item' ->> 'url', pg_temp.az(3), 'after three tries it moves on');
SELECT is((pg_temp.item(2)).status, 'failed', 'and says so');

-- Contact lost after eBay was asked
SELECT public.bulk_before_draft(u, c.id) FROM t, c; TRUNCATE old; INSERT INTO old SELECT * FROM c; SELECT pg_temp.expire();
SELECT is(pg_temp.claim('b') -> 'item' ->> 'url', pg_temp.az(4), 'the queue goes on');
SELECT is((pg_temp.item(3)).status, 'needs_check', 'the item is never tried again by itself');
SET LOCAL ROLE authenticated;
SELECT is(public.bulk_retry(ARRAY(SELECT id FROM public.bulk_job_items WHERE status = 'needs_check')), 0, 'nor by Try again');
SELECT is(pg_temp.add(3) ->> 'added', '0', 'nor by adding the link again');
RESET ROLE;
SELECT is((SELECT public.bulk_finish(u, old.id, 'listed', NULL, NULL, '{"draftId":"777"}') ->> 'item' FROM t, old), 'listed', 'a late yes from the first browser counts');
SELECT ok((SELECT q.lease_until > now() FROM public.bulk_queues q, t WHERE q.user_id = t.u), 'without disturbing the browser that works now');
SELECT public.bulk_before_draft(u, c.id) FROM t, c;
SELECT is(pg_temp.finish('failed', 'photos'), 'needs_check', 'a failure after eBay was asked is never "failed"');
SET LOCAL ROLE authenticated;
SELECT ok(public.bulk_resolve((SELECT id FROM public.bulk_job_items WHERE status = 'needs_check'), false), 'the seller says it is not there');
RESET ROLE;
SELECT is((pg_temp.item(4)).status, 'queued', 'now it may be tried again');

-- Pauses
SELECT pg_temp.claim('a');
SELECT is(pg_temp.finish('requeue', 'captcha', 'captcha'), 'queued', 'a CAPTCHA keeps the item');
SELECT is((SELECT public.bulk_claim(u, a) FROM t), '{"status":"paused","code":"captcha"}'::jsonb, 'and stops the queue');
SELECT is((pg_temp.item(4)).attempts, 0, 'without using up a try');
SET LOCAL ROLE authenticated; SELECT public.bulk_start(); SELECT pg_temp.add(11, 12, 13, 14, 15); RESET ROLE;
DO $$ BEGIN FOR n IN 1..5 LOOP PERFORM pg_temp.claim('a'); PERFORM pg_temp.finish('failed', CASE n % 2 WHEN 0 THEN 'page_failed' ELSE 'unexpected' END); END LOOP; END $$;
SELECT is((SELECT public.bulk_claim(u, a) ->> 'code' FROM t), 'repeated_errors', 'the same trouble five times stops the queue');
SET LOCAL ROLE authenticated; SELECT public.bulk_start(); RESET ROLE;
SELECT is((SELECT public.bulk_claim(u, a, '{amazon}') ->> 'code' FROM t), 'supplier_paused', 'only a paused supplier is left');
SET LOCAL ROLE authenticated; SELECT public.bulk_start(); RESET ROLE;
SELECT pg_temp.claim('a'); SELECT pg_temp.finish('skipped', 'duplicate');
SELECT is(pg_temp.claim('a') ->> 'status', 'idle', 'an empty queue ends by itself');
SET LOCAL ROLE authenticated; SELECT pg_temp.add(20); SELECT public.bulk_start(); RESET ROLE;
SELECT is((SELECT string_agg(pg_temp.claim('a') ->> 'status' || pg_temp.finish('requeue', 'interrupted'), ',') FROM generate_series(1, 3)), 'itemqueued,itemqueued,itemfailed', 'an item that keeps being interrupted ends after three tries');

SELECT * FROM finish();
ROLLBACK;
