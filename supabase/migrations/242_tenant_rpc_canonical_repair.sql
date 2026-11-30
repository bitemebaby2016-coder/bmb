-- ============================================
-- Bite Me Baby — Migration 242: Tenant RPC canonical repair
-- Date: 2026-11-30 · Baseline: m241 (Owner applied) · ledger 241
-- Scope: Recreate the 4 tenant admin RPCs so they are canonical, owner=postgres
--        (bypass RLS like tenant_create_admin), and recognise owner/is_platform:
--          - tenant_list_admin / tenant_get_admin : broaden role check
--          - tenant_update_admin / tenant_set_status : fix ambiguous `id`
--            (#variable_conflict use_column) + broaden role check
-- Why: production list returns 0 rows silently while create works; all funcs are
--      SECURITY DEFINER owner=postgres and tenants RLS is NOT forced, so the
--      canonical body MUST return rows. Recreating guarantees the correct body +
--      owner. Do NOT edit 079/235/239/240/241 (already applied).
-- NOTE: #variable_conflict use_column resolves unqualified `id` (OUT var vs column).
-- ============================================

BEGIN;

-- ---- tenant_list_admin (canonical, owner postgres, role broaden) ----
CREATE OR REPLACE FUNCTION public.tenant_list_admin()
RETURNS TABLE (id TEXT, name TEXT, slug TEXT, status TEXT, created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE v_role TEXT; v_is_platform BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'UNAUTHENTICATED'; END IF;
  SELECT role, COALESCE(is_platform, false) INTO v_role, v_is_platform
    FROM public.profiles WHERE id = auth.uid() LIMIT 1;
  IF NOT v_is_platform AND v_role NOT IN ('admin','tenant_admin','owner') THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  RETURN QUERY SELECT t.id, t.name, t.slug, t.status, t.created_at, t.updated_at
    FROM public.tenants t ORDER BY t.name;
END; $$;
ALTER FUNCTION public.tenant_list_admin() OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION public.tenant_list_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tenant_list_admin() TO authenticated;

-- ---- tenant_get_admin (canonical, role broaden) ----
CREATE OR REPLACE FUNCTION public.tenant_get_admin(p_tenant_id TEXT)
RETURNS TABLE (id TEXT, name TEXT, slug TEXT, status TEXT, created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE v_role TEXT; v_is_platform BOOLEAN; v_user_tenant TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'UNAUTHENTICATED'; END IF;
  SELECT role, COALESCE(tenant_id, 'tenant-bmb-001'), COALESCE(is_platform, false)
    INTO v_role, v_user_tenant, v_is_platform
    FROM public.profiles WHERE id = auth.uid() LIMIT 1;
  IF v_role IS NULL THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF NOT v_is_platform AND v_role NOT IN ('admin','tenant_admin','owner') AND v_user_tenant != p_tenant_id THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  RETURN QUERY SELECT t.id, t.name, t.slug, t.status, t.created_at, t.updated_at
    FROM public.tenants t WHERE t.id = p_tenant_id ORDER BY t.name;
END; $$;
ALTER FUNCTION public.tenant_get_admin(text) OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION public.tenant_get_admin(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tenant_get_admin(text) TO authenticated;

-- ---- tenant_update_admin (fix ambiguous id + role broaden) ----
CREATE OR REPLACE FUNCTION public.tenant_update_admin(p_tenant_id TEXT, p_name TEXT, p_slug TEXT, p_status TEXT)
RETURNS TABLE (id TEXT, name TEXT, slug TEXT, status TEXT, updated_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE v_role TEXT; v_is_platform BOOLEAN; v_user_tenant TEXT; v_norm_slug TEXT; v_exists INT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'UNAUTHENTICATED'; END IF;
  SELECT role, COALESCE(tenant_id, 'tenant-bmb-001'), COALESCE(is_platform, false)
    INTO v_role, v_user_tenant, v_is_platform
    FROM public.profiles WHERE id = auth.uid() LIMIT 1;
  IF v_role IS NULL THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF NOT v_is_platform AND v_role NOT IN ('admin','tenant_admin','owner') AND v_user_tenant != p_tenant_id THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  IF p_slug IS NOT NULL AND TRIM(p_slug) != '' THEN
    v_norm_slug := LOWER(TRIM(p_slug));
    v_norm_slug := REGEXP_REPLACE(v_norm_slug, '[^a-z0-9]+', '-', 'g');
    v_norm_slug := REGEXP_REPLACE(v_norm_slug, '^-*|-*$', '');
    IF v_norm_slug = '' THEN RAISE EXCEPTION 'BAD_REQUEST: slug must contain alphanumeric characters.'; END IF;
    SELECT count(*) INTO v_exists FROM public.tenants WHERE slug = v_norm_slug AND id != p_tenant_id;
    IF v_exists > 0 THEN RAISE EXCEPTION 'CONFLICT: Slug already in use.'; END IF;
  END IF;

  UPDATE public.tenants SET
    name = COALESCE(NULLIF(p_name, ''), name),
    slug = COALESCE(v_norm_slug, slug),
    status = COALESCE(NULLIF(p_status, ''), status),
    updated_at = NOW()
  WHERE id = p_tenant_id;

  RETURN QUERY SELECT id, name, slug, status, updated_at FROM public.tenants WHERE id = p_tenant_id;
END; $$;
ALTER FUNCTION public.tenant_update_admin(text,text,text,text) OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION public.tenant_update_admin(text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tenant_update_admin(text,text,text,text) TO authenticated;

-- ---- tenant_set_status (fix ambiguous id + role broaden) ----
CREATE OR REPLACE FUNCTION public.tenant_set_status(p_tenant_id TEXT, p_status TEXT)
RETURNS TABLE (id TEXT, status TEXT, updated_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE v_role TEXT; v_is_platform BOOLEAN; v_user_tenant TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'UNAUTHENTICATED'; END IF;
  SELECT role, COALESCE(tenant_id, 'tenant-bmb-001'), COALESCE(is_platform, false)
    INTO v_role, v_user_tenant, v_is_platform
    FROM public.profiles WHERE id = auth.uid() LIMIT 1;
  IF v_role IS NULL THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF p_status NOT IN ('active','inactive','suspended') THEN RAISE EXCEPTION 'BAD_REQUEST: Invalid status.'; END IF;
  IF NOT v_is_platform AND v_role NOT IN ('admin','tenant_admin','owner') AND v_user_tenant != p_tenant_id THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  UPDATE public.tenants SET status = p_status, updated_at = NOW() WHERE id = p_tenant_id;
  RETURN QUERY SELECT id, status, updated_at FROM public.tenants WHERE id = p_tenant_id;
END; $$;
ALTER FUNCTION public.tenant_set_status(text,text) OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION public.tenant_set_status(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tenant_set_status(text,text) TO authenticated;

COMMENT ON FUNCTION public.tenant_list_admin() IS
  'List all tenants (platform/owner/admin) — m242 canonical: owner=postgres, role broaden, #variable_conflict use_column.';
COMMENT ON FUNCTION public.tenant_update_admin(text,text,text,text) IS
  'Update tenant — m242 fix: #variable_conflict use_column (ambiguous id) + role broaden.';
COMMENT ON FUNCTION public.tenant_set_status(text,text) IS
  'Set tenant status — m242 fix: #variable_conflict use_column (ambiguous id) + role broaden.';

COMMIT;