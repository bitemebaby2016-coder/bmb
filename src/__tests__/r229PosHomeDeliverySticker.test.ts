// ============================================
// Bite Me Baby — R229 tests (Owner approved D1–D4 ก ทั้งหมด 2026-12-25)
// A) POS รายการขายลบด้วย ✕ ได้ทันที (+ −/+, ล้างทั้งหมด)
// B) "สั่งกลับบ้าน" → "ส่งที่บ้าน" (key เดิม takeaway · alias ป้ายเก่ายังติ๊กถูก)
// C) ส่งที่บ้านผูกศูนย์ขนส่ง (ไทร์ deliveryTiers · ค่าส่ง server) · COD ปลายทางไม่ปิดขายที่ POS (D3)
//    เงินสดหน้าเคาน์เตอร์โชว์เสมอ (D2) · ส่งบ้าน COD ยังผูกสวิตช์ร้าน
// D) หนังสือเบอร์ migration 262 + deliveryPlaceBook (เบอร์เดียวกัน=คนเดียวกัน · dedupe พิกัด 5 ตำแหน่ง D4)
// E) เทมเพลต 1: [ DELIVERY FEE ] คู่ TOTAL NET (FREE เมื่อเข้าโปร) · ป้าย PROMPT PAY / CASH (D1 = 3 ช่อง)
// F) เทมเพลต 2 POS 50×30 แนวตะแคง เลือกอัตโนมัติเมื่อ source_channel='POS' (ฟิลด์ชุดเดียวกับเทมเพลต 1)
// ============================================
import { describe, it, expect } from 'vitest'
import {
  STICKER_PAID_OPTIONS, STICKER_SERVICE_LABELS, stickerFormFields,
  formatStickerDeliveryFee, detectStickerPaid, detectStickerService,
} from '@/lib/stickerForm'
import { POS_SERVICE_META, posServiceInstruction } from '@/lib/posApi'
import { stickerDrawList } from '@/lib/stickerPng'
import { buildBmbStickerHtml, buildPrintOrderData, isPosStickerOrder, type PrintOrderData } from '@/lib/printService'
import {
  POS_PX_W, POS_PX_H, POS_STICKER_W_MM, POS_STICKER_H_MM,
  planPosStickerLayout, posStickerDrawPages, buildPosStickerHtml,
} from '@/lib/stickerPos50x30'
import { roundCoord5 } from '@/lib/deliveryPlaceBook'
import { normalizeReferralPhone } from '@/lib/referralClient'
import { stickerSizeMm, mmToPx300 } from '@/lib/niimbotBt'
import adminPosSrc from '@/pages/admin/AdminPos.tsx?raw'
import printSrc from '@/lib/printService.ts?raw'
import queueSrc from '@/lib/stickerQueue.ts?raw'
import mig262Src from '../../supabase/migrations/262_delivery_place_book_r229.sql?raw'

const base: PrintOrderData = {
  order_number: 'BMB-20261225-2290',
  customer_name: 'สมหญิง ใจดี',
  customer_phone: '081-234-5678',
  items: [{ product_name: 'ข้าวมันไก่', quantity: 2, unit_price: 50 }],
  total_amount: 125,
  delivery_address: '99 ถนนมหาราช',
  special_instructions: 'ส่งที่บ้าน',
  order_mode: 'SAME_DAY',
  payment_method: 'promptpay_qr',
  delivery_method: 'self_delivery',
  delivery_fee: 25,
}

const textsOf = (ops: { kind: string; text?: string }[]) =>
  ops.filter((o) => o.kind === 'text').map((o) => (o as { text: string }).text)

describe('R229-A · POS ลบรายการด้วย ✕ (R230: แถวต่อบรรทัด idx + แอดออน)', () => {
  it('มีปุ่ม ✕/−/+/ล้างทั้งหมด + testid รายแถว (idx) · ลบ/แก้จำนวนต่อบรรทัดไม่ชนกัน', () => {
    expect(adminPosSrc).toContain('data-testid={`pos-remove-${idx}`}')
    expect(adminPosSrc).toContain('data-testid={`pos-dec-${idx}`}')
    expect(adminPosSrc).toContain('data-testid={`pos-inc-${idx}`}')
    expect(adminPosSrc).toContain('data-testid={`pos-line-${idx}`}')
    expect(adminPosSrc).toContain('data-testid="pos-clear-lines"')
    expect(adminPosSrc).toContain('function removeLineAt(index: number)')
    expect(adminPosSrc).toContain('function setQtyAt(index: number, qty: number)')
    expect(adminPosSrc).toContain('prev.filter((_, i) => i !== index)')
    // R230: ชื่อเมนูขึ้นบรรทัดตัวเองเต็มกว้าง (ไม่ถูกบีบด้วยปุ่มในแถวเดียวแบบภาพสดเดิม)
    expect(adminPosSrc).toContain("overflowWrap: 'anywhere'")
    // R230: เมนูมีแอดออน → กล่องเลือกแอดออน · R239: อัพเซลซิงก์เว็บในกล่องเดียวกัน (supersede กติกาเดิม)
    expect(adminPosSrc).toContain('data-testid="pos-addon-dialog"')
    expect(adminPosSrc).toContain('data-testid="pos-addon-confirm"')
    expect(adminPosSrc).not.toContain('ไม่มีเมนูแนะนำ')
    expect(adminPosSrc).toContain('resolvePosUpsell(')
    expect(adminPosSrc).toContain('UPSELL_CONFIG_KEY')
    // แอดออนส่งเข้า Order Hub เป็น options + พิมพ์ติดไปด้วย
    expect(adminPosSrc).toContain('addOns: l.addOns')
    expect(adminPosSrc).toContain('special_request: l.note')
  })
})

describe('R229-B · ส่งที่บ้าน (แทน สั่งกลับบ้าน) + alias เก่า', () => {
  it('ป้าย POS = ส่งที่บ้าน (key เดิม takeaway) ตรงกับสติกเกอร์', () => {
    expect(POS_SERVICE_META.takeaway.label).toBe('ส่งที่บ้าน')
    expect(STICKER_SERVICE_LABELS.takeaway).toBe('ส่งที่บ้าน')
    expect(posServiceInstruction('takeaway')).toBe('ส่งที่บ้าน')
  })
  it('ออเดอร์เก่าหัวป้าย "สั่งกลับบ้าน" ยังติ๊กหมวด takeaway ถูก', () => {
    expect(detectStickerService({ ...base, special_instructions: 'สั่งกลับบ้าน' })).toBe('takeaway')
    expect(detectStickerService({ ...base, special_instructions: 'สั่งกลับบ้าน · ไม่ใส่ถุง' })).toBe('takeaway')
  })
})

describe('R229-C · POS ส่งที่บ้านผูกศูนย์ขนส่ง (D2/D3)', () => {
  it('เลือก fulfillment delivery เฉพาะส่งบ้าน + ส่งที่อยู่/พิกัด/ระยะเข้า Order Hub', () => {
    expect(adminPosSrc).toContain("isTakeaway ? 'delivery' : 'pickup'")
    // R236 ทาง A: ส่ง effectiveHomeAddress (ที่พิมพ์เอง) หรือ fallback ชื่อ+เบอร์เมื่อเว้นว่าง
    // — สาระเดิมคงเดิม: ต้องส่งที่อยู่/พิกัด/ระยะเข้า Order Hub ทุกครั้งที่ส่งที่บ้าน
    expect(adminPosSrc).toContain('delivery_address: effectiveHomeAddress,')
    expect(adminPosSrc).toContain('dropoff_latitude: homeLat ?? undefined')
    expect(adminPosSrc).toContain('distance_km: homeDistanceKm ?? undefined')
  })
  it('ค่าส่งจาก server เท่านั้น (fetchServerDeliveryFee + subtotal) — ไม่มีเลขตายตัว', () => {
    expect(adminPosSrc).toContain('fetchServerDeliveryFee({')
    expect(adminPosSrc).toContain('subtotal: total')
    expect(adminPosSrc).toContain('classifyDeliveryTier(homeDistanceKm')
    expect(adminPosSrc).toContain('data-testid="pos-home-delivery"')
    expect(adminPosSrc).toContain('data-testid="pos-home-fee-row"')
    // R243 supersedes: testid ย้ายไปคอมโพเนนต์กลาง SavedPlacesDropdown (POS ส่ง testId=pos-saved-places เข้าไป)
    expect(adminPosSrc).toContain('testId="pos-saved-places"')
    expect(adminPosSrc).toContain('SavedPlacesDropdown')
    expect(adminPosSrc).toContain('toSavedPlaceOptions(savedPlaces)')
  })
  it('D3(ก): ส่งบ้าน+เงินสด = COD ปลายทาง — ไม่ posCloseoutOrder ที่ POS (R234: ล่วงหน้าก็ไม่ปิดขายเหมือนกัน)', () => {
    expect(adminPosSrc).toContain("paymentMethod === 'cash_on_delivery' && !isTakeaway && !isPreOrderSale")
    expect(adminPosSrc).toContain('ห้ามปิดการขายที่ POS')
  })
  it('D2(ก): เงินสดหน้าเคาน์เตอร์โชว์เสมอ · ส่งบ้านผูกสวิตช์ COD เดิม', () => {
    expect(adminPosSrc).toContain("(!isTakeaway || codEnabled)")
    expect(adminPosSrc).toContain('เงินสด (CASH — ปิดการขายทันที)')
    expect(adminPosSrc).toContain('เงินสดปลายทาง (COD — เก็บตอนส่งสำเร็จ)')
    // ไม่มี effect ดีดค่ากลับ PromptPay ทิ้งแล้ว (พฤติกรรมเดิมที่ซ่อนเงินสด)
    expect(adminPosSrc).not.toContain("if (!codEnabled && paymentMethod === 'cash_on_delivery')")
  })
  it('R231: ส่งบ้านไม่บังคับพิกัด/ค่าส่งตอนยืนยัน — ปักแล้วเกินเพดานเท่านั้นที่บล็อก (แทนกติกา R229 เดิม)', () => {
    expect(adminPosSrc).not.toContain("homeFeeState !== 'ok'")
    expect(adminPosSrc).not.toContain('กรุณาปักพิกัดปลายทางบนแผนที่')
    expect(adminPosSrc).toContain("homeTier === 'pickup_only'")
    expect(adminPosSrc).toContain('ตกลงหน้าร้าน (ไม่ปักพิกัด)')
    // R231: พิมพ์จากแถวจริง + ยืนยันออเดอร์ก่อนพิมพ์ (วงจรเดียวกับ AdminOrders) + ขนาดหน้า px จริง
    expect(adminPosSrc).toContain("updateOrderStatus(result.order_number, 'confirmed')")
    expect(adminPosSrc).toContain('beginStickerPrintJob(result.order_number)')
    // R238 supersedes: หลังขาย POS เหลือทางพิมพ์กระดาษเดียว (สติกเกอร์ Bluetooth)
    // ใบครัวถูก defer ไว้ไม่ยิงซ้ำ — สัญญาเดิม (runAutoPrint ตรง ๆ = ออก 2 ดวง) ถูกแทนที่
    expect(adminPosSrc).toContain("runAutoPrint(printData, 'kitchen_ticket', settings, { deferKitchenToSticker: stickerWillPrint })")
    expect(adminPosSrc).not.toContain('runAutoPrintPair(printData')
    expect(printSrc).toContain('pageSizePx: { w: POS_PX_W, h: POS_PX_H }')
    expect(printSrc).not.toContain('pageSizePx: { w: POS_STICKER_W_MM')
  })
})

describe('R229-D · หนังสือเบอร์ (migration 262 + client)', () => {
  it('normalize เบอร์ชุดเดียวกับ referral (66→0 · ตัดขีด) — เบอร์เดียวกันคือคนเดียวกัน', () => {
    expect(normalizeReferralPhone('081-234-5678')).toBe('0812345678')
    expect(normalizeReferralPhone('+66 81 234 5678')).toBe('0812345678')
    expect(normalizeReferralPhone('66812345678')).toBe('0812345678')
    expect(roundCoord5(13.1234567)).toBe(13.12346)
    expect(roundCoord5(null)).toBeNull()
  })
  it('migration 262: ตาราง+unique dedupe พิกัด 5 ตำแหน่ง+hook ส่งสำเร็จ+RLS', () => {
    expect(mig262Src).toContain('customer_delivery_places')
    expect(mig262Src).toContain('uq_cdp_phone_place')
    expect(mig262Src).toContain('record_delivery_place')
    expect(mig262Src).toContain('trg_delivery_place_capture')
    expect(mig262Src).toContain("p_source := 'rider_pod'")
    expect(mig262Src).toContain('pod_latitude')
    expect(mig262Src).toContain('cdp_admin_read')
    expect(mig262Src).toContain('cdp_owner_phone_read')
    expect(mig262Src).toContain('referral_normalize_phone')
    // ค่าส่งห้ามเก็บลงหนังสือ (คำนวณใหม่ทุกครั้งจาก compute_delivery_fee)
    expect(mig262Src).toContain('compute_delivery_fee')
    expect(mig262Src).not.toContain('delivery_fee numeric')
  })
  it('POS บันทึกหนังสือ (pos_home) + ดึงที่จำด้วยเบอร์ (lookup)', () => {
    expect(adminPosSrc).toContain("source: 'pos_home'")
    expect(adminPosSrc).toContain('lookupDeliveryPlacesByPhone(phone)')
    expect(adminPosSrc).toContain('recordDeliveryPlace({')
  })
})

describe('R229-E · เทมเพลต 1: DELIVERY FEE + PROMPT PAY / CASH (D1 = 3 ช่อง)', () => {
  it('ป้าย [PAID] = B/T · PROMPT PAY · CASH เป๊ะ 3 ช่อง (ไม่มี COD แยก)', () => {
    expect(STICKER_PAID_OPTIONS.map((p) => p.label)).toEqual(['B/T', 'PROMPT PAY', 'CASH'])
    expect(STICKER_PAID_OPTIONS).toHaveLength(3)
    expect(detectStickerPaid({ ...base, payment_method: 'promptpay_qr' })).toBe('promptpay_qr')
    expect(detectStickerPaid({ ...base, payment_method: 'cash_on_delivery' })).toBe('cash_on_delivery')
    expect(detectStickerPaid({ ...base, payment_method: 'cash' })).toBe('cash_on_delivery')
    expect(detectStickerPaid({ ...base, payment_method: 'cod' })).toBe('cash_on_delivery')
  })
  it('DELIVERY FEE: มีค่าส่ง = ตัวเลขจริง · ส่งบ้านเข้าโปร = FREE · รับที่ร้าน = 0.00 THB', () => {
    expect(formatStickerDeliveryFee(base)).toEqual({ text: '25.00 THB', freePromo: false })
    expect(formatStickerDeliveryFee({ ...base, delivery_fee: 0 })).toEqual({ text: 'FREE', freePromo: true })
    expect(formatStickerDeliveryFee({ ...base, delivery_fee: 0, delivery_method: 'pickup', special_instructions: 'รับที่ร้าน' }))
      .toEqual({ text: '0.00 THB', freePromo: false })
    const f = stickerFormFields({ ...base, delivery_fee: 0 })
    expect(f.deliveryFee).toBe('FREE')
    expect(f.deliveryFeeFreePromo).toBe(true)
  })
  it('PNG + HTML วาด DELIVERY FEE แยกบรรทัดเหนือ TOTAL NET (R240) และป้ายใหม่ตรงกัน', async () => {
    const t = textsOf(stickerDrawList(base) as never)
    // R240: ป้าย+ค่าคนละ op คนละบรรทัด (FEE ขึ้นก่อน TOTAL) — เดิม op เดียว "[ DELIVERY FEE ] : 25.00 THB" ข้าง TOTAL
    expect(t.some((x) => x.includes('[ DELIVERY FEE ]'))).toBe(true)
    expect(t.some((x) => x.includes('25.00 THB'))).toBe(true)
    const feeIdx = t.findIndex((x) => x.includes('[ DELIVERY FEE ]'))
    const totalIdx = t.findIndex((x) => x.includes('[ TOTAL NET ]'))
    expect(feeIdx).toBeGreaterThan(-1)
    expect(totalIdx).toBeGreaterThan(feeIdx)
    expect(t.some((x) => x.includes('PROMPT PAY'))).toBe(true)
    expect(t.some((x) => x.includes('CASH'))).toBe(true)
    expect(t.some((x) => x.includes('QR PROMPTPAY'))).toBe(false)
    const html = await buildBmbStickerHtml(base)
    expect(html).toContain('[ DELIVERY FEE ]')
    expect(html).toContain('25.00 THB')
    expect(html).toContain('PROMPT PAY')
    expect(html).toContain('CASH')
    expect(html).not.toContain('QR PROMPTPAY')
  })
})

describe('R229-F · เทมเพลต 2 POS 50×30 เลือกอัตโนมัติ', () => {
  it('ขนาดจริง 50×30 → 591×354px @300dpi ตรงสูตร lib (mmToPx300/stickerSizeMm)', () => {
    expect(POS_STICKER_W_MM).toBe(50)
    expect(POS_STICKER_H_MM).toBe(30)
    expect(POS_PX_W).toBe(591)
    expect(POS_PX_H).toBe(354)
    expect(mmToPx300(50)).toBe(591)
    expect(mmToPx300(30)).toBe(354)
    expect(stickerSizeMm(50, 30)).toEqual({ w_px: 591, h_px: 354, offset_y_px: 0 })
  })
  it('isPosStickerOrder: POS เท่านั้น (case-insensitive) · เว็บ/ว่าง = ไม่ใช่', () => {
    expect(isPosStickerOrder({ source_channel: 'POS' })).toBe(true)
    expect(isPosStickerOrder({ source_channel: 'pos' })).toBe(true)
    expect(isPosStickerOrder({ source_channel: 'WEB' })).toBe(false)
    expect(isPosStickerOrder({ source_channel: null })).toBe(false)
    expect(isPosStickerOrder({})).toBe(false)
  })
  it('ทุกเส้นทางพิมพ์เลือกเทมเพลต 2 ให้ POS (transport/queue/html) — R234: ผ่าน resolveStickerTemplate จุดเดียว', () => {
    expect(printSrc).toContain("resolveStickerTemplate(order, settings) === 'pos' ? await buildPosStickerHtml(order)")
    expect(printSrc).toContain('renderPosStickerPngPages(order')
    expect(queueSrc).toContain("resolveTpl(piece) === 'pos'")
    expect(queueSrc).toContain('renderPosStickerPngPages(piece')
  })
  it('payload พิมพ์ส่ง source_channel ผ่าน buildPrintOrderData + fallback dropoff_detail', () => {
    const d = buildPrintOrderData({
      order_number: 'POS-1', items: [], total_amount: 10,
      source_channel: 'POS', delivery_address: '', dropoff_detail: 'บ้านเลขที่ 1',
    } as never)
    expect(d.source_channel).toBe('POS')
    expect(d.delivery_address).toBe('บ้านเลขที่ 1')
    expect(isPosStickerOrder(d)).toBe(true)
  })
  it('layout POS: ทุกหมวดครบ + อยู่ในผืน 591×354 + ค่าตรงเทมเพลต 1 (fee/paids)', async () => {
    const posOrder: PrintOrderData = { ...base, source_channel: 'POS' }
    const pages = posStickerDrawPages(posOrder, new Date('2026-12-25T10:00:00+07:00'))
    expect(pages.length).toBeGreaterThanOrEqual(1)
    const t = textsOf(pages.flat() as never)
    expect(t).toContain('BITE ME BABY')
    expect(t.some((x) => x.includes('ส่งที่บ้าน'))).toBe(true)
    expect(t).toContain('ORDER ID')
    expect(t).toContain('ORDER LIST')
    expect(t.join('')).toContain('ข้าวมันไก่ x2')
    expect(t).toContain('NOTICE')
    expect(t).toContain('[ DELIVERY / CUSTOMER ]')
    // R240: FEE แยกบรรทัดเหนือ TOTAL (คนละ op) — ตรวจลำดับใน ops หลังหมุนด้วย
    expect(t.some((x) => x.includes('[ DELIVERY FEE ]'))).toBe(true)
    expect(t.some((x) => x.includes('25.00 THB'))).toBe(true)
    expect(t.some((x) => x.includes('[ TOTAL NET ]'))).toBe(true)
    expect(t.findIndex((x) => x.includes('[ DELIVERY FEE ]'))).toBeLessThan(t.findIndex((x) => x.includes('[ TOTAL NET ]')))
    expect(t.some((x) => x.includes('PROMPT PAY'))).toBe(true)
    expect(t.some((x) => x.includes('CASH'))).toBe(true)
    for (const page of pages) {
      const bg = page.find((o) => o.kind === 'rect') as { w: number; h: number } | undefined
      expect(bg?.w).toBe(POS_PX_W)
      expect(bg?.h).toBe(POS_PX_H)
      for (const op of page) {
        if (op.kind === 'text') {
          expect(op.x).toBeGreaterThanOrEqual(0)
          expect(op.x).toBeLessThanOrEqual(POS_PX_W)
          expect(op.y).toBeGreaterThanOrEqual(0)
          expect(op.y).toBeLessThanOrEqual(POS_PX_H)
        } else if (op.kind === 'qr') {
          expect(op.x + op.size).toBeLessThanOrEqual(POS_PX_W)
          expect(op.y + op.size).toBeLessThanOrEqual(POS_PX_H)
        }
      }
    }
    const html = await buildPosStickerHtml(posOrder, new Date('2026-12-25T10:00:00+07:00'))
    expect(html).toContain('@page { size: 50mm 30mm;')
    // R233: ทางหลัก (มี canvas จริง) ต้องใช้ภาพหมุนแล้วเต็มหน้า — ข้อความอยู่ในภาพ
    // ทางสำรอง (ไม่มี canvas ในเทสต์) เท่านั้นที่ยังคืนข้อความเดิมครบทุกช่อง
    // ตรวจด้วยป้ายภาพเต็มหน้า posimg (ภาพ QR ในทางสำรองเป็น <img> เปล่า ไม่มีคลาสนี้)
    if (html.includes('class="posimg"')) {
      expect(html).toContain('data:image/')
      expect(html).not.toContain('rotate(-90deg)')
    } else {
      expect(html).toContain('[ DELIVERY FEE ]')
      expect(html).toContain('PROMPT PAY')
      expect(html).toContain('CASH')
      expect(html).toContain('ส่งที่บ้าน')
    }
  })
  it('planner POS: ยาวมากแบ่งดวง ไม่ตัดเมนู (เหมือนเทมเพลต 1)', () => {
    const huge: PrintOrderData = {
      ...base, source_channel: 'POS',
      items: Array.from({ length: 40 }, (_, i) => ({ product_name: `เมนูทดสอบ ${i + 1}`, quantity: 1, unit_price: 10 })),
      total_amount: 400,
    }
    const plan = planPosStickerLayout(huge)
    expect(plan.pages).toBeGreaterThanOrEqual(2)
    expect(plan.rows.join('')).toContain('เมนูทดสอบ 40')
    const pages = posStickerDrawPages(huge)
    for (const page of pages) {
      for (const op of page) {
        if (op.kind === 'text') expect(op.y).toBeLessThanOrEqual(POS_PX_H)
        if (op.kind === 'qr') expect(op.y + op.size).toBeLessThanOrEqual(POS_PX_H)
      }
    }
  })
})




