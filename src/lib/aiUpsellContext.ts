// ============================================
// Bite Me Baby — AI Upsell Context (R160)
// ============================================
// สร้างบรรทัด context "เมนูที่แนะนำเพิ่ม" จาก upsell_config ที่แอดมินตั้ง
// (business_settings.upsell_config) เพื่อให้ AI เห็น upsell products จริง
// ไม่ใช่แค่ cross-sell coupon (PRE_ORDER↔SAME_DAY) — ปิดช่องว่าง G7
//
// PURE — ไม่อ่าน DB/ไม่ side effect (caller เป็นคนเรียก getBusinessSettings)
// ใช้ร่วมกับ resolveUpsellProducts (src/lib/upsellConfig.ts) เหมือนหน้าร้าน
// (orderBuilderStore.pickRecommendations → resolveUpsellProducts)
// ============================================

import type { Product } from '@/types'
import { resolveUpsellProducts, type UpsellConfig } from './upsellConfig'

/**
 * คืนบรรทัด UPSELL สำหรับ inject เข้า AI context หรือ '' เมื่อไม่มีอะไรแนะนำ.
 *   - วนสินค้าในตะกร้า → resolveUpsellProducts (auto/manual/perProduct/disabled)
 *   - dedupe ผลลัพธ์ซ้ำ · จำกัด max รายการ
 *   - ราคามาจาก catalog จริง (ห้ามมโน)
 */
export function buildUpsellContext(
  cartProducts: Product[],
  catalog: Product[],
  cfg: UpsellConfig | null,
  max = 6,
): string {
  if (!cfg || cartProducts.length === 0 || catalog.length === 0) return ''
  const cartIds = new Set(cartProducts.map((p) => p.id))
  const seen = new Set<string>()
  const picks: Product[] = []
  for (const p of cartProducts) {
    for (const rec of resolveUpsellProducts(p, catalog, cfg, max)) {
      // ห้ามแนะนำสินค้าที่ลูกค้ามีในตะกร้าแล้ว (resolve auto อาจคืนมา)
      if (!rec || rec.id === p.id || cartIds.has(rec.id) || seen.has(rec.id)) continue
      seen.add(rec.id)
      picks.push(rec)
    }
  }
  if (picks.length === 0) return ''
  const list = picks
    .slice(0, max)
    .map((p) => `${p.name} ${p.price}฿`)
    .join(', ')
  return (
    '\nUPSELL (เมนูที่แนะนำเพิ่มตามที่แอดมินตั้ง — เสนอเมื่อลูกค้ากำลังสั่งหรือชวนสั่งต่อ ' +
    'ห้ามยัดเยียด ห้ามกดดัน ใช้ข้อมูลจริงจากรายการนี้เท่านั้น): ' +
    list
  )
}