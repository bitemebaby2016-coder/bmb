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

ROLLBACK;