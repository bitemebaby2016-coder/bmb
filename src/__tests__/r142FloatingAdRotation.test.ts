// ============================================
// Bite Me Baby — R142 Floating Ad rotation tests
// Owner 2026-11-29: แสดงทีละ 1 อัน หมุนสลับการ์ดต่อ user (localStorage counter)
// + กรอง dismissed (session) + เลือกดัชนีตามค่าหมุน
// ============================================

import { describe, it, expect, beforeEach } from 'vitest'
import {
  rotationKey,
  readRotationTick,
  bumpRotationTick,
  pickRotationIndex,
  pickVisibleBannerPromos,
  type FloatingBannerPromo,
} from '@/components/home/FloatingAdBanners'

describe('R142 floating ad rotation helpers', () => {
  beforeEach(() => {
    try { localStorage.clear() } catch { /* ignore */ }
    try { sessionStorage.clear() } catch { /* ignore */ }
  })

  it('rotationKey แยกตาม user id (guest เมื่อไม่มี session)', () => {
    expect(rotationKey('user-123')).toBe('bmb_floating_ad_rot:user-123')
    expect(rotationKey(null)).toBe('bmb_floating_ad_rot:guest')
    expect(rotationKey(undefined)).toBe('bmb_floating_ad_rot:guest')
  })

  it('readRotationTick อ่านค่าที่บันทึก + กันค่าเสีย', () => {
    const key = rotationKey('u1')
    expect(readRotationTick(key)).toBe(0) // ยังไม่มี = 0
    bumpRotationTick(key, 7)
    expect(readRotationTick(key)).toBe(7)
    localStorage.setItem(key, 'not-a-number')
    expect(readRotationTick(key)).toBe(0)
    localStorage.setItem(key, '-3')
    expect(readRotationTick(key)).toBe(0)
  })

  it('bumpRotationTick เขียนค่าถัดไปจริง (หมุนทุกครั้งโหลด)', () => {
    const key = rotationKey('u2')
    bumpRotationTick(key, 1)
    bumpRotationTick(key, 2)
    expect(readRotationTick(key)).toBe(2)
  })

  it('pickRotationIndex วนลูปตามความยาว (0,1,2 → 0)', () => {
    expect(pickRotationIndex(0, 3)).toBe(0)
    expect(pickRotationIndex(1, 3)).toBe(1)
    expect(pickRotationIndex(2, 3)).toBe(2)
    expect(pickRotationIndex(3, 3)).toBe(0) // วน
    expect(pickRotationIndex(5, 3)).toBe(2)
  })

  it('pickRotationIndex กันกรณีไม่มีการ์ด/ค่าเสีย', () => {
    expect(pickRotationIndex(0, 0)).toBe(-1)
    expect(pickRotationIndex(2, -1)).toBe(-1)
    // tick ติดลบ (ไม่ควรเกิด) → clamp เป็น 0 อย่างปลอดภัย
    expect(pickRotationIndex(-1, 3)).toBe(0)
  })

  it('pickVisibleBannerPromos กรองการ์ดที่ dismiss แล้ว (session) คงลำดับเดิม', () => {
    const promos: FloatingBannerPromo[] = [
      { id: 'promo-a', title: 'A' },
      { id: 'promo-b', title: 'B' },
      { id: 'promo-c', title: 'C' },
    ]
    sessionStorage.setItem('bmb_banner_dismiss_promo-b', '1')
    const out = pickVisibleBannerPromos(promos, new Set())
    expect(out.map((p) => p.id)).toEqual(['promo-a', 'promo-c'])
  })

  it('pickVisibleBannerPromos กรองซ้ำด้วย state set', () => {
    const promos: FloatingBannerPromo[] = [
      { id: 'promo-a', title: 'A' },
      { id: 'promo-b', title: 'B' },
    ]
    const out = pickVisibleBannerPromos(promos, new Set(['promo-a']))
    expect(out.map((p) => p.id)).toEqual(['promo-b'])
  })
})