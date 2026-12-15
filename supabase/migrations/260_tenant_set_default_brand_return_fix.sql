-- ============================================
-- Bite Me Baby — Migration 260: tenant_set_default_brand RETURN column fix
-- Date: 2026-12-15 · Baseline: m259 APPLIED production 2026-12-15 (ledger repaired same day)
-- m259 qualified the RETURN QUERY as t.tenant_id, but tenants' PK column
-- is `id` — the m080 original silently returned the OUT variable (NULL)
-- instead. This migration is identical to m259 except the RETURN QUERY
-- selects t.id AS tenant_id. Body shown in full so replay 259→260 and a
-- fresh install both land on exactly this definition.
-- Discovered by running e2e/contracts_258_brand_pwa_icons.sql against
-- production (BEGIN...ROLLBACK, zero persisted data): the m258 RPC body
-- (inherited from m080) fails at runtime with SQLSTATE 42702 —
--   column reference "tenant_id" is ambiguous
-- because RETURNS TABLE(tenant_id, ...) declares OUT variables that clash
-- with unqualified column references (`COALESCE(tenant_id, ...)` over
-- profiles, `WHERE tenant_id = ...` over brands). m080 shipped the same
-- latent bug but nothing ever called the RPC (no callers in src), so it
-- never fired until R209's AdminBrands started calling it.
-- Fix: `#variable_conflict use_column` (columns win; every variable in
-- this body is v_/p_-prefixed so nothing needs the OUT names) PLUS fully
-- alias-qualified column references in every statement. No signature,
-- grant, or semantics change vs m258.
-- ============================================

BEGIN;

CREATE OR REPLACE FUNCTION public.tenant_set_default_brand(p_tenant_id TEXT, p_brand_id TEXT)
RETURNS TABLE (tenant_id TEXT, default_brand_id TEXT, updated_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE v_role TEXT; v_is_platform BOOLEAN; v_user_tenant TEXT; v_brand_tenant TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'UNAUTHENTICATED'; END IF;

  -- Fetch role & tenant from profiles safely (no ambiguous aliases)
  SELECT p.role, COALESCE(p.tenant_id, 'tenant-bmb-001') INTO v_role, v_user_tenant
    FROM public.profiles p WHERE p.id = auth.uid() LIMIT 1;
  IF v_role IS NULL THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;

  -- Check platform admin flag
  SELECT COALESCE(pf.is_platform, false) INTO v_is_platform
    FROM public.profiles pf WHERE pf.id = auth.uid() LIMIT 1;

  -- Verify tenant exists
  IF NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = p_tenant_id) THEN
    RAISE EXCEPTION 'NOT_FOUND: Tenant does not exist.';
  END IF;

  -- Verify brand exists and belongs to this tenant
  SELECT b.tenant_id INTO v_brand_tenant
    FROM public.brands b
    WHERE b.id = p_brand_id AND b.tenant_id = p_tenant_id
    LIMIT 1;
  IF v_brand_tenant IS NULL THEN
    RAISE EXCEPTION 'CONFLICT: Brand does not belong to this tenant.';
  END IF;

  -- Verify brand is active (is_published relaxed in m258 — see 258 header)
  IF NOT EXISTS (
    SELECT 1 FROM public.brands b2
    WHERE b2.id = p_brand_id AND b2.status = 'active'
  ) THEN
    RAISE EXCEPTION 'BAD_REQUEST: Default brand must be active.';
  END IF;

  -- Authorization: platform admin or own tenant
  IF NOT v_is_platform AND v_user_tenant != p_tenant_id THEN
    RAISE EXCEPTION 'FORBIDDEN: Can only set default brand of own tenant.';
  END IF;

  -- Flip both authorities in this transaction (unset first: partial unique index)
  UPDATE public.brands ob SET is_default = false, updated_at = NOW()
    WHERE ob.tenant_id = p_tenant_id AND ob.is_default AND ob.id <> p_brand_id;
  UPDATE public.brands nb SET is_default = true, updated_at = NOW()
    WHERE nb.id = p_brand_id;

  -- Update tenant's default_brand_id pointer
  UPDATE public.tenants tt SET default_brand_id = p_brand_id, updated_at = NOW() WHERE tt.id = p_tenant_id;

  -- Return updated row
  RETURN QUERY SELECT t.id AS tenant_id, t.default_brand_id, t.updated_at FROM public.tenants t WHERE t.id = p_tenant_id;
END; $$;
REVOKE EXECUTE ON FUNCTION public.tenant_set_default_brand(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tenant_set_default_brand(text,text) TO authenticated;

COMMENT ON FUNCTION public.tenant_set_default_brand(text,text) IS
  'Set tenant default brand — m258: flips brands.is_default (one per tenant, partial unique index) AND tenants.default_brand_id atomically; brand must be active (published no longer required). m259: #variable_conflict use_column + qualified columns (42702 ambiguity fix). m260: RETURN QUERY selects t.id AS tenant_id (tenants PK is id).';

COMMIT;
