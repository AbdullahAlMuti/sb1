-- get_ebay_user_dashboard_stats_admin read ebay_orders.revenue, a column that
-- does not exist, so every call failed. Read total_amount instead, and match
-- order statuses without caring about upper or lower case. Read only.
DO $$
DECLARE
  v_def text := pg_get_functiondef('public.get_ebay_user_dashboard_stats_admin(uuid)'::regprocedure);
BEGIN
  v_def := replace(v_def, 'SUM(revenue)', 'SUM(total_amount)');
  v_def := replace(v_def, 'CASE WHEN order_status IN (', 'CASE WHEN lower(order_status) IN (');
  EXECUTE v_def;
END;
$$;
