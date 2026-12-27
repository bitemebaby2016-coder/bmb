// ============================================
// Bite Me Baby — R234 tests (Owner 2026-12-26)
// 1) POS พิมพ์ล่วงหน้านอกเวลา: โหลดรอบพรุ่งนี้ + ขาย PRE_ORDER + ไม่ปิดเงินสด + Master ยังบล็อก
// 2) เลือกเทมเพลตหลังซิงก์เครื่องพิมพ์: stickerTemplateMode ค้างค่า (auto/bmb/pos)
//    ชนะช่องทางออเดอร์ทุกเส้นทาง (บลูทูธ/QZ/HTML/คิว) — auto = พฤติกรรมเดิมเป๊ะ
// ============================================
import { describe, it, expect } from 'vitest'
import {
  resolveStickerTemplate, describeStickerTemplate, DEFAULT_PRINTER_SETTINGS,
} from '@/lib/printService'
import adminPosSrc from '@/pages/admin/AdminPos.tsx?raw'
import printSettingsSrc from '@/pages/admin/AdminPrintSettings.tsx?raw'
import printSrc from '@/lib/printService.ts?raw'
import queueSrc from '@/lib/stickerQueue.ts?raw'
import ordersSrc from '@/pages/admin/AdminOrders.tsx?raw'

const pos = { source_channel: 'POS' }
const web = { source_channel: 'WEB' }
const none = { source_channel: null }

describe('R234 · resolveStickerTemplate — ค่าค้างชนะช่องทาง (auto = เดิมเป๊ะ)', () => {
  it('auto/ว่าง/ไม่มี settings: POS → แบบ 2 · เว็บ/ว่าง → แบบ 1 (พฤติกรรมเดิม)', () => {
    expect(resolveStickerTemplate(pos, { stickerTemplateMode: 'auto' })).toBe('pos')
    expect(resolveStickerTemplate(web, { stickerTemplateMode: 'auto' })).toBe('bmb')
    expect(resolveStickerTemplate(pos, null)).toBe('pos')
    expect(resolveStickerTemplate(pos, undefined)).toBe('pos')
    expect(resolveStickerTemplate(none, { stickerTemplateMode: 'auto' })).toBe('bmb')
    expect(DEFAULT_PRINTER_SETTINGS.stickerTemplateMode).toBe('auto')
  })

  it('บังคับ pos/bmb: ชนะช่องทางออเดอร์ทั้งคู่ (เปลี่ยนม้วนกระดาษเฉย ๆ)', () => {
    expect(resolveStickerTemplate(web, { stickerTemplateMode: 'pos' })).toBe('pos')
    expect(resolveStickerTemplate(none, { stickerTemplateMode: 'pos' })).toBe('pos')
    expect(resolveStickerTemplate(pos, { stickerTemplateMode: 'bmb' })).toBe('bmb')
    expect(resolveStickerTemplate(web, { stickerTemplateMode: 'bmb' })).toBe('bmb')
  })

  it('ค่าผิดรูปแบบ = ตก auto อย่างซื่อสัตย์ (ไม่เดาเทมเพลตผิด)', () => {
    expect(resolveStickerTemplate(pos, { stickerTemplateMode: 'xyz' as never })).toBe('pos')
    expect(resolveStickerTemplate(web, { stickerTemplateMode: '' as never })).toBe('bmb')
  })

  it('ป้ายเทมเพลตบอกชัดทั้งสองแบบ', () => {
    expect(describeStickerTemplate('pos')).toContain('50×30')
    expect(describeStickerTemplate('bmb')).toContain('40×60')
  })
})

describe('R234 · ทุกเส้นทางพิมพ์ผ่านจุดตัดสินเดียว', () => {
  it('printService: บลูทูธ/QZ/runAutoPrint/runAutoPrintPair/printOrderTicket ใช้ resolveStickerTemplate', () => {
    const hits = printSrc.match(/resolveStickerTemplate\(/g) ?? []
    expect(hits.length).toBeGreaterThanOrEqual(5)
    expect(printSrc).toContain("stickerTemplateMode: 'auto',")
  })

  it('stickerQueue: อ่านค่าค้างปัจจุบันเมื่อผู้เรียกไม่ส่ง settings + เคารพ printerSettings ที่ส่งมา', () => {
    expect(queueSrc).toContain('loadPrinterSettings()')
    expect(queueSrc).toContain('printerSettings?: PrinterSettings')
    expect(queueSrc).toContain('resolveStickerTemplate(piece, tplSettings)')
  })

  it('ศูนย์ออเดอร์ + POS ส่ง settings ทั้งก้อนเข้า printStickerRoll (ออโต้และพิมพ์เอง)', () => {
    expect(ordersSrc).toContain('printerSettings: settings')
    expect(adminPosSrc).toContain('printerSettings: settings')
    expect(adminPosSrc).toContain('printerSettings: st')
  })

  it('หน้าตั้งค่าเครื่องพิมพ์: มีตัวเลือก 3 ค่า + ป้ายสด + บันทึกผ่าน print_settings เดิม', () => {
    expect(printSettingsSrc).toContain('data-testid="sticker-template-mode"')
    expect(printSettingsSrc).toContain('value="pos"')
    expect(printSettingsSrc).toContain('value="bmb"')
    expect(printSettingsSrc).toContain('value="auto"')
    expect(printSettingsSrc).toContain('data-testid="sticker-template-live"')
    expect(printSettingsSrc).toContain('savePrinterSettings(next)')
  })
})

describe('R234 · POS พิมพ์ล่วงหน้านอกเวลา (PRE_ORDER) — Master ยังบล็อก', () => {
  it('โหลดรอบล่วงหน้า active ตั้งแต่ ≥ วันนี้ (ขอบ 14 วัน) + กล่องเลือก + ติ๊กพิมพ์ล่วงหน้า', () => {
    expect(adminPosSrc).toContain("data-testid=\"pos-future-round\"")
    expect(adminPosSrc).toContain("data-testid=\"pos-advance-print\"")
    expect(adminPosSrc).toContain("data-testid=\"pos-advance-hint\"")
    expect(adminPosSrc).toContain(".gte('scheduled_date', today)")
    expect(adminPosSrc).toContain(".eq('status', 'active')")
  })

  it('ขายล่วงหน้าส่ง PRE_ORDER + scheduled_date ของรอบ และใช้ effectiveRoundId', () => {
    // R237 supersedes: โหมดไม่ได้ตัดสินจากติ๊กพิมพ์ล่วงหน้าอีกต่อไป — resolver
    // อัตโนมัติ (posOrderMode) เป็นคนคิดจากตะกร้า · ติ๊กเป็นแค่ preferredRound
    // (Owner decision #2) · สัญญาเดิมของเทสต์นี้ถูกแทนที่โดย r237PosAutoMode
    expect(adminPosSrc).toContain('resolvePosCartModeWithPreference')
    expect(adminPosSrc).toContain("order_mode: modeNow.mode as 'PRE_ORDER' | 'SAME_DAY'")
    expect(adminPosSrc).toContain('scheduled_date: effScheduledDate')
    expect(adminPosSrc).toContain('delivery_round_id: effectiveRoundId')
    expect(adminPosSrc).toContain("const isPreOrderSale = modeNow.mode === 'PRE_ORDER'")
  })

  it('ล่วงหน้าไม่บังคับเปิดกะและไม่ปิดขายเงินสดที่ POS (ขายวันนี้เดิมไม่เปลี่ยน)', () => {
    expect(adminPosSrc).toContain("paymentMethod === 'cash_on_delivery' && !isTakeaway && !isPreOrderSale")
    const postCreate = adminPosSrc.slice(adminPosSrc.indexOf('const outcome = await createPosOrderDetailed'))
    expect(postCreate).toContain("paymentMethod === 'cash_on_delivery' && !isTakeaway && !isPreOrderSale")
  })

  it('Master ปิดร้านยังบล็อก: ปุ่มขาย disabled + ข้อความชัด (นอกเวลาอย่างเดียวไม่บล็อก)', () => {
    expect(adminPosSrc).toContain('|| masterClosed ||')
    expect(adminPosSrc).toContain('พิมพ์ล่วงหน้าก็ทำไม่ได้')
    expect(adminPosSrc).toContain('if (pastHours && !isAdvance)')
  })

  it('พิมพ์เองที่ POS ใช้เส้นทางจริง (printOrderTicket + สติกเกอร์บลูทูธ) ไม่ใช่หน้าต่างพิมพ์ HTML ลอย ๆ', () => {
    expect(adminPosSrc).toContain('await printOrderTicket(full, type, st)')
    expect(adminPosSrc).toContain('async function manualPrintSticker(')
    expect(adminPosSrc).toContain('data-testid="pos-reprint-sticker"')
    expect(adminPosSrc).not.toContain('buildReceiptHtml(data, st.paperWidthMm)')
  })
})

