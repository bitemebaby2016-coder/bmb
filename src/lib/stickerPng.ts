// Bite Me Baby — R30: วาดสติกเกอร์ 40×60 เป็น PNG (canvas · 300dpi = 472×709)
// R66 (Owner 2026-11-04): ช่องไฟระหว่างบรรทัดเท่ากัน (ROW คงที่) · ORDER LIST = block 4 แถวคงที่
//   (ป้าย + เว้นว่าง 3) · ไม่ใส่สโตรค 3 คำ: BITE ME BABY · [ DELIVERY / CUSTOMER ] · SCAN FOR MORE
//   · เว้นว่างด้านล่าง ~5% ของหน้า (QR จบเหนือขอบล่าง 5% — "เหลือที่ว่างด้านล่าง 15%→5%")
// R186 (Owner 2026-12-10): ห้ามล้นดวง — เนื้อหายาวแบ่งดวงถัดไปเป็นระบบ (stickerDrawPages)
//   หน้าไม่ยืด (ยกเลิก R184 page-growth) · NOTICE ยุบแถวเดียวเมื่อสั้น
// ทาง Web Bluetooth รับ "รูป" (fetch → rasterize ในไลบรารี) → วาดเทมเพลตเป็นภาพแทน HTML
// layout = pure stickerDrawList (test ได้โดยไม่ต้องมี canvas) + executor (jsdom ไม่มี ctx → throw)
import type { PrintOrderData } from './printService'
import {
  stickerFormFields,
  packStickerLines,
  splitNoticeLines,
  NOTICE_PER_LINE,
  ORDER_LIST_PER_LINE_COMPACT,
  ORDER_LIST_PER_LINE_SQUEEZE,
  ORDER_LIST_PER_LINE_COMPACT_CONT,
  ORDER_LIST_PER_LINE_SQUEEZE_CONT,
  ORDER_LIST_PER_LINE_MID18,
  ORDER_LIST_PER_LINE_MID18_CONT,
  STICKER_SERVICE_LABELS,
  STICKER_SERVICE_KEYS,
  STICKER_PAID_OPTIONS,
  STICKER_SHIFT_LABELS,
  STICKER_SHIFT_KEYS,
  type StickerFormFields,
} from './stickerForm'

/** วงกลมติ๊ก/ไม่ติ๊ก — ● = อันที่ตรงกับออเดอร์นี้ (แบบ Owner วาดทุกช่องเป็น ○ ไว้ก่อน) */
const CIRCLE_ON = '●'
const CIRCLE_OFF = '○'

export const STICKER_PX_W = 472 // 40mm @300dpi
export const STICKER_PX_H = 709 // 60mm @300dpi
const M = 16 // margin ~1.35mm
/** R66: ช่องไฟระหว่างบรรทัดเท่ากัน — ระยะแนวตั้งคงที่ทุกแถวข้อความ (px @300dpi) */
const ROW = 30
/** R66: เว้นว่างด้านล่าง ~5% ของความสูงหน้า (709 → 35px ≈ 3 มม.) ตามคำสั่ง Owner "15%→5%" */
export const STICKER_BOTTOM_PCT = 0.05
/** R66: ORDER LIST จองขั้นต่ำ 4 แถว (ป้าย 1 แถว + เว้นว่างต่อ 3 บรรทัด) · R184: เนื้อหายาวกว่านั้นใช้แถวเพิ่มตามจริง (ไม่ตัด) */
const ORDER_LIST_ROWS = 4

/**
 * R33 (Owner: "พิมไม่ตรง/ข้ามดวง"): clamp ชดเชยฟีดแนวตั้ง (px @300dpi)
 * + = เนื้อหาเลื่อนลง (ภาพเริ่ม "ก่อน" ขอบดวงจริง — ตรงกับกรณีที่หัว BITE ME BABY หายเหนือขอบ)
 * − = เนื้อหาเลื่อนขึ้น — จำกัด −40 เพราะขอบบนมีแค่ M=16 + หัวเรื่อง baseline 46 (เกินนี้ตัวอักษรโดนตัด)
 * ค่าเริ่มต้น 0 = พิมพ์แบบเดิมเป๊ะ ไม่ตั้งเองไม่เปลี่ยนพฤติกรรม
 */
export function clampFeedOffset(v: number): number {
  const n = Math.round(Number(v) || 0)
  return Math.max(-40, Math.min(300, n))
}

/**
 * R34 (Owner: "ยังข้ามดวง") — clamp ความสูงหน้าดวงจริง (px @300dpi)
 * 709 = 40×60 มาตรฐาน (ค่าเริ่มต้น = พิมพ์แบบเดิมเป๊ะ) · 640–760 = ช่วงที่ layout ยังวาง QR ไม่ทับข้อมูล
 * วัดจากใบวัดฟีด: เส้นขอบล่าง (เส้นหนาสุดท้าย) ตรงขอบล่างดวงจริง = ค่านี้ถูก → เนื้อหาส่วนล่าง (QR) เลื่อนขึ้นตาม ไม่ล้นดวง
 */
/** R40: มม. → px @300dpi (wizard รับค่าเป็นมม. — 60 มม. = 709px · สูตรเดียวกับ registry sizeFromMm) */
export function mmToStickerPx(mm: number): number {
  const n = Number(mm)
  if (!Number.isFinite(n) || n <= 0) return STICKER_PX_H
  return Math.round((n * 300) / 25.4)
}

export function clampFaceHeight(v: number): number {
  const n = Math.round(Number(v))
  if (!Number.isFinite(n)) return STICKER_PX_H
  return Math.max(640, Math.min(760, n))
}

/**
 * ความสูงหน้า (SetPageSize) — "เติบโต" เฉพาะตอน offset บวก:
 * เครื่องเริ่มพิมพ์ก่อนขอบ N px → หน้า = 709+N (ส่วนที่เกิน = ขาว ไม่ให้ความร้อน → ลงร่อง/ใบก่อนหน้า harmlessly)
 * → เนื้อหา (เลื่อนลง N) ลงพอดีในดวง · จบ Exactly ที่ขอบล่าง
 * offset ติดลบ = หน้าเท่าเดิม 709 (ย้ายเนื้อหาขึ้นในหน้าเดิม — เติบโตช่วยอะไรไม่ได้)
 * ⚠️ png height ต้องเท่ากับค่านี้เสมอ (imageToPacked ยืดรูปไป fit size — ไม่งั้นภาพบี้)
 */
export function stickerPageHeight(offsetY: number, faceH = STICKER_PX_H): number {
  // R41: หน้า = ความสูงหน้าดวง (faceH) "เท่านั้น" — offset ไม่ยืดหน้าอีก
  // หลักฐาน Owner (2026-10-31): offset 62 พิมตรงแล้ว แต่หน้า 709+62=771/ใบ ≠ ระยะฟีดจริง → ข้ามดวงสะสมทุกใบ
  // png ↔ SetPageSize ผูกกันเหมือนเดิม (ห้ามเพี้ยน) · offset อยู่ในหน้า (layout เลื่อน + QR ผูกขอบล่าง)
  void offsetY
  return clampFaceHeight(faceH)
}
export type StickerOp =
  | { kind: 'text'; x: number; y: number; text: string; size: number; weight?: number | string; align?: 'left' | 'center' | 'right'; family?: string; italic?: boolean; /** R66: true = ไม่ใส่สโตรค (Owner ระบุ 3 คำ) */ noStroke?: boolean }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; w?: number }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; fill?: string }
  | { kind: 'qr'; x: number; y: number; size: number }

/** layout ล้วน = สะท้อน buildBmbStickerHtml (ป้ายซ้ายฝังตาย · ค่าจากแบบฟอร์ม) · คุมขอบ 472×pageH
 *  R33: offsetY ≠ 0 = เลื่อนทุก op แนวตั้ง (บวก=ลง) · พื้นหลังขาว = เต็มหน้าเสมอ
 *  R66: ช่องไฟ ROW คงที่ทุกแถว · ORDER LIST block 4 แถวคงที่ · QR จบเหนือขอบล่าง 5% */
/**
 * R186: วาด 1 ดวงจากฟอร์มที่ pack มาแล้ว — ประเภทดวงกำหนดหัว/ท้าย:
 * - full header (ดวงแรก/ดวงเดียว): Date·Mode·Service·Shift + ORDER ID
 * - continuation header (ดวงต่อ): **ไม่มีโลโก้** — บรรทัดเดียว "ORDER LIST ต่อ · {เลขท้าย}" แล้ว ORDER LIST ต่อทันที
 * - withBottom (ดวงสุดท้าย/ดวงเดียว): NOTICE(ไดนามิก 1-2 แถว)→ลูกค้า→ยอด→จ่าย→QR
 * - ไม่ withBottom (ดวงต้น/กลาง): เครื่องหมาย "(มีต่อดวงหน้า)" แทนส่วนท้าย+QR
 * - compact (R187): เฉพาะ ORDER LIST ใช้ฟอนต์ 17 / ช่องไฟ 26 / กว้าง 36 คลัสเตอร์ — ลงดวงเดียวก่อนแบ่งดวงเสมอ
 * - squeeze (R188): บีบสุดก่อนแบ่งดวง — ORDER LIST ฟอนต์ 15 / ช่องไฟ 22 / กว้าง 40 คลัสเตอร์ + NOTICE เหลือ 1 แถว
 * หน้าคงที่ = face เสมอ (R186: เลิกยืดหน้าแบบ R184 — กระดาษตัดดวงล้นไปดวงถัดไปเป็นแถบเทา)
 */
/** R188: ชั้นความบีบของบล็อก ORDER LIST (ปกติ → บีบ → บีบสุด) — เลือกขั้นต่ำที่ลงดวงเดียวได้ */
/**
 * R190/R191: ชั้นความบีบของบล็อก ORDER LIST — เลือกขั้นแรก (ฟอนต์ใหญ่สุด) ที่ลงดวงเดียวได้
 * notice1 = ยุบ NOTICE เหลือ 1 แถวเพื่อแลกฟอนต์ใหญ่กว่า (Owner: ฟอนต์ใหญ่สุด + NOTICE ลดได้เมื่อจำเป็น)
 * qr=false เฉพาะ squeeze — ชั้นอื่นยังเก็บ QR ไว้
 */
export const STICKER_TIER_INFO = {
  normal: { font: 19, row: 30, qr: true, notice1: false },
  mid18: { font: 18, row: 28, qr: true, notice1: false },
  mid18n1: { font: 18, row: 28, qr: true, notice1: true },
  compact: { font: 17, row: 26, qr: true, notice1: false },
  compactn1: { font: 17, row: 26, qr: true, notice1: true },
  squeeze: { font: 15, row: 22, qr: false, notice1: true },
} as const
export type StickerTier = keyof typeof STICKER_TIER_INFO

function buildStickerPageOps(
  f: StickerFormFields,
  olLines: string[],
  opts: { continuationHeader: boolean; withBottom: boolean; padToFour: boolean; tier: StickerTier },
  off: number,
  face: number,
): StickerOp[] {
  const pageH = face
  const ops: StickerOp[] = []
  const cx = STICKER_PX_W / 2
  const W = STICKER_PX_W
  // R56: ทุกช่องมาจาก stickerFormFields (จุดเดียวกับ HTML) — ป้ายซ้ายคงตาย ค่าจริงหลัง ":"
  const mark = (on: boolean) => (on ? CIRCLE_ON : CIRCLE_OFF)
  // คอลัมน์ค่า = 15.5mm (ตรงกับ .f.col ฝั่ง HTML) — ป้ายชิดซ้าย · ':' ชิดขวาของคอลัมน์
  const colX = M + 170
  const colonX = colX - 9
  // R189 (Owner 2026-12-10): ค่าแถวต่อของ ORDER LIST เริ่มติด ':' ที่ขอบซ้าย (กว้าง ~404px แทน 270px)
  // — แถวแรกของดวงแรกยังอยู่หลังป้าย "ORDER LIST :" ที่ colX ตามเดิม (ป้ายต้องการที่)
  const contColX = M + 36
  // R187-R191: เมตริกบล็อก ORDER LIST ตามชั้นที่เลือก (แถวอื่นคง ROW=30) — ตารางกลาง STICKER_TIER_INFO
  const tierInfo = STICKER_TIER_INFO[opts.tier]
  const olRowH = tierInfo.row
  const olFont = tierInfo.font

  let y: number
  if (opts.continuationHeader) {
    // R187 (Owner 2026-12-10): ดวงต่อไร้โลโก้ — ไม่มี BITE ME BABY/สโลแกน/ORDER ID เต็มแถว
    // เหลือบรรทัดเดียวบอกว่าต่อจากดวงไหน แล้ว ORDER LIST ต่อทันที (อ่านต่อเนื่องเหมือนใบเดียว)
    y = M + 26
    ops.push({ kind: 'text', x: M, y, text: `ORDER LIST ต่อ · ${f.orderId.slice(-3)}`, size: 17, weight: 700 })
    y += olRowH
  } else {
    // R66 (Owner): ไม่ใส่สโตรค 3 คำ — BITE ME BABY · [ DELIVERY / CUSTOMER ] · SCAN FOR MORE = fill อย่างเดียว
    ops.push({ kind: 'text', x: cx, y: M + 30, text: 'BITE ME BABY', size: 34, weight: 800, align: 'center', noStroke: true })
    ops.push({ kind: 'text', x: cx, y: M + 60, text: '" More Than Dellicious "', size: 16, align: 'center', family: 'Georgia', italic: true })
    ops.push({ kind: 'line', x1: M, y1: M + 68, x2: W - M, y2: M + 68, w: 2 })

    // R73 (Owner 2026-11-05): ทุกบรรทัดก่อน QR ห่างกันคงที่ ROW=30 ทุกแถว (brand → [PAID]
    //   เข้าตารางเดียวกัน · เดิม tag/Date เริ่มนอกจังหวะ = ช่องไฟไม่เท่ากัน)
    y = M + 90 // Date (แถวที่ 3 ของตาราง — brand M+30 · tag M+60 · Date M+90)
    // Date : …            TIME : …
    ops.push({ kind: 'text', x: M, y, text: 'Date :', size: 20, weight: 700 })
    ops.push({ kind: 'text', x: M + 84, y, text: f.date, size: 20 })
    ops.push({ kind: 'text', x: M + 244, y, text: 'TIME :', size: 20, weight: 700 })
    ops.push({ kind: 'text', x: M + 322, y, text: f.time, size: 20 })
    y += ROW
    // ○ Pre-Order  ○ Same Day — R59: ใหญ่สุดเท่าที่จะใหญ่ได้ (26 = max ที่ svc row ยังพอดี 440px)
    ops.push({ kind: 'text', x: cx, y, text: `${mark(f.modePreOrder)} Pre-Order   ${mark(f.modeSameDay)} Same Day`, size: 26, align: 'center' })
    y += ROW
    // ○ ทานที่ร้าน  ○ สั่งกลับบ้าน  ○ รับที่ร้าน — R59 = 26 เท่าหัวข้อ
    const svcTxt = STICKER_SERVICE_KEYS.map((k) => `${mark(f.service === k)} ${STICKER_SERVICE_LABELS[k]}`).join('   ')
    ops.push({ kind: 'text', x: cx, y, text: svcTxt, size: 26, align: 'center' })
    y += ROW
    // R74 (Owner): สถานะรอบจัดส่ง — ติ๊ก ● ตรงรอบจริง (ไม่มีรอบ = ไม่ติ๊ก) · 26 เท่าหัวข้อ
    const shiftTxt = STICKER_SHIFT_KEYS.map((k) => `${mark(f.shift === k)} ${STICKER_SHIFT_LABELS[k]}`).join('   ')
    ops.push({ kind: 'text', x: cx, y, text: shiftTxt, size: 26, align: 'center' })
    y += ROW
    // ORDER ID : …
    ops.push({ kind: 'text', x: M, y, text: 'ORDER ID', size: 20, weight: 700 })
    ops.push({ kind: 'text', x: colonX, y, text: ':', size: 20, weight: 700 })
    ops.push({ kind: 'text', x: colX, y, text: f.orderId, size: 20 })
    y += ROW
  }
  // R66 (Owner): ORDER LIST จองขั้นต่ำ 4 แถว (เฉพาะดวงเดียว — ให้ตำแหน่ง QR นิ่งเหมือนเดิม)
  // R184: เนื้อหายาวกว่าที่จอง = ใช้แถวเพิ่มตามจริงทุกบรรทัด (ห้ามตัดรายการ/แอดออน)
  // R186: ดวงต้น/กลาง (แบ่งดวง) = แถวตามจำนวนจริงของช่วงนั้น ไม่จองแถวว่าง
  const olRowCount = opts.padToFour ? Math.max(ORDER_LIST_ROWS, olLines.length) : olLines.length
  for (let i = 0; i < olRowCount; i++) {
    const ln = olLines[i] ?? ''
    // R187: ดวงต่อ — ป้ายบอกการต่ออยู่บรรทัดหัวด้านบนแล้ว แถวแรกใช้ ':' แบบแถวต่อ (อ่านไหลต่อเนื่อง)
    if (i === 0 && !opts.continuationHeader) {
      ops.push({ kind: 'text', x: M, y, text: 'ORDER LIST', size: 20, weight: 700 })
      ops.push({ kind: 'text', x: colonX, y, text: ':', size: 20, weight: 700 })
    } else if (ln) {
      ops.push({ kind: 'text', x: M, y, text: ':', size: 20, weight: 700 })
    }
    // R189: แถวต่อพิมพ์ติด ':' (contColX) — แถวแรกหลังป้ายใช้ colX เดิม
    const valX = i === 0 && !opts.continuationHeader ? colX : contColX
    if (ln) ops.push({ kind: 'text', x: valX, y, text: ln, size: olFont })
    y += olRowH
  }
  if (!opts.withBottom) {
    // R186 ดวงต้น/กลาง: ส่วนท้าย (NOTICE/ลูกค้า/ยอด/QR) อยู่ดวงสุดท้ายเท่านั้น — ดวงนี้จบด้วยเครื่องหมายต่อ
    ops.push({ kind: 'text', x: cx, y, text: '(มีต่อดวงหน้า)', size: 18, align: 'center' })
    if (off !== 0) {
      for (const op of ops) {
        if (op.kind === 'line') { op.y1 += off; op.y2 += off }
        else { op.y += off }
      }
    }
    return [{ kind: 'rect', x: 0, y: 0, w: STICKER_PX_W, h: pageH, fill: '#ffffff' }, ...ops]
  }
  // NOTICE : … — R74: สูงสุด 2 บรรทัด (ยาวเกินตัด) · R186: สั้น/ว่าง = แถวเดียว ไม่จองแถวที่ 2 ทิ้ง
  // R188/R191: ชั้น notice1 (บีบสุด + ขั้นกลาง/บีบแบบยุบ NOTICE) ยุบเหลือ 1 แถวเพื่อแลกฟอนต์ใหญ่กว่า
  const noticeToDraw = tierInfo.notice1 ? splitNoticeLines(f.notice, NOTICE_PER_LINE, 1) : f.noticeLines
  const noticeRowCount = Math.max(1, noticeToDraw.length)
  for (let i = 0; i < noticeRowCount; i++) {
    if (i === 0) {
      ops.push({ kind: 'text', x: M, y, text: 'NOTICE', size: 20, weight: 700 })
      ops.push({ kind: 'text', x: colonX, y, text: ':', size: 20, weight: 700 })
    } else {
      ops.push({ kind: 'text', x: M, y, text: ':', size: 20, weight: 700 })
    }
    ops.push({ kind: 'text', x: colX, y, text: noticeToDraw[i] ?? '-', size: 19 })
    y += ROW
  }
  // เส้นคั่น 2 — R73: กลางช่องว่างก่อน [ DELIVERY / CUSTOMER ] (size 21)
  //   (เดิม y−15 = ตกลงกลางตัวอักษรแถวถัดไป = ทับคำว่า delivery)
  ops.push({ kind: 'line', x1: M, y1: y - 21 - 2, x2: W - M, y2: y - 21 - 2, w: 2 })
  // [ DELIVERY / CUSTOMER ] — R66: ไม่ใส่สโตรค (Owner ระบุ)
  ops.push({ kind: 'text', x: M, y, text: '[ DELIVERY / CUSTOMER ]', size: 21, weight: 700, noStroke: true })
  y += ROW
  // Attn : ชื่อ (โทรศัพท์)
  ops.push({ kind: 'text', x: M, y, text: 'Attn :', size: 20, weight: 700 })
  ops.push({ kind: 'text', x: M + 86, y, text: f.attn, size: 20 })
  y += ROW
  // Add : ที่อยู่
  ops.push({ kind: 'text', x: M, y, text: 'Add :', size: 20, weight: 700 })
  ops.push({ kind: 'text', x: M + 74, y, text: f.add, size: 20 })
  y += ROW
  // เส้นคั่น 3 — R73: กลางช่องว่างก่อน [ TOTAL NET ] (size 20)
  //   (เดิม y−15 = ตกลงกลางตัวอักษรแถวถัดไป = ทับคำว่า total)
  ops.push({ kind: 'line', x1: M, y1: y - 20 - 2, x2: W - M, y2: y - 20 - 2, w: 2 })
  // [ TOTAL NET ] : … THB
  ops.push({ kind: 'text', x: M, y, text: '[ TOTAL NET ] :', size: 20, weight: 700 })
  ops.push({ kind: 'text', x: M + 200, y, text: `${f.totalNet} THB`, size: 20 })
  y += ROW
  // [PAID] : ○ B/T  ○ QR PROMPTPAY  ○ COD — R59: ใหญ่สุดที่พอดี = 20 (วัด: 421.5/440 ✓)
  const paidTxt = `[PAID] : ${STICKER_PAID_OPTIONS.map((p) => `${mark(f.paid === p.key)} ${p.label}`).join('   ')}`
  ops.push({ kind: 'text', x: M, y, text: paidTxt, size: 20, weight: 700 })

  // R41: เลื่อนเฉพาะ "เนื้อหาส่วนบน" ลงตาม offset — หน้าคงที่ (pageH = face)
  if (off !== 0) {
    for (const op of ops) {
      if (op.kind === 'line') { op.y1 += off; op.y2 += off }
      else { op.y += off }
    }
  }

  const contentBottom = y + 16 + off // y = แถว [PAID] (baseline) + ใต้ baseline เล็กน้อย (+ offset ที่เลื่อนไปแล้ว)
  if (!tierInfo.qr) {
    // R189 (Owner 2026-12-10): ยาวถึงขั้นบีบสุดเท่านั้นที่ตัดบล็อก QR ทั้งก้อน (QR + SCAN FOR MORE)
    // เหลือบรรทัดขอบคุณขนาดเท่า SCAN FOR MORE เดิม (24px) — ♥ คือหัวใจที่ฟอนต์เครื่องพิมพ์วาดได้จริง
    // (emoji 💕 จะกลายเป็นกล่องดำบนกระดาษ) · ชั้นปกติ/บีบยังเก็บ QR ไว้ตามเดิม
    ops.push({ kind: 'text', x: cx, y: contentBottom + 22, text: 'Thank You for love ♥', size: 24, weight: 800, align: 'center', noStroke: true })
  } else {
  // บล็อก QR + ข้อความ (bottom) — R66: จบที่ขอบล่าง ~5% ของหน้า (bottomReserve)
  // N-6c (Owner 2026-11-05 "ปริ้นทับซ้อนกัน ตรง PAID / QR CODE SCAN FOR MORE"):
  // เดิม min 70 บังคับขนาด QR จน top ไต่ขึ้น "ทับ" แถว [PAID]/เนื้อหาเมื่อ offset ดันเนื้อหาลง
  // → ตรรกะใหม่ (เรียงตามลำดับความสำคัญ): ① ห้ามทับเนื้อหาเด็ดขาด ② ผูกขอบล่างตาม R66
  //    เมื่อพื้นที่พอ ③ พื้นที่ไม่พอ = ย่อ QR ก่อน (ต่ำสุด 55 = ยังสแกนได้) ④ ยังไม่พออีก =
  //    ลงใต้เนื้อหา (ยอมติด/เลยขอบล่าง แทนทับตัวอักษร)
  const bottomReserve = Math.round(face * STICKER_BOTTOM_PCT)
  const QR_MIN_SCANNABLE = 55
  let qrSize = Math.min(150, Math.max(70, Math.round(face - bottomReserve - contentBottom - 8)))
  let qrY = face - bottomReserve - qrSize
  if (qrY < contentBottom + 6) {
    const fit = Math.round(face - bottomReserve - (contentBottom + 6))
    if (fit >= QR_MIN_SCANNABLE) {
      qrSize = fit
      qrY = face - bottomReserve - qrSize
    } else {
      // R186: พื้นที่ไม่พอแบบ reserve — ย่อ QR ให้จบในหน้าดวงเดิมก่อน (กินที่ว่างล่าง)
      // (เนื้อหายาวไม่ทำให้ QR ล้นแล้ว — stickerDrawPages แบ่งดวงตั้งแต่ต้นทาง เป็นกรณีขอบ offset สุดโต่งเท่านั้น)
      qrY = contentBottom + 6
      const roomInFace = face - qrY
      qrSize = roomInFace >= QR_MIN_SCANNABLE ? roomInFace : QR_MIN_SCANNABLE
    }
  }
  ops.push({ kind: 'qr', x: M, y: qrY, size: qrSize })
  const tx = M + qrSize + 12
  const mid = tx + (W - tx - M) / 2
  // R66: SCAN FOR MORE = ไม่ใส่สโตรค (Owner ระบุ)
  ops.push({ kind: 'text', x: mid, y: qrY + Math.round(qrSize * 0.42), text: 'SCAN FOR MORE', size: 24, weight: 800, align: 'center', noStroke: true })
  ops.push({ kind: 'text', x: mid, y: qrY + Math.round(qrSize * 0.8), text: 'Thank You for love !', size: 20, align: 'center', family: 'Georgia', italic: true })
  }

  // พื้นหลัง = ปิดท้าย (วาดใต้ทุกอย่างตามลำดับ array → ต้องอยู่หน้าสุด) เต็มหน้า (R186: pageH = face เสมอ ไม่ยืดหน้า)
  return [{ kind: 'rect', x: 0, y: 0, w: STICKER_PX_W, h: pageH, fill: '#ffffff' }, ...ops]
}

/** R187: โหมดบีบ — ช่องไฟเฉพาะบล็อก ORDER LIST (px) */
export const STICKER_OL_ROW_COMPACT = 26
/** R190: ชั้นกลาง 18px — ช่องไฟเฉพาะบล็อก ORDER LIST (px) */
export const STICKER_OL_ROW_MID18 = 28
/** R188: ขั้นบีบสุด — ช่องไฟเฉพาะบล็อก ORDER LIST (px) คู่กับฟอนต์ 15px */
export const STICKER_OL_ROW_SQUEEZE = 22

/**
 * R186 (Owner 2026-12-10): ศักยภาพบรรทัด ORDER LIST ของแต่ละแบบดวง — คำนวณจาก geometry จริง
 * (ROW=30 · ดวงเดียวต้องเหลือที่ให้ส่วนท้าย+QR ขั้นต่ำสแกนได้ + ขอบล่าง 5% · ดวงต้น/กลางมีแค่เครื่องหมายต่อ)
 * - single: ลงดวงเดียวครบ (มีส่วนท้าย+QR)
 * - first: ดวงแรกแบบแบ่งดวง (หัวเต็ม + ORDER LIST + เครื่องหมายต่อ)
 * - continuation: ดวงต่อแบบสุดท้าย (หัวไร้โลโก้ + ORDER LIST + ส่วนท้าย+QR)
 * - middle: ดวงต่อแบบกลาง (หัวไร้โลโก้ + ORDER LIST + เครื่องหมายต่อ)
 * R187: contOlY ย้ายตามหัวไร้โลโก้ใหม่ (บรรทัด "ORDER LIST ต่อ · …" ที่ M+26 แล้ว ORDER LIST ทันที)
 * pure — HTML (printService) ใช้ชุดเดียวกัน ห้ามคำนวณซ้ำแยกทาง
 */
export function stickerPageOlCapacities(
  noticeRows: number,
  offsetY = 0,
  faceH = STICKER_PX_H,
): { single: number; first: number; continuation: number; middle: number } {
  const off = clampFeedOffset(offsetY)
  const face = clampFaceHeight(faceH)
  const reserve = Math.round(face * STICKER_BOTTOM_PCT)
  const QR_MIN = 55
  // baseline ของ [PAID] สูงสุดที่ QR ขั้นต่ำ+ช่องว่าง+ขอบล่างยังลงหน้าดวงได้พอดี
  const maxPaidY = face - reserve - 6 - QR_MIN - 16 - off
  const firstOlY = M + 90 + ROW * 5 // Date·Mode·Service·Shift·ORDER ID = 5 แถวก่อน ORDER LIST
  const contOlY = M + 26 + ROW // R187 ดวงต่อ: บรรทัดหัวไร้โลโก้ (M+26) → ORDER LIST แถวถัดไป
  const noticeSpan = ROW * Math.max(1, noticeRows)
  const bottomSpan = ROW * 4 // NOTICE จบ → sec(0) Attn(+30) Add(+60) TOTAL(+90) [PAID](+120)
  const single = Math.max(0, Math.floor((maxPaidY - (firstOlY + noticeSpan + bottomSpan)) / ROW))
  const continuation = Math.max(0, Math.floor((maxPaidY - (contOlY + noticeSpan + bottomSpan)) / ROW))
  // ดวงไม่มีส่วนท้าย: แถวสุดท้าย + แถวเครื่องหมาย "(มีต่อดวงหน้า)" ต้องจบเหนือขอบล่าง (เผื่อใต้ baseline 24px)
  const first = Math.max(1, Math.floor((face - 24 - off - firstOlY) / ROW))
  const middle = Math.max(1, Math.floor((face - 24 - off - contOlY) / ROW))
  return { single, first, continuation, middle }
}

/**
 * R187: ศักยภาพโหมดบีบ (ORDER LIST ช่องไฟ 26px · ส่วนอื่นคง ROW=30) — ใช้เมื่อเกินศักยภาพปกติ
 * เป้าหมาย: ลงดวงเดียวให้ได้ก่อนแบ่งดวง (859 ลงดวงเดียวแม้ NOTICE 2 แถว) · pure
 */
export function stickerPageOlCapacitiesCompact(
  noticeRows: number,
  offsetY = 0,
  faceH = STICKER_PX_H,
): { single: number; first: number; continuation: number; middle: number } {
  const off = clampFeedOffset(offsetY)
  const face = clampFaceHeight(faceH)
  const reserve = Math.round(face * STICKER_BOTTOM_PCT)
  const QR_MIN = 55
  const maxPaidY = face - reserve - 6 - QR_MIN - 16 - off
  const firstOlY = M + 90 + ROW * 5
  const contOlY = M + 26 + STICKER_OL_ROW_COMPACT
  const noticeSpan = ROW * Math.max(1, noticeRows)
  const bottomSpan = ROW * 4
  const single = Math.max(0, Math.floor((maxPaidY - (firstOlY + noticeSpan + bottomSpan)) / STICKER_OL_ROW_COMPACT))
  const continuation = Math.max(0, Math.floor((maxPaidY - (contOlY + noticeSpan + bottomSpan)) / STICKER_OL_ROW_COMPACT))
  const first = Math.max(1, Math.floor((face - 24 - off - firstOlY) / STICKER_OL_ROW_COMPACT))
  const middle = Math.max(1, Math.floor((face - 24 - off - contOlY) / STICKER_OL_ROW_COMPACT))
  return { single, first, continuation, middle }
}

/**
 * R190: ศักยภาพชั้นกลาง 18px (ORDER LIST ช่องไฟ 28px · ยังมี QR เหมือนชั้นปกติ/บีบ)
 * — บันไดละเอียดขึ้นก่อนร่วงไปตัวเล็กสุด: ปกติ 19 → กลาง 18 → บีบ 17 → บีบสุด 15
 */
export function stickerPageOlCapacitiesMid18(
  noticeRows: number,
  offsetY = 0,
  faceH = STICKER_PX_H,
): { single: number; first: number; continuation: number; middle: number } {
  const off = clampFeedOffset(offsetY)
  const face = clampFaceHeight(faceH)
  const reserve = Math.round(face * STICKER_BOTTOM_PCT)
  const QR_MIN = 55
  const maxPaidY = face - reserve - 6 - QR_MIN - 16 - off
  const firstOlY = M + 90 + ROW * 5
  const contOlY = M + 26 + STICKER_OL_ROW_MID18
  const noticeSpan = ROW * Math.max(1, noticeRows)
  const bottomSpan = ROW * 4
  const single = Math.max(0, Math.floor((maxPaidY - (firstOlY + noticeSpan + bottomSpan)) / STICKER_OL_ROW_MID18))
  const continuation = Math.max(0, Math.floor((maxPaidY - (contOlY + noticeSpan + bottomSpan)) / STICKER_OL_ROW_MID18))
  const first = Math.max(1, Math.floor((face - 24 - off - firstOlY) / STICKER_OL_ROW_MID18))
  const middle = Math.max(1, Math.floor((face - 24 - off - contOlY) / STICKER_OL_ROW_MID18))
  return { single, first, continuation, middle }
}

/**
 * R188/R189: ศักยภาพขั้นบีบสุด (ORDER LIST ช่องไฟ 22px + NOTICE ยุบเหลือ 1 แถว +
 * ตัด QR เหลือบรรทัด Thank You อย่างเดียว ล่าง [PAID] 44px + ขอบล่างกันตก 28px)
 * — ใช้เมื่อขั้นบีบยังลงดวงเดียวไม่ได้ ก่อนยอมแบ่งดวง · pure
 */
export function stickerPageOlCapacitiesSqueeze(
  offsetY = 0,
  faceH = STICKER_PX_H,
): { single: number; first: number; continuation: number; middle: number } {
  const off = clampFeedOffset(offsetY)
  const face = clampFaceHeight(faceH)
  // R189: ไม่มี QR แล้ว — จองแค่บรรทัด Thank You (baseline +38 + descent) กับขอบล่างปลอดภัย 28px
  const maxPaidY = face - 72 - off
  const firstOlY = M + 90 + ROW * 5
  const contOlY = M + 26 + STICKER_OL_ROW_SQUEEZE
  const noticeSpan = ROW * 1 // R188: บีบสุด = NOTICE แถวเดียวเสมอ
  const bottomSpan = ROW * 4
  const single = Math.max(0, Math.floor((maxPaidY - (firstOlY + noticeSpan + bottomSpan)) / STICKER_OL_ROW_SQUEEZE))
  const continuation = Math.max(0, Math.floor((maxPaidY - (contOlY + noticeSpan + bottomSpan)) / STICKER_OL_ROW_SQUEEZE))
  const first = Math.max(1, Math.floor((face - 24 - off - firstOlY) / STICKER_OL_ROW_SQUEEZE))
  const middle = Math.max(1, Math.floor((face - 24 - off - contOlY) / STICKER_OL_ROW_SQUEEZE))
  return { single, first, continuation, middle }
}

/**
 * R186/R187/R188/R189/R191 (Owner 2026-12-10): แปลงออเดอร์เป็นดวงพิมพ์ 1..N เป็นขั้นบันได ไม่ล้นดวง ไม่ตัดข้อความ
 * 1) ปกติ (แถวแรก 30/แถวต่อ 44 คลัสเตอร์ · ช่องไฟ 30 · มี QR): ลงดวงเดียวได้ = layout เดิมเป๊ะ
 * 2) กลาง 18px (33/48 · ช่องไฟ 28 · มี QR) → ยังไม่พอ ยุบ NOTICE เหลือ 1 แถวที่ 18px เท่าเดิม (R191)
 * 3) บีบ 17px (36/52 · ช่องไฟ 26 · มี QR) → ยุบ NOTICE เหลือ 1 แถวเช่นกัน (R191)
 * 4) บีบสุด (40/60 คลัสเตอร์ · ช่องไฟ 22/ตัว 15 · NOTICE 1 แถว · **ตัด QR** เหลือ Thank You ♥): ลงดวงเดียวขั้นสุดท้าย
 * 5) แบ่งดวงไร้รอยต่อ (ขั้นบีบสุด): ดวงต้น/กลางเต็มศักยภาพ + "(มีต่อดวงหน้า)" ·
 *    ดวงต่อ**ไม่มีโลโก้** มีบรรทัดเดียว "ORDER LIST ต่อ · {เลขท้าย}" แล้วเนื้อหาต่อทันที ·
 *    ส่วนท้าย+Thank You อยู่ดวงสุดท้ายเท่านั้น — **ห้ามล้นดวง ห้ามตัดข้อความ ห้ามยืดหน้า**
 * pure (drawList เป็น pure) · แต่ละดวงสูง = face เสมอ (batch พิมพ์ทีเดียวได้)
 */
export function stickerDrawPages(
  o: PrintOrderData,
  offsetY = 0,
  faceH = STICKER_PX_H,
  at: Date | number = Date.now(),
): StickerOp[][] {
  const off = clampFeedOffset(offsetY)
  const face = clampFaceHeight(faceH)
  const f = stickerFormFields(o, at)
  const capsN = stickerPageOlCapacities(f.noticeLines.length, off, face)
  if (f.orderListLines.length <= capsN.single) {
    return [buildStickerPageOps(f, f.orderListLines, { continuationHeader: false, withBottom: true, padToFour: true, tier: 'normal' }, off, face)]
  }
  // R190: ชั้นกลาง 18px ก่อนบีบ — ฟอนต์ใหญ่สุดที่ยังลงดวงเดียว (QR ยังอยู่)
  const midLines = packStickerLines(f.orderListSegs, ORDER_LIST_PER_LINE_MID18_CONT, ORDER_LIST_PER_LINE_MID18)
  const capsM = stickerPageOlCapacitiesMid18(f.noticeLines.length, off, face)
  if (midLines.length <= capsM.single) {
    return [buildStickerPageOps(f, midLines, { continuationHeader: false, withBottom: true, padToFour: false, tier: 'mid18' }, off, face)]
  }
  // R191: ยังไม่พอ → ยุบ NOTICE เหลือ 1 แถวที่ฟอนต์ 18px เดิม (แลก NOTICE กับขนาดตัวตามที่ Owner สั่ง)
  const capsM1 = stickerPageOlCapacitiesMid18(1, off, face)
  if (midLines.length <= capsM1.single) {
    return [buildStickerPageOps(f, midLines, { continuationHeader: false, withBottom: true, padToFour: false, tier: 'mid18n1' }, off, face)]
  }
  const compactLines = packStickerLines(f.orderListSegs, ORDER_LIST_PER_LINE_COMPACT_CONT, ORDER_LIST_PER_LINE_COMPACT)
  const capsC = stickerPageOlCapacitiesCompact(f.noticeLines.length, off, face)
  if (compactLines.length <= capsC.single) {
    return [buildStickerPageOps(f, compactLines, { continuationHeader: false, withBottom: true, padToFour: false, tier: 'compact' }, off, face)]
  }
  // R191: ยังไม่พอ → ยุบ NOTICE เหลือ 1 แถวที่ฟอนต์ 17px เดิม ก่อนร่วงไปบีบสุด 15px
  const capsC1 = stickerPageOlCapacitiesCompact(1, off, face)
  if (compactLines.length <= capsC1.single) {
    return [buildStickerPageOps(f, compactLines, { continuationHeader: false, withBottom: true, padToFour: false, tier: 'compactn1' }, off, face)]
  }
  const lines = packStickerLines(f.orderListSegs, ORDER_LIST_PER_LINE_SQUEEZE_CONT, ORDER_LIST_PER_LINE_SQUEEZE)
  const caps = stickerPageOlCapacitiesSqueeze(off, face)
  if (lines.length <= caps.single) {
    return [buildStickerPageOps(f, lines, { continuationHeader: false, withBottom: true, padToFour: false, tier: 'squeeze' }, off, face)]
  }
  const pages: StickerOp[][] = []
  let idx = 0
  while (idx < lines.length) {
    const remaining = lines.length - idx
    const isFirst = pages.length === 0
    const lastCap = isFirst ? caps.single : caps.continuation
    if (remaining <= lastCap || remaining <= 1) {
      // ดวงสุดท้ายของชุด: ส่วนท้าย+QR อยู่ที่นี่เท่านั้น (remaining<=1 = เคสขอบศักยภาพติดลบจาก offset ใหญ่)
      pages.push(buildStickerPageOps(f, lines.slice(idx), { continuationHeader: !isFirst, withBottom: true, padToFour: false, tier: 'squeeze' }, off, face))
      break
    }
    // ดวงต้น/กลาง: เต็มศักยภาพของดวงนั้น แต่เว้นอย่างน้อย 1 บรรทัดให้ดวงสุดท้ายเสมอ (ห้ามกลืนหมด)
    const capHere = isFirst ? caps.first : caps.middle
    const take = Math.max(1, Math.min(remaining - 1, capHere))
    pages.push(buildStickerPageOps(f, lines.slice(idx, idx + take), { continuationHeader: !isFirst, withBottom: false, padToFour: false, tier: 'squeeze' }, off, face))
    idx += take
  }
  return pages
}

/** layout ล้วน = ดวงแรกของ stickerDrawPages (ออเดอร์ทั่วไป = ดวงเดียวครบทั้งใบ — พฤติกรรมเดิมทุกประการ) */
export function stickerDrawList(o: PrintOrderData, offsetY = 0, faceH = STICKER_PX_H, at: Date | number = Date.now()): StickerOp[] {
  return stickerDrawPages(o, offsetY, faceH, at)[0]
}

/**
 * ความสูงหน้า PNG ของออเดอร์นี้ — R186: ทุกดวงสูง = face เสมอ (ไม่ยืดหน้าอีก · เนื้อหายาวแบ่งดวง)
 * ฟังก์ชันคงไว้เพื่อ caller เดิม (AdminPrintSettings/printService) — คืน stickerPageHeight เสมอ
 * (png ↔ SetPageSize ผูกกันเหมือนเดิม) · pure
 */
export function stickerContentPageHeight(
  o: PrintOrderData,
  offsetY = 0,
  faceH = STICKER_PX_H,
  at: Date | number = Date.now(),
): number {
  const off = clampFeedOffset(offsetY)
  const ops = stickerDrawList(o, off, faceH, at)
  const rect = ops.find((op): op is Extract<StickerOp, { kind: 'rect' }> => op.kind === 'rect')
  return rect ? rect.h : stickerPageHeight(off, faceH)
}
/**
 * R33 — ใบวัดฟีด (calibration ruler): เส้นขีดทุก 20px + ป้าย px/mm ทุก 100px
 * พิมพ์ด้วย offset = เสมอ 0 (วัดค่า raw ของเครื่อง) → "เส้นไหนตรงขอบบนดวงจริง = ค่าชดเชยฟีดที่ต้องใส่"
 * ระยะห่างเส้น 0→708 บนกระดาษ ≠ สูงดวงจริง = h_px เพี้ยน (คนละปัญหากับ offset)
 * pure = test ได้โดยไม่ต้องมี canvas
 */
export function calibrationDrawList(faceH = STICKER_PX_H): StickerOp[] {
  const ops: StickerOp[] = []
  const W = STICKER_PX_W
  const H = clampFaceHeight(faceH) // R34: ใบวัดวาดที่ความสูงหน้าปัจจุบัน → เส้นขอบล่าง = ขอบดวงที่ตั้งไว้ เทียบของจริงได้เลย
  for (let y = 0; y <= H - 1; y += 20) {
    const major = y % 100 === 0
    const edge = y === 0 || y >= H - 20
    ops.push({ kind: 'line', x1: 16, y1: y, x2: W - 16, y2: y, w: edge ? 5 : major ? 3 : 1 })
    if (major && y <= H - 80) {
      ops.push({ kind: 'text', x: 20, y: y + 18, text: `${y}px ≈ ${(y * 25.4 / 300).toFixed(1)}mm`, size: 16, weight: 700 })
    }
  }
  ops.push({ kind: 'line', x1: 0, y1: H - 1, x2: W, y2: H - 1, w: 6 })
  ops.push({ kind: 'text', x: W / 2, y: 354, text: '— ใบวัดฟีด (offset 0) —', size: 18, weight: 700, align: 'center' })
  ops.push({ kind: 'text', x: W / 2, y: H - 54, text: 'เส้นไหนตรงขอบบนดวง = ใส่เลขนั้นเป็นชดเชยฟีด', size: 16, align: 'center' })
  ops.push({ kind: 'text', x: W / 2, y: H - 30, text: '(บวก = เนื้อหาเลื่อนลง)', size: 15, align: 'center' })
  return ops
}


/** rasterize ops ลง canvas สูง pageH — เบราว์เซอร์จริงเท่านั้น (jsdom ไม่มี 2d ctx → throw ชัดเจน) */
async function rasterizeOps(ops: StickerOp[], pageH: number): Promise<string> {
  const canvas = document.createElement('canvas')
  canvas.width = STICKER_PX_W
  canvas.height = pageH
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas 2d ไม่พร้อมใช้งานใน environment นี้')

  let qrImg: HTMLImageElement | null = null
  if (ops.some((op) => op.kind === 'qr')) {
    let qrPng = ''
    try {
      const QR = await import('qrcode')
      qrPng = await QR.toDataURL('https://biteme-baby.com', { margin: 0, width: 197, errorCorrectionLevel: 'M' })
    } catch { qrPng = '' }
    if (qrPng) {
      qrImg = new Image()
      await new Promise<void>((resolve) => {
        if (!qrImg) return resolve()
        qrImg.onload = () => resolve()
        qrImg.onerror = () => resolve()
        qrImg.src = qrPng
      })
    }
  }

  for (const op of ops) {
    if (op.kind === 'rect') {
      ctx.fillStyle = op.fill || '#fff'
      ctx.fillRect(op.x, op.y, op.w, op.h)
    } else if (op.kind === 'line') {
      ctx.strokeStyle = '#000'
      ctx.lineWidth = op.w || 2
      ctx.beginPath()
      ctx.moveTo(op.x1, op.y1)
      ctx.lineTo(op.x2, op.y2)
      ctx.stroke()
    } else if (op.kind === 'text') {
      ctx.fillStyle = '#000'
      ctx.textAlign = op.align || 'left'
      ctx.textBaseline = 'alphabetic'
      const style = op.italic ? 'italic ' : ''
      const weight = op.weight != null ? String(op.weight) : 'normal'
      ctx.font = `${style}${weight} ${op.size}px ${op.family || 'Tahoma'}, sans-serif`
      // R51 (Owner: "ข้อความตัวเล็ก ... ทุกตัวอักษรเป็นตัวหนาหมด"): stroke ทุก op ก่อนทับ fill — หนาขึ้น ~size/14
      // R66 (Owner 2026-11-04): ยกเว้น 3 คำที่สั่ง "ไม่ต้องใส่สโตรค" = noStroke (BITE ME BABY · [ DELIVERY / CUSTOMER ] · SCAN FOR MORE)
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.strokeStyle = '#000'
      ctx.lineWidth = Math.max(1, Math.round(op.size / 14))
      if (op.noStroke !== true) ctx.strokeText(op.text, op.x, op.y)
      ctx.fillText(op.text, op.x, op.y)
    } else if (op.kind === 'qr') {
      if (qrImg && qrImg.naturalWidth > 0) {
        ctx.drawImage(qrImg, op.x, op.y, op.size, op.size)
      } else {
        ctx.strokeStyle = '#000'
        ctx.lineWidth = 2
        ctx.strokeRect(op.x, op.y, op.size, op.size)
        ctx.fillStyle = '#000'
        ctx.textAlign = 'center'
        ctx.font = '14px Tahoma, sans-serif'
        ctx.fillText('biteme-baby.com', op.x + op.size / 2, op.y + op.size / 2)
      }
    }
  }
  return canvas.toDataURL('image/png')
}

/** render สติกเกอร์เป็น dataURL PNG — R33: offsetY สะท้อน preview = รูปจริงที่จะยิงเข้าเครื่อง (รวมความสูงหน้า)
 *  R186: คืนเฉพาะดวงแรก (compat เดิม — ใบวัด/ตัวอย่างสั้น = ดวงเดียวอยู่แล้ว) · งานจริงใช้ renderStickerPngPages */
export async function renderStickerPng(o: PrintOrderData, offsetY = 0, faceH = STICKER_PX_H): Promise<string> {
  const off = clampFeedOffset(offsetY)
  const face = clampFaceHeight(faceH)
  const pages = stickerDrawPages(o, off, face)
  return await rasterizeOps(pages[0], face)
}

/** R186: render ทุกดวงของออเดอร์นี้เป็น PNG (สูง = face ทุกใบ — ส่งเข้า niimbotPrintStickers เป็น batch ได้ตรง ๆ) */
export async function renderStickerPngPages(o: PrintOrderData, offsetY = 0, faceH = STICKER_PX_H): Promise<string[]> {
  const off = clampFeedOffset(offsetY)
  const face = clampFaceHeight(faceH)
  const pages = stickerDrawPages(o, off, face)
  const out: string[] = []
  for (const page of pages) out.push(await rasterizeOps(page, face))
  return out
}

/** R33: render ใบวัดฟีด (offset คงที่ 0 = raw) — dataURL PNG 472×709 */
export async function renderCalibrationPng(faceH = STICKER_PX_H): Promise<string> {
  const face = clampFaceHeight(faceH)
  return await rasterizeOps(calibrationDrawList(face), face)
}
