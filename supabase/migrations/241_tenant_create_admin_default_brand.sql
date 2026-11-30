-- ============================================
-- Bite Me Baby — Migration 241: tenant_create_admin auto-creates default brand
-- Date: 2026-11-30 · Baseline: m240 (Owner applied) · ledger 240
-- Scope: CREATE OR REPLACE tenant_create_admin so every tenant created by a
--        platform admin also gets a DEFAULT BRAND (mirrors tenant_self_register),
--        and tenants.default_brand_id is set. Brand is created UNPUBLISHED
--        (is_published=false) so an admin publishes it when ready.
-- Reference for the brand: tenant name + slug + default theme (same defaults as
--        AdminBrands), logo empty (admin uploads later).
-- Fixes: a tenant created via AdminTenants previously had NO brand → storefront
--        brand resolution for that tenant failed.
-- NOTE: Do NOT edit m079/m239/m240 (already applied). Same signature.
-- ============================================

BEGIN;

CREATE OR REPLACE FUNCTION public.tenant_create_admin(p_name TEXT, p_slug TEXT)
RETURNS TABLE (id TEXT, name TEXT, slug TEXT, status TEXT, created_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE
  v_is_platform BOOLEAN;
  v_norm_slug TEXT;
  v_count INT;
  v_tenant_id TEXT;
  v_brand_id TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'UNAUTHENTICATED'; END IF;
  SELECT COALESCE(is_platform, false) INTO v_is_platform FROM public.profiles WHERE id = auth.uid() LIMIT 1;
  IF NOT v_is_platform THEN RAISE EXCEPTION 'FORBIDDEN: Only platform admins can create tenants.'; END IF;
  IF TRIM(p_name) = '' OR TRIM(p_slug) = '' THEN RAISE EXCEPTION 'BAD_REQUEST: name and slug required.'; END IF;
  v_norm_slug := LOWER(TRIM(p_slug));
  v_norm_slug := REGEXP_REPLACE(v_norm_slug, '[^a-z0-9]+', '-', 'g');
  v_norm_slug := REGEXP_REPLACE(v_norm_slug, '^-*|-*$', '');
  IF v_norm_slug = '' THEN RAISE EXCEPTION 'BAD_REQUEST: slug must contain alphanumeric characters.'; END IF;
  SELECT count(*) INTO v_count FROM public.tenants WHERE slug = v_norm_slug;
  IF v_count > 0 THEN RAISE EXCEPTION 'CONFLICT: Slug already exists.'; END IF;

  v_tenant_id := 'tenant-' || v_norm_slug;
  v_brand_id  := 'brand-' || replace(gen_random_uuid()::text, '-', '');

  RETURN QUERY INSERT INTO public.tenants (id, name, slug, status)
    VALUES (v_tenant_id, TRIM(p_name), v_norm_slug, 'active')
    RETURNING id, name, slug, status, created_at;

  -- Default brand for the new tenant (unpublished until an admin publishes it).
  INSERT INTO public.brands (id, tenant_id, name, slug, display_name, logo_url, color_scheme, status, is_default, is_published)
    VALUES (v_brand_id, v_tenant_id, TRIM(p_name), v_norm_slug, TRIM(p_name),
            '', '#FF5E1E', 'active', true, false);

  UPDATE public.tenants SET default_brand_id = v_brand_id, updated_at = NOW()
    WHERE id = v_tenant_id;
END; $$;

REVOKE EXECUTE ON FUNCTION public.tenant_create_admin(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tenant_create_admin(text,text) TO authenticated;

COMMENT ON FUNCTION public.tenant_create_admin(text,text) IS
  'Create tenant (platform admin only) — m241: also creates a default (unpublished) brand + sets default_brand_id. RETURN QUERY + #variable_conflict use_column (m240).';

COMMIT;