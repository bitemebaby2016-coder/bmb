-- ============================================
-- Bite Me Baby — Migration 252: WP4 video jobs reference/overlay columns
-- Additive, idempotent, backward compatible.
-- Adds optional columns used by the WP4 Admin Marketing video promo flow:
--   reference_image_urls · background_video_url · overlay · mode
-- Legacy rows keep working (all new columns are nullable / defaulted).
-- Does NOT touch WP3 (utm/events) or WP5 (ad drafts) tables.
-- ============================================

BEGIN;

ALTER TABLE public.marketing_video_jobs
  ADD COLUMN IF NOT EXISTS mode TEXT NOT NULL DEFAULT 'model';

ALTER TABLE public.marketing_video_jobs
  ADD COLUMN IF NOT EXISTS reference_image_urls JSONB;

ALTER TABLE public.marketing_video_jobs
  ADD COLUMN IF NOT EXISTS background_video_url TEXT;

ALTER TABLE public.marketing_video_jobs
  ADD COLUMN IF NOT EXISTS overlay JSONB;

-- Constrain mode to the two supported values (safe for existing 'model' default).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'marketing_video_jobs_mode_check'
  ) THEN
    ALTER TABLE public.marketing_video_jobs
      ADD CONSTRAINT marketing_video_jobs_mode_check
      CHECK (mode IN ('model', 'overlay'));
  END IF;
END $$;

COMMENT ON COLUMN public.marketing_video_jobs.mode IS 'WP4: model = OpenRouter video model chain; overlay = local 9:16 composition (safe fallback)';
COMMENT ON COLUMN public.marketing_video_jobs.reference_image_urls IS 'WP4: array of menu image URLs used as reference/overlay';
COMMENT ON COLUMN public.marketing_video_jobs.background_video_url IS 'WP4: uploaded background/example video URL';
COMMENT ON COLUMN public.marketing_video_jobs.overlay IS 'WP4: composed OverlaySpec JSON (aspect/brand/menuFrames)';

COMMIT;

-- ROLLBACK reference (manual):
-- ALTER TABLE public.marketing_video_jobs DROP CONSTRAINT IF EXISTS marketing_video_jobs_mode_check;
-- ALTER TABLE public.marketing_video_jobs DROP COLUMN IF EXISTS mode, DROP COLUMN IF EXISTS reference_image_urls, DROP COLUMN IF EXISTS background_video_url, DROP COLUMN IF EXISTS overlay;