-- ============================================
-- Bite Me Baby — SQL Contract: Delivery place book by phone (262 / R229)
-- ONE transaction, ROLLBACKs at the end — zero persisted data.
-- Q1 schema/index/marker · Q2 dedupe coords (use_count+1, latest addr wins)
-- Q3 same phone + new coords = new row · Q4 phone normalize (081-/+66/66)
-- Q5 short phone skipped · Q7 RLS admin/owner/other/anon · idempotent re-check
-- ============================================

BEGIN;
RESET ROLE;

INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, aud, role)
VALUES
  ('bb620000-0000-4000-8000-000000000001', 'r262-admin@bmb.test', 'x', now(), now(), now(), '{}', '{}', 'authenticated', 'authenticated'),
  ('bb620000-0000-4000-8000-000000000002', 'r262-cust@bmb.test', 'x', now(), now(), now(), '{}', '{}', 'authenticated', 'authenticated'),
  ('bb620000-0000-4000-8000-000000000003', 'r262-other@bmb.test', 'x', now(), now(), now(), '{}', '{}', 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;

UPDATE public.profiles
SET role = 'admin', tenant_id = 'tenant-bmb-001', is_platform = false
WHERE id = 'bb620000-0000-4000-8000-000000000001';
UPDATE public.profiles
SET role = 'customer', tenant_id = 'tenant-bmb-001', is_platform = false, phone = '081-234-5678'
WHERE id = 'bb620000-0000-4000-8000-000000000002';
UPDATE public.profiles
SET role = 'customer', tenant_id = 'tenant-bmb-001', is_platform = false, phone = '0999999999'
WHERE id = 'bb620000-0000-4000-8000-000000000003';

DO $$ DECLARE r record; n int;
BEGIN
  ASSERT (SELECT count(*) FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'customer_delivery_places'
            AND column_name IN ('phone_normalized','lat5','lng5','source','use_count','last_order_number')) = 6,
    'Q1 expected place-book columns';
  ASSERT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'uq_cdp_phone_place'),
    'Q1 unique dedupe index missing';
  ASSERT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
                 WHERE ns.nspname = 'public' AND p.proname = 'record_delivery_place'
                   AND p.prosrc LIKE '%customer_delivery_places%'),
    'MARKER missing: record_delivery_place body (m262)';
  ASSERT EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgname = 'trg_delivery_place_capture' AND NOT t.tgisinternal),
    'MARKER missing: trg_delivery_place_capture (m262)';

  PERFORM set_config('request.jwt.claims', '{"sub":"bb620000-0000-4000-8000-000000000001","role":"authenticated"}', false);
  SELECT * INTO r FROM public.record_delivery_place('081-234-5678', 'สมหญิง', 'บ้านเลขที่ 1', 13.123456, 100.123456, 'pos_home', NULL);
  ASSERT r.ok = true, 'Q2 first record failed';
  SELECT * INTO r FROM public.record_delivery_place('+66812345678', 'สมหญิง', 'บ้านเลขที่ 1 ซอย 2', 13.123454, 100.123454, 'admin_manual', NULL);
  ASSERT r.ok = true, 'Q2 dedupe record failed';
  SELECT count(*) INTO n FROM public.customer_delivery_places WHERE phone_normalized = '0812345678';
  ASSERT n = 1, 'Q2 expected 1 row after dedupe, got ' || n;
  ASSERT (SELECT use_count FROM public.customer_delivery_places WHERE phone_normalized = '0812345678') = 2,
    'Q2 use_count must increment on dedupe';
  ASSERT (SELECT address_text FROM public.customer_delivery_places WHERE phone_normalized = '0812345678') = 'บ้านเลขที่ 1 ซอย 2',
    'Q2/D4 latest address text must win';

  SELECT * INTO r FROM public.record_delivery_place('66812345678', 'สมหญิง', 'คอนโดที่ทำงาน', 13.999999, 100.999999, 'pos_home', NULL);
  ASSERT r.ok = true, 'Q3 second place failed';
  SELECT count(*) INTO n FROM public.customer_delivery_places WHERE phone_normalized = '0812345678';
  ASSERT n = 2, 'Q3 expected 2 rows (two places, one phone), got ' || n;

  SELECT * INTO r FROM public.record_delivery_place('081', 'x', 'y', 1, 1, 'pos_home', NULL);
  ASSERT (r ->> 'skipped')::boolean = true, 'Q5 short phone must skip';
  SELECT count(*) INTO n FROM public.customer_delivery_places WHERE phone_normalized = '081';
  ASSERT n = 0, 'Q5 no row for short phone';
END $$;

DO $$ DECLARE n int;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"bb620000-0000-4000-8000-000000000001","role":"authenticated"}', false);
  SELECT count(*) INTO n FROM public.customer_delivery_places WHERE phone_normalized = '0812345678';
  ASSERT n = 2, 'Q7 admin must read both rows';
  PERFORM set_config('request.jwt.claims', '{"sub":"bb620000-0000-4000-8000-000000000002","role":"authenticated"}', false);
  SELECT count(*) INTO n FROM public.customer_delivery_places WHERE phone_normalized = '0812345678';
  ASSERT n = 2, 'Q7 owner-phone customer must read own rows';
  PERFORM set_config('request.jwt.claims', '{"sub":"bb620000-0000-4000-8000-000000000003","role":"authenticated"}', false);
  SELECT count(*) INTO n FROM public.customer_delivery_places WHERE phone_normalized = '0812345678';
  ASSERT n = 0, 'Q7 other customer must read zero rows';
  PERFORM set_config('request.jwt.claims', '{}', false);
  SELECT count(*) INTO n FROM public.customer_delivery_places WHERE phone_normalized = '0812345678';
  ASSERT n = 0, 'Q7 anon must read zero rows';
  ASSERT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='customer_delivery_places'),
    'idempotent re-check failed';
END $$;

ROLLBACK;

