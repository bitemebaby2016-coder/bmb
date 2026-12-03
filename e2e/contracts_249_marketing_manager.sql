-- BMB contract test: migration 249 marketing manager draft RPC
BEGIN;

DO $$
DECLARE
  v_tenant text := 'contract-tenant-249';
  v_pillar text := 'contract-pillar-249';
  v_post text;
  v_count int;
BEGIN
  INSERT INTO public.tenants (id, name, slug, status)
  VALUES (v_tenant, 'Contract Tenant 249', 'contract-tenant-249', 'active')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.marketing_content_pillars
    (id, tenant_id, brand_id, key, name_th, target_pct, is_active, sort_order)
  VALUES (v_pillar, v_tenant, NULL, 'contract_249', 'ทดสอบ 249', 100.00, true, 1)
  ON CONFLICT (id) DO NOTHING;

  v_post := public.marketing_create_system_draft(
    'contract_249', 'หัวข้อ', 'เนื้อหา', '', NULL, NULL, NULL, '[]'::jsonb, 'facebook', NULL
  );

  SELECT count(*) INTO v_count
  FROM public.marketing_posts p
  JOIN public.content_approvals a ON a.id = p.approval_id
  WHERE p.id = v_post AND p.approval = 'pending' AND a.status = 'pending' AND a.source = 'ai_marketing_manager';
  IF v_count <> 1 THEN RAISE EXCEPTION 'ERR_CONTRACT_249_DRAFT'; END IF;
END $$;

ROLLBACK;