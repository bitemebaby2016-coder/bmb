-- ============================================
-- BMB — Create/attach a TENANT ADMIN profile for a tenant owner
-- Run in Supabase SQL Editor (service role). Idempotent.
-- Example: Cry Me Baby owner (tenant-crymebaby)
--
-- STEP 1 (Owner): create the Auth user first
--   Dashboard → Authentication → Add user
--   Email: selfprint.pwa@gmail.com  (set a password the owner will use)
--   (or: SQL insert into auth.users with a real bcrypt encrypted_password)
--
-- STEP 2 (Owner): run the DO block below.
--   It creates/updates public.profiles so this user is the tenant admin of
--   tenant-crymebaby (role='admin', is_platform=false → scoped to that tenant only).
-- ============================================

DO $$
DECLARE
  v_uid uuid;
  v_tenant text := 'tenant-crymebaby';
  v_email  text := 'selfprint.pwa@gmail.com';
BEGIN
  SELECT id INTO v_uid FROM auth.users WHERE email = v_email LIMIT 1;
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Auth user % not found — create it in Dashboard → Authentication → Add user first', v_email;
  END IF;

  INSERT INTO public.profiles (id, tenant_id, role, is_platform, is_active, created_at, updated_at)
    VALUES (v_uid, v_tenant, 'admin', false, true, now(), now())
    ON CONFLICT (id) DO UPDATE
      SET tenant_id = EXCLUDED.tenant_id,
          role = 'admin',
          is_platform = false,
          is_active = true,
          updated_at = now();

  RAISE NOTICE 'tenant admin ready: % -> %', v_uid, v_tenant;
END $$;

-- Verify:
--   SELECT id, email, tenant_id, role, is_platform FROM public.profiles
--     JOIN auth.users u ON u.id = profiles.id WHERE email = 'selfprint.pwa@gmail.com';