-- ============================================
-- Bite Me Baby — Migration 258: Brand PWA icon set + single-default authority
-- Date: 2026-12-15 · Baseline: m257 (ledger 257/257 verified 2026-12-15, no drift)
-- Scope (PWA logo/install-banner plan .kilo/plans/1797300326075-...):
--   1. brands += generated PWA icon URLs (192 any / 512 any / 512 maskable /
--      apple-touch 180). Nullable = not generated yet -> serving layer falls
--      back to the static build manifest. Generated files are uploaded by
--      AdminBrands (client canvas) at brand-logos/{tenant}/icons/{ts}-{size}.png
--      with unique names (never overwritten -> caches bust naturally).
--      Backfill for the current BMB default runs via
--      scripts/backfill-brand-pwa-icons.mjs AFTER this migration is applied.
--   2. Collapse duplicate brands.is_default per tenant (keep earliest
--      created_at, tie-break id) then enforce ONE default per tenant with a
--      partial unique index. Phase-0 evidence (2026-12-15): prod has exactly
--      one default (brand-bmb-main / tenant-bmb-001) so dedupe is a no-op
--      today; it exists to make the index creation safe forever.
--   3. CREATE OR REPLACE tenant_set_default_brand (m080, same signature):
--      now flips brands.is_default AND tenants.default_brand_id in the SAME
--      transaction (m080 only wrote the tenant pointer — split-brain with
--      the bootstrap/manifest readers of brands.is_default). Auth guards
--      unchanged (platform admin or own-tenant admin). One deliberate
--      relaxation: the brand must be status='active' but is_published is no
--      longer required — m241 auto-creates UNPUBLISHED default brands and
--      the old AdminBrands UI could already flag any brand is_default
--      directly, so this does not widen who can do what.
--   4. Backfill tenants.default_brand_id from brands.is_default where the
--      pointer is missing/stale (readers trust brands.is_default).
-- Impact: additive columns + index + replaced RPC body. No table drops,
-- no data deletes. Fresh-replay safe (IF NOT EXISTS / OR REPLACE).
-- ============================================

BEGIN;

-- -------------------------------------------------------
-- 1. Generated PWA icon URL columns
-- -------------------------------------------------------
ALTER TABLE public.brands ADD COLUMN IF NOT EXISTS logo_url_icon_192 TEXT;
ALTER TABLE public.brands ADD COLUMN IF NOT EXISTS logo_url_icon_512 TEXT;
ALTER TABLE public.brands ADD COLUMN IF NOT EXISTS logo_url_icon_512_maskable TEXT;
ALTER TABLE public.brands ADD COLUMN IF NOT EXISTS logo_apple_touch_180 TEXT;

COMMENT ON COLUMN public.brands.logo_url_icon_192 IS 'Generated 192x192 PNG (purpose any) from logo_url_icon — served by /manifest.webmanifest. m258.';
COMMENT ON COLUMN public.brands.logo_url_icon_512 IS 'Generated 512x512 PNG (purpose any) from logo_url_icon — served by /manifest.webmanifest. m258.';
COMMENT ON COLUMN public.brands.logo_url_icon_512_maskable IS 'Generated 512x512 maskable PNG (icon fitted to 80% safe zone on #FFF7ED) — served by /manifest.webmanifest. m258.';
COMMENT ON COLUMN public.brands.logo_apple_touch_180 IS 'Generated 180x180 PNG for iOS apple-touch-icon route. m258.';

-- -------------------------------------------------------
-- 2. Dedupe is_default per tenant (keep earliest), then partial unique index
-- -------------------------------------------------------
UPDATE public.brands b
SET is_default = false
WHERE b.is_default
  AND EXISTS (
    SELECT 1 FROM public.brands o
    WHERE o.is_default
      AND o.tenant_id IS NOT DISTINCT FROM b.tenant_id
      AND (o.created_at < b.created_at OR (o.created_at = b.created_at AND o.id < b.id))
  );

CREATE UNIQUE INDEX IF NOT EXISTS brands_one_default_per_tenant
  ON public.brands (tenant_id) WHERE is_default;

-- -------------------------------------------------------
-- 3. Repair tenants.default_brand_id pointer from brands.is_default
-- -------------------------------------------------------
UPDATE public.tenants t
SET default_brand_id = b.id, updated_at = NOW()
FROM public.brands b
WHERE b.is_default AND b.tenant_id = t.id
  AND (t.default_brand_id IS NULL OR t.default_brand_id <> b.id);

-- -------------------------------------------------------
-- 4. tenant_set_default_brand: flip BOTH authorities atomically (same sig as m080)
-- -------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tenant_set_default_brand(p_tenant_id TEXT, p_brand_id TEXT)
RETURNS TABLE (tenant_id TEXT, default_brand_id TEXT, updated_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_role TEXT; v_is_platform BOOLEAN; v_user_tenant TEXT; v_brand_tenant TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'UNAUTHENTICATED'; END IF;

  -- Fetch role & tenant from profiles safely (no ambiguous aliases)
  SELECT role, COALESCE(tenant_id, 'tenant-bmb-001') INTO v_role, v_user_tenant
    FROM public.profiles WHERE id = auth.uid() LIMIT 1;
  IF v_role IS NULL THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;

  -- Check platform admin flag
  SELECT COALESCE(is_platform, false) INTO v_is_platform
    FROM public.profiles WHERE id = auth.uid() LIMIT 1;

  -- Verify tenant exists
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = p_tenant_id) THEN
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

  -- Verify brand is active (is_published relaxed in m258 — see header)
  IF NOT EXISTS (
    SELECT 1 FROM public.brands
    WHERE id = p_brand_id AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'BAD_REQUEST: Default brand must be active.';
  END IF;

  -- Authorization: platform admin or own tenant
  IF NOT v_is_platform AND v_user_tenant != p_tenant_id THEN
    RAISE EXCEPTION 'FORBIDDEN: Can only set default brand of own tenant.';
  END IF;

  -- Flip both authorities in this transaction (unset first: partial unique index)
  UPDATE public.brands SET is_default = false, updated_at = NOW()
    WHERE tenant_id = p_tenant_id AND is_default AND id <> p_brand_id;
  UPDATE public.brands SET is_default = true, updated_at = NOW()
    WHERE id = p_brand_id;

  -- Update tenant's default_brand_id pointer
  UPDATE public.tenants SET default_brand_id = p_brand_id, updated_at = NOW() WHERE id = p_tenant_id;

  -- Return updated row
  RETURN QUERY SELECT tenant_id, default_brand_id, updated_at FROM public.tenants WHERE id = p_tenant_id;
END; $$;
REVOKE EXECUTE ON FUNCTION public.tenant_set_default_brand(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tenant_set_default_brand(text,text) TO authenticated;

COMMENT ON FUNCTION public.tenant_set_default_brand(text,text) IS
  'Set tenant default brand — m258: flips brands.is_default (one per tenant, partial unique index) AND tenants.default_brand_id atomically; brand must be active (published no longer required).';

COMMIT;
