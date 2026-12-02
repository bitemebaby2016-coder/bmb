-- Bite Me Baby Migration 246: R173 — Unified Media Ingestion data repair
-- เป้าหมาย (Owner 2026-12-02):
--   1) เมนูที่ขึ้น "ยังไม่ลงปฏิทิน" เพราะ admin_portfolio_items.product_id เป็น NULL
--      และไม่มีแถวใน menu_schedule → ต้องผูก portfolio item กับ products ให้ถูก
--   2) จับคู่ด้วย normalized name (ลบ whitespace + lowercase) แบบเดียวกับ
--      src/lib/normalizeName.ts (nameMatchKey) — รองรับ "ยำเนื้อย่าง" vs "ยำเนื้อ ย่าง"
-- idempotent: UPDATE ... WHERE product_id IS NULL + CREATE VIEW IF NOT EXISTS
--
-- หมายเหตุ: การย้ายไฟล์รูประหว่าง storage buckets (bucket อื่น → bmb-images/<หมวด>)
--   ทำไม่ได้ด้วย SQL — ต้องใช้ src/lib/mediaIngest.ts ผ่านสคริปต์/แอป (R173)
BEGIN;

-- 1) ผูก admin_portfolio_items.product_id ที่เป็น NULL ด้วย normalized-name match
--    กัน duplicate match: ห้าม update ถ้ามีหลาย product ที่ normalize เท่ากัน
UPDATE public.admin_portfolio_items api
SET product_id = p.id,
    updated_at = now()
FROM public.products p
WHERE api.product_id IS NULL
  AND api.is_theater_carousel = true
  AND lower(regexp_replace(api.title, '\s+', '', 'g')) = lower(regexp_replace(p.name, '\s+', '', 'g'))
  AND NOT EXISTS (
    SELECT 1
    FROM public.products p2
    WHERE lower(regexp_replace(p2.name, '\s+', '', 'g')) = lower(regexp_replace(api.title, '\s+', '', 'g'))
      AND p2.id <> p.id
  );

-- 2) View สำหรับแจ้งเมนูเธียเตอร์ที่ยังไม่ผูก product (orphan) — ให้แอดมินตรวจ
CREATE OR REPLACE VIEW public.v_theater_orphans AS
SELECT api.id        AS portfolio_item_id,
       api.title     AS portfolio_title,
       api.product_id
FROM public.admin_portfolio_items api
LEFT JOIN public.products p ON p.id = api.product_id
WHERE api.is_theater_carousel = true
  AND api.is_active = true
  AND p.id IS NULL;

COMMENT ON VIEW public.v_theater_orphans IS 'R173: เมนูเธียเตอร์ที่ยังไม่ผูกกับ products (ต้องตรวจสอบ/แก้ product_id ด้วยมือ)';

COMMIT;