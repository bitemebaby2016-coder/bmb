-- ============================================
-- BMB Recovery — Migration 251: AI Marketing Manager schema recovery
-- Additive only. Does not modify applied migration 249.
-- Corrects the draft RPC to the real 022/126/137 schema.
-- Creates pending content_approvals + pending_approval marketing_posts only.
-- ============================================

BEGIN;

CREATE OR REPLACE FUNCTION public.marketing_create_system_draft_v2(
  p_tenant_id TEXT,
  p_pillar_key TEXT,
  p_title TEXT,
  p_body TEXT,
  p_image_url TEXT DEFAULT '',
  p_asset_id TEXT DEFAULT NULL,
  p_campaign_id TEXT DEFAULT NULL,
  p_menu_item_id TEXT DEFAULT NULL,
  p_hashtags JSONB DEFAULT '[]'::jsonb,
  p_platform TEXT DEFAULT 'facebook',
  p_scheduled_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_approval_id TEXT;
  v_post_id TEXT;
  v_image_urls JSONB;
BEGIN
  IF p_tenant_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.tenants t WHERE t.id = p_tenant_id
  ) THEN
    RAISE EXCEPTION 'ERR_TENANT_NOT_FOUND';
  END IF;

  IF p_title IS NULL OR length(trim(p_title)) = 0 OR p_body IS NULL OR length(trim(p_body)) = 0 THEN
    RAISE EXCEPTION 'ERR_DRAFT_REQUIRED';
  END IF;

  IF p_pillar_key IS NULL OR length(trim(p_pillar_key)) = 0 THEN
    RAISE EXCEPTION 'ERR_PILLAR_REQUIRED';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.marketing_content_pillars p
    WHERE p.tenant_id = p_tenant_id
      AND p.key = p_pillar_key
      AND p.is_active = TRUE
  ) THEN
    RAISE EXCEPTION 'ERR_PILLAR_NOT_FOUND';
  END IF;

  IF p_menu_item_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.products pr
    WHERE pr.id = p_menu_item_id
      AND pr.tenant_id = p_tenant_id
  ) THEN
    RAISE EXCEPTION 'ERR_MENU_ITEM_NOT_FOUND';
  END IF;

  IF p_asset_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.media_assets m
    WHERE m.id = p_asset_id
      AND m.tenant_id = p_tenant_id
  ) THEN
    RAISE EXCEPTION 'ERR_ASSET_NOT_FOUND';
  END IF;

  IF p_campaign_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.marketing_campaigns c
    WHERE c.id = p_campaign_id
      AND c.tenant_id = p_tenant_id
  ) THEN
    RAISE EXCEPTION 'ERR_CAMPAIGN_NOT_FOUND';
  END IF;

  v_approval_id := 'approval-' || replace(gen_random_uuid()::text, '-', '');
  v_post_id := 'post-' || replace(gen_random_uuid()::text, '-', '');
  v_image_urls := CASE
    WHEN COALESCE(trim(p_image_url), '') = '' THEN '[]'::jsonb
    ELSE jsonb_build_array(p_image_url)
  END;

  INSERT INTO public.content_approvals
    (id, content_type, title, body, status, created_by, created_at, image_url)
  VALUES
    (v_approval_id, 'post', trim(p_title), COALESCE(p_body, ''), 'pending', NULL, NOW(), NULLIF(trim(COALESCE(p_image_url, '')), ''));

  INSERT INTO public.marketing_posts
    (id, approval_id, title, body, content_type, image_urls, objective, status, scheduled_for, created_by, created_at, updated_at)
  VALUES
    (v_post_id, v_approval_id, trim(p_title), COALESCE(p_body, ''), 'post', v_image_urls, 'reach', 'pending_approval', p_scheduled_at, NULL, NOW(), NOW());

  RETURN v_post_id;
END;
$$;

REVOKE ALL ON FUNCTION public.marketing_create_system_draft_v2(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.marketing_create_system_draft_v2(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TIMESTAMPTZ) TO service_role;

COMMIT;

-- ROLLBACK reference (manual):
-- DROP FUNCTION IF EXISTS public.marketing_create_system_draft_v2(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TIMESTAMPTZ);