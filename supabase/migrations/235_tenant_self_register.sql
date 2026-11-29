-- ============================================
-- Bite Me Baby — Migration 235: Multi-Tenant Self Registration
-- Date: 2026-11-29 · Baseline: m234 deployed (ledger 234/234)
-- Scope: Add tenant_self_register() RPC — allow an authenticated user to open
--        their OWN store (tenant + default brand) in one atomic call, then
--        become the admin of that tenant. Non-destructive / additive only.
-- Purpose: Enable self-service multi-tenant signup (Owner 2026-11-29: "เปิด").
-- Design:
--   * SECURITY DEFINER — all writes (tenants/brands/profiles) bypass RLS by
--     running as the function owner; the frontend NEVER writes these directly
--     (invariant from adminTenantApi.ts header + m079).
--   * slug normalized + uniqueness enforced (same rule as tenant_create_admin).
--   * Creates tenant (`tenant-<slug>`) + a default brand row (id generated).
--   * Reassigns the CALLER's profile to the new tenant with role='admin'
--     (admin-capable in frontend isAdminCapableRole + RLS is_tenant_admin),
--     but ONLY when the caller is NOT the platform owner (is_platform=false) —
--     the platform owner keeps cross-tenant authority and is never demoted.
--   * is_platform is NEVER changed by this RPC.
-- NOTE: is_platform=true for the platform owner is already set by m066
--       (profile id=dddf4b57-...). No data backfill here.
-- ============================================

BEGIN;

CREATE OR REPLACE FUNCTION public.tenant_self_register(
  p_name TEXT,
  p_slug TEXT,
  p_color TEXT DEFAULT '#FF5E1E',
  p_logo_url TEXT DEFAULT ''
)
RETURNS TABLE (
  id TEXT, name TEXT, slug TEXT, status TEXT,
  created_at TIMESTAMPTZ, brand_id TEXT
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid UUID;
  v_is_platform BOOLEAN;
  v_norm_slug TEXT;
  v_count INT;
  v_tenant_id TEXT;
  v_brand_id TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN RAISE EXCEPTION 'UNAUTHENTICATED'; END IF;

  SELECT COALESCE(is_platform, false) INTO v_is_platform
    FROM public.profiles WHERE id = v_uid LIMIT 1;

  IF TRIM(COALESCE(p_name, '')) = '' OR TRIM(COALESCE(p_slug, '')) = '' THEN
    RAISE EXCEPTION 'BAD_REQUEST: name and slug required.';
  END IF;

  v_norm_slug := LOWER(TRIM(p_slug));
  v_norm_slug := REGEXP_REPLACE(v_norm_slug, '[^a-z0-9]+', '-', 'g');
  v_norm_slug := REGEXP_REPLACE(v_norm_slug, '^-*|-*$', '');
  IF v_norm_slug = '' THEN
    RAISE EXCEPTION 'BAD_REQUEST: slug must contain alphanumeric characters.';
  END IF;

  SELECT count(*) INTO v_count FROM public.tenants WHERE slug = v_norm_slug;
  IF v_count > 0 THEN RAISE EXCEPTION 'CONFLICT: Slug already exists.'; END IF;

  v_tenant_id := 'tenant-' || v_norm_slug;
  v_brand_id := 'brand-' || replace(gen_random_uuid()::text, '-', '');

  INSERT INTO public.tenants (id, name, slug, status)
    VALUES (v_tenant_id, TRIM(p_name), v_norm_slug, 'active');

  INSERT INTO public.brands (id, tenant_id, name, slug, display_name, logo_url, color_scheme, status, is_default, is_published)
    VALUES (v_brand_id, v_tenant_id, TRIM(p_name), v_norm_slug, TRIM(p_name),
            COALESCE(p_logo_url, ''), COALESCE(p_color, '#FF5E1E'),
            'active', true, true);

  UPDATE public.tenants SET default_brand_id = v_brand_id, updated_at = NOW()
    WHERE id = v_tenant_id;

  -- Reassign caller to the new tenant as its admin — never demote the platform owner.
  IF NOT v_is_platform THEN
    UPDATE public.profiles
      SET tenant_id = v_tenant_id, role = 'admin', updated_at = NOW()
      WHERE id = v_uid;
  END IF;

  RETURN QUERY
    SELECT t.id, t.name, t.slug, t.status, t.created_at, v_brand_id
      FROM public.tenants t WHERE t.id = v_tenant_id;
END; $$;

REVOKE EXECUTE ON FUNCTION public.tenant_self_register(text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tenant_self_register(text,text,text,text) TO authenticated;

COMMENT ON FUNCTION public.tenant_self_register(text,text,text,text) IS
  'MULTI-TENANT SELF-REGISTER: authenticated user opens own tenant + default brand atomically and becomes its admin (platform owner excluded from reassignment). is_platform never changed.';

COMMIT;