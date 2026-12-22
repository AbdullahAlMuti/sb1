-- profiles.credits is recomputed from credit_transactions on every new row.
-- Some older balances were set without a ledger row, so the next transaction
-- would have replaced them. Add one correction row where the two differ, so the
-- ledger adds up to the balance the customer already sees. No balance changes.
DO $$
BEGIN
  PERFORM 1 FROM public.profiles ORDER BY id FOR UPDATE;

  CREATE TEMP TABLE _before ON COMMIT DROP AS
    SELECT id, COALESCE(credits, 0) AS credits FROM public.profiles;

  INSERT INTO public.credit_transactions
    (user_id, amount, transaction_type, balance_after, description, metadata)
  SELECT b.id, b.credits - l.total, 'correction', b.credits,
         'Ledger opening balance', '{"source":"ledger_alignment"}'::jsonb
  FROM _before b
  CROSS JOIN LATERAL (
    SELECT COALESCE(SUM(t.amount), 0)::int AS total
    FROM public.credit_transactions t WHERE t.user_id = b.id
  ) l
  WHERE b.credits <> l.total;

  IF EXISTS (
    SELECT 1 FROM _before b JOIN public.profiles p USING (id)
    WHERE COALESCE(p.credits, 0) <> b.credits
  ) THEN
    RAISE EXCEPTION 'A balance changed, nothing was saved';
  END IF;
END;
$$;
