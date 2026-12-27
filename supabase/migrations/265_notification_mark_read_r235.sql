-- =====================================================================
-- 265_notification_mark_read_r235.sql (R235)
-- Owner 2026-12-27 (screenshot: bell badge "7" never clears): กดอ่าน/อ่านทั้งหมดแล้ว
--   ตัวเลขเด้งกลับทุกครั้งที่โพลล์ดึงข้อมูลจริง (20 วิ) เพราะการบันทึก "อ่านแล้ว"
--   ไปไม่ถึงเซิร์ฟเวอร์: ตาราง notifications มี RLS แค่ SELECT ของตัวเอง
--   (notifications_own_read — m021) ส่วน UPDATE ผ่านได้เฉพาะ policy
--   notifications_admin (is_admin() = admin|owner เท่านั้น — m146).
--   ลูกค้า/ไรเดอร์/บทบาทเฉพาะทาง (kitchen/pos/support/...) = UPDATE โดนกรองเงียบ
--   0 แถว โดย PostgREST ไม่คืน error → client เดิมเช็กแค่ error จึงตีว่าสำเร็จ
--   (false PASS) แล้วรอบโพลล์ถัดไปดึง is_read=false กลับมา ตัวเลขค้างตลอด.
--
-- แก้ที่ปลายทางเดียว: RPC `mark_notifications_read` (SECURITY DEFINER) ที่ตรวจ
--   สิทธิ์ฝั่งเซิร์ฟเวอร์เองและคืนจำนวนแถวที่แก้จริง (updated) ให้ client เช็ก:
--   * ไม่ได้ล็อกอิน (auth.uid() NULL) -> RAISE ERR_NOT_AUTHENTICATED
--   * แถวที่แก้ได้ = ของตัวเอง (user_id = uid หรือ customer_id = customers.id ของ uid)
--     หรือแถวงานภายใน (customer_id IS NULL และ user_id IS NULL) เมื่อผู้เรียกเป็น
--     ทีมงาน (11 บทบาท admin-capable หรือ is_admin) — โหมดนี้แถวงานภายในเป็นของ
--     "ทีม" ร่วมกัน ไม่ใช่ของลูกค้ารายใดรายหนึ่ง
--   * is_admin() (admin|owner) แก้ได้ทุกแถว (parity กับ policy notifications_admin เดิม)
--   * p_ids NULL/ว่าง = อ่านทั้งหมดที่อยู่ในสิทธิ์ · ระบุ ids = เฉพาะ ids นั้น
--     (cap 200 กันส่งก้อนใหญ่) · แก้เฉพาะ is_read=false เท่านั้น (idempotent)
--   * JOIN: SECURITY DEFINER ข้าม RLS ของตารางโดยตั้งใจ — เงื่อนไขสิทธิ์ข้างบนคือ
--     ประตูเดียว ห้ามขยายวงนอกเหนือนี้ (ห้ามแก้ title/message ใด ๆ)
-- Apply: supabase db push -> migration list --linked (Remote ต้องมี 265)
--   Manual SQL Editor apply MUST follow with: migration repair --status applied 265
-- =====================================================================
CREATE OR REPLACE FUNCTION public.mark_notifications_read(p_ids text[] DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_customer_id text;
  v_role text;
  v_active boolean;
  v_can_all boolean := false;
  v_is_team boolean := false;
  v_count integer := 0;
  v_ids text[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'ERR_NOT_AUTHENTICATED';
  END IF;

  SELECT id INTO v_customer_id FROM public.customers WHERE user_id = v_uid LIMIT 1;
  SELECT role, COALESCE(is_active, true) INTO v_role, v_active
    FROM public.profiles WHERE id = v_uid LIMIT 1;

  v_can_all := COALESCE(public.is_admin(), false);
  v_is_team := v_can_all
    OR (COALESCE(v_active, false) AND v_role IN (
      'owner', 'admin', 'staff', 'pos', 'kitchen', 'inventory', 'finance',
      'marketing', 'support', 'auditor', 'developer'));

  IF p_ids IS NOT NULL AND array_length(p_ids, 1) IS NOT NULL THEN
    v_ids := (SELECT ARRAY(SELECT DISTINCT x FROM unnest(p_ids) AS x WHERE x IS NOT NULL AND x <> ''));
  END IF;
  IF v_ids IS NOT NULL THEN
    v_ids := v_ids[1:200];
  END IF;

  UPDATE public.notifications n
     SET is_read = true
   WHERE n.is_read = false
     AND (v_ids IS NULL OR n.id = ANY (v_ids))
     AND (v_can_all
          OR n.user_id = v_uid
          OR (v_customer_id IS NOT NULL AND n.customer_id = v_customer_id)
          OR (v_is_team AND n.customer_id IS NULL AND n.user_id IS NULL));
  GET DIAGNOSTICS v_count = ROW_COUNT;

  RETURN jsonb_build_object('ok', true, 'updated', v_count,
    'marker', 'R235 mark_notifications_read');
END;
$function$;

REVOKE ALL ON FUNCTION public.mark_notifications_read(text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_notifications_read(text[]) TO authenticated;

DO $$ BEGIN
  IF to_regprocedure('public.mark_notifications_read(text[])') IS NULL THEN
    RAISE EXCEPTION '265 FAIL: mark_notifications_read missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
    WHERE ns.nspname = 'public' AND p.proname = 'mark_notifications_read'
      AND p.prosrc LIKE '%R235 mark_notifications_read%') THEN
    RAISE EXCEPTION '265 FAIL: R235 marker missing';
  END IF;
  RAISE NOTICE '265 PASS: mark_notifications_read applied';
END $$;
