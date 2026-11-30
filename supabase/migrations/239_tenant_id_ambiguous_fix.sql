-- ============================================
-- Bite Me Baby — Migration 239: Fix "column reference id is ambiguous"
-- Date: 2026-11-30 · Baseline: m238 (ledger 238/238, Owner applied)
-- Scope: CREATE OR REPLACE the two tenant-creation RPCs so an unqualified
--        `id` no longer collides with the RETURNS TABLE(id ...) OUT variable.
--        Non-destructive / additive only — logic is byte-for-byte the same
--        as m079 (tenant_create_admin) and m235 (tenant_self_register),
--        with a single PL/pgSQL directive `#variable_conflict use_column`
--        added at the top of each body.
-- Root cause (runtime error "column reference \"id\" is ambiguous"):
--   * tenant_self_register: `UPDATE public.tenants ... WHERE id = v_tenant_id`
--     — `id` matched both the table column and the OUT variable `id`.
--   * tenant_create_admin: `INSERT ... RETURNING id, name, slug, status, created_at`
--     — RETURNING `id` matched both the column and the OUT variable `id`.
-- Fix: `#variable_conflict use_column` tells PL/pgSQL to resolve any
--      ambiguous name as a COLUMN (never the OUT variable). All other
--      locals are v_-prefixed, so behaviour is unchanged.
-- NOTE: Do NOT edit m079 / m235 (already applied). This migration supersedes
--       their function bodies via CREATE OR REPLACE (same signatures).
-- ============================================

BEGIN;

-- ---- tenant_self_register (same signature as m235) ----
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
#variable_conflict use_column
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

-- ---- tenant_create_admin (same signature as m079) ----
CREATE OR REPLACE FUNCTION public.tenant_create_admin(p_name TEXT, p_slug TEXT)
RETURNS TABLE (id TEXT, name TEXT, slug TEXT, status TEXT, created_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE v_is_platform BOOLEAN; v_norm_slug TEXT; v_count INT;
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
  INSERT INTO public.tenants (id, name, slug, status)
    VALUES ('tenant-' || v_norm_slug, p_name, v_norm_slug, 'active')
    RETURNING id, name, slug, status, created_at;
END; $$;
REVOKE EXECUTE ON FUNCTION public.tenant_create_admin(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tenant_create_admin(text,text) TO authenticated;

COMMENT ON FUNCTION public.tenant_self_register(text,text,text,text) IS
  'MULTI-TENANT SELF-REGISTER (m239 fix: #variable_conflict use_column resolves ambiguous id). authenticated user opens own tenant + default brand atomically and becomes its admin (platform owner excluded from reassignment). is_platform never changed.';
COMMENT ON FUNCTION public.tenant_create_admin(text,text) IS
  'Create tenant (platform admin only) — m239 fix: #variable_conflict use_column resolves ambiguous id in RETURNING.';

COMMIT;