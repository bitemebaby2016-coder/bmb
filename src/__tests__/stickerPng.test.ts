// ============================================
// Bite Me Baby — R30 tests: stickerDrawList (layout pure) + ขอบ 472×709
// · R66 (2026-11-04): noStroke 3 คำ · block ORDER LIST 4 แถว · QR เว้นขอบล่าง 5% · ช่องไฟ ROW คงที่
// ============================================
import { describe, it, expect } from 'vitest'
import { stickerDrawList, stickerDrawPages, calibrationDrawList, clampFeedOffset, clampFaceHeight, stickerPageHeight, STICKER_PX_W, STICKER_PX_H, STICKER_BOTTOM_PCT, type StickerOp } from '@/lib/stickerPng'
import type { PrintOrderData } from '@/lib/printService'
import stickerSrc from '@/lib/stickerPng.ts?raw'

const order: PrintOrderData = {
  order_number: 'BMB-20261030-0042',
  created_at: '2026-10-30T12:00:00+07:00',
  customer_name: 'สมชาย ใจดี',
  customer_phone: '0819998888',
  items: [
    { product_name: 'ข้าวมันไก่', quantity: 1, unit_price: 50 },
    { product_name: 'น้ำชา', quantity: 2, unit_price: 15, special_request: 'ไม่หวาน' },
  ],
  total_amount: 80,
  special_instructions: 'ไม่ใส่ถุง',
}

function texts(ops: StickerOp[]): string[] {
  return ops.filter((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text').map((o) => o.text)
}

describe('stickerDrawList — layout บนผืน 472×709 (40×60 @300dpi)', () => {
  it('R56: ป้ายครบทุกช่องแบบฟอร์มใหม่ + ค่าจากแบบฟอร์ม', () => {
    const ops = stickerDrawList(order)
    const t = texts(ops)
    expect(t).toContain('BITE ME BABY')
    expect(t).toContain('" More Than Dellicious "')
    expect(t).toContain('Date :')
    expect(t).toContain('TIME :')
    expect(t.some((x) => x.includes('Pre-Order'))).toBe(true)
    expect(t.some((x) => x.includes('Same Day'))).toBe(true)
    expect(t.some((x) => x.includes('ทานที่ร้าน'))).toBe(true)
    expect(t.some((x) => x.includes('ส่งที่บ้าน'))).toBe(true) // R229: เดิม "สั่งกลับบ้าน"
    expect(t.some((x) => x.includes('รับที่ร้าน'))).toBe(true)
    expect(t).toContain('ORDER ID')
    expect(t).toContain('ORDER LIST')
    expect(t).toContain('NOTICE')
    expect(t).toContain('[ DELIVERY / CUSTOMER ]')
    expect(t).toContain('Attn :')
    expect(t).toContain('Add :')
    expect(t).toContain('[ TOTAL NET ] :')
    expect(t.some((x) => x.includes('[ DELIVERY FEE ]'))).toBe(true) // R240: แยกบรรทัดเหนือ TOTAL
    expect(t.some((x) => x.startsWith('[PAID] :'))).toBe(true)
    expect(t.some((x) => x.includes('PROMPT PAY'))).toBe(true) // R229: เดิม QR PROMPTPAY
    expect(t.some((x) => x.includes('CASH'))).toBe(true) // R229: เดิม COD
    expect(t.some((x) => x.startsWith('สมชาย ใจดี'))).toBe(true)
    expect(t.some((x) => x.includes('0819998888'))).toBe(true)
    expect(t.some((x) => x.includes('THB'))).toBe(true)
    expect(t).toContain('SCAN FOR MORE')
    // แบบใหม่ (ตามภาพ Owner) = ไม่มี 3 บรรทัดไทยใต้ QR เหมือนแบบเก่า
    expect(t).not.toContain('รายละเอียดการซื้อ')
    expect(t).toContain('Thank You for love !')
    // R187: stream เต็มบรรทัด — ข้อความรายการต่อกันในบรรทัดเดียวได้ ไม่ใช่ op ต่อรายการ
    expect(t.some((x) => x.includes('ข้าวมันไก่ x1'))).toBe(true)
    expect(t.join('')).toContain('น้ำชา x2')
    // R240: โน้ตรายเมนู (special_request) ไม่พิมพ์ลง ORDER LIST แล้ว (ไปช่อง NOTICE แทน — collectOrderNotices)
    expect(t.join('')).not.toContain('(ไม่หวาน)')
    expect(t.join('')).toContain('ไม่หวาน')
    expect(t).toContain('BMB-20261030-0042')
  })
it('R59 (Owner): mode/svc = เท่ากัน 26px (ใหญ่สุดตามวัด — วงกลมใหญ่ขึ้นตาม) · paid = 20 · ระยะบรรทัดไม่ทับกัน', () => {
    const ops = stickerDrawList(order)
    const find = (needle: string) => ops.find((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.text.includes(needle))
    const mode = find('Pre-Order')
    const svc = find('ทานที่ร้าน')
    const shift = find('รอบเช้า')
    const paid = ops.find((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.text.startsWith('[PAID]'))
    expect(mode).toBeTruthy()
    expect(svc).toBeTruthy()
    expect(shift).toBeTruthy()
    expect(paid).toBeTruthy()
    // เท่ากัน (Owner: svc = หัวข้อ) + ใหญ่สุดที่ row ยาวสุด (svc) ยังพอดี 440px (วัด 432.83 @26 · @27 = 449.48 ล้น — e2e/r59_sticker_fit.json)
    expect(mode!.size).toBe(26)
    expect(svc!.size).toBe(26)
    expect(shift!.size).toBe(26)
    // [PAID] ใหญ่สุดที่พอดี (421.52 @20 · @21 = 442.6 ล้น)
    expect(paid!.size).toBe(20)
    // ระยะ mode→svc / svc→shift / shift→บรรทัดถัดไป ต้อง ≥ ขนาดฟอนต์ (ไม่งั้นหัวแถวชนท้ายแถว)
    expect(svc!.y - mode!.y).toBeGreaterThanOrEqual(26)
    expect(shift!.y - svc!.y).toBeGreaterThanOrEqual(26)
    const orderId = find('ORDER ID')
    expect(orderId).toBeTruthy()
    expect(orderId!.y - shift!.y).toBeGreaterThanOrEqual(26)
    // R66/R74: ช่องไฟระหว่างบรรทัดเท่ากัน = ROW คงที่ 30px ทุกแถวข้อความ (ยกเว้นหัวแบรนด์)
    expect(mode!.y - find('Date :')!.y).toBe(30)
    expect(svc!.y - mode!.y).toBe(30)
    expect(shift!.y - svc!.y).toBe(30) // R74: บรรทัดสถานะรอบอยู่ระหว่าง svc กับ ORDER ID
    expect(orderId!.y - shift!.y).toBe(30)
  })

  it('R66+R184: 7 รายการ = 4 แถวพอ · เกินนั้นใช้แถวเพิ่ม ไม่ตัด … · ทุกพิกัดอยู่ในขอบ (ไม่ล้นใบ)', () => {
    const many: PrintOrderData = {
      ...order,
      items: Array.from({ length: 7 }, (_, i) => ({ product_name: 'เมนู' + (i + 1), quantity: 1, unit_price: 10 })),
    }
    const ops = stickerDrawList(many)
    // 7 รายการ = แพ็ก stream เต็มบรรทัด (R187) — เช็กจากค่าทุกคอลัมน์ (186 แถวแรก + 52 แถวต่อ R189) ต่อกันครบทุกเมนู
    const joinedVals = (list: StickerOp[]) =>
      list.filter((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && (o.x === 16 + 170 || o.x === 16 + 36)).map((o) => o.text).join('')
    expect(joinedVals(ops)).toContain('เมนู1')
    expect(joinedVals(ops)).toContain('เมนู7')
    // R184 (Owner 2026-12-09): เกิน 4 บรรทัด = เพิ่มแถวแสดงทุกรายการ ไม่ตัด … (เดิมตัดทิ้ง)
    const over = stickerDrawList({
      ...order,
      items: Array.from({ length: 11 }, (_, i) => ({ product_name: 'เมนู' + (i + 1), quantity: 1, unit_price: 10 })),
    })
    const ot = texts(over)
    expect(ot.some((x) => x.includes('…'))).toBe(false)
    expect(joinedVals(over)).toContain('เมนู9')
    expect(joinedVals(over)).toContain('เมนู11')

    for (const op of ops) {
      if (op.kind === 'text') {
        expect(op.x).toBeGreaterThanOrEqual(0)
        expect(op.x).toBeLessThanOrEqual(STICKER_PX_W)
        expect(op.y).toBeGreaterThanOrEqual(0)
        expect(op.y).toBeLessThanOrEqual(STICKER_PX_H)
      } else if (op.kind === 'qr') {
        expect(op.x + op.size).toBeLessThanOrEqual(STICKER_PX_W)
        expect(op.y + op.size).toBeLessThanOrEqual(STICKER_PX_H)
      }
    }
    // QR op อยู่จริง + ไม่ชนส่วนหัว
    const qr = ops.find((o) => o.kind === 'qr') as Extract<StickerOp, { kind: 'qr' }> | undefined
    expect(qr).toBeTruthy()
    expect(qr!.y).toBeGreaterThan(300)
  })
})
describe('R33 — clampFeedOffset / stickerPageHeight (ชดเชยฟีด)', () => {
  it('clamp: ปัดเป็นจำนวนเต็ม · ขอบ −40..300 · NaN/undefined → 0', () => {
    expect(clampFeedOffset(0)).toBe(0)
    expect(clampFeedOffset(12.6)).toBe(13)
    expect(clampFeedOffset(-3.4)).toBe(-3)
    expect(clampFeedOffset(-999)).toBe(-40)
    expect(clampFeedOffset(9999)).toBe(300)
    expect(clampFeedOffset(NaN)).toBe(0)
    expect(clampFeedOffset(undefined as unknown as number)).toBe(0)
  })

  it('stickerPageHeight (R41): หน้า = 709 เท่านั้น — offset ไม่ยืดหน้า (บวก/ติดลบ เหมือนกันหมด · หลักฐาน: +62/ใบ = ข้ามดวงสะสม)', () => {
    expect(stickerPageHeight(0)).toBe(709)
    expect(stickerPageHeight(100)).toBe(709)
    expect(stickerPageHeight(-40)).toBe(709)
    expect(stickerPageHeight(9999)).toBe(709)
  })
})

describe('R34 — clampFaceHeight / หน้า = ความสูงหน้าดวงจริง (แก้ภาพข้ามดวง)', () => {
  it('clamp: ปัดจำนวนเต็ม · ขอบ 640..760 · NaN/undefined → 709 (มาตรฐาน 40×60)', () => {
    expect(clampFaceHeight(709)).toBe(709)
    expect(clampFaceHeight(660.4)).toBe(660)
    expect(clampFaceHeight(640)).toBe(640)
    expect(clampFaceHeight(760)).toBe(760)
    expect(clampFaceHeight(-999)).toBe(640)
    expect(clampFaceHeight(9999)).toBe(760)
    expect(clampFaceHeight(NaN)).toBe(STICKER_PX_H)
    expect(clampFaceHeight(undefined as unknown as number)).toBe(STICKER_PX_H)
  })

  it('stickerPageHeight(offset, faceH): R41 หน้า = faceH เท่านั้น (offset ไม่ยืดหน้า — หลักฐาน: +62/ใบทำเพี้ยนฟีด) · png ↔ SetPageSize ผูกกัน', () => {
    expect(stickerPageHeight(0, 660)).toBe(660)
    expect(stickerPageHeight(80, 660)).toBe(660) // R41: ไม่ grow — offset อยู่ในหน้าเดิม
    expect(stickerPageHeight(30, 709)).toBe(709)
    expect(stickerPageHeight(-40, 660)).toBe(660)
    expect(stickerPageHeight(0, 500)).toBe(640) // clamp ขอบล่าง
  })

  it('R56/R41/R66 offset=60: เนื้อบนเลื่อนลง 60 · QR อยู่ใต้เนื้อหาและไม่ล้นขอบล่าง (N-6c) · bg = face', () => {
    const ops = stickerDrawList(order, 60, 709)
    const qr = ops.find((o) => o.kind === 'qr')
    const head = ops.find((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.text === 'BITE ME BABY')
    const paid = ops.find((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.text.startsWith('[PAID]'))
    // หัวเลื่อนลง 60 (y = 16+30+60)
    expect(head?.y).toBe(16 + 30 + 60)
    // R74: เนื้อหาเพิ่ม 2 บรรทัด + offset 60 → QR ย่อ/เลื่อนตาม N-6c: อยู่ใต้ [PAID] และไม่ล้นขอบล่าง
    expect(qr && qr.kind === 'qr' ? qr.y : -1).toBeGreaterThanOrEqual((paid?.y ?? 0))
    expect(qr && qr.kind === 'qr' ? qr.y + qr.size : 9999).toBeLessThanOrEqual(709)
    expect(qr && qr.kind === 'qr' ? qr.size : -1).toBeGreaterThanOrEqual(55) // QR_MIN_SCANNABLE
    expect(qr && qr.kind === 'qr' ? qr.size : -1).toBeLessThanOrEqual(150)
    const bg = ops[0]
    expect(bg.kind === 'rect' && bg.h).toBe(709)
    for (const op of ops) {
      const yEnd = op.kind === 'line' ? Math.max(op.y1, op.y2)
        : op.kind === 'rect' ? op.y + op.h
          : op.kind === 'qr' ? op.y + op.size
            : op.y
      expect(yEnd).toBeLessThanOrEqual(709)
    }
  })

it('stickerDrawList faceH=660: QR อยู่ใต้เนื้อหาและไม่ล้น 660 (N-6c) · ทุก op ≤ หน้า · bg = 660', () => {
    const ops = stickerDrawList(order, 0, 660)
    const qr = ops.find((o) => o.kind === 'qr')
    const paid = ops.find((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.text.startsWith('[PAID] :'))
    // R74: เนื้อหาเพิ่ม 2 บรรทัด → QR ย่อ/เลื่อนตาม N-6c ให้อยู่ใต้ [PAID] และไม่ล้นขอบล่าง 660
    expect(qr && qr.kind === 'qr' ? qr.y : -1).toBeGreaterThanOrEqual((paid?.y ?? 0) + 22)
    expect(qr && qr.kind === 'qr' ? qr.y + qr.size : 9999).toBeLessThanOrEqual(660)
    const bg = ops[0]
    expect(bg.kind === 'rect' && bg.h).toBe(660)
    for (const op of ops) {
      const yEnd = op.kind === 'line' ? Math.max(op.y1, op.y2)
        : op.kind === 'rect' ? op.y + op.h
          : op.kind === 'qr' ? op.y + op.size
            : op.y
      expect(yEnd).toBeLessThanOrEqual(660)
    }
  })

  it('calibrationDrawList(faceH=660): เส้นขอบล่าง = 659 · ป้าย px หยุดก่อนขอบล่าง (ไม่มีป้าย 600)', () => {
    const ops = calibrationDrawList(660)
    const lines = ops.filter((o) => o.kind === 'line')
    const ts = texts(ops)
    expect(lines.some((l) => l.kind === 'line' && l.y1 === 659 && l.w === 6)).toBe(true)
    expect(ts.some((t) => t.startsWith('500px'))).toBe(true)
    expect(ts.some((t) => t.startsWith('600px'))).toBe(false) // 600 > 659−80 → ไม่ทับขอบ
  })
})

describe('R33 — stickerDrawList(offset) ทุก op เลื่อนเท่ากัน · bg = เต็มหน้าใหม่', () => {
  it('R41/R56/R66 offset +40 = เนื้อบนลง 40px (text/lines) · QR ผูกขอบล่างหน้า −5% (ไม่ดันเกินขอบ) · bg = 709 คงที่', () => {
    const base = stickerDrawList(order)
    const moved = stickerDrawList(order, 40)
    expect(moved).toHaveLength(base.length)
    // bg = element แรก — R41: เท่า face เดิม 709 (ไม่ grow 749)
    const bg = moved[0]
    expect(bg.kind).toBe('rect')
    expect(bg.kind === 'rect' && bg.h).toBe(709)
    const qrIdx = base.findIndex((o) => o.kind === 'qr')
    const baseQr = base[qrIdx]
    const movedQr = moved[qrIdx]
    // R66: QR ผูกขอบล่าง (face − bottomReserve) เมื่อพื้นที่พอ — base (offset 0) คงสัญญานี้
    expect(baseQr.kind === 'qr' ? baseQr.y + baseQr.size : -1).toBe(709 - Math.round(709 * STICKER_BOTTOM_PCT))
    // N-6c (Owner 2026-11-05 · ทับ R66 "ติดขอบล่างเสมอ"): offset ดันเนื้อหาลงมา = QR
    // ห้ามทับเนื้อหาเด็ดขาด — ย่อ/เลื่อนลงใต้เนื้อหา (top ของ QR ต้องอยู่ใต้แถว [PAID])
    if (movedQr.kind === 'qr') {
      const movedPaid = moved.find(
        (o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.text.startsWith('[PAID]'),
      )
      expect(movedPaid).toBeTruthy()
      expect(movedQr.y).toBeGreaterThanOrEqual(movedPaid!.y)
    }
    for (let i = 1; i < base.length; i++) {
      const a = base[i]
      const b = moved[i]
      expect(b.kind).toBe(a.kind)
      if (i < qrIdx) {
        // เนื้อหาส่วนบน = เลื่อน +40 ทุกตัว
        if (a.kind === 'line' && b.kind === 'line') {
          expect(b.y1).toBe(a.y1 + 40)
          expect(b.y2).toBe(a.y2 + 40)
        } else if (a.kind === 'text' && b.kind === 'text') {
          expect(b.y).toBe(a.y + 40)
        }
      } else if (i > qrIdx && b.kind === 'text') {
        // ข้อความในบล็อก QR ผูกกับ qrY+qrSize ของใบตัวเอง (ขนาด QR ย่อได้ → ห้ามเป็น +40 ตรง ๆ)
        const mq = movedQr.kind === 'qr' ? movedQr : null
        expect(!!mq && b.y >= mq.y && b.y <= mq.y + mq.size).toBe(true)
      }
      const yEnd = b.kind === 'line' ? Math.max(b.y1, b.y2)
        : b.kind === 'rect' ? b.y + b.h
          : b.kind === 'qr' ? b.y + b.size
            : b.y
      expect(yEnd).toBeLessThanOrEqual(709)
    }
    // หัวเรื่อง baseline เดิม 46 → 86 (ไม่ติดเพดาน)
    const head = moved.find((o) => o.kind === 'text' && o.text === 'BITE ME BABY')
    expect(head && head.kind === 'text' ? head.y : 0).toBe(86)
  })

  it('offset −40 = ทุก op ขึ้น 40px · หัวเรื่องไม่ติดหลังคา (46−40=6 ≥ 0)', () => {
    const moved = stickerDrawList(order, -40)
    const head = moved.find((o) => o.kind === 'text' && o.text === 'BITE ME BABY')
    expect(head && head.kind === 'text' ? head.y : 999).toBe(6)
    const bg = moved[0]
    expect(bg.kind === 'rect' && bg.h).toBe(709) // ติดลบ = หน้าเท่าเดิม
    // ทุกอย่างยังอยู่ในหน้า (ไม่ติดเพดาน) — ด้านล่างมี margin ว่าง
    for (const op of moved.slice(1)) {
      const yEnd = op.kind === 'line' ? Math.max(op.y1, op.y2)
        : op.kind === 'qr' ? op.y + op.size
          : op.kind === 'rect' ? op.y + op.h
            : op.y
      expect(yEnd).toBeLessThanOrEqual(709)
    }
  })

  it('offset 0 = ผลเป๊ะกับ default (ไม่เปลี่ยนพฤติกรรมเดิม)', () => {
    // ล็อก at = เวลาพิมพ์คงที่ — ไม่งั้น Date/TIME = now สองครั้งคนละรอบนาที = toEqual หลุดเอง
    const AT = new Date('2026-11-05T09:07:00+07:00')
    expect(stickerDrawList(order, 0, undefined, AT)).toEqual(stickerDrawList(order, undefined, undefined, AT))
    expect(stickerDrawList(order, 0, undefined, AT)).toHaveLength(stickerDrawList(order, undefined, undefined, AT).length)
  })
})

describe('R33 — calibrationDrawList (ใบวัดฟีด)', () => {
  it('มีเส้นขีดทุก 20px ถึงขอบล่าง + ป้าย px/mm + คำอ่านค่า', () => {
    const ops = calibrationDrawList()
    const lines = ops.filter((o) => o.kind === 'line')
    const ts = texts(ops)
    expect(lines.length).toBeGreaterThanOrEqual(35) // 709/20 ≈ 35 เส้น + เส้นขอบล่าง
    // เส้นขอบบน (y=0) + เส้นขอบล่าง (y=708) = หนาสุด
    expect(lines.some((l) => l.kind === 'line' && l.y1 === 0 && l.w === 5)).toBe(true)
    expect(lines.some((l) => l.kind === 'line' && l.y1 === 708 && l.w === 6)).toBe(true)
    expect(ts).toContain('0px ≈ 0.0mm')
    expect(ts.some((t) => t.startsWith('600px'))).toBe(true)
    expect(ts.some((t) => t.includes('ใบวัดฟีด'))).toBe(true)
    expect(ts.some((t) => t.includes('ใส่เลขนั้นเป็นชดเชยฟีด'))).toBe(true)
    // ทุกอย่างในขอบ 472×709
    for (const op of ops) {
      if (op.kind === 'text') {
        expect(op.x).toBeGreaterThanOrEqual(0)
        expect(op.x).toBeLessThanOrEqual(STICKER_PX_W)
        expect(op.y).toBeGreaterThanOrEqual(0)
        expect(op.y).toBeLessThanOrEqual(STICKER_PX_H)
      } else if (op.kind === 'line') {
        expect(op.x2).toBeLessThanOrEqual(STICKER_PX_W)
        expect(Math.max(op.y1, op.y2)).toBeLessThanOrEqual(STICKER_PX_H)
      }
    }
  })

  it('ไม่มี op ชนิด qr (ไม่โหลด qrcode เปล่า ๆ)', () => {
    expect(calibrationDrawList().some((o) => o.kind === 'qr')).toBe(false)
  })
})
describe('R51+R66 — stroke: ทุก op ยกเว้น 3 คำ noStroke (Owner: ไม่ต้องใส่สโตรค)', () => {
  it('source: strokeText ทุก op + guard = noStroke เท่านั้น (ไม่ใช่ size) · fill ทุกตัวเสมอ', () => {
    const src = stickerSrc
    expect(src).toContain('if (op.noStroke !== true) ctx.strokeText(op.text, op.x, op.y)')
    expect(src).toContain('ctx.fillText(op.text, op.x, op.y)')
    expect(src).toContain("ctx.lineJoin = 'round'")
    expect(src).toContain('ctx.lineWidth = Math.max(1, Math.round(op.size / 14))')
    // stroke ยังครอบทุก text op ที่ไม่ได้ยกเว้น — ห้าม guard ด้วยขนาด
    expect(src).not.toMatch(/if \(op\.size[^)]*\)\s*ctx\.strokeText/)
    // R66: 3 คำที่ Owner สั่ง "ไม่ต้องใส่สโตรค" = flag noStroke: true เฉพาะคำเหล่านั้น
    const flagged = stickerDrawList(order)
      .filter((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.noStroke === true)
      .map((o) => o.text)
      .sort()
    expect(flagged).toEqual(['BITE ME BABY', 'SCAN FOR MORE', '[ DELIVERY / CUSTOMER ]'].sort())
  })
})

describe('R56+R66 — ORDER LIST/NOTICE หลัง ":" คอลัมน์เดียวกัน (block 4 แถวคงที่) · QR เว้นขอบล่าง 5%', () => {
  it('ค่า ORDER LIST/NOTICE เริ่ม x=186 บน y เดียวกับป้าย · block = 4 แถวคงที่ (100px ช่องไฟ 25 — R240) · NOTICE = 1 บรรทัด', () => {
    const ops = stickerDrawList(order)
    const lab = (s: string) => ops.find((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.text === s)
    const listLab = lab('ORDER LIST')
    const noticeLab = lab('NOTICE')
    expect(listLab && noticeLab).toBeTruthy()
    const listY = listLab!.y
    const noticeY = noticeLab!.y
    const colX = 16 + 170 // คอลัมน์ค่า = 15.5mm (ตรง .f.col ฝั่ง HTML)
    // R241: ค่า ORDER LIST = แถวแรก x=colX + แถวต่อ x=52 (M+36) — นับทั้งสองคอลัมน์เหมือนตัววาดจริง
    const listVals = ops.filter((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && (o.x === colX || o.x === 16 + 36) && o.y >= listY && o.y < noticeY)
    expect(listVals.length).toBeGreaterThanOrEqual(1)
    // R241: บล็อกขยายตามเนื้อหาจริง (เคสสั้นนี้ 1 บรรทัด — ห้ามล็อก ≥2)
    expect(listVals.some((v) => v.y === listY)).toBe(true) // ค่าบรรทัดแรก = บรรทัดเดียวกับป้าย
    // R240: block คงที่เสมอ = 4 แถว × ช่องไฟ OL (25px) — NOTICE เริ่มที่ listY+100 แม้รายการน้อย (เว้นว่าง 3 บรรทัด)
    expect(noticeY - listY).toBe(100)
    // บรรทัดต่อของ ORDER LIST = ':' ชิดซ้าย (x=M) — เฉพาะแถวที่มีค่า (แถวว่างไม่มี ':' ไม่มีค่า)
    const contColons = ops.filter((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.text === ':' && o.x === 16 && o.y > listY && o.y < noticeY)
    expect(contColons.length).toBe(listVals.length - 1)
    // NOTICE = 1 บรรทัดเท่านั้น (แบบใหม่ไม่ต่อบรรทัดใต้ป้าย)
    const noticeVals = ops.filter((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.x === colX && o.y >= noticeY && o.y < noticeY + 40)
    expect(noticeVals.length).toBe(1)
    expect(noticeVals.some((v) => v.y === noticeY)).toBe(true)
  })

  it('notice ยาว = แบ่ง 2 บรรทัด (R74 · ยาวเกินตัด …) · QR จบเหนือขอบล่าง ~5% ไม่ล้น', () => {
    const long: PrintOrderData = { ...order, special_instructions: 'ไม่ใส่ถุง ขอซอสเพิ่ม แยกห่อ ขอบคุณครับ ไม่เอาช้อนส้อม' }
    const ops = stickerDrawList(long)
    const noticeLab = ops.find((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.text === 'NOTICE')
    const ny = noticeLab?.y ?? -1
    // R74: NOTICE ได้ 2 บรรทัด (บรรทัดแรก y=ny · บรรทัดสอง y=ny+30)
    const noticeVals = ops.filter((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.x === 16 + 170 && o.y >= ny && o.y < ny + 60)
    expect(noticeVals.length).toBe(2)
    expect(noticeVals.some((v) => v.y === ny)).toBe(true)
    expect(noticeVals.some((v) => v.y === ny + 30)).toBe(true)
    const paid = ops.find((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.text.startsWith('[PAID] :'))
    const qr = ops.find((o) => o.kind === 'qr')
    // QR เริ่มหลังแถวสุดท้าย ([PAID]) และจบเหนือขอบล่าง ~5% — ไม่ล้น
    expect(qr && qr.kind === 'qr' ? qr.y : -1).toBeGreaterThanOrEqual((paid?.y ?? 0) + 22)
    expect(qr && qr.kind === 'qr' ? qr.y + qr.size : -1).toBe(STICKER_PX_H - Math.round(STICKER_PX_H * STICKER_BOTTOM_PCT))
    expect(qr && qr.kind === 'qr' ? qr.y + qr.size : 999).toBeLessThanOrEqual(STICKER_PX_H)
  })
})

describe('N-6c (Owner 2026-11-05) — QR ห้ามทับเนื้อหา ([PAID]/ORDER LIST) ทุกความสูงเนื้อหา/offset', () => {
  const QR_BLOCK_TEXTS = new Set(['SCAN FOR MORE', 'Thank You for love !'])
  function contentBottomOf(ops: StickerOp[]): number {
    const texts = ops.filter(
      (o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && !QR_BLOCK_TEXTS.has(o.text),
    )
    return Math.max(...texts.map((t) => t.y + 16))
  }
  it('qrY อยู่ใต้เนื้อหาล่างสุดเสมอ — ทุกจำนวนชิ้น × offset (บั๊กเดิม: min 70 ดัน QR ขึ้นทับแถว [PAID])', () => {
    for (const n of [1, 4, 8]) {
      for (const off of [0, 20, 40, -20]) {
        const big: PrintOrderData = {
          ...order,
          items: Array.from({ length: n }, (_, i) => ({ product_name: `เมนูทดสอบ ${i + 1}`, quantity: 2, unit_price: 10 })),
          special_instructions: 'หมายเหตุยาวเพื่อทดสอบการทับซ้อน '.repeat(4),
        }
        // R186: เนื้อหายาวแบ่งหลายดวง — QR อยู่ดวงสุดท้ายเท่านั้น (ห้ามทับเนื้อหาของดวงนั้น)
        // และทุกดวงสูง = หน้าดวงเป๊ะ ไม่มี op ใดเกินขอบล่าง (ห้ามล้นดวง)
        const pages = stickerDrawPages(big, off, STICKER_PX_H)
        for (const [pi, page] of pages.entries()) {
          const rect = page.find((o): o is Extract<StickerOp, { kind: 'rect' }> => o.kind === 'rect')
          expect(rect?.h, `n=${n} off=${off} ดวงที่ ${pi + 1} สูงเกินดวง`).toBe(STICKER_PX_H)
          for (const op of page) {
            if (op.kind === 'text') expect(op.y, `n=${n} off=${off} ดวงที่ ${pi + 1} text ล้นดวง`).toBeLessThanOrEqual(STICKER_PX_H)
            if (op.kind === 'qr') expect(op.y + op.size).toBeLessThanOrEqual(STICKER_PX_H)
          }
        }
        const ops = pages[pages.length - 1]
        const qr = ops.find((o): o is Extract<StickerOp, { kind: 'qr' }> => o.kind === 'qr')
        expect(qr, `n=${n} off=${off} ต้องมี QR`).toBeTruthy()
        expect(qr!.y, `n=${n} off=${off} qrY ทับเนื้อหา`).toBeGreaterThanOrEqual(contentBottomOf(ops) - 1)
      }
    }
  })
  it('แถว [PAID] ไม่ถูก QR ทับ: qrY ต่ำกว่า baseline [PAID] เสมอ', () => {
    const ops = stickerDrawList(order, 40, STICKER_PX_H)
    const paid = ops.find((o): o is Extract<StickerOp, { kind: 'text' }> => o.kind === 'text' && o.text.startsWith('[PAID]'))
    const qr = ops.find((o): o is Extract<StickerOp, { kind: 'qr' }> => o.kind === 'qr')
    expect(paid && qr).toBeTruthy()
    expect(qr!.y).toBeGreaterThan(paid!.y)
  })
})
