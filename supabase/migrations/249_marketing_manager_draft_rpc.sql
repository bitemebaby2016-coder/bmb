-- ============================================
-- Bite Me Baby — Migration 249: AI Marketing Manager draft RPC
-- Additive. SECURITY DEFINER. Service-role/worker only.
-- Creates pending content_approvals + marketing_posts; never publishes.
-- ============================================

BEGIN;

CREATE OR REPLACE FUNCTION public.marketing_create_system_draft(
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
  v_payload JSONB;
BEGIN
  IF p_title IS NULL OR length(trim(p_title)) = 0 OR p_body IS NULL OR length(trim(p_body)) = 0 THEN
    RAISE EXCEPTION 'ERR_DRAFT_REQUIRED';
  END IF;
  IF p_pillar_key IS NULL OR length(trim(p_pillar_key)) = 0 THEN
    RAISE EXCEPTION 'ERR_PILLAR_REQUIRED';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.marketing_content_pillars p
    WHERE p.key = p_pillar_key AND p.is_active = TRUE
  ) THEN
    RAISE EXCEPTION 'ERR_PILLAR_NOT_FOUND';
  END IF;
  IF p_menu_item_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.products pr WHERE pr.id = p_menu_item_id
  ) THEN
    RAISE EXCEPTION 'ERR_MENU_ITEM_NOT_FOUND';
  END IF;
  IF p_asset_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.media_assets m WHERE m.id = p_asset_id
  ) THEN
    RAISE EXCEPTION 'ERR_ASSET_NOT_FOUND';
  END IF;

  v_approval_id := 'approval-' || replace(gen_random_uuid()::text, '-', '');
  v_post_id := 'post-' || replace(gen_random_uuid()::text, '-', '');
  v_payload := jsonb_build_object(
    'pillar_key', p_pillar_key,
    'campaign_id', p_campaign_id,
    'menu_item_id', p_menu_item_id,
    'asset_id', p_asset_id,
    'hashtags', COALESCE(p_hashtags, '[]'::jsonb),
    'platform', COALESCE(p_platform, 'facebook'),
    'source', 'ai_marketing_manager'
  );

  INSERT INTO public.content_approvals (id, type, status, source, external_ref_id, payload, created_by)
  VALUES (v_approval_id, 'post', 'pending', 'ai_marketing_manager', v_post_id, v_payload, NULL);

  INSERT INTO public.marketing_posts
    (id, approval_id, body, image_url, scheduled_at, approval, created_by)
  VALUES
    (v_post_id, v_approval_id, p_body, COALESCE(p_image_url, ''), p_scheduled_at, 'pending', NULL);

  RETURN v_post_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.marketing_create_system_draft(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.marketing_create_system_draft(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TIMESTAMPTZ) TO service_role;

COMMIT;

-- ROLLBACK reference (manual):
-- DROP FUNCTION IF EXISTS public.marketing_create_system_draft(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TIMESTAMPTZ);