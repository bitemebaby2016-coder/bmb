// ============================================
// Bite Me Baby — R190 tests (Owner 2026-12-10):
// "ขอฟ้อนตรงรายการออเดอร์ใหญ่สุดเท่าที่จะใหญ่ได้โดยไม่ล้นดวง ตอนนี้อ่านไม่ออกเล็กกมาก"
// (รูปจริง 312 บน R188 ตกชั้นบีบสุด 15px อ่านแทบไม่ออก)
// → เพิ่มชั้นกลาง 18px ระหว่างปกติ (19) กับบีบ (17): บันไดละเอียดขึ้น
//   เลือกขนาดใหญ่สุดที่ยังลงดวงเดียวได้เสมอ ก่อนร่วงไปตัวเล็ก
// ============================================
import { describe, it, expect } from 'vitest'
import { stickerDrawPages, STICKER_PLAN_CANDIDATES, STICKER_PX_H, type StickerOp } from '@/lib/stickerPng'
import type { PrintOrderData } from '@/lib/printService'

// 312 + อีก 1 รายการยาว — ชั้นปกติไม่พอ (เกิน 6 บรรทัด) แต่ชั้นกลาง 18px พอดี
const borderline: PrintOrderData = {
  order_number: 'PO-20261210-312',
  customer_name: 'Siam Portal Customer',
  customer_phone: '0858101984',
  items: [
    {
      product_name: '🐔 ข้าวลาบอกไก่+ไข่ต้ม',
      quantity: 1,
      unit_price: 69,
      customizations: {
        addOns: [
          { addonId: 'ag-1796529013850-24213', addonName: '🥚 Add-On / ท็อปปิ้ง', selections: ['ไข่ต้มยางมะตูม'] },
          { addonId: 'ag-1796785534973-68741', addonName: '🌶️ น้ำตาจันทร์ / ขนาดทดลอง', selections: ['พริกตำบาหลี'] },
        ],
      },
    },
    {
      product_name: '🥩💪อกไก่หั่นเต๋าทอดอินโด (100 กรัม / 5-6 ชิ้น) + ฟรี! น้ำจิ้ม 1 ออนซ์ (เลือกได้) 🥩🔥',
      quantity: 1,
      unit_price: 99,
    },
    {
      product_name: '🐟 ปลานิลนึ่งสมุนไพรผักรวม',
      quantity: 1,
      unit_price: 89,
    },
    {
      product_name: '🐷 ข้าวหมูสามชั้นผัดหม่าล่าสไตล์เสฉวน',
      quantity: 1,
      unit_price: 79,
      special_request: 'ขอเยอะๆ',
      customizations: {
        addOns: [
          { addonId: 'ag-1796529013850-24213', addonName: '🥚 Add-On / ท็อปปิ้ง', selections: ['ไข่ดองซีอิ๊ว'] },
        ],
      },
    },
    {
      product_name: 'ข้าวผัดทะเล',
      quantity: 1,
      unit_price: 99,
    },
  ],
  total_amount: 427.4,
  payment_method: 'promptpay_qr',
  delivery_method: 'pickup',
  order_mode: 'PRE_ORDER',
}

function olValueOps(page: StickerOp[]): Extract<StickerOp, { kind: 'text' }>[] {
  return page.filter(
    (o): o is Extract<StickerOp, { kind: 'text' }> =>
      o.kind === 'text' && (o.x === 16 + 170 || o.x === 16 + 36) && o.size <= 20 && o.text !== 'NOTICE' && !o.text.startsWith('ORDER'),
  )
}

describe('R190 — ชั้นกลาง 18px (ใหญ่สุดที่ลงดวงเดียวได้)', () => {
  it('metadata สเกลเดียว (R194 แทนบันไดเดิม): 20px/ช่องไฟ 30 · มี QR', () => {
    expect(STICKER_PLAN_CANDIDATES).toEqual([{ scale: 1, fontPx: 20, rowPx: 30, qr: true }])
  })

  it('ออเดอร์ขอบเส้น: 20px จบใบเดียว Thank You (ตัด QR) · ฟอนต์ไม่ลด (R195)', () => {
    const pages = stickerDrawPages(borderline, 0, STICKER_PX_H, new Date('2026-12-10T13:30:00+07:00'))
    expect(pages.length).toBe(1)
    const sizes = new Set(pages.flatMap((p) => olValueOps(p)).map((o) => o.size))
    expect(sizes.has(20)).toBe(true)
    expect(pages[0].some((o) => o.kind === 'qr')).toBe(false)
    expect(pages[0].some((o) => o.kind === 'text' && o.text === 'Thank You for love ♥')).toBe(true)
  })
})
