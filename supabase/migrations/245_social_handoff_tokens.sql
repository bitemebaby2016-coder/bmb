-- Bite Me Baby Migration 245: F-B3 PSID Auto-Link — opaque handoff token
-- เป้าหมาย (Owner 2026-12-01): ผูก PSID กับลูกค้าอัตโนมัติเมื่อสั่งผ่านลิงก์ตะกร้าโซเชียล
--   โดยไม่ใส่ PSID ดิบใน URL (PII) → ใช้ opaque token ?h=<token> ที่ server map token→PSID
--   token: TTL สั้น (15 นาที) · single-use · ห้าม log · Referrer-Policy: no-referrer
-- idempotent: CREATE TABLE IF NOT EXISTS / CREATE OR REPLACE / re-run ปลอดภัย
BEGIN;

-- 1) ตาราง token (server เขียน service-role · client อ่านผ่าน RPC consume เท่านั้น)
CREATE TABLE IF NOT EXISTS public.social_handoff_tokens (
  token       TEXT PRIMARY KEY,
  channel     TEXT NOT NULL CHECK (channel IN ('messenger', 'line')),
  external_id TEXT NOT NULL,                       -- PSID (server-side เท่านั้น — ห้ามอยู่ใน URL)
  is_comment  BOOLEAN NOT NULL DEFAULT false,      -- คอมเมนต์ FB → map เป็น messenger + flag นี้
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_sht_expires ON public.social_handoff_tokens (expires_at);

-- RLS: deny ทั้งหมดฝั่ง client (อ่าน/เขียนผ่าน RPC SECURITY DEFINER เท่านั้น)
ALTER TABLE public.social_handoff_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sht_deny_all_client ON public.social_handoff_tokens;
CREATE POLICY sht_deny_all_client ON public.social_handoff_tokens FOR ALL TO anon, authenticated USING (false);

-- 2) RPC consume — client ยิง ?h= ตอน checkout (JWT) → ผูก PSID กับลูกค้า (single-use)
--    คืน {ok, channel} · token หมดอายุ/ใช้แล้ว/ไม่พบ = {ok:false} (fail-closed)
CREATE OR REPLACE FUNCTION public.consume_social_handoff_token(p_token text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid; v_customer text; v_row public.social_handoff_tokens%ROWTYPE; v_id text;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'ERR_NOT_AUTHENTICATED'); END IF;
  IF p_token IS NULL OR length(p_token) < 8 OR length(p_token) > 128 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'ERR_INVALID_TOKEN');
  END IF;

  SELECT * INTO v_row FROM public.social_handoff_tokens WHERE token = p_token FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'ERR_TOKEN_NOT_FOUND'); END IF;
  IF v_row.used_at IS NOT NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'ERR_TOKEN_USED'); END IF;
  IF v_row.expires_at < NOW() THEN RETURN jsonb_build_object('ok', false, 'error', 'ERR_TOKEN_EXPIRED'); END IF;

  SELECT id INTO v_customer FROM public.customers WHERE user_id = v_uid;
  IF v_customer IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'ERR_NO_CUSTOMER_PROFILE'); END IF;

  -- ผูก PSID (ย้ายจากแถวที่ถือ external_id นี้อยู่ก่อน — เหมือน register_channel_identity)
  DELETE FROM public.channel_identities
   WHERE channel = v_row.channel AND external_id = v_row.external_id AND customer_id <> v_customer;

  INSERT INTO public.channel_identities (id, customer_id, channel, external_id, status, source)
  VALUES ('chi-' || substr(md5(v_customer || ':' || v_row.channel), 1, 16),
          v_customer, v_row.channel, v_row.external_id, 'active', 'order_link')
  ON CONFLICT (customer_id, channel) DO UPDATE
    SET external_id = EXCLUDED.external_id, status = 'active', source = EXCLUDED.source, updated_at = NOW();

  UPDATE public.social_handoff_tokens SET used_at = NOW() WHERE token = p_token;

  SELECT id INTO v_id FROM public.channel_identities
   WHERE customer_id = v_customer AND channel = v_row.channel;
  RETURN jsonb_build_object('ok', true, 'id', v_id, 'channel', v_row.channel);
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('ok', false, 'error', SQLERRM);
END;
$$;

REVOKE ALL ON FUNCTION public.consume_social_handoff_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_social_handoff_token(text) TO authenticated;

COMMIT;