// ============================================
// Bite Me Baby — R229: เทมเพลตสติกเกอร์ 2 สำหรับ POS โดยเฉพาะ (50×30 แนวตะแคง)
// ตามรูป Nimbot ที่ Owner แนบ (กระดาษ T50*30-230WHITE · Width 50mm · Height 30mm · Gap · Thermal)
// ทุกหมวดรายละเอียด "เหมือนเทมเพลต 1 เป๊ะ" — อ่านค่าจาก stickerFormFields จุดเดียวกัน
//   (Date/TIME · Mode · Service(ส่งที่บ้าน) · Shift · ORDER ID · ORDER LIST+แอดออน · NOTICE
//    [ DELIVERY / CUSTOMER ] Attn/Add · [ DELIVERY FEE ] คู่แถว TOTAL NET · [PAID] B/T·PROMPT PAY·CASH · QR)
// ต่างกันแค่ "กระดาษ+การวางหน้า": เนื้อหาแนวตั้ง (virtual 30mm กว้าง × 50mm ยาว) ถูกหมุน 90°
//   ลงผืนพิมพ์จริง 50×30 (591×354px @300dpi) — BITE ME BABY อยู่ขอบขวาตามรูปต้นแบบ
// เลือกอัตโนมัติ: เฉพาะออเดอร์ source_channel='POS' (isPosStickerOrder ใน printService)
// เนื้อหายาว = แบ่งดวงตามกฎเดิม (ไม่ตัดข้อความ/ไม่ลดฟอนต์กลางคัน) — planner ของตัวเองตามขนาดนี้
// ============================================
import type { PrintOrderData } from './printService'
import {
  stickerFormFields, packStickerLinesPx, wrapMeasuredText, defaultTextMeasurer,
  STICKER_SERVICE_LABELS, STICKER_SERVICE_KEYS, STICKER_PAID_OPTIONS,
  STICKER_SHIFT_LABELS, STICKER_SHIFT_KEYS, type TextMeasurer,
} from './stickerForm'
import type { StickerOp } from './stickerPng'

export const POS_STICKER_W_MM = 50
export const POS_STICKER_H_MM = 30
/** ผืนพิมพ์จริง 50×30 มม. @300dpi (round(mm*300/25.4) สูตรเดียวกับ lib niimbot) */
export const POS_PX_W = Math.round((POS_STICKER_W_MM * 300) / 25.4) // 591
export const POS_PX_H = Math.round((POS_STICKER_H_MM * 300) / 25.4) // 354
/** พื้นที่เนื้อหาแนวตั้งเสมือน (ก่อนหมุน) */
const VW = POS_PX_H // 354 (30 มม.)
const VH = POS_PX_W // 591 (50 มม.)
const M = 8 // R242: ขอบ 8px ทุกด้าน — พิมพ์ทั้งดวงห้ามตกขอบ
const ROW = 28 // R242: ช่องไฟระหว่างบรรทัด 26→28 อ่านออกง่ายขึ้น (วรรณยุกต์ไม่ชนแถวข้าง)
/** R240 (Owner live 2026-12-27): บันไดสเกลจากใหญ่สุดลงเล็กสุด — planner เลือกตัวแรกที่ลงดวงเดียวได้
 *  (ORDER LIST เหลือชื่อ+จำนวน · แถวราคาแยกบรรทัดแล้ว) 18px = เป้าหมายหลัก · 16 = เดิม (ถอยเมื่อยาวจริง) */
// R242: บันไดสเกล — เพิ่มชั้นกลาง 17px (เดิมกระโดด 18→16) + rowPx โปร่งขึ้นทุกชั้นเพื่ออ่านออก
// planner เลือกตัวแรกที่ลงดวงเดียวได้ (QR ย่อเหลือขั้นต่ำสแกนได้เมื่อที่เหลือน้อย — ดู buildPosPageOps)
const POS_PLAN_CANDIDATES = [
  { fontPx: 18, rowPx: 24, noticeFontPx: 17 },
  { fontPx: 17, rowPx: 23, noticeFontPx: 16 },
  { fontPx: 16, rowPx: 21, noticeFontPx: 15 },
] as const
const OL_ROW_PX = POS_PLAN_CANDIDATES[0].rowPx
const OL_FONT_PX = POS_PLAN_CANDIDATES[0].fontPx
const NOTICE_FONT_PX = POS_PLAN_CANDIDATES[0].noticeFontPx
const COL_X = M + 120
const CONT_X = M + 24
const FIRST_W = VW - M - COL_X
const CONT_W = VW - M - CONT_X
const QR_MIN = 55
/** R242 (Owner 2026-12-28): QR ใหญ่สุดเท่าที่ลงดวงได้ (เพดาน 92px) — planner จองขั้นต่ำสแกนได้ 55px ตัววาดขยายตามพื้นที่เหลือจริง */
const QR_MAX = 92

/** R242: กันตกขอบ — ฟอนต์ช่องค่าอิสระ ย่อเฉพาะช่องที่ยาวจริงให้พอดีคอลัมน์ ไม่ตัดตัวอักษร (ต่ำสุด 9px) */
function fitFontPx(text: string, basePx: number, maxWidthPx: number, measurer: TextMeasurer): number {
  const t = String(text ?? '')
  const maxW = Math.max(1, maxWidthPx)
  const w = measurer(t, basePx)
  if (!Number.isFinite(w) || w <= maxW) return basePx
  // R242 fix: ย่อพอดีคอลัมน์เสมอ — ไม่มีขั้นต่ำ 9px (ข้อความยาวมากที่ 9px ยังกว้างเกินผืน = ตกขอบตามภาพจริง)
  return Math.max(1, Math.floor(basePx * (maxW / w)))
}

const CIRCLE_ON = '●'
const CIRCLE_OFF = '○'

export interface PosStickerPlan {
  fontPx: number
  rowPx: number
  rows: string[]
  noticeLines: string[]
  noticeRows: number
  pages: number
  pageLines: string[][]
  hasQr: boolean
  hasThankYou: boolean
  bottomMode: 'qr' | 'thanks' | 'bare'
  padMinRows: boolean
}

export interface PosStickerPlanOpts {
  at?: Date | number
  measurer?: TextMeasurer
}

function posCapacities(noticeRows: number, bottomMode: 'qr' | 'thanks' | 'bare', rowPx: number = OL_ROW_PX): { single: number; first: number; continuation: number; middle: number } {
  const reserve = Math.round(VH * 0.05)
  const maxPaidY = bottomMode === 'qr' ? VH - reserve - 4 - QR_MIN - 14 : bottomMode === 'thanks' ? VH - 64 : VH - 18
  const firstOlY = M + 84 + ROW * 5
  const contOlY = M + 24 + rowPx
  const noticeSpan = ROW * Math.max(1, noticeRows)
  // R240: บล็อกราคาแยกบรรทัด (FEE→TOTAL→PAID) = ROW×5 แบบเทมเพลต 1
  const bottomSpan = ROW * 5
  const single = Math.max(0, Math.floor((maxPaidY - (firstOlY + noticeSpan + bottomSpan)) / rowPx))
  const continuation = Math.max(0, Math.floor((maxPaidY - (contOlY + noticeSpan + bottomSpan)) / rowPx))
  const first = Math.max(1, Math.floor((VH - 22 - firstOlY) / rowPx))
  const middle = Math.max(1, Math.floor((VH - 22 - contOlY) / rowPx))
  return { single, first, continuation, middle }
}

/** planner ของเทมเพลต 2 — กติกาเดียวกับเทมเพลต 1 (จบใบเดียวก่อน QR→Thank You→เปล่า · ไม่ไหวค่อยแบ่งดวง) */
export function planPosStickerLayout(o: PrintOrderData, opts: PosStickerPlanOpts = {}): PosStickerPlan {
  const at = opts.at ?? Date.now()
  const f = stickerFormFields(o, at)
  const measurer = opts.measurer ?? defaultTextMeasurer
  const noticeFor = (cand: (typeof POS_PLAN_CANDIDATES)[number]) => ({
    full: wrapMeasuredText(f.notice, measurer, cand.noticeFontPx, FIRST_W, 2),
    one: wrapMeasuredText(f.notice, measurer, cand.noticeFontPx, FIRST_W, 1),
  })
  const finishWith = (
    cand: (typeof POS_PLAN_CANDIDATES)[number],
    rows: string[],
    pageLines: string[][],
    noticeLines: string[],
    noticeRows: number,
    bottomMode: PosStickerPlan['bottomMode'],
  ): PosStickerPlan => ({
    fontPx: cand.fontPx,
    rowPx: cand.rowPx,
    rows,
    noticeLines,
    noticeRows,
    pages: pageLines.length,
    pageLines,
    hasQr: bottomMode === 'qr',
    hasThankYou: bottomMode === 'thanks',
    bottomMode,
    padMinRows: pageLines.length === 1,
  })
  const modes: PosStickerPlan['bottomMode'][] = ['qr', 'thanks', 'bare']
  // R240: ไล่บันไดสเกลใหญ่→เล็ก — ตัวแรกที่ลงดวงเดียวได้คือคำตอบ (ใหญ่สุดเท่าที่ลงได้)
  for (const cand of POS_PLAN_CANDIDATES) {
    const rowsForCand = packStickerLinesPx(f.orderListSegs, measurer, cand.fontPx, FIRST_W, CONT_W)
    const nf = noticeFor(cand)
    const linesFor = (nr: number) => (nr >= nf.full.length ? nf.full : nf.one)
    for (const mode of modes) {
      for (const nr of [...new Set([nf.full.length, 1])]) {
        if (rowsForCand.length <= posCapacities(nr, mode, cand.rowPx).single) {
          return finishWith(cand, rowsForCand, [rowsForCand], linesFor(nr), nr, mode)
        }
      }
    }
  }
  // ไม่ลงดวงเดียวที่สเกลใดเลย = แบ่งดวงที่สเกลใหญ่สุด (18px) ตามระบบเดิม
  const cand = POS_PLAN_CANDIDATES[0]
  const rows = packStickerLinesPx(f.orderListSegs, measurer, cand.fontPx, FIRST_W, CONT_W)
  const nf0 = noticeFor(cand)
  const finish = (pageLines: string[][], noticeRows: number, bottomMode: PosStickerPlan['bottomMode']): PosStickerPlan =>
    finishWith(cand, rows, pageLines, noticeRows >= nf0.full.length ? nf0.full : nf0.one, noticeRows, bottomMode)
  const capsQr = posCapacities(1, 'qr', cand.rowPx)
  const capsThanks = posCapacities(1, 'thanks', cand.rowPx)
  const capsBare = posCapacities(1, 'bare', cand.rowPx)
  const pageLines: string[][] = []
  let idx = 0
  let lastMode: PosStickerPlan['bottomMode'] = 'qr'
  while (idx < rows.length) {
    const remaining = rows.length - idx
    const isFirst = pageLines.length === 0
    const lastCapBare = isFirst ? capsBare.single : capsBare.continuation
    if (remaining <= lastCapBare || remaining <= 1) {
      const lastCapQr = isFirst ? capsQr.single : capsQr.continuation
      const lastCapThanks = isFirst ? capsThanks.single : capsThanks.continuation
      lastMode = remaining <= lastCapQr ? 'qr' : remaining <= lastCapThanks ? 'thanks' : 'bare'
      pageLines.push(rows.slice(idx))
      break
    }
    const capHere = isFirst ? capsQr.first : capsQr.middle
    const take = Math.max(1, Math.min(remaining - 1, capHere))
    pageLines.push(rows.slice(idx, idx + take))
    idx += take
  }
  return finish(pageLines, 1, lastMode)
}

export function describePosStickerPlan(plan: PosStickerPlan): string {
  return `POS50x30 · ORDER LIST ${plan.rows.length} บรรทัด · NOTICE ${plan.noticeRows} แถว · ${plan.pages} ดวง · ${plan.hasQr ? 'มี QR' : 'ไม่มี QR'}`
}

type VOp = StickerOp
function buildPosPageOps(
  f: ReturnType<typeof stickerFormFields>,
  olLines: string[],
  opts: { continuationHeader: boolean; withBottom: boolean; padMinRows: boolean },
  layout: { noticeLines: string[]; hasQr: boolean; hasThankYou: boolean; fontPx?: number; rowPx?: number; noticeFontPx?: number; measurer?: TextMeasurer },
): VOp[] {
  const ops: VOp[] = []
  const cx = VW / 2
  const mark = (on: boolean) => (on ? CIRCLE_ON : CIRCLE_OFF)
  const colonX = COL_X - 8
  // R240: ฟอนต์/ช่องไฟตามสเกลที่ planner เลือก (18 หลัก · 16 ถอย) — ค่าเริ่มต้น = สเกลหลัก
  const olFont = layout.fontPx ?? OL_FONT_PX
  const olRowH = layout.rowPx ?? OL_ROW_PX
  const noticeFont = layout.noticeFontPx ?? NOTICE_FONT_PX
  const body = 18 // R240: ค่าหลักทุกช่อง 16→18 (Date/ORDER ID/NOTICE/Attn/Add/ราคา)
  const measure = layout.measurer ?? defaultTextMeasurer // R242: วัดจริงชุดเดียวกับ planner
  let y: number
  if (opts.continuationHeader) {
    y = M + 20
    ops.push({ kind: 'text', x: M, y, text: `ORDER LIST ต่อ · ${f.orderId.slice(-3)}`, size: 16, weight: 700 })
    y += olRowH
  } else {
    ops.push({ kind: 'text', x: cx, y: M + 22, text: 'BITE ME BABY', size: 29, weight: 800, align: 'center', noStroke: true })
    ops.push({ kind: 'text', x: cx, y: M + 42, text: '" More Than Dellicious "', size: 13, align: 'center', family: 'Georgia', italic: true })
    ops.push({ kind: 'line', x1: M, y1: M + 48, x2: VW - M, y2: M + 48, w: 2 })
    y = M + 62
    ops.push({ kind: 'text', x: M, y, text: 'Date :', size: body, weight: 700 })
    ops.push({ kind: 'text', x: M + 66, y, text: f.date, size: body })
    ops.push({ kind: 'text', x: M + 186, y, text: 'TIME :', size: body, weight: 700 })
    ops.push({ kind: 'text', x: M + 250, y, text: f.time, size: body })
    y += ROW
    ops.push({ kind: 'text', x: cx, y, text: `${mark(f.modePreOrder)} Pre-Order   ${mark(f.modeSameDay)} Same Day`, size: 19, align: 'center' })
    y += ROW
    const svcTxt = STICKER_SERVICE_KEYS.map((k) => `${mark(f.service === k)} ${STICKER_SERVICE_LABELS[k]}`).join('   ')
    ops.push({ kind: 'text', x: cx, y, text: svcTxt, size: 19, align: 'center' })
    y += ROW
    const shiftTxt = STICKER_SHIFT_KEYS.map((k) => `${mark(f.shift === k)} ${STICKER_SHIFT_LABELS[k]}`).join('   ')
    ops.push({ kind: 'text', x: cx, y, text: shiftTxt, size: 19, align: 'center' })
    y += ROW
    ops.push({ kind: 'text', x: M, y, text: 'ORDER ID', size: body, weight: 700 })
    ops.push({ kind: 'text', x: colonX, y, text: ':', size: body, weight: 700 })
    ops.push({ kind: 'text', x: COL_X, y, text: f.orderId, size: fitFontPx(f.orderId, body, VW - M - COL_X, measure) }) // R242 กันตกขอบ
    y += ROW
  }
  const minRows = opts.padMinRows ? 4 : 1
  const olCount = Math.max(minRows, olLines.length)
  for (let i = 0; i < olCount; i++) {
    const ln = olLines[i] ?? ''
    if (i === 0 && !opts.continuationHeader) {
      ops.push({ kind: 'text', x: M, y, text: 'ORDER LIST', size: body, weight: 700 })
      ops.push({ kind: 'text', x: colonX, y, text: ':', size: body, weight: 700 })
    } else if (ln) {
      ops.push({ kind: 'text', x: M, y, text: ':', size: body, weight: 700 })
    }
    const valX = i === 0 && !opts.continuationHeader ? COL_X : CONT_X
    if (ln) ops.push({ kind: 'text', x: valX, y, text: ln, size: olFont })
    y += olRowH
  }
  if (!opts.withBottom) {
    ops.push({ kind: 'text', x: cx, y, text: '(มีต่อดวงหน้า)', size: 15, align: 'center' })
    return [{ kind: 'rect', x: 0, y: 0, w: VW, h: VH, fill: '#ffffff' }, ...ops] as VOp[]
  }
  const noticeToDraw = layout.noticeLines
  const noticeRowCount = Math.max(1, noticeToDraw.length)
  for (let i = 0; i < noticeRowCount; i++) {
    if (i === 0) {
      ops.push({ kind: 'text', x: M, y, text: 'NOTICE', size: body, weight: 700 })
      ops.push({ kind: 'text', x: colonX, y, text: ':', size: body, weight: 700 })
    } else {
      ops.push({ kind: 'text', x: M, y, text: ':', size: body, weight: 700 })
    }
    ops.push({ kind: 'text', x: COL_X, y, text: noticeToDraw[i] ?? '-', size: fitFontPx(noticeToDraw[i] ?? '-', noticeFont, VW - M - COL_X, measure) }) // R242 กันตกขอบ
    y += ROW
  }
  ops.push({ kind: 'line', x1: M, y1: y - 18, x2: VW - M, y2: y - 18, w: 2 })
  ops.push({ kind: 'text', x: M, y, text: '[ DELIVERY / CUSTOMER ]', size: 18, weight: 700, noStroke: true })
  y += ROW
  ops.push({ kind: 'text', x: M, y, text: 'Attn :', size: body, weight: 700 })
  ops.push({ kind: 'text', x: M + 70, y, text: f.attn, size: fitFontPx(f.attn, body, VW - M - (M + 70), measure) }) // R242 กันตกขอบ
  y += ROW
  ops.push({ kind: 'text', x: M, y, text: 'Add :', size: body, weight: 700 })
  ops.push({ kind: 'text', x: M + 60, y, text: f.add, size: fitFontPx(f.add, body, VW - M - (M + 60), measure) }) // R242 กันตกขอบ
  y += ROW
  ops.push({ kind: 'line', x1: M, y1: y - 18, x2: VW - M, y2: y - 18, w: 2 })
  // R240: แยกบรรทัดตามลำดับที่สั่ง — [ DELIVERY FEE ] ขึ้นก่อน → [ TOTAL NET ] → [PAID]
  //   (เดิม FEE ชิดขวาบรรทัดเดียวกับ TOTAL = ทับ/ชนกันตามภาพจริง)
  ops.push({ kind: 'text', x: M, y, text: '[ DELIVERY FEE ] :', size: body, weight: 700 })
  ops.push({ kind: 'text', x: M + 180, y, text: f.deliveryFee, size: fitFontPx(f.deliveryFee, body, VW - M - (M + 180), measure), weight: 700 }) // R242 กันตกขอบ
  y += ROW
  ops.push({ kind: 'text', x: M, y, text: '[ TOTAL NET ] :', size: body, weight: 700 })
  ops.push({ kind: 'text', x: M + 150, y, text: `${f.totalNet} THB`, size: fitFontPx(`${f.totalNet} THB`, body, VW - M - (M + 150), measure) }) // R242 กันตกขอบ
  y += ROW
  const paidTxt = `[PAID] : ${STICKER_PAID_OPTIONS.map((p) => `${mark(f.paid === p.key)} ${p.label}`).join('   ')}`
  ops.push({ kind: 'text', x: M, y, text: paidTxt, size: fitFontPx(paidTxt, 16, VW - 2 * M, measure), weight: 700 }) // R242 กันตกขอบ
  const contentBottom = y + 14
  if (!layout.hasQr && layout.hasThankYou) {
    ops.push({ kind: 'text', x: cx, y: contentBottom + 24, text: 'Thank You for love ♥', size: fitFontPx('Thank You for love ♥', 21, VW - 2 * M, measure), weight: 800, align: 'center', noStroke: true }) // R242: ขอบคุณใหญ่สุดที่ลงได้ + กึ่งกลาง
  } else if (layout.hasQr) {
    const reserve = Math.round(VH * 0.05)
    // R240: QR เพดาน 92→62px (สแกนได้พอ) — clamp ให้สอดคล้องกัน (เดิม min 64 > max 62 = ค้าง 64 เสมอ)
    let qrSize = Math.min(QR_MAX, Math.max(QR_MIN, Math.round(VH - reserve - contentBottom - 6)))
    let qrY = VH - reserve - qrSize
    if (qrY < contentBottom + 4) {
      const fit = Math.round(VH - reserve - (contentBottom + 4))
      if (fit >= QR_MIN) { qrSize = fit; qrY = VH - reserve - qrSize } else {
        qrY = contentBottom + 4
        const room = VH - qrY
        qrSize = room >= QR_MIN ? room : QR_MIN
      }
    }
    // R242 (Owner): QR + ข้อความขอบคุณใหญ่สุดเท่าที่ลงได้ และอยู่กึ่งกลางของบรรทัด/พื้นที่ของมัน
    // (เดิม QR ชิดซ้าย M + ข้อความเอียงขวาไม่สมดุล) — QR กึ่งกลางแนวนอนผืน, ข้อความกึ่งกลางใต้ QR เป็นกลุ่มเดียว
    const qrX = Math.round((VW - qrSize) / 2)
    ops.push({ kind: 'qr', x: qrX, y: qrY, size: qrSize })
    ops.push({ kind: 'text', x: cx, y: qrY + Math.round(qrSize * 0.42), text: 'SCAN FOR MORE', size: fitFontPx('SCAN FOR MORE', 19, VW - 2 * M, measure), weight: 800, align: 'center', noStroke: true })
    ops.push({ kind: 'text', x: cx, y: qrY + Math.round(qrSize * 0.8), text: 'Thank You for love !', size: fitFontPx('Thank You for love !', 16, VW - 2 * M, measure), align: 'center', family: 'Georgia', italic: true })
  }
  return [{ kind: 'rect', x: 0, y: 0, w: VW, h: VH, fill: '#ffffff' }, ...ops] as VOp[]
}

/**
 * หมุน ops แนวตั้ง (ผืน VW×VH) ลงผืนพิมพ์จริง POS_PX_W×POS_PX_H (50×30)
 * แปลง (vx, vy) → (px, py) = (VH-1-vy, vx) — ข้อความแนวตั้งในรูปต้นแบบ (Direction ขาขึ้น)
 * align: left ปลายแถวที่ (vx+วัดความกว้างข้อความ) ต้องแมปเป็นจุดเริ่มด้านล่างของแถวแนวตั้ง
 * (เก็บเฉพาะ text/line/rect/qr ตามโครง StickerOp — ความกว้างข้อความวัดด้วย measurer ชุดเดียวกัน)
 */
export function rotatePosOps(ops: VOp[], measurer: TextMeasurer = defaultTextMeasurer): StickerOp[] {
  const out: StickerOp[] = []
  for (const op of ops) {
    if (op.kind === 'rect') {
      out.push({ kind: 'rect', x: 0, y: 0, w: POS_PX_W, h: POS_PX_H, fill: op.fill || '#ffffff' })
    } else if (op.kind === 'line') {
      out.push({ kind: 'line', x1: VH - 1 - op.y1, y1: op.x1, x2: VH - 1 - op.y2, y2: op.x2, w: op.w })
    } else if (op.kind === 'qr') {
      // QR (vx,vy,size) -> (VH-1-vy-size, vx, size)
      out.push({ kind: 'qr', x: VH - 1 - op.y - op.size, y: op.x, size: op.size })
    } else if (op.kind === 'text') {
      const w = measurer(op.text, op.size)
      let vxStart = op.x
      if (op.align === 'center') vxStart = op.x - w / 2
      else if (op.align === 'right') vxStart = op.x - w
      out.push({
        kind: 'text',
        x: VH - 1 - op.y,
        y: vxStart + w,
        text: op.text,
        size: op.size,
        weight: op.weight,
        align: 'left',
        family: op.family,
        italic: op.italic,
        noStroke: op.noStroke,
      })
    }
  }
  return out
}

/** ทุกดวงของเทมเพลต 2 เป็น PNG แนวตั้ง VW×VH (ก่อนหมุน) — ใช้สร้าง HTML ภาพหมุนจริง */
export function posStickerVerticalPages(o: PrintOrderData, at: Date | number = Date.now(), measurer?: TextMeasurer): StickerOp[][] {
  const m = measurer ?? defaultTextMeasurer
  const f = stickerFormFields(o, at)
  const plan = planPosStickerLayout(o, { at, measurer: m })
  return plan.pageLines.map((lines, i) => buildPosPageOps(
    f, lines,
    { continuationHeader: i > 0, withBottom: i === plan.pageLines.length - 1, padMinRows: plan.padMinRows },
    // R240: ส่งสเกลที่ planner เลือกให้ตัววาดใช้จริง (เดิมวาดตายตัว 17px ไม่ตรงแผน)
    { noticeLines: plan.noticeLines, hasQr: plan.hasQr, hasThankYou: plan.hasThankYou, fontPx: plan.fontPx, rowPx: plan.rowPx, noticeFontPx: plan.fontPx === 18 ? 17 : plan.fontPx === 17 ? 16 : 15, measurer: m }, // R242: measurer ชุดเดียวกับ planner
  ) as StickerOp[])
}

/** ดวงพิมพ์จริงของเทมเพลต 2 (ops บนผืน 50×30 แล้ว — พร้อม rasterize/เทสต์ขอบ) */
export function posStickerDrawPages(o: PrintOrderData, at: Date | number = Date.now(), measurer?: TextMeasurer): StickerOp[][] {
  const m = measurer ?? defaultTextMeasurer
  return posStickerVerticalPages(o, at, m).map((ops) => rotatePosOps(ops, m))
}

/** ดวงแรกของเทมเพลต 2 (compat/เทสต์) */
export function posStickerDrawList(o: PrintOrderData, at?: Date | number, measurer?: TextMeasurer): StickerOp[] {
  return posStickerDrawPages(o, at ?? Date.now(), measurer)[0]
}

/**
 * R233 (Owner live-test photo 2026-12-26): ตัววาด PNG ของเทมเพลต 2 ต้อง
 * "หมุนตัวอักษรจริง" ไม่ใช่แค่หมุนตำแหน่ง — เดิม rotatePosOps แปลงจุดปลาย
 * ข้อความแล้ววาดตัวตั้งตรงแนวนอนทับกัน อ่านแนวตั้งไม่ได้ (ภาพสดพิสูจน์) และ
 * ทาง HTML (QZ/dialog) ยังหมุน -90° ผ่าน CSS ซึ่งเครื่องพิมพ์/ไดรเวอร์บางตัว
 * ไม่รองรับ/บีบรูป → แก้สองทางให้ใช้ภาพหมุนจริงชุดเดียวกัน:
 * 1) rasterize: วาดบนcanvas แนวตั้ง VW×VH แล้ว rotate(-90°) ทั้งผืนก่อนส่งเครื่อง
 *    (ทิศเดียวกับ HTML เดิม rotate(-90deg) — ตัวอ่านต้องตะแคงสติกเกอร์ตามแบบ)
 * 2) HTML: ใช้ PNG หมุนแล้ว (ไฟล์รูปที่ render เอง) วางเต็มหน้า 50×30 ไม่พึ่ง CSS rotate
 * rotatePosOps คงไว้เพื่อ compat/เทสต์ขอบ (ไม่ใช้ในทางพิมพ์จริงอีก)
 */
async function rasterizePosOps(ops: StickerOp[]): Promise<string> {
  const canvas = document.createElement('canvas')
  /** R233: วาดแนวตั้งก่อนหมุน — ops ที่ส่งเข้ามายังเป็นพิกัดแนวตั้ง (VW×VH) */
  canvas.width = VW
  canvas.height = VH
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
  // R233: หมุนทั้งผืน -90° (ทิศเดียวกับ CSS rotate(-90deg) เดิม) → ภาพจริง 591×354
  // ตัวอักษรหมุนตามทั้งบรรทัด ไม่ซ้อน ไม่แตก — ตรงรูปต้นแบบ Nimbot แนวตะแคง
  const out = document.createElement('canvas')
  out.width = POS_PX_W
  out.height = POS_PX_H
  const octx = out.getContext('2d')
  if (!octx) throw new Error('canvas 2d ไม่พร้อมใช้งานใน environment นี้')
  octx.fillStyle = '#fff'
  octx.fillRect(0, 0, POS_PX_W, POS_PX_H)
  octx.translate(POS_PX_W, 0)
  octx.rotate(Math.PI / 2)
  octx.drawImage(canvas, 0, 0)
  return out.toDataURL('image/png')
}

/** render ทุกดวงของเทมเพลต 2 เป็น PNG 591×354 (ส่งเข้า niimbotPrintStickers ด้วย pageSizePx 50×30) */
export async function renderPosStickerPngPages(
  o: PrintOrderData,
  at: Date | number = Date.now(),
  measurer?: TextMeasurer,
): Promise<string[]> {
  const pages = posStickerVerticalPages(o, at, measurer ?? undefined)
  const out: string[] = []
  for (const page of pages) out.push(await rasterizePosOps(page))
  return out
}

function esc(s: unknown): string {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/**
 * HTML ของเทมเพลต 2 (ทาง QZ/dialog) — @page 50×30mm แนวตะแคง
 * R233: ใช้ PNG หมุนจริงชุดเดียวกับบลูทูธ (renderPosStickerPngPages) วางเต็มหน้า
 * ไม่หมุนด้วย CSS อีก — ไดรเวอร์/QZ บางตัวไม่รองรับ CSS rotate หรือบีบรูปจนตัวแตก
 * (ภาพสด Owner: ตัวอักษรซ้อนอ่านไม่ได้) · fallback โค้ดเดิมคงไว้เมื่อ render ภาพไม่ได้
 * (เนื้อหาตัวหนังสือยังอยู่ให้พิมพ์ได้แบบอ่านออกบนกระดาษยาว — ไม่เงียบ)
 */
export async function buildPosStickerHtml(o: PrintOrderData, at: Date | number = Date.now()): Promise<string> {
  try {
    const pngs = await renderPosStickerPngPages(o, at)
    if (pngs.length > 0 && pngs.every((p) => typeof p === 'string' && p.startsWith('data:image/'))) {
      const sheets = pngs.map((p) => `<div class="sheet"><img class="posimg" src="${p}" alt="สติกเกอร์ POS"></div>`).join('<div style="page-break-after: always"></div>')
      return `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>สติกเกอร์ POS ${esc(o.order_number)}</title><style>
  @page { size: ${POS_STICKER_W_MM}mm ${POS_STICKER_H_MM}mm; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; }
  .sheet { width: ${POS_STICKER_W_MM}mm; height: ${POS_STICKER_H_MM}mm; overflow: hidden; }
  .posimg { display: block; width: 100%; height: 100%; }
  </style></head><body>${sheets}</body></html>`
    }
  } catch { /* ตกไปทางข้อความเดิมด้านล่าง — พิมพ์ยังเดินหน้า ห้ามเงียบ */ }
  let qrImg = ''
  try {
    const QR = await import('qrcode')
    qrImg = await QR.toDataURL('https://biteme-baby.com', { margin: 0, width: 240, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } })
  } catch { /* offline = โชว์ URL ตรง */ }
  const f = stickerFormFields(o, at)
  const plan = planPosStickerLayout(o, { at })
  const mark = (on: boolean) => (on ? CIRCLE_ON : CIRCLE_OFF)
  const svcTxt = STICKER_SERVICE_KEYS.map((k) => `${mark(f.service === k)} ${STICKER_SERVICE_LABELS[k]}`).join('   ')
  const shiftTxt = STICKER_SHIFT_KEYS.map((k) => `${mark(f.shift === k)} ${STICKER_SHIFT_LABELS[k]}`).join('   ')
  const paidTxt = `[PAID] : ${STICKER_PAID_OPTIONS.map((p) => `${mark(f.paid === p.key)} ${p.label}`).join('   ')}`
  const qrBlock = qrImg ? `<img src="${qrImg}" alt="QR">` : `<div class="ph">biteme-baby.com</div>`
  const pageFor = (lines: string[], i: number) => {
    const cont = i > 0
    const last = i === plan.pageLines.length - 1
    const head = cont
      ? `<div class="f"><b>ORDER LIST ต่อ · ${esc(f.orderId.slice(-3))}</b></div>`
      : `<p class="brand">BITE ME BABY</p><p class="tag">" More Than Dellicious "</p><hr class="rule">` +
        `<div class="dtrow"><span><b>Date :</b> ${esc(f.date)}</span><span><b>TIME :</b> ${esc(f.time)}</span></div>` +
        `<div class="opts"><span>${mark(f.modePreOrder)} Pre-Order</span><span>${mark(f.modeSameDay)} Same Day</span></div>` +
        `<div class="opts">${esc(svcTxt)}</div><div class="opts">${esc(shiftTxt)}</div>` +
        `<div class="f col"><b>ORDER ID<i>:</i></b><span>${esc(f.orderId)}</span></div>`
    const ol = lines.map((ln, li) => (li === 0 && !cont
      ? `<div class="f col"><b>ORDER LIST<i>:</i></b><span>${esc(ln)}</span></div>`
      : `<div class="f col cont"><b>:</b><span>${esc(ln)}</span></div>`)).join('')
    if (!last) return `${head}${ol}<div class="opts"><span>(มีต่อดวงหน้า)</span></div>`
    const notice = plan.noticeLines.map((ln, ni) => (ni === 0
      ? `<div class="f col"><b>NOTICE<i>:</i></b><span>${esc(ln)}</span></div>`
      : `<div class="f col cont"><b>:</b><span>${esc(ln)}</span></div>`)).join('')
    const bottom = plan.bottomMode === 'qr'
      ? `<div class="qrwrap">${qrBlock}<div class="qrtext"><div class="scan">SCAN FOR MORE</div><div class="ty">Thank You for love !</div></div></div>`
      : plan.bottomMode === 'thanks' ? `<div class="scan" style="text-align:center">Thank You for love ♥</div>` : ''
    // R240: แยกแถวราคา — DELIVERY FEE ขึ้นก่อน → TOTAL NET → PAID (เดิมบรรทัดเดียวกันทับกัน)
    return `${head}${ol}${notice}<hr class="rule"><div class="sec">[ DELIVERY / CUSTOMER ]</div>` +
      `<div class="f nat"><b>Attn :</b><span>${esc(f.attn)}</span></div>` +
      `<div class="f nat"><b>Add :</b><span>${esc(f.add)}</span></div><hr class="rule">` +
      `<div class="f totrow"><b>[ DELIVERY FEE ] :</b><span class="fee">${esc(f.deliveryFee)}</span></div>` +
      `<div class="f totrow"><b>[ TOTAL NET ] :</b><span>${esc(f.totalNet)} THB</span></div>` +
      `<div class="paid">${esc(paidTxt)}</div>${bottom}`
  }
  const sheets = plan.pageLines.map((lines, i) => `<div class="sheet"><div class="box">${pageFor(lines, i)}</div></div>`).join('<div style="page-break-after: always"></div>')
  return `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>สติกเกอร์ POS ${esc(o.order_number)}</title><style>
  @page { size: ${POS_STICKER_W_MM}mm ${POS_STICKER_H_MM}mm; margin: 0.6mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Tahoma', 'Leelawadee UI', sans-serif; font-size: 6px; color: #000; line-height: 1.1; }
  .sheet { width: 48.8mm; height: 28.8mm; overflow: hidden; display: flex; align-items: center; justify-content: center; }
  .box { width: 28.8mm; height: 48.8mm; transform: rotate(-90deg); transform-origin: center; flex: 0 0 auto; overflow: hidden; padding: 1mm; }
  .brand { text-align: center; font-size: 9px; font-weight: 800; margin: 0; }
  .tag { text-align: center; font-family: Georgia, serif; font-style: italic; font-size: 5.4px; margin: .2px 0 .4px; }
  hr.rule { border: 0; border-top: 1.2px solid #000; margin: .5px 0; }
  .dtrow { display: flex; justify-content: space-between; margin: .3px 0; font-size: 6.2px; }
  .opts { display: flex; justify-content: center; gap: 4px; margin: .3px 0; font-size: 7px; white-space: nowrap; }
  .f { display: flex; margin: .3px 0; font-size: 6px; }
  .f.col b { flex: 0 0 12mm; display: flex; justify-content: space-between; }
  .f.col b i { font-style: normal; }
  .f.col.cont b { flex: 0 0 auto; }
  .f > span { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; }
  .f.nat b { flex: 0 0 auto; margin-right: 2px; }
  .f.totrow { justify-content: flex-start; }
  .f.totrow .fee { flex: 0 0 auto; font-weight: 700; margin-left: 6px; }
  .sec { font-size: 6.4px; font-weight: 700; margin: .3px 0; }
  .paid { margin: .3px 0; font-size: 6px; font-weight: 700; white-space: nowrap; }
  .qrwrap { display: flex; gap: 1mm; align-items: center; margin-top: .4px; }
  .qrwrap { justify-content: center; } /* R242: กลุ่ม QR+ข้อความกึ่งกลาง */
  .qrwrap img { width: 9mm; height: 9mm; display: block; }
  .qrwrap .ph { width: 9mm; height: 9mm; border: 1px dashed #000; display: flex; align-items: center; justify-content: center; font-size: 4px; word-break: break-all; }
  .qrtext { flex: 1; text-align: center; }
  .scan { font-weight: 800; font-size: 6.6px; white-space: nowrap; }
  .ty { font-family: Georgia, serif; font-style: italic; font-size: 5.6px; margin-top: 1px; }
  .box *:not(.brand):not(.sec):not(.scan) { -webkit-text-stroke: 0.3px #000; paint-order: stroke fill; }
  </style></head><body>${sheets}</body></html>`
}



