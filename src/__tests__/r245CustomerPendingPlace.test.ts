// ============================================
// Bite Me Baby — R245 tests (Owner 2026-12-28)
// "ลูกค้าใหม่จาก POS ส่งบ้านวันนี้มีเบอร์+ชื่อ แต่ไม่เห็นใน customers และหนังสือเบอร์ไม่มีพิกัด
//  ต้องเริ่มบันทึกตั้งแต่สร้างข้อมูล → รอไรเดอร์ปักหมุดมาประกอบอัตโนมัติ → ครั้งหน้าใช้ได้เลย
//  (ถือเป็นการลงทะเบียนลูกค้า อนาคตล็อกอินด้วยเบอร์ตัวเองได้)"
// ============================================
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { toSavedPlaceOptions, isPendingPlaceRow } from '@/components/delivery/SavedPlacesDropdown'
import type { DeliveryPlaceRow } from '@/lib/deliveryPlaceBook'

const ROOT = path.resolve(__dirname, '../..')
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const mig = read('supabase/migrations/266_customer_registry_pending_place_r245.sql')

const row = (over: Partial<DeliveryPlaceRow>): DeliveryPlaceRow => ({
  id: 'x', phone_normalized: '0812345678', customer_name: 'อรินทร์', address_text: 'สระดำรงศิลป์',
  latitude: null, longitude: null, source: 'pos_home', last_order_number: 'BMB-20261228-777',
  use_count: 1, last_seen_at: '2026-12-28T01:12:38Z', ...over,
})

describe('R245 · migration 266 — ลงทะเบียนลูกค้า + หนังสือเบอร์รอประกอบพิกัด', () => {
  it('มี marker ครบ: register_customer_by_phone / core / pending index / trigger orders', () => {
    expect(mig).toContain('CREATE OR REPLACE FUNCTION public.register_customer_by_phone')
    expect(mig).toContain('CREATE OR REPLACE FUNCTION public.upsert_delivery_place_core')
    expect(mig).toContain('CREATE UNIQUE INDEX IF NOT EXISTS uq_cdp_phone_pending')
    expect(mig).toContain('CREATE TRIGGER trg_orders_book_capture')
    expect(mig).toContain('AFTER INSERT ON public.orders')
    expect(mig).toContain('REVOKE EXECUTE ON FUNCTION public.upsert_delivery_place_core')
    expect(mig).toContain('REVOKE EXECUTE ON FUNCTION public.register_customer_by_phone')
  })
  it('id ลูกค้า = cust-<ตัวเลข> แบบเดียวกับ phone-auto-login (ล็อกอินด้วยเบอร์ครั้งหน้าหลอมแถวเดิม)', () => {
    expect(mig).toContain("v_id := 'cust-' || right(regexp_replace(v_e164, '\\D', '', 'g'), 14);")
    expect(mig).toContain("WHEN v_norm ~ '^0[0-9]{9}$' THEN '+66' || substr(v_norm, 2)")
    const pal = read('supabase/functions/phone-auto-login/index.ts')
    expect(pal).toContain('cust-${phone.replace(/\\D/g, \'\').slice(-14)}')
    expect(mig).toContain('public.referral_normalize_phone(c.phone) = v_norm')
  })
  it('หนังสือเบอร์: แถวรอพิกัด 1 แถว/เบอร์ + ประกอบพิกัดลงแถวเดิม + ไม่นับซ้ำออเดอร์เดียว', () => {
    expect(mig).toContain('ON CONFLICT (phone_normalized) WHERE lat5 IS NULL AND lng5 IS NULL')
    expect(mig).toContain('ประกอบพิกัดลงแถว "รอพิกัด" ของเบอร์นี้ (ออเดอร์เดียวกันก่อน)')
    expect(mig).toContain('ORDER BY (last_order_number IS NOT DISTINCT FROM v_order_no) DESC')
    expect(mig).toContain('THEN 0 ELSE 1 END')
    expect(mig).toContain('CREATE OR REPLACE FUNCTION public.record_delivery_place(')
    expect(mig).toContain('v_place_id := public.upsert_delivery_place_core(')
    expect(mig).toContain("IF p_source = 'rider_pod' THEN")
  })
  it('trigger ตั้งแต่สร้างออเดอร์: ที่อยู่สำรอง ชื่อ+เบอร์ (R236) ไม่เก็บเป็นที่อยู่ + source POS=pos_home', () => {
    expect(mig).toContain('v_fallback := btrim(COALESCE(NEW.customer_name, \'\') || \' \' || COALESCE(NEW.customer_phone, \'\'));')
    expect(mig).toContain('IF v_addr IS NOT NULL AND v_addr = v_fallback THEN v_addr := NULL; END IF;')
    expect(mig).toContain("THEN 'pos_home' ELSE 'customer_checkout' END")
    expect(mig).toContain('EXCEPTION WHEN OTHERS THEN')
    expect(mig).toContain("RAISE WARNING 'orders_book_capture skipped for %: %'")
  })
  it('backfill 14 วัน (ออเดอร์ส่งบ้านที่มีเบอร์ ≥ 9 หลัก) — idempotent', () => {
    expect(mig).toContain("o.created_at > now() - interval '14 days'")
    expect(mig).toContain('PERFORM public.register_customer_by_phone(r.customer_phone, r.customer_name);')
    expect(mig).toContain('COMMIT;')
  })
  it('contract test SQL (e2e) ครอบ pending/compose/trigger + ปิดท้าย ROLLBACK', () => {
    const con = read('e2e/contracts_266_customer_pending_place.sql')
    expect(con).toContain('trg_orders_book_capture')
    expect(con).toContain('uq_cdp_phone_pending')
    expect(con).toContain("c.source = 'pos_home'")
    expect(con).toContain('ROLLBACK;')
  })
})

describe('R245 · ดรอปดาวน์โชว์แถวรอพิกัด (สร้างตั้งแต่สร้างออเดอร์)', () => {
  it('ยังไม่มีพิกัด = ป้าย "รอพิกัดไรเดอร์" + label ใช้ชื่อลูกค้า (ไม่แต่งที่อยู่)', () => {
    const pending = toSavedPlaceOptions([row({ address_text: null })])[0]
    expect(isPendingPlaceRow(pending)).toBe(true)
    expect(pending.badge).toContain('รอพิกัดไรเดอร์')
    expect(pending.badge).toContain('จาก POS')
    expect(pending.label).toBe('อรินทร์')
    const withAddr = toSavedPlaceOptions([row({})])[0]
    expect(withAddr.label).toBe('สระดำรงศิลป์')
    expect(withAddr.badge).toContain('รอพิกัดไรเดอร์')
  })
  it('มีพิกัดแล้ว (หลังไรเดอร์ปัก POD) = ไม่มีป้ายรอพิกัด + ป้ายหลักไรเดอร์ส่งถึง', () => {
    const composed = toSavedPlaceOptions([row({ latitude: 18.7888, longitude: 98.9853, source: 'rider_pod' })])[0]
    expect(isPendingPlaceRow(composed)).toBe(false)
    expect(composed.badge).toContain('ไรเดอร์ส่งถึง')
    expect(composed.badge).not.toContain('รอพิกัดไรเดอร์')
    expect(composed.latitude).toBeCloseTo(18.7888, 4)
  })
  it('POS/Checkout ใช้แถวรอพิกัดได้ทันที (เติมชื่อ/ที่อยู่ · พิกัดเฉพาะเมื่อมีจริง)', () => {
    const pos = read('src/pages/admin/AdminPos.tsx')
    expect(pos).toContain('if (!customerName.trim() && latest.customer_name) setCustomerName(latest.customer_name)')
    expect(pos).toContain('if (latest.latitude != null && latest.longitude != null && homeLat == null)')
    const co = read('src/pages/CheckoutPage.tsx')
    expect(co).toContain('if (latest && latest.latitude != null && latest.longitude != null)')
  })
})
