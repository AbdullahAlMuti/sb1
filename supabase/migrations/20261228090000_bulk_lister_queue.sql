-- Bulk Lister: the server keeps the queue, the seller's own browser does the work.
-- 1. One item at a time per seller, however many computers are open.
-- 2. The server is told before eBay is. An item that lost contact after that point is
--    never tried again by itself, because a draft may already exist.
-- 3. The seller changes the queue only through the functions below.
-- Nothing here can sign in to eBay: only links, prices and results are stored.

-- 1. The queue -------------------------------------------------------------------

create table public.bulk_queues (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  state text not null default 'idle' check (state in ('idle', 'running', 'paused')),
  pause_code text,
  pause_message text,
  interval_seconds integer not null default 15 check (interval_seconds between 10 and 600),
  use_ai_title boolean not null default false,
  worker_id uuid,
  lease_until timestamptz,
  seen_at timestamptz,
  next_item_at timestamptz,
  errors_in_a_row integer not null default 0,
  started_at timestamptz,
  rules_accepted_at timestamptz,
  updated_at timestamptz not null default now()
);
comment on column public.bulk_queues.lease_until is 'Until when worker_id alone may work on this queue.';
comment on column public.bulk_queues.started_at is 'When this run began. A pause does not begin a new one.';
comment on column public.bulk_queues.seen_at is 'When a browser last worked on this queue.';

alter table public.bulk_queues enable row level security;
create policy "Sellers read their own bulk queue" on public.bulk_queues
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.bulk_queues from anon, authenticated;
grant select on public.bulk_queues to authenticated;

alter table public.bulk_job_items
  add column claim_id uuid,
  add column attempts integer not null default 0,
  add column error_code text,
  add column ebay_draft_id text,
  add column price_confirmed boolean not null default false,
  add column finished_at timestamptz;

alter table public.bulk_job_items drop constraint bulk_job_items_status_check;
alter table public.bulk_job_items add constraint bulk_job_items_status_check
  check (status in ('queued', 'scraping', 'uploading', 'listed', 'failed', 'skipped', 'needs_check'));
comment on column public.bulk_job_items.status is
  'scraping: claimed, eBay not contacted yet. uploading: eBay was, or is being, asked for a draft. listed: the draft is on eBay. needs_check: a draft may exist, only the seller can tell.';

-- 2. Rows from the old version. No run starts by itself: nobody has a queue row yet. ---

drop index if exists public.idx_bji_user_url_pending;

update public.bulk_job_items set
  status = case status when 'uploading' then 'needs_check' else 'queued' end,
  error = case status when 'uploading' then 'We lost contact while the draft was being created. Look for it on eBay.' end,
  error_code = case status when 'uploading' then 'lost_contact' end
where status in ('uploading', 'scraping');

update public.bulk_job_items i set
  supplier = l.supplier, supplier_item_id = l.id, supplier_url = l.url
from (
  select r.id as row_id, 'amazon' as supplier, upper(m[1]) as id, 'https://www.amazon.com/dp/' || upper(m[1]) as url
  from public.bulk_job_items r, regexp_match(r.supplier_url, '^https?://(?:[a-z]+\.)?amazon\.com/(?:.*/)?(?:dp|gp/product|gp/aw/d)/([A-Za-z0-9]{10})(?:[/?#]|$)') m
  where m is not null
  union all
  select r.id, 'walmart', m[1], 'https://www.walmart.com/ip/' || m[1]
  from public.bulk_job_items r, regexp_match(r.supplier_url, '^https?://(?:www\.)?walmart\.com/ip/(?:[^/]+/)?([0-9]+)(?:[/?#]|$)') m
  where m is not null
) l
where l.row_id = i.id and i.status in ('queued', 'needs_check');

update public.bulk_job_items set status = 'failed', error_code = 'bad_link',
  error = 'This link cannot be used any more. Add the product again with a US store link.'
where status = 'queued'
  and supplier_url !~ '^https://www\.(amazon\.com/dp/[A-Z0-9]{10}|walmart\.com/ip/[0-9]+)$';

update public.bulk_job_items i set status = 'skipped', error_code = 'repeated', error = 'Repeated. The same product was already in the queue.'
from (
  select id, row_number() over (partition by user_id, supplier, supplier_item_id order by (status = 'needs_check') desc, created_at, id) as n
  from public.bulk_job_items where status in ('queued', 'needs_check') and supplier_item_id is not null
) d
where d.id = i.id and d.n > 1;

-- The same supplier product has one place in the queue.
create unique index idx_bji_one_place_in_queue on public.bulk_job_items (user_id, supplier, supplier_item_id)
  where status in ('queued', 'scraping', 'uploading', 'needs_check');

-- 3. Sellers read their rows. Everything else goes through a function. ----------------

drop policy if exists bji_owner on public.bulk_job_items;
create policy "Sellers read their own bulk items" on public.bulk_job_items
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Adding bulk items needs the bulk lister" on public.bulk_job_items;
revoke all on public.bulk_job_items from anon, authenticated;
grant select on public.bulk_job_items to authenticated;

-- Locks the seller's queue, so changes to it happen one after the other.
create function public.lock_bulk_queue(p_user_id uuid) returns public.bulk_queues
language plpgsql security definer set search_path = ''
as $$
declare
  q public.bulk_queues;
begin
  insert into public.bulk_queues (user_id) values (p_user_id) on conflict (user_id) do nothing;
  select * into q from public.bulk_queues where user_id = p_user_id for update;
  return q;
end;
$$;

-- p_items: [{url, title, price, sku}] with clean links from the page's reader.
create function public.bulk_add(p_items jsonb, p_source text default 'paste') returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_item jsonb;
  v_link text[];
  v_supplier text;
  v_price numeric;
  v_waiting integer;
  v_position integer;
  v_added integer := 0;
  v_refused text[] := '{}';
  c_limit constant integer := 200;
begin
  if v_user is null or not public.has_feature(v_user, 'bulk_lister') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 1000 then
    raise exception 'bad_items' using errcode = '22023';
  end if;
  perform public.lock_bulk_queue(v_user);
  select count(*) filter (where status = 'queued'), coalesce(max(position), 0)
    into v_waiting, v_position from public.bulk_job_items where user_id = v_user;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_link := regexp_match(v_item ->> 'url',
      '^https://www\.(?:amazon\.com/dp/([A-Z0-9]{10})|walmart\.com/ip/(?:[^/?#]+/)?([0-9]+)|aliexpress\.(?:com|us)/item/([0-9]+)\.html)$');
    v_supplier := case when v_link[1] is not null then 'amazon' when v_link[2] is not null then 'walmart' when v_link[3] is not null then 'aliexpress' end;
    if jsonb_typeof(v_item -> 'price') = 'number' then
      v_price := round((v_item ->> 'price')::numeric, 2);
    else
      v_price := null;
    end if;
    if v_supplier is null or v_waiting >= c_limit or v_price <= 0 or v_price >= 1000000
       or length(v_item ->> 'title') > 80 or length(v_item ->> 'sku') > 50 then
      v_refused := v_refused || coalesce(v_item ->> 'url', '');
      continue;
    end if;
    v_position := v_position + 1;
    insert into public.bulk_job_items (user_id, supplier, supplier_url, supplier_item_id, source, position, title, draft_overrides)
    values (v_user, v_supplier, v_item ->> 'url', coalesce(v_link[1], v_link[2], v_link[3]),
      case when p_source in ('paste', 'csv', 'extension') then p_source else 'paste' end, v_position,
      nullif(trim(v_item ->> 'title'), ''),
      jsonb_strip_nulls(jsonb_build_object('title', nullif(trim(v_item ->> 'title'), ''), 'price', v_price, 'sku', nullif(trim(v_item ->> 'sku'), ''))))
    on conflict do nothing;
    if found then
      v_added := v_added + 1;
      v_waiting := v_waiting + 1;
    else
      v_refused := v_refused || (v_item ->> 'url');
    end if;
  end loop;
  return jsonb_build_object('added', v_added, 'refused', to_jsonb(v_refused), 'waiting', v_waiting, 'limit', c_limit);
end;
$$;

create function public.bulk_start(p_accept_rules boolean default false, p_interval_seconds integer default null, p_use_ai_title boolean default null)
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
    state = 'running', pause_code = null, pause_message = null, errors_in_a_row = 0,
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

-- The item being worked on is finished first; a draft is never cut in half.
create function public.bulk_pause() returns void
language sql security definer set search_path = ''
as $$
  update public.bulk_queues set state = 'paused', pause_code = 'seller', pause_message = null, updated_at = now()
  where user_id = auth.uid() and state = 'running';
$$;

-- Changes a waiting, failed or skipped item. p_retry puts it back in the queue.
create function public.bulk_edit(
  p_id uuid, p_title text, p_price numeric, p_sku text, p_price_confirmed boolean default false, p_retry boolean default false
) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  if length(trim(p_title)) > 80 or length(trim(p_sku)) > 50 or p_price <= 0 or p_price >= 1000000 then
    raise exception 'bad_values' using errcode = '22023';
  end if;
  perform public.lock_bulk_queue(v_user);
  update public.bulk_job_items set
    draft_overrides = jsonb_strip_nulls(jsonb_build_object('title', nullif(trim(p_title), ''), 'price', round(p_price, 2), 'sku', nullif(trim(p_sku), ''))),
    price_confirmed = coalesce(p_price_confirmed, false),
    status = case when p_retry then 'queued' else status end,
    error = case when p_retry then null else error end,
    error_code = case when p_retry then null else error_code end,
    attempts = case when p_retry then 0 else attempts end,
    finished_at = case when p_retry then null else finished_at end
  where id = p_id and user_id = v_user and status in ('queued', 'failed', 'skipped');
  return found;
exception when unique_violation then
  return false; -- the same product is already waiting
end;
$$;

-- Puts failed items back as they are. Items that may exist on eBay are never included.
create function public.bulk_retry(p_ids uuid[]) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_done integer := 0;
begin
  if v_user is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform public.lock_bulk_queue(v_user);
  foreach v_id in array p_ids loop
    begin
      update public.bulk_job_items set status = 'queued', error = null, error_code = null, attempts = 0, finished_at = null
      where id = v_id and user_id = v_user and status in ('failed', 'skipped') and error_code is distinct from 'bad_link';
      if found then v_done := v_done + 1; end if;
    exception when unique_violation then null;
    end;
  end loop;
  return v_done;
end;
$$;

-- The seller looked on eBay: the draft is there, or it is not and may be tried again.
create function public.bulk_resolve(p_id uuid, p_on_ebay boolean) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null or p_on_ebay is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform public.lock_bulk_queue(v_user);
  update public.bulk_job_items set
    status = case when p_on_ebay then 'listed' else 'queued' end,
    error = null, error_code = case when p_on_ebay then 'seller_confirmed' end, attempts = 0,
    claim_id = null, ebay_draft_id = case when p_on_ebay then ebay_draft_id end,
    finished_at = case when p_on_ebay then now() end
  where id = p_id and user_id = v_user and status = 'needs_check';
  return found;
end;
$$;

create function public.bulk_remove(p_ids uuid[]) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_done integer;
begin
  if v_user is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform public.lock_bulk_queue(v_user);
  delete from public.bulk_job_items where id = any(p_ids) and user_id = v_user and status not in ('scraping', 'uploading');
  get diagnostics v_done = row_count;
  return v_done;
end;
$$;

-- 4. For the extension, through the bulk-lister function only. --------------------------

-- Hands out the next item, to one browser only.
create function public.bulk_claim(p_user_id uuid, p_worker_id uuid, p_paused_suppliers text[] default '{}') returns jsonb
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

  if not exists (select 1 from public.bulk_job_items where user_id = p_user_id and status = 'queued') then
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
    where user_id = p_user_id and status = 'queued' and supplier <> all (coalesce(p_paused_suppliers, '{}'))
    order by position, created_at, id limit 1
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

-- "I am still working." False means: another browser took over, stop.
create function public.bulk_renew(p_user_id uuid, p_claim_id uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.lock_bulk_queue(p_user_id);
  if not exists (select 1 from public.bulk_job_items where user_id = p_user_id and claim_id = p_claim_id and status in ('scraping', 'uploading')) then
    return false;
  end if;
  update public.bulk_queues set lease_until = now() + interval '3 minutes', seen_at = now() where user_id = p_user_id;
  return true;
end;
$$;

-- Called just before eBay is asked for a draft. Only "true" allows it, and only once.
create function public.bulk_before_draft(p_user_id uuid, p_claim_id uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.lock_bulk_queue(p_user_id);
  update public.bulk_job_items set status = 'uploading'
  where user_id = p_user_id and claim_id = p_claim_id and status = 'scraping';
  if not found then return false; end if;
  update public.bulk_queues set lease_until = now() + interval '3 minutes', seen_at = now() where user_id = p_user_id;
  return true;
end;
$$;

-- eBay gave the draft a number: keep it at once, whatever happens next.
create function public.bulk_draft_created(p_user_id uuid, p_claim_id uuid, p_draft_id text) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  update public.bulk_job_items set ebay_draft_id = left(p_draft_id, 64)
  where user_id = p_user_id and claim_id = p_claim_id and status in ('uploading', 'needs_check');
  return found;
end;
$$;

-- Ends an item. Sending the same result twice changes nothing.
-- p_outcome: listed, failed, skipped or requeue. p_pause_code also stops the queue.
create function public.bulk_finish(
  p_user_id uuid, p_claim_id uuid, p_outcome text, p_code text, p_message text,
  p_result jsonb default '{}', p_pause_code text default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  q public.bulk_queues;
  i public.bulk_job_items;
  v_status text;
  v_errors integer;
begin
  if p_outcome is null or p_outcome not in ('listed', 'failed', 'skipped', 'requeue') then
    raise exception 'bad_outcome' using errcode = '22023';
  end if;
  q := public.lock_bulk_queue(p_user_id);
  select * into i from public.bulk_job_items where user_id = p_user_id and claim_id = p_claim_id for update;
  if not found then return jsonb_build_object('status', 'lost'); end if;
  -- A late "it is on eBay" still answers an open question.
  if i.status not in ('scraping', 'uploading') and not (i.status = 'needs_check' and p_outcome = 'listed') then
    return jsonb_build_object('status', 'saved', 'item', i.status);
  end if;

  v_status := case
    when p_outcome = 'listed' then 'listed'
    when i.status = 'uploading' then 'needs_check' -- eBay may have made the draft
    when p_outcome = 'requeue' and p_pause_code is null and i.attempts >= 3 then 'failed'
    when p_outcome = 'requeue' then 'queued'
    else p_outcome end;
  v_errors := case when p_outcome = 'listed' then 0 when v_status in ('failed', 'needs_check') then q.errors_in_a_row + 1 else q.errors_in_a_row end;

  update public.bulk_job_items set
    status = v_status,
    claim_id = case when v_status = 'queued' then null else claim_id end,
    -- Stopped for a reason that is not this item's fault: that was not a try.
    attempts = case when v_status = 'queued' and p_pause_code is not null then greatest(0, attempts - 1) else attempts end,
    error_code = case when v_status = 'queued' then null else left(p_code, 40) end,
    error = case when v_status = 'queued' then null else left(p_message, 500) end,
    finished_at = case when v_status = 'queued' then null else now() end,
    title = coalesce(left(p_result ->> 'title', 300), title),
    image_url = coalesce(left(p_result ->> 'image', 1000), image_url),
    ebay_price = coalesce((p_result ->> 'ebayPrice')::numeric, ebay_price),
    supplier_price = coalesce((p_result ->> 'supplierPrice')::numeric, supplier_price),
    sku = coalesce(left(p_result ->> 'sku', 100), sku),
    variation_count = coalesce((p_result ->> 'variationCount')::integer, variation_count),
    ebay_draft_id = coalesce(left(p_result ->> 'draftId', 64), ebay_draft_id),
    listing_id = coalesce((select l.id from public.listings l where l.id = (p_result ->> 'listingId')::uuid and l.user_id = p_user_id), listing_id)
  where id = i.id;

  update public.bulk_queues set
    lease_until = case when i.status = 'needs_check' then lease_until end,
    worker_id = case when i.status = 'needs_check' then worker_id end,
    seen_at = now(), updated_at = now(),
    next_item_at = now() + make_interval(secs => interval_seconds),
    errors_in_a_row = case when v_errors >= 5 then 0 else v_errors end,
    state = case when state = 'running' and (p_pause_code is not null or v_errors >= 5) then 'paused' else state end,
    pause_code = case when state <> 'running' then pause_code when p_pause_code is not null then left(p_pause_code, 40) when v_errors >= 5 then 'repeated_errors' else pause_code end,
    pause_message = case when state = 'running' and p_pause_code is not null then left(p_message, 300) else pause_message end
  where user_id = p_user_id;
  return jsonb_build_object('status', 'saved', 'item', v_status);
end;
$$;

-- Stops the queue for a reason that is not about one item, such as the plan's limit.
create function public.bulk_hold(p_user_id uuid, p_code text, p_message text default null) returns void
language sql security definer set search_path = ''
as $$
  update public.bulk_queues set state = 'paused', pause_code = left(p_code, 40), pause_message = left(p_message, 300), updated_at = now()
  where user_id = p_user_id and state = 'running';
$$;

do $do$
declare
  f regprocedure;
begin
  foreach f in array array[
    'public.lock_bulk_queue(uuid)', 'public.bulk_claim(uuid,uuid,text[])', 'public.bulk_renew(uuid,uuid)',
    'public.bulk_before_draft(uuid,uuid)', 'public.bulk_draft_created(uuid,uuid,text)',
    'public.bulk_finish(uuid,uuid,text,text,text,jsonb,text)', 'public.bulk_hold(uuid,text,text)'
  ]::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
  foreach f in array array[
    'public.bulk_add(jsonb,text)', 'public.bulk_start(boolean,integer,boolean)', 'public.bulk_pause()',
    'public.bulk_edit(uuid,text,numeric,text,boolean,boolean)', 'public.bulk_retry(uuid[])',
    'public.bulk_resolve(uuid,boolean)', 'public.bulk_remove(uuid[])'
  ]::regprocedure[] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$do$;

-- 5. The seller's download and account deletion include the new table. ------------------

CREATE OR REPLACE FUNCTION public.customer_tables()
RETURNS TABLE (name text, owner_column text, in_download boolean, on_delete text, left_out text[])
LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  VALUES
    -- Selling
    ('auto_orders', 'user_id', true, 'delete', '{}'::text[]),
    ('order_enrichments', 'user_id', true, 'delete', '{}'),
    ('ebay_orders', 'user_id', true, 'delete', '{}'),
    ('order_transactions', 'user_id', true, 'delete', '{}'),
    ('bulk_job_items', 'user_id', true, 'delete', '{}'),
    ('bulk_queues', 'user_id', true, 'delete', '{}'),
    ('inventory_alerts', 'user_id', true, 'delete', '{}'),
    ('notification_logs', 'user_id', true, 'delete', '{}'),
    ('blog_posts', 'user_id', true, 'delete', '{}'),
    ('listing_variations', 'user_id', true, 'delete', '{}'),
    ('listings', 'user_id', true, 'delete', '{}'),
    -- Settings
    ('user_ebay_settings', 'user_id', true, 'delete', '{}'),
    ('user_pricing_settings', 'user_id', true, 'delete', '{}'),
    ('calculator_settings', 'user_id', true, 'delete', '{}'),
    ('notification_settings', 'user_id', true, 'delete', '{}'),
    ('blog_generation_settings', 'user_id', true, 'delete', '{}'),
    ('publishing_destinations', 'user_id', true, 'delete', '{}'),
    ('prompts', 'user_id', true, 'delete', '{}'),
    ('ebay_connections', 'user_id', true, 'delete', '{metadata}'),
    ('seller_profiles', 'user_id', true, 'delete', '{}'),
    -- Use of the product
    ('ebay_sync_logs', 'user_id', true, 'delete', '{}'),
    ('usage_logs', 'user_id', true, 'delete', '{}'),
    ('credit_transactions', 'user_id', true, 'delete', '{}'),
    ('extension_activity_logs', 'user_id', true, 'delete', '{}'),
    ('extension_error_logs', 'user_id', true, 'delete', '{}'),
    ('extension_jobs', 'user_id', false, 'delete', '{}'),
    ('extension_migrations', 'user_id', false, 'delete', '{}'),
    ('extension_session_grants', 'user_id', false, 'delete', '{}'),
    ('extension_pairing_codes', 'approved_by_user_id', false, 'delete', '{}'),
    ('extension_sessions', 'user_id', true, 'delete', '{metadata}'),
    ('extension_devices', 'user_id', true, 'delete', '{metadata}'),
    ('store_design_events', 'user_id', false, 'delete', '{}'),
    ('auth_codes', 'user_id', false, 'delete', '{}'),
    -- What the team wrote about them or set for them
    ('admin_support_notes', 'user_id', false, 'delete', '{}'),
    ('support_notes', 'user_id', false, 'delete', '{}'),
    ('admin_alerts', 'user_id', false, 'delete', '{}'),
    ('feature_overrides', 'user_id', false, 'delete', '{}'),
    ('user_feature_overrides', 'user_id', false, 'delete', '{}'),
    -- Plan and payments
    ('coupon_usages', 'user_id', true, 'keep', '{}'),
    ('checkout_sessions', 'user_id', true, 'keep paid', '{}'),
    ('subscriptions', 'user_id', true, 'delete', '{}'),
    ('user_plans', 'user_id', true, 'delete', '{}'),
    -- The account
    ('workspace_members', 'user_id', false, 'delete', '{}'),
    ('workspaces', 'owner_user_id', true, 'delete', '{}'),
    ('user_roles', 'user_id', false, 'delete', '{}'),
    ('profiles', 'id', true, 'delete', '{admin_notes}'),
    -- Never changed or deleted
    ('audit_logs', 'user_id', false, 'keep', '{}'),
    ('admin_audit_logs', 'target_user_id', false, 'keep', '{}');
$$;
REVOKE ALL ON FUNCTION public.customer_tables() FROM PUBLIC, anon, authenticated;
