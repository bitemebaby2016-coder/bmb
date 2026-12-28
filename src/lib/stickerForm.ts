// ============================================
// Bite Me Baby — R56: แปลงออเดอร์ → ช่องแบบฟอร์มสติกเกอร์ 40×60
// R66 (Owner 2026-11-04): ORDER LIST เว้นว่างในฟอร์ม 3 บรรทัด · เนื้อหาต่อเนื่องจนล้นแถว
// R184 (Owner 2026-12-09): "รายละเอียดตั้งเยอะมีบรรทัดทำไมไม่ใช้ทั้งหมด ตัดข้อความทิ้งทำไม
//   ต้องมีทุกรายการรวมถึงแอดออน" — เลิกจำกัด 4 บรรทัด/8 รายการ/ตัด '…' : wrap เต็มทุกตัวอักษร
//   ใช้ทุกบรรทัดที่ต้องใช้ (PNG ขยายแถว+หน้าให้เท่าที่จำเป็น · HTML แถวตามเนื้อหา)
// R193: ORDER LIST ตัดบรรทัดแบบ "วัดความกว้างจริง" (packStickerLinesPx + TextMeasurer)
//   แทนการนับคลัสเตอร์ตายตัว (ORDER_LIST_PER_LINE*) — planner ใน stickerPng.ts เลือกสเกลใหญ่สุดที่ลงดวงได้
// ============================================
// แบบฟอร์มใหม่ตามที่ Owner วาดในแอป Nimbot (Templates-BmB · TT40*60-125transparent):
//   BITE ME BABY · " More Than Dellicious " · เส้นคั่น
//   Date : …  TIME : … · ○ Pre-Order ○ Same Day · ○ ทานที่ร้าน ○ สั่งกลับบ้าน ○ รับที่ร้าน
//   ORDER ID : … · ORDER LIST : … (ต่อ ": …" ได้ 3 บรรทัดใต้ป้าย — R66) · NOTICE : …
//   [ DELIVERY / CUSTOMER ] · Attn : ชื่อ (โทร) · Add : ที่อยู่
//   [ DELIVERY FEE ] : … (R229 เหนือ TOTAL NET) · [ TOTAL NET ] : … THB · [PAID] : ○ B/T ○ PROMPT PAY ○ CASH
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
  // R229 (Owner): "สั่งกลับบ้าน" → "ส่งที่บ้าน" (ผูกศูนย์ขนส่งจริง) — key เดิม takeaway คงไว้
  takeaway: 'ส่งที่บ้าน',
  pickup: 'รับที่ร้าน',
} as const
/** R229: ป้ายเก่าบนออเดอร์ POS เดิม (ก่อนเปลี่ยนชื่อ) — ยังต้องติ๊กถูกตอนพิมพ์ซ้ำ */
export const STICKER_SERVICE_LEGACY_LABELS: Partial<Record<StickerServiceKey, string>> = {
  takeaway: 'สั่งกลับบ้าน',
}
export type StickerServiceKey = keyof typeof STICKER_SERVICE_LABELS
export const STICKER_SERVICE_KEYS: readonly StickerServiceKey[] = ['dine_in', 'takeaway', 'pickup']

/** ช่อง [PAID] 3 ตัวเลือกตามแบบ Owner (R229 ปรับป้าย): ○ B/T  ○ PROMPT PAY  ○ CASH — แสดงครบทุกใบเสมอ
 *  (เดิม "QR PROMPTPAY" → "PROMPT PAY" · "COD" → "CASH" — คีย์ภายในคงเดิมกันออเดอร์เก่าพัง) */
export const STICKER_PAID_OPTIONS = [
  { key: 'bank_transfer', label: 'B/T' },
  { key: 'promptpay_qr', label: 'PROMPT PAY' },
  { key: 'cash_on_delivery', label: 'CASH' },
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
 *  R229: ป้ายช่องเงินสด = CASH (คีย์ cash_on_delivery เดิม · ค่า 'cash' ที่อาจมาก็ติ๊กช่องเดียวกัน)
 */
const PAID_METHOD_TO_OPTION: Record<string, StickerPaidKey> = {
  bank_transfer: 'bank_transfer',
  credit_card: 'bank_transfer',
  promptpay_qr: 'promptpay_qr',
  cash_on_delivery: 'cash_on_delivery',
  cod: 'cash_on_delivery',
  // R229: ป้ายใหม่บนใบ = CASH (ค่า DB เดิม cash_on_delivery ติ๊กช่อง CASH — ดู STICKER_PAID_OPTIONS)
  cash: 'cash_on_delivery',
}

/**
 * R229 (Owner): บรรทัด [ DELIVERY FEE ] เหนือ [ TOTAL NET ]
 * - delivery_fee > 0 → ตัวเลขจริง 2 ตำแหน่ง + " THB"
 * - delivery_fee = 0 + เป็นออเดอร์ส่งบ้าน (ไม่ใช่รับที่ร้าน) → "FREE" (เข้าโปรส่งฟรี/waiver —
 *   ใบไม่มีค่าส่งตั้งแต่ต้นเฉพาะเมื่อโปรตัดเป็น 0; รับที่ร้านเป็น 0 โดยโครงสร้าง ไม่ใช่โปร)
 * - delivery_fee = 0 + รับที่ร้าน/ไม่มีข้อมูลช่องทาง → "0.00 THB" ตามจริง
 * pure — ทั้ง PNG และ HTML อ่านชุดเดียวกันจาก stickerFormFields
 */
export function formatStickerDeliveryFee(o: PrintOrderData): { text: string; freePromo: boolean } {
  const fee = Number(o.delivery_fee ?? 0)
  const hasFee = Number.isFinite(fee) && fee > 0
  if (hasFee) {
    return { text: `${fee.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} THB`, freePromo: false }
  }
  const service = detectStickerService(o)
  const dm = (o.delivery_method || '').trim()
  const isHomeDelivery = service === 'takeaway' || (dm !== '' && dm !== 'pickup')
  if (isHomeDelivery) return { text: 'FREE', freePromo: true }
  return { text: '0.00 THB', freePromo: false }
}

/**
 * R193: ตัววัดความกว้างข้อความ (px) — planner/wrap รับอันนี้เสมอ ห้ามผูก canvas ใน pure layer
 * (เทส inject stub ได้ · เว็บจริงใช้ canvas measurer จาก stickerPng.createCanvasTextMeasurer
 *  หรือ defaultTextMeasurer ด้านล่างเมื่อไม่มี canvas)
 */
export type TextMeasurer = (text: string, sizePx: number) => number

const COMBINING_ONLY_CLUSTER = /^[\p{Mn}\p{Me}]+$/u
/** R193: estimator เริ่มต้น (ไม่พึ่ง canvas — เทส/node ใช้ตัวนี้) — ความกว้างต่อ grapheme cluster
 * เป็นสัดส่วนของ sizePx: ช่องว่าง 0.28 · '·' 0.32 · คลัสเตอร์ลอยล้วน (วรรณยุกต์เดี่ยว) 0 ·
 * ASCII 0.52 · อื่น ๆ (ไทย/ตัวอักษรทั่วไป) 0.48 — คาลิเบรตด้วย Node replica ให้จำนวนบรรทัด
 * ของออเดอร์จริง (312/บีบสุด) ตรงกติกาคลัสเตอร์เดิมโดยประมาณ */
export function defaultTextMeasurer(text: string, sizePx: number): number {
  let w = 0
  for (const c of graphemeClusters(text)) {
    if (c === ' ') w += 0.28
    else if (c === '·') w += 0.32
    else if (COMBINING_ONLY_CLUSTER.test(c)) w += 0
    else if (c.length === 1 && c >= ' ' && c <= '~') w += 0.52
    else w += 0.48
  }
  return w * sizePx
}

/**
 * R74 (Owner): NOTICE สูงสุด 2 บรรทัด (ยาวเกินตัด …) — ค่า legacy แบบนับ code unit
 * คงไว้เพื่อ stickerFormFields.noticeLines (compat) — การพิมพ์จริงใช้ wrap ตามความกว้างวัดจริง
 * ใน planner (stickerPng.planStickerLayout → wrapMeasuredText) แทน
 */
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
  /** ค่าช่อง ORDER LIST — 1..N บรรทัดตามเนื้อหาจริง (R184: ไม่จำกัด/ไม่ตัด) · แถวแรกหลัง "ORDER LIST :" ที่เหลือหลัง ":"
   *  R193: ค่านี้ = pack ด้วย estimator เริ่มต้น @19px (compat/legacy เท่านั้น) — การพิมพ์จริง planner
   *  (stickerPng.planStickerLayout) แพ็กใหม่ตาม measurer/สเกลที่เลือกเสมอ ห้ามอ่านค่านี้มาวาดตรง ๆ */
  orderListLines: string[]
  /** R187→R193: segments ดิบ (strip emoji แล้ว) ก่อน pack — planner แพ็กใหม่ที่ measurer/ความกว้างของแต่ละทาง (PNG/HTML) เอง */
  orderListSegs: string[]
  notice: string
  /** R74: ค่าช่อง NOTICE แบ่ง 1..2 บรรทัดแบบนับ code unit (splitNoticeLines — legacy compat ·
   *  การพิมพ์จริง planner วัดความกว้างจริงแล้วตัดเองผ่าน wrapMeasuredText) */
  noticeLines: string[]
  /** "ชื่อลูกค้า (0812345678)" */
  attn: string
  add: string
  /** R229: ค่าจัดส่งจริงจากออเดอร์ — ">0 = ตัวเลข · 0+ส่งบ้าน = FREE (เข้าโปร) · 0+รับที่ร้าน = 0.00" */
  deliveryFee: string
  /** R229: ค่าส่งเป็น 0 เพราะโปรส่งฟรี (waiver) หรือไม่ — ใช้พิมพ์ FREE ให้ตรงกติกา */
  deliveryFeeFreePromo: boolean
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

/** R193: โซนเลือกจุดตัดที่ตัวคั่น — ตัวคั่นสุดท้ายที่ส่วนหัวกว้าง ≥ BREAK_ZONE × ความกว้างบรรทัด
 * (เทียบกติกาเดิม: ตัวคั่นใน 8 คลัสเตอร์สุดท้ายของแถว) */
const BREAK_ZONE = 0.72

interface WrappedLine {
  text: string
  /** จุดสิ้นสุดบรรทัดในอาร์เรย์คลัสเตอร์ต้นฉบับ (ใช้ต่อ truncation ของ NOTICE) */
  endIdx: number
}

/**
 * R193: wrap ข้อความสายเดียวตามความกว้าง "วัดจริง" (measurer) — เลือกจุดตัดที่ตัวคั่น
 * (" " / "·") ใกล้ขอบแถวสุดก่อนในโซน BREAK_ZONE ไม่งั้นตัดตรงตามความกว้าง
 * (ตัดระหว่าง grapheme cluster เสมอ — ไม่ฉีกพยัญชนะ/สระ) · ครบทุกตัวอักษร ไม่ตัดทิ้ง
 */
function wrapMeasured(
  text: string,
  measurer: TextMeasurer,
  sizePx: number,
  widthForLine: (lineIdx: number) => number,
): WrappedLine[] {
  const clusters = graphemeClusters(text)
  const out: WrappedLine[] = []
  let start = 0
  while (start < clusters.length) {
    // ข้ามตัวคั่นขึ้นต้นบรรทัดใหม่ (ช่องว่าง/· ที่เหลือจากรอยต่อ) — ไม่ใช่เนื้อหา
    while (start < clusters.length && (clusters[start] === ' ' || clusters[start] === '·')) start++
    if (start >= clusters.length) break
    const width = Math.max(1, widthForLine(out.length))
    // ปลายบรรทัดที่ยาวสุดซึ่งวัดจริงไม่เกินความกว้างคอลัมน์
    let end = start
    while (end < clusters.length && measurer(clusters.slice(start, end + 1).join(''), sizePx) <= width) end++
    if (end === start) end = start + 1 // กันลูปไม่จบเมื่อตัวอักษรเดียวกว้างกว่าคอลัมน์
    if (end < clusters.length) {
      // จุดตัดที่ตัวคั่นใกล้ขอบแถวสุด: ตัวคั่นสุดท้ายที่ส่วนหัวกว้าง ≥ BREAK_ZONE × ความกว้าง
      let br = -1
      for (let k = end - 1; k > start; k--) {
        if (
          (clusters[k] === ' ' || clusters[k] === '·') &&
          measurer(clusters.slice(start, k).join(''), sizePx) >= width * BREAK_ZONE
        ) { br = k; break }
      }
      if (br > start) {
        const done = clusters.slice(start, br).join('').trimEnd()
        if (done) out.push({ text: done, endIdx: br })
        start = br
        continue
      }
    }
    const done = clusters.slice(start, end).join('').trimEnd()
    if (done) out.push({ text: done, endIdx: end })
    start = end
  }
  return out
}

/**
 * R193: pack ทุก segment เป็นบรรทัดตามความกว้างที่วัดจริง — ใช้ทุกบรรทัดที่ต้องใช้
 * ห้ามตัดข้อความทิ้ง/ห้ามจำกัดจำนวนบรรทัด (R184) · แถวแรกใช้ firstWidthPx (หลังป้าย)
 * แถวต่อใช้ contWidthPx เต็มใบ (R189) · ว่าง = '-'
 */
export function packStickerLinesPx(
  segs: string[],
  measurer: TextMeasurer,
  sizePx: number,
  firstWidthPx: number,
  contWidthPx: number,
): string[] {
  const parts = (segs || []).map((s) => String(s ?? '').trim()).filter(Boolean)
  if (!parts.length) return ['-']
  const wrapped = wrapMeasured(
    parts.join(' · '),
    measurer,
    sizePx,
    (i) => (i === 0 ? firstWidthPx : contWidthPx),
  )
  return wrapped.length ? wrapped.map((w) => w.text) : ['-']
}

/**
 * R193: ชื่อเดิมแบบ measured — ค่าเริ่มต้น = ตัววัด estimator ที่ฟอนต์ 19px บนคอลัมน์สติกเกอร์จริง
 * (แถวแรก 270px/แถวต่อ 404px) — ใช้กับ stickerFormFields.orderListLines (compat) ·
 * การพิมพ์จริง planner คำนวณเองด้วย measurer/ความกว้างของทางนั้น ๆ (stickerPng ห้ามพึ่งค่านี้)
 */
export function packStickerLines(
  segs: string[],
  measurer: TextMeasurer = defaultTextMeasurer,
  sizePx = 19,
  firstWidthPx = 270,
  contWidthPx = 404,
): string[] {
  return packStickerLinesPx(segs, measurer, sizePx, firstWidthPx, contWidthPx)
}

/**
 * R193: wrap ข้อความอิสระ (NOTICE) ตามความกว้างวัดจริง สูงสุด maxLines บรรทัด —
 * เกิน = บรรทัดสุดท้ายตัดที่กว้างสุดที่ยังใส่ ' …' ได้พอดี (ไม่ล้นคอลัมน์) · ว่าง/'-' = ['-']
 */
export function wrapMeasuredText(
  text: string,
  measurer: TextMeasurer,
  sizePx: number,
  widthPx: number,
  maxLines: number,
): string[] {
  const t = String(text ?? '').trim()
  if (!t || t === '-') return ['-']
  const max = Math.max(1, Math.round(maxLines))
  const wrapped = wrapMeasured(t, measurer, sizePx, () => widthPx)
  if (wrapped.length <= max) return wrapped.length ? wrapped.map((w) => w.text) : ['-']
  const kept = wrapped.slice(0, max - 1).map((w) => w.text)
  const clusters = graphemeClusters(t)
  const startIdx = max > 1 ? wrapped[max - 2].endIdx : 0
  let last = '…'
  for (let n = clusters.length - startIdx; n > 0; n--) {
    const cand = clusters.slice(startIdx, startIdx + n).join('').trim()
    const withEll = cand ? `${cand} …` : '…'
    if (measurer(withEll, sizePx) <= widthPx) { last = withEll; break }
  }
  return [...kept, last]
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
 *  3) ช่องทางส่งอื่น (self_delivery/grab_rider/…) = อาหารออกจากหน้าร้าน → ส่งที่บ้าน (takeaway)
 *  4) ไม่มีข้อมูล → null (ไม่ติ๊ก)
 */
export function detectStickerService(o: PrintOrderData): StickerServiceKey | null {
  const head = (o.special_instructions || '').trim()
  if (head) {
    for (const k of STICKER_SERVICE_KEYS) {
      if (head.startsWith(STICKER_SERVICE_LABELS[k])) return k
      // R229: ป้ายเก่า "สั่งกลับบ้าน" บนออเดอร์ POS เดิม = หมวดส่งที่บ้านตัวเดียวกัน
      const legacy = STICKER_SERVICE_LEGACY_LABELS[k]
      if (legacy && head.startsWith(legacy)) return k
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
 * R242 (Owner 2026-12-28): นับจำนวนซ้ำ + โน้ตเฉพาะตอนพิมพ์ —
 *  - ตัวเลือกเดียวกันซ้ำ (รวม selection ที่แยกต่อกลุ่ม/อัปเซล) → แสดงครั้งเดียวต่อท้ายด้วย `xN` เฉพาะเมื่อ N>1 (1A)
 *  - อนาคต: ถ้า snapshot มี quantity ต่อตัวเลือก/กลุ่ม (number > 0) → ใช้เป็นน้ำหนักนับแทนจำนวนครั้งใน selections
 *  - โน้ตต่อกลุ่ม (note) พิมพ์เฉพาะตอนพิมพ์ เทียบตัวอักษรตรง ๆ (case-sensitive) ตัดช่องว่างหัวท้ายแล้ว
 *    ว่างหลังตัด = ไม่พิมพ์อะไรเลย (ห้ามพิมพ์ `()` ว่าง)
 */
export function addonSummaryForPrint(customizations?: Record<string, any> | null): string {
  const raw = customizations && typeof customizations === 'object'
    ? (customizations as Record<string, unknown>).addOns
    : null
  if (!Array.isArray(raw) || raw.length === 0) return ''
  const counts = new Map<string, number>()
  const order: string[] = []
  const bump = (key: string, by = 1) => {
    const n = by > 0 ? by : 1
    if (!counts.has(key)) order.push(key)
    counts.set(key, (counts.get(key) ?? 0) + n)
  }
  for (const a of raw) {
    if (!a || typeof a !== 'object') continue
    const rec = a as Record<string, unknown>
    // R241 (Owner 2026-12-27 แก้ความ): "รายละเอียดแอดออน/อัพเซลพิมพ์เหมือนเดิม แต่ไม่ต้องพิมพ์หัวข้อ"
    // เช่น ตัด "น้ำจิ้มฟรีในเมนู / เลือกได้" และ "น้ำตาจันทร์ / ขนาดทดลอง" ออก เหลือเฉพาะตัวเลือกข้างใน
    // (น้ำจิ้มแจ่วรมควัน · พริกผัดเสฉวน (หมาล่า)) — ชื่อกลุ่ม (addonName/addonId) ไม่พิมพ์ลงสติกเกอร์เลย
    // โน้ตต่อกลุ่ม (note) เป็นรายละเอียดของผู้สั่ง → เก็บต่อท้ายตัวเลือกของกลุ่มนั้นในวงเล็บเหมือนเดิม
    const sels = Array.isArray(rec.selections) ? rec.selections.map(String).map((s) => s.trim()).filter(Boolean) : []
    const note = typeof rec.note === 'string' ? rec.note.trim() : ''
    // R242: น้ำหนักต่อตัวเลือก — ปัจจุบันไม่มี quantity ใน snapshot (บังคับ 1 ต่อการเลือก)
    // อนาคตถ้ามี rec.quantity หรือ rec.selectionQuantities เป็น number > 0 ให้ใช้เป็นตัวคูณ (ห้ามแยกเส้นทาง)
    const groupQtyRaw = Number((rec as { quantity?: unknown }).quantity)
    const groupQty = Number.isFinite(groupQtyRaw) && groupQtyRaw > 0 ? groupQtyRaw : 0
    const selQtyMap = (rec as { selectionQuantities?: unknown }).selectionQuantities
    // R242 fix: ถ้า snapshot อนาคตระบุน้ำหนักชัดเจน (selectionQuantities/quantity) ให้ใช้ค่านั้น "แทน"
    // จำนวนครั้งใน selections ของกลุ่มนั้น (กันคูณซ้ำ 2×3=6) — ปัจจุบันไม่มีฟิลด์นี้ = นับจำนวนครั้งตามจริง (บังคับ 1)
    const hasSelQty = selQtyMap && typeof selQtyMap === 'object' && !Array.isArray(selQtyMap)
    if (groupQty > 0) {
      const seenG = new Set<string>()
      for (const s of sels) { if (seenG.has(s)) continue; seenG.add(s); bump(s, groupQty) }
    } else if (hasSelQty) {
      const seenS = new Set<string>()
      for (const s of sels) {
        if (seenS.has(s)) continue; seenS.add(s)
        const v = Number((selQtyMap as Record<string, unknown>)[s])
        bump(s, Number.isFinite(v) && v > 0 ? v : 1)
      }
    } else {
      for (const s of sels) bump(s, 1)
    }
    // R242: โน้ตเฉพาะตอนพิมพ์ — trim แล้วว่าง = ข้ามเลย (ไม่ bump `( )`/`()` ว่างให้เกะกะใบ)
    if (note) bump(`(${note})`, 1)
  }
  const parts = order.map((k) => (counts.get(k) ?? 1) > 1 ? `${k} x${counts.get(k)}` : k)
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
  // R241 (Owner 2026-12-27 แก้ความจาก R240): "ให้พิมพ์รายละเอียดแอดออน อัปเซล และโน้ตรายเมนู
  //   เหมือนเดิม แค่ไม่ต้องพิมพ์หัวข้อ" — ORDER LIST = ชื่อไอเท็ม xจำนวน [ตัวเลือกแอดออน/อัปเซลแบบแบน
  //   ตัดชื่อกลุ่มออกทั้งหมด] (special_request โน้ตรายเมนู) — หัวข้อกลุ่มยังอยู่ในระบบ/ศูนย์ออเดอร์ครบ
  // R242: special_request ที่ตัดช่องว่างแล้วว่าง = ไม่พิมพ์วงเล็บว่าง (เดิมพิมพ์ " ()")
  const segs = (o.items ?? []).map(
    (it) => {
      const req = typeof it.special_request === 'string' ? it.special_request.trim() : ''
      return stripEmojiForPrint(`${it.product_name} x${Number(it.quantity)}${addonSummaryForPrint(it.customizations)}${req ? ' (' + req + ')' : ''}`)
    },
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
    // R229: [ DELIVERY FEE ] เหนือ [ TOTAL NET ] — ค่าจริงจากออเดอร์ (FREE เฉพาะส่งบ้านที่เข้าโปร)
    deliveryFee: formatStickerDeliveryFee(o).text,
    deliveryFeeFreePromo: formatStickerDeliveryFee(o).freePromo,
    totalNet: Number.isFinite(total)
      ? total.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : '0.00',
    paid: detectStickerPaid(o),
    shift: detectStickerShift(o),
  }
}