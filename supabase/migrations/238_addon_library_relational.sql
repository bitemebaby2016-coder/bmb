-- ============================================================
-- R154 (238) — Add-on Library (Relational, Option A)
-- ============================================================
-- เป้าหมาย: ขยายตารางคลังแอดออน (addon_groups / addons / product_addon_groups)
--   ที่สร้างไว้แล้วใน 067 (RLS 071 · grants 158) ให้รองรับการ "กดชิปผูกแอดออนเข้าเมนู"
--   โดย products.addons (JSON) ยังเป็น snapshot ราคาจริงตอนขาย (237 compute_addons_price)
--   จึงไม่กระทบราคา/ออเดอร์ (backward compatible)
-- ห้ามแก้ 067/070/071/158/237 — ไฟล์นี้ขยายเฉพาะคอลัมน์ที่ขาด + index (idempotent)
-- idempotent: ADD COLUMN IF NOT EXISTS / CREATE INDEX IF NOT EXISTS · re-run ปลอดภัย
-- RLS/grants: ไม่แตะ (071/158 ครอบคลุมแล้ว) · tenant_id: 070 บังคับ NOT NULL อยู่แล้ว
-- ============================================================

BEGIN;

-- ── addon_groups: ฟิล์ดที่ library ต้องใช้ (ราคา/ประเภท/เพดาน/ต้นทุน/น้ำหนักกำไร/cross-sell/max_len) ──
ALTER TABLE public.addon_groups ADD COLUMN IF NOT EXISTS type text NOT NULL DEFAULT 'checkbox';
ALTER TABLE public.addon_groups ADD COLUMN IF NOT EXISTS price numeric(10,2) NOT NULL DEFAULT 0;
ALTER TABLE public.addon_groups ADD COLUMN IF NOT EXISTS max_selections int NOT NULL DEFAULT 1;
ALTER TABLE public.addon_groups ADD COLUMN IF NOT EXISTS promo_price numeric(10,2) NOT NULL DEFAULT 0;
ALTER TABLE public.addon_groups ADD COLUMN IF NOT EXISTS cost numeric(10,2) NOT NULL DEFAULT 0;
ALTER TABLE public.addon_groups ADD COLUMN IF NOT EXISTS margin_weight int NOT NULL DEFAULT 0;
ALTER TABLE public.addon_groups ADD COLUMN IF NOT EXISTS cross_sell bool NOT NULL DEFAULT true;
ALTER TABLE public.addon_groups ADD COLUMN IF NOT EXISTS max_len int NOT NULL DEFAULT 0;

-- ── addons (ตัวเลือกในกลุ่ม): ราคาโปร/ต้นทุน/น้ำหนักกำไร (price มีอยู่แล้วใน 067) ──
ALTER TABLE public.addons ADD COLUMN IF NOT EXISTS promo_price numeric(10,2) NOT NULL DEFAULT 0;
ALTER TABLE public.addons ADD COLUMN IF NOT EXISTS cost numeric(10,2) NOT NULL DEFAULT 0;
ALTER TABLE public.addons ADD COLUMN IF NOT EXISTS margin_weight int NOT NULL DEFAULT 0;

-- ── product_addon_groups (ลิงก์เมนู↔กลุ่ม): ลำดับ + เปิด/ปิดรายคู่ ──
ALTER TABLE public.product_addon_groups ADD COLUMN IF NOT EXISTS sort_order int NOT NULL DEFAULT 0;
ALTER TABLE public.product_addon_groups ADD COLUMN IF NOT EXISTS is_active bool NOT NULL DEFAULT true;

-- ── Backfill tenant_id (070 บังคับ NOT NULL แล้ว — โค้กนี้คือ safety net สำหรับ DB ที่อาจมี null ตกค้าง) ──
UPDATE public.addon_groups SET tenant_id = 'tenant-bmb-001' WHERE tenant_id IS NULL;
UPDATE public.addons SET tenant_id = 'tenant-bmb-001' WHERE tenant_id IS NULL;
UPDATE public.product_addon_groups SET tenant_id = 'tenant-bmb-001' WHERE tenant_id IS NULL;

ALTER TABLE public.addon_groups ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.addons ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.product_addon_groups ALTER COLUMN tenant_id SET NOT NULL;

-- ── Indexes สำหรับ join library → options / links ──
CREATE INDEX IF NOT EXISTS idx_addons_addon_group_id ON public.addons (addon_group_id);
CREATE INDEX IF NOT EXISTS idx_product_addon_groups_addon_group_id ON public.product_addon_groups (addon_group_id);

-- R154 marker (สำหรับ probe ledger): 238_addon_library_relational
COMMIT;