// ============================================
// Bite Me Baby — R199 tests: ศูนย์ขนส่ง + ส่งฟรีครบยอดบังคับใช้จริง
// 1) migration 255: compute_delivery_fee มี waiver (enforced + subtotal ถึงเกณฑ์ => 0)
//    และ create_order ส่ง v_subtotal ให้ตัวคิดค่าส่ง (source contract บนไฟล์ SQL)
// 2) ศูนย์ขนส่ง: แท็บ "ตั้งค่าขนส่ง" ใน DeliveryHub + ฟอร์ม delivery_policy (threshold/enforced/Bite Drive)
//    และ AdminSettings ชี้ไปศูนย์ขนส่ง
// 3) client preview: fetchServerDeliveryFee ส่ง p_subtotal + CheckoutPage ส่งยอดตะกร้า
// ============================================
import { describe, it, expect } from 'vitest'
import migrationSrc from '../../supabase/migrations/255_free_shipping_enforced.sql?raw'
import panelSrc from '../components/admin/DeliveryPolicyPanel.tsx?raw'
import hubsSrc from '../components/admin/AdminHubs.tsx?raw'
import adminSettingsSrc from '../pages/admin/AdminSettings.tsx?raw'
import deliveryFeeApiSrc from '../lib/deliveryFeeApi.ts?raw'
import checkoutSrc from '../pages/CheckoutPage.tsx?raw'

describe('R199-1 · migration 255: ส่งฟรีครบยอดบังคับใช้ที่เซิร์ฟเวอร์', () => {
  it('compute_delivery_fee รับ p_subtotal และคืน 0 เมื่อ enforced + ถึงเกณฑ์', () => {
    expect(migrationSrc).toContain('p_subtotal numeric DEFAULT NULL::numeric')
    expect(migrationSrc).toContain("(v_dp->>'free_shipping_enforced')::boolean")
    expect(migrationSrc).toContain("p_subtotal >= (v_dp->>'free_shipping_threshold')::numeric")
    // waiver อยู่หลัง radius gate (เกินรัศมีส่งเองยังบล็อกเหมือนเดิม) และก่อน zone lookup
    const waiverAt = migrationSrc.indexOf('R199 FREE-SHIPPING RULE')
    const radiusAt = migrationSrc.indexOf('SELF_DELIVERY_EXCEEDS_5KM_LIMIT')
    const zoneAt = migrationSrc.indexOf('SELECT fee INTO v_fee')
    expect(waiverAt).toBeGreaterThan(radiusAt)
    expect(waiverAt).toBeLessThan(zoneAt)
  })

  it('RPC preview ส่งต่อ p_subtotal และ create_order ส่งยอดรวมก้อนให้ตัวคิดค่าส่ง', () => {
    expect(migrationSrc).toContain('p_branch_id, p_subtotal')
    expect(migrationSrc).toContain('NULL::text, v_subtotal')
  })

  it('signature เก่าถูก drop หลังสร้างใหม่ + grant ชุดใหม่ครบ', () => {
    expect(migrationSrc).toContain('DROP FUNCTION IF EXISTS public.compute_delivery_fee(numeric, numeric, text, integer, numeric, text)')
    expect(migrationSrc).toContain('GRANT EXECUTE ON FUNCTION public.compute_delivery_fee(numeric, numeric, text, integer, numeric, text, numeric)')
  })

  it('ค่าเริ่มต้นปลอดภัย: ไม่ส่ง subtotal = ไม่ลด (default OFF ทางอ้อม)', () => {
    expect(migrationSrc).toContain('IF p_subtotal IS NOT NULL')
    expect(migrationSrc).toContain('COALESCE((v_dp->>\'free_shipping_enforced\')::boolean, false)')
  })
})

describe('R199-2 · ศูนย์ขนส่ง: แท็บตั้งค่าขนส่งผูก delivery_policy ชุดเดียว', () => {
  it('DeliveryHub มีแท็บศูนย์ขนส่ง (R208 ยุบ policy+โซนหน้าเดียว) เป็นแท็บแรก', () => {
    expect(hubsSrc).toContain("key: 'center'")
    expect(hubsSrc).toContain('DeliveryHubPage')
    expect(hubsSrc).toContain('ศูนย์ขนส่ง')
  })

  it('ฟอร์มบันทึก threshold/enforced/Bite Drive ลง delivery_policy แบบ merge (ไม่ทับคีย์อื่น)', () => {
    expect(panelSrc).toContain('data-testid="delivery-policy-panel"')
    expect(panelSrc).toContain('data-testid="free-shipping-threshold"')
    expect(panelSrc).toContain('data-testid="free-shipping-enforced"')
    expect(panelSrc).toContain('data-testid="bite-drive-enabled"')
    expect(panelSrc).toContain('data-testid="bite-drive-radius"')
    // R208: เพดานสูงสุดแทน markup % (เลิกบวกเพิ่ม — ราคาโซนเป๊ะ ๆ) + ซิงก์รัศมีไปสาขาหลัก
    expect(panelSrc).toContain('data-testid="max-service-radius"')
    expect(panelSrc).not.toContain('data-testid="tier2-markup"')
    expect(panelSrc).toContain('max_service_km: policy.maxServiceKm')
    expect(panelSrc).toContain("from('branches')")
    expect(panelSrc).toContain("setBusinessSetting('delivery_policy', merged)")
    expect(panelSrc).toContain('...(s.delivery_policy ?? {})')
  })

  it('AdminSettings ชี้ไปศูนย์ขนส่งแท็บตั้งค่าขนส่ง', () => {
    expect(adminSettingsSrc).toContain('ไปที่ศูนย์ขนส่ง')
    expect(adminSettingsSrc).toContain('เงื่อนไขส่งฟรี')
  })
})

describe('R199-3 · preview ตรงกับตอนสั่งจริง (ส่งยอดรวมให้ RPC)', () => {
  it('fetchServerDeliveryFee ส่ง p_subtotal และ CheckoutPage ส่ง subtotal ตะกร้า', () => {
    expect(deliveryFeeApiSrc).toContain('p_subtotal: params.subtotal ?? null')
    expect(checkoutSrc).toContain('subtotal,')
    expect(checkoutSrc).toContain('fetchServerDeliveryFee({')
  })
})
