// ============================================
// Bite Me Baby — R239 tests (Owner 2026-12-27)
// "รายการในเมนู POS ให้แยกหมวดหมู่เหมือนกับที่มีให้ถูกต้อง รวมถึงแอดออนและ
//  อัพเซลซิ้งให้ถูกต้องทั้งปัจจุบันและที่แอดมินปรับปรุงหรือเพิ่มในอนาคต"
// - หมวด: buildHeadingGroups ตัวเดียวกับ /menu ผ่าน posCatalog (ลำดับหมวด+สินค้า)
//   หมวดปิด/อาร์ไคฟ์/หาย → กลุ่มสำรอง "อื่นๆ" (สินค้าไม่หายจากเครื่องคิดเงิน POS)
// - แอดออน: เปิดขายเท่านั้น + sort_order (ชุดเดียวกับ OrderBuilderModal)
// - อัพเซล: resolveUpsellProducts ตัวเดียวกับเว็บ (โหมดเดียวกัน · พรีต้องมีวันปฏิทิน)
// ============================================
import { describe, it, expect } from 'vitest'
import {
  groupPosProductsByCategory, posCategoryChips, posActiveAddonGroups, resolvePosUpsell,
  POS_FALLBACK_CATEGORY_LABEL, type PosCatalogProductLike,
} from '@/lib/posCatalog'
import { DEFAULT_UPSELL_CONFIG, type UpsellConfig } from '@/lib/upsellConfig'
import type { ProductAddon, ProductCategory } from '@/types'
import adminPosSrc from '@/pages/admin/AdminPos.tsx?raw'

function cat(over: Partial<ProductCategory> = {}): ProductCategory {
  return { id: 'c1', name: 'หมวดทดสอบ', slug: 'test', icon: '', sort_order: 0, is_active: true, ...over } as ProductCategory
}
function prod(over: Partial<PosCatalogProductLike> & { id: string }): PosCatalogProductLike {
  return { name: over.id, price: 50, category_id: 'c1', is_available: true, sort_order: 0, ...over } as PosCatalogProductLike
}
function addon(over: Partial<ProductAddon> = {}): ProductAddon {
  return { id: 'a1', product_id: 'p1', name: 'ท็อปปิ้ง', price: 10, type: 'checkbox', options: ['ไข่'], max_selections: 1, ...over } as ProductAddon
}
function cfg(over: Partial<UpsellConfig> = {}): UpsellConfig {
  return { ...DEFAULT_UPSELL_CONFIG, productIds: [], disabledIds: [], perProduct: {}, crossSellAddonIds: [], ...over }
}

describe('R239 · หมวดหมู่ POS = โครงสร้างหน้าร้าน (buildHeadingGroups)', () => {
  it('ลำดับหัวข้อตาม categoryDisplayRank ของเว็บ ไม่ใช่ sort_order ล้วน', () => {
    const cats = [
      cat({ id: 'drink', name: 'เครื่องดื่ม', slug: 'drink', sort_order: 1 }),
      cat({ id: 'pre', name: 'จองล่วงหน้า / พรีออเดอร์', slug: 'pre', sort_order: 9 }),
      cat({ id: 'same', name: 'ส่งวันนี้ / Same Day', slug: 'same', sort_order: 8 }),
      cat({ id: 'custom', name: 'หมวดแอดมินตั้งใหม่', slug: 'custom', sort_order: 0 }),
    ]
    const prods = [
      prod({ id: 'd1', category_id: 'drink' }),
      prod({ id: 'p1', category_id: 'pre' }),
      prod({ id: 's1', category_id: 'same', sort_order: 2 }),
      prod({ id: 's2', category_id: 'same', sort_order: 1 }),
      prod({ id: 'x1', category_id: 'custom' }),
    ]
    const groups = groupPosProductsByCategory(prods, cats)
    expect(groups.map((g) => g.category?.id)).toEqual(['same', 'pre', 'drink', 'custom'])
    expect(groups[0].products.map((p) => p.id)).toEqual(['s2', 's1'])
    expect(groups[0].label).toContain('ส่งวันนี้')
  })

  it('หมวดปิด/อาร์ไคฟ์/ถูกลบ/ไม่มี category → กลุ่มสำรองท้ายสุด ไม่หายจากจอ POS', () => {
    const cats = [
      cat({ id: 'open', name: 'หมวดเปิด' }),
      cat({ id: 'closed', name: 'หมวดปิด', is_active: false }),
      cat({ id: 'gone', name: 'หมวดอาร์ไคฟ์', archived: true }),
    ]
    const prods = [
      prod({ id: 'a', category_id: 'open' }),
      prod({ id: 'b', category_id: 'closed' }),
      prod({ id: 'c', category_id: 'gone' }),
      prod({ id: 'd', category_id: 'deleted-cat' }),
      prod({ id: 'e', category_id: null }),
    ]
    const groups = groupPosProductsByCategory(prods, cats)
    expect(groups.map((g) => g.category?.id)).toEqual(['open', undefined])
    expect(groups[1].category).toBeNull()
    expect(groups[1].label).toBe(POS_FALLBACK_CATEGORY_LABEL)
    expect(groups[1].products.map((p) => p.id).sort()).toEqual(['b', 'c', 'd', 'e'])
    expect(posCategoryChips(prods, cats).map((c) => c.id)).toEqual(['open', '__pos_fallback__'])
  })

  it('สินค้าอาร์ไคฟ์/ปิดขายไม่เข้ากลุ่มใด (mirror เว็บ)', () => {
    const groups = groupPosProductsByCategory(
      [prod({ id: 'ok' }), prod({ id: 'archived', archived: true }), prod({ id: 'off', is_available: false })],
      [cat({ id: 'c1' })],
    )
    expect(groups).toHaveLength(1)
    expect(groups[0].products.map((p) => p.id)).toEqual(['ok'])
  })

  it('แอดมินเพิ่มหมวดใหม่และย้ายเมนู = โผล่หัวข้อใหม่ทันที (dynamic ไม่แก้โค้ด)', () => {
    const after = groupPosProductsByCategory(
      [prod({ id: 'm1', category_id: 'c-new' })],
      [cat({ id: 'c1', name: 'เดิม' }), cat({ id: 'c-new', name: 'หมวดใหม่ของแอดมิน', sort_order: 5 })],
    )
    expect(after.map((g) => g.category?.id)).toEqual(['c-new'])
    expect(after[0].products.map((p) => p.id)).toEqual(['m1'])
  })
})

describe('R239 · อัพเซล POS = resolver เดียวกับเว็บ (resolveUpsellProducts)', () => {
  const main = prod({ id: 'main', category_id: 'c1', available_same_day: true, available_preorder: false })
  const sameA = prod({ id: 'same-a', category_id: 'c2', available_same_day: true, available_preorder: false })
  const sameB = prod({ id: 'same-b', category_id: 'c2', available_same_day: true, available_preorder: true, is_featured: true })
  const preOnly = prod({ id: 'pre-only', category_id: 'c2', available_same_day: false, available_preorder: true })
  const catalog = [main, sameA, sameB, preOnly]

  it('โหมดเดียวกันเท่านั้น (same-day หลัก → ไม่แนะนำพรีล้วนข้ามโหมด R183)', () => {
    const out = resolvePosUpsell(main, catalog, cfg({ mode: 'auto', maxItems: 4 }), {})
    expect(out.map((p) => p.id)).toContain('same-a')
    expect(out.map((p) => p.id)).not.toContain('pre-only')
    expect(out.map((p) => p.id)).not.toContain('main')
  })

  it('manual = ตามที่แอดมินเลือก + disabledIds ตัด + featured ขึ้นก่อน (กติกาเว็บเป๊ะ)', () => {
    const out = resolvePosUpsell(main, catalog, cfg({ mode: 'manual', productIds: ['same-a', 'same-b'], disabledIds: [] }), {})
    expect(out.map((p) => p.id)).toEqual(['same-b', 'same-a'])
    const cut = resolvePosUpsell(main, catalog, cfg({ mode: 'manual', productIds: ['same-a', 'same-b'], disabledIds: ['same-b'] }), {})
    expect(cut.map((p) => p.id)).toEqual(['same-a'])
  })

  it('perProduct ว่าง = ไม่ชวนเลยสำหรับเมนูนั้น (มี key แม้ array ว่าง)', () => {
    expect(resolvePosUpsell(main, catalog, cfg({ perProduct: { main: [] } }), {})).toEqual([])
  })

  it('ปิดสวิตช์อัพเซลทั้งระบบ (enabled=false) = [] เสมอ', () => {
    expect(resolvePosUpsell(main, catalog, cfg({ enabled: false }), {})).toEqual([])
  })

  it('หลักพรีล้วน: ต้องมีวันในปฏิทิน published จึงแนะนำได้ (R197 guard เดียวกับเว็บ)', () => {
    const preMain = prod({ id: 'pre-main', available_same_day: false, available_preorder: true })
    const preB = prod({ id: 'pre-b', available_same_day: false, available_preorder: true })
    const cat2 = [preMain, preB, sameA]
    expect(resolvePosUpsell(preMain, cat2, cfg())).toEqual([])
    expect(resolvePosUpsell(preMain, cat2, cfg(), {})).toEqual([])
    expect(resolvePosUpsell(preMain, cat2, cfg(), { 'pre-b': '2099-01-15' }).map((p) => p.id)).toEqual(['pre-b'])
  })

  it('สินค้าใหม่ของแอดมินโผล่ใน auto อัตโนมัติ + maxItems จำกัดตาม config', () => {
    const fresh = prod({ id: 'fresh-new', available_same_day: true, available_preorder: false, is_featured: true })
    const out = resolvePosUpsell(main, [...catalog, fresh], cfg({ mode: 'auto', maxItems: 4 }), {})
    expect(out.map((p) => p.id)).toContain('fresh-new')
    expect(resolvePosUpsell(main, catalog, cfg({ mode: 'auto', maxItems: 1 }), {})).toHaveLength(1)
  })
})

describe('R239 · source contract ใน AdminPos (ไม่ hardcode หมวด/รายชื่ออัพเซล)', () => {
  it('โหลดหมวดจากแหล่งเดียวกับแอดมิน + อ่าน upsell_config จาก settings เดิมใน refresh', () => {
    expect(adminPosSrc).toContain('getCategoriesAdmin()')
    expect(adminPosSrc).toContain('parseUpsellConfig((bset as Record<string, unknown> | null)?.[UPSELL_CONFIG_KEY])')
    expect(adminPosSrc).toContain('setCategories(cats ?? [])')
  })

  it('แสดงผลแยกหัวข้อหมวด + ชิปกรอง + ค้นหา (testid ครบสำหรับ LIVE_TEST)', () => {
    expect(adminPosSrc).toContain('data-testid="pos-search"')
    expect(adminPosSrc).toContain('data-testid="pos-category-chips"')
    expect(adminPosSrc).toContain("data-testid={`pos-category-section-${g.category?.id ?? 'fallback'}`}")
    expect(adminPosSrc).toContain('data-testid={`pos-cat-${c.id}`}')
    expect(adminPosSrc).toContain('groupPosProductsByCategory(products, categories)')
    expect(adminPosSrc).toContain('posCategoryChips(products, categories)')
  })

  it('ปฏิทินอัปเซลมาจาก pickNextScheduleDates ชุดเดียวกับเว็บเสมอ', () => {
    expect(adminPosSrc).toContain('pickNextScheduleDates(scheduleRows, bangkokTodayISO())')
    expect(adminPosSrc).toContain('resolvePosUpsell(p, products, upsellCfg, posScheduleMap)')
  })

  it('กล่องแอดออนโชว์อัปเซลด้วยหัวข้อที่แอดมินตั้ง + ปุ่มเพิ่มแยกบรรทัด', () => {
    expect(adminPosSrc).toContain('data-testid="pos-upsell-section"')
    expect(adminPosSrc).toContain('data-testid="pos-upsell-list"')
    expect(adminPosSrc).toContain('data-testid={`pos-upsell-add-${rec.id}`}')
    expect(adminPosSrc).toContain('upsellCfg.title')
    expect(adminPosSrc).toContain('function pickPosUpsell(rec: PosProduct)')
    expect(adminPosSrc).toContain('✨ {upsellCfg.title}')
  })

  it('กลับมาแท็บ POS = รีเฟรชแค็ตตาล็อก (แอดมินแก้ในแท็บอื่นเห็นทันที)', () => {
    expect(adminPosSrc).toContain("document.addEventListener('visibilitychange', onVisible)")
    expect(adminPosSrc).toContain("if (document.visibilityState === 'visible') void refresh()")
  })

  it('หมวดชื่อแปลกที่แอดมินตั้งเองจัดกลุ่มได้โดยไม่แก้โค้ด (dynamic)', () => {
    const groups = groupPosProductsByCategory(
      [prod({ id: 'z', category_id: 'weird-1' })],
      [cat({ id: 'weird-1', name: 'ชื่อหมวดที่ไม่มีในโค้ด', slug: 'weird' })],
    )
    expect(groups[0].label).toContain('ชื่อหมวดที่ไม่มีในโค้ด')
  })
})


describe('R239 · แอดออน POS = ชุดเดียวกับเว็บ', () => {
  it('ข้ามกลุ่มปิดขาย + เรียง sort_order ที่แอดมินตั้ง', () => {
    const p = prod({
      id: 'p1',
      addons: [
        addon({ id: 'b', name: 'B', sort_order: 2 }),
        addon({ id: 'off', is_active: false, sort_order: 0 }),
        addon({ id: 'a', name: 'A', sort_order: 1 }),
      ],
    })
    expect(posActiveAddonGroups(p).map((g) => g.id)).toEqual(['a', 'b'])
  })
  it('ไม่มีกลุ่มเปิดขาย = [] (เพิ่มบรรทัดตรง ๆ)', () => {
    expect(posActiveAddonGroups(prod({ id: 'p1', addons: [addon({ is_active: false })] }))).toEqual([])
    expect(posActiveAddonGroups(prod({ id: 'p2' }))).toEqual([])
  })
})
