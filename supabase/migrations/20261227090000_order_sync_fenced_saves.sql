-- Order sync: a run that lost its place can never write.
-- 1. The browser names its own run, so it can always end it, even if the answer to
--    "begin" was lost or Chrome stopped the extension half way.
-- 2. Orders are written in the same transaction that checks the run, so another run
--    cannot start between the check and the write. Each batch also extends the lease.

drop function if exists public.begin_order_sync(uuid, boolean, timestamptz);

create function public.begin_order_sync(
  p_user_id uuid,
  p_manual boolean,
  p_due_since timestamptz default null,
  p_run_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.user_ebay_settings;
begin
  insert into public.user_ebay_settings (user_id) values (p_user_id)
  on conflict (user_id) do nothing;

  update public.user_ebay_settings s
     set sync_run_id = coalesce(p_run_id, gen_random_uuid()),
         sync_lease_until = now() + interval '5 minutes',
         sync_state = 'syncing',
         updated_at = now()
   where s.user_id = p_user_id
     and (s.sync_lease_until is null or s.sync_lease_until <= now())
     and (
       p_manual
       or (
         s.is_sync_enabled is not false
         and s.schedule_mode is not null
         and (s.last_success_at is null or p_due_since is null or s.last_success_at < p_due_since)
       )
     )
  returning s.* into v_row;

  if found then
    return jsonb_build_object('status', 'started', 'runId', v_row.sync_run_id);
  end if;

  select * into v_row from public.user_ebay_settings s where s.user_id = p_user_id;
  return jsonb_build_object('status', case
    when v_row.sync_lease_until > now() then 'busy'
    when v_row.is_sync_enabled is false or v_row.schedule_mode is null then 'off'
    else 'done'
  end);
end;
$$;

-- p_new: whole rows. p_changed: {id, ...only the fields that changed}.
-- p_run_id null: one order saved from its eBay page, or an extension from before runs existed.
create function public.save_ebay_orders(
  p_user_id uuid,
  p_run_id uuid,
  p_new jsonb,
  p_changed jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_row public.ebay_orders;
  v_added integer := 0;
  v_updated integer := 0;
  v_failed integer := 0;
  v_exists text[] := '{}';
begin
  if p_run_id is not null then
    -- Holds this row until the orders are committed; "begin" has to wait for it.
    update public.user_ebay_settings s
       set sync_lease_until = now() + interval '5 minutes'
     where s.user_id = p_user_id
       and s.sync_run_id = p_run_id;
    if not found then
      return jsonb_build_object('status', 'lost');
    end if;
  end if;

  for v_item in select value from jsonb_array_elements(coalesce(p_new, '[]'::jsonb)) loop
    begin
      v_row := jsonb_populate_record(null::public.ebay_orders, v_item);
      insert into public.ebay_orders (
        user_id, ebay_order_id, sales_record_number, buyer_name, buyer_username, buyer_email, currency,
        shipping_address, line_items, item_number, item_title, custom_label, sold_via, discount_info,
        buyer_zip, item_image_url, transaction_id, total_amount, subtotal, quantity, shipping_cost,
        ad_fee, add_fee, net_profit, date_paid, date_sold, ship_by_date, delivery_date, order_date,
        order_status, shipped_at, tracking_number, platform, synced_at
      ) values (
        p_user_id, v_row.ebay_order_id, v_row.sales_record_number, v_row.buyer_name, v_row.buyer_username, v_row.buyer_email, v_row.currency,
        v_row.shipping_address, v_row.line_items, v_row.item_number, v_row.item_title, v_row.custom_label, v_row.sold_via, v_row.discount_info,
        v_row.buyer_zip, v_row.item_image_url, v_row.transaction_id, v_row.total_amount, v_row.subtotal, v_row.quantity, v_row.shipping_cost,
        v_row.ad_fee, v_row.add_fee, v_row.net_profit, v_row.date_paid, v_row.date_sold, v_row.ship_by_date, v_row.delivery_date, v_row.order_date,
        v_row.order_status, v_row.shipped_at, v_row.tracking_number, v_row.platform, now()
      )
      on conflict do nothing;
      if found then
        v_added := v_added + 1;
      else
        v_exists := v_exists || v_row.ebay_order_id; -- saved by someone else a moment ago
      end if;
    exception when others then
      v_failed := v_failed + 1; -- one bad order must not block the others
      raise warning 'save_ebay_orders: insert failed (%)', sqlstate;
    end;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_changed, '[]'::jsonb)) loop
    begin
      select * into v_row
        from public.ebay_orders o
       where o.id = (v_item ->> 'id')::uuid and o.user_id = p_user_id
         for update;
      if not found then
        v_failed := v_failed + 1;
        continue;
      end if;
      -- Fields that are not in v_item keep their stored value.
      v_row := jsonb_populate_record(v_row, v_item);
      update public.ebay_orders o set
        sales_record_number = v_row.sales_record_number, buyer_name = v_row.buyer_name,
        buyer_username = v_row.buyer_username, buyer_email = v_row.buyer_email, currency = v_row.currency,
        shipping_address = v_row.shipping_address, line_items = v_row.line_items,
        item_number = v_row.item_number, item_title = v_row.item_title, custom_label = v_row.custom_label,
        sold_via = v_row.sold_via, discount_info = v_row.discount_info, buyer_zip = v_row.buyer_zip,
        item_image_url = v_row.item_image_url, transaction_id = v_row.transaction_id,
        total_amount = v_row.total_amount, subtotal = v_row.subtotal, quantity = v_row.quantity,
        shipping_cost = v_row.shipping_cost, ad_fee = v_row.ad_fee, add_fee = v_row.add_fee,
        net_profit = v_row.net_profit, date_paid = v_row.date_paid, ship_by_date = v_row.ship_by_date,
        delivery_date = v_row.delivery_date, order_date = v_row.order_date, order_status = v_row.order_status,
        shipped_at = v_row.shipped_at, tracking_number = v_row.tracking_number, synced_at = now()
      where o.id = v_row.id and o.user_id = p_user_id;
      v_updated := v_updated + 1;
    exception when others then
      v_failed := v_failed + 1;
      raise warning 'save_ebay_orders: update failed (%)', sqlstate;
    end;
  end loop;

  return jsonb_build_object('status', 'saved', 'added', v_added, 'updated', v_updated,
    'failed', v_failed, 'exists', to_jsonb(v_exists));
end;
$$;

revoke all on function public.begin_order_sync(uuid, boolean, timestamptz, uuid) from public, anon, authenticated;
revoke all on function public.save_ebay_orders(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.begin_order_sync(uuid, boolean, timestamptz, uuid) to service_role;
grant execute on function public.save_ebay_orders(uuid, uuid, jsonb, jsonb) to service_role;
