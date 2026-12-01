-- Bite Me Baby Migration 244: F-TEN1 Social Tenant Scoping — customer_channel_identities.brand_id (nullable)
-- เป้าหมาย (Owner 2026-12-01): "customer_channel_identities.brand_id = ต้องทำ social tenant scoping ให้ครบ"
--   NULL     = identity ไม่ได้ผูก brand (legacy)
--   non-null = identity ผูกกับ brand เฉพาะ (resolve ภายใน brand context)
-- idempotent: ADD COLUMN IF NOT EXISTS + index IF NOT EXISTS
-- RLS เดิม (deny-all + admin read) ไม่ต้องเปลี่ยน — brand scoping เป็น app-level filter
BEGIN;

ALTER TABLE public.customer_channel_identities ADD COLUMN IF NOT EXISTS brand_id TEXT;
COMMENT ON COLUMN public.customer_channel_identities.brand_id IS 'BRAND_IDENTITY: FK-like reference to brands(id). NULL = not brand-scoped (legacy). Non-null = identity resolved within a brand context.';

CREATE INDEX IF NOT EXISTS idx_cci_brand_id ON public.customer_channel_identities (brand_id);

COMMIT;