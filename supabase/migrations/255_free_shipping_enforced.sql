-- =====================================================================
-- 255_free_shipping_enforced.sql (R199)
-- Owner 2026-12-11: กฎ "สั่งครบยอดส่งฟรี" (delivery_policy.free_shipping_threshold
--   เช่น 199) ต้องบังคับใช้จริงฝั่งเซิร์ฟเวอร์ + ตั้งค่าได้โดยแอดมินที่ศูนย์ขนส่ง
--   (เดิมมีแค่ตัวเลขให้ UI โชว์ — compute_delivery_fee คิดตามโซนล้วน ไม่เคยลดให้)
-- สิ่งที่เปลี่ยน (copy ต้นฉบับล่าสุด + patch จุดเดียวต่อฟังก์ชัน):
--   1) compute_delivery_fee (จาก 127): +p_subtotal optional — enforced=true และ
--      ยอดรวมสินค้า (ก่อนหักส่วนลด promo) ถึงเกณฑ์ => ค่าส่ง 0 (หลัง radius gate,
--      ก่อน zone lookup · pickup = 0 เหมือนเดิม) · ไม่ส่ง subtotal = พฤติกรรมเดิมเป๊ะ
--   2) compute_delivery_fee_rpc (จาก 114): +p_subtotal optional ส่งต่อ (หน้าเช็กค่าส่งเห็นตรงกับตอนสั่งจริง)
--   3) create_order_with_items_core (จาก 190): ส่ง v_subtotal (ยอดรวมก้อน) ให้ตัวคิดค่าส่ง
--      (public wrapper จาก 186 ส่งต่อ args เดิมไม่เปลี่ยน)
-- signature เก่า 6 พารามิเตอร์ถูก drop หลังสร้างใหม่ (caller เก่าที่ส่ง 6 อาร์กยัง resolve
-- มาที่ตัวใหม่ที่มี default ได้) · OFFLINE BY DEFAULT: enforced ไม่ true = ไม่ลดใด ๆ
-- =====================================================================

-- ---- 1. compute_delivery_fee + free-shipping waiver (copy of 127 + R199) ----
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
BEGIN
  -- 127: PICKUP POLICY — delivery_fee = 0 for customer pickup (no zone lookup).
  IF v_method = 'pickup' THEN
    RETURN 0;
  END IF;

  -- W-1.4: config from DB (no hardcode)
  SELECT value INTO v_dp FROM public.business_settings WHERE key = 'delivery_policy';
  IF v_dp IS NULL THEN RAISE EXCEPTION 'ERR_CONFIG_MISSING: business_settings.delivery_policy'; END IF;
  IF v_dp->>'bite_drive_radius_km' IS NULL THEN RAISE EXCEPTION 'ERR_CONFIG_MISSING: delivery_policy.bite_drive_radius_km'; END IF;
  v_radius := (v_dp->>'bite_drive_radius_km')::numeric;
  -- FC-3: branch-specific radius canonical (branches.service_radius_km) when branch context
  IF p_branch_id IS NOT NULL THEN
    SELECT b.service_radius_km INTO v_br FROM public.branches b WHERE b.id = p_branch_id;
    IF v_br IS NOT NULL AND v_br > 0 THEN v_radius := v_br; END IF;
  END IF;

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

  -- server-side self-delivery radius gate (canonical = branch override > delivery_policy)
  IF v_method = 'self_delivery' AND v_dist > v_radius THEN
    RAISE EXCEPTION 'SELF_DELIVERY_EXCEEDS_5KM_LIMIT: % km > configured radius % km', v_dist, v_radius;
  END IF;

  -- R199 FREE-SHIPPING RULE (admin delivery_policy): enforce waiver when subtotal reaches threshold.
  -- Threshold basis = gross items subtotal (pre-discount, mirrors client cart total promise).
  -- Only when explicitly enforced by admin (free_shipping_enforced = true) — default OFF = zone fee always.
  IF p_subtotal IS NOT NULL
     AND COALESCE((v_dp->>'free_shipping_enforced')::boolean, false)
     AND (v_dp->>'free_shipping_threshold') IS NOT NULL
     AND p_subtotal >= (v_dp->>'free_shipping_threshold')::numeric THEN
    RETURN 0;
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

  -- W-1.4: no silent hardcode fallback — admin must cover distance with an active zone
  RAISE EXCEPTION 'ERR_NO_DELIVERY_ZONE: no active delivery_zone covers % km (admin: adjust delivery_zones)', v_dist;
  END;
$function$;

-- ---- 2. compute_delivery_fee_rpc passthrough (copy of 114 + R199) ----
CREATE OR REPLACE FUNCTION public.compute_delivery_fee_rpc(p_dropoff_latitude numeric DEFAULT NULL::numeric, p_dropoff_longitude numeric DEFAULT NULL::numeric, p_delivery_method text DEFAULT 'self_delivery'::text, p_items_count integer DEFAULT 1, p_distance_km numeric DEFAULT NULL::numeric, p_branch_id text DEFAULT NULL::text, p_subtotal numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN RAISE EXCEPTION 'ERR_NOT_AUTHENTICATED'; END IF;
  RETURN jsonb_build_object(
    'delivery_fee', public.compute_delivery_fee(p_dropoff_latitude, p_dropoff_longitude, p_delivery_method, p_items_count, p_distance_km, p_branch_id, p_subtotal),
    'method', COALESCE(p_delivery_method, 'self_delivery')
  );
END;
$function$;

-- ---- 3. create_order_with_items: pass gross subtotal to fee calc (copy of 190 + R199) ----
CREATE OR REPLACE FUNCTION public.create_order_with_items_core(
  p_items jsonb,
  p_delivery_round_id text,
  p_delivery_method text DEFAULT 'self_delivery',
  p_delivery_address text DEFAULT '',
  p_dropoff_latitude numeric DEFAULT NULL,
  p_dropoff_longitude numeric DEFAULT NULL,
  p_customer_name text DEFAULT '',
  p_customer_phone text DEFAULT '',
  p_payment_method text DEFAULT 'promptpay_qr',
  p_special_instructions text DEFAULT '',
  p_promotion_code text DEFAULT NULL,
  p_distance_km numeric DEFAULT 0,
  p_order_mode text DEFAULT 'SAME_DAY',
  p_scheduled_date date DEFAULT NULL,
  p_customer_ref uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid            uuid;
  v_order_id       text;
  v_order_number   text;
  v_order_exists   boolean;
  v_attempt        integer := 0;
  v_mode           text;
  v_item_row       record;
  v_pid            text;
  v_qty            integer;
  v_unit_price     numeric;
  v_addon_price    numeric;
  v_item_sub       numeric;
  v_subtotal       numeric := 0;
  v_discount       numeric := 0;
  v_delivery_fee   numeric := 0;
  v_service_fee    numeric := 0;
  v_tax            numeric := 0;
  v_total          numeric := 0;
  v_items_total_qty integer := 0;
  v_round_status   text;
  v_max_cap        integer;
  v_cur_count      integer;
  v_round_date     date;
  v_round_cutoff   time;
  v_prod_is_avail  boolean;
  v_prod_same_day  boolean;
  v_prod_preorder  boolean;
  v_prod_name      text;
  v_delivery_method text;
  v_distance       numeric;
  v_promo          public.promotions%ROWTYPE;
  v_ing_name       text;
  v_today          date := (now() AT TIME ZONE 'Asia/Bangkok')::date;
  v_now            time := (now() AT TIME ZONE 'Asia/Bangkok')::time;
BEGIN
  -- ===== 1. AUTHENTICATION =====
  v_uid := COALESCE(auth.uid(), p_customer_ref);
  IF v_uid IS NULL OR (auth.uid() IS NULL AND NOT COALESCE(public.has_service_role(), false)) THEN
    RAISE EXCEPTION 'ERR_NOT_AUTHENTICATED';
  END IF;

  -- ===== 2. ORDER MODE + INPUT =====
  v_mode := COALESCE(p_order_mode, 'SAME_DAY');
  IF v_mode NOT IN ('SAME_DAY', 'PRE_ORDER') THEN
    RAISE EXCEPTION 'ERR_INVALID_ORDER_MODE';
  END IF;
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'ERR_EMPTY_ORDER';
  END IF;
  IF p_delivery_round_id IS NULL OR trim(p_delivery_round_id) = '' THEN
    RAISE EXCEPTION 'ERR_MISSING_ROUND';
  END IF;
  IF p_payment_method NOT IN ('promptpay_qr', 'cash_on_delivery', 'credit_card') THEN
    RAISE EXCEPTION 'ERR_INVALID_PAYMENT_METHOD';
  END IF;
  IF p_delivery_method NOT IN ('self_delivery', 'grab_rider', 'linemen_rider', 'foodpanda_rider') THEN
    RAISE EXCEPTION 'ERR_INVALID_DELIVERY_METHOD';
  END IF;

  -- ===== 3. DELIVERY ROUND - atomic capacity lock =====
  SELECT status, max_capacity, current_count, scheduled_date, cutoff_time
    INTO v_round_status, v_max_cap, v_cur_count, v_round_date, v_round_cutoff
    FROM public.delivery_rounds
   WHERE id = p_delivery_round_id
   FOR UPDATE;

  IF v_round_status IS NULL THEN
    RAISE EXCEPTION 'ERR_ROUND_NOT_FOUND';
  END IF;
  IF v_round_status <> 'active' THEN
    RAISE EXCEPTION 'ERR_ROUND_CLOSED';
  END IF;

  -- ===== 4. MODE-SPECIFIC ROUND / CUTOFF / DATE RULES (server authority, Bangkok time) =====
  IF v_mode = 'SAME_DAY' THEN
    IF v_round_date IS NULL OR v_round_date <> v_today THEN
      RAISE EXCEPTION 'ERR_ROUND_DATE';
    END IF;
    IF v_now > v_round_cutoff THEN
      RAISE EXCEPTION 'ERR_CUTOFF_PASSED';
    END IF;
    IF p_scheduled_date IS NOT NULL AND p_scheduled_date <> v_round_date THEN
      RAISE EXCEPTION 'ERR_ROUND_DATE';
    END IF;
  ELSE
    IF p_scheduled_date IS NULL THEN
      RAISE EXCEPTION 'ERR_MISSING_SCHEDULED_DATE';
    END IF;
    IF p_scheduled_date <= v_today THEN
      RAISE EXCEPTION 'ERR_SCHEDULED_DATE_INVALID';
    END IF;
    IF p_scheduled_date <> v_round_date THEN
      RAISE EXCEPTION 'ERR_ROUND_DATE_MISMATCH';
    END IF;
    IF (p_scheduled_date - v_today) < public.order_setting('pre_order_lead_days', 1) THEN
      RAISE EXCEPTION 'ERR_LEAD_TIME';
    END IF;
  END IF;

  -- capacity check (1 order = 1 slot; +1 handled by trigger orders_increment_round)
  IF (COALESCE(v_cur_count, 0) + 1) > v_max_cap THEN
    RAISE EXCEPTION 'ERR_CAPACITY_FULL';
  END IF;

  -- ===== 5. PRODUCTS - authoritative prices + MODE GATE (both directions) =====
  FOR v_item_row IN SELECT * FROM jsonb_to_recordset(p_items)
      AS x(product_id text, quantity integer, options jsonb, special_request text)
  LOOP
    v_pid := v_item_row.product_id;
    v_qty := COALESCE(v_item_row.quantity, 0);

    IF v_pid IS NULL OR trim(v_pid) = '' THEN
      RAISE EXCEPTION 'ERR_MISSING_PRODUCT_ID';
    END IF;
    IF v_qty <= 0 OR v_qty > 1000 THEN
      RAISE EXCEPTION 'ERR_INVALID_QUANTITY';
    END IF;

    SELECT price, is_available, available_same_day, available_preorder, name
      INTO v_unit_price, v_prod_is_avail, v_prod_same_day, v_prod_preorder, v_prod_name
      FROM public.products
     WHERE id = v_pid
     FOR UPDATE;

    IF v_unit_price IS NULL THEN
      RAISE EXCEPTION 'ERR_PRODUCT_NOT_FOUND';
    END IF;
    IF NOT COALESCE(v_prod_is_avail, false) THEN
      RAISE EXCEPTION 'ERR_PRODUCT_UNAVAILABLE';
    END IF;

    -- INVARIANT 1: mode gate, server-authoritative (client UI is NOT authority)
    IF v_mode = 'SAME_DAY' AND NOT COALESCE(v_prod_same_day, false) THEN
      RAISE EXCEPTION 'ERR_PRODUCT_MODE_NOT_ALLOWED';
    END IF;
    IF v_mode = 'PRE_ORDER' AND NOT COALESCE(v_prod_preorder, false) THEN
      RAISE EXCEPTION 'ERR_PRODUCT_MODE_NOT_ALLOWED';
    END IF;

    -- add-on surcharge re-derived from products.addons (client sends no prices)
    v_addon_price := public.compute_addons_price(v_pid, v_item_row.options);

    v_item_sub := v_qty * (v_unit_price + COALESCE(v_addon_price, 0));
    v_subtotal := v_subtotal + v_item_sub;
    v_items_total_qty := v_items_total_qty + v_qty;
  END LOOP;

  -- D-1: total item quantity cap per order (server enforced)
  IF v_items_total_qty > public.order_setting('max_items_per_order', 20) THEN
    RAISE EXCEPTION 'ERR_QTY_LIMIT';
  END IF;

  -- ===== 6. ADVISORY INVENTORY GUARD at CREATE (SAME_DAY; authoritative at CONFIRM = 026) =====
  IF v_mode = 'SAME_DAY' THEN
    SELECT i.name INTO v_ing_name
      FROM (
        SELECT r.ingredient_id, SUM(v.qty * r.quantity_per_unit) AS req
          FROM (
            SELECT j.product_id, COALESCE(j.quantity, 1) AS qty
              FROM jsonb_to_recordset(p_items) AS j(product_id text, quantity integer)
             WHERE j.product_id IS NOT NULL
          ) v
          JOIN public.recipes r ON r.product_id = v.product_id
         GROUP BY r.ingredient_id
      ) need
      JOIN public.inventory i ON i.id = need.ingredient_id
     WHERE i.current_stock < need.req
     LIMIT 1;
    IF v_ing_name IS NOT NULL THEN
      RAISE EXCEPTION 'ERR_INSUFFICIENT_INGREDIENT: %', v_ing_name;
    END IF;
  END IF;

  -- ===== 7. PROMOTION (authoritative - from promotions table) =====
  IF p_promotion_code IS NOT NULL AND trim(p_promotion_code) <> '' THEN
    SELECT * INTO v_promo
      FROM public.promotions
     WHERE upper(code) = upper(trim(p_promotion_code))
       AND is_active = true
       AND (start_date IS NULL OR start_date <= (now() AT TIME ZONE 'Asia/Bangkok')::date)
       AND (end_date IS NULL OR end_date >= (now() AT TIME ZONE 'Asia/Bangkok')::date)
     LIMIT 1;

    IF FOUND THEN
      IF v_subtotal >= COALESCE(v_promo.min_order_amount, 0) THEN
        IF v_promo.discount_type = 'percentage' THEN
          v_discount := LEAST(v_subtotal * COALESCE(v_promo.discount_value, 0) / 100, v_subtotal);
        ELSIF v_promo.discount_type = 'fixed_amount' THEN
          v_discount := LEAST(COALESCE(v_promo.discount_value, 0), v_subtotal);
        END IF;
      END IF;
    END IF;
  END IF;

  -- ===== 8. DELIVERY FEE - server-derived (client distance = advisory only) =====
  v_delivery_method := p_delivery_method;
  v_distance := COALESCE(p_distance_km, 0);

  -- R199: pass gross subtotal so compute_delivery_fee can waive fee at/above admin threshold
  v_delivery_fee := public.compute_delivery_fee(
    p_dropoff_latitude, p_dropoff_longitude,
    v_delivery_method, v_items_total_qty,
    CASE WHEN p_dropoff_latitude IS NULL OR p_dropoff_longitude IS NULL THEN v_distance ELSE NULL END,
    NULL::text, v_subtotal
  );

  -- ===== 8.5 DELIVERY COORDS + 5 KM TIER (server authority; client distance = advisory) =====
  IF p_dropoff_latitude IS NULL OR p_dropoff_longitude IS NULL THEN
    RAISE EXCEPTION 'ERR_MISSING_DELIVERY_COORDS';
  END IF;
  DECLARE
    v_kitchen jsonb := public.kitchen_location();
    v_dist numeric := public.haversine_km(
      (v_kitchen->>'latitude')::numeric, (v_kitchen->>'longitude')::numeric,
      p_dropoff_latitude, p_dropoff_longitude);
  BEGIN
    -- business rule: <= 5.00 km = Bite Drive (self); > 5.00 km = external rider
    IF v_dist <= 5.00 AND v_delivery_method <> 'self_delivery' THEN
      RAISE EXCEPTION 'ERR_DELIVERY_METHOD_ZONE';
    END IF;
    IF v_dist > 5.00 AND v_delivery_method = 'self_delivery' THEN
      RAISE EXCEPTION 'ERR_DELIVERY_METHOD_ZONE';
    END IF;
  END;

  v_service_fee := 0;
  v_tax := 0;
  v_total := GREATEST(0, v_subtotal - v_discount + v_delivery_fee + v_service_fee + v_tax);

  -- ===== 9. ORDER NUMBER + INSERT (B-1 fix, migration 104) =====
  -- orders.order_number is now DB-unique (uq_orders_order_number).
  -- The former check-then-insert loop (SELECT EXISTS + random 100-999) raced
  -- under concurrency. Uniqueness is now enforced BY THE DATABASE; a
  -- unique_violation at INSERT regenerates a fresh number and retries (<= 6).
  -- Number FORMAT unchanged: BMB-YYYYMMDD-### / PO-YYYYMMDD-###.
  v_order_exists := false;
  <<gen_number>>
  FOR v_attempt IN 1..6 LOOP
    IF v_mode = 'PRE_ORDER' THEN
      v_order_number := 'PO-' || to_char(v_round_date, 'YYYYMMDD') || '-'
                        || lpad((floor(random() * 900) + 100)::text, 3, '0');
    ELSE
      v_order_number := 'BMB-' || to_char(v_round_date, 'YYYYMMDD') || '-'
                        || lpad((floor(random() * 900) + 100)::text, 3, '0');
    END IF;
    v_order_id := 'ord-' || to_char(extract(epoch from clock_timestamp()) * 1000, '99999999999')
                  || '-' || substr(md5(random()::text), 1, 6);
    BEGIN
      INSERT INTO public.orders (
        id, order_number, customer_id, customer_name, customer_phone, customer_ref,
        delivery_round_id, status, delivery_method,
        dropoff_detail, dropoff_latitude, dropoff_longitude,
        subtotal, delivery_fee, service_fee, discount_amount, tax_amount, total_amount,
        payment_status, payment_method, special_instructions, order_mode, scheduled_date
      ) VALUES (
        v_order_id, v_order_number, v_uid::text, p_customer_name, p_customer_phone, v_uid,
        p_delivery_round_id, 'pending', v_delivery_method::delivery_method,
        COALESCE(p_delivery_address, ''), p_dropoff_latitude, p_dropoff_longitude,
        v_subtotal, v_delivery_fee, v_service_fee, v_discount, v_tax, v_total,
        'pending', p_payment_method::payment_method, COALESCE(p_special_instructions, ''),
        v_mode::order_mode, v_round_date
      );
      v_order_exists := false;
      EXIT gen_number;
    EXCEPTION
      WHEN unique_violation THEN
        -- duplicate order_number (or any other unique target on orders):
        -- regenerate candidate + retry. Database remains the sole authority.
        v_order_exists := true;
        NULL;
    END;
  END LOOP gen_number;
  IF v_order_exists THEN
    RAISE EXCEPTION 'ERR_ORDER_NUMBER_EXHAUSTED';
  END IF;
  -- capacity +1 happens via trigger orders_increment_round (both modes)

  -- ===== 11. INSERT order_items (unit_price = authoritative; add-on snapshot) =====
  DECLARE
    v_item_qty     integer;
    v_item_pid     text;
    v_item_options jsonb;
    v_item_special text;
    v_i            integer := 0;
  BEGIN
    FOR v_item_row IN SELECT * FROM jsonb_to_recordset(p_items)
        AS x(product_id text, quantity integer, options jsonb, special_request text)
    LOOP
      v_i := v_i + 1;
      v_item_qty     := COALESCE(v_item_row.quantity, 1);
      v_item_pid     := v_item_row.product_id;
      v_item_options := COALESCE(v_item_row.options, '{}');
      v_item_special := COALESCE(v_item_row.special_request, '');

      SELECT price, name INTO v_unit_price, v_prod_name
        FROM public.products WHERE id = v_item_pid FOR UPDATE;

      v_item_options := jsonb_set(
        v_item_options,
        '{addOnTotal}',
        to_jsonb(public.compute_addons_price(v_item_pid, v_item_options))
      );

      INSERT INTO public.order_items (
        id, order_id, product_id, product_name, quantity, unit_price,
        customizations, special_request
      ) VALUES (
        'oi-' || v_order_id || '-' || v_i,
        v_order_id, v_item_pid, v_prod_name, v_item_qty, v_unit_price,
        v_item_options, v_item_special
      );
    END LOOP;
  END;

  PERFORM public.append_audit_log(
    p_action := 'order_created',
    p_entity_type := 'order',
    p_entity_id := v_order_number,
    p_description := 'canonical order created (' || v_mode || ')',
    p_metadata := jsonb_build_object('order_mode', v_mode, 'scheduled_date', v_round_date, 'total', v_total)
  );

  -- ===== 12. Return authoritative result =====
  RETURN jsonb_build_object(
    'id', v_order_id,
    'order_number', v_order_number,
    'status', 'pending',
    'order_mode', v_mode,
    'scheduled_date', v_round_date,
    'subtotal', v_subtotal,
    'discount_amount', v_discount,
    'delivery_fee', v_delivery_fee,
    'service_fee', v_service_fee,
    'tax_amount', v_tax,
    'total_amount', v_total,
    'payment_status', 'pending',
    'payment_method', p_payment_method,
    'delivery_round_id', p_delivery_round_id,
    'customer_ref', v_uid::text
  );
END;
$$;

-- ---- ACL for new signatures (mirror 114) ----
REVOKE ALL ON FUNCTION public.compute_delivery_fee(numeric, numeric, text, integer, numeric, text, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.compute_delivery_fee(numeric, numeric, text, integer, numeric, text, numeric) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.compute_delivery_fee_rpc(numeric, numeric, text, integer, numeric, text, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.compute_delivery_fee_rpc(numeric, numeric, text, integer, numeric, text, numeric) TO authenticated, service_role;

-- ---- drop former 6-arg signatures (callers with defaults rebind to the new ones) ----
DROP FUNCTION IF EXISTS public.compute_delivery_fee(numeric, numeric, text, integer, numeric, text);
DROP FUNCTION IF EXISTS public.compute_delivery_fee_rpc(numeric, numeric, text, integer, numeric, text);
