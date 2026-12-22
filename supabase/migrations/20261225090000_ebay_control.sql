-- What the admin decides for every eBay customer: their menu, the starting
-- prices, which suppliers and extension versions are open, and the listing
-- templates. Everything is saved together with its audit entry, so an earlier
-- version can always be brought back.

-- Settings -------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.app_config (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.app_config IS 'Product settings every signed-in customer may read. Never store a secret here.';
ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_config FROM anon, authenticated;
GRANT SELECT ON public.app_config TO authenticated;
GRANT ALL ON public.app_config TO service_role;
DROP POLICY IF EXISTS "Signed-in users read the product settings" ON public.app_config;
CREATE POLICY "Signed-in users read the product settings" ON public.app_config
  FOR SELECT TO authenticated USING (true);

-- The values the product uses today.
INSERT INTO public.app_config (key, value) VALUES
  ('ebay_menu', '[]'),
  ('pricing_defaults', '{"profitMarginPercent": 25, "minimumProfit": 5, "shippingBuffer": 3, "fixedHandlingFee": 0, "marketplaceFeePercent": 13.25, "currencyBufferPercent": 2, "perOrderFee": 0.3, "roundingRule": "END_99"}'),
  ('extension', '{"minimumVersion": "1.0.0", "pausedSuppliers": []}')
ON CONFLICT (key) DO NOTHING;

-- Why a value may not be saved; NULL when it is fine.
CREATE OR REPLACE FUNCTION public.app_config_problem(p_key text, p_value jsonb)
RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path = ''
AS $$
DECLARE
  v_field record;
BEGIN
  IF p_key = 'ebay_menu' THEN
    IF jsonb_typeof(p_value) IS DISTINCT FROM 'array' OR jsonb_array_length(p_value) > 40 THEN
      RETURN 'The menu must be a list of pages.';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(p_value) e
      WHERE jsonb_typeof(e) <> 'object'
         OR COALESCE(e ->> 'key', '') !~ '^[a-z-]{2,40}$'
         OR jsonb_typeof(e -> 'label') IS DISTINCT FROM 'string'
         OR char_length(btrim(e ->> 'label')) NOT BETWEEN 1 AND 30
         OR jsonb_typeof(e -> 'hidden') IS DISTINCT FROM 'boolean'
    ) THEN
      RETURN 'Every page needs a name of 1 to 30 letters.';
    END IF;
    IF (SELECT count(*) <> count(DISTINCT e ->> 'key') FROM jsonb_array_elements(p_value) e) THEN
      RETURN 'A page is in the menu twice.';
    END IF;
    RETURN NULL;
  END IF;

  IF jsonb_typeof(p_value) IS DISTINCT FROM 'object' THEN
    RETURN 'The value is not valid.';
  END IF;

  IF p_key = 'pricing_defaults' THEN
    FOR v_field IN
      SELECT * FROM (VALUES
        ('profitMarginPercent', 500), ('minimumProfit', 1000), ('shippingBuffer', 1000), ('fixedHandlingFee', 1000),
        ('marketplaceFeePercent', 50), ('currencyBufferPercent', 50), ('perOrderFee', 10)
      ) AS f(name, most)
    LOOP
      IF jsonb_typeof(p_value -> v_field.name) IS DISTINCT FROM 'number' THEN
        RETURN v_field.name || ' must be a number.';
      END IF;
      IF (p_value ->> v_field.name)::numeric NOT BETWEEN 0 AND v_field.most THEN
        RETURN v_field.name || ' must be between 0 and ' || v_field.most || '.';
      END IF;
    END LOOP;
    IF COALESCE(p_value ->> 'roundingRule', '') NOT IN ('NONE', 'END_99', 'END_95', 'END_49', 'ROUND_UP') THEN
      RETURN 'The rounding is not valid.';
    END IF;
    RETURN NULL;
  END IF;

  IF p_key = 'extension' THEN
    IF COALESCE(p_value ->> 'minimumVersion', '') !~ '^[0-9]{1,4}([.][0-9]{1,4}){1,3}$' THEN
      RETURN 'Write the version like 1.5.0.';
    END IF;
    IF jsonb_typeof(p_value -> 'pausedSuppliers') IS DISTINCT FROM 'array' OR EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(p_value -> 'pausedSuppliers') s WHERE s NOT IN ('amazon', 'walmart', 'aliexpress')
    ) THEN
      RETURN 'The supplier list is not valid.';
    END IF;
    RETURN NULL;
  END IF;

  RETURN 'Unknown setting.';
END;
$$;

-- Saves only while nobody else has saved since p_version.
CREATE OR REPLACE FUNCTION public.save_app_config_admin(p_key text, p_value jsonb, p_version timestamptz)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_old public.app_config;
  v_problem text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;
  v_problem := public.app_config_problem(p_key, p_value);
  IF v_problem IS NOT NULL THEN
    RAISE EXCEPTION '%', v_problem USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_old FROM public.app_config c WHERE c.key = p_key FOR UPDATE;
  IF v_old.updated_at IS DISTINCT FROM p_version THEN
    RAISE EXCEPTION 'changed_elsewhere' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.app_config (key, value) VALUES (p_key, p_value)
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = clock_timestamp();

  PERFORM public.log_admin_action(NULL, p_key || '_updated', 'app_config', p_key, v_old.value::text, p_value::text, NULL, NULL);
END;
$$;

-- Listing templates ----------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.listing_templates (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9-]{3,60}$'),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 200),
  html text NOT NULL CHECK (char_length(html) <= 50000),
  is_active boolean NOT NULL DEFAULT false,
  is_default boolean NOT NULL DEFAULT false,
  -- Empty: open to every plan.
  plan_ids uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT listing_templates_has_description CHECK (html ~ '\{\{?description\}?\}'),
  CONSTRAINT listing_templates_no_code CHECK (
    html !~* '<\s*/?\s*(script|iframe|object|embed|form|link|meta|base)\M'
    AND html !~* '[\s"''/]on[a-z]+\s*='
    AND html !~* 'javascript:'
  ),
  CONSTRAINT listing_templates_default_is_open CHECK (NOT is_default OR (is_active AND plan_ids = '{}'))
);
CREATE UNIQUE INDEX IF NOT EXISTS listing_templates_one_default ON public.listing_templates (is_default) WHERE is_default;
ALTER TABLE public.listing_templates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.listing_templates FROM anon, authenticated;
GRANT SELECT ON public.listing_templates TO authenticated;
GRANT ALL ON public.listing_templates TO service_role;
DROP POLICY IF EXISTS "Admins read listing templates" ON public.listing_templates;
CREATE POLICY "Admins read listing templates" ON public.listing_templates
  FOR SELECT TO authenticated USING (public.has_role((SELECT auth.uid()), 'admin'::public.app_role));

-- The template the extension has always used.
INSERT INTO public.listing_templates (id, name, description, is_active, is_default, html) VALUES
  ('default-professional', 'Default Professional Template', 'A clean and professional eBay description layout suitable for most products.', true, true, $tpl$<div style="font-family: 'Segoe UI', Helvetica, Arial, sans-serif; max-width: 800px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff; color: #1a202c; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
  <header style="text-align: center; border-bottom: 2px solid #3b82f6; padding-bottom: 16px; margin-bottom: 24px;">
    <h1 style="color: #1e3a8a; font-size: 24px; margin: 0; font-weight: 700; line-height: 1.3;">{title}</h1>
  </header>
  
  <section style="margin-bottom: 32px;">
    <h2 style="color: #1e3a8a; font-size: 18px; font-weight: 600; border-left: 4px solid #3b82f6; padding-left: 10px; margin-bottom: 12px;">Product Description</h2>
    <div style="line-height: 1.6; color: #4a5568; font-size: 15px;">
      {description}
    </div>
  </section>
  
  <section style="margin-bottom: 32px;">
    <h2 style="color: #1e3a8a; font-size: 18px; font-weight: 600; border-left: 4px solid #3b82f6; padding-left: 10px; margin-bottom: 12px;">Key Features</h2>
    <div style="line-height: 1.6; color: #4a5568; font-size: 15px;">
      {features}
    </div>
  </section>

  <section style="margin-bottom: 32px;">
    <h2 style="color: #1e3a8a; font-size: 18px; font-weight: 600; border-left: 4px solid #3b82f6; padding-left: 10px; margin-bottom: 12px;">Specifications</h2>
    <div style="line-height: 1.6; color: #4a5568; font-size: 15px;">
      {specifications}
    </div>
  </section>
  
  <footer style="margin-top: 36px; border-top: 1px solid #e2e8f0; padding-top: 24px; display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
    <div style="background-color: #f8fafc; padding: 16px; border-radius: 8px; border: 1px solid #f1f5f9;">
      <h3 style="color: #1e3a8a; font-size: 14px; margin: 0 0 8px 0; font-weight: 600; display: flex; items-center: center; gap: 6px;">
        <span>📦</span> Shipping & Handling
      </h3>
      <p style="color: #64748b; font-size: 13px; margin: 0; line-height: 1.5;">Shipping cost, handling time and the delivery estimate are shown in the Shipping section of this listing.</p>
    </div>
    <div style="background-color: #f8fafc; padding: 16px; border-radius: 8px; border: 1px solid #f1f5f9;">
      <h3 style="color: #1e3a8a; font-size: 14px; margin: 0 0 8px 0; font-weight: 600; display: flex; items-center: center; gap: 6px;">
        <span>🔄</span> Returns
      </h3>
      <p style="color: #64748b; font-size: 13px; margin: 0; line-height: 1.5;">Our return policy for this item is shown in the Returns section of this listing.</p>
    </div>
  </footer>
</div>$tpl$)
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.may_use_template(p_user_id uuid, p_plan_ids uuid[])
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT p_plan_ids = '{}' OR COALESCE(public.current_plan_id(p_user_id) = ANY (p_plan_ids), false) OR public.is_admin(p_user_id);
$$;

-- For signed-in customers: every open template, and whether their plan has it.
CREATE OR REPLACE FUNCTION public.my_listing_templates()
RETURNS TABLE (id text, name text, description text, html text, is_default boolean, allowed boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT t.id, t.name, t.description, t.html, t.is_default, public.may_use_template(auth.uid(), t.plan_ids)
  FROM public.listing_templates t
  WHERE t.is_active AND auth.uid() IS NOT NULL
  ORDER BY t.is_default DESC, t.created_at;
$$;

-- For the server: the templates the extension may use for a customer, the default first.
CREATE OR REPLACE FUNCTION public.listing_templates_for(p_user_id uuid)
RETURNS TABLE (id text, html text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT t.id, t.html
  FROM public.listing_templates t
  WHERE t.is_active AND public.may_use_template(p_user_id, t.plan_ids)
  ORDER BY t.is_default DESC, t.created_at;
$$;

-- p_id NULL adds a template. Returns its id.
CREATE OR REPLACE FUNCTION public.save_listing_template_admin(p_id text, p_value jsonb, p_version timestamptz)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_old public.listing_templates;
  v_id text := COALESCE(p_id, 'template-' || left(replace(gen_random_uuid()::text, '-', ''), 10));
  v_default boolean := COALESCE((p_value ->> 'is_default')::boolean, false);
  v_plans uuid[] := ARRAY(SELECT x::uuid FROM jsonb_array_elements_text(COALESCE(p_value -> 'plan_ids', '[]')) x);
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  IF p_id IS NOT NULL THEN
    SELECT * INTO v_old FROM public.listing_templates t WHERE t.id = p_id FOR UPDATE;
    IF v_old.id IS NULL THEN
      RAISE EXCEPTION 'This template does not exist.' USING ERRCODE = '22023';
    END IF;
    IF v_old.updated_at IS DISTINCT FROM p_version THEN
      RAISE EXCEPTION 'changed_elsewhere' USING ERRCODE = 'P0001';
    END IF;
    IF v_old.is_default AND NOT v_default THEN
      RAISE EXCEPTION 'Make another template the default first.' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF v_default THEN
    UPDATE public.listing_templates t SET is_default = false, updated_at = clock_timestamp() WHERE t.is_default AND t.id <> v_id;
  END IF;

  INSERT INTO public.listing_templates (id, name, description, html, is_active, is_default, plan_ids)
  VALUES (
    v_id, btrim(p_value ->> 'name'), COALESCE(btrim(p_value ->> 'description'), ''), p_value ->> 'html',
    COALESCE((p_value ->> 'is_active')::boolean, false), v_default, v_plans
  )
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name, description = EXCLUDED.description, html = EXCLUDED.html,
    is_active = EXCLUDED.is_active, is_default = EXCLUDED.is_default, plan_ids = EXCLUDED.plan_ids,
    updated_at = clock_timestamp();

  PERFORM public.log_admin_action(
    NULL, CASE WHEN v_old.id IS NULL THEN 'listing_template_added' ELSE 'listing_template_updated' END,
    'listing_templates', v_id,
    CASE WHEN v_old.id IS NOT NULL THEN jsonb_build_object(
      'name', v_old.name, 'description', v_old.description, 'html', v_old.html,
      'is_active', v_old.is_active, 'is_default', v_old.is_default, 'plan_ids', v_old.plan_ids)::text END,
    p_value::text, NULL, NULL
  );
  RETURN v_id;
END;
$$;

-- AI warnings ----------------------------------------------------------------

-- One open warning at most; it closes itself with the next text that works.
CREATE UNIQUE INDEX IF NOT EXISTS admin_alerts_one_open_ai ON public.admin_alerts (alert_type)
  WHERE alert_type = 'ai_writing' AND status = 'open';

DROP POLICY IF EXISTS "Admins read alerts" ON public.admin_alerts;
CREATE POLICY "Admins read alerts" ON public.admin_alerts
  FOR SELECT TO authenticated USING (public.has_role((SELECT auth.uid()), 'admin'::public.app_role));
GRANT SELECT ON public.admin_alerts TO authenticated;

CREATE OR REPLACE FUNCTION public.record_ai_result(p_problem text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF p_problem IS NULL THEN
    UPDATE public.admin_alerts SET status = 'resolved', resolved_at = now()
    WHERE alert_type = 'ai_writing' AND status = 'open';
    RETURN;
  END IF;
  INSERT INTO public.admin_alerts (alert_type, severity, status, title, message, metadata)
  VALUES ('ai_writing', 'critical', 'open', 'AI writing is failing', left(p_problem, 60), jsonb_build_object('count', 1, 'last_at', now()))
  ON CONFLICT (alert_type) WHERE alert_type = 'ai_writing' AND status = 'open' DO UPDATE
  SET message = EXCLUDED.message,
      metadata = jsonb_build_object('count', COALESCE((public.admin_alerts.metadata ->> 'count')::int, 0) + 1, 'last_at', now());
END;
$$;

-- Who may call what ----------------------------------------------------------

REVOKE ALL ON FUNCTION public.app_config_problem(text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.save_app_config_admin(text, jsonb, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_listing_template_admin(text, jsonb, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_listing_templates() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.may_use_template(uuid, uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.listing_templates_for(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_ai_result(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_app_config_admin(text, jsonb, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_listing_template_admin(text, jsonb, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_listing_templates() TO authenticated;
GRANT EXECUTE ON FUNCTION public.listing_templates_for(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_ai_result(text) TO service_role;

NOTIFY pgrst, 'reload schema';
