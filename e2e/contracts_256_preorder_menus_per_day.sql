-- ============================================
-- Bite Me Baby — SQL Contract: PRE_ORDER menus-per-day ceiling (256 / R206)
-- ONE transaction, ROLLBACKs at the end — zero persisted data.
-- Proves (server-side authority; run only on non-production DB):
--   Q1  key absent (default 2): publish 1 ok, 2 ok, 3 -> ERR_MENU_COUNT_INVALID (max 2)
--   Q2  key = 4: publish 4 ok, 5 -> ERR_MENU_COUNT_INVALID (max 4)
--   Q3  key = 99: publish 8 -> ERR_MENU_COUNT_INVALID (max 7 — clamp บน)
--   Q4  key = 0:  publish 2 -> ERR_MENU_COUNT_INVALID (max 1 — clamp ล่าง)
--   Q5  invalid product within ceiling -> ERR_PRODUCT_INVALID (valid <> total)
--   Q6  over-ceiling forced published -> unpublish still unconditional (ok)
--   Q7  non-admin publish -> ERR_FORBIDDEN
--   Q8  no schedule -> ERR_MENU_NOT_FOUND
-- Marker: function body contains 'preorder_menus_per_day' (migration 256 probe).
-- ============================================

BEGIN;
RESET ROLE;

INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, aud, role)
VALUES
  ('aa560000-0000-4000-8000-000000000001', 'r206-admin@bmb.test', 'x', now(), now(), now(), '{}', '{}', 'authenticated', 'authenticated'),
  ('aa560000-0000-4000-8000-000000000002', 'r206-cust@bmb.test', 'x', now(), now(), now(), '{}', '{}', 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;
UPDATE public.profiles SET role = 'admin' WHERE id = 'aa560000-0000-4000-8000-000000000001';

INSERT INTO public.product_categories (id, name, slug, icon, sort_order, is_active) VALUES
  ('r256-cat', 'r256-cat', 'r256-cat', '', 0, true);

INSERT INTO public.products (id, name, description, price, category_id, image_url, is_available, is_preorder, available_same_day, available_preorder, sort_order) VALUES
  ('r256-p1', 'r256-p1', '', 10, 'r256-cat', '', true, true, false, true, 0),
  ('r256-p2', 'r256-p2', '', 10, 'r256-cat', '', true, true, false, true, 0),
  ('r256-p3', 'r256-p3', '', 10, 'r256-cat', '', true, true, false, true, 0),
  ('r256-p4', 'r256-p4', '', 10, 'r256-cat', '', true, true, false, true, 0),
  ('r256-p5', 'r256-p5', '', 10, 'r256-cat', '', true, true, false, true, 0),
  ('r256-p6', 'r256-p6', '', 10, 'r256-cat', '', true, true, false, true, 0),
  ('r256-p7', 'r256-p7', '', 10, 'r256-cat', '', true, true, false, true, 0),
  ('r256-p8', 'r256-p8', '', 10, 'r256-cat', '', true, true, false, true, 0);

SELECT public.ensure_rounds_for_date((now() AT TIME ZONE 'Asia/Bangkok')::date + 1);

DO $$ DECLARE d date := (now() AT TIME ZONE 'Asia/Bangkok')::date + 1; r jsonb;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"aa560000-0000-4000-8000-000000000001","role":"authenticated"}', false);

  -- Q8: no schedule -> ERR_MENU_NOT_FOUND
  BEGIN
    r := public.publish_menu_schedule(d + 30, true);
    RAISE EXCEPTION 'Q8 expected ERR_MENU_NOT_FOUND';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM LIKE '%ERR_MENU_NOT_FOUND%', 'Q8 got: ' || SQLERRM;
  END;

  -- Q1: key absent => ceiling 2. Publish 1 ok.
  DELETE FROM public.business_settings WHERE key = 'order_policy';
  r := public.set_menu_schedule(d, '[{"product_id":"r256-p1"}]'::jsonb);
  r := public.publish_menu_schedule(d, true);
  ASSERT (r->>'ok')::boolean, 'Q1 publish-1 failed';
  ASSERT (r->>'ceiling')::int = 2, 'Q1 ceiling should default to 2';

  -- Q1: publish 2 ok (replace-all draft)
  r := public.set_menu_schedule(d, '[{"product_id":"r256-p1"},{"product_id":"r256-p2"}]'::jsonb);
  r := public.publish_menu_schedule(d, true);
  ASSERT (r->>'ok')::boolean, 'Q1 publish-2 failed';

  -- Q1: publish 3 -> ERR_MENU_COUNT_INVALID (max 2 per day)
  r := public.set_menu_schedule(d, '[{"product_id":"r256-p1"},{"product_id":"r256-p2"},{"product_id":"r256-p3"}]'::jsonb);
  BEGIN
    r := public.publish_menu_schedule(d, true);
    RAISE EXCEPTION 'Q1 expected ERR_MENU_COUNT_INVALID';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM LIKE '%ERR_MENU_COUNT_INVALID%', 'Q1 got: ' || SQLERRM;
    ASSERT SQLERRM LIKE '%(max 2 per day)%', 'Q1 message lacks ceiling: ' || SQLERRM;
  END;

  -- Q2: key = 4 -> publish 4 ok, 5 invalid (max 4)
  INSERT INTO public.business_settings (key, value) VALUES ('order_policy', '{"preorder_menus_per_day":4}'::jsonb)
  ON CONFLICT (key) DO UPDATE SET value = public.business_settings.value || '{"preorder_menus_per_day":4}'::jsonb;
  r := public.set_menu_schedule(d, '[{"product_id":"r256-p1"},{"product_id":"r256-p2"},{"product_id":"r256-p3"},{"product_id":"r256-p4"}]'::jsonb);
  r := public.publish_menu_schedule(d, true);
  ASSERT (r->>'ok')::boolean, 'Q2 publish-4 failed';
  r := public.set_menu_schedule(d, '[{"product_id":"r256-p1"},{"product_id":"r256-p2"},{"product_id":"r256-p3"},{"product_id":"r256-p4"},{"product_id":"r256-p5"}]'::jsonb);
  BEGIN
    r := public.publish_menu_schedule(d, true);
    RAISE EXCEPTION 'Q2 expected ERR_MENU_COUNT_INVALID';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM LIKE '%(max 4 per day)%', 'Q2 got: ' || SQLERRM;
  END;

  -- Q5: one invalid among 4 (within ceiling) -> ERR_PRODUCT_INVALID
  UPDATE public.products SET is_available = false WHERE id = 'r256-p4';
  r := public.set_menu_schedule(d, '[{"product_id":"r256-p1"},{"product_id":"r256-p2"},{"product_id":"r256-p3"},{"product_id":"r256-p4"}]'::jsonb);
  BEGIN
    r := public.publish_menu_schedule(d, true);
    RAISE EXCEPTION 'Q5 expected ERR_PRODUCT_INVALID';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM LIKE '%ERR_PRODUCT_INVALID%', 'Q5 got: ' || SQLERRM;
  END;
  UPDATE public.products SET is_available = true WHERE id = 'r256-p4';

  -- Q3: key = 99 -> clamp 7. Publish 8 -> ERR_MENU_COUNT_INVALID (max 7 per day)
  UPDATE public.business_settings SET value = value || '{"preorder_menus_per_day":99}'::jsonb WHERE key = 'order_policy';
  r := public.set_menu_schedule(d, '[{"product_id":"r256-p1"},{"product_id":"r256-p2"},{"product_id":"r256-p3"},{"product_id":"r256-p4"},{"product_id":"r256-p5"},{"product_id":"r256-p6"},{"product_id":"r256-p7"},{"product_id":"r256-p8"}]'::jsonb);
  BEGIN
    r := public.publish_menu_schedule(d, true);
    RAISE EXCEPTION 'Q3 expected ERR_MENU_COUNT_INVALID';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM LIKE '%(max 7 per day)%', 'Q3 got: ' || SQLERRM;
  END;

  -- Q4: key = 0 -> clamp 1. Publish 2 -> ERR_MENU_COUNT_INVALID (max 1 per day)
  UPDATE public.business_settings SET value = value || '{"preorder_menus_per_day":0}'::jsonb WHERE key = 'order_policy';
  r := public.set_menu_schedule(d, '[{"product_id":"r256-p1"},{"product_id":"r256-p2"}]'::jsonb);
  BEGIN
    r := public.publish_menu_schedule(d, true);
    RAISE EXCEPTION 'Q4 expected ERR_MENU_COUNT_INVALID';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM LIKE '%(max 1 per day)%', 'Q4 got: ' || SQLERRM;
  END;

  -- Q6: forced-published over-ceiling date can always be unpublished
  UPDATE public.menu_schedule SET is_published = true WHERE scheduled_date = d;
  r := public.publish_menu_schedule(d, false);
  ASSERT (r->>'ok')::boolean, 'Q6 unpublish failed';

  -- Q7: non-admin -> ERR_FORBIDDEN
  PERFORM set_config('request.jwt.claims', '{"sub":"aa560000-0000-4000-8000-000000000002","role":"authenticated"}', false);
  BEGIN
    r := public.publish_menu_schedule(d, true);
    RAISE EXCEPTION 'Q7 expected ERR_FORBIDDEN';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM LIKE '%ERR_FORBIDDEN%', 'Q7 got: ' || SQLERRM;
  END;
END $$;

ROLLBACK;
