// Bite Me Baby — R30: วาดสติกเกอร์ 40×60 เป็น PNG (canvas · 300dpi = 472×709)
// R66 (Owner 2026-11-04): ช่องไฟระหว่างบรรทัดเท่ากัน (ROW คงที่) · ORDER LIST = block 4 แถวคงที่
//   (ป้าย + เว้นว่าง 3) · ไม่ใส่สโตรค 3 คำ: BITE ME BABY · [ DELIVERY / CUSTOMER ] · SCAN FOR MORE
//   · เว้นว่างด้านล่าง ~5% ของหน้า (QR จบเหนือขอบล่าง 5% — "เหลือที่ว่างด้านล่าง 15%→5%")
// R186 (Owner 2026-12-10): ห้ามล้นดวง — เนื้อหายาวแบ่งดวงถัดไปเป็นระบบ (stickerDrawPages)
//   หน้าไม่ยืด (ยกเลิก R184 page-growth) · NOTICE ยุบแถวเดียวเมื่อสั้น
// R193 (Owner 2026-12-10): รวมตรรกะสเกล/แบ่งดวงเป็น planner เดียว (planStickerLayout) —
//   วัดความกว้างจริงด้วย TextMeasurer เลือกสเกลใหญ่สุด (+ยุบ NOTICE ก่อนลดตัว) ที่ลงดวงได้
//   ลบ 6 tiers/4 capacities เดิม — HTML (printService) ใช้ planner เดียวกัน ห้ามคำนวณซ้ำ
// R194 (Owner 2026-12-10): พิมพ์จริงออกมาขนาดเท่าเดิม (19px) → สั่งลองฟอนต์ ORDER LIST = 20px
//   เท่าฟอนต์ ORDER ID และ "ไม่ต้องลดขนาด" — ล็อกสเกลเดียว 20px เนื้อหายาวแบ่งดวงแทนการลดตัว
//   (312 ที่ 20px = 7 บรรทัด เกินโควตาใบเดียว 6 → 2 ดวง โดยดวงท้ายมี QR เต็ม) · HTML = body 7.5px
//   ซึ่งเท่าฟอนต์ ORDER ID ของ HTML อยู่แล้ว (สเกล 1 เดียว)
// ทาง Web Bluetooth รับ "รูป" (fetch → rasterize ในไลบรารี) → วาดเทมเพลตเป็นภาพแทน HTML
// layout = pure stickerDrawList (test ได้โดยไม่ต้องมี canvas) + executor (jsdom ไม่มี ctx → throw)
import type { PrintOrderData } from './printService'
import {
  stickerFormFields,
  packStickerLinesPx,
  wrapMeasuredText,
  defaultTextMeasurer,
  STICKER_SERVICE_LABELS,
  STICKER_SERVICE_KEYS,
  STICKER_PAID_OPTIONS,
  STICKER_SHIFT_LABELS,
  STICKER_SHIFT_KEYS,
  type StickerFormFields,
  type TextMeasurer,
} from './stickerForm'

/** วงกลมติ๊ก/ไม่ติ๊ก — ● = อันที่ตรงกับออเดอร์นี้ (แบบ Owner วาดทุกช่องเป็น ○ ไว้ก่อน) */
const CIRCLE_ON = '●'
const CIRCLE_OFF = '○'

export const STICKER_PX_W = 472 // 40mm @300dpi
export const STICKER_PX_H = 709 // 60mm @300dpi
// R240-fixed: M คง 16 (ขอบเดิมพิสูจน์บนเครื่องจริงแล้ว — ลดขอบเสี่ยงพิมพ์ล้นขอบดวง)
const M = 16
/** R66: ช่องไฟระหว่างบรรทัดเท่ากัน — ระยะแนวตั้งคงที่ทุกแถวข้อความ (px @300dpi)
 *  R240-fixed: ROW คง 30 (จังหวะพิสูจน์แล้วบนกระดาษจริง) — ใหญ่ขึ้นด้วยฟอนต์ 22 + OL สั้นลง ไม่ใช่ช่องไฟ */
const ROW = 30
/** R66: เว้นว่างด้านล่าง ~5% ของความสูงหน้า (709 → 35px ≈ 3 มม.) ตามคำสั่ง Owner "15%→5%" */
export const STICKER_BOTTOM_PCT = 0.05
/** R66: ORDER LIST จองขั้นต่ำ 4 แถว (ป้าย 1 แถว + เว้นว่างต่อ 3 บรรทัด) · R184: เนื้อหายาวกว่านั้นใช้แถวเพิ่มตามจริง (ไม่ตัด) */
const ORDER_LIST_ROWS = 4

/** R193: geometry กลางของ planner + ตัววาด (px @300dpi) — ค่าทั้งหมดderiveจาก M/W ชุดเดียว
 *  คอลัมน์ค่าแถวแรก (หลังป้าย) x = M+170 · แถวต่อเริ่มติด ':' x = M+36 · ขอบขวาสุด = W−M */
const COL_X = M + 170
const CONT_COL_X = M + 36
const RIGHT_X = STICKER_PX_W - M
const FIRST_VALUE_W = RIGHT_X - COL_X // 278 — แถวแรกหลังป้าย ORDER LIST : (R240: M=12)
const CONT_VALUE_W = RIGHT_X - CONT_COL_X // 412 — แถวต่อติด ':' (R240: M=12)
const NOTICE_VALUE_W = FIRST_VALUE_W // NOTICE อยู่คอลัมน์ค่าเดียวกับแถวแรก
const NOTICE_FONT_PX = 21 // R240: NOTICE วาดเท่าฟอนต์หลัก (เดิม 19)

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
 * R186/R193: วาด 1 ดวงจากข้อมูลที่ planner วางแผนมาแล้ว (planStickerLayout — ห้ามตัดสินใจสเกล
 * หรือแบ่งดวงที่นี่ซ้ำ) — ประเภทดวงกำหนดหัว/ท้าย:
 * - full header (ดวงแรก/ดวงเดียว): Date·Mode·Service·Shift + ORDER ID
 * - continuation header (ดวงต่อ): **ไม่มีโลโก้** — บรรทัดเดียว "ORDER LIST ต่อ · {เลขท้าย}" แล้ว ORDER LIST ต่อทันที
 * - withBottom (ดวงสุดท้าย/ดวงเดียว): NOTICE(ตามแผน)→ลูกค้า→ยอด→จ่าย→QR (หรือ Thank You ♥ ถ้าแผนไม่มี QR)
 * - ไม่ withBottom (ดวงต้น/กลาง): เครื่องหมาย "(มีต่อดวงหน้า)" แทนส่วนท้าย+QR
 * หน้าคงที่ = face เสมอ (R186: เลิกยืดหน้าแบบ R184 — กระดาษตัดดวงล้นไปดวงถัดไปเป็นแถบเทา)
 */
/**
 * R194 (Owner 2026-12-10): "ฟอนต์ ORDER LIST เท่าฟอนต์ ORDER ID ไม่ต้องลดขนาด" —
 * สเกลเดียวตายตัว 20px (= ขนาดตัวอักษร ORDER ID/ป้ายทุกช่อง) · HTML แปลงเป็น 7.5px ×scale
 * R196 (Owner 2026-12-10, ทางเลือก A): ที่ค่าตั้งเครื่องร้านจริง (ชดเชย 70/หน้าดวง 670)
 * พื้นที่พิมพ์เหลือ 600px ทำให้โควตาใบเดียวแบบเปล่าเหลือ 5 บรรทัด — 312 (7 บรรทัด) แบ่ง 2 ดวง
 * ทั้งที่ R195 ควรจบใบเดียว · Owner เลือกลดเฉพาะช่องไฟแถว ORDER LIST 30→24px (ฟอนต์คง 20px
 * ไม่แตะค่าตั้งเครื่อง) ⇒ โควตาเปล่าที่ 70/670 เพิ่มเป็น 7 บรรทัด พอดี 312 จบใบเดียว
 * (ช่องไฟ 24px กับตัว 20px = 1.2 เท่า — ไทยสระบน/ล่างอาจแน่น ต้องดูพิมพ์จริงตัดสิน)
 */
export const STICKER_PLAN_CANDIDATES = [
  // R240 (Owner live 2026-12-27 "ฟอนต์และทุกอย่างให้ใหญ่สุดเท่าที่จะใหญ่ได้ในสติกเกอร์ดวงเดียว"):
  //   ลำดับจากใหญ่สุดลงเล็กสุด — planner เลือกตัวแรกสุดที่เนื้อหาลงดวงเดียวได้
  //   (ORDER LIST เหลือชื่อ+จำนวนสั้นลงมาก + แถวราคาแยกบรรทัดแล้ว)
  //   22px = เป้าหมายหลักของออเดอร์ปกติ · 20/18 = บันไดถอยเฉพาะออเดอร์ยาวจริง (ยังใหญ่เท่า/ดีกว่าเดิม)
  //   scale = fontPx/22 (HTML แปลงเป็น CSS px ผ่าน fontPxForScale ชุดเดียว — ดู printService)
  // R240-fixed: คง candidates เดิมเป๊ะ (test สัญญา R190/R191 อ่านค่านี้) — planner ขยายล่างแทน
  { scale: 1, fontPx: 22, rowPx: 25, qr: true },
] as const
/** R193: ชุด geometry ที่ planner ต้องการ — ค่าเริ่มต้น = PNG จริง (HTML ส่งค่าของตัวเองมา) */
export interface StickerPlanOpts {
  faceH?: number
  offsetY?: number
  at?: Date | number
  measurer?: TextMeasurer
  firstWidthPx?: number
  contWidthPx?: number
  noticeWidthPx?: number
  noticeFontPx?: number
  /** แปลงฟอนต์ px ของสเกลเป็นขนาดที่ measurer ของทางนั้นใช้วัด (PNG = ตัวตน · HTML = 7.5×scale) */
  fontPxForScale?: (scale: number, pixelFontPx: number) => number
}
/**
 * R195 (Owner 2026-12-10): โหมดจบของดวงสุดท้าย/ดวงเดียว — เรียงจากดีสุดไปประหยัด:
 * - 'qr': มีบล็อก QR + SCAN FOR MORE เต็ม (มาตรฐาน)
 * - 'thanks': ตัด QR เหลือบรรทัด "Thank You for love ♥" หลัง [PAID] (ประหยัด 1 ดวงเมื่อเนื้อหายาว)
 * - 'bare': ตัด QR และ Thank You ด้วย จบที่ [PAID] เลย (ประหยัดสุดเมื่อยาวใกล้ขอบ)
 */
export type StickerBottomMode = 'qr' | 'thanks' | 'bare'

/**
 * R193/R195: ผลวางแผน layout ของออเดอร์นี้ (PNG/HTML อ่านชุดเดียวกัน) —
 * scale/fontPx/rowPx = สเกลที่เลือก (R195: 20px ตายตัว) · rows = เส้น ORDER LIST ทั้งออเดอร์
 * (วัดจริงที่สเกลนั้น) · noticeRows/noticeLines = NOTICE ที่จะวาด · pages/pageLines = แบ่งดวงแล้ว
 * bottomMode/hasQr/hasThankYou = วิธีจบดวงท้ายที่แผนเลือก (QR ก่อน → Thank You → เปล่า)
 */
export interface StickerPlan {
  scale: number
  fontPx: number
  rowPx: number
  rows: string[]
  noticeRows: number
  pages: number
  hasQr: boolean
  hasThankYou: boolean
  bottomMode: StickerBottomMode
  notes: string[]
  noticeLines: string[]
  pageLines: string[][]
  padToFour: boolean
}

function buildStickerPageOps(
  f: StickerFormFields,
  olLines: string[],
  opts: { continuationHeader: boolean; withBottom: boolean; padToFour: boolean },
  layout: { fontPx: number; rowPx: number; noticeLines: string[]; hasQr: boolean; hasThankYou: boolean },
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
  // R193: เมตริกบล็อก ORDER LIST มาจากแผนที่ planner เลือกแล้ว (แถวอื่นคง ROW=30)
  const olRowH = layout.rowPx
  const olFont = layout.fontPx

  let y: number
  if (opts.continuationHeader) {
    // R187 (Owner 2026-12-10): ดวงต่อไร้โลโก้ — ไม่มี BITE ME BABY/สโลแกน/ORDER ID เต็มแถว
    // เหลือบรรทัดเดียวบอกว่าต่อจากดวงไหน แล้ว ORDER LIST ต่อทันที (อ่านต่อเนื่องเหมือนใบเดียว)
    y = M + 26
    ops.push({ kind: 'text', x: M, y, text: `ORDER LIST ต่อ · ${f.orderId.slice(-3)}`, size: 17, weight: 700 })
    y += olRowH
  } else {
    // R66 (Owner): ไม่ใส่สโตรค 3 คำ — BITE ME BABY · [ DELIVERY / CUSTOMER ] · SCAN FOR MORE = fill อย่างเดียว
    // R240 (Owner live 2026-12-27): ขยายทุกช่องให้ใหญ่สุดในดวงเดียว — brand 34→38 · tag 16→18 · ค่าหลัก 20→22
    ops.push({ kind: 'text', x: cx, y: M + 30, text: 'BITE ME BABY', size: 38, weight: 800, align: 'center', noStroke: true })
    ops.push({ kind: 'text', x: cx, y: M + 60, text: '" More Than Dellicious "', size: 18, align: 'center', family: 'Georgia', italic: true })
    // R240-fixed: เส้นคั่น 1 ที่ M+66 (เดิม M+68 ชนแถบตัวอักษร Date 22px: top = M+68 พอดี)
    ops.push({ kind: 'line', x1: M, y1: M + 66, x2: W - M, y2: M + 66, w: 2 })

    // R73 (Owner 2026-11-05): ทุกบรรทัดก่อน QR ห่างกันคงที่ ROW ทุกแถว (brand → [PAID]
    //   เข้าตารางเดียวกัน · เดิม tag/Date เริ่มนอกจังหวะ = ช่องไฟไม่เท่ากัน)
    y = M + 90 // Date (แถวที่ 3 ของตาราง — brand M+30 · tag M+60 · Date M+90)
    // Date : …            TIME : …
    ops.push({ kind: 'text', x: M, y, text: 'Date :', size: 22, weight: 700 })
    ops.push({ kind: 'text', x: M + 84, y, text: f.date, size: 22 })
    ops.push({ kind: 'text', x: M + 244, y, text: 'TIME :', size: 22, weight: 700 })
    ops.push({ kind: 'text', x: M + 322, y, text: f.time, size: 22 })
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
    ops.push({ kind: 'text', x: M, y, text: 'ORDER ID', size: 22, weight: 700 })
    ops.push({ kind: 'text', x: colonX, y, text: ':', size: 22, weight: 700 })
    ops.push({ kind: 'text', x: colX, y, text: f.orderId, size: 22 })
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
      ops.push({ kind: 'text', x: M, y, text: 'ORDER LIST', size: 22, weight: 700 })
      ops.push({ kind: 'text', x: colonX, y, text: ':', size: 22, weight: 700 })
    } else if (ln) {
      ops.push({ kind: 'text', x: M, y, text: ':', size: 22, weight: 700 })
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
  // NOTICE : … — R193: เส้น NOTICE มาจาก planner (วัดจริง 1-2 แถวตามที่แผนเลือก) ·
  // R186: สั้น/ว่าง = แถวเดียว ไม่จองแถวที่ 2 ทิ้ง
  const noticeToDraw = layout.noticeLines
  const noticeRowCount = Math.max(1, noticeToDraw.length)
  for (let i = 0; i < noticeRowCount; i++) {
    if (i === 0) {
      ops.push({ kind: 'text', x: M, y, text: 'NOTICE', size: 22, weight: 700 })
      ops.push({ kind: 'text', x: colonX, y, text: ':', size: 22, weight: 700 })
    } else {
      ops.push({ kind: 'text', x: M, y, text: ':', size: 22, weight: 700 })
    }
    ops.push({ kind: 'text', x: colX, y, text: noticeToDraw[i] ?? '-', size: NOTICE_FONT_PX })
    y += ROW
  }
  // เส้นคั่น 2 — R73: กลางช่องว่างก่อน [ DELIVERY / CUSTOMER ] (size 21)
  //   (เดิม y−15 = ตกลงกลางตัวอักษรแถวถัดไป = ทับคำว่า delivery)
  ops.push({ kind: 'line', x1: M, y1: y - 21 - 2, x2: W - M, y2: y - 21 - 2, w: 2 })
  // [ DELIVERY / CUSTOMER ] — R66: ไม่ใส่สโตรค (Owner ระบุ) · R240-fixed: คง 21px (23px ชนเส้นคั่น 2 ในช่องไฟ 30 ที่ทับสระบน)
  ops.push({ kind: 'text', x: M, y, text: '[ DELIVERY / CUSTOMER ]', size: 21, weight: 700, noStroke: true })
  y += ROW
  // Attn : ชื่อ (โทรศัพท์)
  ops.push({ kind: 'text', x: M, y, text: 'Attn :', size: 22, weight: 700 })
  ops.push({ kind: 'text', x: M + 86, y, text: f.attn, size: 22 })
  y += ROW
  // Add : ที่อยู่
  ops.push({ kind: 'text', x: M, y, text: 'Add :', size: 22, weight: 700 })
  ops.push({ kind: 'text', x: M + 74, y, text: f.add, size: 22 })
  y += ROW
  // เส้นคั่น 3 — R73: กลางช่องว่างก่อนบล็อกราคา
  // R240 (Owner live 2026-12-27 จากภาพจริง — บรรทัดราคารวมถูกทับด้วย DELIVERY FEE):
  //   เดิม R229 วาด FEE ขวาบรรทัดเดียวกับ TOTAL ซ้าย → ชน/ทับกันเมื่อตัวเลขยาว
  //   ใหม่แยกคนละบรรทัดตามลำดับที่สั่ง: [ DELIVERY FEE ] ขึ้นก่อน → [ TOTAL NET ] สรุปรวม → [PAID]
  //   (bottomSpan ใน olCapacities เพิ่ม ROW×1 ให้สอดคล้อง — planner คำนวณโควตาใหม่เอง)
  // R240-fixed: เส้นก่อน FEE ที่ y−22−2 (เดิม y−20−2 ชนหัวตัว FEE 22px)
  ops.push({ kind: 'line', x1: M, y1: y - 22 - 2, x2: W - M, y2: y - 22 - 2, w: 2 })
  // [ DELIVERY FEE ] : ค่าจริง (เข้าโปรส่งฟรี = FREE · รับที่ร้าน = 0.00 THB)
  ops.push({ kind: 'text', x: M, y, text: '[ DELIVERY FEE ] :', size: 22, weight: 700 })
  ops.push({ kind: 'text', x: M + 220, y, text: f.deliveryFee, size: 22, weight: 700 })
  y += ROW
  // [ TOTAL NET ] : … THB
  ops.push({ kind: 'text', x: M, y, text: '[ TOTAL NET ] :', size: 22, weight: 700 })
  ops.push({ kind: 'text', x: M + 200, y, text: `${f.totalNet} THB`, size: 22 })
  y += ROW
  // [PAID] : ○ B/T  ○ PROMPT PAY  ○ CASH — R240: คง 20px (22px ล้นความกว้าง 472 วัดจริง)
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
  if (!layout.hasQr && layout.hasThankYou) {
    // R189/R195: ตัด QR เหลือขอบคุณขนาดเท่า SCAN FOR MORE เดิม (24px) — ♥ คือหัวใจที่ฟอนต์เครื่องพิมพ์วาดได้จริง
    // (emoji 💕 จะกลายเป็นกล่องดำบนกระดาษ) · ใช้เมื่อเนื้อหายาวจน QR จบใบเดียวไม่ได้แต่ Thank You พอ
    ops.push({ kind: 'text', x: cx, y: contentBottom + 22, text: 'Thank You for love ♥', size: 24, weight: 800, align: 'center', noStroke: true })
  } else if (!layout.hasQr) {
    // R195 bare: ตัด QR และ Thank You ด้วย — จบที่ [PAID] บรรทัดสุดท้าย (เนื้อหายาวขอบจริง) ไม่วาดอะไรเพิ่ม
  } else {
  // บล็อก QR + ข้อความ (bottom) — R66: จบที่ขอบล่าง ~5% ของหน้า (bottomReserve)
  // N-6c (Owner 2026-11-05 "ปริ้นทับซ้อนกัน ตรง PAID / QR CODE SCAN FOR MORE"):
  // เดิม min 70 บังคับขนาด QR จน top ไต่ขึ้น "ทับ" แถว [PAID]/เนื้อหาเมื่อ offset ดันเนื้อหาลง
  // → ตรรกะใหม่ (เรียงตามลำดับความสำคัญ): ① ห้ามทับเนื้อหาเด็ดขาด ② ผูกขอบล่างตาม R66
  //    เมื่อพื้นที่พอ ③ พื้นที่ไม่พอ = ย่อ QR ก่อน (ต่ำสุด 55 = ยังสแกนได้) ④ ยังไม่พออีก =
  //    ลงใต้เนื้อหา (ยอมติด/เลยขอบล่าง แทนทับตัวอักษร)
  const bottomReserve = Math.round(face * STICKER_BOTTOM_PCT)
  const QR_MIN_SCANNABLE = 55
  // R240 (Owner live 2026-12-27 "QR CODE ลดขนาดให้แสกนได้พอ"): QR = ขนาดพอดีที่เหลือใต้เนื้อหา
  //   (เพดาน 64px) แต่ ห้ามเล็กกว่า 70 หรือล้นขอบล่าง — พื้นที่ไม่พอ = ยังวางไม่ทับเนื้อหา/ไม่ล้นดวง
  //   (contract เดิม N-6c: qrY ≥ contentBottom+6 · qrY+size ≤ face−reserve)
  let qrSize = Math.min(64, Math.max(QR_MIN_SCANNABLE, Math.round(face - bottomReserve - contentBottom - 8)))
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

/**
 * R193: ศักยภาพบรรทัด ORDER LIST ของแต่ละแบบดวง — คำนวณจาก geometry จริงตามสเกลที่ส่งมา
 * (แทนฟังก์ชัน capacities แยกสเกล 4 ตัวเดิม — สูตรเดียวกันทุกสเกล ต่างแค่ rowPx/hasQr)
 * - single: ลงดวงเดียวครบ (มีส่วนท้าย+QR ขั้นต่ำสแกนได้ หรือ Thank You ♥ ถ้าไม่มี QR)
 * - first: ดวงแรกแบบแบ่งดวง (หัวเต็ม + ORDER LIST + เครื่องหมายต่อ)
 * - continuation: ดวงต่อแบบสุดท้าย (หัวไร้โลโก้ + ORDER LIST + ส่วนท้าย)
 * - middle: ดวงต่อแบบกลาง (หัวไร้โลโก้ + ORDER LIST + เครื่องหมายต่อ)
 * pure — planner (PNG) และ HTML ใช้ชุดเดียวกัน ห้ามคำนวณซ้ำแยกทาง
 */
function olCapacities(
  rowPx: number,
  noticeRows: number,
  bottomMode: StickerBottomMode,
  off: number,
  face: number,
): { single: number; first: number; continuation: number; middle: number } {
  const reserve = Math.round(face * STICKER_BOTTOM_PCT)
  const QR_MIN = 55
  // baseline ของ [PAID] สูงสุดที่ส่วนท้ายยังลงหน้าดวงได้พอดีตามโหมดจบ (R195):
  // - qr: QR ขั้นต่ำ+ช่องว่าง+ขอบล่าง 5% · thanks: จองบรรทัด Thank You+ขอบปลอดภัย 72px ·
  // - bare: ตัดทั้ง QR/ThankYou — เหลือแค่ใต้ baseline ของ [PAID] + ขอบปลอดภัย 20px
  const maxPaidY = bottomMode === 'qr'
    ? face - reserve - 6 - QR_MIN - 16 - off
    : bottomMode === 'thanks'
      ? face - 72 - off
      : face - 20 - off
  const firstOlY = M + 90 + ROW * 5 // Date·Mode·Service·Shift·ORDER ID = 5 แถวก่อน ORDER LIST
  const contOlY = M + 26 + rowPx // R187 ดวงต่อ: บรรทัดหัวไร้โลโก้ (M+26) → ORDER LIST แถวถัดไป
  const noticeSpan = ROW * Math.max(1, noticeRows)
  // R240: บล็อกราคาแยกบรรทัดแล้ว (FEE→TOTAL→PAID คนละแถว) → bottomSpan = ROW×5
  //   (NOTICE จบ → sec(0) Attn(+ROW) Add(+2ROW) FEE(+3ROW) TOTAL(+4ROW) [PAID](+5ROW))
  //   planner หลายสเกล (ดู planStickerLayout) จะเลือกฟอนต์ใหญ่สุดที่ยังลงดวงเดียวด้วยโควตาใหม่นี้
  const bottomSpan = ROW * 5
  const single = Math.max(0, Math.floor((maxPaidY - (firstOlY + noticeSpan + bottomSpan)) / rowPx))
  const continuation = Math.max(0, Math.floor((maxPaidY - (contOlY + noticeSpan + bottomSpan)) / rowPx))
  // ดวงไม่มีส่วนท้าย: แถวสุดท้าย + แถวเครื่องหมาย "(มีต่อดวงหน้า)" ต้องจบเหนือขอบล่าง (เผื่อใต้ baseline 24px)
  const first = Math.max(1, Math.floor((face - 24 - off - firstOlY) / rowPx))
  const middle = Math.max(1, Math.floor((face - 24 - off - contOlY) / rowPx))
  return { single, first, continuation, middle }
}

// (R193: ฟังก์ชัน capacities แยกสเกลเดิมถูกรวมเข้า olCapacities + STICKER_PLAN_CANDIDATES ด้านบนแล้ว)

// (R193: รวมเข้า olCapacities แล้ว)

// (R193: รวมเข้า olCapacities แล้ว)

/**
 * R193 (Owner 2026-12-10): planner วางแผน layout ของออเดอร์ — วัดความกว้างจริงแล้วเลือกวิธีจบที่ลงดวงได้
 * R194: ฟอนต์ล็อก 20px เท่า ORDER ID ไม่ลดสเกล
 * R195 (Owner 2026-12-10): หลักเลือกมี 2 แบบ — (1) พยายามจบในดวงเดียวก่อนเสมอ ที่ 20px:
 *   มี QR (NOTICE เต็ม→ยุบ 1 แถว) → ตัด QR เหลือ Thank You ♥ → ตัด Thank You ด้วย จบที่ [PAID]
 *   (2) ไม่ไหวจริง ๆ (เกินโควตาใบเดียวแบบเปล่า) ค่อยแบ่งหลายดวงที่ 20px — ดวงท้ายมี QR ก่อน
 *   ถ้ายังต้องแบ่งต่ออีกค่อยตัด QR ดวงท้ายเหลือ Thank You/เปล่าเพื่อลดจำนวนดวง
 * (ดวงต้น/กลางเต็มศักยภาพ + "(มีต่อดวงหน้า)" · ดวงต่อไม่มีโลโก้ · ส่วนท้ายอยู่ดวงสุดท้ายเท่านั้น)
 * — ห้ามล้นดวง ห้ามตัดข้อความ (ORDER LIST) ห้ามยืดหน้า ห้ามลดฟอนต์ · pure (measurer inject ได้)
 */
export function planStickerLayout(o: PrintOrderData, opts: StickerPlanOpts = {}): StickerPlan {
  const at = opts.at ?? Date.now()
  const f = stickerFormFields(o, at)
  const off = clampFeedOffset(opts.offsetY ?? 0)
  const face = clampFaceHeight(opts.faceH ?? STICKER_PX_H)
  const measurer = opts.measurer ?? defaultTextMeasurer
  const firstW = opts.firstWidthPx ?? FIRST_VALUE_W
  const contW = opts.contWidthPx ?? CONT_VALUE_W
  const noticeW = opts.noticeWidthPx ?? NOTICE_VALUE_W
  const noticeFont = opts.noticeFontPx ?? NOTICE_FONT_PX
  const fontFor = opts.fontPxForScale ?? ((_scale: number, px: number) => px)
  // NOTICE ที่ความกว้างวัดจริง: เต็มสุด 2 แถว (เกินตัด … ท้ายแถวที่ 2) — แผนอาจยุบเหลือ 1 แถวที่ล่างกว่า
  const noticeFull = wrapMeasuredText(f.notice, measurer, noticeFont, noticeW, 2)
  const noticeRowsFull = noticeFull.length
  const finish = (
    cand: (typeof STICKER_PLAN_CANDIDATES)[number],
    rows: string[],
    noticeRows: number,
    noticeLines: string[],
    pageLines: string[][],
    bottomMode: StickerBottomMode,
  ): StickerPlan => ({
    scale: cand.scale,
    fontPx: cand.fontPx,
    rowPx: cand.rowPx,
    rows,
    noticeRows,
    pages: pageLines.length,
    hasQr: bottomMode === 'qr',
    hasThankYou: bottomMode === 'thanks',
    bottomMode,
    notes: [
      `สเกล ${cand.fontPx}px`,
      `NOTICE ${noticeRows} แถว`,
      bottomMode === 'qr' ? 'มี QR' : bottomMode === 'thanks' ? 'ไม่มี QR (Thank You ♥)' : 'ไม่มี QR/ThankYou',
      pageLines.length > 1 ? `แบ่ง ${pageLines.length} ดวง` : 'ลงดวงเดียว',
    ],
    noticeLines,
    pageLines,
    // R194: สเกลเดียว = ฐาน (20px) — ลงดวงเดียว (สั้น) จองขั้นต่ำ 4 แถวเหมือนเดิมทุกกรณี
    padToFour: pageLines.length === 1,
  })
  const noticeLinesFor = (nr: number) => (nr === noticeRowsFull
    ? noticeFull
    : wrapMeasuredText(f.notice, measurer, noticeFont, noticeW, 1))
  const noticeOptions = [...new Set([noticeRowsFull, 1])]
  const bottomModes: StickerBottomMode[] = ['qr', 'thanks', 'bare']
  // R240: ไล่สเกลจากใหญ่สุดลงเล็กสุด — ตัวแรกที่ลงดวงเดียวได้คือคำตอบ (ใหญ่สุดเท่าที่ลงได้ตามสั่ง)
  //   ในแต่ละสเกลลองจบแบบ QR → Thank You → เปล่า × NOTICE เต็ม → ยุบ 1 แถว (ลำดับเดิม R195)
  for (const cand of STICKER_PLAN_CANDIDATES) {
    const rowsForCand = packStickerLinesPx(f.orderListSegs, measurer, fontFor(cand.scale, cand.fontPx), firstW, contW)
    for (const mode of bottomModes) {
      for (const nr of noticeOptions) {
        const caps = olCapacities(cand.rowPx, nr, mode, off, face)
        if (rowsForCand.length <= caps.single) {
          return finish(cand, rowsForCand, nr, noticeLinesFor(nr), [rowsForCand], mode)
        }
      }
    }
  }
  const cand = STICKER_PLAN_CANDIDATES[0]
  const rows = packStickerLinesPx(f.orderListSegs, measurer, fontFor(cand.scale, cand.fontPx), firstW, contW)
  // R195 แบบที่ 2 — ไม่ไหวจริง ๆ ค่อยแบ่งหลายดวงที่ 20px (NOTICE แถวเดียวบนดวงท้าย):
  // ดวงท้ายเลือกโหมดจากเนื้อหาที่เหลือ — มี QR ก่อน ถ้าเหลือเยอะจน QR ไม่พอค่อย Thank You → เปล่า
  // (ตัด QR/ThankYou ของดวงท้ายเฉพาะเมื่อช่วยลดจำนวนดวงได้จริง)
  const capsQr = olCapacities(cand.rowPx, 1, 'qr', off, face)
  const capsThanks = olCapacities(cand.rowPx, 1, 'thanks', off, face)
  const capsBare = olCapacities(cand.rowPx, 1, 'bare', off, face)
  const pageLines: string[][] = []
  let idx = 0
  let lastMode: StickerBottomMode = 'qr'
  while (idx < rows.length) {
    const remaining = rows.length - idx
    const isFirst = pageLines.length === 0
    // โควตาดวงสุดท้าย = แบบเปล่า (ใหญ่สุด) — เหลือไม่เกินนี้คือจบชุดนี้บนดวงนี้ได้เลย
    const lastCapBare = isFirst ? capsBare.single : capsBare.continuation
    if (remaining <= lastCapBare || remaining <= 1) {
      // ดวงสุดท้าย: เลือกโหมดจบที่ดีที่สุดที่เนื้อหาเหลือลงได้ (QR → Thank You → เปล่า)
      const lastCapQr = isFirst ? capsQr.single : capsQr.continuation
      const lastCapThanks = isFirst ? capsThanks.single : capsThanks.continuation
      lastMode = remaining <= lastCapQr ? 'qr' : remaining <= lastCapThanks ? 'thanks' : 'bare'
      pageLines.push(rows.slice(idx))
      break
    }
    // ดวงต้น/กลาง: เต็มศักยภาพของดวงนั้น แต่เว้นอย่างน้อย 1 บรรทัดให้ดวงสุดท้ายเสมอ (ห้ามกลืนหมด)
    const capHere = isFirst ? capsQr.first : capsQr.middle
    const take = Math.max(1, Math.min(remaining - 1, capHere))
    pageLines.push(rows.slice(idx, idx + take))
    idx += take
  }
  return finish(cand, rows, 1, noticeLinesFor(1), pageLines, lastMode)
}

/**
 * R193: ข้อความแผนสั้น ๆ สำหรับ diagnostic (console.info/toast) —
 * เช่น "สเกล 18px · ORDER LIST 6 บรรทัด · NOTICE 1 แถว · 1 ดวง · มี QR"
 */
export function describeStickerPlan(plan: StickerPlan): string {
  return `สเกล ${plan.fontPx}px · ORDER LIST ${plan.rows.length} บรรทัด · NOTICE ${plan.noticeRows} แถว · ${plan.pages} ดวง · ${plan.hasQr ? 'มี QR' : 'ไม่มี QR'}`
}

/**
 * R193: แปลงออเดอร์เป็นดวงพิมพ์ 1..N ผ่าน planner ชุดเดียว (planStickerLayout) —
 * measurer ไม่ส่ง = estimator เริ่มต้น (pure/test) · ทางพิมพ์จริง (renderStickerPngPages)
 * ส่ง canvas measurer วัด Tahoma จริงมาให้ · แต่ละดวงสูง = face เสมอ (batch พิมพ์ทีเดียวได้)
 */
export function stickerDrawPages(
  o: PrintOrderData,
  offsetY = 0,
  faceH = STICKER_PX_H,
  at: Date | number = Date.now(),
  measurer?: TextMeasurer,
): StickerOp[][] {
  const off = clampFeedOffset(offsetY)
  const face = clampFaceHeight(faceH)
  const f = stickerFormFields(o, at)
  const plan = planStickerLayout(o, { faceH: face, offsetY: off, at, measurer })
  return plan.pageLines.map((lines, i) => buildStickerPageOps(
    f,
    lines,
    {
      continuationHeader: i > 0,
      withBottom: i === plan.pageLines.length - 1,
      padToFour: plan.padToFour,
    },
    { fontPx: plan.fontPx, rowPx: plan.rowPx, noticeLines: plan.noticeLines, hasQr: plan.hasQr, hasThankYou: plan.hasThankYou },
    off,
    face,
  ))
}

/** layout ล้วน = ดวงแรกของ stickerDrawPages (ออเดอร์ทั่วไป = ดวงเดียวครบทั้งใบ — พฤติกรรมเดิมทุกประการ) */
export function stickerDrawList(o: PrintOrderData, offsetY = 0, faceH = STICKER_PX_H, at: Date | number = Date.now(), measurer?: TextMeasurer): StickerOp[] {
  return stickerDrawPages(o, offsetY, faceH, at, measurer)[0]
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


/**
 * R193: ตัววัดความกว้างจริงจาก canvas (Tahoma ชุดเดียวกับที่ rasterizeOps วาด) —
 * คืน null เมื่อไม่มี canvas/2d (เทส/node) ให้ caller ตกไป estimator เริ่มต้น ·
 * เผื่อที่สโตรค ~size/7 (เส้นหนา size/14 สองข้าง) กันตัวอักษรเลยขอบคอลัมน์จาก strokeText
 */
export function createCanvasTextMeasurer(): TextMeasurer | null {
  try {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    const fontCache = new Map<number, string>()
    return (text: string, sizePx: number) => {
      const key = Math.round(sizePx * 100)
      let font = fontCache.get(key)
      if (!font) {
        font = `${sizePx}px Tahoma, sans-serif`
        fontCache.set(key, font)
      }
      ctx.font = font
      return ctx.measureText(text).width + sizePx / 7
    }
  } catch {
    return null
  }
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
  // R193: ทางพิมพ์จริงวัด Tahoma จริงจาก canvas (ไม่มี canvas = estimator เริ่มต้นใน planner)
  const pages = stickerDrawPages(o, off, face, Date.now(), createCanvasTextMeasurer() ?? undefined)
  return await rasterizeOps(pages[0], face)
}

/** R186: render ทุกดวงของออเดอร์นี้เป็น PNG (สูง = face ทุกใบ — ส่งเข้า niimbotPrintStickers เป็น batch ได้ตรง ๆ) */
export async function renderStickerPngPages(o: PrintOrderData, offsetY = 0, faceH = STICKER_PX_H): Promise<string[]> {
  const off = clampFeedOffset(offsetY)
  const face = clampFaceHeight(faceH)
  // R193: วัด Tahoma จริงจาก canvas ทุกออเดอร์ (estimator เป็น fallback เท่านั้น)
  const pages = stickerDrawPages(o, off, face, Date.now(), createCanvasTextMeasurer() ?? undefined)
  const out: string[] = []
  for (const page of pages) out.push(await rasterizeOps(page, face))
  return out
}

/** R33: render ใบวัดฟีด (offset คงที่ 0 = raw) — dataURL PNG 472×709 */
export async function renderCalibrationPng(faceH = STICKER_PX_H): Promise<string> {
  const face = clampFaceHeight(faceH)
  return await rasterizeOps(calibrationDrawList(face), face)
}
