-- BMB contract test: migration 249 marketing manager draft RPC (v1, known-broken)
-- v1 inserts into columns that do not exist on the real 022/126/137 schema
-- (content_approvals.type/source, marketing_posts.approval/scheduled_at) — P0-2.
-- Calling v1 therefore RAISES before writing anything. The working path is
-- migration 251 v2 (marketing_create_system_draft_v2), covered by
-- contracts_251_marketing_manager_recovery.sql. This contract pins v1's
-- broken behavior honestly so CI stays green for the right reason:
-- v1 exists, v1 fails on the missing column, and v1 creates zero rows.
BEGIN;

DO $$
DECLARE
  v_tenant text := 'contract-tenant-249';
  v_pillar text := 'contract-pillar-249';
  v_err text;
  v_before int;
  v_after int;
BEGIN
  INSERT INTO public.tenants (id, name, slug, status)
  VALUES (v_tenant, 'Contract Tenant 249', 'contract-tenant-249', 'active')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.marketing_content_pillars
    (id, tenant_id, brand_id, key, name_th, target_pct, is_active, sort_order)
  VALUES (v_pillar, v_tenant, NULL, 'contract_249', 'ทดสอบ 249', 100.00, true, 1)
  ON CONFLICT (id) DO NOTHING;

  IF to_regprocedure('public.marketing_create_system_draft(text,text,text,text,text,text,text,jsonb,text,timestamptz)') IS NULL THEN
    RAISE EXCEPTION 'ERR_CONTRACT_249_V1_MISSING';
  END IF;

  SELECT (SELECT count(*) FROM public.content_approvals)
       + (SELECT count(*) FROM public.marketing_posts) INTO v_before;

  v_err := NULL;
  BEGIN
    PERFORM public.marketing_create_system_draft(
      'contract_249', 'หัวข้อ', 'เนื้อหา', '', NULL, NULL, NULL, '[]'::jsonb, 'facebook', NULL);
  EXCEPTION WHEN OTHERS THEN v_err := SQLERRM;
  END;
  IF v_err IS NULL OR v_err NOT LIKE '%column "type" of relation "content_approvals" does not exist%' THEN
    RAISE EXCEPTION 'ERR_CONTRACT_249_EXPECTED_V1_BROKEN: %', COALESCE(v_err, 'no error');
  END IF;

  SELECT (SELECT count(*) FROM public.content_approvals)
       + (SELECT count(*) FROM public.marketing_posts) INTO v_after;
  IF v_after <> v_before THEN RAISE EXCEPTION 'ERR_CONTRACT_249_LEAKED_ROWS'; END IF;
END $$;

ROLLBACK;
