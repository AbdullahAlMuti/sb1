-- One rule for "may this customer use this feature?".
--
-- The pages, the Edge Functions and the row policies all ask feature_state().
-- Order: admins may use everything; a suspended account nothing; a feature
-- paused for everyone is off; an admin's exception for one customer (until its
-- end date) wins over the plan; otherwise the plan decides.
--
-- Run after 20261223120000 (profitable_products_catalog): that view reads the
-- table as its owner, so it needs the same check, added at the end of this file.

-- Exceptions for one customer ------------------------------------------------

CREATE UNIQUE INDEX IF NOT EXISTS feature_overrides_user_feature_key
  ON public.feature_overrides (user_id, feature_key) WHERE user_id IS NOT NULL;

-- AI titles and descriptions already work on the trial (the server let every
-- trial through); say so in the plan, now that the plan is what decides.
UPDATE public.plans SET seo_enabled = true WHERE is_trial AND NOT seo_enabled;

-- The rule -------------------------------------------------------------------

-- The plan a customer can use right now: paid, not blocked by its end date.
CREATE OR REPLACE FUNCTION public.current_plan_id(p_user_id uuid)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT pl.id
  FROM public.profiles p
  LEFT JOIN public.user_plans up ON up.user_id = p.id
  JOIN public.plans pl ON pl.id = COALESCE(p.plan_id, up.plan_id)
  WHERE p.id = p_user_id
    AND p.payment_status IN ('paid', 'succeeded')
    AND p.subscription_status IN ('active', 'trialing')
    AND COALESCE(up.status, '') NOT IN ('canceled', 'expired')
    AND (up.current_period_end IS NULL OR up.current_period_end > now())
    AND (NOT COALESCE(pl.is_trial, false) OR up.trial_end IS NULL OR up.trial_end > now());
$$;

CREATE OR REPLACE FUNCTION public.feature_state(p_user_id uuid)
RETURNS TABLE (feature_key text, allowed boolean, source text, expires_at timestamptz, reason text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH who AS (
    SELECT
      p.id,
      public.is_admin(p.id) AS is_admin,
      COALESCE(p.is_active, true)
        AND COALESCE(p.account_status, '') NOT IN ('Suspended', 'Banned')
        AND NOT COALESCE(up.is_blocked, false) AS is_open,
      pl.id IS NOT NULL AS plan_is_current,
      pl.feature_flags, pl.seo_enabled, pl.auto_orders_enabled
    FROM public.profiles p
    LEFT JOIN public.user_plans up ON up.user_id = p.id
    LEFT JOIN public.plans pl ON pl.id = public.current_plan_id(p.id)
    WHERE p.id = p_user_id
  ),
  features AS (
    -- Keep the keys in step with packages/config/src/features.ts.
    SELECT w.*, f.key, f.in_plan
    FROM who w
    CROSS JOIN LATERAL (VALUES
      -- Part of every plan, with no admin switch: the extension tells the server
      -- about a listing after eBay has it, so refusing here would only lose the record.
      ('listing_access', true),
      ('ebay_listing_create', true),
      ('auto_orders', COALESCE(w.auto_orders_enabled, false)),
      ('ai_writer', COALESCE(w.seo_enabled, false)),
      ('bulk_lister', COALESCE(w.feature_flags ->> 'bulk_lister' = 'true', false)),
      ('price_monitoring', COALESCE(w.feature_flags ->> 'price_monitoring' = 'true', false)),
      ('top_selling_products', COALESCE(w.feature_flags ->> 'top_selling_products' = 'true', false)),
      ('ai_product_research', COALESCE(w.feature_flags ->> 'ai_product_research' = 'true', false)),
      ('profitable_products', COALESCE(w.feature_flags ->> 'profitable_products' = 'true', false))
    ) AS f(key, in_plan)
  )
  SELECT
    f.key,
    CASE
      WHEN f.is_admin THEN true
      WHEN NOT f.is_open THEN false
      WHEN g.enabled = false THEN false
      WHEN o.enabled IS NOT NULL THEN o.enabled
      ELSE f.plan_is_current AND f.in_plan
    END,
    CASE
      WHEN f.is_admin THEN 'admin'
      WHEN NOT f.is_open THEN 'suspended'
      WHEN g.enabled = false THEN 'paused'
      WHEN o.enabled IS NOT NULL THEN 'customer'
      WHEN NOT f.plan_is_current THEN 'no_plan'
      ELSE 'plan'
    END,
    o.expires_at,
    o.reason
  FROM features f
  LEFT JOIN public.app_feature_flags g ON g.key = 'feature:' || f.key
  LEFT JOIN public.feature_overrides o
    ON o.user_id = f.id AND o.feature_key = f.key
   AND (o.expires_at IS NULL OR o.expires_at > now());
$$;

-- For the server only: it can name any customer.
CREATE OR REPLACE FUNCTION public.has_feature(p_user_id uuid, p_feature_key text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT COALESCE(bool_or(s.allowed), false)
  FROM public.feature_state(p_user_id) s
  WHERE s.feature_key = p_feature_key;
$$;

-- For signed-in customers: only ever about themselves.
CREATE OR REPLACE FUNCTION public.i_have_feature(p_feature_key text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT public.has_feature(auth.uid(), p_feature_key); $$;

-- {"bulk_lister": "on", "profitable_products": "off", "auto_orders": "paused"}
CREATE OR REPLACE FUNCTION public.my_features()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT COALESCE(jsonb_object_agg(
    s.feature_key,
    CASE WHEN s.allowed THEN 'on' WHEN s.source = 'paused' THEN 'paused' ELSE 'off' END
  ), '{}'::jsonb)
  FROM public.feature_state(auth.uid()) s;
$$;

-- Admin ----------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_user_features_admin(p_user_id uuid)
RETURNS TABLE (feature_key text, allowed boolean, source text, expires_at timestamptz, reason text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  RETURN QUERY SELECT * FROM public.feature_state(p_user_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.is_feature_key(p_feature_key text)
RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT p_feature_key IN (
    'auto_orders', 'ai_writer', 'bulk_lister', 'price_monitoring',
    'top_selling_products', 'ai_product_research', 'profitable_products'
  );
$$;

-- p_enabled NULL removes the exception, so the plan decides again.
CREATE OR REPLACE FUNCTION public.set_user_feature_admin(
  p_user_id uuid, p_feature_key text, p_enabled boolean, p_expires_at timestamptz, p_reason text
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_old public.feature_overrides;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  IF NOT public.is_feature_key(p_feature_key) THEN
    RAISE EXCEPTION 'Unknown feature: %', p_feature_key;
  END IF;
  IF COALESCE(btrim(p_reason), '') = '' THEN
    RAISE EXCEPTION 'A reason is required.';
  END IF;
  IF p_enabled IS NOT NULL AND p_expires_at <= now() THEN
    RAISE EXCEPTION 'The end date must be in the future.';
  END IF;

  SELECT * INTO v_old FROM public.feature_overrides o
  WHERE o.user_id = p_user_id AND o.feature_key = p_feature_key
  FOR UPDATE;

  IF p_enabled IS NULL THEN
    DELETE FROM public.feature_overrides o
    WHERE o.user_id = p_user_id AND o.feature_key = p_feature_key;
  ELSE
    INSERT INTO public.feature_overrides (user_id, feature_key, enabled, expires_at, reason, created_by)
    VALUES (p_user_id, p_feature_key, p_enabled, p_expires_at, btrim(p_reason), auth.uid())
    ON CONFLICT (user_id, feature_key) WHERE user_id IS NOT NULL DO UPDATE
    SET enabled = EXCLUDED.enabled, expires_at = EXCLUDED.expires_at, reason = EXCLUDED.reason,
        created_by = EXCLUDED.created_by, updated_at = now();
  END IF;

  PERFORM public.log_admin_action(
    p_user_id, 'set_user_feature', 'feature', p_feature_key,
    CASE WHEN v_old.id IS NULL THEN 'plan' WHEN v_old.enabled THEN 'on' ELSE 'off' END,
    CASE WHEN p_enabled IS NULL THEN 'plan' WHEN p_enabled THEN 'on' ELSE 'off' END,
    btrim(p_reason),
    jsonb_build_object('expires_at', p_expires_at)
  );
END;
$$;

-- The emergency switch: off for every customer at once, whatever the plan says.
CREATE OR REPLACE FUNCTION public.set_feature_paused_admin(p_feature_key text, p_paused boolean, p_reason text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_was_on boolean;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  IF NOT public.is_feature_key(p_feature_key) THEN
    RAISE EXCEPTION 'Unknown feature: %', p_feature_key;
  END IF;
  IF p_paused IS NULL THEN
    RAISE EXCEPTION 'Say whether to pause or resume.';
  END IF;
  IF COALESCE(btrim(p_reason), '') = '' THEN
    RAISE EXCEPTION 'A reason is required.';
  END IF;

  SELECT f.enabled INTO v_was_on FROM public.app_feature_flags f WHERE f.key = 'feature:' || p_feature_key;

  INSERT INTO public.app_feature_flags (key, description, enabled)
  VALUES ('feature:' || p_feature_key, 'Off here means off for every customer.', NOT p_paused)
  ON CONFLICT (key) DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = now();

  PERFORM public.log_admin_action(
    NULL, CASE WHEN p_paused THEN 'pause_feature' ELSE 'resume_feature' END, 'feature', p_feature_key,
    CASE WHEN COALESCE(v_was_on, true) THEN 'on' ELSE 'off' END,
    CASE WHEN p_paused THEN 'off' ELSE 'on' END,
    btrim(p_reason), NULL
  );
END;
$$;

-- Notices --------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.notice_is_for_me(p_audience text, p_plan_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT CASE COALESCE(p_audience, 'all')
    WHEN 'all' THEN true
    WHEN 'admin' THEN public.is_admin(auth.uid())
    WHEN 'free' THEN public.current_plan_id(auth.uid()) IS NULL
    WHEN 'plan' THEN COALESCE(public.current_plan_id(auth.uid()) = p_plan_id, false)
    WHEN 'paid' THEN EXISTS (
      SELECT 1 FROM public.plans pl WHERE pl.id = public.current_plan_id(auth.uid()) AND NOT COALESCE(pl.is_trial, false))
    WHEN 'trial' THEN EXISTS (
      SELECT 1 FROM public.plans pl WHERE pl.id = public.current_plan_id(auth.uid()) AND pl.is_trial)
    ELSE false
  END;
$$;

DROP POLICY IF EXISTS "Active notices are viewable by authenticated users" ON public.notices;
CREATE POLICY "Customers read the notices meant for them" ON public.notices
  FOR SELECT TO authenticated
  USING (
    is_active
    AND (starts_at IS NULL OR starts_at <= now())
    AND (ends_at IS NULL OR ends_at >= now())
    AND public.notice_is_for_me(target_audience, target_plan_id)
  );

-- Who may run what -----------------------------------------------------------

REVOKE ALL ON FUNCTION public.current_plan_id(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.feature_state(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.has_feature(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_feature(uuid, text) TO service_role;
REVOKE ALL ON FUNCTION public.i_have_feature(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_features() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.notice_is_for_me(text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_user_features_admin(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_user_feature_admin(uuid, text, boolean, timestamptz, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_feature_paused_admin(text, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.i_have_feature(text), public.my_features(), public.notice_is_for_me(text, uuid),
  public.get_user_features_admin(uuid),
  public.set_user_feature_admin(uuid, text, boolean, timestamptz, text),
  public.set_feature_paused_admin(text, boolean, text)
TO authenticated;

-- Rows that belong to a feature ----------------------------------------------
-- (SELECT ...) makes Postgres ask once per query instead of once per row.

DROP POLICY IF EXISTS "Enable read access for all users" ON public.profitable_products;
CREATE POLICY "Customers read the products their plan includes" ON public.profitable_products
  FOR SELECT TO authenticated
  USING (
    (SELECT public.i_have_feature('profitable_products'))
    OR (is_must_sell AND (SELECT public.i_have_feature('top_selling_products')))
  );

-- Items already in the queue stay readable; new ones need the feature.
DROP POLICY IF EXISTS "Adding bulk items needs the bulk lister" ON public.bulk_job_items;
CREATE POLICY "Adding bulk items needs the bulk lister" ON public.bulk_job_items
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.i_have_feature('bulk_lister')));

DROP POLICY IF EXISTS "Reading stock alerts needs price monitoring" ON public.inventory_alerts;
CREATE POLICY "Reading stock alerts needs price monitoring" ON public.inventory_alerts
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((SELECT public.i_have_feature('price_monitoring')));

-- The catalog view runs as its owner, past the policy above, so it repeats it.
DO $do$
DECLARE
  v_view text;
BEGIN
  IF to_regclass('public.profitable_products_catalog') IS NOT NULL THEN
    v_view := rtrim(pg_get_viewdef('public.profitable_products_catalog'::regclass), E'; \n');
    IF position('i_have_feature' IN v_view) = 0 THEN
      EXECUTE 'CREATE OR REPLACE VIEW public.profitable_products_catalog WITH (security_barrier = true) AS '
        || 'SELECT * FROM (' || v_view || ') c WHERE (SELECT public.i_have_feature(''profitable_products'')) '
        || 'OR (c.is_must_sell AND (SELECT public.i_have_feature(''top_selling_products'')))';
    END IF;
  END IF;
END
$do$;

NOTIFY pgrst, 'reload schema';
