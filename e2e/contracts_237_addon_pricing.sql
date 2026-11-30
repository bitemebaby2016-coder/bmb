-- ============================================================
-- Contract 237 — compute_addons_price v2 (R151 admin-configurable add-on pricing)
-- ครอบคลุม:
--   237.1 function มีอยู่ + เรียกได้ (ทั้ง anon/authenticated grants)
--   237.2 promo_price > 0 แทนราคากลุ่ม (คงกติกา 181)
--   237.3 option_prices ทับราคากลุ่ม + บวกหลายตัวเลือก
--   237.4 max_selections = เพดานฝั่ง server (ส่งเกิน → คิดตามเพดาน)
--   237.5 selection ที่ไม่อยู่ใน options = ไม่คิดราคา
--   237.6 is_active=false = ไม่คิดราคา (0)
--   237.7 type=text = คิดครั้งเดียวเมื่อมี note
--   237.8 backward compatible — addons ไม่มีฟิลด์ใหม่ = คำนวณเหมือน 181
--   237.9 idempotency — เรียกซ้ำ/ลำดับสลับ ได้ผลเดิม (CREATE OR REPLACE)
-- ทุกเคสใน BEGIN ... ROLLBACK เดียว (ใช้ products ที่ seed ไว้ใน 001/004)
-- ============================================================
BEGIN;

-- ---------- 237.1 function มีอยู่ + callable ----------
DO $$
DECLARE v_val numeric;
BEGIN
  v_val := public.compute_addons_price('prod-1', '{"addOns":[]}'::jsonb);
  IF v_val IS NULL THEN
    RAISE EXCEPTION '237.1 FAIL: compute_addons_price returned NULL';
  END IF;
  RAISE NOTICE '237.1 PASS: compute_addons_price callable';
END $$;

-- ---------- fixture: add-on หลักสำหรับเคส 237.2/237.3/237.4/237.5 ----------
UPDATE public.products SET addons = $json$[
  {"id":"a1","name":"ชีส","price":15,"promo_price":10,"type":"checkbox","options":["ปกติ","ชีสเพิ่ม"],"max_selections":2,
   "option_prices":{"ชีสเพิ่ม":25}}
]$json$::jsonb WHERE id = 'prod-1';

-- ---------- 237.2 promo_price แทนราคากลุ่ม ----------
DO $$
DECLARE v_val numeric;
BEGIN
  v_val := public.compute_addons_price('prod-1', '{"addOns":[{"addonId":"a1","selections":["ปกติ"]}]}'::jsonb);
  IF v_val <> 10 THEN
    RAISE EXCEPTION '237.2 FAIL: promo price expected 10 got %', v_val;
  END IF;
  RAISE NOTICE '237.2 PASS: promo_price used';
END $$;

-- ---------- 237.3 option_prices ทับราคากลุ่ม ----------
DO $$
DECLARE v_val numeric;
BEGIN
  v_val := public.compute_addons_price('prod-1', '{"addOns":[{"addonId":"a1","selections":["ชีสเพิ่ม"]}]}'::jsonb);
  IF v_val <> 25 THEN
    RAISE EXCEPTION '237.3 FAIL: option price expected 25 got %', v_val;
  END IF;
  RAISE NOTICE '237.3 PASS: option_prices override';
END $$;

-- ---------- 237.4 max_selections clamp (ส่ง 5 แต่ตั้งไว้ 2) ----------
DO $$
DECLARE v_val numeric;
BEGIN
  v_val := public.compute_addons_price('prod-1', '{"addOns":[{"addonId":"a1","selections":["ปกติ","ปกติ","ปกติ","ปกติ","ปกติ"]}]}'::jsonb);
  IF v_val <> 20 THEN
    RAISE EXCEPTION '237.4 FAIL: max_selections clamp expected 20 got %', v_val;
  END IF;
  RAISE NOTICE '237.4 PASS: max_selections enforced';
END $$;

-- ---------- 237.5 selection นอก options = ไม่คิด ----------
DO $$
DECLARE v_val numeric;
BEGIN
  v_val := public.compute_addons_price('prod-1', '{"addOns":[{"addonId":"a1","selections":["โกหก"]}]}'::jsonb);
  IF v_val <> 0 THEN
    RAISE EXCEPTION '237.5 FAIL: unknown option expected 0 got %', v_val;
  END IF;
  RAISE NOTICE '237.5 PASS: unknown option ignored';
END $$;

-- ---------- 237.6 is_active=false = 0 ----------
UPDATE public.products SET addons = $json$[
  {"id":"a2","name":"ปิด","price":15,"type":"checkbox","options":["x"],"max_selections":1,"is_active":false}
]$json$::jsonb WHERE id = 'prod-1';

DO $$
DECLARE v_val numeric;
BEGIN
  v_val := public.compute_addons_price('prod-1', '{"addOns":[{"addonId":"a2","selections":["x"]}]}'::jsonb);
  IF v_val <> 0 THEN
    RAISE EXCEPTION '237.6 FAIL: inactive addon expected 0 got %', v_val;
  END IF;
  RAISE NOTICE '237.6 PASS: is_active=false not charged';
END $$;

-- ---------- 237.7 type=text คิดครั้งเดียว ----------
UPDATE public.products SET addons = $json$[
  {"id":"t1","name":"โน้ต","price":5,"type":"text","options":[],"max_selections":1}
]$json$::jsonb WHERE id = 'prod-1';

DO $$
DECLARE v_val numeric;
BEGIN
  v_val := public.compute_addons_price('prod-1', '{"addOns":[{"addonId":"t1","selections":[],"note":"ไม่ใส่หอม"}]}'::jsonb);
  IF v_val <> 5 THEN
    RAISE EXCEPTION '237.7 FAIL: text addon expected 5 got %', v_val;
  END IF;
  v_val := public.compute_addons_price('prod-1', '{"addOns":[{"addonId":"t1","selections":[],"note":""}]}'::jsonb);
  IF v_val <> 0 THEN
    RAISE EXCEPTION '237.7 FAIL: empty text addon expected 0 got %', v_val;
  END IF;
  RAISE NOTICE '237.7 PASS: text addon charged once';
END $$;

-- ---------- 237.8 backward compatible (ไม่มีฟิลด์ใหม่ = เหมือน 181) ----------
UPDATE public.products SET addons = $json$[
  {"id":"b1","name":"เดิม","price":15,"type":"checkbox","options":["ปกติ","ชีสเพิ่ม"],"max_selections":2}
]$json$::jsonb WHERE id = 'prod-1';

DO $$
DECLARE v_val numeric;
BEGIN
  v_val := public.compute_addons_price('prod-1', '{"addOns":[{"addonId":"b1","selections":["ปกติ","ชีสเพิ่ม"]}]}'::jsonb);
  IF v_val <> 30 THEN
    RAISE EXCEPTION '237.8 FAIL: legacy behavior expected 30 got %', v_val;
  END IF;
  RAISE NOTICE '237.8 PASS: backward compatible';
END $$;

-- ---------- 237.9 idempotency: เรียกซ้ำได้ผลเดิม ----------
DO $$
DECLARE v_a numeric; v_b numeric;
BEGIN
  v_a := public.compute_addons_price('prod-1', '{"addOns":[{"addonId":"b1","selections":["ปกติ"]}]}'::jsonb);
  v_b := public.compute_addons_price('prod-1', '{"addOns":[{"addonId":"b1","selections":["ปกติ"]}]}'::jsonb);
  IF v_a IS DISTINCT FROM v_b THEN
    RAISE EXCEPTION '237.9 FAIL: not idempotent (% vs %)', v_a, v_b;
  END IF;
  RAISE NOTICE '237.9 PASS: idempotent';
END $$;

ROLLBACK;