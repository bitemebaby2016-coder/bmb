// ============================================
// Bite Me Baby — R242 tests (Owner 2026-12-28 POS sticker)
// "ช่องไฟอ่านออก · ทั้งดวงห้ามตกขอบ · จำนวนแอดออนตามจริง (xN เฉพาะ N>1) · โน้ตเฉพาะตอนพิมพ์
//  · QR + Thank You ใหญ่สุดและกึ่งกลางของบรรทัด"
// ============================================
import { describe, it, expect } from 'vitest'
import { addonSummaryForPrint, defaultTextMeasurer } from '@/lib/stickerForm'
import { planPosStickerLayout, posStickerDrawPages, posStickerDrawList, posStickerVerticalPages, POS_PX_W, POS_PX_H } from '@/lib/stickerPos50x30'
import type { PrintOrderData } from '@/lib/printService'

describe('R242 · จำนวนแอดออน (1A: xN เฉพาะเมื่อ N>1) + โน้ตเฉพาะตอนพิมพ์', () => {
  it('selection ซ้ำจากคนละกลุ่ม/อัปเซล = นับรวมครั้งเดียว + xN', () => {
    const s = addonSummaryForPrint({ addOns: [
      { addonId: 'a', selections: ['ไข่ดาว'] },
      { addonId: 'b', selections: ['ไข่ดาว', 'ชีส'] },
      { addonId: 'c', selections: ['ไข่ดาว'] },
    ] })
    expect(s).toContain('ไข่ดาว x3')
    expect(s).toContain('ชีส')
    expect(s).not.toContain('ชีส x')
    expect((s.match(/ไข่ดาว/g) ?? []).length).toBe(1)
  })
  it('N=1 ไม่พิมพ์ x1 · อนาคต quantity/selectionQuantities ใช้เป็นน้ำหนักได้', () => {
    expect(addonSummaryForPrint({ addOns: [{ selections: ['ชีส'] }] })).not.toContain('x1')
    const future = addonSummaryForPrint({ addOns: [{ selections: ['ชีส', 'ชีส'], selectionQuantities: { 'ชีส': 3 } }] })
    expect(future).toContain('ชีส x3')
    const g = addonSummaryForPrint({ addOns: [{ selections: ['เบคอน'], quantity: 2 }] })
    expect(g).toContain('เบคอน x2')
  })
  it('โน้ต: ว่าง/ช่องว่างล้วน = ไม่พิมพ์อะไรเลย · มีข้อความ = พิมพ์ครั้งเดียวต่อกลุ่ม', () => {
    expect(addonSummaryForPrint({ addOns: [{ selections: ['เผ็ดน้อย'], note: '   ' }] })).toBe(' [เผ็ดน้อย]')
    expect(addonSummaryForPrint({ addOns: [{ selections: [], note: '' }] })).toBe('')
    expect(addonSummaryForPrint({ addOns: [{ selections: ['เผ็ดน้อย'], note: '  ไม่ใส่หอม ' }] })).toContain('(ไม่ใส่หอม)')
    expect(addonSummaryForPrint({ addOns: [{ selections: ['x'], note: 'A' }, { selections: ['y'], note: 'A' }] })).toContain('(A) x2')
  })
  it('เทียบตัวอักษรตรง ๆ (case-sensitive): A กับ a คนละตัวเลือก', () => {
    const s = addonSummaryForPrint({ addOns: [{ selections: ['A', 'a'] }] })
    expect(s).toContain('A')
    expect(s).toContain('a')
    expect(s).not.toContain('x2')
  })
})

describe('R242 · POS 50×30: ช่องไฟโปร่ง · ไม่มีข้อความตกขอบ · QR/ขอบคุณกึ่งกลาง', () => {
  const longAddr = 'หมู่บ้านทดสอบทางยาวมากๆ ซอยสั้นๆ ถนนหลัก จันทบุรี ' + 'ก'.repeat(120)
  const order = {
    order_number: 'BMB-20261228-984',
    order_mode: 'SAME_DAY',
    special_instructions: 'ส่งที่บ้าน',
    customer_name: 'พี่นุ่น',
    customer_phone: '0819492642',
    delivery_address: longAddr,
    delivery_method: 'self_delivery',
    delivery_fee: 10,
    total_amount: 139,
    payment_method: 'cash_on_delivery',
    items: [{
      product_name: 'ชุดแครกเกอร์โปรตีนสลัดผักผลไม้สด (Random Suace)',
      quantity: 1,
      customizations: { addOns: [
        { addonId: 'a1', addonName: 'น้ำจิ้มฟรีในเมนู / เลือกได้', selections: ['แครกเกอร์ (1 ชิ้น)'] },
        { addonId: 'a2', selections: ['อุยสวนรวม (หมูสับ, ปูอัด, กุ้ง)', 'พริกเกลือจันทร์ต้นตำรับ'] },
        { addonId: 'up', selections: ['แครกเกอร์ (1 ชิ้น)'] },
      ] },
      special_request: '   ',
    }],
  } as unknown as PrintOrderData
  const AT = new Date('2026-12-28T08:06:00+07:00')

  it('จำนวนแอดออนซ้ำข้ามกลุ่ม (แอดออน+อัปเซล) เห็นเป็น x2 ใน ORDER LIST', async () => {
    const { stickerFormFields } = await import('@/lib/stickerForm')
    const joined = stickerFormFields(order).orderListSegs.join(' ')
    expect(joined).toContain('แครกเกอร์ (1 ชิ้น) x2')
    expect(joined).not.toContain('()')
    expect(joined).not.toContain('น้ำจิ้มฟรีในเมนู')
  })
  it('planner: ลงดวงเดียวได้ (บันได 18/17/16) ไม่ตัดข้อความ', () => {
    const plan = planPosStickerLayout(order, { at: AT })
    expect(plan.pages).toBe(1)
    expect([18, 17, 16]).toContain(plan.fontPx)
    expect(plan.rowPx).toBeGreaterThanOrEqual(21)
  })
  it('ไม่มีข้อความล้นขอบผืนแนวตั้ง 354×591 (วัดบนผืนแนวตั้งตามหลักฐาน probe)', () => {
    // probe ยืนยัน: ผืนแนวตั้ง VW=354×VH=591 — ข้อความ left เริ่ม x จบ x+w ต้องอยู่ใน [0,354], y=baseline ของแถวต้องอยู่ใน [0,591]
    const pages = posStickerVerticalPages(order, AT)
    for (const page of pages) {
      for (const op of page) {
        if (op.kind === 'text') {
          const w = defaultTextMeasurer(op.text, op.size)
          const start = op.align === 'center' ? op.x - w / 2 : op.align === 'right' ? op.x - w : op.x
          expect(start, `ตกขอบซ้าย: ${op.text}`).toBeGreaterThanOrEqual(-1)
          expect(start + w, `ตกขอบขวา: ${op.text}`).toBeLessThanOrEqual(POS_PX_H + 1)
          expect(op.y, `ตกขอบแนวตั้ง: ${op.text}`).toBeGreaterThanOrEqual(0)
          expect(op.y, `เกินแนวตั้ง: ${op.text}`).toBeLessThanOrEqual(POS_PX_W + 1)
        }
        if (op.kind === 'qr') {
          expect(op.x).toBeGreaterThanOrEqual(0)
          expect(op.y).toBeGreaterThanOrEqual(0)
          expect(op.x + op.size).toBeLessThanOrEqual(POS_PX_H)
          expect(op.y + op.size).toBeLessThanOrEqual(POS_PX_W)
        }
      }
    }
  })
  it('QR อยู่กึ่งกลางแนวนอนของผืน (หลังหมุน = ค่า x กึ่งกลางเดียวกัน)', () => {
    const shortOrder = { ...order, delivery_address: 'ที่อยู่สั้น 1', items: [{ product_name: 'ข้าวมันไก่', quantity: 1 }] } as unknown as PrintOrderData
    const pages = posStickerVerticalPages(shortOrder, AT)
    const qrs = pages.flatMap((p) => p.filter((o) => o.kind === 'qr')) as Array<{ x: number; size: number }>
    expect(qrs.length).toBeGreaterThan(0)
    for (const q of qrs) {
      expect(Math.abs((q.x + q.size / 2) - POS_PX_H / 2)).toBeLessThanOrEqual(2) // ผืนแนวตั้ง: QR กึ่งกลางแนวนอน = 354/2
      expect(q.size).toBeGreaterThanOrEqual(55)
    }
  })
  it('Thank You อยู่กึ่งกลางบรรทัดของมัน (ผืนแนวตั้ง: align center ที่ครึ่งผืน 354/2)', () => {
    // probe ยืนยัน: ในผืนแนวตั้ง Thank You ใช้ align=center x=177 (=354/2) — วัดบนผืนนี้โดยตรง
    const pages = posStickerVerticalPages(order, AT)
    const ty = pages.flatMap((p) => p.filter((o) => o.kind === 'text' && o.text.startsWith('Thank You'))) as Array<{ x: number; align?: string; size: number; text: string }>
    expect(ty.length).toBeGreaterThan(0)
    for (const t of ty) {
      expect(t.align).toBe('center')
      expect(Math.abs(t.x - POS_PX_H / 2)).toBeLessThanOrEqual(2)
      expect(t.size).toBeGreaterThanOrEqual(14)
    }
  })
})
