-- =====================================================================
-- 257_delivery_tiers_r208.sql (R208)
-- Owner 2026-12-13: 3 tiers + admin-set zone prices (no automatic formula)
--   <= delivery_policy.bite_drive_radius_km (spec default 3.5 km) = Bite Drive own rider
--      (self_delivery) -- shop free-shipping applies only in this tier
--   radius .. <= delivery_policy.max_service_km (10 km) = shop books an external rider
--      (third_party_rider) -- fee = the delivery_zones price exactly (tier2_markup_pct retired)
--   > ceiling = outside service area (ERR_BEYOND_SERVICE_AREA), pickup only
-- Changes (copy of 255 + one patch point per function):
--   1) enum delivery_method += 'third_party_rider' (same pattern as 127 pickup)
--   2) compute_delivery_fee (from 255): +v_max from delivery_policy.max_service_km
--      (default 10), external beyond ceiling => ERR_BEYOND_SERVICE_AREA,
--      free-shipping waiver gains v_dist <= v_radius (own tier only)
--   3) create_order_with_items_core (from 255): allow third_party_rider +
--      replace hardcoded 5.00 km with delivery_policy radius/max everywhere
--      (parity note: core passes branch_id NULL to compute_delivery_fee, so the
--       branch radius override does not apply at create -- pre-existing, unchanged)
--   4) record_external_dispatch: admin records the externally booked rider
--      (provider / job ref / actual cost / recorder) on orders + audit log (162 pattern)
--   5) spec defaults: delivery_policy bite=3.5 / max_service=10 / tier2_markup_pct=0,
--      default branch radius=3.5, zones starting at >=10 km deactivated (rows kept)
-- compute_delivery_fee_rpc: unchanged (already passes p_delivery_method through)
-- =====================================================================

-- ---- 0. enum: third_party_rider (Tier 2 shop-booked rider) ----
DO $$ BEGIN
  ALTER TYPE public.delivery_method ADD VALUE IF NOT EXISTS 'third_party_rider';
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---- 0b. columns for external-dispatch records (additive) ----
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS provider_id TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS provider_name TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS external_ref_id TEXT;

-- ---- 1. compute_delivery_fee + free-shipping waiver (copy of 255 + R208) ----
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
  -- R208: service ceiling (default 10 km when admin has not set it yet)
  v_max := COALESCE((v_dp->>'max_service_km')::numeric, 10);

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

  -- R208: external tier (shop-booked rider) stops at the service ceiling; beyond = pickup only
  IF v_method IN ('third_party_rider', 'grab_rider', 'linemen_rider', 'foodpanda_rider') AND v_dist > v_max THEN
    RAISE EXCEPTION 'ERR_BEYOND_SERVICE_AREA: % km > max service % km (pickup only)', v_dist, v_max;
  END IF;

  -- R199 FREE-SHIPPING RULE (admin delivery_policy): enforce waiver when subtotal reaches threshold.
  -- Threshold basis = gross items subtotal (pre-discount, mirrors client cart total promise).
  -- Only when explicitly enforced by admin (free_shipping_enforced = true) — default OFF = zone fee always.
  IF p_subtotal IS NOT NULL
     AND COALESCE((v_dp->>'free_shipping_enforced')::boolean, false)
     AND v_dist <= v_radius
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

-- ---- 3. create_order_with_items: pass gross subtotal to fee calc (copy of 255 + R208) ----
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
  IF p_delivery_method NOT IN ('self_delivery', 'third_party_rider', 'grab_rider', 'linemen_rider', 'foodpanda_rider') THEN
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

  -- ===== 8.5 DELIVERY COORDS + R208 DELIVERY TIERS (server authority; client distance = advisory) =====
  IF p_dropoff_latitude IS NULL OR p_dropoff_longitude IS NULL THEN
    RAISE EXCEPTION 'ERR_MISSING_DELIVERY_COORDS';
  END IF;
  DECLARE
    v_kitchen jsonb := public.kitchen_location();
    v_dist numeric := public.haversine_km(
      (v_kitchen->>'latitude')::numeric, (v_kitchen->>'longitude')::numeric,
      p_dropoff_latitude, p_dropoff_longitude);
  BEGIN
    -- R208 tiers (replace hardcoded 5.00): <= bite radius = Bite Drive (self);
    -- bite radius .. max service = external rider booked by the shop;
    -- > max service = pickup only (any delivery method rejected here).
    DECLARE
      v_tier_dp jsonb;
      v_tier_radius numeric;
      v_tier_max numeric;
    BEGIN
      SELECT value INTO v_tier_dp FROM public.business_settings WHERE key = 'delivery_policy';
      v_tier_radius := COALESCE((v_tier_dp->>'bite_drive_radius_km')::numeric, 3.5);
      v_tier_max := COALESCE((v_tier_dp->>'max_service_km')::numeric, 10);
      IF v_dist > v_tier_max AND v_delivery_method <> 'pickup' THEN
        RAISE EXCEPTION 'ERR_BEYOND_SERVICE_AREA';
      END IF;
      IF v_dist <= v_tier_radius AND v_delivery_method <> 'self_delivery' THEN
        RAISE EXCEPTION 'ERR_DELIVERY_METHOD_ZONE';
      END IF;
      IF v_dist > v_tier_radius AND v_delivery_method = 'self_delivery' THEN
        RAISE EXCEPTION 'ERR_DELIVERY_METHOD_ZONE';
      END IF;
    END;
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

-- ---- 4. record_external_dispatch: admin records externally booked rider (R208) ----
-- Customer already paid the zone fee at checkout; the shop then books Grab/LINE MAN etc.
-- This RPC only records who was booked / job ref / actual cost / recorder. No customer money moves.
CREATE OR REPLACE FUNCTION public.record_external_dispatch(p_order_number text, p_provider_name text, p_external_ref_id text DEFAULT NULL, p_provider_id text DEFAULT NULL, p_actual_cost numeric DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_uid uuid;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN RAISE EXCEPTION 'ERR_NOT_AUTHENTICATED'; END IF;
  IF NOT COALESCE(public.is_admin(), false) THEN RAISE EXCEPTION 'ERR_FORBIDDEN'; END IF;
  IF p_order_number IS NULL OR trim(p_order_number) = '' THEN
    RAISE EXCEPTION 'ERR_INVALID_INPUT';
  END IF;
  IF p_provider_name IS NULL OR trim(p_provider_name) = '' THEN
    RAISE EXCEPTION 'ERR_INVALID_INPUT: provider_name required';
  END IF;
  IF p_actual_cost IS NOT NULL AND p_actual_cost < 0 THEN
    RAISE EXCEPTION 'ERR_INVALID_INPUT: actual_cost must be >= 0';
  END IF;

  UPDATE public.orders
     SET provider_name = trim(p_provider_name),
         provider_id = NULLIF(trim(COALESCE(p_provider_id, '')), ''),
         external_ref_id = NULLIF(trim(COALESCE(p_external_ref_id, '')), ''),
         updated_at = NOW()
   WHERE order_number = p_order_number;
  IF NOT FOUND THEN RAISE EXCEPTION 'ERR_ORDER_NOT_FOUND'; END IF;

  PERFORM public.append_audit_log('external_dispatch_recorded', 'order', p_order_number,
    'admin booked external rider: ' || trim(p_provider_name),
    jsonb_build_object('provider_name', trim(p_provider_name),
                       'provider_id', NULLIF(trim(COALESCE(p_provider_id, '')), ''),
                       'external_ref_id', NULLIF(trim(COALESCE(p_external_ref_id, '')), ''),
                       'actual_cost', p_actual_cost,
                       'recorded_by', v_uid));

  RETURN jsonb_build_object('ok', true, 'order_number', p_order_number,
    'provider_name', trim(p_provider_name), 'external_ref_id', NULLIF(trim(COALESCE(p_external_ref_id, '')), ''),
    'actual_cost', p_actual_cost);
END;
$$;
GRANT EXECUTE ON FUNCTION public.record_external_dispatch(text, text, text, text, numeric) TO authenticated, service_role;

-- ---- 5. R208 spec defaults (merge, other delivery_policy keys preserved) ----
UPDATE public.business_settings
   SET value = COALESCE(value, '{}'::jsonb) || '{"bite_drive_radius_km": 3.5, "max_service_km": 10, "tier2_markup_pct": 0}'::jsonb
 WHERE key = 'delivery_policy';

UPDATE public.branches SET service_radius_km = 3.5 WHERE is_default = true;

-- Deactivate zones beyond the service ceiling (rows kept; admin can re-enable in Delivery Hub)
UPDATE public.delivery_zones SET is_active = false WHERE min_distance_km >= 10;

-- ---- drop former 6-arg signatures (callers with defaults rebind to the new ones) ----
DROP FUNCTION IF EXISTS public.compute_delivery_fee(numeric, numeric, text, integer, numeric, text);
DROP FUNCTION IF EXISTS public.compute_delivery_fee_rpc(numeric, numeric, text, integer, numeric, text);
