-- BMB contract test: migration 253 video templates / storyboard / compose jobs
-- Runs on a fresh (ephemeral) DB with 001..253 applied. No production data.
BEGIN;

DO $$
DECLARE
  v_tenant   text := 'contract-tenant-253';
  v_template text := 'contract-template-253';
  v_scene    text := 'contract-scene-253';
  v_job      text := 'contract-job-253';
  v_count    int;
  v_rls      boolean;
  v_policies int;
BEGIN
  INSERT INTO public.tenants (id, name, slug, status)
  VALUES (v_tenant, 'Contract Tenant 253', 'contract-tenant-253', 'active')
  ON CONFLICT (id) DO NOTHING;

  -- 1) Schema: template insert + storyboard JSON
  INSERT INTO public.video_templates
    (id, tenant_id, brand_id, name, source_video_url, duration, aspect, storyboard, status)
  VALUES
    (v_template, v_tenant, NULL, 'Template 253', 'https://x/ref.mp4', 15.0, '9:16',
     '{"scenes":[{"index":0,"start":0,"end":5}]}'::jsonb, 'published');

  -- 2) Scene insert (FK to template)
  INSERT INTO public.video_storyboard_scenes
    (id, template_id, scene_index, start_time, end_time, text_zone, image_slot_type, audio_config)
  VALUES
    (v_scene, v_template, 0, 0, 5, '{"x":0.1,"y":0.1,"w":0.8,"h":0.2}'::jsonb, 'menu', '{"mode":"keep"}'::jsonb);

  -- 3) Compose job insert (FK to template)
  INSERT INTO public.video_compose_jobs
    (id, tenant_id, brand_id, template_id, status, input_assets)
  VALUES
    (v_job, v_tenant, NULL, v_template, 'pending',
     '{"brand":{"brandName":"Bite Me Baby"},"menuImages":[]}'::jsonb);

  SELECT count(*) INTO v_count FROM public.video_templates WHERE id = v_template;
  IF v_count <> 1 THEN RAISE EXCEPTION 'ERR_CONTRACT_253_TEMPLATE'; END IF;

  SELECT count(*) INTO v_count FROM public.video_storyboard_scenes WHERE id = v_scene;
  IF v_count <> 1 THEN RAISE EXCEPTION 'ERR_CONTRACT_253_SCENE'; END IF;

  SELECT count(*) INTO v_count FROM public.video_compose_jobs WHERE id = v_job;
  IF v_count <> 1 THEN RAISE EXCEPTION 'ERR_CONTRACT_253_JOB'; END IF;

  -- 4) CHECK constraints: invalid status must fail
  BEGIN
    INSERT INTO public.video_templates (id, tenant_id, name, status)
    VALUES ('bad-template-253', v_tenant, 'bad', 'bogus');
    RAISE EXCEPTION 'ERR_CONTRACT_253_TEMPLATE_STATUS_CHECK';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  BEGIN
    INSERT INTO public.video_compose_jobs (id, tenant_id, template_id, status)
    VALUES ('bad-job-253', v_tenant, v_template, 'bogus');
    RAISE EXCEPTION 'ERR_CONTRACT_253_JOB_STATUS_CHECK';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  -- 5) RLS enabled on all three tables
  SELECT relrowsecurity INTO v_rls FROM pg_class WHERE oid = 'public.video_templates'::regclass;
  IF v_rls IS NOT TRUE THEN RAISE EXCEPTION 'ERR_CONTRACT_253_RLS_TEMPLATE'; END IF;
  SELECT relrowsecurity INTO v_rls FROM pg_class WHERE oid = 'public.video_storyboard_scenes'::regclass;
  IF v_rls IS NOT TRUE THEN RAISE EXCEPTION 'ERR_CONTRACT_253_RLS_SCENE'; END IF;
  SELECT relrowsecurity INTO v_rls FROM pg_class WHERE oid = 'public.video_compose_jobs'::regclass;
  IF v_rls IS NOT TRUE THEN RAISE EXCEPTION 'ERR_CONTRACT_253_RLS_JOB'; END IF;

  -- 6) Tenant-scoped policies present
  SELECT count(*) INTO v_policies FROM pg_policies
   WHERE schemaname = 'public' AND tablename IN
     ('video_templates','video_storyboard_scenes','video_compose_jobs');
  IF v_policies < 3 THEN RAISE EXCEPTION 'ERR_CONTRACT_253_POLICIES'; END IF;

  -- 7) FK cascade: deleting template removes scenes + jobs
  DELETE FROM public.video_templates WHERE id = v_template;
  SELECT count(*) INTO v_count FROM public.video_storyboard_scenes WHERE template_id = v_template;
  IF v_count <> 0 THEN RAISE EXCEPTION 'ERR_CONTRACT_253_CASCADE_SCENE'; END IF;
  SELECT count(*) INTO v_count FROM public.video_compose_jobs WHERE template_id = v_template;
  IF v_count <> 0 THEN RAISE EXCEPTION 'ERR_CONTRACT_253_CASCADE_JOB'; END IF;
END $$;

ROLLBACK;