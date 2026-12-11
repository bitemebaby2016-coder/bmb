// ============================================
// Bite Me Baby — R152 แท็บ "➕ แอดออน & อัพเซล"
// ล็อกพฤติกรรม: config parse/normalize · auto/manual/perProduct · disabled · max ·
// cross-sell allowlist · ออเดอร์/หน้าร้านอ่านค่าเดียวกัน · deep-link ?edit= · สิทธิ์อ่านอย่างเดียว
// ============================================
import { describe, it, expect } from 'vitest'
import {
  DEFAULT_UPSELL_CONFIG,
  parseUpsellConfig,
  resolveUpsellProducts,
  upsellIdsForProduct,
  crossSellDecision,
  collectAddonGroups,
  type UpsellConfig,
} from '@/lib/upsellConfig'
import { pickRecommendations } from '@/store/orderBuilderStore'
import hubsSrc from '../components/admin/AdminHubs.tsx?raw'
import productsSrc from '../pages/admin/AdminProducts.tsx?raw'
import managerSrc from '../components/admin/AddonUpsellManager.tsx?raw'
import modalSrc from '../components/order/OrderBuilderModal.tsx?raw'
import stripSrc from '../components/cart/AddonCrossSellStrip.tsx?raw'
import type { Product, ProductAddon } from '@/types'

function p(id: string, over: Partial<Product> = {}): Product {
  return {
    id,
    name: id,
    description: '',
    price: 10,
    category_id: 'c1',
    image_url: '',
    is_available: true,
    is_featured: false,
    is_preorder: false,
    prep_minutes: 5,
    sort_order: 0,
    created_at: '',
    addons: [],
    ...over,
  } as Product
}

const catalog: Product[] = [p('main'), p('a', { is_featured: true }), p('b'), p('c', { is_available: false })]

describe('R152-1 · parseUpsellConfig normalize ค่าเก่า/ไม่ครบ', () => {
  it('ไม่มีค่า = default (พฤติกรรมเดิม) และไม่แชร์ reference', () => {
    const a = parseUpsellConfig(null)
    const b = parseUpsellConfig(undefined)
    expect(a).toEqual(DEFAULT_UPSELL_CONFIG)
    expect(a.productIds).toEqual([])
    a.productIds.push('x')
    expect(b.productIds).toEqual([])
    expect(DEFAULT_UPSELL_CONFIG.productIds).toEqual([])
  })

  it('ค่าที่ให้มา normalize ขนาด/โหมด/ตัดค่าว่าง', () => {
    const c = parseUpsellConfig({ mode: 'manual', maxItems: 99, title: '  ', productIds: ['a', '', 3], perProduct: { main: ['b'] } })
    expect(c.mode).toBe('manual')
    expect(c.maxItems).toBe(12)
    expect(c.title).toBe(DEFAULT_UPSELL_CONFIG.title)
    expect(c.productIds).toEqual(['a'])
    expect(c.perProduct).toEqual({ main: ['b'] })
  })
})

describe('R152-2 · resolveUpsellProducts (auto/manual/perProduct/disabled/max)', () => {
  it('auto = สินค้าที่ขายอยู่ทั้งหมด (สินค้าใหม่โผล่เอง) + featured ก่อน + ตัดของปิด', () => {
    const cfg: UpsellConfig = { ...DEFAULT_UPSELL_CONFIG, mode: 'auto' }
    const out = resolveUpsellProducts(catalog[0], catalog, cfg)
    expect(out.map((x) => x.id)).toEqual(['a', 'b'])
  })

  it('manual = เฉพาะ productIds ที่มีอยู่จริง', () => {
    const cfg: UpsellConfig = { ...DEFAULT_UPSELL_CONFIG, mode: 'manual', productIds: ['b', 'ghost'] }
    expect(resolveUpsellProducts(catalog[0], catalog, cfg).map((x) => x.id)).toEqual(['b'])
  })

  it('perProduct มาก่อน และค่าว่าง = ไม่ชวนเลย', () => {
    const cfg: UpsellConfig = { ...DEFAULT_UPSELL_CONFIG, perProduct: { main: [] } }
    expect(upsellIdsForProduct(cfg, 'main')).toEqual([])
    expect(resolveUpsellProducts(catalog[0], catalog, cfg)).toEqual([])
  })

  it('disabledIds ตัดทิ้ง · max จำกัดจำนวน', () => {
    const cfg: UpsellConfig = { ...DEFAULT_UPSELL_CONFIG, disabledIds: ['a'], maxItems: 1 }
    expect(resolveUpsellProducts(catalog[0], catalog, cfg).map((x) => x.id)).toEqual(['b'])
  })

  it('enabled=false = ปิดทั้งระบบ', () => {
    const cfg: UpsellConfig = { ...DEFAULT_UPSELL_CONFIG, enabled: false }
    expect(resolveUpsellProducts(catalog[0], catalog, cfg)).toEqual([])
  })

  it('pickRecommendations กับ config = ผ่าน resolver เดียวกัน', () => {
    const cfg: UpsellConfig = { ...DEFAULT_UPSELL_CONFIG, mode: 'manual', productIds: ['c'] }
    expect(pickRecommendations(catalog[0], catalog, 4, cfg).map((x) => x.id)).toEqual([])
    expect(pickRecommendations(catalog[0], catalog, 4, null).length).toBeGreaterThan(0)
  })
})

describe('R152-3 · cross-sell allowlist (ว่าง = fallback เดิม)', () => {
  const addon = (id: string, over: Partial<ProductAddon> = {}): ProductAddon => ({ id, product_id: 'main', name: id, price: 5, type: 'checkbox', options: ['x'], max_selections: 1, ...over } as ProductAddon)

  it('crossSellDecision คืน null เมื่อไม่มี allowlist', () => {
    expect(crossSellDecision(DEFAULT_UPSELL_CONFIG, 'a1')).toBeNull()
  })

  it('มี allowlist = บังคับ true/false ตายตัว', () => {
    const cfg: UpsellConfig = { ...DEFAULT_UPSELL_CONFIG, crossSellAddonIds: ['a1'] }
    expect(crossSellDecision(cfg, 'a1')).toBe(true)
    expect(crossSellDecision(cfg, 'a2')).toBe(false)
  })

  it('collectAddonGroups ข้ามกลุ่มที่ปิด (is_active=false)', () => {
    const prods = [p('main', { addons: [addon('a1'), addon('a2', { is_active: false } as any)] })]
    expect(collectAddonGroups(prods).map((x) => x.addon.id)).toEqual(['a1'])
  })
})

describe('R152-4 · source contract (แท็บเดียว + deep-link + อ่านค่าเดียวกัน)', () => {
  it('MenuHub มีแท็บ addons ป้าย ➕ แอดออน & อัพเซล', () => {
    expect(hubsSrc).toContain("key: 'addons'")
    expect(hubsSrc).toContain('➕ แอดออน & อัพเซล')
    expect(hubsSrc).toContain('<AddonUpsellManager />')
  })

  it('AdminProducts อ่าน ?edit=<id> เพื่อเปิดการ์ดเมนู (ลิงก์จริง)', () => {
    expect(productsSrc).toContain("useSearchParams")
    expect(productsSrc).toContain("searchParams.get('edit')")
    expect(productsSrc).toContain('handleEditProduct(target)')
  })

  it('หน้าแอดมินมีทั้งโซนแอดออน/อัพเซล + ปุ่มบันทึก + โหมดอ่านอย่างเดียว', () => {
    expect(managerSrc).toContain('data-testid="addon-upsell-tab"')
    expect(managerSrc).toContain('data-testid="addon-zone"')
    expect(managerSrc).toContain('data-testid="upsell-zone"')
    expect(managerSrc).toContain('data-testid="addon-manager-save"')
    expect(managerSrc).toContain('data-testid="upsell-save"')
    expect(managerSrc).toContain('data-testid="addon-upsell-readonly"')
    expect(managerSrc).toContain('/admin/products?tab=products&edit=')
  })

  it('R153: ใช้คำว่าแอดออน + ไอคอน ➕ เท่านั้น (ไม่มีท็อปปิ้ง/🧁 ในหน้า UI)', () => {
    const ui = [hubsSrc, managerSrc, modalSrc, stripSrc, productsSrc]
    for (const src of ui) {
      expect(src).not.toContain('ท็อปปิ้ง')
      expect(src).not.toContain('🧁')
    }
    expect(hubsSrc).toContain('➕ แอดออน & อัพเซล')
    expect(managerSrc).toContain('data-testid="upsell-reset"')
  })

  it('ฝั่งลูกค้า: OrderBuilder ใช้หัวข้อ config + ส่งโหมด/ปฏิทินกรองอัพเซล (R197) + Cross-sell ใช้ allowlist', () => {
    expect(modalSrc).toContain('upsellCfg.title')
    expect(modalSrc).toContain('pickRecommendations(product, catalog, c.maxItems, c, { orderMode, scheduleMap })')
    expect(modalSrc).toContain('getProductScheduleMap()')
    expect(modalSrc).toContain('deriveOrderMode(product)')
    expect(stripSrc).toContain('crossSellDecision(upsell, id)')
  })
})

// R197 (Owner 2026-12-11): อัพเซลแนะนำเมนูที่ยังไม่ลงปฏิทินและยังสั่งได้ — เส้นทางหน้าต่างเลือกท็อปปิ้ง
// ไม่เคยส่ง orderMode ให้ตัวกรองข้ามโหมด (R183) และไม่มีการเช็ก menu_schedule เลย
// แก้: resolveUpsellProducts รับ scheduleMap — โหมด PRE_ORDER ต้องมีวันในปฏิทินจึงแนะนำได้
describe('R197 · อัพเซลต้องไม่แนะนำเมนูที่ยังไม่ลงปฏิทิน (calendar guard)', () => {
  const pre = (id: string) =>
    p(id, { available_preorder: true, available_same_day: false, is_preorder: true })
  const sameDay = (id: string) =>
    p(id, { available_preorder: false, available_same_day: true, is_preorder: false })
  const mainPre = pre('mainPre')
  const mainSame = sameDay('mainSame')
  const cat = [mainPre, mainSame, pre('preScheduled'), pre('preNoDate'), sameDay('same1')]

  it('โหมด PRE_ORDER + scheduleMap: เมนูจองล่วงหน้าที่ไม่มีวันในปฏิทินไม่โผล่ · มีวันโผล่', () => {
    const out = resolveUpsellProducts(mainPre, cat, { ...DEFAULT_UPSELL_CONFIG }, 10, 'PRE_ORDER', {
      preScheduled: '2026-12-20',
    })
    const ids = out.map((x) => x.id)
    expect(ids).toContain('preScheduled')
    expect(ids).not.toContain('preNoDate')
    expect(ids).not.toContain('same1') // ข้ามโหมดก็ไม่แนะนำ (R183)
  })

  it('manual mode: รายการที่แอดมินตั้งเองก็โดนกรองปฏิทินเหมือนกัน', () => {
    const cfg = parseUpsellConfig({ mode: 'manual', productIds: ['preNoDate', 'preScheduled'] })
    const out = resolveUpsellProducts(mainPre, cat, cfg, 10, 'PRE_ORDER', { preScheduled: '2026-12-20' })
    expect(out.map((x) => x.id)).toEqual(['preScheduled'])
  })

  it('โหมด SAME_DAY: เมนูส่งวันนี้แนะนำได้โดยไม่ต้องมีวันปฏิทิน · เมนูจองล่วงหน้าถูกกรองออก', () => {
    const out = resolveUpsellProducts(mainSame, cat, { ...DEFAULT_UPSELL_CONFIG }, 10, 'SAME_DAY', {
      preScheduled: '2026-12-20',
    })
    const ids = out.map((x) => x.id)
    expect(ids).toContain('same1')
    expect(ids).not.toContain('preScheduled')
    expect(ids).not.toContain('preNoDate')
  })

  it('pickRecommendations ฝั่งหน้าต่าง (store): ส่ง opts แล้วกรองตรงกัน', () => {
    const out = pickRecommendations(mainPre, cat, 10, { ...DEFAULT_UPSELL_CONFIG }, {
      orderMode: 'PRE_ORDER',
      scheduleMap: { preScheduled: '2026-12-20' },
    })
    expect(out.map((x) => x.id)).toEqual(['preScheduled'])
  })

  it('backward compat: ไม่ส่ง orderMode/scheduleMap = พฤติกรรมเดิม (ไม่กรองเพิ่ม)', () => {
    const out = resolveUpsellProducts(mainPre, cat, { ...DEFAULT_UPSELL_CONFIG }, 10)
    const ids = out.map((x) => x.id)
    expect(ids).toContain('preNoDate')
    expect(ids).toContain('same1')
  })
})

// R198 (Owner 2026-12-11): แถบ cross-sell ในตะกร้ายังชวนซื้อกลุ่มน้ำจิ้มฟรี (฿0) ที่เป็นของแถมในเมนู
// ของฟรีไม่ใช่อัพเซล — ตัดกลุ่มราคาประสิทธิผล 0 ออกจาก strip (เลือกในหน้าต่างท็อปปิ้งยังได้ตามเดิม)
describe('R198 · cross-sell ไม่ชวนซื้อของฟรี (กลุ่มราคา 0฿)', () => {
  it('source contract: strip ข้ามกลุ่มที่ effectiveAddonPrice <= 0 ก่อนเช็ก allowlist', () => {
    expect(stripSrc).toContain('if (effectiveAddonPrice(a) <= 0) continue')
  })
})