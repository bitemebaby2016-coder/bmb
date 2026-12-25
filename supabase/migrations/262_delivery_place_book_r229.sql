-- ============================================================
-- Bite Me Baby — Migration 262 (R229): หนังสือที่จำด้วยเบอร์
-- Date: 2026-12-25 · Owner approved D1-D4 (ก) ทุกข้อ
--   "เบอร์เดียวกันคือคนเดียวกัน สร้างข้อมูลเป็นชุดคนเดียวกัน
--    จะต่างกันแค่สถานที่หรือการล็อกอิน"
--   ไรเดอร์ส่งสำเร็จ (พิกัด POD จริง) / ลูกค้าสั่งเอง / POS ส่งบ้าน / แอดมิน
--   -> บันทึกสถานที่ลงหนังสือชุดเดียวด้วยเบอร์ที่ normalize แล้ว (referral_normalize_phone เดิม)
-- D4(ก): dedupe สถานที่ยึด "พิกัดปัด 5 ตำแหน่ง (ราว 1 ม.)" เป็นหลัก — ข้อความที่อยู่
--   อัปเดตเป็นล่าสุดทับ, use_count/last_seen_at อัปเดต แทนการสร้างแถวซ้ำ
-- ค่าส่งไม่เก็บลงตารางนี้เลย — ทุกครั้งที่หยิบที่มาใช้ คำนวณใหม่จาก compute_delivery_fee
--   (กฎเดียวกับร้าน ณ วันนั้น: โซน + waiver ส่งฟรีที่แอดมินตั้งในศูนย์ขนส่ง)
--
-- วิธี apply (Owner เป็นคน apply ตามสั่ง): supabase db push
--   -> ตรวจ ledger: supabase migration list --linked (Remote ต้องมี 262 ไม่ว่าง)
--   -> ถ้า apply มือผ่าน SQL Editor ต้อง: supabase migration repair --status applied 262
-- ============================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.customer_delivery_places (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_normalized text NOT NULL CHECK (phone_normalized ~ '^[0-9]{9,15}$'),
  customer_name text,
  address_text text,
  latitude numeric,
  longitude numeric,
  lat5 numeric GENERATED ALWAYS AS (round(latitude::numeric, 5)) STORED,
  lng5 numeric GENERATED ALWAYS AS (round(longitude::numeric, 5)) STORED,
  source text NOT NULL DEFAULT 'customer_checkout'
    CHECK (source IN ('rider_pod', 'customer_checkout', 'pos_home', 'admin_manual')),
  last_order_number text,
  use_count integer NOT NULL DEFAULT 1 CHECK (use_count >= 1),
  customer_user_id uuid,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.customer_delivery_places IS
  'R229 หนังสือที่จำสถานที่ด้วยเบอร์: เบอร์เดียวกัน=คนเดียวกัน ต่างกันแค่สถานที่ (lat5/lng5 dedupe)';

CREATE INDEX IF NOT EXISTS idx_cdp_phone_seen
  ON public.customer_delivery_places (phone_normalized, last_seen_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cdp_phone_place
  ON public.customer_delivery_places (phone_normalized, lat5, lng5)
  WHERE lat5 IS NOT NULL AND lng5 IS NOT NULL;

ALTER TABLE public.customer_delivery_places ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cdp_admin_read ON public.customer_delivery_places;
CREATE POLICY cdp_admin_read ON public.customer_delivery_places
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS cdp_owner_phone_read ON public.customer_delivery_places;
CREATE POLICY cdp_owner_phone_read ON public.customer_delivery_places
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
       WHERE p.id = auth.uid()
         AND public.referral_normalize_phone(p.phone) = customer_delivery_places.phone_normalized
         AND public.referral_normalize_phone(p.phone) <> ''
    )
  );

REVOKE ALL ON public.customer_delivery_places FROM PUBLIC, anon, authenticated;

-- ============================================
-- 2. record_delivery_place — จุดบันทึกเดียว (SECURITY DEFINER)
--    rider_pod: เฉพาะไรเดอร์ของงานนั้น (assignment delivered ของตัวเอง)
--    pos_home / admin_manual: เฉพาะ is_admin
--    customer_checkout: เจ้าของออเดอร์ หรือแอดมิน หรือเบอร์โปรไฟล์ตัวเองตรง
--    เบอร์สั้น = SKIP เงียบ — ห้ามสร้าง "คน" จากเบอร์ว่าง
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
  IF v_lat IS NOT NULL AND v_lng IS NOT NULL THEN
    INSERT INTO public.customer_delivery_places
      (phone_normalized, customer_name, address_text, latitude, longitude,
       source, last_order_number, use_count, customer_user_id)
    VALUES
      (v_phone, v_name, v_addr, v_lat, v_lng,
       p_source, NULLIF(btrim(COALESCE(p_order_number, '')), ''), 1, v_uid)
    ON CONFLICT (phone_normalized, lat5, lng5) WHERE lat5 IS NOT NULL AND lng5 IS NOT NULL
    DO UPDATE SET
      customer_name = COALESCE(EXCLUDED.customer_name, public.customer_delivery_places.customer_name),
      address_text = COALESCE(EXCLUDED.address_text, public.customer_delivery_places.address_text),
      source = EXCLUDED.source,
      last_order_number = COALESCE(EXCLUDED.last_order_number, public.customer_delivery_places.last_order_number),
      use_count = public.customer_delivery_places.use_count + 1,
      last_seen_at = now(),
      updated_at = now()
    RETURNING id INTO v_place_id;
  ELSE
    INSERT INTO public.customer_delivery_places
      (phone_normalized, customer_name, address_text, latitude, longitude,
       source, last_order_number, use_count, customer_user_id)
    VALUES
      (v_phone, v_name, v_addr, NULL, NULL,
       p_source, NULLIF(btrim(COALESCE(p_order_number, '')), ''), 1, v_uid)
    RETURNING id INTO v_place_id;
  END IF;
  RETURN jsonb_build_object('ok', true, 'id', v_place_id, 'phone', v_phone);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_delivery_place(text, text, text, numeric, numeric, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_delivery_place(text, text, text, numeric, numeric, text, text) TO authenticated, service_role;

-- ============================================
-- 3. hook: ส่งสำเร็จ (ไรเดอร์กดเอง หรือแอดมินปิดแทน) -> จำที่อัตโนมัติ
--    trigger บน delivery_assignments ครอบทั้ง 2 RPC โดยไม่แก้ลายเซ็นเดิม
--    พิกัดที่จำ = pod_latitude/longitude ของงานนั้นก่อน ตกพิกัดปลายทางออเดอร์เมื่อไม่มี
--    พังเงียบ (WARNING) — ห้ามทำส่งมอบที่สำเร็จแล้วพังย้อนหลัง
-- ============================================
CREATE OR REPLACE FUNCTION public.delivery_place_capture_hook()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_phone text;
BEGIN
  IF NEW.status <> 'delivered' OR OLD.status = NEW.status THEN
    RETURN NEW;
  END IF;
  SELECT * INTO v_order FROM public.orders WHERE order_number = NEW.order_number;
  IF NOT FOUND THEN RETURN NEW; END IF;
  v_phone := public.referral_normalize_phone(v_order.customer_phone);
  IF v_phone IS NULL OR length(v_phone) < 9 THEN RETURN NEW; END IF;
  BEGIN
    PERFORM public.record_delivery_place(
      p_phone := v_order.customer_phone,
      p_customer_name := v_order.customer_name,
      p_address_text := v_order.dropoff_detail,
      p_latitude := COALESCE(NEW.pod_latitude, v_order.dropoff_latitude),
      p_longitude := COALESCE(NEW.pod_longitude, v_order.dropoff_longitude),
      p_source := 'rider_pod',
      p_order_number := NEW.order_number
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'delivery_place_capture skipped for %: %', NEW.order_number, SQLERRM;
  END;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.delivery_place_capture_hook() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_delivery_place_capture ON public.delivery_assignments;
CREATE TRIGGER trg_delivery_place_capture
  AFTER UPDATE OF status ON public.delivery_assignments
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'delivered')
  EXECUTE FUNCTION public.delivery_place_capture_hook();

COMMIT;


