// ============================================
// Bite Me Baby — R193 tests (Owner 2026-12-10): planner วัดจริงชุดเดียว PNG+HTML
// 1) stub measurer (กว้างต่อคลัสเตอร์ตายตัว) — parity กับกติกาเดิม: 312 = 6 บรรทัด @19px
// 2) stub กว้าง/แคบ → planner เลือกสเกลตามที่วัดจริง (แคบสุดยัง 19 · กว้างต้องลดสเกล)
// 3) NOTICE fit-or-shrink: ยุบ NOTICE ที่สเกลเดิมก่อนลดตัว (312+โน้ตยาว = 19px + NOTICE 1 แถว)
// 4) เนื้อหายาวสุด = แบ่งหลายดวง ไม่ล้น ไม่ตัด (ทุก ops ในขอบ 709)
// 5) HTML parity: stub เดียวกันที่ geometry ตามสัดส่วน → เส้น ORDER LIST ตรง PNG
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
  order_number: 'BMB-20261210-193',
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

describe('R193-1 · planner parity กับกติกาเดิม (stub k=0.46)', () => {
  it('312: 6 บรรทัด @19px ลงดวงเดียวพร้อม QR (เท่าเดิมทุกประการ)', () => {
    const plan = planStickerLayout(order312, { measurer: stubMeasurer(0.46) })
    expect(plan.fontPx).toBe(19)
    expect(plan.rows.length).toBe(6)
    expect(plan.pages).toBe(1)
    expect(plan.hasQr).toBe(true)
    expect(plan.noticeRows).toBe(1)
  })

  it('312 ด้วย default estimator: ผลเดียวกัน (19px · 6 บรรทัด)', () => {
    const plan = planStickerLayout(order312)
    expect(plan.fontPx).toBe(19)
    expect(plan.rows.length).toBe(6)
    expect(plan.pages).toBe(1)
    expect(plan.hasQr).toBe(true)
  })

  it('25 รายการ: ตกบีบสุด 15px ลงดวงเดียวไม่มี QR (เท่าเดิม)', () => {
    const sq25: PrintOrderData = {
      order_number: 'BMB-193-25',
      special_instructions: NOTICE_LONG,
      items: Array.from({ length: 25 }, (_, i) => ({ product_name: `เมนูทดสอบที่ ${i + 1}`, quantity: 1, unit_price: 10 })),
      total_amount: 250,
    }
    const plan = planStickerLayout(sq25, { measurer: stubMeasurer(0.46) })
    expect(plan.fontPx).toBe(15)
    expect(plan.pages).toBe(1)
    expect(plan.hasQr).toBe(false)
  })
})

describe('R193-2 · เลือกสเกลตามความกว้างที่วัดจริง', () => {
  it('stub แคบมาก (k=0.30): ยัง 19px บรรทัดน้อยลง', () => {
    const plan = planStickerLayout(order312, { measurer: stubMeasurer(0.3) })
    expect(plan.fontPx).toBe(19)
    expect(plan.rows.length).toBeLessThanOrEqual(5)
    expect(plan.hasQr).toBe(true)
  })

  it('stub กว้าง (k=0.62): ต้องลดสเกลต่ำกว่า 19px', () => {
    const plan = planStickerLayout(order312, { measurer: stubMeasurer(0.62) })
    expect(plan.fontPx).toBeLessThan(19)
    expect(plan.pages).toBe(1)
  })

  it('default estimator: ช่องว่างแคบกว่าตัวอักษรไทย · วัดซ้ำได้ค่าเดิม', () => {
    expect(defaultTextMeasurer(' ', 19)).toBeLessThan(defaultTextMeasurer('ก', 19))
    expect(defaultTextMeasurer('ข้าวมันไก่ x2', 19)).toBe(defaultTextMeasurer('ข้าวมันไก่ x2', 19))
    expect(defaultTextMeasurer('ข้าว', 38)).toBeCloseTo(defaultTextMeasurer('ข้าว', 19) * 2)
  })

  it('createCanvasTextMeasurer: ไม่มี canvas (jsdom) = null · มี = ฟังก์ชันวัด', () => {
    const m = createCanvasTextMeasurer()
    expect(m === null || typeof m === 'function').toBe(true)
    if (m) expect(m('ข้าว', 19)).toBeGreaterThan(0)
  })
})

describe('R193-3 · NOTICE fit-or-shrink (ยุบ NOTICE ที่สเกลเดิมก่อนลดตัว)', () => {
  it('312 + NOTICE ยาว: 19px + NOTICE 1 แถว (ตัด …) + QR ยังอยู่', () => {
    const plan = planStickerLayout(order312LongNotice, { measurer: stubMeasurer(0.46) })
    expect(plan.fontPx).toBe(19)
    expect(plan.noticeRows).toBe(1)
    expect(plan.noticeLines).toHaveLength(1)
    expect(plan.noticeLines[0]).toContain('…')
    expect(plan.hasQr).toBe(true)
    expect(plan.pages).toBe(1)
  })

  it('NOTICE สั้น: เต็มแถวเดียวไม่ตัด ไม่เสียที่ให้แถวที่ 2', () => {
    const clean: PrintOrderData = {
      order_number: 'BMB-193-short',
      special_instructions: 'ไม่ใส่ถุง',
      items: [{ product_name: 'ข้าวมันไก่', quantity: 1, unit_price: 50 }],
      total_amount: 50,
    }
    const plan = planStickerLayout(clean, { measurer: stubMeasurer(0.46) })
    expect(plan.noticeRows).toBe(1)
    expect(plan.noticeLines).toEqual(['ไม่ใส่ถุง'])
  })
})

describe('R193-4 · หลายดวง: ไม่ล้น ไม่ตัด ต่อเนื่องครบ', () => {
  it('60 รายการ: แบ่งหลายดวงที่สเกลเล็กสุด · ทุก ops ในขอบ · ครบทุกเมนู ไม่มี …', () => {
    const plan = planStickerLayout(hugeOrder)
    expect(plan.pages).toBeGreaterThanOrEqual(2)
    expect(plan.fontPx).toBe(15)
    expect(plan.hasQr).toBe(false)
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
    // ดวงสองขึ้นไป: หัวไร้โลโก้ · ดวงสุดท้าย: Thank You ♥ แทน QR
    expect(pageTexts(pages[1])[0]).toContain('ORDER LIST ต่อ ·')
    expect(pageTexts(pages[pages.length - 1]).some((t) => t === 'Thank You for love ♥')).toBe(true)
    expect(pages[0].some((o) => o.kind === 'qr')).toBe(false)
  })

  it('metadata ชุดเดียว: [19/30/QR, 18/28/QR, 17/26/QR, 15/22/ไม่มีQR]', () => {
    expect(STICKER_PLAN_CANDIDATES).toEqual([
      { scale: 1, fontPx: 19, rowPx: 30, qr: true },
      { scale: 18 / 19, fontPx: 18, rowPx: 28, qr: true },
      { scale: 17 / 19, fontPx: 17, rowPx: 26, qr: true },
      { scale: 15 / 19, fontPx: 15, rowPx: 22, qr: false },
    ])
  })
})

describe('R193-5 · HTML parity (stub เดียวกัน + geometry ตามสัดส่วน → เส้นตรงกัน)', () => {
  it('planner ที่ geometry HTML ตามสัดส่วน PNG ให้ rows/สเกล/จำนวนใบตรง PNG ทุกเคส', () => {
    const stub = stubMeasurer(0.46)
    // HTML จริงใช้ฟอนต์ 7.5px ×scale และความกว้างหน่วง ~88/140px — เทส parity ใช้ค่าตามสัดส่วน
    // PNG (270/404 @19px) เป๊ะ ด้วย k เดิมทั้งสองฝั่ง (หน่วยสเกลพร้อมกันทั้งฟอนต์และความกว้าง
    // ⇒ งบเป็นคลัสเตอร์เท่ากัน ⇒ เส้น/จำนวนใบตรงกัน)
    const htmlOpts = {
      measurer: stub,
      firstWidthPx: 270 * (7.5 / 19),
      contWidthPx: 404 * (7.5 / 19),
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

  it('buildBmbStickerHtml (estimtor ในเทส): 312 ใบเดียวมี QR · 60 รายการหลายใบไม่มี QR ท้ายสุดมี Thank You', async () => {
    const html312 = await buildBmbStickerHtml(order312, new Date('2026-12-10T18:00:00+07:00'))
    expect((html312.match(/class="sheet"/g) || []).length).toBe(1)
    expect(html312).toContain('SCAN FOR MORE')
    const htmlHuge = await buildBmbStickerHtml(hugeOrder, new Date('2026-12-10T18:00:00+07:00'))
    expect((htmlHuge.match(/class="sheet"/g) || []).length).toBeGreaterThanOrEqual(2)
    expect(htmlHuge).toContain('(มีต่อดวงหน้า)')
    expect(htmlHuge).toContain('Thank You for love ♥')
    expect(htmlHuge).not.toContain('>SCAN FOR MORE<')
    expect(htmlHuge).toContain('เมนูทดสอบที่ 60')
  })
})

describe('R193-6 · diagnostic', () => {
  it('describeStickerPlan: รูปแบบตรงสเปก', () => {
    const plan = planStickerLayout(order312)
    expect(describeStickerPlan(plan)).toBe('สเกล 19px · ORDER LIST 6 บรรทัด · NOTICE 1 แถว · 1 ดวง · มี QR')
    const descHuge = describeStickerPlan(planStickerLayout(hugeOrder))
    expect(descHuge).toMatch(/^สเกล 15px · ORDER LIST \d+ บรรทัด · NOTICE 1 แถว · \d+ ดวง · ไม่มี QR$/)
  })
})
