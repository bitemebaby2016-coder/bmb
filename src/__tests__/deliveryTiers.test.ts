// ============================================
// Bite Me Baby — R208 tests: delivery tiers (3.5 / 10 กม.) + zone validation
// ============================================
import { describe, it, expect } from 'vitest'
import {
  classifyDeliveryTier,
  deliveryMethodForTier,
  deliveryTierLabel,
  isFreeShippingEligibleTier,
  validateDeliveryZones,
  EXTERNAL_DELIVERY_METHOD,
  type ZoneInterval,
} from '@/lib/deliveryTiers'

describe('R208-1 · classifyDeliveryTier (สเปก 3.5 / 10 กม.)', () => {
  it('≤3.5 กม. = ไทร์ไรเดอร์ร้าน (ขอบรวม)', () => {
    expect(classifyDeliveryTier(0)).toBe('own')
    expect(classifyDeliveryTier(3.4)).toBe('own')
    expect(classifyDeliveryTier(3.5)).toBe('own')
  })
  it('3.5–10 กม. = ไทร์ร้านเรียกไรเดอร์ให้', () => {
    expect(classifyDeliveryTier(3.6)).toBe('external')
    expect(classifyDeliveryTier(5)).toBe('external')
    expect(classifyDeliveryTier(10)).toBe('external')
  })
  it('>10 กม. = รับที่ร้านเท่านั้น', () => {
    expect(classifyDeliveryTier(10.1)).toBe('pickup_only')
    expect(classifyDeliveryTier(20)).toBe('pickup_only')
  })
  it('ใช้ค่าที่แอดมินตั้งเมื่อ config มีค่า (ไม่ยึดตายตัว 3.5/10)', () => {
    expect(classifyDeliveryTier(4, 5, 12)).toBe('own')
    expect(classifyDeliveryTier(11, 5, 12)).toBe('external')
    expect(classifyDeliveryTier(12.1, 5, 12)).toBe('pickup_only')
  })
  it('ค่าผิดปกติ (negative/NaN/undefined) ไม่พัง — fallback ไปค่าเริ่มต้นสเปก', () => {
    expect(classifyDeliveryTier(4, undefined, undefined)).toBe('external')
    expect(classifyDeliveryTier(4, NaN, -1)).toBe('external')
    expect(classifyDeliveryTier(-2)).toBe('own')
  })
})

describe('R208-2 · method/label/สิทธิ์ส่งฟรีรายไทร์', () => {
  it('own → self_delivery, external → third_party_rider, pickup_only → null (path pickup แยก)', () => {
    expect(deliveryMethodForTier('own')).toBe('self_delivery')
    expect(deliveryMethodForTier('external')).toBe(EXTERNAL_DELIVERY_METHOD)
    expect(deliveryMethodForTier('external')).toBe('third_party_rider')
    expect(deliveryMethodForTier('pickup_only')).toBeNull()
  })
  it('ส่งฟรีใช้ได้เฉพาะไทร์ไรเดอร์ร้าน', () => {
    expect(isFreeShippingEligibleTier('own')).toBe(true)
    expect(isFreeShippingEligibleTier('external')).toBe(false)
    expect(isFreeShippingEligibleTier('pickup_only')).toBe(false)
  })
  it('ป้ายภาษาไทยครบ 3 ไทร์', () => {
    expect(deliveryTierLabel('own')).toContain('ไรเดอร์ร้าน')
    expect(deliveryTierLabel('external')).toContain('เรียกไรเดอร์')
    expect(deliveryTierLabel('pickup_only')).toContain('รับที่ร้าน')
  })
})

const Z = (partial: Partial<ZoneInterval>): ZoneInterval => ({
  min_distance_km: 0, max_distance_km: 3.5, fee: 25, is_active: true, ...partial,
})

describe('R208-3 · validateDeliveryZones (บันทึกทั้งตารางต้องไม่มีช่วงว่าง/ทับซ้อน)', () => {
  it('ชุดโซนมาตรฐาน 0–3.5 / 3.5–10 ผ่าน', () => {
    expect(validateDeliveryZones([Z({}), Z({ min_distance_km: 3.5, max_distance_km: 10, fee: 45 })])).toEqual([])
  })
  it('ช่วงว่างระหว่างโซนถูกจับได้', () => {
    const errs = validateDeliveryZones([Z({}), Z({ min_distance_km: 4, max_distance_km: 10 })])
    expect(errs.some((e) => e.includes('ช่วงว่าง'))).toBe(true)
  })
  it('โซนแรกไม่เริ่มที่ 0 ถูกจับได้', () => {
    const errs = validateDeliveryZones([Z({ min_distance_km: 1 })])
    expect(errs.some((e) => e.includes('เริ่มที่ 0'))).toBe(true)
  })
  it('โซนทับซ้อนถูกจับได้', () => {
    const errs = validateDeliveryZones([Z({}), Z({ min_distance_km: 3, max_distance_km: 10 })])
    expect(errs.some((e) => e.includes('ทับซ้อน'))).toBe(true)
  })
  it('ค่าผิดรายแถว (fee ติดลบ / max ไม่มากกว่า min) ถูกจับได้', () => {
    expect(validateDeliveryZones([Z({ fee: -5 })]).length).toBeGreaterThan(0)
    expect(validateDeliveryZones([Z({ max_distance_km: 0 })]).length).toBeGreaterThan(0)
  })
  it('โซนปิดอยู่ไม่ร่วมตรวจความต่อเนื่อง (ปิดชั่วคราวได้)', () => {
    const errs = validateDeliveryZones([
      Z({ is_active: false }),
      Z({ min_distance_km: 0, max_distance_km: 10 }),
    ])
    expect(errs).toEqual([])
  })
})
