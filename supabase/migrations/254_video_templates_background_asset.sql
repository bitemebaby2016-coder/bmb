-- ============================================
-- Bite Me Baby — Migration 254: WP4 separate background asset
-- Decouples the composition BACKGROUND (image OR video) from the
-- reference/sample video (source_video_url, used for ffprobe scene detect).
-- Additive, idempotent, backward compatible. Does NOT touch WP3/WP5 or 252.
-- ============================================

BEGIN;

ALTER TABLE public.video_templates
  ADD COLUMN IF NOT EXISTS background_url TEXT;

ALTER TABLE public.video_templates
  ADD COLUMN IF NOT EXISTS background_type TEXT NOT NULL DEFAULT 'video';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'video_templates_background_type_check'
  ) THEN
    ALTER TABLE public.video_templates
      ADD CONSTRAINT video_templates_background_type_check
      CHECK (background_type IN ('video', 'image'));
  END IF;
END $$;

COMMENT ON COLUMN public.video_templates.background_url IS
  'WP4: separate background asset (image or video) used for composition; NULL = fall back to source_video_url';
COMMENT ON COLUMN public.video_templates.background_type IS
  'WP4: background media type (video|image)';

COMMIT;

-- ROLLBACK reference (manual):
-- ALTER TABLE public.video_templates DROP CONSTRAINT IF EXISTS video_templates_background_type_check;
-- ALTER TABLE public.video_templates DROP COLUMN IF EXISTS background_type;
-- ALTER TABLE public.video_templates DROP COLUMN IF EXISTS background_url;