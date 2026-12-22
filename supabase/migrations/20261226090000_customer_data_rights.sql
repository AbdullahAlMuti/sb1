-- 1. Admin access rules ask is_admin / has_role, once per query.
-- 2. A customer's data can be downloaded.
-- 3. A customer's account can be deleted for good; the audit log and payments stay.

-- 1. Admin access rules ----------------------------------------------------------

-- These rules read the role table themselves instead of asking is_admin.
DROP POLICY IF EXISTS audit_logs_admin_select ON public.audit_logs; -- "Admins can view audit logs" says the same
DROP POLICY IF EXISTS vero_brands_admin_write ON public.vero_brands;
CREATE POLICY vero_brands_admin_write ON public.vero_brands FOR ALL
  USING ((SELECT public.is_admin((SELECT auth.uid()))))
  WITH CHECK ((SELECT public.is_admin((SELECT auth.uid()))));

-- Ask once per query instead of once per row.
ALTER POLICY "Admins can view all credit transactions" ON public.credit_transactions
  USING ((SELECT public.is_admin((SELECT auth.uid()))));
ALTER POLICY "Admins can view all sync logs" ON public.ebay_sync_logs
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

-- 2. What belongs to one customer ------------------------------------------------

-- The audit log outlives the account: it keeps the id, but no longer depends on
-- the row. Before, deleting such an account failed, as the log cannot change.
ALTER TABLE public.admin_audit_logs DROP CONSTRAINT IF EXISTS admin_audit_logs_target_user_id_fkey;
ALTER TABLE public.audit_logs DROP CONSTRAINT IF EXISTS audit_logs_user_id_fkey;

-- The one list both the download and the deletion follow, in the order of deletion.
-- A new table with customer data must be added here; the database test checks it.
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

/* Records the download and says what it will hold. */
CREATE OR REPLACE FUNCTION public.start_customer_download_admin(p_user_id uuid)
RETURNS TABLE (name text, row_count bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  t record;
BEGIN
  IF NOT public.is_admin((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = p_user_id) THEN
    RAISE EXCEPTION 'This account does not exist.' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO public.admin_audit_logs (admin_id, target_user_id, action, entity_type, entity_id)
  VALUES ((SELECT auth.uid()), p_user_id, 'customer_data_downloaded', 'user', p_user_id::text);
  FOR t IN SELECT * FROM public.customer_tables() c WHERE c.in_download LOOP
    name := t.name;
    EXECUTE format('SELECT count(*) FROM public.%I WHERE %I = $1', t.name, t.owner_column) INTO row_count USING p_user_id;
    RETURN NEXT;
  END LOOP;
END;
$$;

/* One part of the download. Keys, tokens and passwords never leave the database. */
CREATE OR REPLACE FUNCTION public.customer_download_part_admin(p_user_id uuid, p_name text, p_offset integer, p_limit integer)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  t record;
  hidden text[];
  sort_by text;
  result jsonb;
BEGIN
  IF NOT public.is_admin((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO t FROM public.customer_tables() c WHERE c.name = p_name AND c.in_download;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown part' USING ERRCODE = '22023';
  END IF;
  SELECT t.left_out || COALESCE(array_agg(a.attname::text) FILTER (WHERE a.attname ~ '(token|secret|password|api_key$|_hash$)'), '{}'),
         CASE WHEN bool_or(a.attname = 'id') THEN 'id' ELSE t.owner_column END
    INTO hidden, sort_by
    FROM pg_catalog.pg_attribute a
   WHERE a.attrelid = format('public.%I', t.name)::regclass AND a.attnum > 0 AND NOT a.attisdropped;
  EXECUTE format(
    'SELECT COALESCE(jsonb_agg(to_jsonb(r) - $2), ''[]'') FROM (SELECT * FROM public.%I WHERE %I = $1 ORDER BY %I OFFSET $3 LIMIT $4) r',
    t.name, t.owner_column, sort_by)
    INTO result USING p_user_id, hidden, GREATEST(p_offset, 0), LEAST(GREATEST(p_limit, 1), 1000);
  RETURN result;
END;
$$;

-- 3. Deleting an account ---------------------------------------------------------

/* All of it or nothing: any problem on the way leaves the account as it was. */
CREATE OR REPLACE FUNCTION public.delete_customer_admin(p_user_id uuid, p_email text, p_reason text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET statement_timeout = '55s'
AS $$
DECLARE
  who public.profiles%ROWTYPE;
  t record;
BEGIN
  IF NOT public.is_admin((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO who FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This account does not exist.' USING ERRCODE = 'P0002';
  END IF;
  IF lower(btrim(COALESCE(p_email, ''))) IS DISTINCT FROM lower(who.email) THEN
    RAISE EXCEPTION 'The email does not match this account.' USING ERRCODE = '22023';
  END IF;
  IF length(btrim(COALESCE(p_reason, ''))) < 5 THEN
    RAISE EXCEPTION 'Write why the account is deleted.' USING ERRCODE = '22023';
  END IF;
  IF p_user_id = (SELECT auth.uid()) OR EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p_user_id AND r.role <> 'user') THEN
    RAISE EXCEPTION 'A team account cannot be deleted here.' USING ERRCODE = '42501';
  END IF;
  -- Stripe would keep charging somebody who no longer exists here.
  IF EXISTS (
    SELECT 1 FROM public.user_plans u
    WHERE u.user_id = p_user_id AND u.stripe_subscription_id IS NOT NULL
      AND COALESCE(u.status, '') NOT IN ('canceled', 'cancelled', 'expired', 'incomplete_expired')
  ) OR EXISTS (
    SELECT 1 FROM public.subscriptions s
    WHERE s.user_id = p_user_id AND s.provider_subscription_id IS NOT NULL
      AND s.status::text NOT IN ('canceled', 'cancelled', 'expired', 'incomplete_expired')
  ) THEN
    RAISE EXCEPTION 'This customer has a Stripe subscription. Cancel it in Stripe first.' USING ERRCODE = '55000';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.workspaces w JOIN public.workspace_members m ON m.workspace_id = w.id
    WHERE w.owner_user_id = p_user_id AND m.user_id <> p_user_id
  ) THEN
    RAISE EXCEPTION 'Other people use this customer''s workspace.' USING ERRCODE = '55000';
  END IF;

  -- The log names no person: the id, and the Stripe id that leads to the invoices.
  INSERT INTO public.admin_audit_logs (admin_id, target_user_id, action, entity_type, entity_id, reason, metadata)
  VALUES ((SELECT auth.uid()), p_user_id, 'customer_deleted', 'user', p_user_id::text, btrim(p_reason),
          jsonb_build_object('stripe_customer_id', COALESCE(who.stripe_customer_id, who.customer_id)));

  DELETE FROM public.checkout_sessions WHERE user_id = p_user_id AND status IS DISTINCT FROM 'completed';
  FOR t IN SELECT * FROM public.customer_tables() c WHERE c.on_delete = 'delete' LOOP
    EXECUTE format('DELETE FROM public.%I WHERE %I = $1', t.name, t.owner_column) USING p_user_id;
  END LOOP;
  DELETE FROM auth.users WHERE id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.start_customer_download_admin(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.customer_download_part_admin(uuid, text, integer, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_customer_admin(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.start_customer_download_admin(uuid),
  public.customer_download_part_admin(uuid, text, integer, integer),
  public.delete_customer_admin(uuid, text, text)
TO authenticated;

NOTIFY pgrst, 'reload schema';
