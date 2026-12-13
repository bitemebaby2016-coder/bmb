// ============================================
// Bite Me Baby — R208 tests: migration 257 ไทร์จัดส่ง + Checkout ป๊อบอัพ + ศูนย์ขนส่งหน้าเดียว
// (พฤติกรรม pure ของ classify/validate อยู่ที่ deliveryTiers.test.ts — ไฟล์นี้เช็กสัญญา server/UI)
// ============================================
import { describe, it, expect } from 'vitest'
import migrationSrc from '../../supabase/migrations/257_delivery_tiers_r208.sql?raw'
import checkoutSrc from '../pages/CheckoutPage.tsx?raw'
import hubsSrc from '../components/admin/AdminHubs.tsx?raw'
import hubPageSrc from '../components/admin/DeliveryHubPage.tsx?raw'
import zonesPanelSrc from '../components/admin/DeliveryZonesPanel.tsx?raw'

describe('R208-1 · migration 257: server เป็นเจ้าของไทร์ (3.5/10 ไม่ hardcode ใน logic)', () => {
  it('enum เพิ่ม third_party_rider แบบ pattern 127', () => {
    expect(migrationSrc).toContain("ADD VALUE IF NOT EXISTS 'third_party_rider'")
  })
  it('เพดานสูงสุดอ่านจาก delivery_policy.max_service_km (default 10) + เกินเพดานบล็อก', () => {
    expect(migrationSrc).toContain("COALESCE((v_dp->>'max_service_km')::numeric, 10)")
    expect(migrationSrc).toContain('ERR_BEYOND_SERVICE_AREA')
  })
  it('ส่งฟรี waiver จำกัดเฉพาะระยะ ≤ รัศมีไรเดอร์ร้าน', () => {
    expect(migrationSrc).toContain('AND v_dist <= v_radius')
    const waiverAt = migrationSrc.indexOf('R199 FREE-SHIPPING RULE')
    const tierAt = migrationSrc.indexOf('AND v_dist <= v_radius')
    expect(tierAt).toBeGreaterThan(waiverAt)
  })
  it('create core อนุญาต method ใหม่และเลิก hardcode 5.00 ในเงื่อนไข', () => {
    expect(migrationSrc).toContain("'third_party_rider', 'grab_rider'")
    expect(migrationSrc).not.toContain('v_dist <= 5.00')
    expect(migrationSrc).not.toContain('v_dist > 5.00')
    expect(migrationSrc).toContain("COALESCE((v_tier_dp->>'bite_drive_radius_km')::numeric, 3.5)")
  })
  it('ค่าตั้งต้นสเปกถูกเขียนแบบ merge + ปิดโซนเกินเพดานโดยไม่ลบแถว', () => {
    expect(migrationSrc).toContain('"bite_drive_radius_km": 3.5')
    expect(migrationSrc).toContain('"max_service_km": 10')
    expect(migrationSrc).toContain('"tier2_markup_pct": 0')
    expect(migrationSrc).toContain('UPDATE public.delivery_zones SET is_active = false WHERE min_distance_km >= 10')
    expect(migrationSrc).not.toContain('DELETE FROM public.delivery_zones')
  })
  it('record_external_dispatch เป็น admin-only และจด audit (pattern 162)', () => {
    expect(migrationSrc).toContain('CREATE OR REPLACE FUNCTION public.record_external_dispatch')
    expect(migrationSrc).toContain('public.is_admin()')
    expect(migrationSrc).toContain('external_dispatch_recorded')
    expect(migrationSrc).toContain('GRANT EXECUTE ON FUNCTION public.record_external_dispatch(text, text, text, text, numeric)')
  })
})

describe('R208-2 · Checkout: ป๊อบอัพเมื่อเกินรัศมีร้าน + บล็อกเมื่อเกินเพดาน', () => {
  it('มีป๊อบอัพเลือก external/pickup และโน้ตเกินเพดาน', () => {
    expect(checkoutSrc).toContain('data-testid="tier-external-popup"')
    expect(checkoutSrc).toContain('data-testid="tier-choose-external"')
    expect(checkoutSrc).toContain('data-testid="tier-choose-pickup"')
    expect(checkoutSrc).toContain('data-testid="tier-pickup-only-note"')
  })
  it('ค่าส่งไทร์ไกลถามด้วย third_party_rider และตอนสั่งส่ง method ตามไทร์', () => {
    expect(checkoutSrc).toContain('EXTERNAL_DELIVERY_METHOD')
    expect(checkoutSrc).toContain('deliveryMethodForTier(deliveryTier)')
  })
  it('gate ตอนยืนยันสั่ง: เกินเพดานบล็อก + ไทร์ไกลต้องยืนยันในป๊อบอัพก่อน', () => {
    expect(checkoutSrc).toContain("deliveryTier === 'pickup_only'")
    expect(checkoutSrc).toContain("deliveryTier === 'external' && !externalDeliveryAck")
  })
})

describe('R208-3 · ศูนย์ขนส่งหน้าเดียว + โซนบันทึกทั้งตาราง', () => {
  it('DeliveryHub แท็บแรกคือศูนย์ขนส่ง และหน้ารวม policy+โซน', () => {
    expect(hubsSrc).toContain("key: 'center'")
    expect(hubPageSrc).toContain('DeliveryPolicyPanel')
    expect(hubPageSrc).toContain('DeliveryZonesPanel')
    expect(hubPageSrc).toContain('data-testid="delivery-hub-page"')
  })
  it('โซน: ปุ่มบันทึกทั้งหมดปุ่มเดียว + validate ก่อนเขียน + เพิ่ม/ลบ/เปิดปิดแถว', () => {
    expect(zonesPanelSrc).toContain('data-testid="zones-save-all"')
    expect(zonesPanelSrc).toContain('data-testid="zones-add"')
    expect(zonesPanelSrc).toContain('validateDeliveryZones')
    expect(zonesPanelSrc).toContain('data-testid="zones-validation-errors"')
  })
})
