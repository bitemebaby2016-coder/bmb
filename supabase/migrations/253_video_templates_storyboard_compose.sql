-- ============================================
-- Bite Me Baby — Migration 253: WP4 template-based video promo
-- (storyboard + ffmpeg composition data model)
-- Additive, idempotent, backward compatible. Tenant/brand scoped.
-- Does NOT touch WP3 (utm/events) or WP5 (ad drafts) tables,
-- and does NOT alter marketing_video_jobs (252) — new tables only.
--
-- Model:
--   video_templates        = uploaded reference video + extracted storyboard (source of truth)
--   video_storyboard_scenes = per-scene timing / text zone / image slot / audio config
--   video_compose_jobs     = one ffmpeg composition job per (template + ingredients)
-- ============================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.video_templates (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  brand_id          TEXT,
  name              TEXT NOT NULL,
  source_video_url  TEXT,
  duration          NUMERIC,
  aspect            TEXT NOT NULL DEFAULT '9:16',
  storyboard        JSONB NOT NULL DEFAULT '{}'::jsonb,
  status            TEXT NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft', 'published')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_video_templates_scope
  ON public.video_templates (tenant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_video_templates_brand
  ON public.video_templates (brand_id);

CREATE TABLE IF NOT EXISTS public.video_storyboard_scenes (
  id                TEXT PRIMARY KEY,
  template_id       TEXT NOT NULL REFERENCES public.video_templates(id) ON DELETE CASCADE,
  scene_index       INTEGER NOT NULL DEFAULT 0,
  start_time        NUMERIC NOT NULL DEFAULT 0,
  end_time          NUMERIC NOT NULL DEFAULT 0,
  text_zone         JSONB NOT NULL DEFAULT '{}'::jsonb,
  image_slot_type   TEXT,
  audio_config      JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_video_storyboard_scenes_template
  ON public.video_storyboard_scenes (template_id, scene_index);

CREATE TABLE IF NOT EXISTS public.video_compose_jobs (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  brand_id          TEXT,
  template_id       TEXT NOT NULL REFERENCES public.video_templates(id) ON DELETE CASCADE,
  status            TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'running', 'completed', 'failed')),
  input_assets      JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_url        TEXT,
  error             TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_video_compose_jobs_scope
  ON public.video_compose_jobs (tenant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_video_compose_jobs_template
  ON public.video_compose_jobs (template_id);

ALTER TABLE public.video_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_storyboard_scenes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_compose_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS video_templates_tenant_write ON public.video_templates;
CREATE POLICY video_templates_tenant_write ON public.video_templates
  FOR ALL TO authenticated
  USING (tenant_id IS NOT NULL AND public.is_tenant_admin_of(tenant_id))
  WITH CHECK (tenant_id IS NOT NULL AND public.is_tenant_admin_of(tenant_id));

DROP POLICY IF EXISTS video_storyboard_scenes_tenant_write ON public.video_storyboard_scenes;
CREATE POLICY video_storyboard_scenes_tenant_write ON public.video_storyboard_scenes
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.video_templates t
    WHERE t.id = template_id AND public.is_tenant_admin_of(t.tenant_id)
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.video_templates t
    WHERE t.id = template_id AND public.is_tenant_admin_of(t.tenant_id)
  ));

DROP POLICY IF EXISTS video_compose_jobs_tenant_write ON public.video_compose_jobs;
CREATE POLICY video_compose_jobs_tenant_write ON public.video_compose_jobs
  FOR ALL TO authenticated
  USING (tenant_id IS NOT NULL AND public.is_tenant_admin_of(tenant_id))
  WITH CHECK (tenant_id IS NOT NULL AND public.is_tenant_admin_of(tenant_id));

REVOKE ALL ON public.video_templates FROM anon;
REVOKE ALL ON public.video_storyboard_scenes FROM anon;
REVOKE ALL ON public.video_compose_jobs FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.video_templates TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.video_storyboard_scenes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.video_compose_jobs TO authenticated;

COMMENT ON TABLE public.video_templates IS 'WP4: uploaded reference video + extracted storyboard (template = source of truth)';
COMMENT ON TABLE public.video_storyboard_scenes IS 'WP4: per-scene timing / text zone / image slot / audio config for a template';
COMMENT ON TABLE public.video_compose_jobs IS 'WP4: one ffmpeg composition job per (template + ingredients)';

COMMIT;

-- ROLLBACK reference (manual):
-- DROP TABLE IF EXISTS public.video_compose_jobs, public.video_storyboard_scenes, public.video_templates;