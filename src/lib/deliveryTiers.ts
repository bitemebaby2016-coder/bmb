// ============================================
// Bite Me Baby — Delivery tiers (R208, Owner 2026-12-13)
// ============================================
// สเปกล็อกแล้ว:
//   ระยะ ≤ biteRadiusKm (ค่าเริ่มต้น 3.5 กม.)  = ไรเดอร์ร้านของเรา (Bite Drive, self_delivery)
//                                              — ใช้สิทธิ์ส่งฟรีเมื่อสั่งครบยอดได้
//   biteRadiusKm < ระยะ ≤ maxServiceKm (10)   = ร้านเรียกไรเดอร์นอกให้ (Tier 2, third_party_rider)
//                                              — ค่าส่ง = ราคาโซนที่แอดมินตั้งเป๊ะ ๆ จ่ายตอนสั่งครั้งเดียว
//                                              — ไม่มีสิทธิ์ส่งฟรีของร้าน
//   ระยะ > maxServiceKm                       = นอกพื้นที่จัดส่ง — รับที่ร้านฟรีเท่านั้น
// ค่า bite/max มาจาก config ที่แอดมินตั้ง (delivery_policy ผ่าน platformConfig) —
// ฟังก์ชันนี้ pure ล้วน ๆ ไม่ยิงเครือข่าย และไม่คำนวณราคาขึ้นเอง (ราคาจริงจากโซนฝั่ง server)
export type DeliveryTier = 'own' | 'external' | 'pickup_only'

/** delivery_method ฝั่ง orders สำหรับ Tier 2 (migration 257 เพิ่มเข้า enum) */
export const EXTERNAL_DELIVERY_METHOD = 'third_party_rider' as const

/** ค่าเริ่มต้นตามสเปก R208 — ใช้เมื่อ config ยังไม่ hydrate / ค่าหาย */
export const DELIVERY_TIER_DEFAULTS = { biteRadiusKm: 3.5, maxServiceKm: 10 } as const

function saneRadius(v: number | null | undefined, fallback: number): number {
  const n = v == null ? NaN : Number(v)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

/** แบ่งช่วงระยะทางเป็น 3 ไทร์ตามค่าที่แอดมินตั้ง (ขอบบนรวมในไทร์นั้น) */
export function classifyDeliveryTier(
  distanceKm: number,
  biteRadiusKm?: number | null,
  maxServiceKm?: number | null,
): DeliveryTier {
  const bite = saneRadius(biteRadiusKm, DELIVERY_TIER_DEFAULTS.biteRadiusKm)
  const max = saneRadius(maxServiceKm, DELIVERY_TIER_DEFAULTS.maxServiceKm)
  const d = Number(distanceKm)
  if (!Number.isFinite(d) || d < 0) return 'own'
  if (d <= bite) return 'own'
  if (d <= max) return 'external'
  return 'pickup_only'
}

/** delivery_method ที่ต้องส่งให้ RPC ตามไทร์ (pickup ส่ง 'pickup' ผ่าน path เดิมของ Checkout เอง) */
export function deliveryMethodForTier(tier: DeliveryTier): 'self_delivery' | typeof EXTERNAL_DELIVERY_METHOD | null {
  if (tier === 'own') return 'self_delivery'
  if (tier === 'external') return EXTERNAL_DELIVERY_METHOD
  return null
}

/** ป้ายภาษาไทยของแต่ละไทร์ — ใช้ร่วม Checkout/แอดมิน ไม่ให้ข้อความเพี้ยนคนละชุด */
export function deliveryTierLabel(tier: DeliveryTier): string {
  if (tier === 'own') return 'ไรเดอร์ร้านส่งให้'
  if (tier === 'external') return 'ร้านเรียกไรเดอร์ให้'
  return 'รับที่ร้าน'
}

/** สิทธิ์ส่งฟรีของร้านใช้ได้เฉพาะไทร์ไรเดอร์ร้าน (mirror กฎ server ใน migration 257) */
export function isFreeShippingEligibleTier(tier: DeliveryTier): boolean {
  return tier === 'own'
}

// ---------- โซน: validate สำหรับหน้าแอดมิน (บันทึกทั้งตาราง ปุ่มเดียว) ----------

export interface ZoneInterval {
  id?: string
  name?: string
  min_distance_km: number
  max_distance_km: number
  fee: number
  is_active?: boolean
}

const EPS = 1e-9

/**
 * ตรวจชุดโซนก่อนบันทึก — คืนข้อความ error (ว่าง = ผ่าน).
 * กฎ: ทุกแถว min≥0, max>min, fee≥0 · โซนที่เปิดอยู่ต้องเริ่มที่ 0 กม.
 * และต่อกันสนิท (min ของแถวถัดไป ≤ max ของแถวก่อนหน้า = ชนขอบได้, เกินนั้นคือช่วงว่าง)
 * โซนปิดไม่ร่วมตรวจความต่อเนื่อง (แอดมินปิดไว้ชั่วคราวได้โดยไม่ทำตารางพังทั้งชุด)
 */
export function validateDeliveryZones(zones: ZoneInterval[]): string[] {
  const errors: string[] = []
  zones.forEach((z, i) => {
    const tag = z.name?.trim() ? `"${z.name.trim()}"` : `แถวที่ ${i + 1}`
    if (!Number.isFinite(z.min_distance_km) || z.min_distance_km < 0) errors.push(`${tag}: ระยะเริ่มต้องเป็น 0 ขึ้นไป`)
    if (!Number.isFinite(z.max_distance_km) || z.max_distance_km <= z.min_distance_km) errors.push(`${tag}: ระยะถึงต้องมากกว่าเริ่ม`)
    if (!Number.isFinite(z.fee) || z.fee < 0) errors.push(`${tag}: ค่าส่งต้องเป็น 0 ขึ้นไป`)
  })
  const active = zones
    .filter((z) => z.is_active !== false)
    .slice()
    .sort((a, b) => a.min_distance_km - b.min_distance_km)
  if (active.length > 0) {
    if (active[0].min_distance_km > EPS) {
      errors.push(`โซนแรกต้องเริ่มที่ 0 กม. (ตอนนี้เริ่มที่ ${active[0].min_distance_km} กม. — ช่วง 0–${active[0].min_distance_km} กม. ไม่มีค่าส่ง`)
    }
    for (let i = 1; i < active.length; i++) {
      const prev = active[i - 1]
      const cur = active[i]
      if (cur.min_distance_km < prev.max_distance_km - EPS) {
        errors.push(`โซนทับซ้อนกัน: "${cur.name ?? prev.name ?? i + 1}" เริ่ม ${cur.min_distance_km} กม. ก่อนโซนก่อนหน้า (${prev.name ?? i}) จบที่ ${prev.max_distance_km} กม.`)
      } else if (cur.min_distance_km > prev.max_distance_km + EPS) {
        errors.push(`มีช่วงว่างระหว่างโซน: ${prev.max_distance_km}–${cur.min_distance_km} กม. ไม่มีค่าส่ง`)
      }
    }
  }
  return errors
}
