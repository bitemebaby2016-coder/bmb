// ============================================
// Bite Me Baby — R151 Add-on / Upsell closure
// ล็อกพฤติกรรมราคา (promo + option_prices + คูณจำนวน) · ข้อความครัว · ORDER LIST 4 บรรทัด ·
// JSON ที่แอดมินตั้ง (option_prices/is_active/cross_sell) · cross-sell เรียงตามกำไรจริง
// ============================================
import { describe, it, expect } from 'vitest'
import {
  resolveAddOnLines,
  addOnLinesFromChoices,
  addOnTotalFor,
  addOnLineTotalFor,
  addonSelectionsPrice,
} from '@/lib/addonDisplay'
import { kitchenItemLines } from '@/lib/kitchenQueueView'
import { stickerFormFields, addonSummaryForPrint } from '@/lib/stickerForm'
import { addonDraftsToJson, toAddonDrafts, emptyAddonGroup } from '@/components/admin/AddonsEditor'
import { sortAddonsByMargin } from '@/lib/addonMarginGuard'
import { serializeCartObject } from '@/lib/cartPersistence'
import type { Product, ProductAddon } from '@/types'

function addon(over: Partial<ProductAddon>): ProductAddon {
  return {
    id: 'ad-1',
    product_id: 'p1',
    name: 'ชีสเพิ่ม',
    price: 15,
    type: 'checkbox',
    options: ['ปกติ', 'ชีสเพิ่ม'],
    max_selections: 2,
    ...over,
  } as ProductAddon
}

function product(addons: ProductAddon[], price = 65): Product {
  return {
    id: 'p1',
    name: 'ข้าวผัด',
    description: '',
    price,
    category_id: 'c1',
    image_url: '',
    is_available: true,
    is_featured: false,
    is_preorder: false,
    prep_minutes: 10,
    sort_order: 0,
    created_at: '',
    addons,
  }
}

describe('R151-1 · ราคา add-on ใช้ promo_price + option_prices (ตรงกับ server)', () => {
  it('promo_price > 0 แทนราคาปกติในบรรทัดที่แสดง', () => {
    const p = product([addon({ id: 'a', price: 15, promo_price: 10, type: 'radio', options: ['ปกติ'], max_selections: 1 })])
    const lines = resolveAddOnLines(p, { addOns: [{ addonId: 'a', selections: ['ปกติ'] }] })
    expect(lines[0].unitPrice).toBe(10)
    expect(lines[0].linePrice).toBe(10)
  })

  it('option_prices ทับราคากลุ่ม และบวกรวมหลายตัวเลือก', () => {
    const a = addon({ id: 'a', price: 0, option_prices: { ชีส: 15, ไข่: 10 } })
    expect(addonSelectionsPrice(a, ['ชีส', 'ไข่'])).toBe(25)
    const p = product([a])
    const lines = resolveAddOnLines(p, { addOns: [{ addonId: 'a', selections: ['ชีส', 'ไข่'] }] })
    expect(lines[0].linePrice).toBe(25)
    expect(lines[0].unitPrice).toBe(12.5)
    expect(lines[0].units).toBe(2)
  })

  it('ตัวเลือกที่ไม่มีราคาใน option_prices = ใช้ราคากลุ่ม (promo รวมอยู่ด้วย)', () => {
    const a = addon({ id: 'a', price: 20, promo_price: 12, option_prices: { พิเศษ: 30 } })
    expect(addonSelectionsPrice(a, ['ปกติ'])).toBe(12)
    expect(addonSelectionsPrice(a, ['พิเศษ'])).toBe(30)
  })
})

describe('R151-2 · ราคาบรรทัดคูณจำนวนสินค้า (ตัวเลขลงตัวในตะกร้า/บิล)', () => {
  it('lineTotal = linePrice × quantity · addOnTotalFor ยังเป็นต่อหน่วย', () => {
    const p = product([addon({ id: 'a', price: 15, type: 'radio', options: ['ชีสเพิ่ม'], max_selections: 1 })])
    const item = { product: p, quantity: 2, customizations: { addOns: [{ addonId: 'a', selections: ['ชีสเพิ่ม'] }] } }
    expect(addOnTotalFor(item)).toBe(15)
    expect(addOnLineTotalFor(item)).toBe(30)
    const lines = resolveAddOnLines(p, item.customizations, item.quantity)
    expect(lines[0].linePrice).toBe(15)
    expect(lines[0].lineTotal).toBe(30)
  })
})

describe('R151-3 · ครัวอ่านแอดออนได้จริง (ไม่ใช่ [object Object])', () => {
  it('kitchenItemLines แสดงชื่อกลุ่ม + ตัวเลือก + โน้ต', () => {
    const o = {
      order_number: 'X1',
      items: [
        {
          product_id: 'p1',
          product_name: 'ข้าวผัด',
          quantity: 1,
          unit_price: 65,
          customizations: { addOns: [{ addonId: 'a', addonName: 'ชีสเพิ่ม', selections: ['ชีสเพิ่ม'], note: 'ไม่ใส่หอม' }] },
        },
      ],
    }
    const line = kitchenItemLines(o as any)[0]
    expect(line.addonText).toContain('ชีสเพิ่ม')
    expect(line.addonText).toContain('ไม่ใส่หอม')
    expect(line.addonText).not.toContain('[object Object]')
  })
})

describe('R151-4 · ORDER LIST พิมพ์ชื่อ+จำนวนเท่านั้น (R240 supersede — รายละเอียดแอดออนไม่พิมพ์ลงสติกเกอร์)', () => {
  const base = {
    order_number: 'BMB-1',
    total_amount: 100,
    payment_method: 'promptpay_qr',
    delivery_method: 'pickup',
    order_mode: 'SAME_DAY',
    items: [
      {
        product_name: 'ข้าวผัด',
        quantity: 1,
        unit_price: 65,
        customizations: { addOns: [{ addonId: 'a', addonName: 'ชีสเพิ่ม', selections: ['ชีสเพิ่ม'] }] },
      },
      { product_name: 'ไข่ดาว', quantity: 1, unit_price: 10, customizations: {} },
    ],
  }

  it('R240: เหลือชื่อไอเท็ม xจำนวน (ไม่มีรายละเอียดแอดออน) และไม่เกิน 4 บรรทัด', () => {
    const f = stickerFormFields(base as any, new Date('2026-11-30T01:00:00+07:00'))
    expect(f.orderListLines.length).toBeLessThanOrEqual(4)
    expect(f.orderListLines.join(' ')).toContain('ข้าวผัด x1')
    expect(f.orderListLines.join(' ')).toContain('ไข่ดาว x1')
    // รายละเอียดแอดออนยังอยู่ใน order_items/customizations (kitchenItemLines อ่านได้ — R151-3) แค่ไม่พิมพ์ลงสติกเกอร์
    expect(f.orderListLines.join(' ')).not.toContain('ชีสเพิ่ม')
  })

  it('addonSummaryForPrint คืนข้อความว่างเมื่อไม่มี addOns', () => {
    expect(addonSummaryForPrint({})).toBe('')
    expect(addonSummaryForPrint(null)).toBe('')
    expect(addonSummaryForPrint({ addOns: [] })).toBe('')
  })
})

describe('R151-5 · JSON ที่แอดมินตั้ง (เพิ่ม/ลบ/ปิด/ราคาต่อตัวเลือก) ไม่มีฮาร์ดโค้ด', () => {
  it('option_prices เฉพาะตัวเลือกที่มีจริง + is_active/cross_sell=false + max_len', () => {
    const d = emptyAddonGroup()
    d.name = 'แอดออน'
    d.type = 'checkbox'
    d.options = ['ปกติ', 'ชีสเพิ่ม']
    d.option_prices = { ปกติ: 0, ชีสเพิ่ม: 15, ตัวเลือกที่ลบแล้ว: 99 }
    d.is_active = false
    d.cross_sell = false
    const json = addonDraftsToJson([d])
    expect(json[0].option_prices).toEqual({ ชีสเพิ่ม: 15 })
    expect(json[0].is_active).toBe(false)
    expect(json[0].cross_sell).toBe(false)
    expect(json[0].name).toBe('แอดออน')
  })

  it('toAddonDrafts อ่านค่าที่บันทึกแล้วกลับเข้าฟอร์มได้ครบ', () => {
    const drafts = toAddonDrafts([
      { id: 'a', name: 'x', price: 5, type: 'text', options: [], max_selections: 1, option_prices: { a: 7 }, is_active: false, cross_sell: false, max_len: 40 },
    ])
    expect(drafts[0].option_prices).toEqual({ a: 7 })
    expect(drafts[0].is_active).toBe(false)
    expect(drafts[0].cross_sell).toBe(false)
    expect(drafts[0].max_len).toBe(40)
  })

  it('ค่าเริ่มต้น = เปิดขาย + โชว์ cross-sell (ไม่ต้องตั้งทุกครั้ง)', () => {
    const d = emptyAddonGroup()
    expect(d.is_active).toBe(true)
    expect(d.cross_sell).toBe(true)
  })
})

describe('R151-6 · cross-sell เรียงตามกำไรจริง (มี cost/margin_weight)', () => {
  it('ของที่แพงกว่าแต่กำไรน้อยกว่า = อยู่ท้าย', () => {
    const sorted = sortAddonsByMargin([
      { id: 'cheap-low', name: 'ราคาสูง-กำไรน้อย', price: 50, cost: 45 },
      { id: 'cheap-high', name: 'ราคาต่ำ-กำไรมาก', price: 20, cost: 2 },
    ] as any)
    expect(sorted.map((a: any) => a.id)).toEqual(['cheap-high', 'cheap-low'])
  })
})

describe('R151-7 · cart persistence คง addOns ไว้ (แอดออนไม่หายหลัง reload)', () => {
  it('serializeCartObject เก็บ addOns + notice', () => {
    const p = product([addon({ id: 'a', name: 'ชีสเพิ่ม' })])
    const s = serializeCartObject({
      items: [
        {
          product: p,
          quantity: 1,
          customizations: { addOns: [{ addonId: 'a', addonName: 'ชีสเพิ่ม', selections: ['ชีสเพิ่ม'], note: '' }], notice: 'ไม่ใส่หอม' },
        },
      ],
      order_mode: 'SAME_DAY',
      couponCode: '',
    })
    const cust = s.items[0].customizations as any
    expect(cust.addOns[0].addonName).toBe('ชีสเพิ่ม')
    expect(cust.addOns[0].selections).toEqual(['ชีสเพิ่ม'])
    expect(cust.notice).toBe('ไม่ใส่หอม')
  })
})