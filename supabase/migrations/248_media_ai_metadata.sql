-- ============================================
-- Bite Me Baby — Migration 248: Media AI metadata
-- Owner-approved roadmap: AI Marketing Manager WP1
-- Additive columns only. Existing rows remain valid (NULL/default).
-- ============================================

BEGIN;

ALTER TABLE public.media_assets
  ADD COLUMN IF NOT EXISTS content_pillar_id TEXT,
  ADD COLUMN IF NOT EXISTS asset_type TEXT
    CHECK (asset_type IS NULL OR asset_type IN ('food', 'video', 'review', 'brand', 'product', 'behind', 'promotion', 'other')),
  ADD COLUMN IF NOT EXISTS rights_status TEXT
    CHECK (rights_status IS NULL OR rights_status IN ('reference_only', 'licensed', 'original', 'ai_generated', 'unknown')),
  ADD COLUMN IF NOT EXISTS usage_status TEXT
    CHECK (usage_status IS NULL OR usage_status IN ('available', 'used', 'archived', 'blocked')),
  ADD COLUMN IF NOT EXISTS related_product_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS tags JSONB NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_media_assets_content_pillar_in_tenant'
  ) THEN
    ALTER TABLE public.media_assets
      ADD CONSTRAINT fk_media_assets_content_pillar_in_tenant
      FOREIGN KEY (tenant_id, content_pillar_id)
      REFERENCES public.marketing_content_pillars (tenant_id, id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS ix_media_assets_ai_selection
  ON public.media_assets (tenant_id, brand_id, content_pillar_id, asset_type, rights_status, usage_status);

COMMIT;

-- ROLLBACK reference (manual):
-- ALTER TABLE public.media_assets
--   DROP CONSTRAINT IF EXISTS fk_media_assets_content_pillar_in_tenant,
--   DROP COLUMN IF EXISTS tags,
--   DROP COLUMN IF EXISTS related_product_ids,
--   DROP COLUMN IF EXISTS usage_status,
--   DROP COLUMN IF EXISTS rights_status,
--   DROP COLUMN IF EXISTS asset_type,
--   DROP COLUMN IF EXISTS content_pillar_id;