// ============================================
// Bite Me Baby — Print Service (migration 128 wiring)
// Task: BACKEND-CAPABILITY-CLOSURE-2026-10-19
//
// Print-state honesty (Owner requirement):
//   requested -> sent -> acknowledged -> printed | failed
// `window.print()` only proves the browser accepted the dialog — we mark the
// job 'sent' and let the operator confirm 'printed' explicitly. We NEVER claim
// physical printing without that confirmation.
//
// Rendering: 80mm thermal receipt + kitchen ticket, Thai-safe (system fonts,
// no external resources). Browser print fallback works with ANY printer the
// OS supports today; ESC/POS raw transport is a future adapter.
//
// R23 (2026-10-30) — แก้ 4 จุดที่ Owner รายงาน (ลงมือทำจริงตามที่เขียน):
// 1) Cancel แล้วยังพิมพ์ → POS รวม 2 ใบเป็น 1 dialog (runAutoPrintPair + page-break) · frame ลบผ่าน afterprint (fallback 60s)
// 2) Auto-print: frame offscreen แบบ render ได้ (left:-10000px 1×1 · ไม่ใช่ 0×0 ที่บาง build ไม่เปิด dialog) + toast แสดง failed
// 3) หน้าตั้งค่า: info box "เทมเพลตอยู่ที่ไหน/ตั้งยังไง/Nimbot ต้องลงไดรเวอร์ Windows" + guard กันกดทดสอบซ้ำ
// 4) paperWidthMm (50/80 มม.) มีผลจริง — inject เข้า printCss() ทุกใบ · ไม่ยิง confirm ซ้ำใน printOrderTicket (คืน behavior เดิม)
//   - บังคับให้ print() ยิงแค่ครั้งเดียวต่อ frame (ไม่ setTimeout ซ้ำ)
//   - frame ถูกลบหลัง afterprint event (ไม่ใช่ setTimeout)
//   - ไม่ confirm ซ้ำถ้ามี dialog เปิดอยู่
// R66 (2026-11-04) — จัดรูปแบบเทมเพลตสติกเกอร์ (Owner directive ทั้งข้อ):
//   - ไม่ใส่สโตรค 3 คำ: BITE ME BABY (.brand) · [ DELIVERY / CUSTOMER ] (.sec) · SCAN FOR MORE (.scan)
//   - ORDER LIST = block คงที่ 4 แถว (ป้าย + เว้นว่าง 3) — เนื้อหาไหลต่อเนื่อง ไม่ใช่ 1 รายการ 1 บรรทัด
//   - ช่องไฟระหว่างบรรทัดเท่ากัน (margin .4px ทุกแถว · line-height คงที่ทั้งใบ)
//   - เว้นว่างด้านล่าง ~5% (padding-bottom 2.2mm + @page 0.6mm) · แถวว่าง ORDER LIST ดูดพื้นที่ว่างเอง (ไม่แย่ง QR)
// ============================================
import { supabase } from './supabase'
import {
  stickerFormFields,
  defaultTextMeasurer,
  STICKER_SERVICE_LABELS,
  STICKER_PAID_OPTIONS,
  STICKER_SHIFT_LABELS,
  STICKER_SHIFT_KEYS,
  type StickerServiceKey,
  type StickerPaidKey,
  type StickerShiftKey,
} from './stickerForm'
// N-6/N-9 (Owner 2026-11-05): Bluetooth ตรง (Niimbot) — เส้นทางพิมพ์สติกเกอร์ที่ออกจริง
import { niimbotSupported, niimbotPrintStickers } from './niimbotBt'
// R193: planner ชุดเดียวกับ PNG (สเกล/NOTICE/แบ่งใบ) — HTML ห้ามมีบันไดของตัวเองอีก
import { renderStickerPngPages, planStickerLayout, describeStickerPlan, createCanvasTextMeasurer } from './stickerPng'
// R229: เทมเพลต 2 (POS 50×30 แนวตะแคง) — เลือกอัตโนมัติเมื่อ source_channel = POS
import {
  renderPosStickerPngPages, buildPosStickerHtml, planPosStickerLayout, describePosStickerPlan,
  // R231: นำเข้า POS_PX_W/H (px @300dpi) เพื่อแก้บั๊กส่งค่า มม. ลง pageSizePx ใน printViaTransport
  POS_STICKER_W_MM, POS_STICKER_H_MM, POS_PX_W, POS_PX_H,
} from './stickerPos50x30'

export type PrintJobType = 'receipt' | 'kitchen_ticket' | 'sticker'
export type PrintJobStatus = 'requested' | 'sent' | 'acknowledged' | 'printed' | 'failed'

// R23: กัน print ซ้ำ — ถ้ามี dialog เปิดอยู่ ข้ามคำสั่งใหม่ (ไม่ setTimeout ซ้ำ)
let _printDialogOpen = false

export interface PrintOrderLine {
  product_name: string
  quantity: number
  unit_price: number
  customizations?: Record<string, any> | null
  special_request?: string | null
}

export interface PrintOrderData {
  order_number: string
  created_at?: string
  customer_name?: string
  customer_phone?: string
  items: PrintOrderLine[]
  subtotal?: number
  discount_amount?: number
  delivery_fee?: number
  service_fee?: number
  tax_amount?: number
  total_amount: number
  payment_method?: string
  payment_status?: string
  delivery_method?: string
  /** R56: ที่อยู่ส่ง — ช่อง "Add :" ของแบบฟอร์มสติกเกอร์ใหม่ */
  delivery_address?: string
  pickup_code?: string | null
  order_mode?: string
  scheduled_date?: string | null
  special_instructions?: string | null
  /** R73: ข้อความแชตจากลูกค้า (order_messages · เติมตอนพิมพ์โดย withCustomerChatNotes)
   *  → รวมเข้าช่อง NOTICE (collectOrderNotices) — ทั้ง HTML และ PNG */
  customerMessages?: string | null
  /** รอบจัดส่งของออเดอร์ (delivery_rounds.id) — ใช้จับคู่สถานะรอบบนสติกเกอร์ */
  delivery_round_id?: string | null
  /** R74: สถานะรอบจัดส่ง (morning/midday/evening) — เส้นทางพิมพ์จับคู่จาก round_key ให้แล้ว */
  delivery_shift?: StickerShiftKey | null
  /** R229: ช่องทางที่มาของออเดอร์ (orders.source_channel) — 'POS' = เทมเพลต 2 (50×30) อัตโนมัติ */
  source_channel?: string | null
}

export interface PrinterSettings {
  receiptPrinterName: string
  kitchenPrinterName: string
  autoPrintReceipt: boolean
  autoPrintKitchen: boolean
  /**
   * R234 (Owner 2026-12-26): ตัวเลือกเทมเพลตสติกเกอร์หลังซิงก์เครื่องพิมพ์ — ค้างค่าไว้จนเปลี่ยนเอง
   *   'auto'   = ตามช่องทางออเดอร์เดิม (POS → เทมเพลต 2 · อื่น ๆ → เทมเพลต 1) [default เดิมเป๊ะ]
   *   'bmb'    = บังคับเทมเพลต 1 (40×60 แนวตั้ง) ทุกออเดอร์ (เปลี่ยนม้วนกระดาษเฉย ๆ ไม่ต้องแก้โค้ด)
   *   'pos'    = บังคับเทมเพลต 2 (50×30 แนวนอนตะแคง) ทุกออเดอร์
   * ค่านี้อยู่ใน print_settings (บันทึกถาวรฝั่งเซิร์ฟเวอร์) — ทุกเส้นทางพิมพ์ต้องผ่าน resolveStickerTemplate เท่านั้น
   */
  stickerTemplateMode?: 'auto' | 'bmb' | 'pos'
  // R31 (Owner 2026-10-30): พิมพ์สติกเกอร์ Bluetooth อัตโนมัติหลังรับออเดอร์ — 1 ดวง ต่อ 1 ชิ้น
  autoPrintStickers?: boolean
  // R33 (Owner 2026-10-30 — "พิมไม่ตรง/ข้ามดวง"): ชดเชยฟีดแนวตั้ง (px @300dpi) — + = เนื้อหาเลื่อนลง · − = ขึ้น
  // ค่าเริ่มต้น 0 = พิมพ์แบบเดิมทุกประการ · วัดจริงจาก "ใบวัดฟีด" ในแผง Bluetooth แล้วใส่ (ไม่เดา)
  stickerOffsetYPx?: number
  // R34 (Owner 2026-10-30 — "ยังข้ามดวง"): ความสูงหน้าดวงจริง (px @300dpi) — 709 = 40×60 มาตรฐาน
  // ถ้าใบวัดฟีดโชว์เส้นขอบล่างเลยขอบดวงจริง = หน้าสั้นกว่า 709 → ใส่ค่าที่วัดได้ (QR ผูกขอบล่างอัตโนมัติ)
  stickerFaceHPx?: number
  // R51 (Owner: "สั่งพิม เคร... (density): 1-5 — ค่า default 3 = ค่าเดิมไม่เปลี่ยนพฤติกรรม)
  // (default 3 = ค่าเดิมไม่เปลี่ยนพฤติกรรม) — กระดาษจาง/ไม่ยอมออก = ลองเพิ่มเป็น 4-5 ที่แผง Bluetooth
  stickerDensity?: number
  paperWidthMm: number
  // R21 (Owner 2026-10-29): ทะเบียนเครื่องพิมพ์ที่แอดมินเพิ่ม/เลือกเอง
  // (ชื่อเดิม 2 ฟิลด์ข้างบนยังคงอยู่ = back-compat กับค่าที่บันทึกไว้แล้ว)
  printers?: PrinterDef[]
  receiptPrinterId?: string | null
  kitchenPrinterId?: string | null
  // R27 (Owner 2026-10-30): QZ Tray = ตัวกลางพิมพ์สติกเกอร์ 40×60 ไม่พึ่งไดรเวอร์ Windows
  // (Nimbot B1Pro มีไดรเวอร์แค่ Win7 → Owner ลง QZ Tray แล้ว เชื่อมผ่านพอร์ตในเครื่อง)
  qzEnabled?: boolean
  /** ชื่อเครื่องพิมพ์ตามที่ QZ/OS รายงาน (สติกเกอร์ใบเสร็จ+ครัวใช้เครื่องเดียวกัน) */
  qzPrinterName?: string
  /** N-6/N-9 (Owner 2026-11-05): พิมพ์สติกเกอร์ผ่าน Bluetooth ตรง (Niimbot) ก่อน QZ/dialog —
   * เส้นทางเดียวกับที่พิมพ์ออกจริง (R64 พิสูจน์: QZ เข้าคิว Windows ไดรเวอร์พัง = "เข้าคิวแต่ไม่ออก")
   * default true = ลองบลูทูธก่อนเมื่อเบราว์เซอร์รองรับ · ยังไม่จับคู่/ล้ม = ตก QZ/dialog ตามเดิม */
  bluetoothDirect?: boolean
}
/** โมเดลที่ระบบมี preset ให้ (Nimbot B1Pro = เครื่องที่ร้านใช้อยู่ตอนนี้) */
export type PrinterModel = 'nimbot_b1pro' | 'thermal_80' | 'thermal_58' | 'other'

export interface PrinterDef {
  id: string
  /** ชื่อที่แอดมินตั้ง (เช่น "Nimbot B1Pro — ครัว") */
  label: string
  model: PrinterModel
  paperWidthMm: number
  /** จุดตั้งเครื่อง (ครัว/เคาน์เตอร์) — ใช้แสดงเฉย ๆ */
  location?: string
  active: boolean
}

export const PRINTER_MODEL_LABELS: Record<PrinterModel, string> = {
  nimbot_b1pro: 'Nimbot B1Pro (เทอร์มอล/ป้าย)',
  thermal_80: 'เครื่องพิมพ์ความร้อน 80 มม.',
  thermal_58: 'เครื่องพิมพ์ความร้อน 58 มม.',
  other: 'อื่น ๆ (ตั้งชื่อเอง)',
}

/** ความกว้างกระดาษเริ่มต้นของแต่ละโมเดล (แอดมินแก้ได้ทีหลัง) */
export const PRINTER_MODEL_DEFAULT_WIDTH: Record<PrinterModel, number> = {
  nimbot_b1pro: 50,
  thermal_80: 80,
  thermal_58: 58,
  other: 80,
}

export const DEFAULT_PRINTER_SETTINGS: PrinterSettings = {
  receiptPrinterName: '',
  kitchenPrinterName: '',
  autoPrintReceipt: true,
  autoPrintKitchen: true,
  autoPrintStickers: true,
  stickerOffsetYPx: 0,
  stickerFaceHPx: 709,
  stickerDensity: 3,
  paperWidthMm: 80,
  printers: [],
  receiptPrinterId: null,
  kitchenPrinterId: null,
  qzEnabled: false,
  bluetoothDirect: true,
  // R234: default = อัตโนมัติตามช่องทางออเดอร์ (พฤติกรรมเดิมเป๊ะจนกว่าแอดมินจะเปลี่ยนเอง)
  stickerTemplateMode: 'auto',
  qzPrinterName: '',
}

export function escapeHtml(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function formatThaiBaht(n: number | null | undefined): string {
  const v = Number(n ?? 0)
  return '฿' + v.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function formatThaiDateTime(iso?: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  return d.toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })
}

const PAYMENT_LABELS: Record<string, string> = {
  promptpay_qr: 'PromptPay QR',
  cash_on_delivery: 'เงินสด',
  credit_card: 'บัตรเครดิต',
}

const FULFILLMENT_LABELS: Record<string, string> = {
  pickup: 'รับที่ร้าน',
  self_delivery: 'จัดส่ง (Bite Drive)',
  grab_rider: 'Grab',
  linemen_rider: 'Lineman',
  foodpanda_rider: 'foodpanda',
}
function itemsRowsHtml(items: PrintOrderLine[]): string {
  return items
    .map((it) => {
      const addons = it.customizations?.addOnTotal ? ` (addOn ${formatThaiBaht(Number(it.customizations.addOnTotal))})` : ''
      const special = it.special_request ? `<div class="sub">* ${escapeHtml(it.special_request)}</div>` : ''
      return `<tr><td class="name">${escapeHtml(it.product_name)}${addons}${special}</td>` +
        `<td class="qty">x${Number(it.quantity)}</td>` +
        `<td class="amt">${formatThaiBaht(Number(it.unit_price) * Number(it.quantity))}</td></tr>`
    })
    .join('')
}

function totalsRowsHtml(o: PrintOrderData): string {
  const rows: string[] = []
  rows.push(`<tr><td>รวมก่อนส่วนลด</td><td class="amt">${formatThaiBaht(o.subtotal ?? 0)}</td></tr>`)
  if (Number(o.discount_amount ?? 0) > 0) {
    rows.push(`<tr><td>ส่วนลด</td><td class="amt">-${formatThaiBaht(o.discount_amount)}</td></tr>`)
  }
  rows.push(`<tr><td>ค่าจัดส่ง</td><td class="amt">${Number(o.delivery_fee ?? 0) === 0 ? 'ฟรี' : formatThaiBaht(o.delivery_fee)}</td></tr>`)
  if (Number(o.service_fee ?? 0) > 0) {
    rows.push(`<tr><td>ค่าบริการ</td><td class="amt">${formatThaiBaht(o.service_fee)}</td></tr>`)
  }
  if (Number(o.tax_amount ?? 0) > 0) {
    rows.push(`<tr><td>ภาษี</td><td class="amt">${formatThaiBaht(o.tax_amount)}</td></tr>`)
  }
  rows.push(`<tr class="total"><td>ยอดสุทธิ</td><td class="amt">${formatThaiBaht(o.total_amount)}</td></tr>`)
  return rows.join('')
}

function printCss(paperWidthMm = 80): string {
  const bodyW = Math.max(20, paperWidthMm - 8) // พื้นที่พิมพ์ = กระดาษ − ขอบ @page 4 มม.×2
  return `
  @page { margin: 4mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Sarabun', 'Tahoma', 'Leelawadee UI', sans-serif; font-size: 12px; width: ${bodyW}mm; margin: 0; color: #000; }
  h1 { font-size: 15px; text-align: center; margin: 2px 0; }
  .center { text-align: center; }
  .sub { font-size: 10px; color: #333; }
  hr { border: none; border-top: 1px dashed #000; margin: 6px 0; }
  table { width: 100%; border-collapse: collapse; }
  td { vertical-align: top; padding: 1px 0; }
  td.name { width: 60%; }
  td.qty { width: 12%; text-align: center; }
  td.amt { width: 28%; text-align: right; white-space: nowrap; }
  tr.total td { font-weight: bold; font-size: 14px; border-top: 1px solid #000; }
  .code { font-size: 22px; letter-spacing: 6px; font-weight: bold; text-align: center; margin: 6px 0; }
  .kitchen h1 { font-size: 18px; }
  .kitchen .item { font-size: 16px; margin: 4px 0; border-bottom: 1px solid #000; padding-bottom: 3px; }
  .kitchen .item .qty { font-size: 18px; font-weight: bold; }
`
}

/** Customer receipt (80mm) — pure builder, unit-tested. */
export function buildReceiptHtml(o: PrintOrderData, paperWidthMm = 80): string {
  const pickupBlock = o.delivery_method === 'pickup'
    ? `<div class="center">กรุณาแสดงรหัสรับอาหารนี้ที่หน้าร้าน</div><div class="code">${escapeHtml(o.pickup_code ?? '------')}</div>`
    : ''
  return `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>ใบเสร็จ ${escapeHtml(o.order_number)}</title><style>${printCss(paperWidthMm)}</style></head><body>
<h1>Bite Me Baby</h1>
<div class="center sub">ใบเสร็จรับเงิน / Receipt</div>
<hr>
<div>ออเดอร์: <b>${escapeHtml(o.order_number)}</b></div>
<div class="sub">วันที่: ${formatThaiDateTime(o.created_at)}</div>
<div class="sub">ลูกค้า: ${escapeHtml(o.customer_name ?? '-')}${o.customer_phone ? ` · ${escapeHtml(o.customer_phone)}` : ''}</div>
<div class="sub">ช่องทางรับ: ${escapeHtml(FULFILLMENT_LABELS[o.delivery_method ?? 'self_delivery'] ?? o.delivery_method ?? '-')} · ${escapeHtml(o.order_mode ?? 'SAME_DAY')}</div>
<hr>
<table>${itemsRowsHtml(o.items)}</table>
<hr>
<table>${totalsRowsHtml(o)}</table>
<hr>
<div class="sub">ชำระโดย: ${escapeHtml(PAYMENT_LABELS[o.payment_method ?? ''] ?? o.payment_method ?? '-')} · สถานะ: ${escapeHtml(o.payment_status ?? '-')}</div>
${o.special_instructions ? `<div class="sub">หมายเหตุ: ${escapeHtml(o.special_instructions)}</div>` : ''}
${pickupBlock}
<hr>
<div class="center sub">ขอบคุณที่อุดหนุน Bite Me Baby</div>
</body></html>`
}
/** Kitchen ticket — item-focused, no prices (pure builder, unit-tested). */
export function buildKitchenTicketHtml(o: PrintOrderData, paperWidthMm = 80): string {
  const items = o.items
    .map((it) => {
      const special = it.special_request ? `<div class="sub">* ${escapeHtml(it.special_request)}</div>` : ''
      return `<div class="item"><span class="qty">x${Number(it.quantity)}</span> ${escapeHtml(it.product_name)}${special}</div>`
    })
    .join('')
  return `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>คิวครัว ${escapeHtml(o.order_number)}</title><style>${printCss(paperWidthMm)}</style></head><body class="kitchen">
<h1>คิวครัว — ${escapeHtml(o.order_number)}</h1>
<div class="center sub">${escapeHtml(FULFILLMENT_LABELS[o.delivery_method ?? 'self_delivery'] ?? o.delivery_method ?? '-')} · ${escapeHtml(o.order_mode ?? 'SAME_DAY')}${o.scheduled_date ? ` · ${escapeHtml(o.scheduled_date)}` : ''}</div>
<hr>
${items}
${o.special_instructions ? `<hr><div class="item">หมายเหตุรวม: ${escapeHtml(o.special_instructions)}</div>` : ''}
</body></html>`
}

// ============================================================
// R27 (Owner 2026-10-30) — เทมเพลตสติกเกอร์ BMB 40×60 (ใบเสร็จ + ครัว = ใบเดียวกัน)
// R56 (Owner 2026-11-02) — เปลี่ยนแบบฟอร์มใหม่ตามภาพที่แนบ (ขนาด 40×60 เดิม)
// R66 (Owner 2026-11-04) — จัดรูปแบบเทมเพลต (ดูหัวไฟล์)
// ============================================================
// แบบจากที่ Owner วาดในแอป Nimbot (Templates-BmB · กระดาษ TT40*60-125transparent):
//   BITE ME BABY · " More Than Dellicious " · เส้นคั่น
//   Date : …            TIME : …
//   ○ Pre-Order  ○ Same Day
//   ○ ทานที่ร้าน  ○ ส่งที่บ้าน  ○ รับที่ร้าน (R229: เดิม "สั่งกลับบ้าน" — alias เก่ายังอ่านได้ใน stickerForm)
//   ORDER ID : … · ORDER LIST : … (R66: block 4 แถวคงที่ — ป้าย + เว้นว่าง 3 · เนื้อหาไหลต่อเนื่อง)
//   [ DELIVERY / CUSTOMER ] · Attn : ชื่อ (โทร) · Add : ที่อยู่
//   [ DELIVERY FEE ] : … (R229 เพิ่มเหนือ TOTAL NET) · [ TOTAL NET ] : … THB · [PAID] : ○ B/T  ○ PROMPT PAY  ○ CASH
//   QR + SCAN FOR MORE + Thank You for love !
// "เวลาใช้พิมรายละเอียดเฉพาะหลัง : เท่านั้น" = ป้ายซ้ายฝังตาย ค่าทางขวาอ่านจากแบบฟอร์ม
// จริง · ทุกช่องคำนวณจาก stickerFormFields (จุดเดียวกับ PNG ทาง Bluetooth — สองทางตรงกัน)
// · QR สร้างฝั่ง client ด้วย qrcode (fallback = URL ตรง)
export const BMB_STICKER_W_MM = 40
export const BMB_STICKER_H_MM = 60
// R229: เทมเพลต 2 ขนาดจริง (re-export จากโมดูล POS — แหล่งเดียว)
export { POS_STICKER_W_MM, POS_STICKER_H_MM }

/**
 * R229 (Owner): เลือกเทมเพลตอัตโนมัติ — ออเดอร์จาก POS (source_channel='POS') = เทมเพลต 2 (50×30 แนวตะแคง)
 * อื่น ๆ (เว็บ/แชท/โซเชียล/ไม่มีข้อมูล) = เทมเพลต 1 (40×60) เดิมเป๊ะ — pure เทสต์ได้
 */
export function isPosStickerOrder(o: Pick<PrintOrderData, 'source_channel'>): boolean {
  return String(o?.source_channel ?? '').trim().toUpperCase() === 'POS'
}

/**
 * R234 (Owner 2026-12-26): ตัวตัดสินเทมเพลตเดียวของทั้งระบบ —
 * ค่าใน print_settings.stickerTemplateMode ชนะช่องทางออเดอร์เสมอ:
 *   'pos' → เทมเพลต 2 (50×30) ทุกออเดอร์ · 'bmb' → เทมเพลต 1 (40×60) ทุกออเดอร์
 *   อื่น ๆ (auto/ว่าง/ค่าผิด) → ตามช่องทางเดิม (POS→2 · อื่น ๆ→1) — พฤติกรรมเดิมเป๊ะ
 * ค่านี้บันทึกถาวรใน print_settings (เปลี่ยนที่หน้าตั้งค่าเครื่องพิมพ์) ค้างจนเปลี่ยนเอง
 */
export function resolveStickerTemplate(
  order: Pick<PrintOrderData, 'source_channel'>,
  settings?: Pick<PrinterSettings, 'stickerTemplateMode'> | null,
): 'bmb' | 'pos' {
  const mode = settings?.stickerTemplateMode
  if (mode === 'pos') return 'pos'
  if (mode === 'bmb') return 'bmb'
  return isPosStickerOrder(order) ? 'pos' : 'bmb'
}

/** R234: ป้ายสั้น ๆ ของเทมเพลตที่เลือกจริง (โชว์ใน toast/หน้ายืนยันพิมพ์ — ห้ามเดา) */
export function describeStickerTemplate(t: 'bmb' | 'pos'): string {
  return t === 'pos' ? 'เทมเพลต 2 · POS 50×30 (แนวนอน)' : 'เทมเพลต 1 · BMB 40×60 (แนวตั้ง)'
}
const STICKER_QR_URL = 'https://biteme-baby.com'
/** วงกลมติ๊ก/ไม่ติ๊ก — ● = อันที่ตรงกับออเดอร์นี้ (แบบ Owner วาดทุกช่องเป็น ○ ไว้ก่อน) */
const CIRCLE_ON = '●'
const CIRCLE_OFF = '○'
/** R66: ORDER LIST จองขั้นต่ำ 4 แถว (ป้าย 1 แถว + เว้นว่างต่อ 3 บรรทัด — PNG ฝั่งเดียวกัน) · R184: เกินใช้แถวเพิ่มตามเนื้อหา */
const STICKER_OL_ROWS = 4

export async function buildBmbStickerHtml(o: PrintOrderData, at: Date | number = Date.now()): Promise<string> {
  let qrImg = ''
  try {
    const QR = await import('qrcode')
    qrImg = await QR.toDataURL(STICKER_QR_URL, {
      margin: 0,
      width: 240,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    })
  } catch { /* offline/พัง = โชว์ URL ตรงในช่อง QR ยังพิมพ์ได้ */ }

  // at = เวลาพิมพ์ (default now — Date/TIME บนใบ = เวลาตอนพิมพ์ตามกติกา Owner ทั้ง HTML และ PNG)
  const f = stickerFormFields(o, at)
  const markMode = (on: boolean) => (on ? CIRCLE_ON : CIRCLE_OFF)
  const markSvc = (k: StickerServiceKey) => (f.service === k ? CIRCLE_ON : CIRCLE_OFF)
  const markPaid = (k: StickerPaidKey) => (f.paid === k ? CIRCLE_ON : CIRCLE_OFF)
  const markShift = (k: StickerShiftKey) => (f.shift === k ? CIRCLE_ON : CIRCLE_OFF)
  // R66 (Owner): ORDER LIST จองขั้นต่ำ 4 แถว (ดวงเดียว) — เนื้อหาไหลต่อเนื่อง
  //   จาก packStickerLinesPx (ไม่ใช่ 1 รายการ 1 บรรทัด) · แถวว่าง = olblank (ยืด/หดดูดพื้นที่ว่างเอง
  //   → ไม่แย่ง QR และไม่ให้ bottom เยอะเกินไป)
  // R184: เนื้อหายาวกว่าที่จอง = เพิ่มแถวตามจริงทุกบรรทัด ห้ามตัดรายการ/แอดออน
  // R186 (Owner 2026-12-10): ห้ามล้นดวง — เกินศักยภาพดวงเดียว = แยกใบถัดไปเป็นระบบ
  //   (ส่วนท้าย+QR อยู่ใบสุดท้ายเท่านั้น)
  // R193: planner ชุดเดียวกับ PNG (planStickerLayout ใน stickerPng) — HTML ส่ง geometry ของตัวเอง:
  //   ฟอนต์ body 7.5px (สเกล ×7.5) · คอลัมน์ค่าแถวแรกหลังป้าย 15.5mm เหลือ ~88px (CSS px) ·
  //   แถวต่อ ':' แคบ (ดู .f.col.cont b ใน CSS) ค่าเริ่มเกือบชิดซ้าย ~140px · ศักยภาพแนวตั้งใช้ชุดเดียวกับ PNG
  // R240: สเกลหลัก 22px เทียบ PNG → CSS body 8.25px (7.5 × 22/20) · บันได 20/18 คงสัดส่วนเดิมผ่าน fontPxForScale
  const htmlMeasurer = createCanvasTextMeasurer() ?? defaultTextMeasurer
  const plan = planStickerLayout(o, {
    at,
    faceH: 709,
    offsetY: 0,
    measurer: htmlMeasurer,
    firstWidthPx: 88,
    contWidthPx: 140,
    noticeWidthPx: 88,
    noticeFontPx: 8.25,
    fontPxForScale: (scale) => 8.25 * scale,
  })
  console.info('[sticker-plan]', o.order_number, describeStickerPlan(plan))
  const tierCls = plan.fontPx >= 22 ? ' big22' : plan.fontPx === 20 ? '' : ' mid18'
  const olRowsHtml = (lines: string[], continuation: boolean, padToFour: boolean): string => {
    const count = padToFour ? Math.max(STICKER_OL_ROWS, lines.length) : lines.length
    const cls = tierCls
    const rows: string[] = []
    for (let i = 0; i < count; i++) {
      const ln = i < lines.length ? lines[i] : ''
      // R187: ใบต่อ — ป้าย "ORDER LIST ต่อ" อยู่หัวใบแล้ว แถวแรกใช้ ':' แบบแถวต่อ (อ่านไหลต่อเนื่อง)
      if (i === 0 && !continuation) {
        rows.push(`<div class="f col${cls}"><b>ORDER LIST<i>:</i></b><span>${ln ? escapeHtml(ln) : '&nbsp;'}</span></div>`)
      } else if (ln) {
        rows.push(`<div class="f col cont${cls}"><b>:</b><span>${escapeHtml(ln)}</span></div>`)
      } else {
        rows.push(`<div class="f col cont olblank${cls}"><b>&nbsp;</b><span>&nbsp;</span></div>`)
      }
    }
    return rows.join('')
  }
  // R193: NOTICE จากแผน (วัดจริง 1-2 แถวตามคอลัมน์ HTML · ยุบเหลือ 1 แถวเมื่อแผนเลือก) — ชุดเดียวกับ PNG
  const notice = plan.noticeLines.map((ln, i) => (
    i === 0
      ? `<div class="f col"><b>NOTICE<i>:</i></b><span>${escapeHtml(ln) || '&nbsp;'}</span></div>`
      : `<div class="f col cont"><b>:</b><span>${ln ? escapeHtml(ln) : '&nbsp;'}</span></div>`
  )).join('')
  const qrBlock = qrImg
    ? `<img src="${qrImg}" alt="QR">`
    : `<div class="ph">${STICKER_QR_URL.replace('https://', '')}</div>`
  const brandHtml = `<p class="brand">BITE ME BABY</p><p class="tag">" More Than Dellicious "</p><hr class="rule">`
  const fullHeader = `${brandHtml}<div class="dtrow"><span><b>Date :</b> ${escapeHtml(f.date)}</span><span><b>TIME :</b> ${escapeHtml(f.time)}</span></div><div class="opts mode"><span>${markMode(f.modePreOrder)} Pre-Order</span><span>${markMode(f.modeSameDay)} Same Day</span></div><div class="opts svc"><span>${markSvc('dine_in')} ${STICKER_SERVICE_LABELS.dine_in}</span><span>${markSvc('takeaway')} ${STICKER_SERVICE_LABELS.takeaway}</span><span>${markSvc('pickup')} ${STICKER_SERVICE_LABELS.pickup}</span></div><div class="opts shift"><span>${markShift('morning')} ${STICKER_SHIFT_LABELS.morning}</span><span>${markShift('midday')} ${STICKER_SHIFT_LABELS.midday}</span><span>${markShift('evening')} ${STICKER_SHIFT_LABELS.evening}</span></div><div class="f col"><b>ORDER ID<i>:</i></b><span>${escapeHtml(f.orderId)}</span></div>`
  // R187: ใบต่อไร้โลโก้ — บรรทัดเดียวบอกการต่อ (เลขท้ายออเดอร์) ไม่มี BITE ME BABY/สโลแกน/ORDER ID เต็มแถว
  const contHeader = `<div class="f"><b>ORDER LIST ต่อ · ${escapeHtml(f.orderId.slice(-3))}</b></div>`
  // R195: ส่วนท้ายตามโหมดจบของแผน — qr: บล็อก QR+SCAN · thanks: Thank You ♥ หลัง [PAID] ·
  // bare: จบที่ [PAID] เลย (เนื้อหายาวขอบจริง) — HTML ใช้ planner ชุดเดียวกับ PNG ทุกโหมด
  // R240: แยกแถวราคา — [ DELIVERY FEE ] ขึ้นก่อน → [ TOTAL NET ] สรุปรวม → [PAID] (เดิม FEE/TOTAL บรรทัดเดียวทับกัน)
  const bottomFor = (noticeHtml: string, mode: 'qr' | 'thanks' | 'bare') => `${noticeHtml}<hr class="rule"><div class="sec">[ DELIVERY / CUSTOMER ]</div><div class="f nat"><b>Attn :</b><span>${escapeHtml(f.attn)}</span></div><div class="f nat"><b>Add :</b><span>${escapeHtml(f.add)}</span></div><hr class="rule"><div class="f totrow"><b>[ DELIVERY FEE ] :</b><span class="fee">${escapeHtml(f.deliveryFee)}</span></div><div class="f totrow"><b>[ TOTAL NET ] :</b><span>${escapeHtml(f.totalNet)} THB</span></div><div class="paid"><b>[PAID] :</b>${STICKER_PAID_OPTIONS.map((p) => `<span>${markPaid(p.key)} ${p.label}</span>`).join('')}</div>${mode === 'qr' ? `<div class="qrwrap">${qrBlock}<div class="qrtext"><div class="scan">SCAN FOR MORE</div><div class="ty">Thank You for love !</div></div></div>` : mode === 'thanks' ? `<div class="scan" style="text-align:center">Thank You for love ♥</div>` : ''}`
  const bottomHtml = bottomFor(notice, plan.bottomMode)
  const markerHtml = `<div class="opts"><span>(มีต่อดวงหน้า)</span></div>`
  const sheetHtml = (inner: string) => `<div class="sheet">${inner}</div>`
  // R193: ประกอบใบจากแผนโดยตรง — ดวงแรกหัวเต็ม · ดวงต่อไร้โลโก้ · ส่วนท้ายอยู่ใบสุดท้ายเท่านั้น
  const bodyHtml = plan.pageLines.map((lines, i) => sheetHtml(
    (i === 0 ? fullHeader : contHeader) +
    olRowsHtml(lines, i > 0, plan.padToFour) +
    (i === plan.pageLines.length - 1 ? bottomHtml : markerHtml),
  )).join('<div style="page-break-after: always"></div>')

  return `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>สติกเกอร์ ${escapeHtml(o.order_number)}</title><style>
  @page { size: ${BMB_STICKER_W_MM}mm ${BMB_STICKER_H_MM}mm; margin: 0.6mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Tahoma', 'Leelawadee UI', sans-serif; font-size: 8.25px; color: #000; line-height: 1.1; }
  /* R28: clamp ต่อสติกเกอร์ 1 ใบ — ของล้น = ตัดทิ้ง ไม่ดันไปหน้า 2 (Owner: ปริ้นออกมาเป็น 2 หน้า) */
  /* R66: padding-bottom 2.2mm + @page 0.6mm = เว้นว่างด้านล่าง ~5% ตามคำสั่ง Owner */
  /* R184: เนื้อหายาว = ใบยืดตามเนื้อหา (min-height คงขนาดปกติ 58.8mm) — ห้ามตัดรายการ/แอดออนทิ้ง */
  .sheet { width: 38.8mm; min-height: 58.8mm; height: auto; padding-bottom: 2.2mm; overflow: hidden; display: flex; flex-direction: column; }
  .brand { text-align: center; font-size: 12.6px; font-weight: 800; letter-spacing: .3px; margin: 0; flex: 0 0 auto; }
  .tag { text-align: center; font-family: Georgia, 'Times New Roman', serif; font-style: italic; font-size: 7.3px; letter-spacing: 1px; margin: .3px 0 .5px; flex: 0 0 auto; }
  hr.rule { border: 0; border-top: 1.4px solid #000; margin: .7px 0; flex: 0 0 auto; }
  /* R66: ช่องไฟระหว่างบรรทัดเท่ากัน — margin .4px ทุกแถว (line-height คงที่จาก body) */
  .dtrow { display: flex; justify-content: space-between; margin: .4px 0; font-size: 8.6px; flex: 0 0 auto; }
  .opts { display: flex; justify-content: center; gap: 5px; margin: .4px 0; white-space: nowrap; flex: 0 0 auto; }
  /* R59 (Owner): หัวข้อ Pre-Order/Same Day + บรรทัด ทานที่ร้าน/ส่งที่บ้าน/รับที่ร้าน = เท่ากัน · ใหญ่สุดเท่าที่จะใหญ่ได้
     = 9px (วัดจริง e2e/r59_sticker_fit.json: svc@9 = 142.98/145px · combined mode+svc9+paid7 = scrollH 221 = 221 ไม่ล้น · @10 ล้น) */
  .opts.mode { font-size: 9.9px; }
  .opts.svc { font-size: 9.9px; }
  /* R74: แถวสถานะรอบจัดส่ง = เท่ากับ mode/svc (ใหญ่สุดเท่าที่พอดี) */
  .opts.shift { font-size: 9.9px; }
  .f { display: flex; margin: .4px 0; font-size: 8.25px; flex: 0 0 auto; }
  .f b { font-weight: 700; }
  /* คอลัมน์ป้าย 15.5mm — ป้ายชิดซ้าย ':' ชิดขวา (colon ตรงแนวทุกแถว) ค่าเริ่มหลังป้าย */
  .f.col b { flex: 0 0 15.5mm; display: flex; justify-content: space-between; }
  /* R193: แถวต่อ (cont) — ':' แคบตามธรรมชาติ ค่าเริ่มเกือบชิดซ้าย (ตรงแบบ PNG x=52) ไม่ใช่ 15.5mm */
  .f.col.cont b { flex: 0 0 auto; }
  .f.col b i { font-style: normal; }
  .f > span { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; }
  .f.nat b { flex: 0 0 auto; margin-right: 2px; }
  /* R66: แถวว่างของ ORDER LIST = จองพื้นที่ 3 บรรทัด · ยืด/หดเองตามพื้นที่ว่าง (ไม่แย่ง QR ไม่ล้น) */
  .f.olblank { flex: 1 1 auto; min-height: 3px; margin: 0; }
  /* R187: โหมดบีบลงใบเดียว (คู่กับ PNG ฟอนต์ 17px) — แถว ORDER LIST เล็กลง/ชิดขึ้นเฉพาะเมื่อจำเป็น */
  /* R193: สเกลจาก planner (7.5px × scale = 19/18/17/15 เทียบ PNG) — ชั้นกลาง 7.1 · บีบ 6.7 · บีบสุด 5.9 */
  .f.compact { font-size: 6.7px; margin: .2px 0; }
  /* R240: บันไดจาก planner 22/20/18 (เทียบ PNG) → body 8.25 เป็นฐาน · 22px = big22 (8.25px) */
  .f.big22 { font-size: 8.25px; margin: .35px 0; }
  /* R190/R193: ชั้นกลาง (HTML scale 18/19 → 7.1px) — ฟอนต์ใหญ่สุดที่ยังลงใบเดียวได้ก่อนร่วงไปชั้นบีบ */
  .f.mid18 { font-size: 7.1px; margin: .3px 0; }
  /* R188/R193: ขั้นบีบสุดลงใบเดียวก่อนแบ่งใบ (HTML scale 15/19 → 5.9px · NOTICE แถวเดียว · ตัด QR) */
  .f.squeeze { font-size: 5.9px; margin: .1px 0; }
  .sec { font-size: 8.8px; font-weight: 700; margin: .4px 0; flex: 0 0 auto; }
  /* R59: แถว [PAID] ใหญ่สุดที่พอดี = 7px (วัด: @7 = 140.75/145px ✓ · @7.8 ล้น) */
  .paid { display: flex; margin: .4px 0; font-size: 7px; white-space: nowrap; flex: 0 0 auto; }
  .paid b { font-weight: 700; margin-right: 3px; }
  .paid span { margin-right: 5px; }
  /* R240: แถวราคาแยกบรรทัด — DELIVERY FEE ขึ้นก่อน แล้ว TOTAL NET (ห้ามอยู่บรรทัดเดียวกันอีก) */
  .f.totrow { justify-content: flex-start; }
  .f.totrow .fee { flex: 0 0 auto; font-weight: 700; margin-left: 8px; }
  /* QR ต่อจากเนื้อหา — R66: ไม่ใช้ margin-top:auto (แถวว่าง ORDER LIST ดูดพื้นที่ว่างเอง)
     R240: QR 12mm→6mm (สแกนได้พอตามสั่ง) พื้นที่คืนให้ตัวอักษร */
  .qrwrap { display: flex; gap: 1.2mm; align-items: center; margin-top: .6px; padding-top: .4px; flex: 0 0 auto; }
  .qrwrap img { width: 6mm; height: 6mm; display: block; }
  .qrwrap .ph { width: 6mm; height: 6mm; border: 1px dashed #000; display: flex; align-items: center; justify-content: center; font-size: 4px; text-align: center; word-break: break-all; }
  .qrtext { flex: 1; text-align: center; min-width: 0; }
  .scan { font-weight: 800; font-size: 8.4px; letter-spacing: .1px; white-space: nowrap; }
  .ty { font-family: 'Brush Script MT', Georgia, cursive; font-style: italic; font-size: 7px; margin-top: 1.5px; }
  /* R51 (Owner: ตัวอักษรเป็นตัวหนา/จางทั้งใบ — โดยเฉพาะตัวเล็ก + รายละเอียดลูกค้า):
     stroke ทุกตัวอักษร (สีเดียวกับ fill = หนาขึ้น ไม่เปลี่ยนสี) ผ่านทั้ง dialog และ QZ ชั้นเดียว
     R59 (Owner): "ใส่สโตรคให้สำหรับข้อมูลที่เอไอพิมด้วย · หัวข้อต้นแบบจากเทมเพลต Owner ใส่สโตรคให้แล้วไม่ต้องใส่ซ้ำ"
     R66 (Owner 2026-11-04): "Bite me baby · DELIVERY/CUSTOMER · SCAN FOR MORE ไม่ต้องใส่สโตรค"
     = ยกเว้น .brand / .sec / .scan — ที่เหลือ (ค่าทุกช่องที่เอไอพิม + หัวข้ออื่น) stroke เหมือนเดิม ชั้นเดียว */
  .sheet *:not(.brand):not(.sec):not(.scan) { -webkit-text-stroke: 0.35px #000; paint-order: stroke fill; }
  </style></head><body>
  ${bodyHtml}
  </body></html>`
}
// ---------- print execution (browser fallback) ----------

/** Opens a hidden iframe and triggers the browser print dialog. Returns the
 *  print-job state this call can honestly prove: 'sent' (dialog invoked).
 *  Physical print must be confirmed by the operator via markPrintJob('printed'). */
export function printHtmlInHiddenFrame(html: string): 'sent' | 'failed' {
  if (_printDialogOpen) return 'failed' // กันเรียกซ้ำระหว่าง dialog เปิดอยู่
  _printDialogOpen = true
  try {
    const frame = document.createElement('iframe')
    frame.setAttribute('aria-hidden', 'true')
    // offscreen แบบยัง render ได้ — 0×0/visibility:hidden บาง build ของ Chrome ไม่เปิด dialog จริง
    frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:1px;height:1px;border:0;'
    document.body.appendChild(frame)
    const doc = frame.contentWindow?.document
    if (!doc) throw new Error('no print document')
    doc.open()
    doc.write(html)
    doc.close()
    const cleanup = () => {
      frame.remove()
      window.removeEventListener('afterprint', cleanup)
      _printDialogOpen = false // R25: ปล่อย guard เมื่อ dialog "ปิดจริง" (afterprint) — เดิมปล่อยทันทีหลัง print() คืนค่า (Chrome คืนก่อน dialog ปิด) → คำสั่งถัดไปเข้าคิวหลัง dialog เดิม → Cancel แล้วตัวที่ค้างเปิดเอง = "แคนเซิ่ลแล้วยังปริ้น"
    }
    window.addEventListener('afterprint', cleanup) // ลบเมื่อ dialog ปิดจริง
    setTimeout(cleanup, 60_000) // กันค้างถ้า browser ไม่ยิง afterprint
    frame.contentWindow?.focus()
    frame.contentWindow?.print()
    return 'sent'
  } catch {
    _printDialogOpen = false
    return 'failed'
  }
}

// ---------- R27: transport เลือกเอง — QZ Tray (เงียบ ไม่พึ่งไดรเวอร์ Windows) → fallback dialog ----------
// QZ สำเร็จ = promise resolve (ส่งงานเข้าสปูเลอร์แล้ว = 'sent' ตามเกณฑ์เดิม ไม่โม้ว่าปริ้นจริง)
// QZ ล้ม = console.warn แล้วตกมาใช้ dialog เดิมของเบราว์เซอร์/OS ต่อ (ของเดิมไม่หาย)
async function printViaTransport(
  html: string,
  settings: PrinterSettings,
  role: PrinterRole,
  jobName: string,
  order?: PrintOrderData,
): Promise<'sent' | 'failed'> {
  // N-6/N-9 (Owner 2026-11-05): Bluetooth ตรง (Niimbot) = เส้นทางที่พิมพ์ออกจริง (R64:
  // QZ เข้าคิว Windows ที่ไดรเวอร์พัง = "เข้าคิวแต่ไม่ออก") — ลองก่อนเมื่อเปิดใช้ + มีข้อมูล
  // ออเดอร์ + เบราว์เซอร์รองรับ · ยังไม่จับคู่/ล้ม = ตกไป QZ/dialog ตามเดิม (ไม่ทำให้ทางเดิมหาย)
  if (settings.bluetoothDirect !== false && order && niimbotSupported()) {
    try {
      // R234: เทมเพลตที่เลือกจริง (ค่าค้างใน print_settings ชนะช่องทางออเดอร์)
      const tpl = resolveStickerTemplate(order, settings)
      if (tpl === 'pos') {
        // R229: POS = เทมเพลต 2 (50×30 แนวตะแคง) — PNG/ขนาดหน้า/PrintSize คนละชุดกับเทมเพลต 1
        // หมายเหตุเครื่อง: กระดาษในเครื่องต้องเป็นม้วน 50×30 ตอนพิมพ์ POS (สลับม้วนเอง) — ถ้าเครื่องยังม้วน 40×60
        // ให้พิมพ์จาก warns รายละเอียดที่ console/log แทนการเดา (LIVE_TEST บนเครื่องจริงตาม WORK_QUEUE R229)
        console.info('[sticker-plan-pos]', order.order_number, describePosStickerPlan(planPosStickerLayout(order, {
          measurer: createCanvasTextMeasurer() ?? undefined,
        })))
        const pngs = await renderPosStickerPngPages(order, undefined, createCanvasTextMeasurer() ?? undefined)
        await niimbotPrintStickers(pngs, {
          density: settings.stickerDensity ?? 3,
          // R231 fix: pageSizePx ต้องเป็น px @300dpi (591×354) ไม่ใช่ค่า มม. (50×30) — เดิมส่ง มม. ลงช่อง px
          // library วาดรูป 591×354 ลงหน้ากระดาษ 50×30px = เครื่องปฏิเสธ/ออกดวงเพี้ยนโดยไม่ผ่านคิวสติกเกอร์ตัวนี้
          pageSizePx: { w: POS_PX_W, h: POS_PX_H },
        })
        return 'sent'
      }
      // R186: พิมพ์ทุกดวงของออเดอร์นี้เป็น batch เดียว (เนื้อหายาว = หลายดวง · ทุกดวงสูง face เท่ากัน)
      // R193 diagnostic: บันทึกแผนที่เลือก (สเกล/NOTICE/ดวง/QR) — ใช้ measurer ชุดเวลา render (canvas จริงถ้ามี)
      console.info('[sticker-plan]', order.order_number, describeStickerPlan(planStickerLayout(order, {
        offsetY: settings.stickerOffsetYPx ?? 0,
        faceH: settings.stickerFaceHPx ?? 709,
        measurer: createCanvasTextMeasurer() ?? undefined,
      })))
      const pngs = await renderStickerPngPages(order, settings.stickerOffsetYPx ?? 0, settings.stickerFaceHPx ?? 709)
      await niimbotPrintStickers(pngs, {
        offsetY: settings.stickerOffsetYPx ?? 0,
        faceH: settings.stickerFaceHPx ?? 709,
        density: settings.stickerDensity ?? 3,
      })
      return 'sent'
    } catch (e) {
      console.warn('[printViaTransport] Bluetooth direct failed — fallback to QZ/dialog:', e)
    }
  }
  if (settings.qzEnabled && settings.qzPrinterName) {
    try {
      const qz = await import('./qzTray')
      // R234: ขนาดหน้า QZ ตามเทมเพลตที่เลือกจริง (ไม่ใช่ช่องทางออเดอร์)
      const isPos = !!order && resolveStickerTemplate(order, settings) === 'pos'
      await qz.qzPrintHtml(settings.qzPrinterName, html, {
        widthMm: isPos ? POS_STICKER_W_MM : BMB_STICKER_W_MM,
        heightMm: isPos ? POS_STICKER_H_MM : BMB_STICKER_H_MM,
        jobName: jobName || role,
      })
      return 'sent'
    } catch (e) {
      console.warn('[printViaTransport] QZ failed — fallback to browser dialog:', e)
    }
  }
  return printHtmlInHiddenFrame(html)
}

// ---------- print_jobs RPC surface ----------

export interface PrintJobRow {
  id: string
  order_number: string
  job_type: PrintJobType
  status: PrintJobStatus
  printer_id: string | null
  attempts: number
  last_error: string | null
  requested_at: string
  updated_at: string
  printed_at: string | null
}

export async function fetchPrintJobs(orderNumber: string): Promise<PrintJobRow[]> {
  const { data, error } = await supabase
    .from('print_jobs')
    .select('*')
    .eq('order_number', orderNumber)
    .order('requested_at', { ascending: true })
  if (error) {
    console.error('[fetchPrintJobs]', error)
    return []
  }
  return (data ?? []) as PrintJobRow[]
}

export async function markPrintJob(jobId: string, status: PrintJobStatus, error?: string): Promise<boolean> {
  const { error: rpcError } = await supabase.rpc('mark_print_job', {
    p_job_id: jobId,
    p_status: status,
    p_error: error ?? undefined,
  })
  if (rpcError) {
    console.error('[markPrintJob]', rpcError)
    return false
  }
  return true
}

/**
 * R74: จับคู่ delivery_round_id → สถานะรอบ (morning/midday/evening) สำหรับช่องบนสติกเกอร์
 * อ่าน delivery_rounds.round_key ผ่าน getRoundsByIds (dynamic import เลี่ยง circular) ·
 * ไม่มี/ผิดพลาด/คีย์ไม่รู้จัก = null (ไม่ติ๊กวงกลมไหน) — การพิมพ์เดินหน้าต่อเสมอ
 */
export async function resolveStickerShift(deliveryRoundId?: string | null): Promise<StickerShiftKey | null> {
  if (!deliveryRoundId) return null
  try {
    const { getRoundsByIds } = await import('./bmbAdminApi_orders')
    const rounds = await getRoundsByIds([deliveryRoundId])
    const key = String((rounds?.[0] as { round_key?: string } | undefined)?.round_key || '').trim().toLowerCase()
    return (['morning', 'midday', 'evening'].includes(key) ? key : null) as StickerShiftKey | null
  } catch (e) {
    console.warn('[resolveStickerShift] round lookup failed (sticker continues):', e)
    return null
  }
}

/** R74: enqueue งานสติกเกอร์เข้า print_jobs (idempotent) — คืน job id หรือ null (พิมพ์ต่อได้เสมอ) */
export async function enqueueStickerJob(orderNumber: string): Promise<string | null> {
  try {
    const { data, error } = await supabase.rpc('enqueue_print_job', {
      p_order_number: orderNumber,
      p_job_type: 'sticker',
    })
    if (!error) return ((data as { id?: string } | null)?.id ?? null)
    console.warn('[enqueueStickerJob] enqueue failed (printing continues):', error)
  } catch (e) {
    console.warn('[enqueueStickerJob] enqueue threw (printing continues):', e)
  }
  return null
}

/**
 * R232: สร้างงานพิมพ์ประเภทใดก็ได้เข้า print_jobs (idempotent — ตัวเดียวกับ
 * ปุ่มพิมพ์เองของศูนย์ออเดอร์). POS ใช้เปิดงาน kitchen_ticket เองหลังยืนยันออเดอร์
 * แทนการพึ่ง trigger อย่างเดียว: ถ้า trigger บน production ไม่สร้างงานให้
 * งานจะขาดและ runAutoPrint กรองเจอ 0 งานทันที (อาการ “เชื่อมแล้วแต่พิมพ์ไม่ออก”).
 * คืน job id หรือ null — ผู้เรียกตัดสินว่าจะหยุด/เตือนอย่างไร ห้ามเงียบ.
 */
export async function enqueuePrintJob(orderNumber: string, type: PrintJobType): Promise<string | null> {
  try {
    const { data, error } = await supabase.rpc('enqueue_print_job', {
      p_order_number: orderNumber,
      p_job_type: type,
    })
    if (!error) return ((data as { id?: string } | null)?.id ?? null)
    console.warn(`[enqueuePrintJob:${type}] enqueue failed:`, error)
  } catch (e) {
    console.warn(`[enqueuePrintJob:${type}] threw:`, e)
  }
  return null
}

/**
 * R74: อ่านสถานะงานสติกเกอร์ของหลายออเดอร์ครั้งเดียว (batch) สำหรับหน้าสรุปออเดอร์
 * คืน map order_number → status (ไม่มีแถว = ไม่มีใน map = "ยังไม่พิมพ์") · ล้มเหลว = map ว่าง
 */
export async function fetchStickerJobStatuses(orderNumbers: string[]): Promise<Record<string, PrintJobStatus>> {
  const map: Record<string, PrintJobStatus> = {}
  if (!orderNumbers || orderNumbers.length === 0) return map
  try {
    const { data, error } = await supabase
      .from('print_jobs')
      .select('order_number,status')
      .eq('job_type', 'sticker')
      .in('order_number', orderNumbers)
    if (error || !data) return map
    for (const r of data as Array<{ order_number: string; status: PrintJobStatus }>) {
      map[r.order_number] = r.status
    }
  } catch (e) {
    console.warn('[fetchStickerJobStatuses] read failed (badges hidden):', e)
  }
  return map
}
/**
 * R185 (Owner 2026-12-09): "ทำสัญลักษณ์ให้ด้วยว่าออเดอร์ไหนพิมพ์สติกเกอร์ไปแล้ว
 * บางครั้งมันไม่ได้พิมพ์อัตโนมัติ กลัวหลงออเดอร์" — ป้ายสถานะสติกเกอร์ต่อออเดอร์
 * (ย้ายจาก AdminOrders มาที่นี่ — pure · test ได้ · แหล่งเดียวของข้อความ+สี+ความหมาย "ค้างพิมพ์")
 * outstanding = ยังต้องพิมพ์ (printed เท่านั้นที่จบงาน · sent/acknowledged รอยืนยัน = ยังค้าง)
 */
export function stickerStatusBadge(status: PrintJobStatus | undefined): { cls: string; label: string; outstanding: boolean } {
  switch (status) {
    case 'printed': return { cls: 'badge-success', label: '✅ พิมพ์สติกเกอร์แล้ว', outstanding: false }
    case 'sent': return { cls: 'badge-info', label: '🖨 ส่งสติกเกอร์ไปเครื่องแล้ว รอยืนยัน…', outstanding: true }
    case 'acknowledged': return { cls: 'badge-info', label: '🖨 เครื่องรับสติกเกอร์แล้ว รอพิมพ์เสร็จ…', outstanding: true }
    case 'failed': return { cls: 'badge-danger', label: '❌ พิมพ์สติกเกอร์ไม่สำเร็จ', outstanding: true }
    case 'requested': return { cls: 'badge-warning', label: '⏳ รอพิมพ์สติกเกอร์', outstanding: true }
    default: return { cls: 'badge-warning', label: '🏷 ยังไม่พิมพ์สติกเกอร์', outstanding: true }
  }
}

/**
 * R185: ออเดอร์นี้ "ค้างพิมพ์สติกเกอร์" หรือไม่ (ใช้กับตัวกรอง+ตัวนับกันหลงออเดอร์)
 * ออเดอร์ pending (ยังไม่รับ — สติกเกอร์พิมพ์ตอนรับออเดอร์) / cancelled / failed (จบงานแล้ว)
 * ไม่นับว่าค้าง · ที่เหลือ = ค้างจนกว่าสถานะงานสติกเกอร์จะเป็น printed
 */
export function isStickerOutstanding(orderStatus: string, stickerStatus: PrintJobStatus | undefined): boolean {
  if (orderStatus === 'pending' || orderStatus === 'cancelled' || orderStatus === 'failed') return false
  return stickerStatusBadge(stickerStatus).outstanding
}

/**
 * R187 (Owner 2026-12-10): แยกชั้นสถานะสติกเกอร์สำหรับตัวนับ/ตัวกรอง — เดิมนับรวมทุกอย่างที่ยังไม่ printed
 * จน "🏷 ยังไม่มีงาน" (ออเดอร์เก่า/ยังไม่เคยเข้าคิว) บวมปนกับงานที่พังจริง:
 * - 'stuck': งานมีอยู่แต่ไม่ printed (requested/sent/acknowledged/failed) = ต้องพิมพ์/พิมพ์ซ้ำตอนนี้
 * - 'nojob': ออเดอร์รับแล้วแต่ยังไม่มีงานพิมพ์เลย (พิมพ์ครั้งแรกได้จากปุ่ม)
 * - 'printed': จบงาน · 'na': ออเดอร์ยังไม่ถึงขั้นต้องพิมพ์ (pending/cancelled/failed)
 * pure — AdminOrders ใช้แยกตัวนับ ❌/🏷 + ตัวกรองแสดงทั้งสองชั้น (กันหลง) แต่ตัวเลขแดงนับเฉพาะ stuck
 */
export type StickerQueueState = 'stuck' | 'nojob' | 'printed' | 'na'
export function stickerQueueState(orderStatus: string, stickerStatus: PrintJobStatus | undefined): StickerQueueState {
  if (orderStatus === 'pending' || orderStatus === 'cancelled' || orderStatus === 'failed') return 'na'
  if (stickerStatus === 'printed') return 'printed'
  if (stickerStatus === undefined) return 'nojob'
  return 'stuck'
}

/**
 * R185: ลำดับ mark_print_job ที่ถูกต้องก่อนพิมพ์ตามสถานะปัจจุบัน (pure — test ได้ตรง)
 * failed→[requested,sent] (retry gate) · acknowledged/printed→[] (ข้าม sent / ไม่แตะสถานะ)
 * อื่น ๆ (requested/sent/ยังไม่มีงาน)→[sent] (sent ซ้ำ = no-op ใน RPC)
 */
export function stickerJobBeginMarks(cur: PrintJobStatus | undefined): PrintJobStatus[] {
  if (cur === 'failed') return ['requested', 'sent']
  if (cur === 'acknowledged' || cur === 'printed') return []
  return ['sent']
}

/**
 * R185: เปิดรอบพิมพ์สติกเกอร์แบบเคารพ state machine ของ print_jobs (m128)
 * requested→sent→acknowledged→printed|failed · failed→requested (retry) · printed = ปลายทาง
 * - printed แล้ว: คืน alreadyPrinted=true (ผู้เรียกพิมพ์ซ้ำได้โดยไม่แตะสถานะ)
 * - failed: ย้อนไป requested ก่อน (attempts+1 ใน RPC) แล้ว sent
 * - acknowledged: ข้ามขั้น sent (RPC ไม่อนุญาตถอยหลัง)
 * บันทึกสถานะพัง = ไม่หยุดการพิมพ์ (jobId=null → finish เป็น no-op)
 */
export async function beginStickerPrintJob(orderNumber: string): Promise<{ jobId: string | null; alreadyPrinted: boolean }> {
  const statuses = await fetchStickerJobStatuses([orderNumber])
  const cur = statuses[orderNumber]
  const jobId = await enqueueStickerJob(orderNumber)
  if (!jobId) return { jobId: null, alreadyPrinted: false }
  if (cur === 'printed') return { jobId, alreadyPrinted: true }
  for (const mark of stickerJobBeginMarks(cur)) await markPrintJob(jobId, mark)
  return { jobId, alreadyPrinted: false }
}

/** R185: ปิดรอบพิมพ์สติกเกอร์ — สำเร็จ = printed · ล้ม = failed (พร้อมเหตุผล) · jobId=null = ข้ามเงียบ */
export async function finishStickerPrintJob(jobId: string | null, ok: boolean, error?: string): Promise<void> {
  if (!jobId) return
  await markPrintJob(jobId, ok ? 'printed' : 'failed', error)
}

/**
 * R238: ปิดงานใบครัวที่ถูกเลื่อนไว้ (deferKitchenToSticker) หลังสติกเกอร์ Bluetooth
 * พิมพ์จบ — สำเร็จจริงจึงเลื่อน sent→printed ให้ครบวงจร · พิมพ์สติกเกอร์ล้ม =
 * เลื่อน sent→failed ด้วยเหตุ เดียวกัน (งานครัวกลับมาพิมพ์ซ้ำได้จากปุ่มเดิม)
 * jobIds ว่าง = ไม่มีงานถูกเลื่อน (no-op) · คืนจำนวนแถวที่ปิดได้จริง
 */
export async function settleDeferredKitchenJobs(jobIds: string[], ok: boolean, error?: string): Promise<number> {
  let settled = 0
  for (const id of jobIds ?? []) {
    if (!id) continue
    if (await markPrintJob(id, ok ? 'printed' : 'failed', error)) settled += 1
  }
  return settled
}

/**
 * R73 (Owner 2026-11-05: "Notice ต้องพิมพ์จากลิงก์จริงของลูกค้ามาปริ้นด้วย"):
 * ดึงข้อความแชตที่ "ลูกค้า" พิมพ์จากลิงก์จริงของตน (order_messages.sender_role='customer')
 * มารวมเป็นโน้ตสำหรับช่อง NOTICE ของสติกเกอร์ — ล้มเหลว = คืน '' (การพิมพ์เดินหน้าต่อเสมอ)
 */
export async function fetchCustomerChatNotes(orderNumber: string): Promise<string> {
  try {
    const { data, error } = await supabase
      .from('order_messages')
      .select('body, sender_role')
      .eq('order_number', orderNumber)
      .order('created_at', { ascending: true })
      .limit(200)
    if (error || !data) return ''
    return data
      .filter((m) => m.sender_role === 'customer' && String(m.body || '').trim())
      .map((m) => String(m.body).trim())
      .join(' · ')
  } catch {
    return ''
  }
}

/** เติมโน้ตแชตลูกค้าลง payload ก่อน render (ข้ามถ้ามีอยู่แล้ว) — เรียกในทุกเส้นทางพิมพ์จริง */
export async function withCustomerChatNotes(order: PrintOrderData): Promise<PrintOrderData> {
  if (order.customerMessages != null) return order
  return { ...order, customerMessages: (await fetchCustomerChatNotes(order.order_number)) || null }
}

export interface RunAutoPrintOpts {
  /**
   * R238 (Owner live 2026-12-27 — ออเดอร์เดียวออก 2 ดวง): ใบครัวกับสติกเกอร์คือ
   * กระดาษใบเดียวกัน (R27) แต่หลังขาย POS ยิงทั้ง runAutoPrint(ครัว) และรอบ
   * สติกเกอร์ Bluetooth คนละระบบ = ซ้ำ 2 ดวง/ออเดอร์. เมื่อ defer=true:
   * ใบครัวไม่ยิงกระดาษในรอบนี้ — mark เฉพาะ 'sent' (รอการพิมพ์จริงจากรอบ
   * สติกเกอร์ Bluetooth) แล้ว caller ส่งต่อเป็น 'printed' หลังสติกเกอร์สำเร็จ
   * ผ่าน settleDeferredKitchenJobs. ใช้เฉพาะจุดที่สติกเกอร์ Bluetooth จะพิมพ์
   * ต่อทันทีใน caller เดียวกัน (POS หลังขาย) — ศูนย์ออเดอร์ไม่ส่งค่านี้.
   */
  deferKitchenToSticker?: boolean
}

/** Full auto-print pass for one order: render + print every pending job of the
 *  given type. Returns per-job results — the ORDER itself is never affected by
 *  print failures (print is an async side-effect, order is the source of truth). */
export async function runAutoPrint(order: PrintOrderData, type: PrintJobType, settings: PrinterSettings, opts?: RunAutoPrintOpts): Promise<Array<{ jobId: string; status: PrintJobStatus }>> {
  if (type === 'receipt' && !settings.autoPrintReceipt) return []
  if (type === 'kitchen_ticket' && !settings.autoPrintKitchen) return []
  // R73: NOTICE ต้องมีข้อความลูกค้าจากลิงก์จริง — เติมโน้ตแชตก่อน render ทุกใบ
  order = await withCustomerChatNotes(order)
  const jobs = (await fetchPrintJobs(order.order_number)).filter(
    (j) => j.job_type === type && (j.status === 'requested' || j.status === 'failed'),
  )
  // R238: เลื่อนการพิมพ์กระดาษของใบครัวไปรอบสติกเกอร์ Bluetooth (caller ตัดสิน)
  if (type === 'kitchen_ticket' && opts?.deferKitchenToSticker) {
    const deferred: Array<{ jobId: string; status: PrintJobStatus }> = []
    for (const job of jobs) {
      if (job.status === 'failed') await markPrintJob(job.id, 'requested')
      await markPrintJob(job.id, 'sent')
      deferred.push({ jobId: job.id, status: 'sent' })
    }
    return deferred
  }
  // R27 (Owner): ใบเสร็จ + ใบสั่งครัว = สติกเกอร์ BMB 40×60 แบบฟอร์มเดียวกันทั้งคู่
  // R229: POS = เทมเพลต 2 (50×30) อัตโนมัติ (buildPosStickerHtml ภายในใช้สนามเดียวกัน)
  // R234: ค่าค้างใน print_settings ชนะช่องทางออเดอร์ (resolveStickerTemplate จุดเดียว)
  const html = resolveStickerTemplate(order, settings) === 'pos' ? await buildPosStickerHtml(order) : await buildBmbStickerHtml(order)
  const results: Array<{ jobId: string; status: PrintJobStatus }> = []
  for (const job of jobs) {
    const outcome = await printViaTransport(html, settings, type === 'receipt' ? 'receipt' : 'kitchen', `${type}-${order.order_number}`, order)
    if (outcome === 'sent') {
      await markPrintJob(job.id, 'sent')
      results.push({ jobId: job.id, status: 'sent' })
    } else {
      await markPrintJob(job.id, 'failed', 'browser print dialog failed')
      results.push({ jobId: job.id, status: 'failed' })
    }
  }
  return results
}

/**
 * POS ออเดอร์เดียว = 1 dialog เดียว (ใบเสร็จ → หน้าถัดไป → ใบสั่งครัว)
 * R23: แก้ "กด Cancel แล้วยังมีใบถัด ๆ มาเด้งตาม" — เดิมเรียก runAutoPrint 2 ครั้ง = 2 dialog ต่อเนื่อง
 */
export async function runAutoPrintPair(
  order: PrintOrderData,
  settings: PrinterSettings,
): Promise<Array<{ jobId: string; status: PrintJobStatus }>> {
  const results: Array<{ jobId: string; status: PrintJobStatus }> = []
  const wantReceipt = settings.autoPrintReceipt
  const wantKitchen = settings.autoPrintKitchen
  if (!wantReceipt && !wantKitchen) return results
  // R73: NOTICE ต้องมีข้อความลูกค้าจากลิงก์จริง — เติมโน้ตแชตก่อน render
  order = await withCustomerChatNotes(order)
  const jobs = (await fetchPrintJobs(order.order_number))
    .filter((j) => (j.job_type === 'receipt' && wantReceipt) || (j.job_type === 'kitchen_ticket' && wantKitchen))
    .filter((j) => j.status === 'requested' || j.status === 'failed')
  if (jobs.length === 0) return results
  // R27: ทั้งสองใบ = สติกเกอร์ BMB แบบเดียวกัน (Owner: ใช้สติกเกอร์รวมเดียวกันทั้งใบเสร็จและครัว)
  // R229: POS = เทมเพลต 2 อัตโนมัติ (ทั้งคู่ใบเดียวตามขนาด 50×30)
  // R234: ค่าค้างใน print_settings ชนะช่องทางออเดอร์ (จุดตัดสินเดียวกับ runAutoPrint)
  const sticker = resolveStickerTemplate(order, settings) === 'pos' ? await buildPosStickerHtml(order) : await buildBmbStickerHtml(order)
  const rHtml = wantReceipt ? sticker : ''
  const kHtml = wantKitchen ? sticker : ''
  const bodyInner = (h: string) => {
    const m = /<body[^>]*>([\s\S]*)<\/body>/i.exec(h)
    return m ? m[1] : h
  }
  const combined =
    rHtml && kHtml
      ? rHtml.replace('</body>', `<div style="page-break-after:always"></div>${bodyInner(kHtml)}</body>`)
      : rHtml || kHtml
  const outcome = await printViaTransport(combined, settings, 'receipt', 'pair-' + order.order_number, order)
  for (const job of jobs) {
    if (outcome === 'sent') {
      await markPrintJob(job.id, 'sent')
      results.push({ jobId: job.id, status: 'sent' })
    } else {
      await markPrintJob(job.id, 'failed', 'browser print dialog failed')
      results.push({ jobId: job.id, status: 'failed' })
    }
  }
  return results
}

// ---------- printer settings (business_settings key: print_settings) ----------

export async function loadPrinterSettings(): Promise<PrinterSettings> {
  const { getBusinessSettings } = await import('./bmbAdminApi_settings')
  const s = await getBusinessSettings()
  const v = (s?.print_settings ?? {}) as Partial<PrinterSettings>
  return { ...DEFAULT_PRINTER_SETTINGS, ...v }
}

export async function savePrinterSettings(settings: PrinterSettings): Promise<boolean> {
  const { setBusinessSetting } = await import('./bmbAdminApi_settings')
  return await setBusinessSetting('print_settings', settings as unknown as Record<string, unknown>)
}

// ============================================================
// R21 (Owner 2026-10-29) — ทะเบียนเครื่องพิมพ์ (แอดมินเพิ่ม/เลือกเองได้)
// ============================================================
// ทุกฟังก์ชันเป็น pure ต่อ input (ไม่ยิง network) — test ได้โดยตรง
// หมายเหตุความซื่อสัตย์: คำสั่งพิมพ์ยังเป็น window.print ผ่าน iframe เดิม
// → เบราว์เซอร์/OS เป็นคนเลือกเครื่องจริง ระบบจึง "แสดงชื่อเครื่องที่ผูกไว้"
// ใน toast เสมอ และไม่เคยอ้างว่าพิมพ์สำเร็จจนกว่าจะได้รับยืนยัน (ตรรกะเดิม)
// ============================================================

export function createPrinterDef(input: {
  label: string
  model: PrinterModel
  paperWidthMm?: number
  location?: string
}): PrinterDef {
  const model = PRINTER_MODEL_LABELS[input.model] ? input.model : 'other'
  return {
    id: `prn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: (input.label || '').trim() || PRINTER_MODEL_LABELS[model],
    model,
    paperWidthMm: Number(input.paperWidthMm) > 0 ? Number(input.paperWidthMm) : PRINTER_MODEL_DEFAULT_WIDTH[model],
    location: (input.location || '').trim() || undefined,
    active: true,
  }
}
/** เพิ่ม/แก้ไขเครื่องพิมพ์ (id เดิม = แทนที่แถวเดิม) */
export function upsertPrinter(settings: PrinterSettings, def: PrinterDef): PrinterSettings {
  const list = [...(settings.printers ?? [])]
  const idx = list.findIndex((p) => p.id === def.id)
  if (idx >= 0) list[idx] = def
  else list.push(def)
  return { ...settings, printers: list }
}

/** ลบเครื่องพิมพ์ — ถ้าเป็นค่าที่ผูกกับใบเสร็จ/คิวครัว ให้ปลดผูกด้วย (ไม่ให้ค้าง id ตาย) */
export function removePrinter(settings: PrinterSettings, printerId: string): PrinterSettings {
  return {
    ...settings,
    printers: (settings.printers ?? []).filter((p) => p.id !== printerId),
    receiptPrinterId: settings.receiptPrinterId === printerId ? null : settings.receiptPrinterId,
    kitchenPrinterId: settings.kitchenPrinterId === printerId ? null : settings.kitchenPrinterId,
  }
}

export type PrinterRole = 'receipt' | 'kitchen'

/** ผูกเครื่องพิมพ์กับบทบาท (null = ใช้ค่าเริ่มต้นของระบบ/ค่าชื่อเดิม) */
export function assignPrinter(settings: PrinterSettings, role: PrinterRole, printerId: string | null): PrinterSettings {
  return role === 'receipt'
    ? { ...settings, receiptPrinterId: printerId }
    : { ...settings, kitchenPrinterId: printerId }
}

/** หาเครื่องพิมพ์ของบทบาท — fallback: แถวเดียวที่ active (ถ้ายังไม่ได้ผูก) */
export function resolvePrinter(settings: PrinterSettings, role: PrinterRole): PrinterDef | null {
  const list = (settings.printers ?? []).filter((p) => p.active)
  const wanted = role === 'receipt' ? settings.receiptPrinterId : settings.kitchenPrinterId
  const byId = wanted ? list.find((p) => p.id === wanted) : undefined
  if (byId) return byId
  if (list.length === 1) return list[0]
  return null
}

/** ชื่อเครื่องสำหรับโชว์ใน toast/ข้อความ (ไม่เคยโม้ว่า "พิมพ์สำเร็จ") */
export function describePrinterTarget(settings: PrinterSettings, role: PrinterRole): string {
  const p = resolvePrinter(settings, role)
  if (p) return `${p.label}${p.location ? ` (${p.location})` : ''}`
  const legacy = role === 'receipt' ? settings.receiptPrinterName : settings.kitchenPrinterName
  return legacy || 'เครื่องพิมพ์ค่าเริ่มต้นของระบบ'
}

// ============================================================
// R21 — แปลงแถวออเดอร์จริง → payload ของเทมเพลต (ใช้ร่วมกัน auto/manual)
// ============================================================

/** โครงสร้างขั้นต่ำที่เทมเพลตต้องการ — รับได้ทั้งแถว orders (select '*') และแถว POS */
export interface PrintableOrder {
  order_number: string
  created_at?: string
  customer_name?: string
  customer_phone?: string
  items: Array<{
    product_name: string
    quantity: number
    unit_price: number
    customizations?: Record<string, any> | null
    special_request?: string | null
  }>
  subtotal?: number | null
  discount_amount?: number | null
  delivery_fee?: number | null
  service_fee?: number | null
  tax_amount?: number | null
  total_amount?: number | null
  payment_method?: string | null
  payment_status?: string | null
  delivery_method?: string | null
  /** R56: ที่อยู่ส่ง (แถว orders select '*' มีคอลัมน์อยู่แล้ว) */
  delivery_address?: string | null
  pickup_code?: string | null
  order_mode?: string | null
  scheduled_date?: string | null
  special_instructions?: string | null
  /** รอบจัดส่ง (จับคู่สถานะรอบบนสติกเกอร์) */
  delivery_round_id?: string | null
  /** R74: สถานะรอบจัดส่ง (morning/midday/evening) — เส้นทางพิมพ์จับคู่จาก round_key ให้แล้ว */
  delivery_shift?: StickerShiftKey | null
  /** R229: ช่องทางที่มา (orders.source_channel) — 'POS' ออกเทมเพลต 2 อัตโนมัติ */
  source_channel?: string | null
  /** R229: ที่อยู่เขียนจริงบน orders (dropoff_detail) — fallback เมื่อ delivery_address ว่าง */
  dropoff_detail?: string | null
}

/**
 * สร้าง payload ของเทมเพลตจากแถวออเดอร์ — ใช้ "ค่าที่ server เก็บไว้" เสมอ
 * และบวกจากบรรทัดสินค้าเฉพาะตอนที่ DB ไม่ได้ส่งยอด subtotal มา (ไม่เดาส่วนลด)
 */
export function buildPrintOrderData(order: PrintableOrder): PrintOrderData {
  const items = (order.items ?? []).map((it) => ({
    product_name: it.product_name,
    quantity: Number(it.quantity),
    unit_price: Number(it.unit_price || 0),
    customizations: it.customizations ?? null,
    special_request: it.special_request ?? null,
  }))
  const lineSum = items.reduce((s, it) => s + it.unit_price * it.quantity, 0)
  return {
    order_number: order.order_number,
    created_at: order.created_at,
    customer_name: order.customer_name,
    customer_phone: order.customer_phone,
    items,
    subtotal: Number(order.subtotal ?? lineSum),
    discount_amount: Number(order.discount_amount ?? 0),
    delivery_fee: Number(order.delivery_fee ?? 0),
    service_fee: Number(order.service_fee ?? 0),
    tax_amount: Number(order.tax_amount ?? 0),
    total_amount: Number(order.total_amount ?? lineSum),
    payment_method: order.payment_method ?? undefined,
    payment_status: order.payment_status ?? undefined,
    delivery_method: order.delivery_method ?? undefined,
    // R229: orders จริงไม่มีคอลัมน์ delivery_address (canonical = dropoff_detail — ดู hydrateOrderItems)
    delivery_address: (order.delivery_address ?? '').trim() || (order.dropoff_detail ?? '').trim(),
    pickup_code: order.pickup_code ?? null,
    order_mode: order.order_mode ?? undefined,
    scheduled_date: order.scheduled_date ?? null,
    special_instructions: order.special_instructions ?? null,
    delivery_round_id: order.delivery_round_id ?? null,
    delivery_shift: order.delivery_shift ?? null,
    source_channel: order.source_channel ?? null,
  }
}

/**
 * พิมพ์งานเดียวแบบ manual (แอดมินกด "เลือกพิมพ์") — ใช้เทมเพลตเดิมของระบบ:
 *   1) ผูกงานกับ print_jobs (enqueue แบบ idempotent — job เดิมไม่ถูกสร้างซ้ำ)
 *   2) render HTML แล้วส่งเข้า frame พิมพ์ (คำสั่งเบราว์เซอร์/OS เดิม)
 *   3) อัปเดตสถานะเป็น sent | failed ตามผลจริง — ห้ามโม้ว่า "พิมพ์สำเร็จ"
 *
 * R23: ไม่ confirm ซ้ำถ้ามี print dialog เปิดอยู่ (กัน Cancel แล้วยังมี confirm ซ้ำ)
 */
export async function printOrderTicket(
  order: PrintableOrder,
  type: PrintJobType,
  settings: PrinterSettings,
): Promise<'sent' | 'failed'> {
  const printer = resolvePrinter(settings, type === 'receipt' ? 'receipt' : 'kitchen')
  let jobId: string | null = null
  try {
    const { data, error } = await supabase.rpc('enqueue_print_job', {
      p_order_number: order.order_number,
      p_job_type: type,
      p_printer_id: printer?.id ?? null,
    })
    if (!error) jobId = ((data as { id?: string } | null)?.id ?? null)
  } catch (e) {
    console.warn('[printOrderTicket] enqueue failed (printing continues):', e)
  }

  const payload = await withCustomerChatNotes(buildPrintOrderData(order))
  // R27 (Owner): ใบเสร็จ + ใบสั่งครัว = สติกเกอร์ BMB 40×60 ใบเดียวกัน (แบบฟอร์มเดียวทั้งสองบทบาท)
  // R229: POS (source_channel ในแถว orders) = เทมเพลต 2 อัตโนมัติ
  // R234: ค่าค้างใน print_settings ชนะช่องทางออเดอร์ (พิมพ์เองที่ศูนย์ออเดอร์ก็เคารพค่าเดียวกัน)
  const html = resolveStickerTemplate(payload, settings) === 'pos' ? await buildPosStickerHtml(payload) : await buildBmbStickerHtml(payload)
  const outcome = await printViaTransport(html, settings, type === 'receipt' ? 'receipt' : 'kitchen', `sticker-${order.order_number}`, payload)

  if (jobId) {
    if (outcome === 'sent') await markPrintJob(jobId, 'sent')
    else await markPrintJob(jobId, 'failed', 'browser print dialog failed')
  }
  return outcome
}
