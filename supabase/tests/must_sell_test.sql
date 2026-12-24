-- Run on a database with all migrations. Every change is rolled back.
BEGIN;
SELECT plan(208);

CREATE TEMP TABLE t AS SELECT s[1] AS u, s[2] AS other,
  (SELECT p.id FROM public.profiles p WHERE public.has_feature(p.id, 'bulk_lister') AND NOT public.has_feature(p.id, 'top_selling_products') ORDER BY p.id LIMIT 1) AS bulk_only,
  (SELECT r.user_id FROM public.user_roles r WHERE r.role = 'admin' ORDER BY r.user_id LIMIT 1) AS admin,
  '00000000-0000-4000-8000-00000000000a'::uuid AS a, '00000000-0000-4000-8000-00000000000b'::uuid AS b
FROM (SELECT array_agg(p.id ORDER BY p.id) AS s FROM public.profiles p
  WHERE public.has_feature(p.id, 'bulk_lister') AND public.has_feature(p.id, 'top_selling_products') AND NOT public.is_admin(p.id)) x;
GRANT SELECT ON t TO authenticated;
DELETE FROM public.bulk_job_items i USING t WHERE i.user_id IN (t.u, t.other);
DELETE FROM public.bulk_queues q USING t WHERE q.user_id IN (t.u, t.other);
DELETE FROM public.must_sell_products;
UPDATE public.must_sell_settings SET check_hours = 12, worker_id = NULL, next_page_at = NULL, last_worked_at = NULL, pause_code = NULL, pause_message = NULL;
CREATE TEMP TABLE c (id uuid); -- the claim of the last page handed out

CREATE FUNCTION pg_temp.sign_in(p uuid) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', jsonb_build_object('sub', p, 'role', 'authenticated')::text, true);
  SELECT set_config('request.jwt.claim.sub', p::text, true);
$$;
CREATE FUNCTION pg_temp.az(n int) RETURNS text LANGUAGE sql AS $$ SELECT 'https://www.amazon.com/dp/B' || lpad(n::text, 9, '0') $$;
CREATE FUNCTION pg_temp.p(n int) RETURNS public.must_sell_products LANGUAGE sql AS $$
  SELECT m.* FROM public.must_sell_products m WHERE m.url = pg_temp.az(n) $$;
-- The seller's items for product n, newest first.
CREATE FUNCTION pg_temp.item(n int) RETURNS public.bulk_job_items LANGUAGE sql AS $$
  SELECT i.* FROM public.bulk_job_items i, t WHERE i.user_id = t.u AND i.supplier_item_id = right(pg_temp.az(n), 10) ORDER BY i.created_at DESC LIMIT 1 $$;
-- The pause between pages is over; what does this computer get?
CREATE FUNCTION pg_temp.claim(w text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb; BEGIN
  UPDATE public.must_sell_settings SET next_page_at = NULL;
  SELECT public.must_sell_claim(CASE w WHEN 'a' THEN t.a ELSE t.b END) INTO r FROM t;
  DELETE FROM c; INSERT INTO c VALUES ((r ->> 'claimId')::uuid);
  RETURN r; END $$;
CREATE FUNCTION pg_temp.reading(p numeric, p_max numeric DEFAULT NULL, p_stock text DEFAULT 'in_stock') RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('title', 'Chair', 'images', jsonb_build_array('https://x/1.jpg', 'https://x/2.jpg'), 'supplierIds', jsonb_build_array('B0CHILD001'),
    'priceMin', p, 'priceMax', coalesce(p_max, p), 'shippingCost', NULL, 'stockState', p_stock, 'stockCount', NULL,
    'rating', 4.6, 'reviewCount', 120, 'variationCount', 3) $$;
CREATE FUNCTION pg_temp.save(p numeric, p_max numeric DEFAULT NULL, p_stock text DEFAULT 'in_stock') RETURNS text LANGUAGE sql AS $$
  SELECT public.must_sell_save(t.a, c.id, pg_temp.reading(p, p_max, p_stock)) FROM t, c $$;
CREATE FUNCTION pg_temp.problem(code text) RETURNS text LANGUAGE sql AS $$
  SELECT public.must_sell_problem(t.a, c.id, code, 'msg') FROM t, c $$;
-- Makes product n the only one that is due, and hands it out.
CREATE FUNCTION pg_temp.take(n int) RETURNS void LANGUAGE sql AS $$
  UPDATE public.must_sell_products SET next_check_at = CASE WHEN url = pg_temp.az(n) THEN now() ELSE now() + interval '1 day' END;
  SELECT pg_temp.claim('a') $$;
-- Product n is on the page, in stock.
CREATE FUNCTION pg_temp.showing(n int) RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.must_sell_products (supplier, supplier_item_id, url, position, title, price_min, price_max, stock_state, status, last_checked_at, next_check_at)
  VALUES ('amazon', right(pg_temp.az(n), 10), pg_temp.az(n), n, 'P' || n, 20, 20, 'in_stock', 'showing', now(), now() + interval '12 hours') $$;
CREATE FUNCTION pg_temp.bulk() RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb; BEGIN
  UPDATE public.bulk_queues q SET next_item_at = NULL FROM t WHERE q.user_id = t.u;
  SELECT public.bulk_claim(t.u, t.a) INTO r FROM t;
  DELETE FROM c; INSERT INTO c VALUES ((r ->> 'claimId')::uuid);
  RETURN r; END $$;
CREATE FUNCTION pg_temp.finish(outcome text) RETURNS text LANGUAGE sql AS $$
  SELECT (public.bulk_finish(t.u, c.id, outcome, NULL, NULL)) ->> 'item' FROM t, c $$;
CREATE TEMP TABLE id (n int, id uuid); GRANT SELECT ON id TO authenticated;
CREATE FUNCTION pg_temp.ids(VARIADIC n int[]) RETURNS uuid[] LANGUAGE sql AS $$
  SELECT array_agg((SELECT id.id FROM id WHERE id.n = x) ORDER BY o) FROM unnest(n) WITH ORDINALITY u(x, o) $$;

-- Who may do what
SELECT ok(NOT has_function_privilege('authenticated', 'public.' || f, 'EXECUTE') AND NOT has_function_privilege('anon', 'public.' || f, 'EXECUTE')
  AND has_function_privilege('service_role', 'public.' || f, 'EXECUTE'), 'only the server calls ' || f)
FROM unnest(ARRAY['must_sell_switch(uuid,boolean)', 'must_sell_claim(uuid)', 'must_sell_save(uuid,uuid,jsonb)', 'must_sell_problem(uuid,uuid,text,text)',
  'must_sell_visible(public.must_sell_products)', 'must_sell_drop_waiting(uuid)', 'must_sell_sellers(public.must_sell_products)', 'must_sell_page(uuid)', 'must_sell_own_listing(uuid,public.must_sell_products)']) f;
SELECT ok(NOT has_function_privilege('anon', 'public.' || f, 'EXECUTE'), 'visitors cannot call ' || f)
FROM unnest(ARRAY['must_sell_list(uuid[],boolean)', 'must_sell_add(text[])', 'must_sell_edit(uuid,text)', 'must_sell_admin()', 'must_sell_set_hours(integer)', 'must_sell_continue()']) f;
SELECT ok(NOT has_table_privilege('anon', 'public.' || n, 'SELECT'), 'visitors cannot read ' || n) FROM unnest(ARRAY['must_sell_products', 'must_sell_settings']) n;
SELECT ok(has_table_privilege('service_role', 'public.' || n, 'SELECT'), 'the server reads ' || n) FROM unnest(ARRAY['must_sell_products', 'must_sell_settings']) n;

SELECT pg_temp.showing(1);
SET LOCAL ROLE authenticated;
SELECT pg_temp.sign_in(u) FROM t;
SELECT is((SELECT count(*) FROM public.must_sell_products) + (SELECT count(*) FROM public.must_sell_settings), 0::bigint, 'a seller reads neither table');
SELECT throws_ok($$ INSERT INTO public.must_sell_products (supplier, supplier_item_id, url, position) VALUES ('amazon', 'X', 'https://x.invalid', 1) $$, '42501', NULL, 'no direct inserts');
SELECT throws_ok($$ UPDATE public.must_sell_products SET price_min = 1 $$, '42501', NULL, 'no direct updates');
SELECT throws_ok($$ DELETE FROM public.must_sell_products $$, '42501', NULL, 'no direct deletes');
SELECT throws_ok($$ UPDATE public.must_sell_settings SET worker_id = NULL $$, '42501', NULL, 'the settings are closed too');
SELECT throws_ok($$ SELECT public.must_sell_add('{}') $$, '42501', 'not_allowed', 'a seller cannot add');
SELECT throws_ok($$ SELECT public.must_sell_edit(gen_random_uuid(), 'hide') $$, '42501', 'not_allowed', 'nor edit');
SELECT throws_ok($$ SELECT public.must_sell_admin() $$, '42501', 'not_allowed', 'nor open the admin list');
SELECT throws_ok($$ SELECT public.must_sell_set_hours(6) $$, '42501', 'not_allowed', 'nor set the hours');
SELECT throws_ok($$ SELECT public.must_sell_continue() $$, '42501', 'not_allowed', 'nor end a pause');

SELECT pg_temp.sign_in(admin) FROM t;
SELECT is((SELECT count(*) FROM public.must_sell_products) + (SELECT count(*) FROM public.must_sell_settings), 2::bigint, 'an admin reads both');
SELECT throws_ok($$ UPDATE public.must_sell_products SET price_min = 1 $$, '42501', NULL, 'but writes through the functions only');
RESET ROLE;
DELETE FROM public.must_sell_products;

-- Adding
SET LOCAL ROLE authenticated;
SELECT is(public.must_sell_add(ARRAY[pg_temp.az(1), pg_temp.az(1), 'https://www.amazon.de/dp/B000000001']),
  jsonb_build_object('added', 1, 'existing', jsonb_build_array(pg_temp.az(1)), 'refused', jsonb_build_array('https://www.amazon.de/dp/B000000001')),
  'a good link is added once, the rest come back');
SELECT is(public.must_sell_add(ARRAY['https://www.walmart.com/ip/Lamp/77', 'https://www.walmart.com/ip/77', 'https://www.aliexpress.us/item/1005.html', 'https://www.amazon.com.evil.example/dp/B000000001', NULL]) - 'existing' - 'refused',
  '{"added":2}'::jsonb, 'all three suppliers, one product each');
SELECT is((SELECT string_agg(supplier || ':' || supplier_item_id || ':' || status, ',' ORDER BY position) FROM public.must_sell_products),
  'amazon:B000000001:reading,walmart:77:reading,aliexpress:1005:reading', 'in the order they were given, not read yet');
SELECT is((SELECT count(*) FROM public.admin_audit_logs l, t WHERE l.admin_id = t.admin AND l.action = 'must_sell_add' AND l.new_value IN ('1', '2')), 2::bigint, 'and the log says who added them');
RESET ROLE;
SELECT ok(NOT public.must_sell_visible(pg_temp.p(1)), 'a product that was never read is not visible');
DELETE FROM public.must_sell_products WHERE supplier <> 'amazon';

-- One computer
SELECT is(pg_temp.claim('a') ->> 'status', 'off', 'nothing is checked until a computer is switched on');
SELECT is(public.must_sell_claim(NULL) ->> 'status', 'off', 'and no computer is not a computer');
SELECT public.must_sell_switch(a, true) FROM t;
SELECT is(pg_temp.claim('b') ->> 'status', 'off', 'only the computer that was switched on works');
SELECT public.must_sell_switch(b, false) FROM t;
SELECT is(pg_temp.claim('a') - 'claimId', jsonb_build_object('status', 'item', 'item', jsonb_build_object('url', pg_temp.az(1), 'supplier', 'amazon', 'supplierItemId', 'B000000001')),
  'another computer cannot switch it off; A gets the product');
SELECT is((SELECT public.must_sell_claim(a) FROM t), '{"status":"wait","seconds":20}'::jsonb, 'then waits 20 seconds');
SELECT is((SELECT public.must_sell_save(b, c.id, pg_temp.reading(18.40)) FROM t, c), 'stale', 'another computer cannot save');
CREATE TEMP TABLE old AS SELECT * FROM c;
SELECT is(pg_temp.claim('a') ->> 'status', 'idle', 'an unfinished page is not handed out again at once');
UPDATE public.must_sell_products SET next_check_at = next_check_at - interval '10 minutes';
SELECT is(pg_temp.claim('a') ->> 'status', 'item', 'but after ten minutes it is');
SELECT is((SELECT public.must_sell_save(a, old.id, pg_temp.reading(18.40)) FROM t, old), 'stale', 'the old claim is worth nothing');
SELECT is((SELECT public.must_sell_problem(a, old.id, 'captcha', NULL) FROM t, old), 'stale', 'for a problem too');

-- Reading
SELECT throws_ok($$ SELECT pg_temp.save(NULL) $$, '22023', 'bad_reading', 'in stock without a price is not a reading');
SELECT is(pg_temp.save(18.40), 'saved', 'a good reading is saved');
SELECT is(((pg_temp.p(1)).status, (pg_temp.p(1)).price_min, (pg_temp.p(1)).title, (pg_temp.p(1)).rating, (pg_temp.p(1)).variation_count)::text, '(showing,18.40,Chair,4.60,3)', 'and shows by itself');
SELECT ok((pg_temp.p(1)).stock_count IS NULL AND (pg_temp.p(1)).shipping_cost IS NULL AND (pg_temp.p(1)).previous_price IS NULL, 'what is unknown stays empty');
SELECT is((pg_temp.p(1)).supplier_ids, '{B000000001,B0CHILD001}'::text[], 'with every number the supplier uses for it');
SELECT is((pg_temp.p(1)).next_check_at, now() + interval '12 hours', 'the next check is in 12 hours');
SELECT ok(public.must_sell_visible(pg_temp.p(1)), 'sellers see it');
SELECT is(pg_temp.save(18.40), 'stale', 'a reading is saved once');
UPDATE public.must_sell_products SET last_checked_at = now() - interval '8 days';
SELECT ok(NOT public.must_sell_visible(pg_temp.p(1)), 'not checked for 7 days: hidden from sellers');

SELECT pg_temp.take(1);
SELECT is(pg_temp.save(NULL, NULL, 'out_of_stock'), 'saved', 'out of stock needs no price');
SELECT is(((pg_temp.p(1)).status, (pg_temp.p(1)).price_min, (pg_temp.p(1)).price_max)::text, '(out_of_stock,18.40,18.40)', 'and keeps the old one');
SELECT ok(public.must_sell_visible(pg_temp.p(1)), 'sellers still see it, in grey');

UPDATE public.must_sell_products SET last_checked_at = now() - interval '1 day';
SELECT pg_temp.take(1);
SELECT is(pg_temp.save(40), 'again', 'more than half up: read it again');
SELECT is(((pg_temp.p(1)).price_min, (pg_temp.p(1)).status, (pg_temp.p(1)).last_checked_at = now() - interval '1 day')::text, '(18.40,out_of_stock,t)', 'nothing changed yet');
SELECT is(pg_temp.claim('a') ->> 'status', 'item', 'it is due at once');
SELECT is(pg_temp.save(40), 'saved', 'the second reading agrees');
SELECT is(((pg_temp.p(1)).price_min, (pg_temp.p(1)).previous_price, (pg_temp.p(1)).price_changed_at = now(), (pg_temp.p(1)).status)::text, '(40.00,18.40,t,showing)', 'the new price is saved, with the old one beside it');
SELECT pg_temp.take(1);
SELECT is(pg_temp.save(60), 'saved', 'exactly half is not more than half');
SELECT pg_temp.take(1);
SELECT is(pg_temp.save(60, 95), 'again', 'the highest price counts too');
SELECT is(pg_temp.claim('a') ->> 'status', 'item', 'due again');
SELECT is(pg_temp.save(NULL, NULL, 'out_of_stock'), 'saved', 'sold out in between is a good reading');
SELECT ok((pg_temp.p(1)).suspect_min IS NULL AND (pg_temp.p(1)).price_max = 60, 'which ends the doubt and keeps the price');
UPDATE public.must_sell_products SET price_min = 40, price_max = 40;
SELECT pg_temp.take(1);
SELECT is(pg_temp.save(100), 'again', 'a jump');
SELECT pg_temp.take(1);
SELECT is(pg_temp.save(70), 'needs_you', 'and a second reading that says something else');
SELECT is(((pg_temp.p(1)).price_min, (pg_temp.p(1)).status, (pg_temp.p(1)).reason_code)::text, '(40.00,needs_you,price_jump)', 'keeps the price and asks the owner');
UPDATE public.must_sell_products SET next_check_at = now();
SELECT is(pg_temp.claim('a') ->> 'status', 'idle', 'it is not checked until the owner says so');

INSERT INTO id SELECT 1, (pg_temp.p(1)).id;
SET LOCAL ROLE authenticated; SELECT public.must_sell_edit((pg_temp.ids(1))[1], 'check'); RESET ROLE;
SELECT is(((pg_temp.p(1)).status, (pg_temp.p(1)).suspect_min, (pg_temp.p(1)).reason_code, (pg_temp.p(1)).next_check_at = now())::text, '(reading,,,t)', 'Check now starts afresh');

-- Problems
UPDATE public.must_sell_products SET last_checked_at = now() - interval '1 day', status = 'showing', stock_state = 'in_stock';
SELECT pg_temp.take(1);
SELECT is(pg_temp.problem('page_failed'), 'retry', 'a page that cannot be read');
SELECT is((pg_temp.p(1)).next_check_at, now() + interval '1 hour', 'is tried again in an hour');
SELECT ok(public.must_sell_visible(pg_temp.p(1)), 'and stays visible meanwhile');
SELECT pg_temp.take(1);
SELECT is(pg_temp.problem('page_failed'), 'retry', 'a second time');
SELECT pg_temp.take(1);
SELECT is(pg_temp.problem('page_failed'), 'needs_you', 'the third time it asks the owner');
SELECT is(((pg_temp.p(1)).price_min, (pg_temp.p(1)).stock_state, (pg_temp.p(1)).last_checked_at = now() - interval '1 day', (pg_temp.p(1)).reason)::text, '(40.00,in_stock,t,msg)', 'price, stock and check time never changed');
UPDATE public.must_sell_products SET status = 'showing', failed_checks = 2;
SELECT pg_temp.take(1); SELECT pg_temp.save(40);
SELECT is((pg_temp.p(1)).failed_checks, 0, 'a good reading starts the count again');
SELECT pg_temp.take(1);
SELECT is(pg_temp.problem('brand'), 'needs_you', 'a protected brand asks the owner at once');
UPDATE public.must_sell_products SET status = 'showing'; SELECT pg_temp.take(1);
SELECT is(pg_temp.problem('not_usd'), 'needs_you', 'so does another currency');
UPDATE public.must_sell_products SET status = 'showing'; SELECT pg_temp.take(1);
SELECT is(pg_temp.problem('not_new'), 'needs_you', 'and a used product');
UPDATE public.must_sell_products SET status = 'showing'; SELECT pg_temp.take(1);
SELECT is(pg_temp.problem('wrong_page'), 'needs_you', 'and a page about something else');

UPDATE public.must_sell_products SET status = 'showing'; SELECT pg_temp.take(1);
SELECT is(pg_temp.problem('captcha'), 'paused', 'a CAPTCHA stops the checking');
SELECT is(pg_temp.claim('a'), '{"status":"paused","code":"captcha"}'::jsonb, 'for every product');
SET LOCAL ROLE authenticated; SELECT public.must_sell_continue(); RESET ROLE;
SELECT is(pg_temp.claim('a') -> 'item' ->> 'url', pg_temp.az(1), 'Continue goes on with the same product');

-- The order of the checks
SET LOCAL ROLE authenticated; SELECT public.must_sell_add(ARRAY[pg_temp.az(2), pg_temp.az(3)]); RESET ROLE;
UPDATE public.must_sell_products SET next_check_at = now() - interval '1 day', last_checked_at = CASE WHEN url = pg_temp.az(1) THEN now() - interval '2 days' END;
UPDATE public.must_sell_products SET next_check_at = now() - interval '2 days' WHERE url = pg_temp.az(2);
SELECT is(pg_temp.claim('a') -> 'item' ->> 'url', pg_temp.az(2), 'products that were never read go first');
SELECT is(pg_temp.claim('a') -> 'item' ->> 'url', pg_temp.az(3), 'an unfinished page does not block the next one');
SELECT is(pg_temp.claim('a') -> 'item' ->> 'url', pg_temp.az(1), 'then the others');
SET LOCAL ROLE authenticated;
SELECT throws_ok($$ SELECT public.must_sell_set_hours(1) $$, '22023', 'bad_hours', 'only 6, 12 or 24 hours');
SELECT public.must_sell_set_hours(6);
RESET ROLE;
SELECT pg_temp.save(40);
SELECT is((pg_temp.p(1)).next_check_at, now() + interval '6 hours', 'the owner''s choice counts');
SELECT public.must_sell_switch(b, true) FROM t;
SELECT is(pg_temp.claim('a') ->> 'status', 'off', 'another computer can take over');
SELECT public.must_sell_switch(b, false) FROM t;
SELECT is(pg_temp.claim('b') ->> 'status', 'off', 'and be switched off');

-- The pause between pages, and answers that come late
CREATE FUNCTION pg_temp.send(r jsonb) RETURNS text LANGUAGE sql AS $$ SELECT public.must_sell_save(t.a, c.id, r) FROM t, c $$;
DELETE FROM public.must_sell_products; DELETE FROM id;
SELECT pg_temp.showing(1); INSERT INTO id SELECT 1, (pg_temp.p(1)).id;
SELECT public.must_sell_switch(a, true) FROM t;
SELECT pg_temp.take(1);
UPDATE public.must_sell_settings SET next_page_at = next_page_at - interval '25 seconds';
SELECT is(pg_temp.save(20), 'saved', 'a page that took 25 seconds');
SELECT is((SELECT public.must_sell_claim(a) FROM t), '{"status":"wait","seconds":20}'::jsonb, 'is followed by a pause of 20 seconds');
SELECT pg_temp.take(1);
UPDATE public.must_sell_settings SET next_page_at = next_page_at - interval '25 seconds';
SELECT pg_temp.problem('page_failed');
SELECT is((SELECT public.must_sell_claim(a) FROM t), '{"status":"wait","seconds":20}'::jsonb, 'so is one that could not be read');
SELECT pg_temp.take(1);
UPDATE public.must_sell_settings SET next_page_at = NULL;
UPDATE public.must_sell_products SET claimed_at = now() - interval '10 minutes', last_checked_at = now() - interval '1 day';
SELECT is(pg_temp.save(20) || ' ' || pg_temp.problem('brand'), 'stale stale', 'an answer after ten minutes is too late');
SELECT is(((pg_temp.p(1)).status, (pg_temp.p(1)).last_checked_at = now() - interval '1 day')::text, '(showing,t)', 'and changes nothing');
SELECT is((SELECT public.must_sell_claim(a) FROM t) ->> 'status', 'wait', 'but that page was open until now');
SELECT pg_temp.take(1);
SET LOCAL ROLE authenticated; SELECT pg_temp.sign_in(admin) FROM t; SELECT public.must_sell_edit((pg_temp.ids(1))[1], 'check'); RESET ROLE;
SELECT is(pg_temp.save(20), 'saved', 'Check now does not throw away a page that is being read');

-- Readings that say little
SELECT pg_temp.take(1);
SELECT is(pg_temp.send('{"stockState":"out_of_stock","priceMax":99}'), 'saved', 'half a price is no price');
SELECT is(((pg_temp.p(1)).status, (pg_temp.p(1)).price_min, (pg_temp.p(1)).price_max, (pg_temp.p(1)).suspect_max)::text, '(out_of_stock,20.00,20.00,)', 'the old one stays, without a doubt');
SELECT is(((pg_temp.p(1)).images, (pg_temp.p(1)).supplier_ids)::text, '("{https://x/1.jpg,https://x/2.jpg}","{B000000001,B0CHILD001}")', 'and so do the photos and the numbers');
SELECT pg_temp.take(1);
SELECT is(pg_temp.send('{"stockState":"out_of_stock","images":null,"supplierIds":["B000000001"]}'), 'saved', 'an empty value is not an error');
SELECT is(((pg_temp.p(1)).images, (pg_temp.p(1)).supplier_ids)::text, '("{https://x/1.jpg,https://x/2.jpg}","{B000000001,B0CHILD001}")', 'and a page without variations forgets none');
SELECT pg_temp.take(1);
SELECT throws_ok($$ SELECT pg_temp.save(0) $$, '22023', 'bad_reading', 'nothing is free');
SELECT throws_ok($$ SELECT pg_temp.save(20, 19) $$, '22023', 'bad_reading', 'the highest price is not below the lowest');

-- A page that never gets an answer
CREATE FUNCTION pg_temp.later() RETURNS void LANGUAGE sql AS $$
  UPDATE public.must_sell_products SET next_check_at = next_check_at - interval '10 minutes', claimed_at = claimed_at - interval '10 minutes', last_checked_at = last_checked_at - interval '10 minutes' $$;
DELETE FROM public.must_sell_products; DELETE FROM id;
SELECT pg_temp.showing(1); SELECT pg_temp.showing(2);
UPDATE public.must_sell_products SET next_check_at = now(), last_checked_at = now() - CASE url WHEN pg_temp.az(1) THEN interval '2 days' ELSE interval '1 day' END;
INSERT INTO public.bulk_job_items (user_id, supplier, supplier_url, supplier_item_id, source, must_sell_product_id, position) SELECT u, 'amazon', pg_temp.az(1), 'B000000001', 'must_sell', (pg_temp.p(1)).id, 1 FROM t;
SELECT is(pg_temp.claim('a') -> 'item' ->> 'url', pg_temp.az(1), 'the oldest goes first');
SELECT pg_temp.later();
SELECT is(pg_temp.claim('a') -> 'item' ->> 'url', pg_temp.az(2), 'without an answer it goes behind the others');
SELECT pg_temp.save(20);
CREATE FUNCTION pg_temp.other_read() RETURNS text LANGUAGE sql AS $$
  SELECT pg_temp.later(); UPDATE public.must_sell_products SET next_check_at = now() WHERE url = pg_temp.az(2);
  SELECT right(pg_temp.claim('a') -> 'item' ->> 'url', 1) || pg_temp.save(20) $$;
SELECT is(pg_temp.claim('a') -> 'item' ->> 'url', pg_temp.az(1), 'then it is tried again');
SELECT is((pg_temp.p(1)).failed_checks, 1, 'another page was read since, so it counts');
SELECT is(pg_temp.other_read(), '2saved', 'another page is read');
SELECT is(pg_temp.claim('a') -> 'item' ->> 'url', pg_temp.az(1), 'a third try');
SELECT is(pg_temp.other_read(), '2saved', 'and another page is read again');
SELECT is(pg_temp.claim('a') ->> 'status', 'wait', 'so it is the page: it is not opened again');
SELECT is(((pg_temp.p(1)).status, (pg_temp.p(1)).reason_code, (pg_temp.p(1)).price_min)::text, '(needs_you,no_answer,20.00)', 'and the owner is asked');
SELECT is((pg_temp.item(1)).error_code, 'removed', 'sellers do not wait for it');
SELECT is(pg_temp.claim('a') ->> 'status', 'idle', 'the rest goes on');
DELETE FROM public.bulk_job_items i USING t WHERE i.user_id = t.u;

-- Half an hour without any answer: the computer or the server is broken, not the pages
DELETE FROM public.must_sell_products;
SELECT pg_temp.showing(n) FROM generate_series(1, 5) n;
UPDATE public.must_sell_products SET next_check_at = now(), last_checked_at = now() - interval '1 day';
INSERT INTO public.bulk_job_items (user_id, supplier, supplier_url, supplier_item_id, source, must_sell_product_id, position)
SELECT t.u, 'amazon', m.url, m.supplier_item_id, 'must_sell', m.id, m.position FROM t, public.must_sell_products m;
SELECT pg_temp.claim('a') FROM generate_series(1, 5); SELECT pg_temp.later();
SELECT pg_temp.claim('a') FROM generate_series(1, 5); SELECT pg_temp.later();
SELECT pg_temp.claim('a') FROM generate_series(1, 5); SELECT pg_temp.later();
SELECT is((SELECT string_agg(m.failed_checks::text, ',' ORDER BY m.position) FROM public.must_sell_products m), '0,0,0,0,0', 'no page is blamed while none is read');
SELECT is(right(pg_temp.claim('a') -> 'item' ->> 'url', 1) || pg_temp.save(20), '1saved', 'then it works again');
SELECT is(right(pg_temp.claim('a') -> 'item' ->> 'url', 1) || pg_temp.problem('page_failed'), '2retry', 'one page that fails now is tried again');
SELECT is((SELECT string_agg(right(pg_temp.claim('a') -> 'item' ->> 'url', 1) || pg_temp.save(20), ',') FROM generate_series(3, 5)), '3saved,4saved,5saved', 'the others are opened and read');
SELECT is((SELECT string_agg(m.status, ',' ORDER BY m.position) FROM public.must_sell_products m), 'showing,showing,showing,showing,showing', 'all products stay on the page');
SELECT is((SELECT count(*) FROM public.bulk_job_items i, t WHERE i.user_id = t.u AND i.status = 'queued'), 5::bigint, 'and the sellers'' items still wait');
DELETE FROM public.bulk_job_items i USING t WHERE i.user_id = t.u;

-- Check now
DELETE FROM public.must_sell_products;
SELECT pg_temp.showing(3); SELECT pg_temp.take(3); SELECT pg_temp.later();
INSERT INTO id SELECT 3, (pg_temp.p(3)).id;
SET LOCAL ROLE authenticated; SELECT public.must_sell_edit((pg_temp.ids(3))[1], 'check'); RESET ROLE;
SELECT pg_temp.claim('a');
SELECT is((pg_temp.p(3)).failed_checks, 0, 'Check now forgets the page without an answer');

-- Listing
DELETE FROM public.must_sell_products; DELETE FROM id;
SELECT pg_temp.showing(n) FROM generate_series(1, 7) n;
UPDATE public.must_sell_products SET hidden = true WHERE url = pg_temp.az(5);
UPDATE public.must_sell_products SET stock_state = 'out_of_stock', status = 'out_of_stock' WHERE url = pg_temp.az(6);
UPDATE public.must_sell_products SET last_checked_at = now() - interval '8 days' WHERE url = pg_temp.az(7);
INSERT INTO id SELECT n, (pg_temp.p(n)).id FROM generate_series(1, 7) n;

SET LOCAL ROLE authenticated;
SELECT pg_temp.sign_in(bulk_only) FROM t;
SELECT throws_ok($$ SELECT public.must_sell_list(pg_temp.ids(1), true) $$, '42501', 'not_allowed', 'both features are needed');
SELECT pg_temp.sign_in(u) FROM t;
SELECT throws_ok($$ SELECT public.must_sell_list(pg_temp.ids(1)) $$, 'P0001', 'rules_not_accepted', 'the eBay rules come first');
SELECT is(public.must_sell_list(pg_temp.ids(5, 6, 7), true), jsonb_build_object('added', 0, 'unavailable', to_jsonb(pg_temp.ids(5, 6, 7))), 'hidden, out of stock and unchecked products are refused');
SELECT is((SELECT count(*) FROM public.bulk_job_items) || (SELECT q.state FROM public.bulk_queues q), '0idle', 'without an item or a run');
SELECT is(public.must_sell_list(pg_temp.ids(1)), '{"added":1,"unavailable":[]}'::jsonb, 'one click adds it; the rules are asked once');
SELECT public.must_sell_list(pg_temp.ids(1, 1));
SELECT is((SELECT string_agg(concat_ws('|', i.supplier_url, i.source, i.status, i.must_sell_product_id = (pg_temp.ids(1))[1]), ',') FROM public.bulk_job_items i), pg_temp.az(1) || '|must_sell|queued|t', 'more clicks still make one item');
SELECT is((SELECT q.state || ' ' || q.scope FROM public.bulk_queues q), 'running must_sell', 'and it starts');
RESET ROLE;
SELECT pg_temp.bulk(); SELECT pg_temp.finish('listed');
SET LOCAL ROLE authenticated;
SELECT is(public.must_sell_list(pg_temp.ids(1)) ->> 'added', '0', 'a product with a draft is not added again');
RESET ROLE;

-- One click never starts other products
SET LOCAL ROLE authenticated;
SELECT public.bulk_add((SELECT jsonb_agg(jsonb_build_object('url', pg_temp.az(x))) FROM generate_series(101, 103) x));
SELECT public.bulk_start(); SELECT public.bulk_pause();
SELECT public.must_sell_list(pg_temp.ids(2));
RESET ROLE;
SELECT is(pg_temp.bulk() -> 'item' ->> 'url', pg_temp.az(2), 'a paused bulk run: the click gives the Must Sell item');
SELECT pg_temp.finish('failed');
SELECT is(pg_temp.bulk() ->> 'status', 'idle', 'and then the run ends');
SELECT is((SELECT count(*) FROM public.bulk_job_items i, t WHERE i.user_id = t.u AND i.source = 'paste' AND i.status = 'queued'), 3::bigint, 'the other links still wait');
SET LOCAL ROLE authenticated; SELECT public.must_sell_list(pg_temp.ids(3)); RESET ROLE;
SELECT is((SELECT public.bulk_claim(u, a, '{amazon}') ->> 'code' FROM t), 'supplier_paused', 'a paused supplier stops the run');
UPDATE public.bulk_job_items SET supplier = 'walmart' WHERE supplier_url = pg_temp.az(101);
SET LOCAL ROLE authenticated; SELECT public.must_sell_list('{}'); RESET ROLE;
SELECT is((SELECT public.bulk_claim(u, a, '{amazon}') ->> 'code' FROM t), 'supplier_paused', 'even when another link could go on');
UPDATE public.bulk_job_items SET supplier = 'amazon' WHERE supplier_url = pg_temp.az(101);

-- A full run takes Must Sell first
SET LOCAL ROLE authenticated;
SELECT is((public.bulk_start()).scope, 'all', 'Start in the Bulk Lister runs everything');
SELECT public.must_sell_list(pg_temp.ids(2));
SELECT is((SELECT q.scope FROM public.bulk_queues q), 'all', 'a full run stays a full run');
SELECT is(((pg_temp.item(2)).status, (pg_temp.item(2)).attempts, (pg_temp.item(2)).error_code, (SELECT count(*) FROM public.bulk_job_items i WHERE i.supplier_url = pg_temp.az(2)))::text, '(queued,0,,1)', 'a failed item is used again');
RESET ROLE;
SELECT is((SELECT string_agg(right(pg_temp.bulk() -> 'item' ->> 'url', 3) || pg_temp.finish('skipped'), ',') FROM generate_series(1, 5)), '003skipped,002skipped,101skipped,102skipped,103skipped', 'Must Sell goes first, in the order of the clicks');

-- The seller's own link and price
SET LOCAL ROLE authenticated;
SELECT public.bulk_add(jsonb_build_array(jsonb_build_object('url', pg_temp.az(110)), jsonb_build_object('url', pg_temp.az(4), 'price', 99)));
SELECT public.must_sell_list(pg_temp.ids(4));
RESET ROLE;
SELECT is(pg_temp.bulk() #> '{item,overrides,price}', '99'::jsonb, 'a link that waits already comes first and keeps the seller''s price');
SELECT public.bulk_before_draft(u, c.id) FROM t, c;
SELECT is(pg_temp.finish('failed'), 'needs_check', 'eBay may have the draft');
SET LOCAL ROLE authenticated;
SELECT is(public.must_sell_list(pg_temp.ids(4)) ->> 'added', '0', 'then a click leaves it alone');
RESET ROLE;
SELECT is(((pg_temp.item(4)).status, (SELECT count(*) FROM public.bulk_job_items i, t WHERE i.user_id = t.u AND i.supplier_url = pg_temp.az(4)))::text, '(needs_check,1)', 'and makes no second one');

-- A price that was allowed for an earlier try is asked again
INSERT INTO public.bulk_job_items (user_id, supplier, supplier_url, supplier_item_id, source, position, status, draft_overrides, price_confirmed)
SELECT u, 'amazon', pg_temp.az(3), right(pg_temp.az(3), 10), 'paste', 0, 'queued', '{"price":5}', true FROM t;
DELETE FROM public.bulk_job_items i USING t WHERE i.user_id = t.u AND i.supplier_url = pg_temp.az(3) AND i.source = 'must_sell';
SET LOCAL ROLE authenticated; SELECT public.must_sell_list(pg_temp.ids(3)); RESET ROLE;
SELECT is((pg_temp.item(3)).price_confirmed, true, 'a waiting link keeps the seller''s "list anyway"');
SELECT pg_temp.bulk(); SELECT pg_temp.finish('failed');
SET LOCAL ROLE authenticated; SELECT public.must_sell_list(pg_temp.ids(3)); RESET ROLE;
SELECT is(((pg_temp.item(3)).price_confirmed, (pg_temp.item(3)).draft_overrides)::text, '(f,"{""price"": 5}")', 'a new try keeps the typed price and asks again when it is too low');
SELECT pg_temp.bulk(); SELECT pg_temp.finish('failed');

-- Continue after a problem goes on with the run that stopped
UPDATE public.bulk_queues q SET state = 'paused', pause_code = 'captcha', scope = 'all' FROM t WHERE q.user_id = t.u;
SET LOCAL ROLE authenticated; SELECT public.must_sell_list('{}');
SELECT is((SELECT q.state || ' ' || q.scope FROM public.bulk_queues q), 'running all', 'Continue keeps a full run full');
RESET ROLE;
UPDATE public.bulk_queues q SET state = 'paused', pause_code = 'captcha', scope = 'all' FROM t WHERE q.user_id = t.u;
SET LOCAL ROLE authenticated; SELECT public.must_sell_list(pg_temp.ids(3));
SELECT is((SELECT q.scope FROM public.bulk_queues q), 'must_sell', 'a List it click does not');
SELECT public.bulk_start(); SELECT public.bulk_pause(); SELECT public.must_sell_list('{}');
SELECT is((SELECT q.scope FROM public.bulk_queues q), 'must_sell', 'nor does Continue when the seller paused it');
RESET ROLE;
SELECT pg_temp.bulk(); SELECT pg_temp.finish('failed');

-- The queue is full
SET LOCAL ROLE authenticated;
SELECT throws_ok($$ SELECT public.must_sell_list(array(SELECT gen_random_uuid() FROM generate_series(1, 201))) $$, 'P0001', 'queue_full', 'a list that is too long is not even read');
SELECT public.bulk_add((SELECT jsonb_agg(jsonb_build_object('url', pg_temp.az(x))) FROM generate_series(1000, 1250) x));
SELECT throws_ok($$ SELECT public.must_sell_list(pg_temp.ids(3)) $$, 'P0001', 'queue_full', 'at most 200 wait');
SELECT public.bulk_remove(ARRAY(SELECT i.id FROM public.bulk_job_items i WHERE i.supplier_url >= pg_temp.az(1000)));

-- The owner takes a product away
SELECT public.must_sell_list(pg_temp.ids(2, 3));
SELECT pg_temp.sign_in(other) FROM t; SELECT public.must_sell_list(pg_temp.ids(2), true);
RESET ROLE;
SELECT is(pg_temp.bulk() -> 'item' ->> 'url', pg_temp.az(2), 'one seller''s item is being worked on');
SET LOCAL ROLE authenticated;
SELECT pg_temp.sign_in(admin) FROM t; SELECT public.must_sell_edit((pg_temp.ids(2))[1], 'hide');
RESET ROLE;
SELECT is((pg_temp.item(2)).status, 'scraping', 'hiding the product leaves that one alone');
SELECT is((SELECT concat_ws('|', i.status, i.error_code, i.error, i.finished_at = now()) FROM public.bulk_job_items i, t WHERE i.user_id = t.other), 'skipped|removed|This product is no longer on Must Sell.|t', 'and skips the one that waits');
SELECT is(pg_temp.finish('requeue'), 'queued', 'the one that was being worked on stops and waits again');
SELECT is(pg_temp.bulk() -> 'item' ->> 'url', pg_temp.az(3), 'but a hidden product is not handed out');
SELECT is(((pg_temp.item(2)).status, (pg_temp.item(2)).error_code, (pg_temp.item(2)).error)::text, '(skipped,removed,"This product is no longer on Must Sell.")', 'it is skipped, with the reason');
SELECT pg_temp.finish('requeue');
SELECT public.must_sell_switch(a, true) FROM t;
UPDATE public.must_sell_products SET next_check_at = CASE WHEN hidden THEN now() ELSE now() + interval '1 day' END;
SELECT is(pg_temp.claim('a') ->> 'status', 'idle', 'hidden products are not checked');
SET LOCAL ROLE authenticated; SELECT public.must_sell_edit((pg_temp.ids(2))[1], 'show'); RESET ROLE;
SELECT ok(public.must_sell_visible(pg_temp.p(2)), 'Show brings it back');
SELECT pg_temp.take(3); SELECT pg_temp.problem('brand');
SELECT is(((pg_temp.item(3)).status, (pg_temp.item(3)).error_code)::text, '(skipped,removed)', 'a product that needs the owner is skipped too');
SET LOCAL ROLE authenticated; SELECT pg_temp.sign_in(other) FROM t; SELECT public.must_sell_list(pg_temp.ids(4)); RESET ROLE;
SELECT pg_temp.take(4); SELECT pg_temp.save(100); SELECT pg_temp.take(4); SELECT pg_temp.save(70);
SELECT is((SELECT i.error_code FROM public.bulk_job_items i, t WHERE i.user_id = t.other AND i.must_sell_product_id = (pg_temp.ids(4))[1]), 'removed', 'also when its price is in doubt');
SET LOCAL ROLE authenticated;
SELECT pg_temp.sign_in(u) FROM t; SELECT public.must_sell_list(pg_temp.ids(1, 2));
SELECT pg_temp.sign_in(other) FROM t; SELECT public.must_sell_list(pg_temp.ids(2, 1));
SELECT pg_temp.sign_in(admin) FROM t; SELECT public.must_sell_edit((pg_temp.ids(1))[1], 'remove');
RESET ROLE;
SELECT is((SELECT concat_ws('|', i.status, i.error_code, i.must_sell_product_id) FROM public.bulk_job_items i, t WHERE i.user_id = t.other AND i.supplier_url = pg_temp.az(1)), 'skipped|removed', 'Remove skips waiting items');
SELECT is((pg_temp.item(1)).status, 'listed', 'and keeps what was already saved');
SELECT is((SELECT count(*) FROM public.must_sell_products WHERE url = pg_temp.az(1)), 0::bigint, 'the product is gone');
UPDATE public.bulk_job_items i SET status = 'queued' FROM t WHERE i.user_id = t.other AND i.supplier_url = pg_temp.az(1);
UPDATE public.bulk_queues q SET state = 'running', scope = 'all', next_item_at = NULL FROM t WHERE q.user_id = t.other;
SELECT public.bulk_claim(other, b) FROM t;
SELECT is((SELECT concat_ws('|', i.status, i.error_code) FROM public.bulk_job_items i, t WHERE i.user_id = t.other AND i.supplier_url = pg_temp.az(1)), 'skipped|removed', 'and a second try of it is skipped too');
UPDATE public.bulk_job_items i SET status = 'failed' FROM t WHERE i.user_id = t.other AND i.status = 'scraping';
UPDATE public.bulk_queues q SET lease_until = NULL FROM t WHERE q.user_id = t.other;

-- A draft that exists, behind a newer try
SELECT pg_temp.showing(n) FROM generate_series(8, 11) n;
INSERT INTO id SELECT n, (pg_temp.p(n)).id FROM generate_series(8, 11) n;
INSERT INTO public.bulk_job_items (user_id, supplier, supplier_url, supplier_item_id, source, position, status, error_code, created_at)
SELECT u, 'amazon', pg_temp.az(v.n), right(pg_temp.az(v.n), 10), 'paste', v.n, v.status, v.code, now() - make_interval(hours => v.hours)
FROM t, (VALUES (8, 'listed', 'seller_confirmed', 2), (8, 'failed', 'page_failed', 1), (9, 'listed', 'not_saved', 2), (9, 'skipped', 'out_of_stock', 1),
  (10, 'listed', NULL, 2), (10, 'queued', NULL, 1), (11, 'failed', 'old', 2), (11, 'failed', 'new', 1)) v(n, status, code, hours);
SET LOCAL ROLE authenticated; SELECT pg_temp.sign_in(u) FROM t;
SELECT is(public.must_sell_list(pg_temp.ids(8, 9, 10)) ->> 'added', '0', 'an older draft counts, whatever came after it');
SELECT is((SELECT string_agg(i.status, ',' ORDER BY i.position, i.created_at) FROM public.bulk_job_items i WHERE i.supplier_url IN (pg_temp.az(8), pg_temp.az(9), pg_temp.az(10))), 'listed,failed,listed,skipped,listed,queued', 'and nothing is tried again');
SELECT is(public.must_sell_list(pg_temp.ids(11)) ->> 'added', '1', 'without a draft it is tried again');
SELECT is((SELECT string_agg(i.status, ',' ORDER BY i.created_at) FROM public.bulk_job_items i WHERE i.supplier_url = pg_temp.az(11)), 'failed,queued', 'with the newest item');
RESET ROLE;

-- Five errors in a row stop the run, whatever is clicked in between
UPDATE public.bulk_queues q SET state = 'running', errors_in_a_row = 4 FROM t WHERE q.user_id = t.other;
SET LOCAL ROLE authenticated; SELECT pg_temp.sign_in(other) FROM t;
SELECT is(public.must_sell_list(pg_temp.ids(8)) ->> 'added', '1', 'a click during a run');
SELECT is((SELECT q.errors_in_a_row FROM public.bulk_queues q), 4, 'does not forget the errors');
SELECT public.must_sell_list('{}');
SELECT is((SELECT q.errors_in_a_row FROM public.bulk_queues q), 0, 'Continue does');
SELECT pg_temp.sign_in(admin) FROM t;
RESET ROLE;

-- The admin list
INSERT INTO public.listings (user_id, supplier, supplier_product_id) SELECT u, 'amazon', 'B0CHILD002' FROM t UNION ALL SELECT u, 'amazon', 'B000000004' FROM t
  UNION ALL SELECT other, 'amazon', 'B000000004' FROM t UNION ALL SELECT other, 'walmart', 'B000000002' FROM t;
UPDATE public.must_sell_products SET supplier_ids = '{B000000004,B0CHILD002}' WHERE url = pg_temp.az(4);
SET LOCAL ROLE authenticated;
SELECT public.must_sell_edit((pg_temp.ids(4))[1], 'top');
SELECT throws_ok($$ SELECT public.must_sell_edit((pg_temp.ids(4))[1], 'burn') $$, '22023', 'bad_action', 'unknown actions are refused');
SELECT throws_ok($$ SELECT public.must_sell_edit((pg_temp.ids(1))[1], 'hide') $$, 'P0002', 'not_found', 'so is a product that is gone');
SELECT is(public.must_sell_admin() #>> '{products,0,url}', pg_temp.az(4), 'Move to top puts it first');
SELECT is(public.must_sell_admin() #> '{products,0,sellers}', '2'::jsonb, 'each seller counts once, whatever variation they listed');
SELECT is(public.must_sell_admin() #> '{products,1,sellers}', '0'::jsonb, 'another supplier''s number is another product');
SELECT is(public.must_sell_admin() #>> '{settings,check_hours}', '6', 'with the settings');
SELECT is((SELECT string_agg(l.action, ',' ORDER BY l.action) FROM public.admin_audit_logs l, t WHERE l.admin_id = t.admin AND l.entity_id IN (SELECT id.id::text FROM id)),
  'must_sell_hide,must_sell_remove,must_sell_show,must_sell_top', 'the log says who changed what');
RESET ROLE;

-- The seller's page
DELETE FROM public.must_sell_products;
DELETE FROM public.listings l USING t WHERE l.user_id IN (t.u, t.other);
CREATE FUNCTION pg_temp.card(n int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT x FROM t, jsonb_array_elements(public.must_sell_page(t.u)) x WHERE x ->> 'url' = pg_temp.az(n) $$;
CREATE FUNCTION pg_temp.order_shown() RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(x ->> 'title', ',' ORDER BY o) FROM t, jsonb_array_elements(public.must_sell_page(t.u)) WITH ORDINALITY u(x, o) $$;
SELECT is((SELECT public.must_sell_page(u) FROM t), '[]'::jsonb, 'an empty page is an empty list');
SELECT pg_temp.showing(n) FROM generate_series(1, 7) n;
UPDATE public.must_sell_products SET stock_state = 'out_of_stock', status = 'out_of_stock' WHERE url IN (pg_temp.az(1), pg_temp.az(4));
UPDATE public.must_sell_products SET position = 0 WHERE url = pg_temp.az(3);
UPDATE public.must_sell_products SET hidden = true WHERE url = pg_temp.az(5);
UPDATE public.must_sell_products SET last_checked_at = now() - interval '8 days' WHERE url = pg_temp.az(6);
UPDATE public.must_sell_products SET status = 'needs_you' WHERE url = pg_temp.az(7);
SELECT is(pg_temp.order_shown(), 'P3,P2,P1,P4', 'only what sellers may see: in stock first, then the owner''s order');
SELECT is(pg_temp.card(2), jsonb_build_object('id', (pg_temp.p(2)).id, 'url', pg_temp.az(2), 'supplier', 'amazon', 'title', 'P2', 'image', '', 'costMin', 20.00, 'costMax', 20.00,
  'shippingCost', NULL, 'stock', 'in_stock', 'stockCount', NULL, 'rating', NULL, 'reviewCount', NULL, 'variationCount', NULL, 'change', NULL, 'checkedAt', now(), 'sellers', NULL, 'listing', NULL),
  'what is unknown stays empty, and nothing else is told');
UPDATE public.must_sell_products SET images = '{https://x/1.jpg,https://x/2.jpg}', price_max = 30, shipping_cost = 0, stock_count = 3, rating = 4.6, review_count = 120, variation_count = 3 WHERE url = pg_temp.az(2);
SELECT is(pg_temp.card(2) - '{id,url,supplier,title,costMin,stock,change,checkedAt,sellers,listing}'::text[],
  '{"image":"https://x/1.jpg","costMax":30.00,"shippingCost":0.00,"stockCount":3,"rating":4.60,"reviewCount":120,"variationCount":3}'::jsonb, 'what is known is given');

UPDATE public.must_sell_products SET previous_price = 25, price_changed_at = now() - interval '6 days' WHERE url = pg_temp.az(2);
SELECT is(pg_temp.card(2) ->> 'change', 'down', 'the price dropped this week');
UPDATE public.must_sell_products SET previous_price = 15 WHERE url = pg_temp.az(2);
SELECT is(pg_temp.card(2) ->> 'change', 'up', 'the price went up this week');
UPDATE public.must_sell_products SET price_changed_at = now() - interval '7 days' WHERE url = pg_temp.az(2);
SELECT is(pg_temp.card(2) ->> 'change', NULL, 'after 7 days it is no news');

UPDATE public.must_sell_products SET supplier_ids = '{B000000002,B0CHILD002}' WHERE url = pg_temp.az(2);
INSERT INTO public.listings (user_id, supplier, supplier_product_id) SELECT p.id, 'amazon', 'B0CHILD002' FROM (SELECT id FROM public.profiles, t WHERE id <> t.u ORDER BY id LIMIT 4) p;
INSERT INTO public.listings (user_id, supplier, supplier_product_id) SELECT other, 'amazon', 'B000000002' FROM t;
SELECT is(pg_temp.card(2) -> 'sellers', 'null'::jsonb, 'four sellers, one of them twice: no number');
SELECT is(pg_temp.card(2) -> 'listing', 'null'::jsonb, 'and another seller''s listing is not mine');
INSERT INTO public.listings (user_id, supplier, supplier_product_id, status) SELECT u, 'amazon', 'B0CHILD002', 'draft' FROM t;
SELECT is(pg_temp.card(2) -> 'sellers', '5'::jsonb, 'five sellers are told');
SELECT is(pg_temp.card(2) ->> 'listing', 'draft', 'my draft of one variation counts');
INSERT INTO public.listings (user_id, supplier, supplier_product_id, status) SELECT u, 'amazon', 'B000000002', 'active' FROM t;
SELECT is(pg_temp.card(2) ->> 'listing', 'live', 'live wins over draft');
UPDATE public.listings l SET status = 'ended' FROM t WHERE l.user_id = t.u;
SELECT is(pg_temp.card(2) -> 'listing', 'null'::jsonb, 'an ended listing is neither');
UPDATE public.listings l SET supplier = 'walmart', status = 'active' FROM t WHERE l.user_id = t.u;
SELECT is(pg_temp.card(2) -> 'listing', 'null'::jsonb, 'another supplier''s number is another product');
INSERT INTO public.listings (user_id, amazon_asin, status) SELECT u, 'B000000003', 'draft' FROM t;
SELECT is(pg_temp.card(3) ->> 'listing', 'draft', 'a listing added by hand has only an ASIN');
UPDATE public.listings SET status = 'paused' WHERE amazon_asin = 'B000000003';
SELECT is(pg_temp.card(3) ->> 'listing', 'live', 'a paused listing is still mine');
UPDATE public.listings SET status = 'out_of_stock' WHERE amazon_asin = 'B000000003';
SELECT is(pg_temp.card(3) ->> 'listing', 'live', 'so is one that is out of stock');

-- What the page calls mine is never listed again
SELECT pg_temp.showing(n) FROM generate_series(20, 27) n;
INSERT INTO id SELECT n, (pg_temp.p(n)).id FROM generate_series(20, 27) n;
UPDATE public.must_sell_products SET supplier_ids = '{b0child021}' WHERE url = pg_temp.az(21);
INSERT INTO public.listings (user_id, supplier, supplier_product_id, amazon_asin, status)
SELECT CASE v.who WHEN 'u' THEN t.u ELSE t.other END, v.supplier, v.product, v.asin, v.status
FROM t, (VALUES ('u', NULL, NULL, 'b000000020', 'draft'), ('u', 'amazon', 'B0CHILD021', NULL, 'draft'), ('u', 'amazon', 'b000000022', NULL, 'active'),
  ('u', 'amazon', 'B000000023', NULL, 'paused'), ('u', 'amazon', 'B000000024', NULL, 'out_of_stock'),
  ('u', 'amazon', 'B000000025', 'B000000025', 'ended'), ('other', 'amazon', 'B000000026', 'B000000026', 'active'), ('u', 'walmart', 'B000000027', NULL, 'active')) v(who, supplier, product, asin, status);
SELECT is(pg_temp.card(20) ->> 'listing', 'draft', 'an ASIN typed in small letters is the same product');
SELECT is(pg_temp.card(21) ->> 'listing', 'draft', 'small letters on the supplier page too');
SELECT is(pg_temp.card(22) ->> 'listing', 'live', 'or in the number the extension saved');
SET LOCAL ROLE authenticated; SELECT pg_temp.sign_in(u) FROM t;
SELECT is(public.must_sell_list(pg_temp.ids(20, 21)), '{"added":0,"unavailable":[]}'::jsonb, 'a product with my draft is not added');
SELECT is(public.must_sell_list(pg_temp.ids(22, 23, 24)), '{"added":0,"unavailable":[]}'::jsonb, 'nor one that is live, paused or out of stock');
SELECT is(public.must_sell_list(pg_temp.ids(25)) ->> 'added', '1', 'an ended listing can be made again');
SELECT is(public.must_sell_list(pg_temp.ids(26)) ->> 'added', '1', 'another seller''s listing does not stop me');
SELECT is(public.must_sell_list(pg_temp.ids(27)) ->> 'added', '1', 'nor does another supplier''s number');
RESET ROLE;
SELECT is((SELECT string_agg(right(i.supplier_item_id, 2), ',' ORDER BY i.position) FROM public.bulk_job_items i, t WHERE i.user_id = t.u AND i.supplier_item_id BETWEEN 'B000000020' AND 'B000000027'), '25,26,27', 'only those are in the queue');

SELECT * FROM finish();
ROLLBACK;
