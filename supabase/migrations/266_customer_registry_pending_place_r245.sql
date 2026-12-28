-- ============================================================
-- Bite Me Baby — Migration 266 (R245): ลงทะเบียนลูกค้าตั้งแต่สร้างออเดอร์
--   + หนังสือเบอร์ "รอประกอบพิกัดจากไรเดอร์" (Owner 2026-12-28)
--
-- ปัญหาที่พิสูจน์จาก production 2026-12-28:
--   1) ออเดอร์ POS ส่งบ้าน 2 ใบของลูกค้าใหม่ (มีเบอร์+ชื่อ) → public.customers
--      ไม่มีแถวใหม่เลย (customers ถูกสร้างเฉพาะตอนสมัคร/ล็อกอินด้วยเบอร์เท่านั้น
--      = handle_new_user 131 / phone-auto-login) · ออเดอร์ POS ผูก customer_id
--      เป็นบัญชีที่ล็อกอินอยู่ (แอดมิน) ไม่ใช่ลูกค้าจริง
--   2) หนังสือเบอร์ (262) ได้แถวจาก POS เฉพาะเมื่อ "พิมพ์ที่อยู่" เท่านั้น (R236)
--      และไม่มีพิกัด (ไรเดอร์ไม่ได้ปัก POD) → ไม่มีกลไก "รอประกอบพิกัด"
--      เมื่อไรเดอร์ปัก POD ทีหลัง 262 จะ INSERT แถวใหม่ (คนละ lat5/lng5)
--      กลายเป็นแถวค้างไม่มีพิกัด + แถวใหม่ ซ้ำกัน
--
-- งานนี้ (reuse 262 เดิมทั้งหมด — ไม่สร้างตาราง/คอลัมน์ใหม่):
--   1) register_customer_by_phone — ผูก "คน" ด้วยเบอร์ (id = cust-<ตัวเลข E.164>
--      แบบเดียวกับ phone-auto-login → ล็อกอินด้วยเบอร์ครั้งหน้าหลอมแถวเดิม
--      ไม่สร้างซ้ำ) · มีลูกค้าเบอร์นี้อยู่แล้ว (รูปแบบเบอร์ใดก็ได้) = คนเดียวกัน
--   2) uq_cdp_phone_pending — แถว "รอพิกัด" 1 แถวต่อเบอร์ (lat5/lng5 NULL)
--   3) upsert_delivery_place_core — จุดเดียว: ไม่มีพิกัด = upsert แถวรอพิกัด ·
--      มีพิกัด = (ก) ตรงพิกัดเดิม อัปเดต/นับใช้ (ข) มีแถวรอพิกัดของเบอร์นี้
--      = "ประกอบพิกัด" ลงแถวเดิม (ค) ไม่มี = แถวใหม่
--   4) record_delivery_place (RPC เดิม ลายเซ็นเดิม) → เรียก core (auth checks คงเดิม)
--   5) trigger บน orders AFTER INSERT → ลงทะเบียนลูกค้า + บันทึกแถวรอพิกัด
--      ตั้งแต่สร้างออเดอร์ (ทุกช่องทาง: POS/เว็บ/แชท) · ที่อยู่สำรอง "ชื่อ+เบอร์"
--      (R236) ไม่ถูกเก็บเป็นที่อยู่จริง · source: POS → pos_home, อื่น ๆ → customer_checkout
--   6) backfill 14 วัน: ออเดอร์ส่งบ้านที่มีเบอร์ ≥ 9 หลัก → ลงทะเบียน + เติมหนังสือ
--
-- ความปลอดภัย: core/register/trigger เป็น SECURITY DEFINER และ REVOKE จาก
--   PUBLIC/anon/authenticated (เรียกได้จาก RPC/trigger เท่านั้น) · RLS เดิมไม่แก้
--   · trigger ห่อ EXCEPTION WHEN OTHERS + RAISE WARNING → ห้ามทำการขายพัง
-- ย้อนหลัง (forward-repair): DROP TRIGGER/FUNCTION + DROP INDEX uq_cdp_phone_pending
--   (คอลัมน์/แถวข้อมูลไม่ถูกลบ) · ค่าส่งยังไม่เคยเก็บในตารางนี้ (คงกติกา 262)
--
-- วิธี apply (Owner สั่ง): supabase db push
--   → ตรวจ ledger: supabase migration list --linked (Remote ต้องมี 266 + 262-265)
--   → ถ้า apply มือผ่าน SQL Editor: supabase migration repair --status applied 266
-- ============================================================

BEGIN;

-- ============================================
-- 1. register_customer_by_phone — ลงทะเบียน/ผูก "คน" ด้วยเบอร์ (internal)
--    id = cust-<ตัวเลข 14 หลักท้ายของ E.164> = convention ของ phone-auto-login
--    (ล็อกอินด้วยเบอร์ภายหลัง → merge แถวเดียวกัน ไม่แตกเป็น 2 แถว)
-- ============================================
CREATE OR REPLACE FUNCTION public.register_customer_by_phone(
  p_phone text,
  p_name text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_norm text := public.referral_normalize_phone(p_phone);
  v_name text := NULLIF(btrim(COALESCE(p_name, '')), '');
  v_e164 text;
  v_id text;
  v_existing text;
BEGIN
  IF v_norm IS NULL OR length(v_norm) < 9 THEN RETURN NULL; END IF;

  -- มีลูกค้าเบอร์นี้อยู่แล้ว (ไม่ว่าจะเก็บรูปแบบไหน 081-/+66/66) = คนเดียวกัน
  SELECT c.id INTO v_existing
    FROM public.customers c
   WHERE public.referral_normalize_phone(c.phone) = v_norm
   ORDER BY c.created_at ASC NULLS LAST, c.id ASC
   LIMIT 1;
  IF v_existing IS NOT NULL THEN
    -- เติมชื่อเฉพาะเมื่อยังว่าง/เป็นชื่อกลาง — ห้ามทับชื่อที่ลูกค้าตั้งเอง
    IF v_name IS NOT NULL THEN
      UPDATE public.customers
         SET full_name = v_name, updated_at = now()
       WHERE id = v_existing
         AND (full_name IS NULL OR btrim(full_name) = '' OR full_name = 'Customer');
    END IF;
    RETURN v_existing;
  END IF;

  v_e164 := CASE
              WHEN v_norm ~ '^0[0-9]{9}$' THEN '+66' || substr(v_norm, 2)
              WHEN v_norm ~ '^[1-9][0-9]{8}$' THEN '+66' || v_norm
              WHEN v_norm ~ '^66[0-9]{9}$' THEN '+' || v_norm
              ELSE '+' || v_norm
            END;
  v_id := 'cust-' || right(regexp_replace(v_e164, '\D', '', 'g'), 14);

  INSERT INTO public.customers (id, full_name, phone)
  VALUES (v_id, COALESCE(v_name, 'Customer'), v_e164)
  ON CONFLICT (id) DO UPDATE SET
    full_name  = COALESCE(NULLIF(btrim(COALESCE(public.customers.full_name, '')), ''), EXCLUDED.full_name),
    phone      = COALESCE(NULLIF(btrim(COALESCE(public.customers.phone, '')), ''), EXCLUDED.phone),
    updated_at = now();
  RETURN v_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.register_customer_by_phone(text, text) FROM PUBLIC, anon, authenticated;

-- ค้นหา "คน" ด้วยเบอร์ normalize (customers ยังเล็ก · index นี้กันโต)
CREATE INDEX IF NOT EXISTS idx_customers_phone_norm
  ON public.customers (public.referral_normalize_phone(phone));

-- ============================================
-- 2. แถว "รอพิกัด" — 1 แถวต่อเบอร์ (lat5/lng5 NULL)
-- ============================================
DO $$
DECLARE
  r record;
  v_keep uuid;
BEGIN
  -- เก็บแถวล่าสุดไว้ 1 แถวต่อเบอร์ (ข้อมูลเก่าก่อนมี unique index — idempotent)
  FOR r IN
    SELECT DISTINCT phone_normalized
      FROM public.customer_delivery_places
     WHERE lat5 IS NULL AND lng5 IS NULL
  LOOP
    SELECT id INTO v_keep
      FROM public.customer_delivery_places
     WHERE phone_normalized = r.phone_normalized AND lat5 IS NULL AND lng5 IS NULL
     ORDER BY last_seen_at DESC, id DESC
     LIMIT 1;
    DELETE FROM public.customer_delivery_places
     WHERE phone_normalized = r.phone_normalized AND lat5 IS NULL AND lng5 IS NULL
       AND id <> v_keep;
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_cdp_phone_pending
  ON public.customer_delivery_places (phone_normalized)
  WHERE lat5 IS NULL AND lng5 IS NULL;

-- ============================================
-- 3. upsert_delivery_place_core — จุดเขียนหนังสือเบอร์เดียว (internal · ไม่มี auth check)
--    ไม่มีพิกัด  = upsert แถว "รอพิกัด" ของเบอร์ (นับใช้ครั้งเดียวต่อออเดอร์)
--    มีพิกัด     = (ก) พิกัดเดิม → อัปเดต/นับใช้ (ข) มีแถวรอพิกัดของเบอร์ →
--                      ประกอบพิกัดลงแถวเดิม (last_order_number ตรงก่อน) (ค) แถวใหม่
-- ============================================
CREATE OR REPLACE FUNCTION public.upsert_delivery_place_core(
  p_phone text,
  p_customer_name text DEFAULT NULL,
  p_address_text text DEFAULT NULL,
  p_latitude numeric DEFAULT NULL,
  p_longitude numeric DEFAULT NULL,
  p_source text DEFAULT 'customer_checkout',
  p_order_number text DEFAULT NULL,
  p_uid uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_norm text := public.referral_normalize_phone(p_phone);
  v_name text := NULLIF(btrim(COALESCE(p_customer_name, '')), '');
  v_addr text := NULLIF(btrim(COALESCE(p_address_text, '')), '');
  v_order_no text := NULLIF(btrim(COALESCE(p_order_number, '')), '');
  v_lat numeric := CASE WHEN p_latitude IS NOT NULL AND p_latitude BETWEEN -90 AND 90 THEN round(p_latitude::numeric, 5) END;
  v_lng numeric := CASE WHEN p_longitude IS NOT NULL AND p_longitude BETWEEN -180 AND 180 THEN round(p_longitude::numeric, 5) END;
  v_id uuid;
  v_existing uuid;
  v_pending uuid;
BEGIN
  IF v_norm IS NULL OR length(v_norm) < 9 THEN RETURN NULL; END IF;

  -- ---- ยังไม่มีพิกัด: แถว "รอพิกัด" 1 แถวต่อเบอร์ (รอไรเดอร์ปักหมุดมาประกอบ) ----
  IF v_lat IS NULL OR v_lng IS NULL THEN
    INSERT INTO public.customer_delivery_places
      (phone_normalized, customer_name, address_text, latitude, longitude,
       source, last_order_number, use_count, customer_user_id)
    VALUES
      (v_norm, v_name, v_addr, NULL, NULL,
       p_source, v_order_no, 1, p_uid)
    ON CONFLICT (phone_normalized) WHERE lat5 IS NULL AND lng5 IS NULL
    DO UPDATE SET
      customer_name = COALESCE(EXCLUDED.customer_name, public.customer_delivery_places.customer_name),
      address_text = COALESCE(EXCLUDED.address_text, public.customer_delivery_places.address_text),
      source = EXCLUDED.source,
      last_order_number = COALESCE(EXCLUDED.last_order_number, public.customer_delivery_places.last_order_number),
      use_count = public.customer_delivery_places.use_count
        + CASE WHEN public.customer_delivery_places.last_order_number IS NOT DISTINCT FROM EXCLUDED.last_order_number
               THEN 0 ELSE 1 END,
      last_seen_at = now(),
      updated_at = now(),
      customer_user_id = COALESCE(public.customer_delivery_places.customer_user_id, EXCLUDED.customer_user_id)
    RETURNING id INTO v_id;
    RETURN v_id;
  END IF;

  -- ---- (ก) พิกัดเดิมที่เคยจำไว้ (dedupe D4: ปัด 5 ตำแหน่ง) ----
  SELECT id INTO v_existing
    FROM public.customer_delivery_places
   WHERE phone_normalized = v_norm AND lat5 = v_lat AND lng5 = v_lng
   LIMIT 1;
  IF v_existing IS NOT NULL THEN
    UPDATE public.customer_delivery_places
       SET customer_name = COALESCE(v_name, customer_name),
           address_text = COALESCE(v_addr, address_text),
           source = p_source,
           last_order_number = COALESCE(v_order_no, last_order_number),
           use_count = use_count
             + CASE WHEN last_order_number IS NOT DISTINCT FROM v_order_no THEN 0 ELSE 1 END,
           last_seen_at = now(),
           updated_at = now(),
           customer_user_id = COALESCE(customer_user_id, p_uid)
     WHERE id = v_existing;
    -- แถวรอพิกัดของออเดอร์เดียวกันถูกรวมเป็นแถวนี้แล้ว — ไม่ทิ้งค้าง
    DELETE FROM public.customer_delivery_places
     WHERE phone_normalized = v_norm AND lat5 IS NULL AND lng5 IS NULL
       AND last_order_number IS NOT DISTINCT FROM v_order_no;
    RETURN v_existing;
  END IF;

  -- ---- (ข) R245: ประกอบพิกัดลงแถว "รอพิกัด" ของเบอร์นี้ (ออเดอร์เดียวกันก่อน) ----
  SELECT id INTO v_pending
    FROM public.customer_delivery_places
   WHERE phone_normalized = v_norm AND lat5 IS NULL AND lng5 IS NULL
   ORDER BY (last_order_number IS NOT DISTINCT FROM v_order_no) DESC, last_seen_at DESC
   LIMIT 1;
  IF v_pending IS NOT NULL THEN
    UPDATE public.customer_delivery_places
       SET latitude = v_lat,
           longitude = v_lng,
           customer_name = COALESCE(v_name, customer_name),
           address_text = COALESCE(v_addr, address_text),
           source = p_source,
           last_order_number = COALESCE(v_order_no, last_order_number),
           use_count = use_count
             + CASE WHEN last_order_number IS NOT DISTINCT FROM v_order_no THEN 0 ELSE 1 END,
           last_seen_at = now(),
           updated_at = now(),
           customer_user_id = COALESCE(customer_user_id, p_uid)
     WHERE id = v_pending;
    RETURN v_pending;
  END IF;

  -- ---- (ค) สถานที่ใหม่ของเบอร์นี้ ----
  INSERT INTO public.customer_delivery_places
    (phone_normalized, customer_name, address_text, latitude, longitude,
     source, last_order_number, use_count, customer_user_id)
  VALUES
    (v_norm, v_name, v_addr, v_lat, v_lng,
     p_source, v_order_no, 1, p_uid)
  ON CONFLICT (phone_normalized, lat5, lng5) WHERE lat5 IS NOT NULL AND lng5 IS NOT NULL
  DO UPDATE SET
    customer_name = COALESCE(EXCLUDED.customer_name, public.customer_delivery_places.customer_name),
    address_text = COALESCE(EXCLUDED.address_text, public.customer_delivery_places.address_text),
    source = EXCLUDED.source,
    last_order_number = COALESCE(EXCLUDED.last_order_number, public.customer_delivery_places.last_order_number),
    use_count = public.customer_delivery_places.use_count + 1,
    last_seen_at = now(),
    updated_at = now()
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.upsert_delivery_place_core(text, text, text, numeric, numeric, text, text, uuid) FROM PUBLIC, anon, authenticated;

-- ============================================
-- 4. record_delivery_place — RPC เดิม (ลายเซ็นเดิม · auth checks เดิมเป๊ะ)
--    เปลี่ยนเฉพาะปลายทาง → เรียก upsert_delivery_place_core (R245)
-- ============================================
CREATE OR REPLACE FUNCTION public.record_delivery_place(
  p_phone text,
  p_customer_name text DEFAULT NULL,
  p_address_text text DEFAULT NULL,
  p_latitude numeric DEFAULT NULL,
  p_longitude numeric DEFAULT NULL,
  p_source text DEFAULT 'customer_checkout',
  p_order_number text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_phone text;
  v_name text := NULLIF(btrim(COALESCE(p_customer_name, '')), '');
  v_addr text := NULLIF(btrim(COALESCE(p_address_text, '')), '');
  v_lat numeric := CASE WHEN p_latitude IS NOT NULL AND p_latitude BETWEEN -90 AND 90 THEN round(p_latitude, 5) END;
  v_lng numeric := CASE WHEN p_longitude IS NOT NULL AND p_longitude BETWEEN -180 AND 180 THEN round(p_longitude, 5) END;
  v_order public.orders%ROWTYPE;
  v_place_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'ERR_NOT_AUTHENTICATED'; END IF;
  IF p_source NOT IN ('rider_pod', 'customer_checkout', 'pos_home', 'admin_manual') THEN
    RAISE EXCEPTION 'ERR_INVALID_SOURCE';
  END IF;
  v_phone := public.referral_normalize_phone(p_phone);
  IF v_phone IS NULL OR length(v_phone) < 9 THEN
    RETURN jsonb_build_object('ok', false, 'skipped', true, 'reason', 'phone_too_short');
  END IF;
  IF p_order_number IS NOT NULL AND btrim(p_order_number) <> '' THEN
    SELECT * INTO v_order FROM public.orders WHERE order_number = btrim(p_order_number);
    IF NOT FOUND THEN RAISE EXCEPTION 'ERR_ORDER_NOT_FOUND'; END IF;
    v_name := COALESCE(v_name, NULLIF(btrim(COALESCE(v_order.customer_name, '')), ''));
    v_addr := COALESCE(v_addr, NULLIF(btrim(COALESCE(v_order.dropoff_detail, '')), ''));
    IF v_lat IS NULL THEN
      v_lat := CASE WHEN v_order.dropoff_latitude IS NOT NULL THEN round(v_order.dropoff_latitude::numeric, 5) END;
    END IF;
    IF v_lng IS NULL THEN
      v_lng := CASE WHEN v_order.dropoff_longitude IS NOT NULL THEN round(v_order.dropoff_longitude::numeric, 5) END;
    END IF;
  END IF;
  IF p_source = 'rider_pod' THEN
    IF p_order_number IS NULL OR btrim(p_order_number) = '' THEN
      RAISE EXCEPTION 'ERR_ORDER_REQUIRED';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.delivery_assignments a
       WHERE a.order_number = btrim(p_order_number)
         AND a.status = 'delivered'
         AND EXISTS (SELECT 1 FROM public.drivers d WHERE d.id = a.driver_id AND d.user_id = v_uid)
    ) THEN
      RAISE EXCEPTION 'ERR_FORBIDDEN';
    END IF;
  ELSIF p_source IN ('pos_home', 'admin_manual') THEN
    IF NOT public.is_admin() THEN RAISE EXCEPTION 'ERR_FORBIDDEN'; END IF;
  ELSIF p_source = 'customer_checkout' THEN
    IF NOT public.is_admin() THEN
      IF p_order_number IS NOT NULL AND btrim(p_order_number) <> '' THEN
        IF v_order.customer_ref IS DISTINCT FROM v_uid
           AND v_order.customer_id IS DISTINCT FROM v_uid::text THEN
          RAISE EXCEPTION 'ERR_FORBIDDEN';
        END IF;
      ELSIF NOT EXISTS (
        SELECT 1 FROM public.profiles p
         WHERE p.id = v_uid AND public.referral_normalize_phone(p.phone) = v_phone
      ) THEN
        RAISE EXCEPTION 'ERR_FORBIDDEN';
      END IF;
    END IF;
  END IF;

  v_place_id := public.upsert_delivery_place_core(
    p_phone := p_phone,
    p_customer_name := v_name,
    p_address_text := v_addr,
    p_latitude := v_lat,
    p_longitude := v_lng,
    p_source := p_source,
    p_order_number := p_order_number,
    p_uid := v_uid
  );
  RETURN jsonb_build_object('ok', true, 'id', v_place_id, 'phone', v_phone);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_delivery_place(text, text, text, numeric, numeric, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_delivery_place(text, text, text, numeric, numeric, text, text) TO authenticated, service_role;

-- ============================================
-- 5. trigger บน orders: "เริ่มบันทึกตั้งแต่สร้างข้อมูล"
--    - ลงทะเบียนลูกค้าด้วยเบอร์+ชื่อ (ทุกช่องทาง · เบอร์ ≥ 9 หลัก)
--    - ออเดอร์ส่งบ้าน → บันทึกหนังสือเบอร์ทันที (มีพิกัด = แถวสมบูรณ์ /
--      ยังไม่มีพิกัด = แถวรอพิกัด ให้ไรเดอร์ปัก POD มาประกอบอัตโนมัติ)
--    ที่อยู่สำรอง "ชื่อ + เบอร์" (R236) ไม่ใช่สถานที่จริง → ไม่เก็บเป็น address_text
--    พังเงียบ (WARNING) — ห้ามทำให้การขาย/สร้างออเดอร์พัง
-- ============================================
CREATE OR REPLACE FUNCTION public.orders_book_capture_hook()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_norm text;
  v_name text;
  v_addr text;
  v_fallback text;
  v_src text;
BEGIN
  v_norm := public.referral_normalize_phone(NEW.customer_phone);
  IF v_norm IS NULL OR length(v_norm) < 9 THEN RETURN NEW; END IF;
  BEGIN
    PERFORM public.register_customer_by_phone(NEW.customer_phone, NEW.customer_name);
    IF NEW.delivery_method IS NOT NULL AND NEW.delivery_method::text <> 'pickup' THEN
      v_name := NULLIF(btrim(COALESCE(NEW.customer_name, '')), '');
      v_addr := NULLIF(btrim(COALESCE(NEW.dropoff_detail, '')), '');
      v_fallback := btrim(COALESCE(NEW.customer_name, '') || ' ' || COALESCE(NEW.customer_phone, ''));
      IF v_addr IS NOT NULL AND v_addr = v_fallback THEN v_addr := NULL; END IF;
      v_src := CASE WHEN upper(btrim(COALESCE(NEW.source_channel, ''))) = 'POS'
                    THEN 'pos_home' ELSE 'customer_checkout' END;
      PERFORM public.upsert_delivery_place_core(
        p_phone := NEW.customer_phone,
        p_customer_name := v_name,
        p_address_text := v_addr,
        p_latitude := NEW.dropoff_latitude,
        p_longitude := NEW.dropoff_longitude,
        p_source := v_src,
        p_order_number := NEW.order_number,
        p_uid := auth.uid()
      );
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'orders_book_capture skipped for %: %', NEW.order_number, SQLERRM;
  END;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.orders_book_capture_hook() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_orders_book_capture ON public.orders;
CREATE TRIGGER trg_orders_book_capture
  AFTER INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.orders_book_capture_hook();

-- ============================================
-- 6. backfill 14 วัน — ออเดอร์ส่งบ้านที่มีเบอร์ ≥ 9 หลัก (รวม 2 ใบของวันนี้)
--    ลงทะเบียนลูกค้า + เติม/ประกอบหนังสือเบอร์ (idempotent · รันซ้ำไม่ซ้ำแถว)
-- ============================================
DO $$
DECLARE
  r record;
  v_addr text;
BEGIN
  FOR r IN
    SELECT o.*
      FROM public.orders o
     WHERE o.created_at > now() - interval '14 days'
       AND length(COALESCE(public.referral_normalize_phone(o.customer_phone), '')) >= 9
     ORDER BY o.created_at ASC
  LOOP
    PERFORM public.register_customer_by_phone(r.customer_phone, r.customer_name);
    IF r.delivery_method IS NOT NULL AND r.delivery_method::text <> 'pickup' THEN
      v_addr := NULLIF(btrim(COALESCE(r.dropoff_detail, '')), '');
      IF v_addr IS NOT NULL AND v_addr = btrim(COALESCE(r.customer_name, '') || ' ' || COALESCE(r.customer_phone, '')) THEN
        v_addr := NULL;
      END IF;
      PERFORM public.upsert_delivery_place_core(
        p_phone := r.customer_phone,
        p_customer_name := NULLIF(btrim(COALESCE(r.customer_name, '')), ''),
        p_address_text := v_addr,
        p_latitude := r.dropoff_latitude,
        p_longitude := r.dropoff_longitude,
        p_source := CASE WHEN upper(btrim(COALESCE(r.source_channel, ''))) = 'POS'
                         THEN 'pos_home' ELSE 'customer_checkout' END,
        p_order_number := r.order_number,
        p_uid := r.customer_ref
      );
    END IF;
  END LOOP;
END $$;

COMMIT;
