// ============================================
// Bite Me Baby — R188 tests (Owner 2026-12-10, อนุมัติ 4 ข้อ):
// "มันยังกระโดดข้ามดวง และทำไมต้องเอาอักษรไว้ตรงกลาง ต้องใช้ให้เต็มบรรทัด
//  หน้าถึงหลังยาวมาจนบรรทัดสุดท้ายก่อน Notice ถ้าไม่พอจริงๆก็ลด NOTICE จาก 2 เหลือ 1
//  ไม่ใช่บรรทัดละออเดอร์มันไม่มีทางพอหรอก เผลอๆดวงเดียวอาจจะพอด้วยซ้ำ"
// 1) วัดความกว้างเป็น grapheme cluster (30/36/40) — บรรทัดเต็มขอบจริง ไม่ใช่ code unit
// 2) ชั้นบีบสุด (NOTICE 1 แถว) ก่อนยอมแบ่งดวง — 312 ลงดวงเดียว
// 3) รวมศูนย์การเชื่อมต่อ Bluetooth เป็น promise เดียว (warm+พิมพ์รออันเดียวกัน ไม่มีหน้าต่างซ้อน)
// 4) ดวงว่างกลางใบ (งานแยกรายดวงของเฟิร์มแวร์) หมดไปเมื่อลงดวงเดียว — แบ่งดวงเป็นทางสุดท้ายเท่านั้น
// ============================================
import { describe, it, expect } from 'vitest'
import {
  stickerFormFields,
} from '@/lib/stickerForm'
import {
  stickerDrawPages, STICKER_PLAN_CANDIDATES, STICKER_PX_H, type StickerOp,
} from '@/lib/stickerPng'
import type { PrintOrderData } from '@/lib/printService'
import niimbotSrc from '@/lib/niimbotBt.ts?raw'

// eslint-disable-next-line no-misleading-character-class -- เจตนาตรวจจับ emoji+ตัวประกอบคงค้าง
const EMOJI_RE = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FB}\uFE0F\u20E3]/u

// ออเดอร์จริงจากรูป/DB: PO-20261210-312 (4 เมนู + แอดออน — ชื่อมี emoji ตามระบบจริง)
const order312: PrintOrderData = {
  order_number: 'PO-20261210-312',
  customer_name: 'Siam Portal Customer',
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

function pageTexts(page: StickerOp[]): string[] {
  return page.filter((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text').map((o) => o.text)
}
function valueTexts(page: StickerOp[]): string[] {
  // R189: ค่าแถวต่ออยู่ x=52 (M+36) นอกเหนือคอลัมน์หลัก 186
  return page
    .filter((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && (o.x === 16 + 170 || o.x === 16 + 36))
    .map((o) => o.text)
}

describe('R188-1 · วัดความกว้างจริง (เต็มบรรทัดหน้าถึงหลัง)', () => {
  it('metadata สเกลเดียว (R240 supersede R196): ฟอนต์ 22px เท่า ORDER ID · ช่องไฟ 25 (ฟอนต์ไม่ลด)', () => {
    expect(STICKER_PLAN_CANDIDATES.map((c) => c.fontPx)).toEqual([22])
    expect(STICKER_PLAN_CANDIDATES.map((c) => c.rowPx)).toEqual([25])
  })

  it('312: ชื่อทุกเมนู + รายละเอียดแอดออนครบ (R241: ตัดเฉพาะหัวข้อกลุ่ม)', () => {
    const f = stickerFormFields(order312)
    const joined = f.orderListLines.join('').replace(/ /g, '')
    for (const w of [
      'ข้าวลาบอกไก่+ไข่ต้มx1', 'ไข่ต้มยางมะตูม', 'พริกตำบาหลี',
      'อกไก่หั่นเต๋าทอดอินโด', 'ปลานิลนึ่งสมุนไพรผักรวม',
      'ข้าวหมูสามชั้นผัดหม่าล่าสไตล์เสฉวน', 'ไข่ดองซีอิ๊ว',
    ]) {
      expect(joined).toContain(w.replace(/ /g, ''))
    }
    for (const h of ['Add-On/ท็อปปิ้ง', 'น้ำตาจันทร์/ขนาดทดลอง']) expect(joined).not.toContain(h)
    expect(joined).not.toMatch(EMOJI_RE)
  })
})

describe('R188-2 · 312 ที่ 20px ช่องไฟ 24 (R196: จบใบเดียวมี QR ไม่ล้น)', () => {
  it('stickerDrawPages = 1 ดวง · มี QR · ทุก op ในขอบ', () => {
    const pages = stickerDrawPages(order312, 0, STICKER_PX_H, new Date('2026-12-10T10:30:00+07:00'))
    expect(pages.length).toBe(1)
    const rect = pages[0].find((o): o is Extract<StickerOp, { kind: 'rect' }> => o.kind === 'rect')
    expect(rect?.h).toBe(STICKER_PX_H)
    expect(pages[0].some((o) => o.kind === 'qr')).toBe(true)
    expect(pageTexts(pages[0])).toContain('SCAN FOR MORE')
    expect(pageTexts(pages[0]).some((t) => t.includes('มีต่อดวงหน้า'))).toBe(false)
    for (const page of pages) {
      for (const op of page) {
        if (op.kind === 'text') expect(op.y).toBeLessThanOrEqual(STICKER_PX_H)
        if (op.kind === 'qr') expect(op.y + op.size).toBeLessThanOrEqual(STICKER_PX_H)
      }
    }
  })
})

describe('R188-2b · R240: ยาวเกินใบเดียว → แบ่งดวงที่ 22px · NOTICE ยุบ 1 แถวดวงท้าย', () => {
  it('metadata สเกลเดียว (R240 supersede R196): 22px · rowPx=25 · มี QR เสมอ', () => {
    expect(STICKER_PLAN_CANDIDATES).toEqual([{ scale: 1, fontPx: 22, rowPx: 25, qr: true }])
  })

  it('ออเดอร์ยาว: แบ่งดวง + NOTICE แสดง 1 แถวบนดวงท้าย (มี …)', () => {
    const longNotice = 'ขอแยกน้ำจิ้มใส่ถุงเล็ก ๆ แยกต่างหากนะครับ ขอบคุณครับ'
    const squeezed: PrintOrderData = {
      order_number: 'PO-20261210-312',
      special_instructions: longNotice,
      items: Array.from({ length: 25 }, (_, i) => ({
        product_name: `เมนูทดสอบที่ ${i + 1}`,
        quantity: 1,
        unit_price: 10,
      })),
      total_amount: 250,
    }
    const pages = stickerDrawPages(squeezed)
    expect(pages.length).toBeGreaterThanOrEqual(2)
    const page = pages[pages.length - 1]
    const noticeLab = page.find((x): x is Extract<StickerOp, { kind: 'text' }> => x.kind === 'text' && x.text === 'NOTICE')
    const secLab = page.find((x): x is Extract<StickerOp, { kind: 'text' }> => x.kind === 'text' && x.text === '[ DELIVERY / CUSTOMER ]')
    expect(noticeLab && secLab).toBeTruthy()
    const noticeVals = page.filter(
      (x): x is Extract<StickerOp, { kind: 'text' }> =>
        x.kind === 'text' && x.x === 16 + 170 && x.y >= noticeLab!.y && x.y < secLab!.y,
    )
    expect(noticeVals.length).toBe(1)
    expect(noticeVals[0].text).toContain('…')
  })
})

describe('R188-3 · เชื่อมต่อ Bluetooth ก้อนเดียว (กันหน้าต่างซ้อน)', () => {
  it('niimbotBt: ensureConnected คืน promise เดียวกันทุกเส้นทาง (warm + printSticker + printStickers)', () => {
    expect(niimbotSrc).toContain('connectPromise')
    expect(niimbotSrc).toContain('function ensureConnected')
    const calls = niimbotSrc.match(/await ensureConnected\(N\)/g) || []
    expect(calls.length).toBeGreaterThanOrEqual(2)
  })
})
