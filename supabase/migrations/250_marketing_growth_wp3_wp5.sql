-- ============================================
-- Bite Me Baby — Migration 250: Marketing Growth WP3-WP5
-- Additive. Tenant/brand scoped. No external publish/spend.
-- WP3 measurement · WP4 video jobs · WP5 Meta Ads draft governance
-- ============================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.marketing_utm_links (
  id            TEXT PRIMARY KEY,
  tenant_id     TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  brand_id      TEXT,
  campaign_id   TEXT REFERENCES public.marketing_campaigns(id) ON DELETE SET NULL,
  utm_source    TEXT NOT NULL,
  utm_medium    TEXT NOT NULL,
  utm_campaign  TEXT NOT NULL,
  utm_content   TEXT,
  utm_term      TEXT,
  pixel_id      TEXT,
  capi_enabled  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.marketing_events (
  id            TEXT PRIMARY KEY,
  tenant_id     TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  brand_id      TEXT,
  campaign_id   TEXT,
  event_name    TEXT NOT NULL,
  event_source  TEXT NOT NULL DEFAULT 'first_party',
  utm           JSONB NOT NULL DEFAULT '{}'::jsonb,
  pixel_id      TEXT,
  capi_status   TEXT NOT NULL DEFAULT 'pending'
                CHECK (capi_status IN ('pending', 'sent', 'skipped', 'failed')),
  capi_error    TEXT,
  metadata      JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_marketing_events_scope
  ON public.marketing_events (tenant_id, created_at DESC, event_name);

CREATE TABLE IF NOT EXISTS public.marketing_video_jobs (
  id            TEXT PRIMARY KEY,
  tenant_id     TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  brand_id      TEXT,
  campaign_id   TEXT,
  prompt        TEXT NOT NULL,
  model         TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'running', 'completed', 'failed')),
  provider_job_id TEXT,
  output_url    TEXT,
  error         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.marketing_ad_drafts (
  id                TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  brand_id          TEXT,
  campaign_id       TEXT NOT NULL REFERENCES public.marketing_campaigns(id) ON DELETE CASCADE,
  account_id        TEXT,
  requested_budget  NUMERIC(12,2) NOT NULL CHECK (requested_budget >= 0),
  status            TEXT NOT NULL DEFAULT 'pending_owner_approval'
                    CHECK (status IN ('pending_owner_approval', 'approved', 'rejected', 'cancelled')),
  owner_approval_id TEXT,
  payload           JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.marketing_utm_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_video_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_ad_drafts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketing_utm_links_tenant_write ON public.marketing_utm_links;
CREATE POLICY marketing_utm_links_tenant_write ON public.marketing_utm_links
  FOR ALL TO authenticated
  USING (tenant_id IS NOT NULL AND public.is_tenant_admin_of(tenant_id))
  WITH CHECK (tenant_id IS NOT NULL AND public.is_tenant_admin_of(tenant_id));

DROP POLICY IF EXISTS marketing_events_tenant_read ON public.marketing_events;
CREATE POLICY marketing_events_tenant_read ON public.marketing_events
  FOR SELECT TO authenticated
  USING (tenant_id IS NOT NULL AND public.is_tenant_admin_of(tenant_id));

DROP POLICY IF EXISTS marketing_video_jobs_tenant_write ON public.marketing_video_jobs;
CREATE POLICY marketing_video_jobs_tenant_write ON public.marketing_video_jobs
  FOR ALL TO authenticated
  USING (tenant_id IS NOT NULL AND public.is_tenant_admin_of(tenant_id))
  WITH CHECK (tenant_id IS NOT NULL AND public.is_tenant_admin_of(tenant_id));

DROP POLICY IF EXISTS marketing_ad_drafts_tenant_write ON public.marketing_ad_drafts;
CREATE POLICY marketing_ad_drafts_tenant_write ON public.marketing_ad_drafts
  FOR ALL TO authenticated
  USING (tenant_id IS NOT NULL AND public.is_tenant_admin_of(tenant_id))
  WITH CHECK (tenant_id IS NOT NULL AND public.is_tenant_admin_of(tenant_id));

REVOKE ALL ON public.marketing_utm_links FROM anon;
REVOKE ALL ON public.marketing_events FROM anon;
REVOKE ALL ON public.marketing_video_jobs FROM anon;
REVOKE ALL ON public.marketing_ad_drafts FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.marketing_utm_links TO authenticated;
GRANT SELECT ON public.marketing_events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.marketing_video_jobs TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.marketing_ad_drafts TO authenticated;

CREATE OR REPLACE FUNCTION public.marketing_create_ad_draft(
  p_campaign_id TEXT,
  p_account_id TEXT,
  p_requested_budget NUMERIC,
  p_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant_id TEXT;
  v_brand_id TEXT;
  v_budget_cap NUMERIC;
  v_status TEXT;
  v_approval_id TEXT;
  v_id TEXT;
BEGIN
  SELECT c.tenant_id, c.brand_id, c.budget_cap, c.status, c.owner_approval_id
    INTO v_tenant_id, v_brand_id, v_budget_cap, v_status, v_approval_id
  FROM public.marketing_campaigns c
  WHERE c.id = p_campaign_id;

  IF v_tenant_id IS NULL THEN
    RAISE EXCEPTION 'ERR_CAMPAIGN_NOT_FOUND';
  END IF;
  IF v_status NOT IN ('planned', 'active') THEN
    RAISE EXCEPTION 'ERR_CAMPAIGN_NOT_ACTIVE';
  END IF;
  IF v_approval_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.content_approvals a
    WHERE a.id = v_approval_id AND a.status = 'approved'
  ) THEN
    RAISE EXCEPTION 'ERR_OWNER_APPROVAL_REQUIRED';
  END IF;
  IF v_budget_cap IS NOT NULL AND p_requested_budget > v_budget_cap THEN
    RAISE EXCEPTION 'ERR_BUDGET_CAP_EXCEEDED';
  END IF;

  v_id := 'ad-draft-' || replace(gen_random_uuid()::text, '-', '');
  INSERT INTO public.marketing_ad_drafts
    (id, tenant_id, brand_id, campaign_id, account_id, requested_budget, owner_approval_id, payload)
  VALUES
    (v_id, v_tenant_id, v_brand_id, p_campaign_id, p_account_id, p_requested_budget, v_approval_id, COALESCE(p_payload, '{}'::jsonb));

  RETURN v_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.marketing_create_ad_draft(TEXT, TEXT, NUMERIC, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.marketing_create_ad_draft(TEXT, TEXT, NUMERIC, JSONB) TO service_role;

COMMIT;

-- ROLLBACK reference (manual):
-- DROP FUNCTION IF EXISTS public.marketing_create_ad_draft(TEXT, TEXT, NUMERIC, JSONB);
-- DROP TABLE IF EXISTS public.marketing_ad_drafts, public.marketing_video_jobs, public.marketing_events, public.marketing_utm_links;