// ============================================
// Bite Me Baby — R56: แปลงออเดอร์ → ช่องแบบฟอร์มสติกเกอร์ 40×60
// R66 (Owner 2026-11-04): ORDER LIST เว้นว่างในฟอร์ม 3 บรรทัด · เนื้อหาต่อเนื่องจนล้นแถว
// R184 (Owner 2026-12-09): "รายละเอียดตั้งเยอะมีบรรทัดทำไมไม่ใช้ทั้งหมด ตัดข้อความทิ้งทำไม
//   ต้องมีทุกรายการรวมถึงแอดออน" — เลิกจำกัด 4 บรรทัด/8 รายการ/ตัด '…' : wrap เต็มทุกตัวอักษร
//   ใช้ทุกบรรทัดที่ต้องใช้ (PNG ขยายแถว+หน้าให้เท่าที่จำเป็น · HTML แถวตามเนื้อหา)
// ============================================
// แบบฟอร์มใหม่ตามที่ Owner วาดในแอป Nimbot (Templates-BmB · TT40*60-125transparent):
//   BITE ME BABY · " More Than Dellicious " · เส้นคั่น
//   Date : …  TIME : … · ○ Pre-Order ○ Same Day · ○ ทานที่ร้าน ○ สั่งกลับบ้าน ○ รับที่ร้าน
//   ORDER ID : … · ORDER LIST : … (ต่อ ": …" ได้ 3 บรรทัดใต้ป้าย — R66) · NOTICE : …
//   [ DELIVERY / CUSTOMER ] · Attn : ชื่อ (โทร) · Add : ที่อยู่
//   [ TOTAL NET ] : … THB · [PAID] : ○ B/T ○ QR PROMPTPAY ○ COD
//   QR + SCAN FOR MORE + Thank You for love !
//
// กติกา Owner (2026-11-02): "รายละเอียดพิมใส่ด้านหลังเครื่องหมาย : แทนในตัวอย่าง"
//   ⇒ ป้ายซ้ายคงตาย · ค่าจริงจากออเดอร์อยู่หลัง ":" เสมอ
//   ⇒ วงกลม = "เอาไว้ติ๊กประเภทของออเดอร์ 5 แบบ" (ไม่ใช่ ถูก/ผิด):
//      Pre-Order · Same Day · ทานที่ร้าน · สั่งกลับบ้าน · รับที่ร้าน → อันที่ตรง = ● ที่เหลือ = ○
//   ⇒ "POS เวลารอบส่งไม่มีนะ ใช้เป็นดีฟอลต์เวลาปัจจุบันลงเวลาพิมพ์ใบเสร็จ"
//      ⇒ Date/TIME = เวลา ณ ตอนพิมพ์ (default = now · ไม่อ่าน created_at/scheduled_date)
//   ⇒ "การจ่ายเงิน BT / QR Promptpay / COD ต้องใส่ข้อมูลให้ครบทุกอัน ... ลิงก์จากรายละเอียดจริงของลูกค้า"
//      ⇒ แสดงครบทั้ง 3 ช่องเสมอ + ติ๊ก ● จาก payment_method จริง (ทุกค่าใน DB มีช่องของตัวเอง)
//
// กติกา Owner (2026-11-04 — R66):
//   ⇒ "ORDER LIST เว้นว่างในฟอร์มเทมเพลตเพิ่มเป็น 3 บรรทัด ถ้ามีหลายรายการให้เอไอพิมต่อยาว
//      จนล้นต่อบรรทัด ไม่ต้องพิม 1 รายการ 1 บรรทัด" = block คงที่ 4 แถว (ป้าย + เว้นว่าง 3)
//      เนื้อหา pack ต่อเนื่อง (ของเดิม pack แบบ flow อยู่แล้ว — เพิ่ม maxLines 3→4 + จองแถวว่างคงที่)
//
// โมดูลนี้ = จุดเดียวที่ "แปลง" → HTML (printService) และ PNG (stickerPng)
//   ใช้ชุดค่าเดียวกัน ⇒ สองทางพิมพ์ตรงกันเสมอ (มี test บังคับ)
// pure = ไม่แตะ network · ชนิด PrintOrderData ชนิดอย่างเดียว (ไม่ import runtime)
// ============================================
import type { PrintOrderData } from './printService'

/** ป้ายชนิดบริการ 3 หมวด — ต้องตรงกับ POS_SERVICE_META (test จับ drift) */
export const STICKER_SERVICE_LABELS = {
  dine_in: 'ทานที่ร้าน',
  takeaway: 'สั่งกลับบ้าน',
  pickup: 'รับที่ร้าน',
} as const
export type StickerServiceKey = keyof typeof STICKER_SERVICE_LABELS
export const STICKER_SERVICE_KEYS: readonly StickerServiceKey[] = ['dine_in', 'takeaway', 'pickup']

/** ช่อง [PAID] 3 ตัวเลือกตามแบบ Owner: ○ B/T  ○ QR PROMPTPAY  ○ COD — แสดงครบทุกใบเสมอ */
export const STICKER_PAID_OPTIONS = [
  { key: 'bank_transfer', label: 'B/T' },
  { key: 'promptpay_qr', label: 'QR PROMPTPAY' },
  { key: 'cash_on_delivery', label: 'COD' },
] as const
export type StickerPaidKey = (typeof STICKER_PAID_OPTIONS)[number]['key']

/** ช่องสถานะรอบจัดส่ง 3 รอบ — ติ๊ก ● อันที่ตรงกับ delivery_round จริงของออเดอร์ (แบบ Owner) */
export const STICKER_SHIFT_LABELS = {
  morning: 'รอบเช้า',
  midday: 'รอบกลางวัน',
  evening: 'รอบเย็น',
} as const
export type StickerShiftKey = keyof typeof STICKER_SHIFT_LABELS
export const STICKER_SHIFT_KEYS: readonly StickerShiftKey[] = ['morning', 'midday', 'evening']

/**
 * payment_method จริง (enum DB: promptpay_qr | credit_card | cash_on_delivery · TS type มี bank_transfer)
 * → ช่องในแบบฟอร์ม · Owner: "ต้องใส่ข้อมูลให้ครบทุกอัน" ⇒ ทุกค่าต้องมีช่อง = ใบเสร็จติ๊กครบเสมอ
 *  credit_card → B/T (ช่องเดียวที่เหลือของแบบ · ถ้า Owner อยากให้ไปช่องอื่น = แก้บรรทัดนี้ที่เดียว)
 */
const PAID_METHOD_TO_OPTION: Record<string, StickerPaidKey> = {
  bank_transfer: 'bank_transfer',
  credit_card: 'bank_transfer',
  promptpay_qr: 'promptpay_qr',
  cash_on_delivery: 'cash_on_delivery',
  cod: 'cash_on_delivery',
}

/**
 * R66 (Owner): "ORDER LIST เว้นว่างในฟอร์มเทมเพลตเพิ่มเป็น 3 บรรทัด"
 * ⇒ อย่างน้อย block 4 แถว = ป้าย 1 (มีค่าบรรทัดแรก) + เว้นว่าง/ค่า ต่ออีก 3 แถว (จองที่ขั้นต่ำ)
 * R184 (Owner 2026-12-09): เนื้อหาเกิน 4 แถว = ใช้แถวเพิ่มตามจริง ห้ามตัดข้อความ/รายการ
 * R186 (Owner 2026-12-10): "ใช้พื้นที่ให้เต็มบรรทัดที่สุด" — 24→28 อักขระ/แถว (เท่ากับ NOTICE
 *   ในคอลัมน์+ฟอนต์เดียวกัน) · เนื้อหาเกินศักยภาพ 1 ดวง = แบ่งดวงถัดไป (stickerPng จัดการ)
 * R188 (Owner 2026-12-10): นับความกว้างตาม "ตัวอักษรที่เห็นจริง" (grapheme cluster) ไม่ใช่ code unit
 *   — สระบน/ล่าง/วรรณยุกต์ไทยกินพื้นที่ ~0 แต่เดิมนับเต็ม 1 ทำให้บรรทัดจบที่ ~⅔ คอลัมน์เสมอ
 *   ปกติ 30 คลัสเตอร์ (ฟอนต์ 19px) · บีบ 36 (17px) · บีบสุด 40 (15px + NOTICE แถวเดียว)
 * เนื้อหาไหลต่อเนื่อง (" · " คั่น) — ไม่ใช่ 1 รายการ 1 บรรทัด
 */
export const ORDER_LIST_PER_LINE = 30
/** R187: โหมดบีบลงดวงเดียว — กว้างขึ้น 32 อักขระ/แถว (คู่กับฟอนต์ 17px/ช่องไฟ 26px ฝั่ง stickerPng) */
export const ORDER_LIST_PER_LINE_COMPACT = 36
/** R188: ขั้นบีบสุดก่อนแบ่งดวง — 40 คลัสเตอร์/แถว (ฟอนต์ 15px/ช่องไฟ 22px + NOTICE เหลือ 1 แถว) */
export const ORDER_LIST_PER_LINE_SQUEEZE = 40
/**
 * R189 (Owner 2026-12-10): แถวต่อของ ORDER LIST เริ่มค่าติด ':' (x≈52px ไม่ใช่คอลัมน์ 186px)
 * ⇒ แถวต่อกว้างกว่าแถวแรกมาก (404px vs 270px): ปกติ 44 · บีบ 52 · บีบสุด 60 คลัสเตอร์/แถว
 * (แถวแรกยังอยู่หลังป้าย "ORDER LIST :" ที่ x=186 จึงแคบกว่า — pack รับความกว้างแยกแถวแรก)
 */
export const ORDER_LIST_PER_LINE_CONT = 44
export const ORDER_LIST_PER_LINE_COMPACT_CONT = 52
export const ORDER_LIST_PER_LINE_SQUEEZE_CONT = 60
/**
 * R190 (Owner 2026-12-10): ชั้นกลาง 18px ระหว่างปกติกับบีบ — "ฟอนต์ใหญ่สุดเท่าที่ลงดวงเดียวได้"
 * เดิมบันไดหยาบ (19→17→15) ทำให้ออเดอร์ที่ชั้นปกติไม่พอร่วงไปตัวเล็กสุดทันที · แถวแรก 33 / แถวต่อ 48 คลัสเตอร์
 */
export const ORDER_LIST_PER_LINE_MID18 = 33
export const ORDER_LIST_PER_LINE_MID18_CONT = 48
/** R74 (Owner): NOTICE พิมพ์ได้ 2 บรรทัด (ยาวเกินตัด) — ค่า per-line ~28 อักขระ */
export const NOTICE_PER_LINE = 28
const NOTICE_MAX_LINES = 2

export interface StickerFormFields {
  date: string
  time: string
  modePreOrder: boolean
  modeSameDay: boolean
  /** หมวดบริการที่ต้องติ๊ก ● — null = ไม่มีข้อมูล (ไม่ติ๊กวงกลมไหน) */
  service: StickerServiceKey | null
  orderId: string
  /** ค่าช่อง ORDER LIST — 1..N บรรทัดตามเนื้อหาจริง (R184: ไม่จำกัด/ไม่ตัด) · แถวแรกหลัง "ORDER LIST :" ที่เหลือหลัง ":" */
  orderListLines: string[]
  /** R187: segments ดิบ (strip emoji แล้ว) ก่อน pack — ตัววาดเลือกแพ็กใหม่ที่ความกว้างโหมดบีบ (32) ได้เอง */
  orderListSegs: string[]
  notice: string
  /** R74: ค่าช่อง NOTICE แบ่งเป็น 1..2 บรรทัด (ยาวเกินตัดด้วย '…') — HTML/PNG ใช้ชุดเดียวกัน */
  noticeLines: string[]
  /** "ชื่อลูกค้า (0812345678)" */
  attn: string
  add: string
  /** ยอดสุทธิ 2 ตำแหน่ง (1,234.50) */
  totalNet: string
  /** วิธีชำระที่ตรงกับ 1 ใน 3 ช่อง — null = ไม่อยู่ในช่องแบบ (เช่น credit_card) */
  paid: StickerPaidKey | null
  /** รอบจัดส่งที่ตรงกับ 1 ใน 3 ช่อง — null = ไม่มี/ไม่รู้จักรอบ (ไม่ติ๊กวงกลมไหน) */
  shift: StickerShiftKey | null
}
/**
 * Date/TIME บนใบ = "เวลาปัจจุบัน ณ ตอนพิมพ์ใบเสร็จ" (Owner: "POS เวลารอบส่งไม่มีนะ ใช้เป็นดีฟอลต์
 * เวลาปัจจุบันลงเวลาพิมพ์ใบเสร็จ") ⇒ ไม่อ่าน created_at/scheduled_date · default = now
 * @param at เวลาพิมพ์ — test ใส่เองได้ (ค่าคงที่) · production ไม่ใส่ = เวลาจริงตอนพิมพ์
 */
function dateParts(at: Date | number): { date: string; time: string } {
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return { date: '-', time: '-' }
  return {
    date: d.toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok' }),
    time: d.toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' }),
  }
}

/** R186 (Owner 2026-12-10): เครื่องพิมพ์วาด emoji ไม่ได้ (Tahoma ไม่มี glyph → กล่องดำบนใบ)
 *  ตัด emoji/สัญลักษณ์ภาพออกจากข้อความทุกช่องตอนพิมพ์ (ชื่อเมนู/แอดออน/NOTICE/ลูกค้า/ที่อยู่)
 *  ตัวหนังสือล้วนยังอ่านรู้เรื่อง — ตัด keycap/variation selector/ZWJ/ธง/โทนผิวที่เหลือค้างด้วย */
// eslint-disable-next-line no-misleading-character-class -- ตั้งใจจับ emoji+ตัวประกอบ (keycap/ZWJ/โทนผิว) ให้หลุดครบ
const PRINT_EMOJI_RE = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\u20E3]/gu
export function stripEmojiForPrint(text: string): string {
  return String(text ?? '').replace(PRINT_EMOJI_RE, '').replace(/ {2,}/g, ' ').trim()
}

/** R184: แยกข้อความไทยเป็น grapheme cluster — ห้ามตัดพยัญชนะออกจากสระ/วรรณยุกต์ที่รวมอยู่ (Segmenter ไม่พร้อม = Array.from) */
function graphemeClusters(text: string): string[] {
  const SegCtor = (
    Intl as unknown as {
      Segmenter?: new (
        locale?: string,
        opts?: { granularity?: string },
      ) => { segment(t: string): Iterable<{ segment: string }> }
    }
  ).Segmenter
  if (typeof SegCtor === 'function') {
    try {
      const seg = new SegCtor('th', { granularity: 'grapheme' })
      return Array.from(seg.segment(text), (s) => s.segment)
    } catch {
      // ตกไปใช้ Array.from ด้านล่าง — การพิมพ์ต้องเดินหน้าต่อเสมอ
    }
  }
  return Array.from(text)
}

/**
 * R184 (Owner 2026-12-09): pack ทุก segment เป็นบรรทัด ≤ perLine อักขระ — ใช้ทุกบรรทัดที่ต้องใช้
 * ห้ามตัดข้อความทิ้ง/ห้ามจำกัดจำนวนบรรทัด (เดิม: สูงสุด 4 บรรทัด + ตัด '…' + segment ยาวเกิน
 * ไม่ถูก wrap เลยจนล้นขอบกระดาษ)
 * R187 (Owner 2026-12-10): "ใช้พื้นที่ให้เต็มบรรทัดที่สุด" — เปลี่ยนเป็น stream เต็มบรรทัด:
 * ต่อข้อความทั้งหมดเป็นสายเดียวแล้วตัดทุก perLine อักขระ · เลือกจุดตัดที่ตัวคั่น " · "/"ช่องว่าง"
 * ใกล้ขอบแถวสุด (ภายใน 8 อักขระสุดท้าย) ก่อน ไม่งั้นตัดตรงตามความกว้าง (grapheme ไม่ฉีกพยัญชนะ)
 * ครบทุกตัวอักษร (เฉพาะตัวคั่นช่องว่างที่ตกขอบบรรทัดถูกข้าม) — เลิกบรรทัดสั้นกุดเพราะรายการถัดไปยัดไม่พอ
 * R188: วัดความกว้างเป็นจำนวน grapheme cluster (ตัวอักษรที่เห็นจริง) — ไทยสระ/วรรณยุกต์ไม่กินที่
 */
export function packStickerLines(
  segs: string[],
  perLine = ORDER_LIST_PER_LINE_CONT,
  firstPerLine = ORDER_LIST_PER_LINE,
): string[] {
  const contWidth = Math.max(1, perLine)
  const parts = (segs || []).map((s) => String(s ?? '').trim()).filter(Boolean)
  if (!parts.length) return ['-']
  const clusters = graphemeClusters(parts.join(' · '))
  const lines: string[] = []
  let start = 0
  // R189: แถวแรกแคบกว่าแถวต่อ (แถวแรกอยู่หลังป้าย ORDER LIST : ส่วนแถวต่อติด ':' ที่ขอบซ้าย)
  let width = Math.max(1, firstPerLine)
  while (start < clusters.length) {
    // ข้ามตัวคั่นขึ้นต้นบรรทัดใหม่ (ช่องว่าง/· ที่เหลือจากรอยต่อ) — ไม่ใช่เนื้อหา
    while (start < clusters.length && (clusters[start] === ' ' || clusters[start] === '·')) start++
    if (start >= clusters.length) break
    // หาปลายบรรทัดที่ยาวสุด ≤ width คลัสเตอร์ (R188: นับ grapheme ไม่ใช่ code unit —
    // สระบน/ล่าง/วรรณยุกต์ของไทยรวมอยู่ในคลัสเตอร์เดียวกับพยัญชนะและกินที่ ~0)
    let end = start
    while (end < clusters.length && end - start < width) end++
    if (end === start) end = start + 1 // กันลูปไม่จบเมื่อ width < 1 (width ถูก clamp ≥1 แล้ว)
    if (end < clusters.length) {
      // เลือกจุดตัดที่ตัวคั่นใกล้ขอบแถวสุด: ตัวคั่นสุดท้ายที่ทำให้ส่วนหัวอยู่ในช่วง [width-8, width] คลัสเตอร์
      let br = -1
      for (let k = end - 1; k > start; k--) {
        if ((clusters[k] === ' ' || clusters[k] === '·') && k - start >= width - 8 && k - start > 0) { br = k; break }
      }
      if (br > start) {
        const done = clusters.slice(start, br).join('').trimEnd()
        if (done) lines.push(done)
        start = br
        width = contWidth // R189: บรรทัดถัดไปเป็นแถวต่อ — ใช้ความกว้างเต็ม
        continue
      }
    }
    const done = clusters.slice(start, end).join('').trimEnd()
    if (done) lines.push(done)
    start = end
    width = contWidth
  }
  return lines.length ? lines : ['-']
}

/**
 * R74 (Owner): แบ่งข้อความ NOTICE เป็น 1..maxLines บรรทัด (ยาวเกินตัดด้วย '…')
 * เป็น pure helper แชร์ระหว่าง HTML (printService) และ PNG (stickerPng) ⇒ สองทางตรงกัน
 */
export function splitNoticeLines(
  text: string,
  perLine = NOTICE_PER_LINE,
  maxLines = NOTICE_MAX_LINES,
): string[] {
  const t = String(text ?? '').trim()
  if (!t || t === '-') return ['-']
  const lines: string[] = []
  let rest = t
  while (rest.length > 0 && lines.length < maxLines) {
    if (rest.length <= perLine) { lines.push(rest); rest = ''; break }
    lines.push(rest.slice(0, perLine))
    rest = rest.slice(perLine)
  }
  if (rest.length > 0 && lines.length) lines[lines.length - 1] += ' …'
  return lines.length ? lines : ['-']
}

/**
 * หมวดบริการของออเดอร์ → ตำแหน่งที่ต้องติ๊ก ●
 *  1) หัว special_instructions ขึ้นต้นด้วยป้าย POS (POS แนบเอง เช่น "ทานที่ร้าน โต๊ะ 3")
 *  2) delivery_method = 'pickup' → รับที่ร้าน
 *  3) ช่องทางส่งอื่น (self_delivery/grab_rider/…) = อาหารออกจากหน้าร้าน → สั่งกลับบ้าน
 *  4) ไม่มีข้อมูล → null (ไม่ติ๊ก)
 */
export function detectStickerService(o: PrintOrderData): StickerServiceKey | null {
  const head = (o.special_instructions || '').trim()
  if (head) {
    for (const k of STICKER_SERVICE_KEYS) {
      if (head.startsWith(STICKER_SERVICE_LABELS[k])) return k
    }
  }
  const dm = (o.delivery_method || '').trim()
  if (!dm) return null
  if (dm === 'pickup') return 'pickup'
  return 'takeaway'
}

/** วิธีชำระจริงของออเดอร์ → ช่อง [PAID] (ทุกค่า DB มีช่อง = ใบเสร็จติ๊กครบเสมอ) */
export function detectStickerPaid(o: PrintOrderData): StickerPaidKey | null {
  const m = (o.payment_method || '').trim().toLowerCase()
  return PAID_METHOD_TO_OPTION[m] ?? null
}

/**
 * รอบจัดส่งจริงของออเดอร์ → ช่องสถานะรอบ (รอบเช้า/กลางวัน/เย็น)
 * อ่านจาก `delivery_shift` ที่เส้นทางพิมพ์จับคู่จาก delivery_rounds.round_key ให้แล้ว
 * (pure — ไม่ยิง network) · ค่าที่ไม่รู้จัก/ไม่มีรอบ = null (ไม่ติ๊กวงกลมไหน)
 */
export function detectStickerShift(o: PrintOrderData): StickerShiftKey | null {
  const s = String(o.delivery_shift || '').trim().toLowerCase() as StickerShiftKey
  return STICKER_SHIFT_KEYS.includes(s) ? s : null
}

/**
 * R73 (Owner 2026-11-05: "Notice ต้องพิมพ์จากลิงก์จริงของลูกค้ามาปริ้นด้วย — ตอนนี้ไม่ปริ้น notice"):
 * ช่อง NOTICE ต้องรวม "ข้อความลูกค้า" ทุกแหล่งจากข้อมูลจริงของออเดอร์ —
 *   ① orders.special_instructions (ช้อนส้อม/ป้าย POS/ยืนยันพิเศษ — ช่องเดิมของระบบ)
 *   ② ข้อความแชตที่ลูกค้าพิมพ์จากลิงก์จริง (order_messages.sender_role='customer' → customerMessages
 *      ที่เส้นทางพิมพ์เติมให้ก่อน render · ดู withCustomerChatNotes ใน printService)
 *   ③ หมายเหตุรายเมนูจากกล่องโต้ตอบใส่ตะกร้า (special_request / customizations.notice —
 *      เดิมโชว์เฉพาะในช่อง ORDER LIST "()" = NOTICE ว่างเสมอสำหรับออเดอร์ลูกค้า)
 * ข้อความซ้ำ = แสดงครั้งเดียว · ว่างทุกแหล่ง = '-'
 * จุดเดียวกับ HTML (printService) และ PNG (stickerPng) — สองทางพิมพ์ตรงกันเสมอ
 */
export function collectOrderNotices(o: PrintOrderData): string {
  const parts: string[] = []
  const push = (v: unknown) => {
    // R186: ตัด emoji ก่อนพิมพ์ (เครื่องพิมพ์วาดไม่ได้) — dedupe บนข้อความที่ตัดแล้ว
    const t = typeof v === 'string' ? stripEmojiForPrint(v) : ''
    if (t && !parts.includes(t)) parts.push(t)
  }
  push(o.special_instructions)
  for (const seg of String(o.customerMessages || '').split(' · ')) push(seg)
  for (const it of o.items || []) {
    push(it.special_request)
    push((it.customizations ?? {})['notice'])
  }
  return parts.join(' · ') || '-'
}

/**
 * R151: สรุปแอดออน/ตัวเลือกที่เลือกในแต่ละรายการ (จาก snapshot order_items.customizations.addOns)
 * อยู่ในรูป `[ชื่อกลุ่ม ตัวเลือก/ตัวเลือก (โน้ต)]` — R184: ข้อความยาวถูก wrap ต่อเนื่องโดย
 * (packStickerLines) ไม่ตัดทิ้ง · ไม่มี addOns = '' (ไม่กระทบบรรทัดเดิม)
 */
export function addonSummaryForPrint(customizations?: Record<string, any> | null): string {
  const raw = customizations && typeof customizations === 'object'
    ? (customizations as Record<string, unknown>).addOns
    : null
  if (!Array.isArray(raw) || raw.length === 0) return ''
  const parts: string[] = []
  for (const a of raw) {
    if (!a || typeof a !== 'object') continue
    const rec = a as Record<string, unknown>
    const name = String(rec.addonName ?? rec.addonId ?? '').trim()
    const sels = Array.isArray(rec.selections) ? rec.selections.map(String).map((s) => s.trim()).filter(Boolean) : []
    const note = typeof rec.note === 'string' ? rec.note.trim() : ''
    const seg = [name, sels.join('/'), note ? `(${note})` : ''].filter(Boolean).join(' ')
    if (seg) parts.push(seg)
  }
  return parts.length ? ` [${parts.join(' · ')}]` : ''
}

/**
 * @param at เวลาพิมพ์ (default = เวลาปัจจุบัน) — Date/TIME บนใบ = เวลาตอนพิมพ์ตามกติกา Owner
 *          (POS ไม่มีเวลาเวลารอบส่ง → ไม่อ่าน created_at/scheduled_date)
 */
export function stickerFormFields(o: PrintOrderData, at: Date | number = Date.now()): StickerFormFields {
  const { date, time } = dateParts(at)
  const mode = (o.order_mode || '').trim().toUpperCase()
  // R151: ORDER LIST = ชื่อ + จำนวน + แอดออน/อัพเซล (แอดมินตั้งเองใน products.addons) + special_request
  // R184 (Owner 2026-12-09): ทุกรายการ + ทุกแอดออน ห้ามตัด — เดิมจำกัด 8 รายการแรก + ตัด '…'
  // R186: ตัด emoji ทั้ง segment ก่อน pack (ชื่อเมนูในระบบมี emoji → กล่องดำบนกระดาษ)
  const segs = (o.items ?? []).map(
    (it) => stripEmojiForPrint(`${it.product_name} x${Number(it.quantity)}${addonSummaryForPrint(it.customizations)}${it.special_request ? ' (' + it.special_request + ')' : ''}`),
  )
  const name = (o.customer_name || '').trim()
  const phone = (o.customer_phone || '').trim()
  const total = Number(o.total_amount ?? 0)
  // R73: ช่อง NOTICE = ข้อความลูกค้าทุกแหล่งจากลิงก์จริง (ไม่ใช่แค่ special_instructions —
  // เดิมออเดอร์ลูกค้า NOTICE ว่างเสมอเพราะโน้ตรายเมนู/แชตไม่เคยไหลเข้าช่องนี้)
  const notice = collectOrderNotices(o)
  return {
    date,
    time,
    modePreOrder: mode === 'PRE_ORDER',
    modeSameDay: mode === 'SAME_DAY',
    service: detectStickerService(o),
    orderId: o.order_number || '-',
    orderListLines: packStickerLines(segs),
    orderListSegs: segs,
    notice,
    // R74: NOTICE แบ่ง 2 บรรทัด (ยาวเกินตัด) — ใช้ชุดเดียวกันทั้ง HTML/PNG
    noticeLines: splitNoticeLines(notice),
    attn: stripEmojiForPrint(name || phone ? `${name || '-'}${phone ? ` (${phone})` : ''}` : '-'),
    add: stripEmojiForPrint((o.delivery_address || '').trim() || '-'),
    totalNet: Number.isFinite(total)
      ? total.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : '0.00',
    paid: detectStickerPaid(o),
    shift: detectStickerShift(o),
  }
}