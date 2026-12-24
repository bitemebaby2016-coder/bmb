// ============================================
// Bite Me Baby — Free-shipping tiers (pure) — R222
// ============================================
// Owner 2026-12-23 (ยืนยันตัวเลือก A): ส่งฟรี 2 ชั้นที่แอดมินปรับได้ทั้งยอดและระยะ
//   ชั้นแคบ:  สั่งครบ free_shipping_threshold_narrow (เช่น 150฿) → ส่งฟรีเฉพาะระยะ <=
//             free_shipping_radius_km_narrow (เช่น 2.5 กม.)
//   ชั้นกว้าง: สั่งครบ free_shipping_threshold (เช่น 199฿) → ส่งฟรีถึงระยะ <=
//             free_shipping_radius_km_wide (= รัศมีไรเดอร์ร้าน หรือค่าที่แอดมินตั้ง)
// กฎ backward-compatible: ไม่ตั้งชั้นแคบ (ค่า null/undefined) = พฤติกรรมเก่าเป๊ะ
// (เกณฑ์เดียว free_shipping_threshold ถึง bite_drive_radius_km — R199/R208)
// ไฟล์นี้ PURE ล้วน ไม่ hardcode ตัวเลขขาย — ทุกค่ามาจาก delivery_policy ที่ผู้เรียกส่งมา
// ============================================

export interface FreeShippingPolicyInput {
  /** เกณฑ์ชั้นกว้าง (฿) — ค่าเดิม delivery_policy.free_shipping_threshold */
  threshold: number | null | undefined
  /** ระยะชั้นกว้าง (กม.) — ว่าง = ใช้รัศมีไรเดอร์ร้าน */
  radiusKmWide?: number | null | undefined
  /** เกณฑ์ชั้นแคบ (฿) — null/undefined = ไม่เปิดชั้นแคบ */
  thresholdNarrow?: number | null | undefined
  /** ระยะชั้นแคบ (กม.) — ต้องมีคู่กับ thresholdNarrow จึงจะมีผล */
  radiusKmNarrow?: number | null | undefined
  /** รัศมีไรเดอร์ร้าน (กม.) — ค่าเริ่มต้นของชั้นกว้าง */
  shopRadiusKm?: number | null | undefined
}

export interface FreeShippingTier {
  kind: 'narrow' | 'wide'
  threshold: number
  maxDistanceKm: number
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

/** pure — จัดเรียงชั้นส่งฟรีที่เปิดใช้จริง (เรียงแคบ→กว้าง) · ไม่ตั้งชั้นแคบ = มีชั้นกว้างอย่างเดียว
 *  ค่าเสีย/ติดลบ/ระยะ 0 = ตัดชั้นนั้นออก (ห้ามเดา/ห้ามเปิดหลอก) */
export function resolveFreeShippingTiers(p: FreeShippingPolicyInput): FreeShippingTier[] {
  const wideThreshold = num(p.threshold)
  const shopRadius = num(p.shopRadiusKm)
  const wideRadius = num(p.radiusKmWide) ?? shopRadius
  const tiers: FreeShippingTier[] = []
  const narrowThreshold = num(p.thresholdNarrow)
  const narrowRadius = num(p.radiusKmNarrow)
  if (
    narrowThreshold !== null && narrowThreshold >= 0 &&
    narrowRadius !== null && narrowRadius > 0 &&
    wideThreshold !== null && wideThreshold >= 0 &&
    wideRadius !== null && wideRadius > 0 &&
    narrowThreshold < wideThreshold && narrowRadius < wideRadius
  ) {
    tiers.push({ kind: 'narrow', threshold: narrowThreshold, maxDistanceKm: narrowRadius })
  }
  if (wideThreshold !== null && wideThreshold >= 0 && wideRadius !== null && wideRadius > 0) {
    tiers.push({ kind: 'wide', threshold: wideThreshold, maxDistanceKm: wideRadius })
  }
  return tiers.sort((a, b) => a.threshold - b.threshold || a.maxDistanceKm - b.maxDistanceKm)
}

/** pure — ระยะนี้ + ยอดนี้ = ส่งฟรีหรือยัง (ชั้นแคบต้องไม่เกินระยะแคบ) */
export function isFreeShippingAt(
  tiers: readonly FreeShippingTier[],
  distanceKm: number | null | undefined,
  subtotal: number | null | undefined,
): boolean {
  const d = num(distanceKm)
  const s = num(subtotal)
  if (d === null || s === null) return false
  return tiers.some((t) => s >= t.threshold && d <= t.maxDistanceKm)
}

/** pure — เกณฑ์ถัดไปที่ยังขาด (สำหรับข้อความ "อีกกี่บาทส่งฟรี") · ถึงครบทุกชั้นที่ระยะนี้ = null */
export function nextFreeShippingTier(
  tiers: readonly FreeShippingTier[],
  distanceKm: number | null | undefined,
  subtotal: number | null | undefined,
): (FreeShippingTier & { remaining: number }) | null {
  const d = num(distanceKm)
  const s = num(subtotal)
  if (d === null || s === null) return null
  const reachable = tiers.filter((t) => d <= t.maxDistanceKm).sort((a, b) => a.threshold - b.threshold)
  const next = reachable.find((t) => s < t.threshold)
  return next ? { ...next, remaining: next.threshold - s } : null
}

function fmtKm(n: number): string {
  return String(Math.round(n * 10) / 10)
}

function fmtBaht(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100)
}

/** pure — ประโยคกติกาส่งฟรีสำหรับ context AI / ข้อความลูกค้า (ทุกตัวเลขมาจาก policy ที่ส่งมา) */
export function describeFreeShippingTiers(tiers: readonly FreeShippingTier[]): string {
  if (tiers.length === 0) return 'ขณะนี้ร้านยังไม่เปิดใช้โปรส่งฟรี (ห้ามสัญญาส่งฟรีกับลูกค้า)'
  if (tiers.length === 1) {
    const t = tiers[0]
    return `สั่งครบยอด ${fmtBaht(t.threshold)}฿ ขึ้นไป = ส่งฟรี (เฉพาะระยะไม่เกิน ${fmtKm(t.maxDistanceKm)} กม. จากร้าน)`
  }
  const [narrow, wide] = tiers
  return (
    `ส่งฟรี 2 ชั้น: สั่งครบยอด ${fmtBaht(narrow.threshold)}฿ ขึ้นไป = ส่งฟรีเฉพาะระยะไม่เกิน ${fmtKm(narrow.maxDistanceKm)} กม. · ` +
    `สั่งครบยอด ${fmtBaht(wide.threshold)}฿ ขึ้นไป = ส่งฟรีถึงระยะไม่เกิน ${fmtKm(wide.maxDistanceKm)} กม.`
  )
}
