// ============================================
// Bite Me Baby — Shared AI Upsell Context (R160/R166, pure, generic)
// ============================================
// สร้างบรรทัด context "เมนูที่แนะนำเพิ่ม" จาก upsell_config ที่แอดมินตั้ง
// (business_settings.upsell_config) เพื่อให้ AI เห็น upsell products จริง
// ไม่ใช่แค่ cross-sell coupon (PRE_ORDER↔SAME_DAY) — ปิดช่องว่าง G7
//
// R166 (Owner 2026-12-01): ย้ายจาก src/lib/aiUpsellContext.ts มา _shared เป็นแหล่งเดียว
//   ใช้ได้ทั้ง client (TalkToBite.composeRealContext) และ server EF
//   (social-ai-worker / social-post-worker) — ข้อมูล AI ทุกช่องทางตรงกัน
//
// R183 (Owner 2026-12-09): cross-date upsell guard — ห้ามแนะนำข้าม SAME_DAY/PRE_ORDER
//   + AI warning เมื่อมีเมนูถูกกรองออก
//
// PURE — ไม่อ่าน DB/ไม่ side effect (caller เป็นคนเรียก getBusinessSettings)
// generic <T> คงชนิด caller (client: Product · server: row ของตัวเอง)
// ราคามาจาก catalog จริง (ห้ามมโน)
// ============================================

import { resolveUpsellProducts, type UpsellConfig, type UpsellProductLike, type OrderMode } from './upsellConfig.ts'

/**
 * คืนบรรทัด UPSELL สำหรับ inject เข้า AI context หรือ '' เมื่อไม่มีอะไรแนะนำ.
 *   - วนสินค้าในตะกร้า → resolveUpsellProducts (auto/manual/perProduct/disabled)
 *   - dedupe ผลลัพธ์ซ้ำ · จำกัด max รายการ
 *   - ราคามาจาก catalog จริง (ห้ามมโน)
 *   - R183: orderMode — กรองข้ามโหมด + AI warning ถ้ามีเมนูถูกซ่อน
 */
export function buildUpsellContext<T extends UpsellProductLike>(
  cartProducts: T[],
  catalog: T[],
  cfg: UpsellConfig | null,
  max = 6,
  orderMode?: OrderMode,
): string {
  if (!cfg || cartProducts.length === 0 || catalog.length === 0) return ''
  const cartIds = new Set(cartProducts.map((p) => p.id))
  const seen = new Set<string>()
  const picks: T[] = []
  // R183: รันทีสองครั้งเพื่อเปรียบเทียบ — ครั้งที่ 1 ไม่กรองโหมด (สำหรับ warning), ครั้งที่ 2 กรอง
  const picksUnfiltered: T[] = []
  const seenUnfiltered = new Set<string>()
  for (const p of cartProducts) {
    for (const rec of resolveUpsellProducts(p, catalog, cfg, max)) {
      if (!rec || rec.id === p.id || cartIds.has(rec.id) || seenUnfiltered.has(rec.id)) continue
      seenUnfiltered.add(rec.id)
      picksUnfiltered.push(rec)
    }
    // R183: ครั้งที่ 2 — กรองตาม orderMode (ถ้าระบุ)
    if (orderMode) {
      for (const rec of resolveUpsellProducts(p, catalog, cfg, max, orderMode)) {
        if (!rec || rec.id === p.id || cartIds.has(rec.id) || seen.has(rec.id)) continue
        seen.add(rec.id)
        picks.push(rec)
      }
    } else {
      // ไม่มี orderMode = ใช้ unfiltered ทั้งหมด
      for (const rec of picksUnfiltered) {
        if (!seen.has(rec.id)) {
          seen.add(rec.id)
          picks.push(rec)
        }
      }
    }
  }
  if (picks.length === 0) return ''
  const list = picks
    .slice(0, max)
    .map((p) => `${p.name} ${p.price}฿`)
    .join(', ')
  let result = (
    '\nUPSELL (เมนูที่แนะนำเพิ่มตามที่แอดมินตั้ง — เสนอเมื่อลูกค้ากำลังสั่งหรือชวนสั่งต่อ ' +
    'ห้ามยัดเยียด ห้ามกดดัน ใช้ข้อมูลจริงจากรายการนี้เท่านั้น): ' +
    list
  )
  // R183: AI warning — ถ้ามีเมนูถูกกรองออกเพราะข้ามโหมด
  if (orderMode && picksUnfiltered.length > picks.length) {
    const hiddenCount = picksUnfiltered.length - picks.length
    const hiddenNames = picksUnfiltered
      .filter((p) => !picks.some((p2) => p2.id === p.id))
      .slice(0, 3)
      .map((p) => p.name)
      .join(', ')
    result += `\n⚠️ BITE_WARNING: มีเมนูแนะนำอีก ${hiddenCount} รายการ (${hiddenNames}${hiddenCount > 3 ? '...' : ''}) เป็นโหมด${orderMode === 'SAME_DAY' ? 'พรีออเดอร์' : 'เซมเดย์'} ถูกซ่อนไว้ — หากลูกค้าถาม ให้บอกว่า "เมนูนี้เป็น${orderMode === 'SAME_DAY' ? 'พรีออเดอร์' : 'เซมเดย์'} วันจัดส่งต่างกัน จะสั่งแยกไหมครับ?"`
  }
  return result
}