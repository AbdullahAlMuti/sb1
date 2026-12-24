-- Must Sell: the owner pastes supplier links, sellers save the products to eBay with one click.
-- 1. One computer, the owner's, reads the supplier pages. The rules for what is saved are here.
-- 2. A reading that failed or looks wrong never changes a price.
-- 3. A seller's click goes through the Bulk Lister queue and starts nothing else that waits there.
-- Locks are taken in one order everywhere: settings, product, seller's queue.

-- 1. The products -----------------------------------------------------------------

create table public.must_sell_products (
  id uuid primary key default gen_random_uuid(),
  supplier text not null check (supplier in ('amazon', 'walmart', 'aliexpress')),
  supplier_item_id text not null,
  url text not null,
  title text,
  images text[] not null default '{}',
  supplier_ids text[] not null default '{}',
  currency text not null default 'USD' check (currency = 'USD'),
  price_min numeric(10,2) check (price_min > 0),
  price_max numeric(10,2) check (price_max >= price_min),
  shipping_cost numeric(10,2) check (shipping_cost >= 0),
  stock_state text check (stock_state in ('in_stock', 'out_of_stock')),
  stock_count integer check (stock_count >= 0),
  rating numeric(3,2),
  review_count integer,
  variation_count integer,
  previous_price numeric(10,2),
  price_changed_at timestamptz,
  suspect_min numeric(10,2),
  suspect_max numeric(10,2),
  status text not null default 'reading' check (status in ('reading', 'showing', 'out_of_stock', 'needs_you')),
  reason_code text,
  reason text,
  hidden boolean not null default false,
  position numeric not null,
  claim_id uuid,
  claimed_at timestamptz,
  last_checked_at timestamptz,
  next_check_at timestamptz not null default now(),
  failed_checks integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (supplier, supplier_item_id)
);
comment on column public.must_sell_products.supplier_ids is 'Every number the supplier uses for this product and its variations.';
comment on column public.must_sell_products.shipping_cost is 'Empty: the page did not say.';
comment on column public.must_sell_products.stock_count is 'Empty: unknown. Never a guess.';
comment on column public.must_sell_products.suspect_min is 'A price that moved by more than half. Saved only when a second reading agrees.';
comment on column public.must_sell_products.claim_id is 'Set while a page is read. Still set at the next turn: no answer came.';
comment on column public.must_sell_products.last_checked_at is 'The last good reading.';

create trigger trg_must_sell_products_updated_at before update on public.must_sell_products
  for each row execute function public.set_updated_at();

create table public.must_sell_settings (
  id boolean primary key default true check (id), -- one row
  check_hours integer not null default 12 check (check_hours in (6, 12, 24)),
  worker_id uuid,
  next_page_at timestamptz,
  last_worked_at timestamptz,
  pause_code text,
  pause_message text
);
comment on column public.must_sell_settings.worker_id is 'The one computer that checks. Empty: checking is off.';
insert into public.must_sell_settings default values;

alter table public.must_sell_products enable row level security;
alter table public.must_sell_settings enable row level security;
create policy "Admins read the Must Sell products" on public.must_sell_products
  for select to authenticated using ((select public.is_admin((select auth.uid()))));
create policy "Admins read the Must Sell settings" on public.must_sell_settings
  for select to authenticated using ((select public.is_admin((select auth.uid()))));
revoke all on public.must_sell_products, public.must_sell_settings from anon, authenticated;
grant select on public.must_sell_products, public.must_sell_settings to authenticated;
grant all on public.must_sell_products, public.must_sell_settings to service_role;

-- Finds the sellers of a product, whoever they are.
create index idx_listings_supplier_product on public.listings (supplier, supplier_product_id)
  where supplier_product_id is not null;

-- 2. The queue knows Must Sell ------------------------------------------------------

-- Both tables at once and in the order the app uses, so this cannot block a running list from the other side.
-- When that takes too long the whole file stops, and can be run again.
do $$ begin
  perform set_config('lock_timeout', '5s', true);
  lock table public.bulk_queues, public.bulk_job_items in access exclusive mode;
end $$;

alter table public.bulk_job_items
  add column must_sell_product_id uuid references public.must_sell_products(id) on delete set null;
create index idx_bji_must_sell_product on public.bulk_job_items (must_sell_product_id) where must_sell_product_id is not null;
alter table public.bulk_job_items drop constraint bulk_job_items_source_check;
alter table public.bulk_job_items add constraint bulk_job_items_source_check
  check (source in ('paste', 'csv', 'extension', 'must_sell'));

alter table public.bulk_queues add column scope text not null default 'all' check (scope in ('all', 'must_sell'));
comment on column public.bulk_queues.scope is 'must_sell: this run hands out Must Sell items only. The other links keep waiting.';

-- As before, and it always runs everything.
create or replace function public.bulk_start(p_accept_rules boolean default false, p_interval_seconds integer default null, p_use_ai_title boolean default null)
returns public.bulk_queues
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  q public.bulk_queues;
begin
  if v_user is null or not public.has_feature(v_user, 'bulk_lister') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  q := public.lock_bulk_queue(v_user);
  if q.rules_accepted_at is null and p_accept_rules is not true then
    raise exception 'rules_not_accepted' using errcode = 'P0001';
  end if;
  update public.bulk_queues set
    state = 'running', scope = 'all', pause_code = null, pause_message = null, errors_in_a_row = 0,
    next_item_at = case when q.state = 'running' then next_item_at end,
    started_at = case when q.state = 'idle' or started_at is null then now() else started_at end,
    rules_accepted_at = coalesce(rules_accepted_at, now()),
    interval_seconds = least(600, greatest(10, coalesce(p_interval_seconds, interval_seconds))),
    use_ai_title = coalesce(p_use_ai_title, use_ai_title),
    updated_at = now()
  where user_id = v_user returning * into q;
  return q;
end;
$$;

-- As before, but Must Sell items go first, and a must_sell run sees nothing else.
create or replace function public.bulk_claim(p_user_id uuid, p_worker_id uuid, p_paused_suppliers text[] default '{}') returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  q public.bulk_queues;
  i public.bulk_job_items;
begin
  q := public.lock_bulk_queue(p_user_id);
  if q.lease_until > now() then
    return jsonb_build_object('status', 'busy', 'seconds', ceil(extract(epoch from q.lease_until - now())));
  end if;

  -- Whoever worked on these has been silent for three minutes.
  update public.bulk_job_items set
    status = case when status = 'uploading' then 'needs_check' when attempts >= 3 then 'failed' else 'queued' end,
    error_code = case when status = 'uploading' or attempts >= 3 then 'lost_contact' end,
    error = case
      when status = 'uploading' then 'We lost contact while the draft was being created. Look for it on eBay.'
      when attempts >= 3 then 'Chrome was closed or lost its connection three times. Nothing was sent to eBay.' end,
    finished_at = case when status = 'uploading' or attempts >= 3 then now() end,
    claim_id = case when status = 'uploading' then claim_id end
  where user_id = p_user_id and status in ('scraping', 'uploading');

  if q.state <> 'running' then
    update public.bulk_queues set worker_id = null, lease_until = null where user_id = p_user_id;
    return jsonb_build_object('status', q.state, 'code', q.pause_code);
  end if;

  -- A new try of something the owner took away meanwhile. The rest is skipped at that moment, by must_sell_drop_waiting.
  update public.bulk_job_items w set status = 'skipped', error_code = 'removed',
    error = 'This product is no longer on Must Sell.', finished_at = now()
  where w.user_id = p_user_id and w.status = 'queued' and w.source = 'must_sell' and not exists (
    select 1 from public.must_sell_products p where p.id = w.must_sell_product_id and public.must_sell_visible(p));

  if not exists (select 1 from public.bulk_job_items where user_id = p_user_id and status = 'queued' and (q.scope = 'all' or source = 'must_sell')) then
    update public.bulk_queues set state = 'idle', worker_id = null, lease_until = null, seen_at = now(), updated_at = now() where user_id = p_user_id;
    return jsonb_build_object('status', 'idle');
  end if;

  if q.next_item_at > now() then
    update public.bulk_queues set seen_at = now() where user_id = p_user_id;
    return jsonb_build_object('status', 'wait', 'seconds', ceil(extract(epoch from q.next_item_at - now())));
  end if;

  update public.bulk_job_items set status = 'scraping', claim_id = gen_random_uuid(), attempts = attempts + 1, error = null, error_code = null
  where id = (
    select id from public.bulk_job_items
    where user_id = p_user_id and status = 'queued' and (q.scope = 'all' or source = 'must_sell') and supplier <> all (coalesce(p_paused_suppliers, '{}'))
    order by (source = 'must_sell') desc, position, created_at, id limit 1
  ) returning * into i;
  if not found then
    update public.bulk_queues set state = 'paused', pause_code = 'supplier_paused', pause_message = null, updated_at = now() where user_id = p_user_id;
    return jsonb_build_object('status', 'paused', 'code', 'supplier_paused');
  end if;

  update public.bulk_queues set worker_id = p_worker_id, lease_until = now() + interval '3 minutes', seen_at = now(), updated_at = now()
  where user_id = p_user_id;
  return jsonb_build_object('status', 'item', 'claimId', i.claim_id, 'useAiTitle', q.use_ai_title, 'item', jsonb_build_object(
    'id', i.id, 'url', i.supplier_url, 'supplier', i.supplier, 'supplierItemId', i.supplier_item_id,
    'overrides', i.draft_overrides, 'priceConfirmed', i.price_confirmed));
end;
$$;

-- 3. Shared rules --------------------------------------------------------------------

create function public.must_sell_visible(p public.must_sell_products) returns boolean
language sql stable security definer set search_path = ''
as $$
  select not p.hidden and p.status in ('showing', 'out_of_stock') and p.price_min is not null
    and coalesce(p.last_checked_at > now() - interval '7 days', false);
$$;

-- How many sellers listed it, whatever variation they chose.
create function public.must_sell_sellers(p public.must_sell_products) returns bigint
language sql stable security definer set search_path = ''
as $$
  select count(distinct l.user_id) from public.listings l
  where l.supplier = p.supplier and l.supplier_product_id = any (p.supplier_ids || p.supplier_item_id);
$$;

-- This seller's own listing of it: 'live', 'draft' or null. An ended one does not count.
create function public.must_sell_own_listing(p_user_id uuid, p public.must_sell_products) returns text
language sql stable security definer set search_path = ''
as $$
  -- People also type an ASIN in small letters.
  with ids as (select upper(u.id) as id from unnest(p.supplier_ids || p.supplier_item_id) u(id))
  select case when bool_or(l.status <> 'draft') then 'live' when count(*) > 0 then 'draft' end
  from public.listings l
  where l.user_id = p_user_id and l.status in ('draft', 'active', 'paused', 'out_of_stock')
    -- A listing added by hand has an ASIN and no supplier.
    and coalesce(l.supplier, 'amazon') = p.supplier
    and (upper(l.supplier_product_id) in (select id from ids) or upper(l.amazon_asin) in (select id from ids));
$$;

-- The product is gone: sellers' waiting items end. Items being worked on are left alone.
create function public.must_sell_drop_waiting(p_product_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid;
begin
  for v_user in
    select distinct user_id from public.bulk_job_items
    where must_sell_product_id = p_product_id and status = 'queued' order by user_id
  loop
    perform public.lock_bulk_queue(v_user);
    update public.bulk_job_items set status = 'skipped', error_code = 'removed',
      error = 'This product is no longer on Must Sell.', finished_at = now()
    where user_id = v_user and must_sell_product_id = p_product_id and status = 'queued';
  end loop;
end;
$$;

-- 4. For the owner ---------------------------------------------------------------------

-- p_urls: clean links from the page's reader.
create function public.must_sell_add(p_urls text[]) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_url text;
  v_link text[];
  v_supplier text;
  v_position numeric;
  v_added text[] := '{}';
  v_existing text[] := '{}';
  v_refused text[] := '{}';
begin
  if not public.is_admin(auth.uid()) then raise exception 'not_allowed' using errcode = '42501'; end if;
  select coalesce(max(position), 0) into v_position from public.must_sell_products;

  foreach v_url in array coalesce(p_urls, '{}') loop
    v_link := regexp_match(v_url,
      '^https://www\.(?:amazon\.com/dp/([A-Z0-9]{10})|walmart\.com/ip/(?:[^/?#]+/)?([0-9]+)|aliexpress\.(?:com|us)/item/([0-9]+)\.html)$');
    v_supplier := case when v_link[1] is not null then 'amazon' when v_link[2] is not null then 'walmart' when v_link[3] is not null then 'aliexpress' end;
    if v_supplier is null then
      v_refused := v_refused || coalesce(v_url, '');
      continue;
    end if;
    v_position := v_position + 1;
    insert into public.must_sell_products (supplier, supplier_item_id, url, position)
    values (v_supplier, coalesce(v_link[1], v_link[2], v_link[3]), v_url, v_position)
    on conflict do nothing;
    if found then v_added := v_added || v_url; else v_existing := v_existing || v_url; end if;
  end loop;

  if cardinality(v_added) > 0 then
    perform public.log_admin_action(null, 'must_sell_add', 'must_sell_product', null, null, cardinality(v_added)::text, null,
      jsonb_build_object('urls', v_added));
  end if;
  return jsonb_build_object('added', cardinality(v_added), 'existing', to_jsonb(v_existing), 'refused', to_jsonb(v_refused));
end;
$$;

-- p_action: hide, show, check, top or remove.
create function public.must_sell_edit(p_id uuid, p_action text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  p public.must_sell_products;
begin
  if not public.is_admin(auth.uid()) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_action is null or p_action not in ('hide', 'show', 'check', 'top', 'remove') then
    raise exception 'bad_action' using errcode = '22023';
  end if;
  select * into p from public.must_sell_products where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;

  if p_action in ('hide', 'show') then
    update public.must_sell_products set hidden = (p_action = 'hide') where id = p_id;
  elsif p_action = 'check' then
    update public.must_sell_products set
      status = case when status = 'needs_you' then 'reading' else status end,
      reason_code = null, reason = null, suspect_min = null, suspect_max = null, failed_checks = 0, next_check_at = now(),
      claim_id = case when claimed_at > now() - interval '10 minutes' then claim_id end -- being read right now
    where id = p_id;
  elsif p_action = 'top' then
    update public.must_sell_products set position = (select min(position) - 1 from public.must_sell_products) where id = p_id;
  end if;
  if p_action in ('hide', 'remove') then perform public.must_sell_drop_waiting(p_id); end if;
  if p_action = 'remove' then delete from public.must_sell_products where id = p_id; end if;

  perform public.log_admin_action(null, 'must_sell_' || p_action, 'must_sell_product', p_id::text, null, null, null,
    jsonb_build_object('url', p.url, 'title', p.title));
end;
$$;

create function public.must_sell_admin() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin(auth.uid()) then raise exception 'not_allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'settings', (select to_jsonb(s) - 'id' from public.must_sell_settings s),
    'products', (
      select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('sellers', public.must_sell_sellers(p)) order by p.position, p.created_at, p.id), '[]')
      from public.must_sell_products p
    ));
end;
$$;

-- Counts from each product's next check on.
create function public.must_sell_set_hours(p_hours integer) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin(auth.uid()) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_hours is null or p_hours not in (6, 12, 24) then raise exception 'bad_hours' using errcode = '22023'; end if;
  update public.must_sell_settings set check_hours = p_hours where id;
end;
$$;

-- The owner solved the CAPTCHA.
create function public.must_sell_continue() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin(auth.uid()) then raise exception 'not_allowed' using errcode = '42501'; end if;
  update public.must_sell_settings set pause_code = null, pause_message = null where id;
end;
$$;

-- 5. For the seller ----------------------------------------------------------------------

-- "List it". No products means "Continue".
create function public.must_sell_list(p_ids uuid[], p_accept_rules boolean default false) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_ids uuid[] := coalesce(p_ids, '{}');
  v_id uuid;
  q public.bulk_queues;
  p public.must_sell_products;
  i public.bulk_job_items;
  v_waiting integer;
  v_position integer;
  v_added integer := 0;
  v_unavailable uuid[] := '{}';
  c_limit constant integer := 200;
begin
  if v_user is null or not public.has_feature(v_user, 'top_selling_products') or not public.has_feature(v_user, 'bulk_lister') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if cardinality(v_ids) > c_limit then raise exception 'queue_full' using errcode = 'P0001'; end if;
  -- Nobody can hide or remove these until the items are in the queue.
  perform 1 from public.must_sell_products where id = any (v_ids) order by id for share;
  q := public.lock_bulk_queue(v_user);
  if q.rules_accepted_at is null and p_accept_rules is not true then
    raise exception 'rules_not_accepted' using errcode = 'P0001';
  end if;
  update public.bulk_queues set rules_accepted_at = coalesce(rules_accepted_at, now()) where user_id = v_user;
  select count(*) filter (where status = 'queued'), coalesce(max(position), 0)
    into v_waiting, v_position from public.bulk_job_items where user_id = v_user;

  for v_id in select u.id from unnest(v_ids) with ordinality u(id, n) group by u.id order by min(u.n) loop
    select * into p from public.must_sell_products where id = v_id;
    if not found or p.status <> 'showing' or not public.must_sell_visible(p) then
      v_unavailable := v_unavailable || v_id;
      continue;
    end if;
    -- It is being worked on, or a draft exists or may exist, whatever came after it: never a second one.
    continue when exists (
      select 1 from public.bulk_job_items
      where user_id = v_user and supplier = p.supplier and supplier_item_id = p.supplier_item_id
        and status in ('scraping', 'uploading', 'needs_check', 'listed'));
    -- The same for a draft or listing made in another way.
    continue when public.must_sell_own_listing(v_user, p) is not null;
    -- The item that waits, else the newest one that failed or was skipped.
    select * into i from public.bulk_job_items
    where user_id = v_user and supplier = p.supplier and supplier_item_id = p.supplier_item_id
    order by (status = 'queued') desc, created_at desc, id limit 1;

    if i.status is distinct from 'queued' then
      if v_waiting >= c_limit then raise exception 'queue_full' using errcode = 'P0001'; end if;
      v_waiting := v_waiting + 1;
    end if;
    v_position := v_position + 1;
    if i.id is null then
      insert into public.bulk_job_items (user_id, supplier, supplier_url, supplier_item_id, source, must_sell_product_id, position, title, image_url)
      values (v_user, p.supplier, p.url, p.supplier_item_id, 'must_sell', p.id, v_position, p.title, p.images[1]);
    else
      -- What the seller typed stays. "List anyway" was for the earlier try: a price below cost is asked again.
      update public.bulk_job_items set
        price_confirmed = i.status = 'queued' and i.price_confirmed,
        status = 'queued', source = 'must_sell', must_sell_product_id = p.id, supplier_url = p.url, position = v_position,
        attempts = 0, error = null, error_code = null, finished_at = null
      where id = i.id;
    end if;
    v_added := v_added + 1;
  end loop;

  -- A run that is going stays as it is: a click must not reset its count of errors.
  if cardinality(v_ids) = 0 or (v_added > 0 and q.state <> 'running') then
    perform public.bulk_start();
    -- Continue after a problem goes on with the run that stopped. Anything else starts Must Sell only.
    update public.bulk_queues set scope = case
      when q.state = 'running' or (cardinality(v_ids) = 0 and q.state = 'paused' and q.pause_code <> 'seller') then q.scope
      else 'must_sell' end
    where user_id = v_user;
  end if;
  return jsonb_build_object('added', v_added, 'unavailable', to_jsonb(v_unavailable));
end;
$$;

-- The page's products, through the must-sell function only. It adds this seller's prices.
create function public.must_sell_page(p_user_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'url', p.url, 'supplier', p.supplier, 'title', p.title, 'image', coalesce(p.images[1], ''),
    'costMin', p.price_min, 'costMax', p.price_max, 'shippingCost', p.shipping_cost,
    'stock', p.stock_state, 'stockCount', p.stock_count,
    'rating', p.rating, 'reviewCount', p.review_count, 'variationCount', p.variation_count,
    'change', case when p.price_changed_at > now() - interval '7 days' then
      case when p.price_min > p.previous_price then 'up' when p.price_min < p.previous_price then 'down' end end,
    'checkedAt', p.last_checked_at,
    -- A few sellers are nobody's business.
    'sellers', case when s.sellers >= 5 then s.sellers end,
    'listing', public.must_sell_own_listing(p_user_id, p)
  ) order by p.stock_state = 'out_of_stock', p.position, p.created_at, p.id), '[]')
  from public.must_sell_products p cross join lateral (select public.must_sell_sellers(p) as sellers) s
  where public.must_sell_visible(p);
$$;

-- 6. For the owner's extension, through the must-sell-check function only. ------------------

-- On: this computer takes over. Off: only the computer that checks can stop it.
create function public.must_sell_switch(p_worker uuid, p_on boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_worker is null or p_on is null then raise exception 'bad_switch' using errcode = '22023'; end if;
  if p_on then
    update public.must_sell_settings set worker_id = p_worker where id;
  else
    update public.must_sell_settings set worker_id = null where id and worker_id = p_worker;
  end if;
end;
$$;

-- Hands out the next page to read.
create function public.must_sell_claim(p_worker uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  s public.must_sell_settings;
  p public.must_sell_products;
  v_no_answer boolean;
begin
  select * into s from public.must_sell_settings where id for update;
  if p_worker is null or s.worker_id is distinct from p_worker then return jsonb_build_object('status', 'off'); end if;
  if s.pause_code is not null then return jsonb_build_object('status', 'paused', 'code', s.pause_code); end if;
  if s.next_page_at > now() then
    return jsonb_build_object('status', 'wait', 'seconds', ceil(extract(epoch from s.next_page_at - now())));
  end if;

  -- Pages that got no answer the last time go behind the others.
  select * into p from public.must_sell_products
  where not hidden and status <> 'needs_you' and next_check_at <= now()
  order by (claim_id is not null), last_checked_at nulls first, next_check_at, position, id limit 1 for update;
  if not found then
    update public.must_sell_settings set last_worked_at = now() where id;
    return jsonb_build_object('status', 'idle');
  end if;

  -- No answer the last time counts only when another page was read since. Else the computer or the server may be broken, not this page.
  v_no_answer := p.claim_id is not null and exists (select 1 from public.must_sell_products where last_checked_at > p.claimed_at);
  if v_no_answer and p.failed_checks >= 2 then
    update public.must_sell_products set status = 'needs_you', claim_id = null, failed_checks = failed_checks + 1,
      reason_code = 'no_answer', reason = 'The page could not be read three times in a row.'
    where id = p.id;
    perform public.must_sell_drop_waiting(p.id);
    return jsonb_build_object('status', 'wait', 'seconds', 1); -- no page was opened: ask again
  end if;

  -- Ten minutes to finish. A page that stops the reader comes back later and blocks nothing.
  update public.must_sell_products set claim_id = gen_random_uuid(), claimed_at = now(), next_check_at = now() + interval '10 minutes',
    failed_checks = failed_checks + case when v_no_answer then 1 else 0 end
  where id = p.id returning * into p;
  update public.must_sell_settings set next_page_at = now() + interval '20 seconds' where id;
  return jsonb_build_object('status', 'item', 'claimId', p.claim_id, 'item', jsonb_build_object(
    'url', p.url, 'supplier', p.supplier, 'supplierItemId', p.supplier_item_id));
end;
$$;

-- p_reading: checked by the must-sell-check function. Here it is compared with what we have.
create function public.must_sell_save(p_worker uuid, p_claim uuid, p_reading jsonb) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  s public.must_sell_settings;
  p public.must_sell_products;
  v_min numeric := round((p_reading ->> 'priceMin')::numeric, 2);
  v_max numeric := case when v_min is not null then coalesce(round((p_reading ->> 'priceMax')::numeric, 2), v_min) end;
  v_stock text := p_reading ->> 'stockState';
  v_images text[] := array(select jsonb_array_elements_text(case jsonb_typeof(p_reading -> 'images') when 'array' then p_reading -> 'images' end));
  v_ids text[] := array(select jsonb_array_elements_text(case jsonb_typeof(p_reading -> 'supplierIds') when 'array' then p_reading -> 'supplierIds' end));
begin
  select * into s from public.must_sell_settings where id for update;
  if p_worker is null or s.worker_id is distinct from p_worker then return 'stale'; end if;
  -- The page was open until now, so the pause starts now.
  update public.must_sell_settings set next_page_at = now() + interval '20 seconds' where id;
  select * into p from public.must_sell_products where claim_id = p_claim for update;
  if not found or p.claimed_at <= now() - interval '10 minutes' then return 'stale'; end if;
  if v_stock is null or v_stock not in ('in_stock', 'out_of_stock') or (v_min is null and v_stock = 'in_stock') or v_min <= 0 or v_max < v_min then
    raise exception 'bad_reading' using errcode = '22023';
  end if;
  update public.must_sell_settings set last_worked_at = now() where id;

  if v_min is not null and p.suspect_min is not null then
    if (v_min, v_max) is distinct from (p.suspect_min, p.suspect_max) then
      update public.must_sell_products set status = 'needs_you', claim_id = null, reason_code = 'price_jump',
        reason = 'The price moved by more than half, and two readings did not agree.'
      where id = p.id;
      perform public.must_sell_drop_waiting(p.id);
      return 'needs_you';
    end if;
  elsif abs(v_min - p.price_min) > p.price_min / 2 or abs(v_max - p.price_max) > p.price_max / 2 then
    update public.must_sell_products set suspect_min = v_min, suspect_max = v_max, claim_id = null, next_check_at = now() where id = p.id;
    return 'again';
  end if;

  update public.must_sell_products set
    title = coalesce(nullif(trim(p_reading ->> 'title'), ''), title),
    -- Sold out pages often show no photos, variations or price: the old ones stay.
    images = case when cardinality(v_images) > 0 then v_images else images end,
    supplier_ids = case when cardinality(array_remove(v_ids, supplier_item_id)) > 0 or cardinality(supplier_ids) = 0
      then array(select distinct x from unnest(supplier_item_id || v_ids) x order by x) else supplier_ids end,
    price_min = coalesce(v_min, price_min),
    price_max = case when v_min is null then price_max else v_max end,
    previous_price = case when v_min <> price_min then price_min else previous_price end,
    price_changed_at = case when v_min <> price_min then now() else price_changed_at end,
    shipping_cost = (p_reading ->> 'shippingCost')::numeric,
    stock_state = v_stock,
    stock_count = (p_reading ->> 'stockCount')::integer,
    rating = (p_reading ->> 'rating')::numeric,
    review_count = (p_reading ->> 'reviewCount')::integer,
    variation_count = (p_reading ->> 'variationCount')::integer,
    suspect_min = null, suspect_max = null,
    status = case v_stock when 'in_stock' then 'showing' else 'out_of_stock' end,
    reason_code = null, reason = null, failed_checks = 0, claim_id = null,
    last_checked_at = now(), next_check_at = now() + make_interval(hours => s.check_hours)
  where id = p.id;
  return 'saved';
end;
$$;

-- The page could not be read, or is not a product we can sell. Price, stock and the time of the last good reading stay.
create function public.must_sell_problem(p_worker uuid, p_claim uuid, p_code text, p_message text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  s public.must_sell_settings;
  p public.must_sell_products;
begin
  select * into s from public.must_sell_settings where id for update;
  if p_worker is null or s.worker_id is distinct from p_worker then return 'stale'; end if;
  -- The page was open until now, so the pause starts now.
  update public.must_sell_settings set next_page_at = now() + interval '20 seconds' where id;
  select * into p from public.must_sell_products where claim_id = p_claim for update;
  if not found or p.claimed_at <= now() - interval '10 minutes' then return 'stale'; end if;
  update public.must_sell_settings set last_worked_at = now() where id;

  if p_code = 'captcha' then
    update public.must_sell_settings set pause_code = 'captcha', pause_message = left(p_message, 300) where id;
    update public.must_sell_products set claim_id = null, next_check_at = now() where id = p.id;
    return 'paused';
  end if;

  if p_code in ('brand', 'not_usd', 'not_new', 'wrong_page') or p.failed_checks >= 2 then
    update public.must_sell_products set status = 'needs_you', claim_id = null, failed_checks = failed_checks + 1,
      reason_code = left(p_code, 40), reason = left(p_message, 500)
    where id = p.id;
    perform public.must_sell_drop_waiting(p.id);
    return 'needs_you';
  end if;
  update public.must_sell_products set claim_id = null, failed_checks = failed_checks + 1, next_check_at = now() + interval '1 hour' where id = p.id;
  return 'retry';
end;
$$;

do $do$
declare
  f regprocedure;
begin
  foreach f in array array[
    'public.must_sell_visible(public.must_sell_products)', 'public.must_sell_sellers(public.must_sell_products)', 'public.must_sell_page(uuid)',
    'public.must_sell_own_listing(uuid,public.must_sell_products)',
    'public.must_sell_drop_waiting(uuid)', 'public.must_sell_switch(uuid,boolean)',
    'public.must_sell_claim(uuid)', 'public.must_sell_save(uuid,uuid,jsonb)', 'public.must_sell_problem(uuid,uuid,text,text)'
  ]::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
  foreach f in array array[
    'public.must_sell_add(text[])', 'public.must_sell_edit(uuid,text)', 'public.must_sell_admin()',
    'public.must_sell_set_hours(integer)', 'public.must_sell_continue()', 'public.must_sell_list(uuid[],boolean)'
  ]::regprocedure[] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$do$;
