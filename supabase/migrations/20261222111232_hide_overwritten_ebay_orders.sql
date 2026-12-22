-- eBay sales record numbers restart. The old sync matched on them alone, so a new sale was
-- written over an older order's row, which kept its old eBay order ID. Once the sale is synced
-- under its real ID, it is listed and counted twice.
--
-- Such a row is certain to be wrong: it was created before the sale it now describes.
-- Rows are hidden (deleted_at), never removed.

-- From now on: saving a sale under its real order ID hides the row it had overwritten.
create or replace function public.hide_overwritten_ebay_order()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.ebay_orders o
     set deleted_at = now()
   where o.user_id = new.user_id
     and o.sales_record_number = new.sales_record_number
     and (o.order_date at time zone 'UTC')::date = (new.order_date at time zone 'UTC')::date
     and o.buyer_username = new.buyer_username
     and o.ebay_order_id <> new.ebay_order_id
     and o.created_at < o.order_date - interval '1 day'
     and o.deleted_at is null;
  return null;
end;
$$;

revoke all on function public.hide_overwritten_ebay_order() from public, anon, authenticated;

drop trigger if exists hide_overwritten_ebay_order on public.ebay_orders;
create trigger hide_overwritten_ebay_order
  after insert on public.ebay_orders
  for each row
  when (new.sales_record_number is not null and new.buyer_username <> '' and new.deleted_at is null)
  execute function public.hide_overwritten_ebay_order();

-- Rows whose sale has already been saved again under its real ID.
update public.ebay_orders bad
   set deleted_at = now()
  from public.ebay_orders good
 where good.user_id = bad.user_id
   and good.sales_record_number = bad.sales_record_number
   and (good.order_date at time zone 'UTC')::date = (bad.order_date at time zone 'UTC')::date
   and good.buyer_username = bad.buyer_username
   and good.buyer_username <> ''
   and good.ebay_order_id <> bad.ebay_order_id
   and good.created_at >= good.order_date - interval '1 day'
   and good.deleted_at is null
   and bad.created_at < bad.order_date - interval '1 day'
   and bad.deleted_at is null;

-- The "N record(s) downloaded" line at the end of eBay's report, once saved as an order.
update public.ebay_orders
   set deleted_at = now()
 where ebay_order_id !~ '^\d[\d-]{5,}'
   and deleted_at is null;
