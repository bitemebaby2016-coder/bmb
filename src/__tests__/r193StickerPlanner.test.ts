// ============================================
// Bite Me Baby — R193/R194 tests: planner วัดจริงชุดเดียว PNG+HTML
// R194 (Owner 2026-12-10): ฟอนต์ ORDER LIST = 20px เท่า ORDER ID ไม่ลดสเกล —
//   ยาวเกินใบเดียวแบ่งดวงที่ 20px (QR ดวงท้าย) แทนการลดตัวเหมือนบันไดเดิม
// 1) stub measurer — parity: 312 ที่ 20px = 7 บรรทัด → 2 ดวง (ไม่ลดตัว)
// 2) stub กว้าง/แคบ → ฟอนต์คง 20 เสมอ (แคบ = ใบเดียว · กว้าง = หลายดวง)
// 3) NOTICE fit-or-shrink ที่ 20px (ยุบแถว ไม่ลดตัว)
// 4) เนื้อหายาวสุด = แบ่งหลายดวง ไม่ล้น ไม่ตัด (ทุก ops ในขอบ 709)
// 5) HTML parity: stub เดียวกัน + geometry ตามสัดส่วน → เส้นตรง PNG
// 6) describeStickerPlan รูปแบบ diagnostic ตรงสเปก
// ============================================
import { describe, it, expect } from 'vitest'
import {
  planStickerLayout, describeStickerPlan, stickerDrawPages,
  createCanvasTextMeasurer, STICKER_PLAN_CANDIDATES, STICKER_PX_H, type StickerOp,
} from '@/lib/stickerPng'
import { defaultTextMeasurer, type TextMeasurer } from '@/lib/stickerForm'
import { buildBmbStickerHtml, type PrintOrderData } from '@/lib/printService'

// วัดแบบ stub: ทุก grapheme cluster กว้างคงที่ k × sizePx (เทสเชิงกติกา ไม่พึ่งฟอนต์จริง)
function stubMeasurer(k: number): TextMeasurer {
  const SegCtor = (
    Intl as unknown as {
      Segmenter?: new (l?: string, o?: { granularity?: string }) => { segment(t: string): Iterable<{ segment: string }> }
    }
  ).Segmenter
  const count = (s: string) =>
    SegCtor ? Array.from(new SegCtor('th', { granularity: 'grapheme' }).segment(s)).length : Array.from(s).length
  return (text, sizePx) => count(text) * sizePx * k
}

// ออเดอร์จริง 312 (from DB — ชุดเดียวกับ r189/r191)
const order312: PrintOrderData = {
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
  ],
  total_amount: 328.4,
  payment_method: 'promptpay_qr',
  delivery_method: 'pickup',
  order_mode: 'PRE_ORDER',
}

const NOTICE_LONG = 'ขอแยกน้ำจิ้มใส่ถุงเล็ก ๆ แยกต่างหากนะครับ ขอบคุณครับ'
const order312LongNotice: PrintOrderData = { ...order312, special_instructions: NOTICE_LONG }

const hugeOrder: PrintOrderData = {
  order_number: 'BMB-20261210-194',
  special_instructions: NOTICE_LONG,
  items: Array.from({ length: 60 }, (_, i) => ({
    product_name: `เมนูทดสอบที่ ${i + 1}`,
    quantity: 1,
    unit_price: 10,
  })),
  total_amount: 600,
}

function pageTexts(page: StickerOp[]): string[] {
  return page.filter((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text').map((o) => o.text)
}

describe('R194-1 · ฟอนต์ล็อก 20px เท่า ORDER ID (parity stub k=0.46) + R195/R196 จบใบเดียวก่อน', () => {
  it('312: 7 บรรทัด @20px ช่องไฟ 24 → ใบเดียวมี QR (R196 โควตา qr n1=7 พอดี)', () => {
    const plan = planStickerLayout(order312, { measurer: stubMeasurer(0.46) })
    expect(plan.fontPx).toBe(20)
    expect(plan.rows.length).toBe(7)
    expect(plan.pages).toBe(1)
    expect(plan.hasQr).toBe(true)
    expect(plan.hasThankYou).toBe(false)
    expect(plan.bottomMode).toBe('qr')
  })

  it('312 ด้วย default estimator: ผลเดียวกัน (20px · 7 บรรทัด · ใบเดียวมี QR)', () => {
    const plan = planStickerLayout(order312)
    expect(plan.fontPx).toBe(20)
    expect(plan.rows.length).toBe(7)
    expect(plan.pages).toBe(1)
    expect(plan.hasQr).toBe(true)
    expect(plan.hasThankYou).toBe(false)
  })

  it('ออเดอร์สั้น (ปุ่มทดสอบ): ลงดวงเดียวที่ 20px', () => {
    const plan = planStickerLayout({
      order_number: 'BMB-194-short',
      items: [
        { product_name: 'ข้าวมันไก่', quantity: 1, unit_price: 50 },
        { product_name: 'น้ำชา', quantity: 2, unit_price: 15, special_request: 'ไม่หวาน' },
      ],
      total_amount: 80,
    })
    expect(plan.fontPx).toBe(20)
    expect(plan.pages).toBe(1)
    expect(plan.hasQr).toBe(true)
  })

  it('25 รายการ: 20px แบ่งดวง มี QR ดวงท้าย (ไม่บีบตัว ไม่ตัด QR)', () => {
    const sq25: PrintOrderData = {
      order_number: 'BMB-194-25',
      special_instructions: NOTICE_LONG,
      items: Array.from({ length: 25 }, (_, i) => ({ product_name: `เมนูทดสอบที่ ${i + 1}`, quantity: 1, unit_price: 10 })),
      total_amount: 250,
    }
    const plan = planStickerLayout(sq25, { measurer: stubMeasurer(0.46) })
    expect(plan.fontPx).toBe(20)
    expect(plan.pages).toBeGreaterThanOrEqual(2)
    expect(plan.hasQr).toBe(true)
  })
})

describe('R194-2 · ฟอนต์คงที่ตามความกว้างที่วัดจริง (ไม่ลดสเกล)', () => {
  it('stub แคบมาก (k=0.30): 20px ลงดวงเดียว บรรทัดน้อย', () => {
    const plan = planStickerLayout(order312, { measurer: stubMeasurer(0.3) })
    expect(plan.fontPx).toBe(20)
    expect(plan.rows.length).toBeLessThanOrEqual(5)
    expect(plan.pages).toBe(1)
    expect(plan.hasQr).toBe(true)
  })

  it('stub กว้าง (k=0.62): ฟอนต์ยัง 20px จบใบเดียว Thank You ไม่ลดตัว (R196)', () => {
    const plan = planStickerLayout(order312, { measurer: stubMeasurer(0.62) })
    expect(plan.fontPx).toBe(20)
    expect(plan.pages).toBe(1)
    expect(plan.hasQr).toBe(false)
    expect(plan.hasThankYou).toBe(true)
    expect(plan.bottomMode).toBe('thanks')
  })

  it('default estimator: ช่องว่างแคบกว่าตัวอักษรไทย · วัดซ้ำได้ค่าเดิม', () => {
    expect(defaultTextMeasurer(' ', 20)).toBeLessThan(defaultTextMeasurer('ก', 20))
    expect(defaultTextMeasurer('ข้าวมันไก่ x2', 20)).toBe(defaultTextMeasurer('ข้าวมันไก่ x2', 20))
    expect(defaultTextMeasurer('ข้าว', 40)).toBeCloseTo(defaultTextMeasurer('ข้าว', 20) * 2)
  })

  it('createCanvasTextMeasurer: ไม่มี canvas (jsdom) = null · มี = ฟังก์ชันวัด', () => {
    const m = createCanvasTextMeasurer()
    expect(m === null || typeof m === 'function').toBe(true)
    if (m) expect(m('ข้าว', 20)).toBeGreaterThan(0)
  })
})

describe('R194-3 · NOTICE fit-or-shrink ที่ 20px (ยุบแถว ไม่ลดตัว)', () => {
  it('312 + NOTICE ยาว: 20px + NOTICE 1 แถว (ตัด …) จบใบเดียวมี QR (R196)', () => {
    const plan = planStickerLayout(order312LongNotice, { measurer: stubMeasurer(0.46) })
    expect(plan.fontPx).toBe(20)
    expect(plan.noticeRows).toBe(1)
    expect(plan.noticeLines).toHaveLength(1)
    expect(plan.noticeLines[0]).toContain('…')
    expect(plan.hasQr).toBe(true)
    expect(plan.hasThankYou).toBe(false)
    expect(plan.pages).toBe(1)
  })

  it('NOTICE สั้น: เต็มแถวเดียวไม่ตัด ไม่เสียที่ให้แถวที่ 2', () => {
    const clean: PrintOrderData = {
      order_number: 'BMB-194-short',
      special_instructions: 'ไม่ใส่ถุง',
      items: [{ product_name: 'ข้าวมันไก่', quantity: 1, unit_price: 50 }],
      total_amount: 50,
    }
    const plan = planStickerLayout(clean, { measurer: stubMeasurer(0.46) })
    expect(plan.noticeRows).toBe(1)
    expect(plan.noticeLines).toEqual(['ไม่ใส่ถุง'])
    expect(plan.pages).toBe(1)
  })
})

describe('R194-4 · หลายดวงที่ 20px: ไม่ล้น ไม่ตัด ต่อเนื่องครบ', () => {
  it('60 รายการ: แบ่งหลายดวง 20px · ทุก ops ในขอบ · ครบทุกเมนู ไม่มี … · QR ดวงท้าย', () => {
    const plan = planStickerLayout(hugeOrder)
    expect(plan.pages).toBeGreaterThanOrEqual(2)
    expect(plan.fontPx).toBe(20)
    expect(plan.hasQr).toBe(true)
    expect(plan.rows.join('')).toContain('เมนูทดสอบที่ 60')
    expect(plan.rows.join('')).not.toContain('…')
    const pages = stickerDrawPages(hugeOrder, 0, STICKER_PX_H, new Date('2026-12-10T18:00:00+07:00'))
    expect(pages.length).toBe(plan.pages)
    for (const page of pages) {
      for (const op of page) {
        if (op.kind === 'text') expect(op.y).toBeLessThanOrEqual(STICKER_PX_H)
        if (op.kind === 'qr') expect(op.y + op.size).toBeLessThanOrEqual(STICKER_PX_H)
      }
    }
    // ดวงสองขึ้นไป: หัวไร้โลโก้ · ดวงท้าย: QR + SCAN (ไม่มี Thank You ♥ แบบบีบสุดอีก — ไม่ลดสเกลแล้ว)
    expect(pageTexts(pages[1])[0]).toContain('ORDER LIST ต่อ ·')
    expect(pages[pages.length - 1].some((o) => o.kind === 'qr')).toBe(true)
    expect(pageTexts(pages[pages.length - 1])).toContain('SCAN FOR MORE')
    expect(pageTexts(pages.flat()).some((t) => t === 'Thank You for love ♥')).toBe(false)
  })

  it('metadata ชุดเดียว: สเกลเดียว 20px/ช่องไฟ 24px/QR (R196 ช่องไฟแคบลงจุเพิ่ม)', () => {
    expect(STICKER_PLAN_CANDIDATES).toEqual([
      { scale: 1, fontPx: 20, rowPx: 24, qr: true },
    ])
  })
})

describe('R194-5 · HTML parity (stub เดียวกัน + geometry ตามสัดส่วน → เส้นตรงกัน)', () => {
  it('planner ที่ geometry HTML ตามสัดส่วน PNG ให้ rows/สเกล/จำนวนใบตรง PNG ทุกเคส', () => {
    const stub = stubMeasurer(0.46)
    // PNG: OL 20px กว้าง 270/404 · NOTICE 19px กว้าง 270 — HTML ฟอนต์ 7.5px (เท่า ORDER ID ของ HTML)
    // สัดส่วนความกว้าง = 7.5/20 (OL) และ 7.5/19 (NOTICE) ⇒ งบคลัสเตอร์เท่ากันทุกแถว
    const htmlOpts = {
      measurer: stub,
      firstWidthPx: 270 * (7.5 / 20),
      contWidthPx: 404 * (7.5 / 20),
      noticeWidthPx: 270 * (7.5 / 19),
      noticeFontPx: 7.5,
      fontPxForScale: (scale: number) => 7.5 * scale,
    }
    for (const o of [order312, order312LongNotice, hugeOrder]) {
      const png = planStickerLayout(o, { measurer: stub })
      const html = planStickerLayout(o, htmlOpts)
      expect(html.fontPx, o.order_number).toBe(png.fontPx)
      expect(html.rows, o.order_number).toEqual(png.rows)
      expect(html.pages, o.order_number).toBe(png.pages)
      expect(html.hasQr, o.order_number).toBe(png.hasQr)
    }
  })

  it('buildBmbStickerHtml (estimator ในเทส): 312 = ใบเดียวมี QR (R196) · 60 รายการหลายใบมี SCAN', async () => {
    const html312 = await buildBmbStickerHtml(order312, new Date('2026-12-10T18:00:00+07:00'))
    expect((html312.match(/class="sheet"/g) || []).length).toBe(1)
    expect(html312).toContain('>SCAN FOR MORE<')
    expect(html312).toContain('class="qrwrap"')
    const htmlHuge = await buildBmbStickerHtml(hugeOrder, new Date('2026-12-10T18:00:00+07:00'))
    expect((htmlHuge.match(/class="sheet"/g) || []).length).toBeGreaterThanOrEqual(2)
    expect(htmlHuge).toContain('(มีต่อดวงหน้า)')
    expect(htmlHuge).toContain('>SCAN FOR MORE<')
    expect(htmlHuge).toContain('เมนูทดสอบที่ 60')
  })
})

describe('R194-6 · diagnostic', () => {
  it('describeStickerPlan: รูปแบบตรงสเปก (20px)', () => {
    const plan = planStickerLayout(order312)
    expect(describeStickerPlan(plan)).toBe('สเกล 20px · ORDER LIST 7 บรรทัด · NOTICE 1 แถว · 1 ดวง · มี QR')
    const descHuge = describeStickerPlan(planStickerLayout(hugeOrder))
    expect(descHuge).toMatch(/^สเกล 20px · ORDER LIST \d+ บรรทัด · NOTICE 1 แถว · \d+ ดวง · มี QR$/)
  })
})

// R196: จุดบอดเดิม — เทส R193-R195 ทั้งหมดใช้ค่าเริ่มต้น (709/0) ไม่เคยเทสที่ค่าตั้งเครื่องร้านจริง
// (ชดเชยฟีด 70px / หน้าดวง 670px) ทำให้โควตาใบเดียวหดเหลือ QR 2/ThankYou 4/เปล่า 5 บรรทัด
// และ 312 แบ่ง 2 ดวงเหมือนเดิมทั้งที่ R195 ควรจบใบเดียว — กันซ้ำด้วยเคสที่ค่าตั้งจริงด้านล่าง
describe('R196 · ค่าตั้งเครื่องร้านจริง (offset 70 / หน้าดวง 670)', () => {
  it('312 ที่ 70/670 ช่องไฟ 24: จบใบเดียวแบบเปล่า (โควตา bare n1 = 7 พอดี)', () => {
    const plan = planStickerLayout(order312, { offsetY: 70, faceH: 670 })
    expect(plan.fontPx).toBe(20)
    expect(plan.pages).toBe(1)
    expect(plan.hasQr).toBe(false)
    expect(plan.hasThankYou).toBe(false)
    expect(plan.bottomMode).toBe('bare')
  })

  it('312 ที่ 70/690 (ขยับหน้าดวง +20 ตามคำถาม Owner): จบใบเดียวแบบเปล่า โควตาเพิ่มเป็น 8', () => {
    const plan = planStickerLayout(order312, { offsetY: 70, faceH: 690 })
    expect(plan.pages).toBe(1)
    expect(plan.bottomMode).toBe('bare')
  })

  it('ออเดอร์สั้นที่ 70/670: ยังจบใบเดียวมี QR (โควตา qr n1 ที่ค่านี้กับช่องไฟ 24)', () => {
    const plan = planStickerLayout({
      order_number: 'BMB-196-short',
      items: [{ product_name: 'ข้าวมันไก่', quantity: 1, unit_price: 50 }],
      total_amount: 50,
    }, { offsetY: 70, faceH: 670 })
    // 1 รายการสั้น = 1-2 บรรทัด ≤ โควตา QR ที่ 70/670 (ช่องไฟ 24: (489...→(670-34-6-55-16-70=489-406)/24 = 3))
    expect(plan.pages).toBe(1)
    expect(plan.hasQr).toBe(true)
  })
})
