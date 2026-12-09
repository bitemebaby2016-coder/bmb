// ============================================
// Bite Me Baby — R154: addonCompose (library → products.addons) pure mapping
// ล็อก Data mapping ตามแผน R154: id/name/price/type · options (active, sort_order) ·
//   max_selections override · option_prices (price>0) · is_active (link && group) ·
//   ค่า default ปล่อยว่าง · เรียงตาม link.sort_order · ข้ามลิงก์ตาย
// ============================================
import { describe, it, expect } from 'vitest'
import { composeProductAddons } from '@/lib/addonCompose'
import type { AddonGroup, AddonOption, ProductAddonLink } from '@/types'

function group(over: Partial<AddonGroup> = {}): AddonGroup {
  return {
    id: 'g1', tenant_id: 't', name: 'เพิ่มชีส', type: 'checkbox', price: 15,
    max_selections: 1, promo_price: 0, cost: 0, margin_weight: 0, cross_sell: true,
    max_len: 0, sort_order: 0, is_active: true, ...over,
  } as AddonGroup
}
function opt(over: Partial<AddonOption> = {}): AddonOption {
  return {
    id: 'o1', addon_group_id: 'g1', tenant_id: 't', name: 'ปกติ', price: 0,
    promo_price: 0, cost: 0, margin_weight: 0, sort_order: 0, is_active: true, ...over,
  } as AddonOption
}
function link(over: Partial<ProductAddonLink> = {}): ProductAddonLink {
  return {
    product_id: 'p1', addon_group_id: 'g1', tenant_id: 't', max_selection: -1,
    sort_order: 0, is_active: true, ...over,
  } as ProductAddonLink
}

describe('R154 composeProductAddons — mapping library → JSON', () => {
  it('ข้อมูลว่าง = [] (ไม่พัง)', () => {
    expect(composeProductAddons({ links: [], groups: [], options: [] })).toEqual([])
  })

  it('พื้นฐาน: id/name/price/type/options/max_selections ตรงตามแหล่ง', () => {
    const out = composeProductAddons({
      links: [link()],
      groups: [group({ type: 'radio', price: 20, max_selections: 2 })],
      options: [opt({ name: 'ปกติ' }), opt({ id: 'o2', name: 'พิเศษ', sort_order: 1 })],
    })
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({
      id: 'g1', name: 'เพิ่มชีส', price: 20, type: 'radio',
      options: ['ปกติ', 'พิเศษ'], max_selections: 2,
    })
  })

  it('max_selections: link.max_selection > 0 = override ค่ากลุ่ม', () => {
    const out = composeProductAddons({
      links: [link({ max_selection: 3 })],
      groups: [group({ max_selections: 1 })],
      options: [opt()],
    })
    expect(out[0].max_selections).toBe(3)
  })

  it('option_prices = เฉพาะ option active ที่มี price > 0', () => {
    const out = composeProductAddons({
      links: [link()],
      groups: [group()],
      options: [
        opt({ name: 'ปกติ', price: 0 }),
        opt({ id: 'o2', name: 'ชีสเพิ่ม', price: 5 }),
        opt({ id: 'o3', name: 'ปิด', price: 9, is_active: false }),
      ],
    })
    expect(out[0].options).toEqual(['ปกติ', 'ชีสเพิ่ม'])
    expect(out[0].option_prices).toEqual({ ชีสเพิ่ม: 5 })
  })

  it('is_active = link.is_active && group.is_active (ปิดใดปิดหนึ่ง = false)', () => {
    const a = composeProductAddons({ links: [link({ is_active: false })], groups: [group()], options: [opt()] })
    expect(a[0].is_active).toBe(false)
    const b = composeProductAddons({ links: [link()], groups: [group({ is_active: false })], options: [opt()] })
    expect(b[0].is_active).toBe(false)
    const c = composeProductAddons({ links: [link()], groups: [group()], options: [opt()] })
    expect(c[0].is_active).toBeUndefined()
  })

  it('ค่า default ปล่อยว่าง (promo/cost/weight/max_len/cross_sell=true)', () => {
    const out = composeProductAddons({ links: [link()], groups: [group()], options: [opt()] })
    const j = out[0] as Record<string, unknown>
    expect(j).not.toHaveProperty('promo_price')
    expect(j).not.toHaveProperty('cost')
    expect(j).not.toHaveProperty('margin_weight')
    expect(j).not.toHaveProperty('max_len')
    expect(j).not.toHaveProperty('cross_sell')
  })

  it('ค่าที่ต่างจาก default ถูกเก็บ (promo/cost/weight/max_len/cross_sell=false)', () => {
    const out = composeProductAddons({
      links: [link()],
      groups: [group({ promo_price: 10, cost: 4, margin_weight: 30, max_len: 20, cross_sell: false })],
      options: [opt()],
    })
    expect(out[0]).toMatchObject({ promo_price: 10, cost: 4, margin_weight: 30, max_len: 20, cross_sell: false })
  })

  it('เรียงกลุ่มตาม link.sort_order  (ไม่ขึ้นกับลำดับ input)', () => {
    const out = composeProductAddons({
      links: [link({ addon_group_id: 'gB', sort_order: 2 }), link({ addon_group_id: 'gA', sort_order: 1 })],
      groups: [group({ id: 'gB', name: 'B' }), group({ id: 'gA', name: 'A' })],
      options: [],
    })
    expect(out.map((x) => x.name)).toEqual(['A', 'B'])
  })

  it('R180 tie link.sort_order = เรียงต่อด้วย group.sort_order (กติกาเดียวกับ popover แอดมิน)', () => {
    const out = composeProductAddons({
      links: [link({ addon_group_id: 'gX', sort_order: 0 }), link({ addon_group_id: 'gY', sort_order: 0 })],
      groups: [group({ id: 'gX', name: 'X', sort_order: 9 }), group({ id: 'gY', name: 'Y', sort_order: 2 })],
      options: [],
    })
    expect(out.map((x) => x.name)).toEqual(['Y', 'X'])
  })

  it('ข้ามลิงก์ที่หากลุ่มไม่พบ (ลิงก์ตาย)', () => {
    const out = composeProductAddons({ links: [link({ addon_group_id: 'ghost' })], groups: [group()], options: [opt()] })
    expect(out).toEqual([])
  })

  it('price_range = min/max จากราคาตัวเลือก (โชว์หัวกลุ่มฝั่งลูกค้า +10-15)', () => {
    const out = composeProductAddons({
      links: [link()],
      groups: [group()],
      options: [
        opt({ name: 'ไข่', price: 10 }),
        opt({ id: 'o2', name: 'ชีส', price: 15 }),
        opt({ id: 'o3', name: 'หมู', price: 12 }),
      ],
    })
    expect(out[0].price_range_min).toBe(10)
    expect(out[0].price_range_max).toBe(15)
  })

  it('ไม่มี option_prices = ไม่เขียน price_range (ลูกค้าเห็นราคา effective ของกลุ่ม รองรับโปร)', () => {
    const out = composeProductAddons({ links: [link()], groups: [group()], options: [opt({ price: 0 })] })
    const j = out[0] as Record<string, unknown>
    expect(j).not.toHaveProperty('price_range_min')
    expect(j).not.toHaveProperty('price_range_max')
  })
})