// ============================================
// Bite Me Baby — R191 tests (Owner 2026-12-10):
// "ทดสอบโดยพิมออเดอร์เดิมออกมาแบบเดิมเป๊ะ ฟ้อนต์ขนาดไม่เปลี่ยนเลย"
// + "ขอฟ้อนตรงรายการออเดอร์ใหญ่สุดเท่าที่จะใหญ่ได้โดยไม่ล้นดวง"
// สาเหตุที่ฟอนต์ไม่ใหญ่ขึ้น: 312 ตัวจริงมี NOTICE 2 แถว (โน้ตแชท) → ชั้นปกติ/18px แบบ NOTICE เต็ม
// ไม่ผ่านเกณฑ์พอดี (6 บรรทัด > โควตา 5) ร่วงไป 17px ทันที · แก้: ขั้น "18px + NOTICE ยุบ 1 แถว"
// และ "17px + NOTICE ยุบ 1 แถว" คั่นก่อนตกชั้นเล็กกว่า (แลก NOTICE กับขนาดตัวตามที่ Owner สั่ง)
// R193: planner ลองยุบ NOTICE ที่สเกลเดิมก่อนลดตัวเสมอ — 312+NOTICE ยาวลงดวงเดียวที่ 19px
// (ดีกว่า R191 ที่ได้ 18px) · HTML (คอลัมน์แคบกว่า) ลงที่ 17px พร้อม QR (เดิมบีบสุด 15px ตัด QR)
// R194 (Owner สั่งลอง): ฟอนต์ ORDER LIST ล็อก 20px เท่า ORDER ID ไม่ลดขนาด — 312+โน้ตยาว
// (!7 บรรทัด) แบ่ง 2 ดวงที่ 20px, NOTICE ยุบ 1 แถวบนดวงท้ายที่มี QR
// หมายเหตุ: การทดสอบหน้างานต้อง hard-refresh แท็บแอดมินก่อน (PWA อาจถือ bundle เก่า)
// ============================================
import { describe, it, expect } from 'vitest'
import { stickerDrawPages, STICKER_PX_H, type StickerOp } from '@/lib/stickerPng'
import { buildBmbStickerHtml, type PrintOrderData } from '@/lib/printService'

// 312 จริง + โน้ตยาวทำให้ NOTICE เป็น 2 แถว (สถานการณ์เดียวกับหน้างาน)
const order312LongNotice: PrintOrderData = {
  order_number: 'PO-20261210-312',
  customer_name: 'Siam Portal Customer',
  customer_phone: '0858101984',
  special_instructions: 'ขอแยกน้ำจิ้มใส่ถุงเล็ก ๆ แยกต่างหากนะครับ ขอบคุณครับ',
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
  ],
  total_amount: 328.4,
  payment_method: 'promptpay_qr',
  delivery_method: 'pickup',
  order_mode: 'PRE_ORDER',
}

function olOps(page: StickerOp[]): Extract<StickerOp, { kind: 'text' }>[] {
  return page.filter(
    (o): o is Extract<StickerOp, { kind: 'text' }> =>
      // R194: OL = 20px เท่า ORDER ID — กันค่าคอลัมน์เดียวกันของ ORDER ID (เลขออเดอร์) ออกเพื่อไม่ปน
      o.kind === 'text' && (o.x === 16 + 170 || o.x === 16 + 36) && o.size >= 15 && o.size <= 20 && o.text !== 'PO-20261210-312',
  )
}

describe('R191 — ฟอนต์ใหญ่สุดที่ลงดวงเดียว (ยุบ NOTICE ก่อนลดขนาดตัว)', () => {
  it('312 + NOTICE 2 แถว: 20px จบใบเดียวตัด QR เหลือ Thank You + NOTICE 1 แถว (R195)', () => {
    const pages = stickerDrawPages(order312LongNotice, 0, STICKER_PX_H, new Date('2026-12-10T17:18:00+07:00'))
    expect(pages.length).toBe(1)
    const sizes = new Set(pages.flatMap((p) => olOps(p)).map((o) => o.size))
    expect(sizes.has(20)).toBe(true)
    // R195: จบใบเดียวแบบตัด QR — ไม่มี QR op แต่มี Thank You ♥ ท้าย [PAID]
    expect(pages[0].some((o) => o.kind === 'qr')).toBe(false)
    const last = pages[0]
    expect(last.some((o) => o.kind === 'text' && o.text === 'Thank You for love ♥')).toBe(true)
    const noticeLab = last.find(
      (o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.text === 'NOTICE',
    )
    const secLab = last.find(
      (o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.text === '[ DELIVERY / CUSTOMER ]',
    )
    expect(noticeLab && secLab).toBeTruthy()
    const noticeVals = last.filter(
      (o): o is Extract<StickerOp, { kind: 'text' }> =>
        o.kind === 'text' && o.x === 16 + 170 && o.y >= noticeLab!.y && o.y < secLab!.y,
    )
    expect(noticeVals.length).toBe(1)
    expect(noticeVals[0].text).toContain('…')
  })

  it('HTML: 312 + NOTICE ยาว → ใบเดียว Thank You ไม่มี QR (R195 จบในดวงเดียวก่อน)', async () => {
    const html = await buildBmbStickerHtml(order312LongNotice, new Date('2026-12-10T17:18:00+07:00'))
    expect((html.match(/class="sheet"/g) || []).length).toBe(1)
    expect(html).toContain('Thank You for love ♥')
    expect(html).not.toContain('class="qrwrap"')
    expect(html).not.toContain('>SCAN FOR MORE<')
    expect(html).not.toContain('f col squeeze')
  })
})
