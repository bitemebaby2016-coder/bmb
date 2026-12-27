// ============================================
// Bite Me Baby — R186 tests (Owner 2026-12-10):
// "ปรับปรุงการใช้พื้นที่ในสติกเกอร์เลย คือใช้พื้นที่ได้เหี้ยมาก
//  ควรใช้ให้เต็มบรรทัดที่สุดสิ แล้วก็ต้องหาทางที่ทำให้มันไม่ล้นดวง"
// + อนุมัติ: รายการยาวมากแบ่ง 2 ดวงได้ (งานพิมพ์ชุดเดียว สถานะ printed เมื่อครบชุด)
// + ตัด emoji ในชื่อตอนพิมพ์ทิ้งทั้งหมด · NOTICE ยุบเหลือแถวเดียวเมื่อข้อความสั้น
// ============================================
import { describe, it, expect } from 'vitest'
import { stickerFormFields, stripEmojiForPrint, defaultTextMeasurer } from '@/lib/stickerForm'
import { stickerDrawPages, planStickerLayout, STICKER_PLAN_CANDIDATES, STICKER_PX_H, type StickerOp } from '@/lib/stickerPng'
import { buildBmbStickerHtml, type PrintOrderData } from '@/lib/printService'

// ออเดอร์ยาวแบบรูปที่ Owner ส่ง: 2 เมนู + แอดออนหลายกลุ่ม (รวม ~230 อักขระ)
const hugeOrder: PrintOrderData = {
  order_number: 'BMB-20261210-999',
  customer_name: 'พิชชา 🍤',
  customer_phone: '0942649269',
  items: [
    {
      product_name: '🍤 ข้าวราด เนื้อผัดซอส',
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
    {
      product_name: 'อกไก่ทอดอินโดนีเซียรสเผ็ด',
      quantity: 1,
      unit_price: 89,
      customizations: {
        addOns: [
          { addonId: 'b1', addonName: 'เครื่องเคียงพิเศษ', selections: ['ผักดองสามรส'] },
          { addonId: 'b2', addonName: 'เพิ่มซอสสูตรเด็ดของร้าน', selections: ['ซอสบาร์บีคิวรมควัน'] },
        ],
      },
    },
  ],
  total_amount: 188,
  payment_method: 'promptpay_qr',
  delivery_method: 'pickup',
  order_mode: 'SAME_DAY',
}

const ALL_ADDON_WORDS = ['น้ำจิ้มแจ่วรมควัน', 'ไข่ดองซีอิ๊ว', 'พริกผัดเสฉวน', 'ผักดองสามรส', 'ซอสบาร์บีคิวรมควัน']
// eslint-disable-next-line no-misleading-character-class -- เจตนาตรวจจับ emoji+ตัวประกอบคงค้าง
const EMOJI_RE = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0F\u20E3]/u

function pageTexts(page: StickerOp[]): string[] {
  return page.filter((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text').map((o) => o.text)
}

function valueTexts(page: StickerOp[]): string[] {
  // R189: ค่าแถวต่ออยู่ x=52 (M+36) นอกเหนือคอลัมน์หลัก 186
  return page
    .filter((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && (o.x === 16 + 170 || o.x === 16 + 36))
    .map((o) => o.text)
}

describe('R186 — ศักยภาพดวง (geometry จริง · แหล่งเดียว PNG/HTML)', () => {
  it('planner metadata (R240 supersede R196): สเกลเดียว 22px rowPx=25 มี QR', () => {
    expect(STICKER_PLAN_CANDIDATES[0]).toEqual({ scale: 1, fontPx: 22, rowPx: 25, qr: true })
    const plan = planStickerLayout(hugeOrder)
    expect(plan.fontPx).toBe(22)
    expect(plan.pages).toBe(1)
    expect(plan.hasQr).toBe(true)
  })

  it('บรรทัด ORDER LIST วัดจริงไม่เกินคอลัมน์ (R193: แทนเกณฑ์ 30 คลัสเตอร์)', () => {
    const f = stickerFormFields(hugeOrder)
    for (const [idx, ln] of f.orderListLines.entries()) {
      expect(defaultTextMeasurer(ln, 19)).toBeLessThanOrEqual(idx === 0 ? 270 : 404)
    }
  })
})

describe('R186 — ตัด emoji ตอนพิมพ์ (เครื่องพิมพ์วาดไม่ได้ → กล่องดำ)', () => {
  it('stripEmojiForPrint: เอาอีโมจิออกหมด ตัวหนังสือคงครบ', () => {
    expect(stripEmojiForPrint('🍤 ข้าวราด 🍟')).toBe('ข้าวราด')
    expect(stripEmojiForPrint('เมนูอร่อย 😋 มาก')).toBe('เมนูอร่อย มาก')
    expect(stripEmojiForPrint('ข้าวมันไก่')).toBe('ข้าวมันไก่')
  })

  it('stickerFormFields: ชื่อเมนู/ลูกค้าที่มี emoji ไม่มีเหลือในทุกช่องพิมพ์', () => {
    const f = stickerFormFields(hugeOrder)
    const all = [...f.orderListLines, f.notice, f.attn, f.add].join(' ')
    expect(all).not.toMatch(EMOJI_RE)
    expect(f.orderListLines.join('')).toContain('ข้าวราด เนื้อผัดซอส')
    expect(f.attn).toContain('พิชชา')
  })
})

describe('R186 — fit-or-split: ไม่ล้นดวง ไม่ตัดข้อความ', () => {
  it('ออเดอร์ยาวแบบรูป: R241 ลงดวงเดียว · รายละเอียดแอดออนครบ (ตัดหัวข้อกลุ่ม) · ทุกดวงสูง 709 · QR อยู่ดวงเดียว', () => {
    const f = stickerFormFields(hugeOrder)
    expect(f.orderListLines.join('')).toContain('น้ำจิ้มแจ่วรมควัน')
    expect(f.orderListLines.join('')).not.toContain('น้ำจิ้มฟรีในเมนู')
    const pages = stickerDrawPages(hugeOrder, 0, STICKER_PX_H, new Date('2026-12-10T08:08:00+07:00'))
    expect(pages.length).toBe(1) // R188: โหมดบีบลงดวงเดียวได้ (เดิมแบ่ง 2 ดวงที่ @28 อักขระ)
    for (const page of pages) {
      const rect = page.find((o): o is Extract<StickerOp, { kind: 'rect' }> => o.kind === 'rect')
      expect(rect?.h).toBe(STICKER_PX_H) // ไม่ยืดหน้า (ยกเลิก R184)
      for (const op of page) {
        if (op.kind === 'text') expect(op.y).toBeLessThanOrEqual(STICKER_PX_H)
        if (op.kind === 'qr') expect(op.y + op.size).toBeLessThanOrEqual(STICKER_PX_H)
      }
    }
    // ต่อเฉพาะค่า ORDER LIST (x=186 แถวแรก + x=52 แถวต่อ — R189) ทุกดวงตรง ๆ — คำที่ wrap ข้ามบรรทัด/ดวงจะกลับมาติดกันพอดี
    // (ค่า ORDER ID ของดวงต่ออยู่คอลัมน์เดียวกัน — ตัดออกก่อนเทียบคำที่ขาดข้ามดวง)
    const joined = pages
      .flatMap((p) => p.filter((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && (o.x === 16 + 170 || o.x === 16 + 36)).map((o) => o.text))
      .join('')
      .split(hugeOrder.order_number)
      .join('')
    for (const w of ALL_ADDON_WORDS) expect(joined).toContain(w) // R241: รายละเอียดแอดออนพิมพ์เหมือนเดิม
    for (const h of ['น้ำจิ้มฟรีในเมนู', 'Add-On / ท็อปปิ้ง', 'น้ำตาจันทร์', 'เครื่องเคียงพิเศษ', 'เพิ่มซอสสูตรเด็ด']) expect(joined).not.toContain(h)
    expect(joined.replace(/ /g, '')).toContain('ข้าวราดเนื้อผัดซอสx1')
    expect(joined).not.toContain('…')
    // R240: ดวงเดียวจบ — โลโก้+ส่วนท้าย+QR อยู่ใบเดียวกัน ไม่มีเครื่องหมายต่อ
    expect(pages[0].some((o) => o.kind === 'qr')).toBe(true)
    expect(pageTexts(pages[0]).some((t) => t.includes('มีต่อดวงหน้า'))).toBe(false)
    expect(pageTexts(pages[0])).toContain('BITE ME BABY')
    expect(pageTexts(pages[0])).toContain('[ DELIVERY / CUSTOMER ]')
  })

  it('ออเดอร์สั้น: ดวงเดียวจบ layout เดิม (มี QR + ส่วนท้ายครบ)', () => {
    const pages = stickerDrawPages(
      { order_number: 'BMB-1', items: [{ product_name: 'ข้าวมันไก่', quantity: 1, unit_price: 50 }], total_amount: 50 },
      0,
      STICKER_PX_H,
    )
    expect(pages.length).toBe(1)
    expect(pages[0].some((o) => o.kind === 'qr')).toBe(true)
    expect(pageTexts(pages[0])).toContain('ORDER LIST')
  })

  it('ออเดอร์ยาวมาก (30 รายการ): หลายดวงต่อเนื่อง ไม่ตัด ไม่วนไม่จบ', () => {
    const many: PrintOrderData = {
      order_number: 'BMB-3',
      items: Array.from({ length: 30 }, (_, i) => ({ product_name: `เมนูทดสอบที่ ${i + 1}`, quantity: 1, unit_price: 10 })),
      total_amount: 300,
    }
    const pages = stickerDrawPages(many)
    // R194: 30 รายการที่ 20px ไม่ลดขนาด → แบ่ง 2 ดวงต่อเนื่อง (QR ดวงท้าย) แทนการบีบลงใบเดียว
    expect(pages.length).toBe(2)
    // ต่อเฉพาะค่าคอลัมน์ (ไม่มีป้าย ':' คั่น) + ตัดช่องว่างเทียบ — คำอาจขาดตรงรอยตัดบรรทัด
    const joined = pages.flatMap(valueTexts).join('').replace(/ /g, '')
    expect(joined).toContain('เมนูทดสอบที่30')
    expect(joined).not.toContain('…')
    for (const page of pages) {
      const rect = page.find((o): o is Extract<StickerOp, { kind: 'rect' }> => o.kind === 'rect')
      expect(rect?.h).toBe(STICKER_PX_H)
    }
    // R194: ไม่ตัด QR — ดวงท้ายมี QR + SCAN FOR MORE เหมือนออเดอร์ทั่วไป
    expect(pages[pages.length - 1].some((o) => o.kind === 'qr')).toBe(true)
    expect(pageTexts(pages[pages.length - 1])).toContain('SCAN FOR MORE')
  })
})

describe('R186 — NOTICE ไดนามิก: สั้นแถวเดียว ยาวสองแถว', () => {
  const base: PrintOrderData = {
    order_number: 'BMB-4',
    items: [{ product_name: 'ข้าวมันไก่', quantity: 1, unit_price: 50 }],
    total_amount: 50,
  }
  const noticeValueCount = (o: PrintOrderData) => {
    const [page] = stickerDrawPages(o)
    const noticeLab = page.find((x): x is Extract<StickerOp, { kind: 'text' }> => x.kind === 'text' && x.text === 'NOTICE')
    const secLab = page.find((x): x is Extract<StickerOp, { kind: 'text' }> => x.kind === 'text' && x.text === '[ DELIVERY / CUSTOMER ]')
    expect(noticeLab && secLab).toBeTruthy()
    return page.filter(
      (x): x is Extract<StickerOp, { kind: 'text' }> =>
        x.kind === 'text' && x.x === 16 + 170 && x.y >= noticeLab!.y && x.y < secLab!.y,
    ).length
  }

  it('NOTICE ว่าง = 1 แถว (-)', () => {
    expect(noticeValueCount(base)).toBe(1)
  })

  it('NOTICE ยาว = 2 แถวเท่าเดิม', () => {
    expect(noticeValueCount({ ...base, special_instructions: 'ก'.repeat(80) })).toBe(2)
  })
})

describe('R186 — HTML หลายใบต่อกัน (เส้นทางสำรองตรงกับ PNG)', () => {
  it('ออเดอร์ยาว: R241 ลงใบเดียว · รายละเอียดแอดออนครบ (ตัดหัวข้อกลุ่ม) ไม่มี …', async () => {
    const html = await buildBmbStickerHtml(hugeOrder, new Date('2026-12-10T08:08:00+07:00'))
    expect((html.match(/class="sheet"/g) || []).length).toBe(1)
    expect(html).not.toContain('(มีต่อดวงหน้า)')
    const spanText = [...html.matchAll(/<span>([^<]*)<\/span>/g)]
      .map((m) => m[1])
      .join('')
      .replace('(มีต่อดวงหน้า)', '')
      .split(hugeOrder.order_number)
      .join('')
    for (const w of ALL_ADDON_WORDS) expect(spanText).toContain(w)
    for (const h of ['น้ำจิ้มฟรีในเมนู', 'Add-On / ท็อปปิ้ง', 'น้ำตาจันทร์']) expect(spanText).not.toContain(h)
    expect(spanText).toContain('ข้าวราด เนื้อผัดซอส')
    expect(spanText).not.toContain('…')
    expect(spanText).not.toMatch(EMOJI_RE)
  })
})
