-- ============================================
-- Bite Me Baby — SQL Contract: Brand PWA icons + single-default authority (258)
-- ONE transaction, ROLLBACKs at the end — zero persisted data.
-- Proves (run only on non-production DB):
--   Q1  generated icon columns exist (logo_url_icon_192/_512/_512_maskable, logo_apple_touch_180)
--   Q2  partial unique index: second is_default in same tenant -> unique_violation
--   Q3  tenant_set_default_brand flips brands.is_default AND tenants.default_brand_id atomically
--   Q4  unpublished-but-active brand can be default (m258 relaxation; m241 parity)
--   Q5  brand belonging to another tenant -> CONFLICT
--   Q6  non-admin of other tenant -> FORBIDDEN
--   Q7  unauthenticated -> UNAUTHENTICATED
-- Marker: prosrc contains 'is_default = true' (migration 258 probe).
-- ============================================

BEGIN;
RESET ROLE;

INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, aud, role)
VALUES
  ('aa580000-0000-4000-8000-000000000001', 'r258-admin@bmb.test', 'x', now(), now(), now(), '{}', '{}', 'authenticated', 'authenticated'),
  ('aa580000-0000-4000-8000-000000000002', 'r258-cust@bmb.test', 'x', now(), now(), now(), '{}', '{}', 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.tenants (id, name, slug, status)
VALUES
  ('tenant-r258-test', 'R258 Test', 'r258-test', 'active'),
  ('tenant-other-258', 'R258 Other Tenant', 'r258-other-tenant', 'active'),
  ('tenant-other-258x', 'R258 Other X', 'r258-other-x', 'active')
ON CONFLICT (id) DO NOTHING;

UPDATE public.profiles
SET role = 'admin', tenant_id = 'tenant-r258-test', is_platform = false
WHERE id = 'aa580000-0000-4000-8000-000000000001';
UPDATE public.profiles
SET role = 'customer', tenant_id = 'tenant-other-258', is_platform = false
WHERE id = 'aa580000-0000-4000-8000-000000000002';

INSERT INTO public.brands (id, tenant_id, name, slug, display_name, logo_url, color_scheme, status, is_default, is_published)
VALUES
  ('brand-r258-a', 'tenant-r258-test', 'R258 A', 'r258-a', 'R258 A', '', '#FF5E1E', 'active', true, true),
  ('brand-r258-b', 'tenant-r258-test', 'R258 B', 'r258-b', 'R258 B', '', '#FF5E1E', 'active', false, true),
  ('brand-r258-c', 'tenant-r258-test', 'R258 C', 'r258-c', 'R258 C', '', '#FF5E1E', 'active', false, false),
  ('brand-r258-other', 'tenant-other-258x', 'R258 Other', 'r258-other', 'R258 Other', '', '#FF5E1E', 'active', false, true);

DO $$ DECLARE r record;
BEGIN
  -- Q1: generated icon columns exist and accept values
  ASSERT (SELECT count(*) FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'brands'
            AND column_name IN ('logo_url_icon_192','logo_url_icon_512','logo_url_icon_512_maskable','logo_apple_touch_180')) = 4,
    'Q1 expected 4 generated icon columns';
  UPDATE public.brands SET logo_url_icon_192 = 'https://x/192.png', logo_url_icon_512 = 'https://x/512.png',
    logo_url_icon_512_maskable = 'https://x/512m.png', logo_apple_touch_180 = 'https://x/180.png'
    WHERE id = 'brand-r258-a';
  ASSERT (SELECT logo_url_icon_512_maskable FROM public.brands WHERE id = 'brand-r258-a') = 'https://x/512m.png',
    'Q1 generated column write failed';

  -- Marker: replaced RPC body flips brands.is_default
  ASSERT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                 WHERE n.nspname = 'public' AND p.proname = 'tenant_set_default_brand'
                   AND p.prosrc LIKE '%is_default = true%'),
    'MARKER missing: tenant_set_default_brand body lacks is_default flip (m258)';

  -- Q2: partial unique index blocks a second default in the same tenant
  BEGIN
    UPDATE public.brands SET is_default = true WHERE id = 'brand-r258-b';
    RAISE EXCEPTION 'Q2 expected unique_violation';
  EXCEPTION WHEN unique_violation THEN
    ASSERT SQLERRM LIKE '%brands_one_default_per_tenant%' OR SQLERRM LIKE '%duplicate key%', 'Q2 got: ' || SQLERRM;
  END;

  -- Q7: unauthenticated
  PERFORM set_config('request.jwt.claims', '{}', false);
  BEGIN
    PERFORM public.tenant_set_default_brand('tenant-r258-test', 'brand-r258-b');
    RAISE EXCEPTION 'Q7 expected UNAUTHENTICATED';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM LIKE '%UNAUTHENTICATED%', 'Q7 got: ' || SQLERRM;
  END;

  -- Admin of the tenant from here on
  PERFORM set_config('request.jwt.claims', '{"sub":"aa580000-0000-4000-8000-000000000001","role":"authenticated"}', false);

  -- Q5: brand of another tenant -> CONFLICT
  BEGIN
    PERFORM public.tenant_set_default_brand('tenant-r258-test', 'brand-r258-other');
    RAISE EXCEPTION 'Q5 expected CONFLICT';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM LIKE '%CONFLICT%', 'Q5 got: ' || SQLERRM;
  END;

  -- Q3: RPC flips both authorities atomically
  SELECT * INTO r FROM public.tenant_set_default_brand('tenant-r258-test', 'brand-r258-b');
  ASSERT r.default_brand_id = 'brand-r258-b', 'Q3 return pointer wrong: ' || COALESCE(r.default_brand_id, 'null');
  ASSERT (SELECT is_default FROM public.brands WHERE id = 'brand-r258-b'), 'Q3 B not default';
  ASSERT NOT (SELECT is_default FROM public.brands WHERE id = 'brand-r258-a'), 'Q3 A still default';
  ASSERT (SELECT default_brand_id FROM public.tenants WHERE id = 'tenant-r258-test') = 'brand-r258-b', 'Q3 tenant pointer wrong';

  -- Q4: unpublished-but-active brand allowed (m258 relaxation)
  PERFORM public.tenant_set_default_brand('tenant-r258-test', 'brand-r258-c');
  ASSERT (SELECT is_default FROM public.brands WHERE id = 'brand-r258-c'), 'Q4 C not default';
  ASSERT NOT (SELECT is_default FROM public.brands WHERE id = 'brand-r258-b'), 'Q4 B still default';

  -- Q6: admin of another tenant -> FORBIDDEN
  PERFORM set_config('request.jwt.claims', '{"sub":"aa580000-0000-4000-8000-000000000002","role":"authenticated"}', false);
  BEGIN
    PERFORM public.tenant_set_default_brand('tenant-r258-test', 'brand-r258-a');
    RAISE EXCEPTION 'Q6 expected FORBIDDEN';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM LIKE '%FORBIDDEN%', 'Q6 got: ' || SQLERRM;
  END;
END $$;

ROLLBACK;
