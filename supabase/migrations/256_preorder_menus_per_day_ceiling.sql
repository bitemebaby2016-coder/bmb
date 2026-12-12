-- ============================================
-- Bite Me Baby — Migration 256: PRE_ORDER menus-per-day ceiling (R206)
-- Date: 2026-12-12 · Owner decision 2026-12-12 (in-chat): change the fixed
-- "exactly 2 menus/day" publish rule (migration 123) into an admin-settable
-- ceiling of 1–7 menus per published day.
--
-- OWNER BUSINESS INTENT:
--   - Ceiling lives in business_settings.order_policy.preorder_menus_per_day
--     (single value for every day; set via the typed order_policy panel).
--   - Absent/invalid key => 2 (previous behaviour, zero disruption on rollout).
--   - Publishing a date requires 1..ceiling rows, all valid PRE_ORDER products.
--     Over the ceiling => ERR_MENU_COUNT_INVALID (UI warns; server blocks).
--   - Drafts (set_menu_schedule) stay unlimited (migration 123 design).
--   - Unpublish stays unconditional (admins can always take a date off sale).
--   - Dates already published above a newly lowered ceiling stay published
--     (no silent unpublish) — the admin calendar UI flags them instead.
--
-- DESIGN (supersedes ONLY the count rule of 123; no table/column change):
--   publish_menu_schedule(date, publish=true) validates BEFORE flipping:
--     1) the date HAS schedule rows                 -> else ERR_MENU_NOT_FOUND
--     2) row count <= ceiling (clamp 1..7, def. 2)  -> else ERR_MENU_COUNT_INVALID
--     3) every row valid (exists + available +
--        available_preorder + not archived)         -> else ERR_PRODUCT_INVALID
--        (v_valid must equal v_total — NOT a fixed 2)
--   Ceiling read via order_setting('preorder_menus_per_day', 2) — migration 145
--   already hardened that helper (non-numeric stored value -> default, no 22P02).
--
-- AFFECTED: publish_menu_schedule() function body only (+ ceiling in audit metadata).
-- SECURITY: unchanged — SECURITY DEFINER + is_admin + auth checks kept; grants
--   re-asserted exactly as migration 152 (idempotent on re-run).
-- ROLLBACK: re-run the migration 123 body of the same function; no data is
--   modified by this migration itself (no seed — absent key means 2 everywhere).
-- DEPENDENCIES: 039 (menu_schedule), 123 (previous enforcement), 145 (order_setting), 152 (grants).
-- VERIFICATION: e2e/contracts_256_preorder_menus_per_day.sql (BEGIN...ROLLBACK) +
--   src/__tests__/menuSchedule.test.ts (mock mirror — mock != production).
-- ============================================

BEGIN;

CREATE OR REPLACE FUNCTION public.publish_menu_schedule(
  p_scheduled_date date,
  p_publish boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid;
  v_n integer;
  v_total integer;
  v_valid integer;
  v_ceiling integer;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN RAISE EXCEPTION 'ERR_NOT_AUTHENTICATED'; END IF;
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'ERR_FORBIDDEN'; END IF;

  -- R206: admin-settable ceiling 1–7 (order_policy.preorder_menus_per_day, default 2)
  v_ceiling := LEAST(7, GREATEST(1, ROUND(public.order_setting('preorder_menus_per_day', 2))))::int;

  IF p_publish IS TRUE THEN
    -- R206 (supersedes 123 exactly-2): 1..ceiling distinct valid rows may publish.
    SELECT COUNT(*) INTO v_total
      FROM public.menu_schedule
     WHERE scheduled_date = p_scheduled_date;

    IF v_total = 0 THEN
      RAISE EXCEPTION 'ERR_MENU_NOT_FOUND: no schedule for %', p_scheduled_date::text;
    END IF;
    IF v_total > v_ceiling THEN
      RAISE EXCEPTION 'ERR_MENU_COUNT_INVALID: % entries for % (max % per day)',
        v_total, p_scheduled_date::text, v_ceiling;
    END IF;

    SELECT COUNT(*) INTO v_valid
      FROM public.menu_schedule ms
      JOIN public.products p ON p.id = ms.product_id
     WHERE ms.scheduled_date = p_scheduled_date
       AND COALESCE(p.is_available, false) = true
       AND COALESCE(p.available_preorder, false) = true
       AND COALESCE(p.archived, false) = false;

    IF v_valid <> v_total THEN
      RAISE EXCEPTION 'ERR_PRODUCT_INVALID: % valid PRE_ORDER menus for % (disabled/archived/non-preorder product in schedule)',
        v_valid, p_scheduled_date::text;
    END IF;
  END IF;

  UPDATE public.menu_schedule
     SET is_published = p_publish, updated_at = NOW()
   WHERE scheduled_date = p_scheduled_date;

  SELECT COUNT(*) INTO v_n FROM public.menu_schedule
   WHERE scheduled_date = p_scheduled_date AND is_published = p_publish;

  PERFORM public.append_audit_log(
    p_action := 'menu_schedule_publish',
    p_entity_type := 'menu_schedule',
    p_entity_id := p_scheduled_date::text,
    p_description := CASE WHEN p_publish THEN 'menu published' ELSE 'menu unpublished' END,
    p_metadata := jsonb_build_object('rows', v_n, 'ceiling', v_ceiling)
  );
  RETURN jsonb_build_object('ok', true, 'date', p_scheduled_date::text, 'rows', v_n, 'ceiling', v_ceiling);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.publish_menu_schedule(date, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_menu_schedule(date, boolean) TO authenticated;

COMMIT;
