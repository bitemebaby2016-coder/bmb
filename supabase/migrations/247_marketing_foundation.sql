-- ============================================
-- Bite Me Baby — Migration 247: Marketing Foundation
-- Owner-approved roadmap: AI Marketing Manager WP1
-- Additive only. Idempotent. Tenant/brand scoped.
-- ============================================

BEGIN;

-- 1) Content pillars (admin-editable, no hardcode in UI)
CREATE TABLE IF NOT EXISTS public.marketing_content_pillars (
  id            TEXT PRIMARY KEY,
  tenant_id     TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  brand_id      TEXT,
  key           TEXT NOT NULL,
  name_th       TEXT NOT NULL,
  target_pct    NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (target_pct >= 0 AND target_pct <= 100),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by    UUID,
  updated_by    UUID
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_marketing_content_pillars_scope_key
  ON public.marketing_content_pillars (tenant_id, COALESCE(brand_id, ''), key);
CREATE INDEX IF NOT EXISTS ix_marketing_content_pillars_scope
  ON public.marketing_content_pillars (tenant_id, brand_id, is_active, sort_order);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_marketing_content_pillars_tenant_id'
  ) THEN
    ALTER TABLE public.marketing_content_pillars
      ADD CONSTRAINT uq_marketing_content_pillars_tenant_id UNIQUE (tenant_id, id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_marketing_content_pillars_brand_in_tenant'
  ) THEN
    ALTER TABLE public.marketing_content_pillars
      ADD CONSTRAINT fk_marketing_content_pillars_brand_in_tenant
      FOREIGN KEY (tenant_id, brand_id) REFERENCES public.brands (tenant_id, id);
  END IF;
END $$;

-- 2) Campaigns
CREATE TABLE IF NOT EXISTS public.marketing_campaigns (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  brand_id          TEXT,
  name              TEXT NOT NULL,
  objective         TEXT NOT NULL DEFAULT 'awareness',
  status            TEXT NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft', 'planned', 'active', 'paused', 'completed', 'cancelled')),
  start_date        DATE,
  end_date          DATE,
  budget_cap        NUMERIC(12,2) CHECK (budget_cap IS NULL OR budget_cap >= 0),
  owner_approval_id TEXT,
  created_by        UUID,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by        UUID,
  CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS ix_marketing_campaigns_scope
  ON public.marketing_campaigns (tenant_id, brand_id, status, start_date, end_date);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_marketing_campaigns_tenant_id'
  ) THEN
    ALTER TABLE public.marketing_campaigns
      ADD CONSTRAINT uq_marketing_campaigns_tenant_id UNIQUE (tenant_id, id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_marketing_campaigns_brand_in_tenant'
  ) THEN
    ALTER TABLE public.marketing_campaigns
      ADD CONSTRAINT fk_marketing_campaigns_brand_in_tenant
      FOREIGN KEY (tenant_id, brand_id) REFERENCES public.brands (tenant_id, id);
  END IF;
END $$;

-- 3) Campaign ↔ pillar targets
CREATE TABLE IF NOT EXISTS public.marketing_campaign_pillars (
  campaign_id   TEXT NOT NULL REFERENCES public.marketing_campaigns(id) ON DELETE CASCADE,
  pillar_id     TEXT NOT NULL REFERENCES public.marketing_content_pillars(id) ON DELETE CASCADE,
  target_pct    NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (target_pct >= 0 AND target_pct <= 100),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (campaign_id, pillar_id)
);

CREATE INDEX IF NOT EXISTS ix_marketing_campaign_pillars_pillar
  ON public.marketing_campaign_pillars (pillar_id);

-- 4) RLS
ALTER TABLE public.marketing_content_pillars ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_campaign_pillars ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketing_content_pillars_tenant_write ON public.marketing_content_pillars;
CREATE POLICY marketing_content_pillars_tenant_write ON public.marketing_content_pillars
  FOR ALL TO authenticated
  USING (tenant_id IS NOT NULL AND public.is_tenant_admin_of(tenant_id))
  WITH CHECK (tenant_id IS NOT NULL AND public.is_tenant_admin_of(tenant_id));

DROP POLICY IF EXISTS marketing_campaigns_tenant_write ON public.marketing_campaigns;
CREATE POLICY marketing_campaigns_tenant_write ON public.marketing_campaigns
  FOR ALL TO authenticated
  USING (tenant_id IS NOT NULL AND public.is_tenant_admin_of(tenant_id))
  WITH CHECK (tenant_id IS NOT NULL AND public.is_tenant_admin_of(tenant_id));

DROP POLICY IF EXISTS marketing_campaign_pillars_tenant_write ON public.marketing_campaign_pillars;
CREATE POLICY marketing_campaign_pillars_tenant_write ON public.marketing_campaign_pillars
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.marketing_campaigns c
      WHERE c.id = campaign_id AND public.is_tenant_admin_of(c.tenant_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.marketing_campaigns c
      WHERE c.id = campaign_id AND public.is_tenant_admin_of(c.tenant_id)
    )
  );

REVOKE ALL ON public.marketing_content_pillars FROM anon;
REVOKE ALL ON public.marketing_campaigns FROM anon;
REVOKE ALL ON public.marketing_campaign_pillars FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.marketing_content_pillars TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.marketing_campaigns TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.marketing_campaign_pillars TO authenticated;

-- 5) Seed 7 default pillars for every existing tenant (admin can edit/disable/add)
INSERT INTO public.marketing_content_pillars
  (id, tenant_id, brand_id, key, name_th, target_pct, is_active, sort_order)
SELECT
  'pillar-' || t.id || '-' || v.key,
  t.id,
  NULL,
  v.key,
  v.name_th,
  v.target_pct,
  TRUE,
  v.sort_order
FROM public.tenants t
CROSS JOIN (VALUES
  ('food_desire', 'Food Desire', 25.00, 1),
  ('behind_kitchen', 'Behind the Kitchen', 15.00, 2),
  ('entertainment', 'Entertainment', 20.00, 3),
  ('social_proof', 'Social Proof', 10.00, 4),
  ('product_story', 'Product Story', 10.00, 5),
  ('promotion', 'Promotion', 10.00, 6),
  ('brand_story', 'Brand Story', 10.00, 7)
) AS v(key, name_th, target_pct, sort_order)
ON CONFLICT DO NOTHING;

COMMIT;

-- ROLLBACK reference (manual):
-- DROP TABLE IF EXISTS public.marketing_campaign_pillars;
-- DROP TABLE IF EXISTS public.marketing_campaigns;
-- DROP TABLE IF EXISTS public.marketing_content_pillars;