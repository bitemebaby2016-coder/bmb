-- BMB contract test: migrations 247/248 (marketing foundation + media AI metadata)
-- Run on ephemeral PostgreSQL after all migrations. Rolls back all changes.
BEGIN;

DO $$
DECLARE
  v_tenant text := 'contract-tenant-247';
  v_brand text := 'contract-brand-247';
  v_pillar text := 'contract-pillar-247';
  v_campaign text := 'contract-campaign-247';
  v_media text := 'contract-media-247';
  v_count int;
BEGIN
  INSERT INTO public.tenants (id, name, slug, status)
  VALUES (v_tenant, 'Contract Tenant', 'contract-tenant-247', 'active')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.brands (id, tenant_id, name)
  VALUES (v_brand, v_tenant, 'Contract Brand')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.marketing_content_pillars
    (id, tenant_id, brand_id, key, name_th, target_pct, is_active, sort_order)
  VALUES (v_pillar, v_tenant, v_brand, 'contract_pillar', 'ทดสอบ', 100.00, true, 1)
  ON CONFLICT (id) DO NOTHING;

  SELECT count(*) INTO v_count
  FROM public.marketing_content_pillars
  WHERE id = v_pillar AND tenant_id = v_tenant AND target_pct = 100.00;
  IF v_count <> 1 THEN RAISE EXCEPTION 'ERR_CONTRACT_247_PILLAR_INSERT'; END IF;

  INSERT INTO public.marketing_campaigns
    (id, tenant_id, brand_id, name, objective, status, start_date, end_date, budget_cap)
  VALUES (v_campaign, v_tenant, v_brand, 'Contract Campaign', 'awareness', 'draft', DATE '2026-12-01', DATE '2026-12-31', 1000.00)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.marketing_campaign_pillars (campaign_id, pillar_id, target_pct)
  VALUES (v_campaign, v_pillar, 100.00)
  ON CONFLICT DO NOTHING;

  SELECT count(*) INTO v_count
  FROM public.marketing_campaign_pillars
  WHERE campaign_id = v_campaign AND pillar_id = v_pillar;
  IF v_count <> 1 THEN RAISE EXCEPTION 'ERR_CONTRACT_247_CAMPAIGN_PILLAR'; END IF;

  INSERT INTO public.media_assets (id, url, kind, tenant_id, brand_id, content_pillar_id, asset_type, rights_status, usage_status, related_product_ids, tags)
  VALUES (v_media, 'https://example.invalid/contract-247.jpg', 'image', v_tenant, v_brand, v_pillar, 'food', 'original', 'available', '[]'::jsonb, '["contract"]'::jsonb)
  ON CONFLICT (id) DO NOTHING;

  SELECT count(*) INTO v_count
  FROM public.media_assets
  WHERE id = v_media AND content_pillar_id = v_pillar AND asset_type = 'food' AND rights_status = 'original';
  IF v_count <> 1 THEN RAISE EXCEPTION 'ERR_CONTRACT_248_MEDIA_METADATA'; END IF;

  UPDATE public.marketing_content_pillars
  SET target_pct = 90.00, updated_at = now()
  WHERE id = v_pillar;

  SELECT count(*) INTO v_count
  FROM public.marketing_content_pillars
  WHERE id = v_pillar AND target_pct = 90.00;
  IF v_count <> 1 THEN RAISE EXCEPTION 'ERR_CONTRACT_247_PILLAR_UPDATE'; END IF;

  UPDATE public.media_assets
  SET usage_status = 'used', tags = '["used"]'::jsonb, updated_at = now()
  WHERE id = v_media;

  SELECT count(*) INTO v_count
  FROM public.media_assets
  WHERE id = v_media AND usage_status = 'used';
  IF v_count <> 1 THEN RAISE EXCEPTION 'ERR_CONTRACT_248_MEDIA_UPDATE'; END IF;
END $$;

ROLLBACK;