// ============================================
// Bite Me Baby — R187 tests (Owner 2026-12-10, อนุมัติ 5 ข้อ):
// 1) โหมดบีบลงดวงเดียว (32 ตัว/แถว · ฟอนต์ 17 · ช่องไฟ 26) — ออเดอร์จริง 859 ลง 1 ดวง
// 2) แบ่งดวงไร้รอยต่อ — ดวงต่อไม่มีโลโก้ มีบรรทัดเดียว "ORDER LIST ต่อ · {เลขท้าย}"
// 3) stream เต็มบรรทัด — เลิกบรรทัดสั้นกุดจากแพ็กตามรายการ
// 4) warm connection ในจังหวะคลิก — แก้ auto-print พังทุกครั้ง (gesture หมดอายุ)
// 5) ตัวนับแยกชั้น stuck (งานค้าง/พัง) vs nojob (ยังไม่มีงาน)
// ============================================
import { describe, it, expect } from 'vitest'
import { packStickerLinesPx, stickerFormFields, defaultTextMeasurer } from '@/lib/stickerForm'
import {
  stickerDrawPages, STICKER_PLAN_CANDIDATES, STICKER_PX_H, type StickerOp,
} from '@/lib/stickerPng'
import { stickerQueueState, type PrintOrderData } from '@/lib/printService'
import niimbotSrc from '@/lib/niimbotBt.ts?raw'
import adminOrdersSrc from '@/pages/admin/AdminOrders.tsx?raw'
import adminPosSrc from '@/pages/admin/AdminPos.tsx?raw'

// ออเดอร์จริง 859 (ดึงจาก DB 2026-12-10): 2 เมนู + แอดออน — ชื่อมี emoji ตามระบบจริง
const order859: PrintOrderData = {
  order_number: 'PO-20261210-859',
  customer_name: 'พิชชา',
  customer_phone: '0942649269',
  items: [
    {
      product_name: '🍤 ข้าวกุ้งกระเทียม',
      quantity: 1,
      unit_price: 79,
      customizations: {
        addOns: [
          { addonId: 'ag-1796529013850-24213', addonName: '🥚 Add-On / ท็อปปิ้ง', selections: ['ข้าวหอมมะลิสุก 150 ml'] },
          { addonId: 'ag-1796785534973-68741', addonName: '🌶️ น้ำตาจันทร์ / ขนาดทดลอง', selections: ['พริกเกลือจันท์ (ต้นตำรับ)'] },
        ],
      },
    },
    {
      product_name: '🐷 ข้าวหมูสามชั้นผัดหม่าล่าสไตล์เสฉวน',
      quantity: 1,
      unit_price: 79,
    },
  ],
  total_amount: 177.2,
  payment_method: 'promptpay_qr',
  delivery_method: 'self_delivery',
  order_mode: 'PRE_ORDER',
  scheduled_date: '2026-12-10',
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

describe('R187-3 · stream เต็มบรรทัด (เลิกสั้นกุดตามรายการ)', () => {
  it('บรรทัดเต็มเกือบชนขอบทั้งสาย (ยกเว้นบรรทัดสุดท้าย) · ครบทุกคำ · ไม่เกินความกว้าง', () => {
    const f = stickerFormFields(order859)
    // R193: วัดความกว้างจริงแทนการนับคลัสเตอร์ — ทุกบรรทัด ≤ ความกว้างคอลัมน์ (แรก 270 · ต่อ 404)
    for (const [idx, ln] of f.orderListLines.entries()) {
      expect(defaultTextMeasurer(ln, 19)).toBeLessThanOrEqual(idx === 0 ? 270 : 404)
    }
    // โหมดบีบเดิมเทียบเท่า: แพ็กที่ฟอนต์ 17px ความกว้างคอลัมน์เดียวกัน
    const body = packStickerLinesPx(f.orderListSegs, defaultTextMeasurer, 17, 270, 404)
    for (let i = 0; i < body.length - 1; i++) {
      // บรรทัดที่ไม่ใช่บรรทัดสุดท้ายต้องกว้าง ≥72% ของคอลัมน์ (จุดตัดที่ตัวคั่นในโซนขอบแถว)
      const w = defaultTextMeasurer(body[i], 17)
      expect(w, `บรรทัด ${i + 1} ต้องเกือบเต็ม`).toBeGreaterThanOrEqual((i === 0 ? 270 : 404) * 0.72)
      expect(w).toBeLessThanOrEqual(i === 0 ? 270 : 404)
    }
    const joined = body.join('')
    // R240: รายละเอียดแอดออนไม่พิมพ์ลงสติกเกอร์ — เหลือชื่อไอเท็ม xจำนวน (stream ยังเต็มบรรทัดตามแพ็กเก่า)
    expect(joined).toContain('ข้าวกุ้งกระเทียม x1')
    expect(joined).toContain('ข้าวหมูสามชั้นผัดหม่าล่าสไตล์เสฉวน')
    expect(joined).not.toContain('ข้าวหอมมะลิสุก 150 ml')
    expect(joined).not.toContain('…')
  })
})

describe('R187-1 · ออเดอร์ 859 ลงดวงเดียวด้วยโหมดบีบ (ไม่แบ่งดวง)', () => {
  it('stickerDrawPages = 1 ดวง · สูง 709 · QR อยู่ครบ · ไม่มีเครื่องหมายต่อ', () => {
    const pages = stickerDrawPages(order859, 0, STICKER_PX_H, new Date('2026-12-10T09:12:00+07:00'))
    expect(pages.length).toBe(1)
    const rect = pages[0].find((o): o is Extract<StickerOp, { kind: 'rect' }> => o.kind === 'rect')
    expect(rect?.h).toBe(STICKER_PX_H)
    expect(pages[0].some((o) => o.kind === 'qr')).toBe(true)
    expect(pageTexts(pages[0]).some((t) => t.includes('มีต่อดวงหน้า'))).toBe(false)
    const joined = valueTexts(pages[0]).join('').replace(/ /g, '')
    // R241: รายละเอียดแอดออนพิมพ์เหมือนเดิม (ตัดเฉพาะหัวข้อกลุ่ม)
    expect(joined).toContain('ข้าวหอมมะลิสุก150ml')
    expect(joined).toContain('พริกเกลือจันท์')
    expect(joined).not.toContain('Add-On/ท็อปปิ้ง')
    expect(joined).toContain('ข้าวกุ้งกระเทียมx1')
    expect(joined).toContain('ข้าวหมูสามชั้นผัดหม่าล่าสไตล์เสฉวนx1')
  })

  it('NOTICE ยาว 2 แถวก็ยังลงดวงเดียว (โหมดบีบ single=6)', () => {
    const pages = stickerDrawPages({ ...order859, special_instructions: 'ขอแยกน้ำจิ้มใส่ถุงเล็ก ๆ แยกต่างหากนะครับ ขอบคุณครับ' })
    expect(pages.length).toBe(1)
  })

  it('metadata สเกลเดียว (R240 supersede R196): 22px rowPx=25 มี QR เสมอ (ไม่ลดขนาด)', () => {
    expect(STICKER_PLAN_CANDIDATES).toEqual([{ scale: 1, fontPx: 22, rowPx: 25, qr: true }])
  })
})

describe('R187-2 · แบ่งดวงไร้รอยต่อ (ยาวเกินโหมดบีบ)', () => {
  const many: PrintOrderData = {
    order_number: 'PO-20261210-859',
    // R189: เพิ่มเป็น 40 รายการ — 25 รายการลงดวงเดียวด้วยบีบสุดแล้ว (แถวต่อกว้าง 44/52/60 คลัสเตอร์)
    items: Array.from({ length: 40 }, (_, i) => ({ product_name: `เมนูทดสอบที่ ${i + 1}`, quantity: 1, unit_price: 10 })),
    total_amount: 400,
  }

  it('ดวง 2 ไม่มีโลโก้/ไม่มี ORDER ID เต็มแถว — มีบรรทัดเดียว "ORDER LIST ต่อ · 859"', () => {
    const pages = stickerDrawPages(many)
    expect(pages.length).toBeGreaterThanOrEqual(2)
    const texts2 = pageTexts(pages[1])
    expect(texts2[0]).toBe('ORDER LIST ต่อ · 859')
    expect(texts2).not.toContain('BITE ME BABY')
    expect(texts2).not.toContain('ORDER ID')
    expect(pageTexts(pages[0])).toContain('BITE ME BABY')
    expect(pageTexts(pages[0]).some((t) => t.includes('มีต่อดวงหน้า'))).toBe(true)
  })

  it('เนื้อหาต่อกันครบทุกเมนู · ไม่มี … · ทุกดวงสูง 709 · R194: QR ดวงสุดท้าย (ไม่ลดขนาด ตัด QR)', () => {
    const pages = stickerDrawPages(many)
    const joined = pages.flatMap(valueTexts).join('')
    expect(joined.replace(/ /g, '')).toContain('เมนูทดสอบที่40')
    expect(joined).not.toContain('…')
    for (const page of pages) {
      const rect = page.find((o): o is Extract<StickerOp, { kind: 'rect' }> => o.kind === 'rect')
      expect(rect?.h).toBe(STICKER_PX_H)
    }
    // R194: แบ่งดวงที่ 20px — มี QR เฉพาะดวงสุดท้าย (ส่วนท้ายอยู่ที่นั่น) · ดวงต้น/กลางไม่มี QR
    expect(pages.slice(0, -1).every((p) => !p.some((o) => o.kind === 'qr'))).toBe(true)
    expect(pages[pages.length - 1].some((o) => o.kind === 'qr')).toBe(true)
    expect(pageTexts(pages[pages.length - 1])).toContain('SCAN FOR MORE')
  })
})

describe('R187-4 · warm connection ในจังหวะคลิก (แก้ auto-print พังทุกครั้ง)', () => {
  it('niimbotBt: มี niimbotWarmConnection ที่เรียก connect ของไลบรารี (ใช้ซ้ำเงียบ ๆ เมื่อเชื่อมอยู่)', () => {
    expect(niimbotSrc).toContain('export function niimbotWarmConnection')
    expect(niimbotSrc).toContain('N.connect(B1_PRO_MODEL)')
  })

  it('AdminOrders: เตะ warm ทั้งทางรับตรงและประตูสลิป · POS: เตะก่อนสร้างออเดอร์', () => {
    const kicks = adminOrdersSrc.match(/void niimbotWarmConnection\(\)/g) || []
    expect(kicks.length).toBeGreaterThanOrEqual(2)
    expect(adminPosSrc).toContain('void niimbotWarmConnection()')
  })
})

describe('R187-5 · ตัวนับแยกชั้น stuck vs nojob', () => {
  it('stickerQueueState: pending/cancelled/failed=na · printed=printed · ไม่มีงาน=nojob · งานค้าง=stuck', () => {
    expect(stickerQueueState('pending', undefined)).toBe('na')
    expect(stickerQueueState('cancelled', 'failed')).toBe('na')
    expect(stickerQueueState('confirmed', 'printed')).toBe('printed')
    expect(stickerQueueState('confirmed', undefined)).toBe('nojob')
    expect(stickerQueueState('preparing', 'failed')).toBe('stuck')
    expect(stickerQueueState('delivered', 'requested')).toBe('stuck')
    expect(stickerQueueState('confirmed', 'sent')).toBe('stuck')
    expect(stickerQueueState('confirmed', 'acknowledged')).toBe('stuck')
  })

  it('AdminOrders: ชิปแสดงสองตัวนับแยกกัน (testid ครบ)', () => {
    expect(adminOrdersSrc).toContain('data-testid="sticker-pending-count"')
    expect(adminOrdersSrc).toContain('data-testid="sticker-nojob-count"')
    expect(adminOrdersSrc).toContain('stickerQueueState')
  })
})
