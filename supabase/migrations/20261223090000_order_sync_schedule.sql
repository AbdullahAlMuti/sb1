-- Order sync: a schedule the seller chooses, and one run at a time per account.
-- Automatic sync stays off until the seller saves a schedule (schedule_mode is null).

alter table public.user_ebay_settings
  add column if not exists schedule_mode text,
  add column if not exists sync_every_hours smallint not null default 6,
  add column if not exists sync_times text[] not null default '{}',
  add column if not exists schedule_saved_at timestamptz,
  add column if not exists sync_run_id uuid,
  add column if not exists sync_lease_until timestamptz,
  add column if not exists last_success_at timestamptz,
  add column if not exists last_finished_at timestamptz,
  add column if not exists last_error_code text,
  add column if not exists last_result jsonb;

alter table public.user_ebay_settings
  drop constraint if exists user_ebay_settings_schedule_check;
alter table public.user_ebay_settings
  add constraint user_ebay_settings_schedule_check check (
    (schedule_mode is null or schedule_mode in ('interval', 'times'))
    and sync_every_hours in (1, 2, 3, 4, 6, 8, 12, 24)
    and cardinality(sync_times) <= 12
    and array_position(sync_times, null) is null
    and array_to_string(sync_times, ',') ~ '^((([01][0-9]|2[0-3]):[0-5][0-9])(,([01][0-9]|2[0-3]):[0-5][0-9])*)?$'
    and (schedule_mode is distinct from 'times' or cardinality(sync_times) > 0)
  );

-- Starts a run if none is active. One UPDATE decides, so two computers cannot both win.
-- p_due_since: when the scheduled run became due; a sync finished after it already covers it.
create or replace function public.begin_order_sync(
  p_user_id uuid,
  p_manual boolean,
  p_due_since timestamptz default null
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
     set sync_run_id = gen_random_uuid(),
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

-- Ends a run. A run whose lease was taken over by a newer one changes nothing.
create or replace function public.finish_order_sync(
  p_user_id uuid,
  p_run_id uuid,
  p_error_code text default null,
  p_result jsonb default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.user_ebay_settings s
     set sync_run_id = null,
         sync_lease_until = null,
         last_finished_at = now(),
         last_success_at = case when p_error_code is null then now() else s.last_success_at end,
         last_error_code = p_error_code,
         last_result = coalesce(p_result, s.last_result),
         sync_state = case when p_error_code = 'ebay_signed_out' then 'waiting_for_user_session' else 'idle' end,
         updated_at = now()
   where s.user_id = p_user_id
     and s.sync_run_id = p_run_id;
  return found;
end;
$$;

revoke all on function public.begin_order_sync(uuid, boolean, timestamptz) from public, anon, authenticated;
revoke all on function public.finish_order_sync(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.begin_order_sync(uuid, boolean, timestamptz) to service_role;
grant execute on function public.finish_order_sync(uuid, uuid, text, jsonb) to service_role;
