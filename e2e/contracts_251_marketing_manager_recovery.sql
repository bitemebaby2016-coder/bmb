-- BMB contract test: migration 251 marketing manager schema recovery
-- Run in a disposable replay DB only. Not executed against production in Phase 1.
BEGIN;

DO $$
DECLARE
  v_tenant text := 'contract-tenant-251';
  v_pillar text := 'contract-pillar-251';
  v_post text;
  v_count int;
BEGIN
  INSERT INTO public.tenants (id, name, slug, status)
  VALUES (v_tenant, 'Contract Tenant 251', 'contract-tenant-251', 'active')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.marketing_content_pillars
    (id, tenant_id, brand_id, key, name_th, target_pct, is_active, sort_order)
  VALUES (v_pillar, v_tenant, NULL, 'contract_251', 'ทดสอบ 251', 100.00, true, 1)
  ON CONFLICT (id) DO NOTHING;

  v_post := public.marketing_create_system_draft_v2(
    v_tenant, 'contract_251', 'หัวข้อ', 'เนื้อหา', '', NULL, NULL, NULL, '[]'::jsonb, 'facebook', NULL
  );

  SELECT count(*) INTO v_count
  FROM public.marketing_posts p
  JOIN public.content_approvals a ON a.id = p.approval_id
  WHERE p.id = v_post
    AND p.status = 'pending_approval'
    AND p.title = 'หัวข้อ'
    AND a.status = 'pending'
    AND a.content_type = 'post';
  IF v_count <> 1 THEN RAISE EXCEPTION 'ERR_CONTRACT_251_DRAFT'; END IF;
END $$;

-- Negative cases (Set A Gate 1, 2026-12-12): tenant guards of the v2 RPC.
-- Every case must RAISE its ERR_* before any INSERT; a silent success fails here.
DO $$
DECLARE
  v_err text;
BEGIN
  INSERT INTO public.tenants (id, name, slug, status)
  VALUES ('contract-tenant-251-b', 'Contract Tenant 251 B', 'contract-tenant-251-b', 'active')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.marketing_content_pillars
    (id, tenant_id, brand_id, key, name_th, target_pct, is_active, sort_order)
  VALUES ('contract-pillar-251-b', 'contract-tenant-251-b', NULL, 'contract_251_b', 'ทดสอบ 251B', 100.00, true, 1)
  ON CONFLICT (id) DO NOTHING;

  -- N1: tenant does not exist -> ERR_TENANT_NOT_FOUND
  v_err := NULL;
  BEGIN
    PERFORM public.marketing_create_system_draft_v2(
      p_tenant_id => 'contract-tenant-251-missing', p_pillar_key => 'contract_251',
      p_title => 'x', p_body => 'y');
  EXCEPTION WHEN OTHERS THEN v_err := SQLERRM;
  END;
  IF v_err IS NULL OR v_err NOT LIKE 'ERR_TENANT_NOT_FOUND%' THEN
    RAISE EXCEPTION 'ERR_CONTRACT_251_NEG1: %', COALESCE(v_err, 'no error');
  END IF;

  -- N2: pillar belongs to another tenant -> ERR_PILLAR_NOT_FOUND
  v_err := NULL;
  BEGIN
    PERFORM public.marketing_create_system_draft_v2(
      p_tenant_id => 'contract-tenant-251', p_pillar_key => 'contract_251_b',
      p_title => 'x', p_body => 'y');
  EXCEPTION WHEN OTHERS THEN v_err := SQLERRM;
  END;
  IF v_err IS NULL OR v_err NOT LIKE 'ERR_PILLAR_NOT_FOUND%' THEN
    RAISE EXCEPTION 'ERR_CONTRACT_251_NEG2: %', COALESCE(v_err, 'no error');
  END IF;

  -- N3: menu item does not exist -> ERR_MENU_ITEM_NOT_FOUND
  v_err := NULL;
  BEGIN
    PERFORM public.marketing_create_system_draft_v2(
      p_tenant_id => 'contract-tenant-251', p_pillar_key => 'contract_251',
      p_title => 'x', p_body => 'y', p_menu_item_id => 'no-such-product-251');
  EXCEPTION WHEN OTHERS THEN v_err := SQLERRM;
  END;
  IF v_err IS NULL OR v_err NOT LIKE 'ERR_MENU_ITEM_NOT_FOUND%' THEN
    RAISE EXCEPTION 'ERR_CONTRACT_251_NEG3: %', COALESCE(v_err, 'no error');
  END IF;

  -- N4: media asset does not exist for this tenant -> ERR_ASSET_NOT_FOUND
  v_err := NULL;
  BEGIN
    PERFORM public.marketing_create_system_draft_v2(
      p_tenant_id => 'contract-tenant-251', p_pillar_key => 'contract_251',
      p_title => 'x', p_body => 'y', p_asset_id => 'no-such-asset-251');
  EXCEPTION WHEN OTHERS THEN v_err := SQLERRM;
  END;
  IF v_err IS NULL OR v_err NOT LIKE 'ERR_ASSET_NOT_FOUND%' THEN
    RAISE EXCEPTION 'ERR_CONTRACT_251_NEG4: %', COALESCE(v_err, 'no error');
  END IF;

  -- N5: campaign does not exist for this tenant -> ERR_CAMPAIGN_NOT_FOUND
  v_err := NULL;
  BEGIN
    PERFORM public.marketing_create_system_draft_v2(
      p_tenant_id => 'contract-tenant-251', p_pillar_key => 'contract_251',
      p_title => 'x', p_body => 'y', p_campaign_id => 'no-such-campaign-251');
  EXCEPTION WHEN OTHERS THEN v_err := SQLERRM;
  END;
  IF v_err IS NULL OR v_err NOT LIKE 'ERR_CAMPAIGN_NOT_FOUND%' THEN
    RAISE EXCEPTION 'ERR_CONTRACT_251_NEG5: %', COALESCE(v_err, 'no error');
  END IF;
END $$;

ROLLBACK;