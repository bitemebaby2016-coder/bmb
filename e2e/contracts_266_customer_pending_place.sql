-- ============================================
-- Bite Me Baby — SQL Contract: Customer registry + pending place (266 / R245)
-- ONE transaction, ROLLBACKs at the end — zero persisted data.
-- Q1 markers: register_customer_by_phone / upsert_delivery_place_core /
--    uq_cdp_phone_pending / trg_orders_book_capture
-- Q2 customer registry by phone: deterministic cust- id + E.164 (phone-auto-login
--    convention), no duplicates, existing customer (any phone format) reused
-- Q3 pending place: 1 row per phone, same order not double counted
-- Q4 rider POD composes the pending row (same id, coords + source rider_pod)
-- Q5 trigger on orders: delivery w/o coords -> customer + pending row (fallback
--    "name phone" not stored as address), pickup -> customer only, short phone skipped
-- ============================================

BEGIN;
RESET ROLE;

DO $$
DECLARE
  r text;
  n int;
  v_id uuid;
  v_id2 uuid;
  c public.customer_delivery_places%ROWTYPE;
BEGIN
  ASSERT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
                  WHERE ns.nspname = 'public' AND p.proname = 'register_customer_by_phone'),
    'Q1 register_customer_by_phone missing';
  ASSERT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
                  WHERE ns.nspname = 'public' AND p.proname = 'upsert_delivery_place_core'
                    AND p.prosrc LIKE '%customer_delivery_places%'),
    'MARKER missing: upsert_delivery_place_core body (m266)';
  ASSERT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'uq_cdp_phone_pending'),
    'Q1 unique pending index missing';
  ASSERT EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgname = 'trg_orders_book_capture' AND NOT t.tgisinternal),
    'MARKER missing: trg_orders_book_capture (m266)';

  -- Q2 customer registry
  r := public.register_customer_by_phone('089-999-0266', 'สมหญิง');
  ASSERT r = 'cust-66899990266', 'Q2 unexpected cust id: ' || COALESCE(r, '(null)');
  ASSERT (SELECT phone FROM public.customers WHERE id = 'cust-66899990266') = '+66899990266',
    'Q2 phone must be E.164 like phone-auto-login';
  PERFORM public.register_customer_by_phone('+66899990266', 'สมหญิง');
  SELECT count(*) INTO n FROM public.customers WHERE public.referral_normalize_phone(phone) = '0899990266';
  ASSERT n = 1, 'Q2 second register must reuse the same customer, got ' || n;
  -- existing customer in another phone format = same person (no duplicate row)
  INSERT INTO public.customers (id, full_name, phone) VALUES ('r266-existing', 'ลูกค้าเดิม', '089-999-0267');
  r := public.register_customer_by_phone('0899990267', 'ลูกค้าใหม่');
  ASSERT r = 'r266-existing', 'Q2 existing customer must be reused, got ' || COALESCE(r, '(null)');
  SELECT count(*) INTO n FROM public.customers WHERE public.referral_normalize_phone(phone) = '0899990267';
  ASSERT n = 1, 'Q2 existing customer must not be duplicated, got ' || n;

  -- Q3 pending row (no coordinates) — one row per phone, same order not double counted
  v_id := public.upsert_delivery_place_core('0899990268', 'ทดสอบ', 'บ้าน 1', NULL, NULL, 'pos_home', 'R245-1', NULL);
  ASSERT v_id IS NOT NULL, 'Q3 pending insert failed';
  v_id2 := public.upsert_delivery_place_core('0899990268', 'ทดสอบ', 'บ้าน 1', NULL, NULL, 'pos_home', 'R245-1', NULL);
  ASSERT v_id2 = v_id, 'Q3 pending row must be reused for the same phone/order';
  ASSERT (SELECT use_count FROM public.customer_delivery_places WHERE id = v_id) = 1,
    'Q3 same order must not bump use_count';

  -- Q4 rider POD composes the pending row
  v_id2 := public.upsert_delivery_place_core('0899990268', 'ทดสอบ', 'บ้าน 1 หมู่ 9', 13.123456, 100.123456, 'rider_pod', 'R245-1', NULL);
  ASSERT v_id2 = v_id, 'Q4 compose must fill the existing pending row';
  SELECT * INTO c FROM public.customer_delivery_places WHERE id = v_id;
  ASSERT c.latitude IS NOT NULL AND c.longitude IS NOT NULL, 'Q4 compose did not fill coordinates';
  ASSERT c.source = 'rider_pod', 'Q4 compose must switch source to rider_pod';
  SELECT count(*) INTO n FROM public.customer_delivery_places WHERE phone_normalized = '0899990268';
  ASSERT n = 1, 'Q4 expected exactly 1 row after compose, got ' || n;

  -- Q5 trigger on orders — delivery without coords → customer + pending row
  INSERT INTO public.orders (id, order_number, customer_name, customer_phone, total_amount,
                             delivery_method, dropoff_detail, source_channel)
  VALUES ('r266-o1', 'R266-1', 'คุณใหม่', '0899990269', 100, 'self_delivery', 'คุณใหม่ 0899990269', 'POS');
  ASSERT EXISTS (SELECT 1 FROM public.customers WHERE public.referral_normalize_phone(phone) = '0899990269'),
    'Q5 trigger must register the customer at order creation';
  SELECT * INTO c FROM public.customer_delivery_places WHERE phone_normalized = '0899990269';
  ASSERT c.id IS NOT NULL AND c.latitude IS NULL, 'Q5 trigger must create a pending place row';
  ASSERT c.address_text IS NULL, 'Q5 fallback name+phone must not be stored as address';
  ASSERT c.source = 'pos_home', 'Q5 POS channel must map to pos_home, got ' || COALESCE(c.source, '(null)');

  -- pickup order → customer only (no place book row)
  INSERT INTO public.orders (id, order_number, customer_name, customer_phone, total_amount,
                             delivery_method, source_channel)
  VALUES ('r266-o2', 'R266-2', 'คุณรับหน้าร้าน', '0899990270', 100, 'pickup', 'POS');
  ASSERT EXISTS (SELECT 1 FROM public.customers WHERE public.referral_normalize_phone(phone) = '0899990270'),
    'Q5 pickup must still register the customer';
  SELECT count(*) INTO n FROM public.customer_delivery_places WHERE phone_normalized = '0899990270';
  ASSERT n = 0, 'Q5 pickup must not write the place book, got ' || n;

  -- short phone → skipped (never create a "person" from an empty/short phone)
  INSERT INTO public.orders (id, order_number, customer_name, customer_phone, total_amount,
                             delivery_method, source_channel)
  VALUES ('r266-o3', 'R266-3', 'ไม่มีเบอร์', '12', 100, 'self_delivery', 'POS');
  SELECT count(*) INTO n FROM public.customers WHERE full_name = 'ไม่มีเบอร์';
  ASSERT n = 0, 'Q5 short phone must not register a customer';
END $$;

ROLLBACK;
