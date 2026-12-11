// ============================================
// Bite Me Baby — R189 tests (Owner 2026-12-10, อนุมัติ 4 ข้อ + เพิ่มเติม):
// "ยังพิมกระโดดข้ามดวง ... ต้องใช้ให้เต็มบรรทัดหน้าถึงหลังยาวมาจนบรรทัดสุดท้ายก่อน Notice
//  ถ้าไม่พอจริงๆก็ลด NOTICE จาก 2 ให้เหลือ 1 ... ดวงเดียวอาจจะพอด้วยซ้ำ"
// + "ถ้ายาวมากถึงใช้ตัดบล็อก QR ออกทั้งหมดนะ ... ใส่บรรทัด thank you for love 💕
//    (font ขนาดเท่า scan for more) ได้ไหม"
// 1) แถวต่อของ ORDER LIST เริ่มค่าติด ':' (x=52px) — กว้าง 404px แทน 270px
// 2) ตัด QR เฉพาะชั้นบีบสุด (ยาวมาก): เหลือ "Thank You for love ♥" ขนาด SCAN FOR MORE (24px)
//    (♥ วาดได้จริงบนเครื่องพิมพ์ ส่วน emoji 💕 จะเป็นกล่องดำ)
// 3) ชั้นปกติ/บีบยังเก็บ QR ไว้ — 312 ลงดวงเดียวที่ชั้นปกติพร้อม QR
// ============================================
import { describe, it, expect } from 'vitest'
import { stickerDrawPages, STICKER_PX_H, type StickerOp } from '@/lib/stickerPng'
import { stickerFormFields } from '@/lib/stickerForm'
import { buildBmbStickerHtml, type PrintOrderData } from '@/lib/printService'
import niimbotSrc from '@/lib/niimbotBt.ts?raw'

// ออเดอร์จริง 312 (จาก DB — ชื่อมี emoji ตามระบบจริง)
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

// ออเดอร์ยาวระดับบีบสุด (25 รายการ + NOTICE ยาว 2 แถว) — ต้องตัด QR ถึงจะลงดวงเดียว (PNG)
// R191: เพิ่มจาก 20 เป็น 25 รายการ — 20 รายการลงชั้น compactn1 (17px) ได้แล้ว ไม่ถึงบีบสุด
const squeezeOrder: PrintOrderData = {
  order_number: 'PO-20261210-312',
  special_instructions: 'ขอแยกน้ำจิ้มใส่ถุงเล็ก ๆ แยกต่างหากนะครับ ขอบคุณครับ',
  items: Array.from({ length: 25 }, (_, i) => ({
    product_name: `เมนูทดสอบที่ ${i + 1}`,
    quantity: 1,
    unit_price: 10,
  })),
  total_amount: 250,
}

function pageTexts(page: StickerOp[]): string[] {
  return page.filter((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text').map((o) => o.text)
}

describe('R189-1 · แถวต่อติด ":" (ใช้ความกว้างเต็มใบ)', () => {
  it('312: ค่าแถวต่อเริ่ม x=52 (M+36) — แถวแรกยังอยู่หลังป้ายที่ x=186 (R194: ฟอนต์ 20px)', () => {
    const pages = stickerDrawPages(order312, 0, STICKER_PX_H, new Date('2026-12-10T13:30:00+07:00'))
    // R195: 312 ที่ 20px = 7 บรรทัด จบใบเดียวแบบตัด QR เหลือ Thank You (ไม่แบ่งดวง ไม่ลดขนาด)
    expect(pages.length).toBe(1)
    const vals = pages[0].filter(
      (o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.size === 20,
    )
    const olVals = vals.filter((o) => o.x === 16 + 170 || o.x === 16 + 36)
    expect(olVals.some((o) => o.x === 16 + 36)).toBe(true) // แถวต่อติด ':'
    expect(olVals.some((o) => o.x === 16 + 170)).toBe(true) // แถวแรกหลังป้าย
  })

  it('312: 20px จบใบเดียว Thank You ไม่มี QR (R195 ไม่ลดขนาด ไม่แบ่งดวง)', () => {
    const pages = stickerDrawPages(order312)
    expect(pages.length).toBe(1)
    expect(pages[0].some((o) => o.kind === 'qr')).toBe(false)
    expect(pageTexts(pages[0])).toContain('Thank You for love ♥')
    expect(pageTexts(pages[0])).not.toContain('SCAN FOR MORE')
    const f = stickerFormFields(order312)
    expect(f.orderListLines.length).toBeLessThanOrEqual(6)
  })
})

describe('R189-2 · R194: ไม่ลดขนาดแล้ว — ยาวมากแบ่งดวงที่ 20px (QR ยังอยู่ทุกออเดอร์)', () => {
  it('PNG ยาว (25 รายการ): 20px แบ่งดวง · QR ดวงท้าย · ไม่มี Thank You ♥ แบบบีบสุด', () => {
    const pages = stickerDrawPages(squeezeOrder)
    expect(pages.length).toBeGreaterThanOrEqual(2)
    expect(pages[pages.length - 1].some((o) => o.kind === 'qr')).toBe(true)
    const texts = pageTexts(pages[pages.length - 1])
    expect(texts).toContain('SCAN FOR MORE')
    expect(texts).not.toContain('Thank You for love ♥')
    const olSizes = new Set(
      pages.flatMap((p) => p.filter(
        (o): o is Extract<StickerOp, { kind: 'text' }> =>
          o.kind === 'text' && (o.x === 16 + 170 || o.x === 16 + 36) && o.text !== squeezeOrder.order_number,
      )).map((o) => o.size),
    )
    expect(olSizes.has(20)).toBe(true)
  })

  it('HTML ยาว (18 รายการ): ใบเดียวแบบเปล่า ไม่มี QR/Thank You (R195 ตัดจบที่ [PAID])', async () => {
    // HTML ฟอนต์ = 7.5px เท่า ORDER ID ของ HTML (สเกลเดียว) — 18 รายการ 9 บรรทัดจบใบเดียวแบบเปล่า
    const htmlSqueeze: PrintOrderData = {
      ...squeezeOrder,
      items: Array.from({ length: 18 }, (_, i) => ({
        product_name: `เมนูทดสอบที่ ${i + 1}`,
        quantity: 1,
        unit_price: 10,
      })),
      total_amount: 180,
    }
    const html = await buildBmbStickerHtml(htmlSqueeze, new Date('2026-12-10T13:30:00+07:00'))
    expect((html.match(/class="sheet"/g) || []).length).toBe(1)
    expect(html).toContain('[PAID]')
    expect(html).not.toContain('>SCAN FOR MORE<')
    expect(html).not.toContain('class="qrwrap"')
    expect(html).not.toContain('>Thank You for love ♥<')
    expect(html).not.toContain('f col squeeze')
  })

  it('HTML ปกติ (312): ยังมี QR + SCAN FOR MORE เหมือนเดิม', async () => {
    const html = await buildBmbStickerHtml(order312, new Date('2026-12-10T13:30:00+07:00'))
    expect(html).toContain('SCAN FOR MORE')
    expect(html).toContain('qrwrap')
  })
})

describe('R189-3 · เชื่อมต่อ Bluetooth ก้อนเดียว (dedupe)', () => {
  it('niimbotBt: ensureConnected เป็น promise เดียว — warm/พิมพ์ทั้งสองทาง await มัน', () => {
    expect(niimbotSrc).toContain('let connectPromise')
    expect(niimbotSrc).toContain('function ensureConnected')
    const awaits = niimbotSrc.match(/await ensureConnected\(N\)/g) || []
    expect(awaits.length).toBeGreaterThanOrEqual(3)
  })
})
