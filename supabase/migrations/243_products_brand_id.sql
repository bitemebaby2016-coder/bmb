-- Bite Me Baby Migration 243: F-TEN1 Brand Scoping — products.brand_id (nullable)
-- เป้าหมาย (Owner 2026-12-01): "ทุก brand เห็นเมนูของตัวเองที่เพิ่มเอง"
--   NULL     = เมนูร่วมทุก brand (backward compatible — เมนูเดิม 46 รายการไม่หาย)
--   non-null = สินค้าของ brand นั้น เห็นเฉพาะ brand เจ้าของ
-- idempotent: ADD COLUMN IF NOT EXISTS + index IF NOT EXISTS
BEGIN;

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS brand_id TEXT;
COMMENT ON COLUMN public.products.brand_id IS 'BRAND_IDENTITY: FK-like reference to brands(id). NULL = shared across all brands (legacy catalog). Non-null = brand-owned menu item.';

CREATE INDEX IF NOT EXISTS idx_products_brand_id ON public.products (brand_id);
CREATE INDEX IF NOT EXISTS idx_products_tenant_brand ON public.products (tenant_id, brand_id);

COMMIT;