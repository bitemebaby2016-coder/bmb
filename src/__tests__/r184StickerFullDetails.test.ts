// ============================================
// Bite Me Baby — R184 tests (Owner 2026-12-09):
//  1) ฝั่งลูกค้า: หัวข้อ cross-sell ไม่แสดง "(เรียงจากกำไรสูงสุดที่ร้านตั้งค่า)" อีก
//  2) สติกเกอร์: "รายละเอียดตั้งเยอะมีบรรทัดทำไมไม่ใช้ทั้งหมด ตัดข้อความทิ้งทำไม
//     ต้องมีทุกรายการรวมถึงแอดออน" — ORDER LIST ใช้ทุกบรรทัดตามเนื้อหา ห้ามตัด/จำกัดรายการ
//     (เดิม: สูงสุด 4 บรรทัด · 8 รายการ · ตัด '…' · segment ยาวล้นขอบกระดาษ)
// ============================================
import { describe, it, expect } from 'vitest'
import { stickerFormFields, defaultTextMeasurer } from '@/lib/stickerForm'
import { stickerDrawList, stickerDrawPages, stickerContentPageHeight, planStickerLayout, STICKER_PX_H, STICKER_BOTTOM_PCT, type StickerOp } from '@/lib/stickerPng'
import { buildBmbStickerHtml, type PrintOrderData } from '@/lib/printService'
import crossSellSrc from '@/components/cart/AddonCrossSellStrip.tsx?raw'

// ออเดอร์แบบรูปที่ Owner ส่ง: 1 เมนู + แอดออน 3 กลุ่ม (น้ำจิ้มฟรี/ท็อปปิ้งไข่ดอง/น้ำตาจันทร์)
const photoOrder: PrintOrderData = {
  order_number: 'BMB-20261209-593',
  customer_name: 'พิชชา',
  customer_phone: '0942649269',
  items: [
    {
      product_name: 'ข้าวราด เนื้อผัดซอส',
      quantity: 1,
      unit_price: 79,
      customizations: {
        addOns: [
          { addonId: 'a1', addonName: 'น้ำจิ้มฟรีในเมนู / เลือกได้', selections: ['น้ำจิ้มแจ่วรมควัน'] },
          { addonId: 'a2', addonName: 'Add-On / ท็อปปิ้ง', selections: ['ไข่ดองซีอิ๊ว'] },
          { addonId: 'a3', addonName: 'น้ำตาจันทร์ / ขนาดทดลอง', selections: ['พริกผัดเสฉวน (หมาล่า)'] },
        ],
      },
    },
  ],
  total_amount: 107.1,
  payment_method: 'promptpay_qr',
  delivery_method: 'pickup',
  order_mode: 'SAME_DAY',
}

const ADDON_WORDS = ['น้ำจิ้มแจ่วรมควัน', 'ไข่ดองซีอิ๊ว', 'พริกผัดเสฉวน']

describe('R184-1 · ฝั่งลูกค้า: หัวข้อ cross-sell ไม่มีวงเล็บกำไรอีก', () => {
  it('แสดง "ทานคู่กันอร่อยกว่า" อย่างเดียว — ไม่มี (เรียงจากกำไรสูงสุดที่ร้านตั้งค่า)', () => {
    expect(crossSellSrc).toContain('✨ ทานคู่กันอร่อยกว่า')
    expect(crossSellSrc).not.toContain('เรียงจากกำไรสูงสุดที่ร้านตั้งค่า')
  })
})

describe('R184-2 · สติกเกอร์ ORDER LIST: ชื่อ+จำนวนครบทุกไอเท็ม ไม่ตัดข้อความ (R240: รายละเอียดแอดออนไม่พิมพ์ลงสติกเกอร์ — supersede ส่วนแอดออนของ R184)', () => {
  it('stickerFormFields: ชื่อไอเท็ม xจำนวนครบ · ไม่ตัด … (แอดออนยังอยู่ใน customizations — helper ยังทำงาน)', () => {
    const f = stickerFormFields(photoOrder, new Date('2026-12-09T17:36:00+07:00'))
    const joined = f.orderListLines.join('')
    // R240: รายละเอียดแอดออนไม่พิมพ์ลงสติกเกอร์แล้ว — addonSummaryForPrint (helper เดิม) ยังคืนข้อความต้นทางได้ครบ
    const addonText = (photoOrder.items[0].customizations?.addOns ?? []).map((a: { selections: string[] }) => a.selections.join('')).join('')
    for (const w of ADDON_WORDS) expect(addonText).toContain(w)
    for (const w of ADDON_WORDS) expect(joined).not.toContain(w)
    expect(joined).toContain('ข้าวราด เนื้อผัดซอส x1')
    expect(joined).not.toContain('…')
    expect(f.orderListLines.length).toBeGreaterThanOrEqual(1)
    // R193: วัดความกว้างจริงแทนการนับคลัสเตอร์ — ทุกบรรทัดต้องไม่เกินความกว้างคอลัมน์ (แรก 270 · ต่อ 404 @19px)
    for (const [idx, ln] of f.orderListLines.entries()) {
      expect(defaultTextMeasurer(ln, 19), `บรรทัด ${idx + 1} ล้นคอลัมน์`).toBeLessThanOrEqual(idx === 0 ? 270 : 404)
    }
  })

  it('PNG drawList: โชว์ทุกบรรทัดของ ORDER LIST (แถวขยายตามเนื้อหา) · QR ไม่ทับ · หน้าขยายเท่าที่ต้องใช้', () => {
    const ops = stickerDrawList(photoOrder, 0, STICKER_PX_H, new Date('2026-12-09T17:36:00+07:00'))
    const lab = (s: string) => ops.find((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.text === s)
    const listLab = lab('ORDER LIST')
    const noticeLab = lab('NOTICE')
    expect(listLab && noticeLab).toBeTruthy()
    // R240: จำนวนบรรทัดที่วาดจริง = แผนที่ 22px rowPx 25
    const planRows = planStickerLayout(photoOrder, { at: new Date('2026-12-09T17:36:00+07:00') }).rows.length
    // แถว ORDER LIST ขยายตามจำนวนบรรทัดจริง (จองขั้นต่ำ 4 แถว — R66 pad)
    expect(noticeLab!.y - listLab!.y).toBe(Math.max(4, planRows) * 25)
    const colX = 16 + 170
    const vals = ops.filter(
      (o): o is Extract<StickerOp, { kind: 'text' }> =>
        // R189: ค่าแถวต่ออยู่ที่ x=52 (M+36) — นับทั้งสองคอลัมน์
        o.kind === 'text' && (o.x === colX || o.x === 16 + 36) && o.y >= listLab!.y && o.y < noticeLab!.y,
    )
    expect(vals.length).toBe(planRows)
    // QR อยู่ใต้ [PAID] และจบเหนือขอบล่างของหน้าจริงพอดี (หน้า >= หน้าดวงเดิม 709)
    const paid = ops.find((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.text.startsWith('[PAID]'))
    const qr = ops.find((o): o is Extract<StickerOp, { kind: 'qr' }> => o.kind === 'qr')
    const rect = ops.find((o): o is Extract<StickerOp, { kind: 'rect' }> => o.kind === 'rect')
    expect(paid && qr && rect).toBeTruthy()
    expect(qr!.y).toBeGreaterThan(paid!.y)
    expect(qr!.y + qr!.size).toBe(rect!.h - Math.round(STICKER_PX_H * STICKER_BOTTOM_PCT))
    expect(rect!.h).toBeGreaterThanOrEqual(STICKER_PX_H)
    // ความสูงหน้าที่เส้นทางพิมพ์ต้องใช้ (SetPageSize) = rect จริงเสมอ
    expect(stickerContentPageHeight(photoOrder, 0, STICKER_PX_H, new Date('2026-12-09T17:36:00+07:00'))).toBe(rect!.h)
  })

  it('ออเดอร์สั้นปกติ: หน้าเท่าเดิม 709 เป๊ะ (layout เดิมไม่เปลี่ยน)', () => {
    const short: PrintOrderData = {
      order_number: 'BMB-1',
      items: [{ product_name: 'ข้าวมันไก่', quantity: 1, unit_price: 50 }],
      total_amount: 50,
    }
    expect(stickerContentPageHeight(short)).toBe(STICKER_PX_H)
  })

  it('ออเดอร์หลายรายการ: แสดงครบทุกรายการ ไม่มี … (เดิมจำกัด 8 รายการแรก)', () => {
    const many: PrintOrderData = {
      order_number: 'BMB-2',
      items: Array.from({ length: 15 }, (_, i) => ({
        product_name: `เมนูทดสอบที่ ${i + 1}`,
        quantity: 1,
        unit_price: 10,
      })),
      total_amount: 150,
    }
    const f = stickerFormFields(many)
    const joined = f.orderListLines.join('')
    expect(joined.replace(/ /g, '')).toContain('เมนูทดสอบที่15')
    expect(joined).not.toContain('…')
    // R240 (วัดจริง): 15 รายการที่ 22px จบใบเดียวแบบ Thank You ไม่มี QR (โควตา thanks) · ห้ามล้น/ยืดหน้า
    expect(stickerContentPageHeight(many)).toBe(STICKER_PX_H)
    const pages = stickerDrawPages(many)
    expect(pages.length).toBe(1)
    for (const page of pages) {
      const rect = page.find((o): o is Extract<StickerOp, { kind: 'rect' }> => o.kind === 'rect')
      expect(rect?.h).toBe(STICKER_PX_H)
    }
    // จบใบเดียวแบบ Thank You (โควตา QR ไม่พอที่ 22px+แถวราคาแยก) — ไม่มีเครื่องหมายต่อ
    expect(pages[0].some((o) => o.kind === 'qr')).toBe(false)
    expect(pages[0].some((o) => o.kind === 'text' && o.text === 'Thank You for love ♥')).toBe(true)
    expect(pages[0].some((o) => o.kind === 'text' && o.text.includes('มีต่อดวงหน้า'))).toBe(false)
  })

  it('HTML (printService): ชื่อไอเท็มอยู่ในสติกเกอร์ ไม่มี … (R240: รายละเอียดแอดออนไม่พิมพ์)', async () => {
    const html = await buildBmbStickerHtml(photoOrder, new Date('2026-12-09T17:36:00+07:00'))
    const spanText = [...html.matchAll(/<span>([^<]*)<\/span>/g)].map((m) => m[1]).join('')
    expect(spanText).toContain('ข้าวราด เนื้อผัดซอส x1')
    for (const w of ADDON_WORDS) expect(spanText).not.toContain(w)
    expect(spanText).not.toContain('…')
  })
})
