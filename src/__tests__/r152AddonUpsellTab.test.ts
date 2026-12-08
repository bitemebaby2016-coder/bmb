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

  it('ฝั่งลูกค้า: OrderBuilder ใช้หัวข้อ config + Cross-sell ใช้ allowlist', () => {
    expect(modalSrc).toContain('upsellCfg.title')
    expect(modalSrc).toContain('pickRecommendations(product, catalog, c.maxItems, c)')
    expect(stripSrc).toContain('crossSellDecision(upsell, id)')
  })
})