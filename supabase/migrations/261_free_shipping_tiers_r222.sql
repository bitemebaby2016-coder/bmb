-- =====================================================================
-- 261_free_shipping_tiers_r222.sql (R222)
-- Owner 2026-12-23 (ยืนยันตัวเลือก A): ส่งฟรี 2 ชั้น แอดมินปรับยอด+ระยะได้ทั้งคู่
--   ชั้นแคบ:  สั่งครบ free_shipping_threshold_narrow (เช่น 150) → ส่งฟรีเฉพาะระยะ <=
--             free_shipping_radius_km_narrow (เช่น 2.5 กม.)
--   ชั้นกว้าง: สั่งครบ free_shipping_threshold (เช่น 199) → ส่งฟรีถึงระยะ <=
--             free_shipping_radius_km_wide (ไม่ตั้ง = bite_drive_radius_km / branch override)
-- วิธีนี้ copy compute_delivery_fee จาก 257 เป๊ะ + แทนที่บล็อก waiver เดิมด้วยกฎ 2 ชั้น
-- (create_order_with_items_core / compute_delivery_fee_rpc ไม่ต้องแตะ — ส่ง p_subtotal เดิม)
-- Backward-compatible: ไม่ตั้งชั้นแคบ (NULL) = พฤติกรรม 255/257 เป๊ะทุกกรณี
-- เกณฑ์ชั้นกว้างยังต้อง <= v_radius (รัศมีไรเดอร์ร้านหลัง branch override) — ไม่ขยายสิทธิ์เกิน Tier 1
-- แอดมินตั้งค่าทั้ง 4 ค่าได้ที่ศูนย์ขนส่ง (DeliveryPolicyPanel) — ไม่ hardcode ใน SQL
-- =====================================================================

CREATE OR REPLACE FUNCTION public.compute_delivery_fee(p_dropoff_latitude numeric, p_dropoff_longitude numeric, p_delivery_method text DEFAULT 'self_delivery'::text, p_items_count integer DEFAULT 1, p_distance_km numeric DEFAULT NULL::numeric, p_branch_id text DEFAULT NULL::text, p_subtotal numeric DEFAULT NULL::numeric)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_dist    numeric;
  v_fee     numeric;
  v_kitchen jsonb;
  v_dp jsonb;
  v_method  text := COALESCE(p_delivery_method, 'self_delivery');
  v_radius  numeric;
  v_br      numeric;
  v_max     numeric;
  v_wide_radius numeric;
BEGIN
  IF v_method = 'pickup' THEN
    RETURN 0;
  END IF;

  SELECT value INTO v_dp FROM public.business_settings WHERE key = 'delivery_policy';
  IF v_dp IS NULL THEN RAISE EXCEPTION 'ERR_CONFIG_MISSING: business_settings.delivery_policy'; END IF;
  IF v_dp->>'bite_drive_radius_km' IS NULL THEN RAISE EXCEPTION 'ERR_CONFIG_MISSING: delivery_policy.bite_drive_radius_km'; END IF;
  v_radius := (v_dp->>'bite_drive_radius_km')::numeric;
  IF p_branch_id IS NOT NULL THEN
    SELECT b.service_radius_km INTO v_br FROM public.branches b WHERE b.id = p_branch_id;
    IF v_br IS NOT NULL AND v_br > 0 THEN v_radius := v_br; END IF;
  END IF;
  v_max := COALESCE((v_dp->>'max_service_km')::numeric, 10);
  -- R222: ระยะชั้นกว้าง (ไม่ตั้ง = รัศมีไรเดอร์ร้าน) และไม่เกินรัศมีไรเดอร์ร้านเด็ดขาด
  v_wide_radius := LEAST(COALESCE((v_dp->>'free_shipping_radius_km_wide')::numeric, v_radius), v_radius);

  IF p_distance_km IS NOT NULL AND p_distance_km > 0 THEN
    v_dist := p_distance_km;
  ELSIF p_dropoff_latitude IS NOT NULL AND p_dropoff_longitude IS NOT NULL THEN
    v_kitchen := public.kitchen_location();
    v_dist := public.haversine_km(
      (v_kitchen->>'latitude')::numeric, (v_kitchen->>'longitude')::numeric,
      p_dropoff_latitude, p_dropoff_longitude
    );
  ELSE
    v_dist := 0;
  END IF;

  IF v_method = 'self_delivery' AND v_dist > v_radius THEN
    RAISE EXCEPTION 'SELF_DELIVERY_EXCEEDS_5KM_LIMIT: % km > configured radius % km', v_dist, v_radius;
  END IF;

  IF v_method IN ('third_party_rider', 'grab_rider', 'linemen_rider', 'foodpanda_rider') AND v_dist > v_max THEN
    RAISE EXCEPTION 'ERR_BEYOND_SERVICE_AREA: % km > max service % km (pickup only)', v_dist, v_max;
  END IF;

  -- R222 FREE-SHIPPING 2 TIERS (admin delivery_policy, enforced=true เท่านั้น):
  --   ชั้นแคบ: ยอด >= threshold_narrow และ ระยะ <= radius_narrow
  --   ชั้นกว้าง: ยอด >= threshold และ ระยะ <= radius_wide (<= รัศมีไรเดอร์ร้าน)
  -- ไม่ตั้งชั้นแคบ (ค่า NULL) = ข้ามชั้นแคบ → เหลือพฤติกรรมเก่าเป๊ะ
  IF p_subtotal IS NOT NULL
     AND COALESCE((v_dp->>'free_shipping_enforced')::boolean, false) THEN
    IF (v_dp->>'free_shipping_threshold_narrow') IS NOT NULL
       AND (v_dp->>'free_shipping_radius_km_narrow') IS NOT NULL
       AND v_dist <= (v_dp->>'free_shipping_radius_km_narrow')::numeric
       AND p_subtotal >= (v_dp->>'free_shipping_threshold_narrow')::numeric THEN
      RETURN 0;
    END IF;
    IF v_dist <= v_wide_radius
       AND (v_dp->>'free_shipping_threshold') IS NOT NULL
       AND p_subtotal >= (v_dp->>'free_shipping_threshold')::numeric THEN
      RETURN 0;
    END IF;
  END IF;

  SELECT fee INTO v_fee
    FROM public.delivery_zones
   WHERE is_active = true
     AND (p_branch_id IS NULL OR branch_id = p_branch_id OR branch_id IS NULL)
     AND v_dist >= min_distance_km
     AND v_dist <= max_distance_km
   ORDER BY (branch_id IS NULL) ASC, max_distance_km ASC
   LIMIT 1;

  IF v_fee IS NOT NULL THEN
    RETURN v_fee;
  END IF;

  RAISE EXCEPTION 'ERR_NO_DELIVERY_ZONE: no active delivery_zone covers % km (admin: adjust delivery_zones)', v_dist;
  END;
$function$;

REVOKE ALL ON FUNCTION public.compute_delivery_fee(numeric, numeric, text, integer, numeric, text, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.compute_delivery_fee(numeric, numeric, text, integer, numeric, text, numeric) TO anon, authenticated, service_role;
