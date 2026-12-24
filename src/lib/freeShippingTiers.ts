// ============================================
// Bite Me Baby — Free-shipping tiers (client mirror) — R222
// ============================================
// Client ใช้ helper กลางชุดเดียวกับ EF (_shared/freeShippingTiers.ts) ห้าม copy ตรรกะซ้ำ
// จุดนี้เป็นแค่ตัวแปลง DeliveryConfig → ฟอร์มกลางของ helper
// ============================================

import {
  resolveFreeShippingTiers,
  describeFreeShippingTiers,
  type FreeShippingTier,
} from '../../supabase/functions/_shared/freeShippingTiers.ts'
import type { DeliveryConfig } from '@/config/platformConfig'

export { isFreeShippingAt, nextFreeShippingTier } from '../../supabase/functions/_shared/freeShippingTiers.ts'
export type { FreeShippingTier } from '../../supabase/functions/_shared/freeShippingTiers.ts'

/** pure — ชั้นส่งฟรีที่เปิดใช้จริงจาก config ปัจจุบัน (แอดมินตั้ง — ไม่ตั้งชั้นแคบ = ชั้นเดียว) */
export function freeShippingTiersFromConfig(d: DeliveryConfig): FreeShippingTier[] {
  return resolveFreeShippingTiers({
    threshold: d.freeShippingThreshold,
    radiusKmWide: d.freeShippingRadiusKmWide,
    thresholdNarrow: d.freeShippingThresholdNarrow,
    radiusKmNarrow: d.freeShippingRadiusKmNarrow,
    shopRadiusKm: d.biteDriveMaxDistanceKm,
  })
}

/** pure — ประโยคกติกาส่งฟรีสำหรับแสดงลูกค้า (เกณฑ์เดียว = แบบเดิมเป๊ะ · 2 ชั้น = บอกทั้งคู่พร้อมระยะ) */
export function describeFreeShippingFromConfig(d: DeliveryConfig): string {
  if (!d.freeShippingEnforced) return 'ขณะนี้ร้านยังไม่เปิดใช้โปรส่งฟรี (ห้ามสัญญาส่งฟรีกับลูกค้า)'
  return describeFreeShippingTiers(freeShippingTiersFromConfig(d))
}
