// ============================================
// Bite Me Baby — R239: POS catalog sync helpers (pure)
// ============================================
// Owner 2026-12-27: "รายการในเมนู POS ให้แยกหมวดหมู่เหมือนกับที่มีให้ถูกต้อง
// รวมถึงแอดออนและอัพเซลซิ้งให้ถูกต้องทั้งปัจจุบันและที่แอดมินปรับปรุงหรือเพิ่ม
// ในอนาคต" — POS ต้องอ่านโครงสร้างแค็ตตาล็อกชุดเดียวกับหน้าร้าน:
// - หมวดหมู่: buildHeadingGroups (catalogStructure) — ลำดับหมวดตาม
//   categoryDisplayRank + sort_order ของแอดมิน · หมวดปิด/อาร์ไคฟ์ไม่โชว์
//   หัวข้อว่างซ่อน · สินค้าไม่มีหมวด/หมวดหาย → กลุ่มสำรองท้ายสุด (ห้ามหายจากจอ)
// - แอดออน: กลุ่มเปิดขาย (is_active !== false) เรียง sort_order — กติกาเดียวกับ
//   OrderBuilderModal ฝั่งลูกค้า (products.addons JSON snapshot ที่ compose เขียน)
// - อัพเซล: resolveUpsellProducts (upsellConfig ตัวเดียวกับเว็บ) + โหมดของสินค้า
//   หลัก (deriveOrderMode) + วันในปฏิทิน published — แอดมินแก้ upsell_config
//   แล้ว POS เห็นชุดเดียวกันรอบถัดไป ไม่ hardcode รายชื่อใด ๆ
// Pure = ไม่ fetch เอง · caller โหลดหมวด/ตั้งค่ามาให้ (refresh ของ AdminPos)
// ============================================

import { buildHeadingGroups, categoryDisplayRank, type HeadingGroup } from '@/lib/catalogStructure'
import { resolveUpsellProducts, type UpsellConfig } from '@/lib/upsellConfig'
import { deriveOrderMode } from '@/lib/talkToBite'
import type { Product, ProductAddon, ProductCategory } from '@/types'

/** โครงสินค้าขั้นต่ำที่ POS ต้องใช้จัดหมวด/แอดออน/อัปเซล (PosProduct มีครบหลังเติมฟิลด์) */
export interface PosCatalogProductLike {
  id: string
  name: string
  price: number
  category_id?: string | null
  is_available?: boolean | null
  is_featured?: boolean | null
  archived?: boolean | null
  available_same_day?: boolean | null
  available_preorder?: boolean | null
  is_preorder?: boolean | null
  addons?: ProductAddon[] | null
  /** R239-fix: buildHeadingGroups เรียงในหมวดด้วย sort_order — ต้องมีในโครงขั้นต่ำ */
  sort_order?: number | null
}

export interface PosCatalogGroup<T extends PosCatalogProductLike = PosCatalogProductLike> {
  /** null = กลุ่มสำรอง "อื่นๆ" (สินค้าที่หมวดหาย/ปิด/อาร์ไคฟ์ — ยังขายได้ที่ POS ต้องไม่หายจากจอ) */
  category: ProductCategory | null
  label: string
  products: T[]
}

export const POS_FALLBACK_CATEGORY_LABEL = 'อื่นๆ'

/**
 * จัดกลุ่มสินค้า POS เป็นหัวข้อหมวด — mirror buildHeadingGroups ฝั่งลูกค้าเป๊ะ
 * (หมวดเปิดอยู่+ไม่อาร์ไคฟ์ · เรียง display rank → sort_order · สินค้าเรียง sort_order)
 * ต่างจุดเดียวโดยตั้งใจ: POS ยังต้องขายสินค้าที่หมวดถูกปิด/อาร์ไคฟ์/ถูกลบได้
 * (server เป็นคนตัดสินตอนสร้างออเดอร์เสมอ) จึงไม่ทิ้งลงถังขยะ — เก็บไว้กลุ่มสำรองท้ายสุด
 */
export function groupPosProductsByCategory<T extends PosCatalogProductLike>(
  products: T[],
  categories: ProductCategory[],
): PosCatalogGroup<T>[] {
  const sellable = (products || []).filter((p) => p.is_available !== false && p.archived !== true)
  const groups: HeadingGroup[] = buildHeadingGroups(
    sellable as unknown as Product[],
    categories || [],
  )
  const visible: PosCatalogGroup<T>[] = groups.map((g) => ({
    category: g.category,
    label: `${g.category.icon ? `${g.category.icon} ` : ''}${g.category.name}`,
    products: g.products as unknown as T[],
  }))
  const placed = new Set<string>()
  for (const g of visible) for (const p of g.products) placed.add(p.id)
  const orphans = sellable.filter((p) => !placed.has(p.id))
  if (orphans.length > 0) {
    visible.push({ category: null, label: POS_FALLBACK_CATEGORY_LABEL, products: orphans })
  }
  return visible
}

/** ชิปกรองหมวดของ POS — ชุดเดียวกับที่โชว์จริง (buildHeadingGroups) + กลุ่มสำรองถ้ามีสินค้าหลุดหมวด */
export function posCategoryChips<T extends PosCatalogProductLike>(
  products: T[],
  categories: ProductCategory[],
): Array<{ id: string; label: string }> {
  return groupPosProductsByCategory(products, categories).map((g) => ({
    id: g.category?.id ?? '__pos_fallback__',
    label: g.label,
  }))
}

/** กลุ่มแอดออนที่ขายได้ของสินค้า — เปิดขายเท่านั้น + เรียง sort_order (ชุดเดียวกับเว็บ OrderBuilderModal) */
export function posActiveAddonGroups(p: PosCatalogProductLike): ProductAddon[] {
  const list = Array.isArray(p.addons) ? p.addons : []
  return [...list.filter((a) => a.is_active !== false)].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
  )
}

/**
 * อัพเซลของ POS ต่อสินค้าหลัก 1 ชิ้น — ใช้ resolveUpsellProducts ตัวเดียวกับเว็บ
 * (+ draftGroups เดิมของเว็บใช้ pickRecommendations ซึ่ง wrap ตัวนี้):
 * - cfg ปิด (enabled=false) = [] เสมอ
 * - กรองโหมดเดียวกับสินค้าหลัก (กันข้ามวันแบบ R183)
 * - โหมด PRE_ORDER ต้องมีวันในปฏิทิน published (scheduleMap) — caller ต้องส่งเสมอ
 *   (ไม่ส่ง = ปลอดภัยกว่า: โหมดพรีไม่แนะนำอะไรเลย แทนที่จะเสี่ยงโชว์เมนูที่สั่งไม่ได้)
 */
export function resolvePosUpsell<T extends PosCatalogProductLike>(
  product: T,
  catalog: T[],
  cfg: UpsellConfig,
  scheduleMap?: Record<string, string>,
): T[] {
  if (!product || !cfg?.enabled) return []
  const mode = deriveOrderMode(product as unknown as Product)
  return resolveUpsellProducts(
    product as unknown as Product,
    catalog as unknown as Product[],
    cfg,
    cfg.maxItems,
    mode,
    mode === 'PRE_ORDER' ? (scheduleMap ?? {}) : scheduleMap,
  ) as unknown as T[]
}

/** ลำดับหัวข้อสำรองสำหรับเทสต์/ผู้เรียกที่ต้องการ rank ตรง ๆ (mirror catalogStructure) */
export function posCategoryRank(name: string | null | undefined): number {
  return categoryDisplayRank(name)
}
