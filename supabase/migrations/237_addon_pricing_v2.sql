-- ============================================================
-- R151 (237) — Add-on / Topping pricing v2 (Admin-configurable, server-authoritative)
-- ============================================================
-- ปัญหาเดิม (016/181):
--   1) ไม่บังคับ max_selections — client ส่ง selections เกินได้แล้วถูกคิดราคาเกิน
--   2) ไม่ตรวจว่า selection อยู่ใน options จริง (ส่งข้อความมั่วได้)
--   3) ราคาเป็น "ราคากลุ่ม" เดียว แอดมินตั้ง price ต่อตัวเลือกไม่ได้
--   4) กลุ่มที่แอดมินปิด (is_active=false) ยังถูกคิดราคา
-- R151: ปรับ compute_addons_price เท่านั้น (ยืดฐาน 181) ให้อ่านฟิลด์ optional ใน products.addons:
--   option_prices  = ราคาต่อตัวเลือก (ทับราคากลุ่ม) · is_active = เปิด/ปิดกลุ่ม
--   max_selections = เพดานจำนวนที่เลือก (บังคับฝั่ง server) · options = รายการตัวเลือกที่รับได้
--   promo_price    = ราคาโปร (คงกติกา 181)
-- backward compatible: addons ที่ไม่มีฟิลด์เหล่านี้ = คำนวณเหมือนเดิมทุกประการ
-- idempotent: CREATE OR REPLACE · re-run ปลอดภัย · ไม่สร้างตารางใหม่
-- ============================================================

CREATE OR REPLACE FUNCTION public.compute_addons_price(p_product_id text, p_options jsonb)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_addons    jsonb;
  v_addon     jsonb;
  v_entry     jsonb;
  v_total     numeric := 0;
  v_group     numeric;
  v_max       integer;
  v_cnt       integer := 0;
  v_opt_price numeric := 0;
  v_sel       jsonb;
  v_opt       text;
  v_note      text;
  v_opts      jsonb;
BEGIN
  IF p_product_id IS NULL OR p_options IS NULL OR p_options->'addOns' IS NULL THEN
    RETURN 0;
  END IF;

  SELECT COALESCE(addons, '[]'::jsonb) INTO v_addons FROM public.products WHERE id = p_product_id;
  IF v_addons IS NULL OR jsonb_array_length(v_addons) = 0 THEN
    RETURN 0;
  END IF;

  FOR v_addon IN SELECT * FROM jsonb_array_elements(v_addons)
  LOOP
    -- R151: กลุ่มที่แอดมินปิด = ไม่คิดราคา
    IF (v_addon->>'is_active') = 'false' THEN
      CONTINUE;
    END IF;

    -- ราคากลุ่ม = promo_price (>0) มิฉะนั้น price (กติกา 181)
    v_group := COALESCE(
      NULLIF((v_addon->>'promo_price')::numeric, 0),
      COALESCE((v_addon->>'price')::numeric, 0)
    );

    v_entry := NULL;
    SELECT value::jsonb INTO v_entry
      FROM jsonb_array_elements(COALESCE(p_options->'addOns', '[]'::jsonb)) AS e
     WHERE e.value->>'addonId' = v_addon->>'id'
     LIMIT 1;

    IF v_entry IS NOT NULL THEN
      v_note := COALESCE(v_entry->>'note', '');

      IF v_addon->>'type' = 'text' THEN
        IF COALESCE(jsonb_array_length(COALESCE(v_entry->'selections', '[]'::jsonb)), 0) > 0 OR v_note <> '' THEN
          v_total := v_total + v_group;
        END IF;
      ELSE
        v_opts  := COALESCE(v_addon->'options', '[]'::jsonb);
        v_max   := GREATEST(1, COALESCE((v_addon->>'max_selections')::int, 1));
        v_cnt   := 0;
        v_opt_price := 0;

        FOR v_sel IN SELECT * FROM jsonb_array_elements(COALESCE(v_entry->'selections', '[]'::jsonb))
        LOOP
          v_opt := v_sel #>> '{}';
          IF v_opt IS NULL OR btrim(v_opt) = '' THEN
            CONTINUE;
          END IF;
          -- R151: ต้องเป็นตัวเลือกที่มีอยู่จริง (กันส่งข้อความมั่ว)
          IF jsonb_array_length(v_opts) > 0
             AND NOT (v_opt = ANY (ARRAY(SELECT jsonb_array_elements_text(v_opts)))) THEN
            CONTINUE;
          END IF;
          v_cnt := v_cnt + 1;
          -- R151: option_prices ทับราคากลุ่ม (ตัวเลขที่ถูกต้องเท่านั้น)
          IF (v_addon->'option_prices'->>v_opt) ~ '^[0-9]+([.][0-9]+)?$' THEN
            v_opt_price := v_opt_price + (v_addon->'option_prices'->>v_opt)::numeric;
          ELSE
            v_opt_price := v_opt_price + v_group;
          END IF;
          EXIT WHEN v_cnt >= v_max;  -- R151: บังคับเพดาน max_selections ฝั่ง server
        END LOOP;

        v_total := v_total + v_opt_price;
      END IF;
    END IF;
  END LOOP;

  RETURN v_total;
END;
$$;

REVOKE ALL ON FUNCTION public.compute_addons_price(text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.compute_addons_price(text, jsonb) TO anon, authenticated, service_role;

-- R151 marker (สำหรับ probe ledger): 237_addon_pricing_v2