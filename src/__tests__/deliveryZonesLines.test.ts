// ============================================
// Bite Me Baby — R213 delivery zones lines (pure helper) tests
// ============================================
// แผน .kilo/plans/1797482232327 — Task 7.1: โซนตรงระยะ / นอกรัศมี /
// null zones (ZERO-FAKE) / บรรทัด QUOTE
// Helper: supabase/functions/_shared/deliveryZonesLines.ts (ชุดเดียวกับ server EF)
// ============================================

import { describe, it, expect } from 'vitest'
import {
  buildDeliveryZonesLines,
  buildDeliveryQuoteLines,
  type ZoneRow,
} from '../../supabase/functions/_shared/deliveryZonesLines.ts'

// โซนจริงตาม seed (deliveryFeeApi.SEEDED_DELIVERY_ZONES — R208): 0–3.5 = 25฿, 3.5–10 = 45฿
// ตัวเลขในเทสนี้เป็น "อินพุตจำลอง" เท่านั้น — โปรดักชันอ่านจากตาราง delivery_zones เสมอ
const zones: ZoneRow[] = [
  { name: 'ในเมือง (ไรเดอร์ร้าน)', min_distance_km: 0, max_distance_km: 3.5, fee: 25, is_active: true },
  { name: 'ไกล (ร้านเรียกไรเดอร์ให้)', min_distance_km: 3.5, max_distance_km: 10, fee: 45, is_active: true },
]

describe('buildDeliveryZonesLines — null zones (ZERO-FAKE)', () => {
  it('zones = null (ดึงล้มเหลว) → ข้อความห้ามเดาค่าส่ง ไม่มีบรรทัด QUOTE', () => {
    const lines = buildDeliveryZonesLines(null)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('DELIVERY SERVICE')
    expect(lines[0]).toContain('ห้ามเดาค่าส่ง')
    expect(lines.join('\n')).not.toContain('DELIVERY QUOTE')
  })

  it('zones = null + มี distanceKm → ยังคงห้ามเดา (ไม่มี QUOTE จากข้อมูลว่าง)', () => {
    const lines = buildDeliveryZonesLines(null, 2)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('ห้ามเดาค่าส่ง')
    expect(lines.join('\n')).not.toContain('DELIVERY QUOTE')
  })

  it('zones = undefined ปฏิบัติเหมือน null (ดึงไม่ได้)', () => {
    expect(buildDeliveryZonesLines(undefined)).toEqual(buildDeliveryZonesLines(null))
  })
})

describe('buildDeliveryZonesLines — ไม่มีโซนเปิดใช้', () => {
  it('zones = [] → แนะนำรับที่ร้าน ไม่เดาค่าส่ง', () => {
    const lines = buildDeliveryZonesLines([])
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('ไม่มีโซนจัดส่งเปิดใช้')
    expect(lines[0]).toContain('รับที่ร้าน')
  })
})

describe('buildDeliveryZonesLines — ตารางโซนจริงจากแอดมิน', () => {
  it('แสดงหัวบล็อก + บรรทัดต่อโซนเรียงตาม min_km (ไม่ hardcode ชื่อโซนในโค้ด)', () => {
    const lines = buildDeliveryZonesLines(zones)
    expect(lines[0]).toBe('DELIVERY SERVICE (โซนค่าส่งจริงจากแอดมิน):')
    expect(lines[1]).toBe('  - 0–3.5 กม.: 25฿ (ในเมือง (ไรเดอร์ร้าน))')
    expect(lines[2]).toBe('  - 3.5–10 กม.: 45฿ (ไกล (ร้านเรียกไรเดอร์ให้))')
  })

  it('เรียงโซนตาม min_distance_km แม้ input สลับลำดับ', () => {
    const lines = buildDeliveryZonesLines([zones[1], zones[0]])
    expect(lines[1]).toContain('0–3.5 กม.')
    expect(lines[2]).toContain('3.5–10 กม.')
  })

  it('ไม่มี distanceKm → ไม่มีบรรทัด QUOTE', () => {
    const text = buildDeliveryZonesLines(zones).join('\n')
    expect(text).not.toContain('DELIVERY QUOTE')
  })

  it('แถวที่ปิดใช้ (is_active=false) และแถวเลขเสียถูกข้าม', () => {
    const messy: ZoneRow[] = [
      { name: 'โซนปิด', min_distance_km: 10, max_distance_km: 20, fee: 99, is_active: false },
      { name: 'โซนเลขเสีย', min_distance_km: 'abc', max_distance_km: 5, fee: 10, is_active: true },
      ...zones,
    ]
    const lines = buildDeliveryZonesLines(messy)
    expect(lines.join('\n')).not.toContain('โซนปิด')
    expect(lines.join('\n')).not.toContain('โซนเลขเสีย')
    expect(lines).toHaveLength(3)
  })
})

describe('buildDeliveryZonesLines — DELIVERY QUOTE ตามระยะ', () => {
  it('ระยะในโซนแรก (2 กม.) → QUOTE โซนในเมือง 25฿', () => {
    const lines = buildDeliveryZonesLines(zones, 2)
    expect(lines[lines.length - 1]).toBe(
      'DELIVERY QUOTE (ตามพิกัดลูกค้าปัจจุบัน): ระยะ 2.0 กม. → โซน "ในเมือง (ไรเดอร์ร้าน)" → ค่าส่ง 25฿',
    )
  })

  it('ระยะในโซนสอง (5 กม.) → QUOTE โซนไกล 45฿', () => {
    const lines = buildDeliveryZonesLines(zones, 5)
    expect(lines[lines.length - 1]).toContain('โซน "ไกล (ร้านเรียกไรเดอร์ให้)"')
    expect(lines[lines.length - 1]).toContain('ค่าส่ง 45฿')
  })

  it('ระยะเกินโซนสุดท้าย (12 กม.) → นอกพื้นที่บริการ + แนะนำรับที่ร้าน (ห้ามเสนอค่าส่ง)', () => {
    const lines = buildDeliveryZonesLines(zones, 12)
    const quote = lines[lines.length - 1]
    expect(quote).toContain('DELIVERY QUOTE: ระยะ 12.0 กม.')
    expect(quote).toContain('อยู่นอกพื้นที่บริการ')
    expect(quote).toContain('รับที่ร้าน')
    expect(quote).not.toContain('ค่าส่ง')
  })

  it('เส้นแบ่งโซน 3.5 กม. → โซนที่ max น้อยกว่าชนะ (mirror zoneFeeForDistance)', () => {
    const lines = buildDeliveryZonesLines(zones, 3.5)
    expect(lines[lines.length - 1]).toContain('โซน "ในเมือง (ไรเดอร์ร้าน)"')
  })

  it('ระยะไม่ valid (NaN/ลบ) → ไม่มีบรรทัด QUOTE', () => {
    expect(buildDeliveryZonesLines(zones, Number.NaN).join('\n')).not.toContain('DELIVERY QUOTE')
    expect(buildDeliveryZonesLines(zones, -1).join('\n')).not.toContain('DELIVERY QUOTE')
  })
})

describe('buildDeliveryQuoteLines — QUOTE แยกต่อเรียก (D2: นอก cache)', () => {
  it('คืน [] เมื่อไม่มีข้อมูลโซน/ระยะ', () => {
    expect(buildDeliveryQuoteLines(null, 2)).toEqual([])
    expect(buildDeliveryQuoteLines(zones, null)).toEqual([])
    expect(buildDeliveryQuoteLines(zones, undefined)).toEqual([])
  })

  it('คืนบรรทัด QUOTE เดียวเมื่อระยะตรงโซน', () => {
    const lines = buildDeliveryQuoteLines(zones, 8)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('ระยะ 8.0 กม.')
    expect(lines[0]).toContain('ค่าส่ง 45฿')
  })

  it('คืน [] เมื่อระยะอยู่นอกทุกโซน (ตัวเรียกจัดการข้อความนอกพื้นที่เอง)', () => {
    expect(buildDeliveryQuoteLines(zones, 15)).toEqual([])
  })
})
