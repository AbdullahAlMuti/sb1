-- Run against a database with the migrations applied. Always ends in an error, so nothing is
-- kept: "ALL PASSED" is success, anything else is the failure.
do $$
declare
  v_user uuid;
  v_hidden text[];
begin
  select user_id into v_user from public.ebay_orders limit 1;

  insert into public.ebay_orders (user_id, ebay_order_id, sales_record_number, buyer_username, order_date, created_at) values
    (v_user, '00-00000-00001', 990001, 'zz-test', '2026-11-17', '2026-02-05'),  -- overwritten: made before its sale
    (v_user, '00-00000-00002', 990001, 'zz-other', '2026-11-17', '2026-02-05'), -- another buyer
    (v_user, '00-00000-00003', 990001, 'zz-test', '2025-05-03', '2025-05-03'),  -- same number, an earlier year
    (v_user, '00-00000-00004', 990002, 'zz-test', '2026-11-17', '2026-11-17');  -- same day, its own number
  if exists (select 1 from public.ebay_orders where user_id = v_user and ebay_order_id like '00-00000-0000%' and deleted_at is not null) then
    raise exception 'hidden too early';
  end if;

  insert into public.ebay_orders (user_id, ebay_order_id, sales_record_number, buyer_username, order_date, created_at)
  values (v_user, '00-00000-00009', 990001, 'zz-test', '2026-11-17', now());

  select array_agg(ebay_order_id) into v_hidden from public.ebay_orders
   where user_id = v_user and ebay_order_id like '00-00000-0000%' and deleted_at is not null;
  if v_hidden is distinct from array['00-00000-00001'] then
    raise exception 'wrong rows hidden: %', v_hidden;
  end if;
  raise exception 'ALL PASSED';
end $$;
