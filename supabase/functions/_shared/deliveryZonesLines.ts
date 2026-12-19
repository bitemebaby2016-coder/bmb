// ============================================
// Bite Me Baby — Shared delivery zones lines (pure)
// ============================================
// R213 (แผน .kilo/plans/1797482232327-ai-customer-context-plan Rev 2 — Task 1):
// AI ทุกตัว (web chat / FB / Messenger / LINE) ตอบ "เช็คระยะ/ค่าส่ง" จากตาราง
// `delivery_zones` จริงที่แอดมินตั้งเสมอ — ZERO-FAKE ห้ามเดาค่าส่งเอง
//   - zones = null  (ดึงตารางล้มเหลว) → บอกตามจริงว่าดึงไม่ได้ + ห้ามเดา
//   - zones = []    → ไม่มีโซนเปิดใช้ → แนะนำรับที่ร้าน
//   - มีโซน         → ตารางโซนเรียงตาม min_distance_km + QUOTE ตามระยะ (ถ้ามีพิกัด)
//   - ระยะไม่ตรงโซนใด → "อยู่นอกพื้นที่บริการ" (mirror R208: เกินเพดาน = รับที่ร้าน)
// และเมื่อมีพิกัดลูกค้า (web chat เท่านั้น) → คำนวณ QUOTE ต่อเรียก (D2: แยกนอก cache)
//
// ไฟล์นี้ PURE ล้วน (ไม่ import supabase/Deno) — ใช้ร่วม client (Vite) + EF (Deno)
// pattern เดียวกับ storeStatusLines.ts (aiDbContext import แบบ ../../supabase/...,
// shopContext import แบบ ./)
//
// ความจริงเรื่องราคา: authority อยู่ที่ `compute_delivery_fee_rpc` ฝั่ง server
// (migration 020/255) — บล็อกนี้เป็น "ข้อมูลเพื่อตอบคำถาม" เท่านั้น ไม่ใช่ตัวคิดเงิน
// ============================================

export interface ZoneRow {
  name: string
  min_distance_km: number | string | null
  max_distance_km: number | string | null
  fee: number | string | null
  is_active: boolean | null
}

/** แปลงเป็นเลขจริง (null เมื่อค่าเสีย/ว่าง — ห้ามเดา; Number(null)=0 หลอก ต้องกันก่อน) */
function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

/** รูปแบบเลขกระชับ: 0 → "0" · 3.5 → "3.5" · 10 → "10" (ไม่มี .0 ท้าย) */
function fmtKm(n: number): string {
  return String(Math.round(n * 10) / 10)
}

/** รูปแบบเงินกระชับ: 25 → "25" · 25.5 → "25.5" */
function fmtFee(n: number): string {
  return String(Math.round(n * 100) / 100)
}

/**
 * บรรทัด QUOTE ตามระยะที่คำนวณจากพิกัดลูกค้า (D2 — เรียกต่อเรียก แยกนอก cache)
 * คืน [] เมื่อ: ไม่มีข้อมูลโซน (null) / ระยะไม่ valid / ระยะไม่ตรงโซนใด
 * ระยะที่ไม่ตรงโซนใด = นอกพื้นที่บริการ (R208) — ตัวเรียกต้องใช้
 * buildDeliveryZonesLines(zones, distanceKm) แทนถ้าต้องการบรรทัด "นอกพื้นที่" ด้วย
 */
export function buildDeliveryQuoteLines(
  zones: ZoneRow[] | null | undefined,
  distanceKm: number | null | undefined,
): string[] {
  const d = num(distanceKm)
  if (zones === null || zones === undefined || d === null || d < 0) return []
  // เลือกโซนแรกที่ครอบระยะ (เรียงตาม max ก่อน — mirror zoneFeeForDistance)
  const zone = zones
    .filter((z) => z.is_active !== false)
    .map((z) => ({ z, min: num(z.min_distance_km), max: num(z.max_distance_km), fee: num(z.fee) }))
    .filter((r) => r.min !== null && r.max !== null && r.fee !== null && d >= r.min && d <= r.max)
    .sort((a, b) => (a.max as number) - (b.max as number))[0]
  if (!zone) return []
  return [
    `DELIVERY QUOTE (ตามพิกัดลูกค้าปัจจุบัน): ระยะ ${d.toFixed(1)} กม. → โซน "${zone.z.name}" → ค่าส่ง ${fmtFee(zone.fee as number)}฿`,
  ]
}

/**
 * บล็อก "DELIVERY SERVICE" สำหรับ context AI ทุกช่องทาง
 * - zones = null → ดึงล้มเหลว (ZERO-FAKE: บอกตามจริง ห้ามเดาค่าส่ง)
 * - [] → ไม่มีโซนเปิดใช้ (แนะนำรับที่ร้าน)
 * - ปกติ → ตารางโซนเรียงตาม min_distance_km (แถวเลขเสีย/ปิดใช้ถูกข้าม)
 * - distanceKm (เมื่อมีพิกัดลูกค้า) → +บรรทัด QUOTE หรือ "นอกพื้นที่บริการ"
 */
export function buildDeliveryZonesLines(
  zones: ZoneRow[] | null | undefined,
  distanceKm?: number | null,
): string[] {
  if (zones === null || zones === undefined) {
    return ['DELIVERY SERVICE: ยังดึงข้อมูลค่าส่งไม่ได้ — ห้ามเดาค่าส่ง ให้แนะนำเช็คที่หน้าร้าน']
  }

  const valid = zones
    .filter((z) => z.is_active !== false)
    .map((z) => ({ z, min: num(z.min_distance_km), max: num(z.max_distance_km), fee: num(z.fee) }))
    .filter((r): r is { z: ZoneRow; min: number; max: number; fee: number } =>
      r.min !== null && r.max !== null && r.fee !== null && r.min <= r.max)
    .sort((a, b) => a.min - b.min || a.max - b.max)

  if (valid.length === 0) {
    return ['DELIVERY SERVICE: ขณะนี้ไม่มีโซนจัดส่งเปิดใช้ (แนะนำรับที่ร้าน)']
  }

  const lines = ['DELIVERY SERVICE (โซนค่าส่งจริงจากแอดมิน):']
  for (const r of valid) {
    lines.push(`  - ${fmtKm(r.min)}–${fmtKm(r.max)} กม.: ${fmtFee(r.fee)}฿ (${r.z.name})`)
  }

  const d = num(distanceKm)
  if (d !== null && d >= 0) {
    const quote = buildDeliveryQuoteLines(valid.map((r) => r.z), d)
    if (quote.length > 0) {
      lines.push(...quote)
    } else {
      lines.push(
        `DELIVERY QUOTE: ระยะ ${d.toFixed(1)} กม. — อยู่นอกพื้นที่บริการ (เกินรัศมีส่ง) แนะนำรับที่ร้าน`,
      )
    }
  }
  return lines
}
