// ============================================
// Bite Me Baby — R240 tests (Owner live 2026-12-27 จากภาพสติกเกอร์จริง)
// "ฟอนต์ใหญ่สุดในสติกเกอร์ดวงเดียว · DELIVERY FEE ขึ้นก่อน TOTAL NET ก่อน PAID · QR เล็กสแกนได้พอ"
// R241 แก้ความ: รายละเอียดแอดออน/อัปเซล+โน้ตรายเมนูพิมพ์เหมือนเดิม แต่ตัดเฉพาะชื่อหัวข้อกลุ่มออก
// ============================================
import { describe, it, expect } from 'vitest'
import { stickerFormFields, defaultTextMeasurer } from '@/lib/stickerForm'
import { planStickerLayout, stickerDrawPages, STICKER_PLAN_CANDIDATES, STICKER_PX_H } from '@/lib/stickerPng'
import { planPosStickerLayout, posStickerDrawPages } from '@/lib/stickerPos50x30'
import { buildBmbStickerHtml, type PrintOrderData } from '@/lib/printService'

const phraseLong = 'สุดยอดรวมมิตรทะเล เมี่ยงรวมสุขภาพหมู+กุ้ง น้ำจิ้มซีฟู้ดเผ็ดน้อย'
const photoOrder = {
  order_number: 'BMB-20261227-300',
  order_mode: 'SAME_DAY',
  special_instructions: 'ส่งที่บ้าน · ทดสอบ',
  customer_name: 'พี่นุ่น',
  customer_phone: '0819492642',
  delivery_address: 'ที่อยู่ทดสอบ 123',
  delivery_method: 'self_delivery',
  delivery_fee: 0,
  total_amount: 179,
  payment_method: 'cash_on_delivery',
  items: [{
    product_name: phraseLong,
    quantity: 1,
    customizations: { addOns: [{ addonId: 'a1', addonName: 'Add-On / ท็อปปิ้ง', selections: ['ไข่ลวกซีอิ๊ว'] }] },
    special_request: 'เผ็ดน้อยส่งฟรี',
  }],
} as unknown as PrintOrderData
const AT = new Date('2026-12-27T15:10:00+07:00')

describe('R240/R241 · ORDER LIST = ชื่อ×จำนวน + รายละเอียดแอดออน (ตัดหัวข้อกลุ่มออก)', () => {
  it('stickerFormFields: มีตัวเลือกแอดออน+โน้ตรายเมนู แต่ไม่มีชื่อหัวข้อกลุ่ม', () => {
    const joined = stickerFormFields(photoOrder).orderListSegs.join(' ')
    expect(joined).toContain('x1')
    expect(joined).toContain('ไข่ลวกซีอิ๊ว')
    expect(joined).toContain('(เผ็ดน้อยส่งฟรี)')
    expect(joined).not.toContain('Add-On')
    expect(joined).not.toContain('ท็อปปิ้ง')
  })
  it('เทมเพลต 1: ลงดวงเดียวที่ 22px + มี QR', () => {
    const plan = planStickerLayout(photoOrder, { measurer: defaultTextMeasurer })
    expect(plan.pages).toBe(1)
    expect(plan.fontPx).toBe(22)
    expect(plan.hasQr).toBe(true)
  })
  it('เทมเพลต 2 POS: ลงดวงเดียวที่ 18px + มี QR', () => {
    const plan = planPosStickerLayout(photoOrder)
    expect(plan.pages).toBe(1)
    expect(plan.fontPx).toBe(18)
    expect(plan.hasQr).toBe(true)
  })
})

describe('R240 · สเกลเดียวใหญ่สุด 22px (ไม่ลดขนาด — ยาวเกินค่อยแบ่งดวง)', () => {
  it('candidates คงรูปเดิมแต่เป็น 22px/25px (metadata เช็คทุกไฟล์)', () => {
    expect(STICKER_PLAN_CANDIDATES).toEqual([{ scale: 1, fontPx: 22, rowPx: 25, qr: true }])
  })
  it('ออเดอร์ยาว 9 รายการยังจบดวงเดียวที่ 22px (OL สั้นลงเพราะเหลือชื่อ+จำนวน)', () => {
    const many = {
      ...photoOrder,
      order_number: 'BMB-240-many',
      items: Array.from({ length: 9 }, (_, i) => ({ product_name: `เมนูทดสอบรายการที่${i + 1}ชื่อยาวปานกลาง`, quantity: 1 })),
    } as unknown as PrintOrderData
    const plan = planStickerLayout(many, { measurer: defaultTextMeasurer })
    expect(plan.pages).toBe(1)
    expect(plan.fontPx).toBe(22)
  })
})

describe('R240 · แถวราคาแยกบรรทัด FEE → TOTAL → PAID (ห้ามทับกัน)', () => {
  it('เทมเพลต 1 PNG: FEE เหนือ TOTAL เหนือ PAID คนละ y', () => {
    const pages = stickerDrawPages(photoOrder, 0, STICKER_PX_H, AT)
    const texts = pages[0].filter((o) => o.kind === 'text') as Array<{ text: string; y: number }>
    const fee = texts.find((t) => t.text.includes('[ DELIVERY FEE ]'))
    const total = texts.find((t) => t.text.includes('[ TOTAL NET ]'))
    const paid = texts.find((t) => t.text.includes('[PAID]'))
    expect(fee).toBeTruthy()
    expect(total).toBeTruthy()
    expect(paid).toBeTruthy()
    expect(fee!.y).toBeLessThan(total!.y)
    expect(total!.y).toBeLessThan(paid!.y)
    expect(fee!.y).not.toBe(total!.y)
  })
  it('เทมเพลต 2 หลังหมุน: FEE/TOTAL/PAID คนละ x (คนละแถวแนวตั้งเดิม)', () => {
    const pages = posStickerDrawPages(photoOrder, AT)
    const texts = pages[0].filter((o) => o.kind === 'text') as Array<{ text: string; x: number }>
    const fee = texts.find((t) => t.text.includes('[ DELIVERY FEE ]'))
    const total = texts.find((t) => t.text.includes('[ TOTAL NET ]'))
    const paid = texts.find((t) => t.text.includes('[PAID]'))
    expect(fee).toBeTruthy()
    expect(total).toBeTruthy()
    expect(paid).toBeTruthy()
    expect(new Set([fee!.x, total!.x, paid!.x]).size).toBe(3)
  })
  it('HTML: ลำดับ DOM FEE ก่อน TOTAL ก่อน PAID + QR 6mm', async () => {
    const html = await buildBmbStickerHtml(photoOrder, AT)
    const iFee = html.indexOf('[ DELIVERY FEE ]')
    const iTotal = html.indexOf('[ TOTAL NET ]')
    // [PAID] มีในคอมเมนต์ CSS ก่อนเนื้อหาเสมอ — หาจากหลัง TOTAL NET เท่านั้น (ลำดับ DOM จริง)
    const iPaid = html.indexOf('[PAID]', iTotal)
    expect(iFee).toBeGreaterThan(-1)
    expect(iTotal).toBeGreaterThan(iFee)
    expect(iPaid).toBeGreaterThan(iTotal)
    expect(html).toContain('width: 6mm; height: 6mm')
  })
})

describe('R240 · QR เล็กสแกนได้พอ + ไม่มีข้อความล้นขอบ', () => {
  it('เทมเพลต 1: QR ≤ 64px และ ≥ 55px', () => {
    const pages = stickerDrawPages(photoOrder, 0, STICKER_PX_H, AT)
    const qrs = pages[0].filter((o) => o.kind === 'qr') as Array<{ size: number }>
    expect(qrs.length).toBeGreaterThan(0)
    expect(qrs[0].size).toBeLessThanOrEqual(64)
    expect(qrs[0].size).toBeGreaterThanOrEqual(55)
  })
  it('เทมเพลต 2: QR ≤ 92px (R242 supersedes R240 — ใหญ่สุดเท่าที่ลงดวงได้)', () => {
    const pages = posStickerDrawPages(photoOrder, AT)
    const qrs = pages[0].filter((o) => o.kind === 'qr') as Array<{ size: number }>
    expect(qrs.length).toBeGreaterThan(0)
    expect(qrs[0].size).toBeLessThanOrEqual(92) // R242: เพดาน 92 (เดิม R240 ≤62) — planner จองขั้นต่ำสแกนได้ไว้เสมอ
  })
  it('เทมเพลต 1: ทุกข้อความอยู่ในผืน 472px', () => {
    const pages = stickerDrawPages(photoOrder, 0, STICKER_PX_H, AT)
    for (const op of pages[0]) {
      if (op.kind !== 'text') continue
      const w = defaultTextMeasurer(op.text, op.size)
      const start = op.align === 'center' ? op.x - w / 2 : op.align === 'right' ? op.x - w : op.x
      expect(start + w, `ล้นขวา: ${op.text}`).toBeLessThanOrEqual(473)
      expect(start, `ล้นซ้าย: ${op.text}`).toBeGreaterThanOrEqual(-1)
    }
  })
})

