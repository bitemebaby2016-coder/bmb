-- ============================================
-- Bite Me Baby — Migration 240: Fix "query has no destination for result data"
-- Date: 2026-11-30 · Baseline: m239 (Owner applied) · ledger 239
-- Scope: CREATE OR REPLACE tenant_create_admin so the final INSERT ... RETURNING
--        is consumed by RETURN QUERY (a bare INSERT ... RETURNING in PL/pgSQL
--        raises "query has no destination for result data").
-- Root cause: m079/m239 tenant_create_admin ended with
--        `INSERT INTO public.tenants (...) VALUES (...) RETURNING id, name, slug, status, created_at;`
--        In a RETURNS TABLE function the RETURNING rows must go through
--        RETURN QUERY (or INTO). The ambiguous-id fix (239) unmasked this.
-- Fix: wrap as `RETURN QUERY INSERT ... RETURNING ...` — same signature,
--      same columns, same #variable_conflict use_column (id stays a column).
-- NOTE: Do NOT edit m079/m239 (already applied). This supersedes the body.
-- ============================================

BEGIN;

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
  RETURN QUERY INSERT INTO public.tenants (id, name, slug, status)
    VALUES ('tenant-' || v_norm_slug, p_name, v_norm_slug, 'active')
    RETURNING id, name, slug, status, created_at;
END; $$;

REVOKE EXECUTE ON FUNCTION public.tenant_create_admin(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tenant_create_admin(text,text) TO authenticated;

COMMENT ON FUNCTION public.tenant_create_admin(text,text) IS
  'Create tenant (platform admin only) — m240 fix: RETURN QUERY INSERT ... RETURNING (no destination error) + #variable_conflict use_column (ambiguous id).';

COMMIT;