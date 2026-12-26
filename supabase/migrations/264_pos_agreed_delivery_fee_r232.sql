-- =====================================================================
-- 264_pos_agreed_delivery_fee_r232.sql (R232)
-- Owner 2026-12-26: POS home delivery with NO dropoff coords — the agreed
--   fee is settled at the counter (R231 set it to 0 at confirm). This adds a
--   narrow staff RPC to record that agreed fee on the order and recompute
--   the total server-side. The canonical create path (186 engine via 124)
--   is NOT touched: web/customer orders can never use this.
--
-- Guards (all must hold, otherwise RAISE):
--   * caller is admin or staff (is_admin OR is_staff — same gate as 129)
--   * order exists, source_channel = 'POS'
--   * no dropoff coords (either coordinate NULL) — POS-with-coords keeps the
--     zone fee computed at create (261); this RPC never overwrites it
--   * payment still pending (cannot rewrite a paid bill)
--   * fee >= 0 and <= 10000 (sanity ceiling)
-- Effect: delivery_fee := p_delivery_fee,
--   total_amount := GREATEST(0, subtotal - discount_amount + p_delivery_fee
--                                + service_fee + tax_amount)  [same formula as 186]
-- Audit: append_audit_log 'pos_agreed_delivery_fee' with before/after.
-- Apply: supabase db push -> migration list --linked (Remote must show 264)
--   Manual SQL Editor apply MUST follow with: migration repair --status applied 264
-- =====================================================================
CREATE OR REPLACE FUNCTION public.set_pos_agreed_delivery_fee(
  p_order_number text,
  p_delivery_fee numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_order public.orders%ROWTYPE;
  v_old_fee numeric;
  v_old_total numeric;
  v_new_total numeric;
BEGIN
  IF NOT (public.is_admin() OR public.is_staff()) THEN
    RAISE EXCEPTION 'ERR_FORBIDDEN';
  END IF;
  IF p_order_number IS NULL OR trim(p_order_number) = '' THEN
    RAISE EXCEPTION 'ERR_MISSING_ORDER';
  END IF;
  IF p_delivery_fee IS NULL OR p_delivery_fee < 0 OR p_delivery_fee > 10000 THEN
    RAISE EXCEPTION 'ERR_INVALID_AGREED_FEE';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE order_number = p_order_number FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ERR_ORDER_NOT_FOUND'; END IF;
  IF COALESCE(v_order.source_channel, '') <> 'POS' THEN
    RAISE EXCEPTION 'ERR_NOT_POS_ORDER';
  END IF;
  IF v_order.dropoff_latitude IS NOT NULL AND v_order.dropoff_longitude IS NOT NULL THEN
    RAISE EXCEPTION 'ERR_ORDER_HAS_COORDS';
  END IF;
  IF COALESCE(v_order.payment_status::text, '') = 'paid' THEN
    RAISE EXCEPTION 'ERR_ORDER_PAID';
  END IF;

  v_old_fee := COALESCE(v_order.delivery_fee, 0);
  v_old_total := COALESCE(v_order.total_amount, 0);
  v_new_total := GREATEST(0,
    COALESCE(v_order.subtotal, 0) - COALESCE(v_order.discount_amount, 0)
    + p_delivery_fee + COALESCE(v_order.service_fee, 0) + COALESCE(v_order.tax_amount, 0));

  UPDATE public.orders
     SET delivery_fee = p_delivery_fee,
         total_amount = v_new_total,
         updated_at = NOW()
   WHERE order_number = p_order_number;

  PERFORM public.append_audit_log(
    p_action := 'pos_agreed_delivery_fee',
    p_entity_type := 'order',
    p_entity_id := p_order_number,
    p_description := 'POS agreed delivery fee (no-coords): ' || v_old_fee::text || ' -> ' || p_delivery_fee::text || ' (total ' || v_old_total::text || ' -> ' || v_new_total::text || ')',
    p_metadata := jsonb_build_object(
      'by', v_uid::text,
      'old_delivery_fee', v_old_fee, 'new_delivery_fee', p_delivery_fee,
      'old_total', v_old_total, 'new_total', v_new_total));

  -- R232 marker (contract probe reads this string)
  RETURN jsonb_build_object('ok', true, 'order_number', p_order_number,
    'old_delivery_fee', v_old_fee, 'delivery_fee', p_delivery_fee,
    'old_total_amount', v_old_total, 'total_amount', v_new_total,
    'marker', 'R232 set_pos_agreed_delivery_fee');
END;
$function$;

REVOKE ALL ON FUNCTION public.set_pos_agreed_delivery_fee(text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_pos_agreed_delivery_fee(text, numeric) TO authenticated, service_role;

DO $$ BEGIN
  IF to_regprocedure('public.set_pos_agreed_delivery_fee(text,numeric)') IS NULL THEN
    RAISE EXCEPTION '264 FAIL: set_pos_agreed_delivery_fee missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
    WHERE ns.nspname = 'public' AND p.proname = 'set_pos_agreed_delivery_fee'
      AND p.prosrc LIKE '%R232 set_pos_agreed_delivery_fee%') THEN
    RAISE EXCEPTION '264 FAIL: R232 marker missing';
  END IF;
  RAISE NOTICE '264 PASS: set_pos_agreed_delivery_fee applied';
END $$;
