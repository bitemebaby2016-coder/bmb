// ============================================
// Bite Me Baby — R30: พิมพ์สติกเกอร์ NIIMBOT B1 Pro ตรงผ่าน Web Bluetooth
// ============================================
// ทำไม: Nimbot ไม่มีไดรเวอร์ Win10 · QZ+คิว Windows = พัง (USB001 ว่าง/spooler error) ·
// คุณ Owner ยืนยันภาษาสั่งงาน = ภาษาจีน (โปรโตคอล NIIMBOT เอง) → ทางเดียวที่ "จบ" คือ
// driver ภาษาจีนที่ reverse แล้ว: `niimbot-web-bluetooth` (MIT zero-dep · validated บน B1 Pro
// โดยตรง · task=v4 · 300dpi) — เบราว์เซอร์คุยกับเครื่องผ่าน BLE โดยตรง ไม่ผ่าน
// spooler/คิว/ไดรเวอร์/COM/QZ เลย · ข้อกำหนด: Chrome/Edge + HTTPS (biteme-baby.com ✓)
// เรียกจาก user gesture เท่านั้น (Bluetooth chooser ของ Windows จะเด้งตอนกดปุ่ม)
// R33: +ชดเชยฟีด/ใบวัดฟีด — registry T40x60 ของ lib เองยังไม่เคยวัด offset บนกระดาษจริง
// ("nobody has yet measured … with a rule") → เราวัดเองจากใบวัดแล้วใส่ stickerOffsetYPx
// ============================================
import { stickerPageHeight } from './stickerPng'

export interface NiimbotModel {
  name_prefixes?: string[]
  task?: string
  density?: number
  label_type?: number
  speed?: number
}

export interface NiimbotSize {
  w_px: number
  h_px: number
  offset_y_px?: number
}

export interface NiimbotPrinterInfo {
  modelId?: number
  protocolVersion?: number | string
  label?: string
  task?: string
  dpi?: number
}

interface NiimbotLib {
  isSupported(): boolean
  /** R187: เชื่อมต่อล่วงหน้า (เด้งหน้าต่างเลือกเครื่องตอน gesture) — พิมพ์ครั้งถัดไปใช้ซ้ำเงียบ ๆ */
  connect(model?: NiimbotModel): Promise<void>
  identify(model?: NiimbotModel): Promise<NiimbotPrinterInfo>
  printImage(
    url: string,
    opts: {
      model?: NiimbotModel
      size?: NiimbotSize
      copies?: number
      density?: number
      offsetY?: number
      onProgress?: (s: string) => void
    },
  ): Promise<void>
  /** หลาย URL = หลายหน้าใน job เดียว (pipelined — กระดาษวิ่งต่อเนื่อง ไม่หดกลับระหว่างใบ) */
  printBatch(urls: string[], opts: { model?: NiimbotModel; size?: NiimbotSize; density?: number; onProgress?: (s: string) => void }): Promise<void>
  disconnect(): Promise<void>
  printer?: NiimbotPrinterInfo
  DEBUG?: boolean
}

/** preset รุ่น B1 Pro (protocol v4 · 300dpi · model id 4097 — task ถูกยืนยันตอน connect เอง) */
export const B1_PRO_MODEL: NiimbotModel = { name_prefixes: ['B1'], task: 'v4', density: 3, label_type: 1, speed: 1 }

/** 40×60 มม. ที่ 300dpi — round(40*300/25.4)=472 · round(60*300/25.4)=709 (สูตร sizeFromMm ของไลบรารี) */
export const STICKER_40x60_300DPI: NiimbotSize = { w_px: 472, h_px: 709, offset_y_px: 0 }

/**
 * R33: size สำหรับงานที่มีชดเชยฟีด — h_px ต้องเท่ากับความสูง PNG ที่ render ไป (stickerPageHeight)
 * ไม่งั้น imageToPacked ยืดรูปไป fit size = ภาพบี้/เพี้ยน · offset ในรูปทำไปแล้วที่ render → lib offsetY = 0
 * R184: pageH = ความสูง PNG จริงตามเนื้อหา (stickerContentPageHeight) — เนื้อหายาวล้นหน้าดวงเดิม
 *   ต้องส่งค่านี้ ไม่งั้น SetPageSize ≠ PNG = รูปบี้/ตัด · ไม่ส่ง = พฤติกรรมเดิม (หน้า = faceH)
 */
export function stickerSize(offsetY = 0, faceH?: number, pageH?: number): NiimbotSize {
  const h = pageH && Number.isFinite(pageH) && pageH > 0 ? Math.round(pageH) : stickerPageHeight(offsetY, faceH)
  return { w_px: STICKER_40x60_300DPI.w_px, h_px: h, offset_y_px: 0 }
}

/** R229: มม. → px @300dpi (สูตรเดียวกับ sizeFromMm ของ lib: round(mm*300/25.4)) */
export function mmToPx300(mm: number): number {
  const n = Number(mm)
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.round((n * 300) / 25.4)
}

/** R229: ขนาดหน้าจากมม. (เทมเพลต 2 50×30) — ค่าต้องเท่ากับ PNG ที่ render เป๊ะ */
export function stickerSizeMm(wMm: number, hMm: number): NiimbotSize {
  return { w_px: mmToPx300(wMm), h_px: mmToPx300(hMm), offset_y_px: 0 }
}

let lib: NiimbotLib | null = null

async function loadNiimbot(): Promise<NiimbotLib> {
  if (lib) return lib
  if (typeof navigator === 'undefined' || !('bluetooth' in navigator)) {
    throw new Error('เบราว์เซอร์นี้ไม่รองรับ Web Bluetooth — เปิดหน้านี้ด้วย Chrome/Edge (https)')
  }
  await import('niimbot-web-bluetooth')
  const g = (window as unknown as { Niimbot?: NiimbotLib }).Niimbot
  if (!g) throw new Error('โหลดไลบรารี Niimbot ไม่สำเร็จ')
  lib = g
  return lib
}

/** เบราว์เซอร์นี้รองรับไหม (เรียกตอน render ได้ ไม่มี side effect) */
export function niimbotSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator
}

/** เชื่อม + จำแนกรุ่น (B1 vs B1 Pro — ชื่อ BLE เหมือนกัน ไลบรารี detect เอง) ไม่พิมพ์ */
export async function niimbotIdentify(): Promise<NiimbotPrinterInfo> {
  const N = await loadNiimbot()
  return await N.identify(B1_PRO_MODEL)
}

/**
 * R187 (Owner 2026-12-10): วอร์มการเชื่อมต่อเครื่องพิมพ์ "ในจังหวะคลิก" ของแอดมิน
 * ที่มา: อัตโนมัติหลังรับออเดอร์พังทุกครั้ง (audit 859: sent→failed ใน 1 วินาที) เพราะหน้าต่าง
 * เลือกอุปกรณ์ของ Chrome เปิดได้เฉพาะช่วง user gesture สด ๆ — เส้นทางอัตโนมัติผ่าน await มา
 * หลายชั้นก่อนถึงขั้นเชื่อม gesture หมดอายุแล้ว ส่วนไลบรารีจำ device ที่เชื่อมไว้และใช้ซ้ำเงียบ ๆ
 * (connect ซ้ำขณะเชื่อมอยู่ = คืนทันที ไม่เด้งหน้าต่าง) ⇒ เรียกตอนคลิกเลย งานพิมพ์ภายหลังใช้ต่อได้
 * ไม่ await ที่จุดเรียก (fire-and-forget) · พัง/ยกเลิก = คืน false และล้างแคชให้กดครั้งหน้าเริ่มใหม่
 * (งานพิมพ์จริงจะลองเชื่อมเองอีกครั้งและฟ้องผู้ใช้ตรง ๆ ตามเดิม)
 *
 * R188: รวมศูนย์เป็น promise เดียว (เดิม warm กับงานพิมพ์ต่างคนต่างเรียก connect ของไลบรารี —
 * ไลบรารีไม่มีตัวล็อกกันเชื่อมซ้อน งานอัตโนมัติที่มาถึงก่อน warm เสร็จจะเปิดหน้าต่างซ้อนแล้วพังทันที
 * ตรงกับอาการ sent→failed ใน 1 วินาทีของ 312) — ทุกเส้นทางรอ connectPromise ก้อนเดียวกัน
 * (หน้าต่างเลือกเครื่องโผล่ครั้งเดียวจาก warm ตอนคลิก งานพิมพ์รอผลนั้นแล้วใช้ต่อเงียบ ๆ)
 */
let connectPromise: Promise<void> | null = null
function ensureConnected(N: NiimbotLib): Promise<void> {
  if (!connectPromise) {
    connectPromise = N.connect(B1_PRO_MODEL).catch((e) => {
      connectPromise = null
      throw e
    })
  }
  return connectPromise
}

export function niimbotWarmConnection(): Promise<boolean> {
  return (async () => {
    try {
      const N = await loadNiimbot()
      await ensureConnected(N)
      return true
    } catch {
      return false
    }
  })()
}

export interface NiimbotPrintOpts {
  onProgress?: (s: string) => void
  /** R33: ชดเชยฟีด (px) — ต้องเป็นค่าเดียวกับที่ใช้ตอน renderStickerPng (size.h_px ผูกกับค่านี้) */
  offsetY?: number
  /** R34: ความสูงหน้าดวงจริง (px) — ผูก png ↔ SetPageSize เหมือน offset (default 709) */
  faceH?: number
  /** R184: ความสูง PNG จริงเมื่อเนื้อหายาวล้นหน้าดวง (stickerContentPageHeight) — ต้องเท่ากับ PNG ที่ render · ไม่ส่ง = ใช้ faceH */
  pageH?: number
  /** R51: ความเข้มหัวฉีด 1-5 (default 3 = ค่าเดิม) — "ดังแต่ไม่ออก" = ลอง 4-5 */
  density?: number
  /** R229: ขนาดหน้าแบบกำหนดเอง (เทมเพลต 2 POS 50×30 มม.) — ชนะ offsetY/faceH/pageH เมื่อส่งมา
   *  ต้องเท่ากับขนาด PNG ที่ render เป๊ะ (ไม่งั้น lib ยืดรูป fit size = ภาพบี้) */
  pageSizePx?: { w: number; h: number }
}

/**
 * พิมพ์สติกเกอร์ 1 ใบจาก PNG (dataURL) — resolve เมื่อเครื่อง "ยืนยัน" งานแล้ว
 * (ทุกหน้ายืนยัน + เคาน์เตอร์ครบ) · reject = ตรวจกระดาษ (งานอาจออกบางส่วนแล้ว)
 */
export async function niimbotPrintSticker(pngDataUrl: string, opts?: NiimbotPrintOpts): Promise<void> {
  const N = await loadNiimbot()
  // R188: รอการเชื่อมต่อก้อนเดียวกันกับที่ warm เริ่มไว้ตอนคลิก (ห้ามเปิดหน้าต่างซ้อน)
  await ensureConnected(N)
  await N.printImage(pngDataUrl, {
    model: B1_PRO_MODEL,
    size: opts?.pageSizePx ? { w_px: opts.pageSizePx.w, h_px: opts.pageSizePx.h, offset_y_px: 0 } : stickerSize(opts?.offsetY ?? 0, opts?.faceH, opts?.pageH),
    density: opts?.density ?? 3,
    onProgress: opts?.onProgress,
  })
}

/** R31: หลายใบต่อคิวใน job เดียว (printBatch = pipelined pages — วิ่งยาวจนครบ แล้ว PrintEnd ทีเดียว) */
export async function niimbotPrintStickers(pngDataUrls: string[], opts?: NiimbotPrintOpts): Promise<void> {
  if (pngDataUrls.length === 0) return
  const N = await loadNiimbot()
  // R188: รอการเชื่อมต่อก้อนเดียวกันกับที่ warm เริ่มไว้ตอนคลิก (ห้ามเปิดหน้าต่างซ้อน)
  await ensureConnected(N)
  const size = opts?.pageSizePx ? { w_px: opts.pageSizePx.w, h_px: opts.pageSizePx.h, offset_y_px: 0 } : stickerSize(opts?.offsetY ?? 0, opts?.faceH, opts?.pageH)
  const density = opts?.density ?? 3
  if (pngDataUrls.length === 1) {
    await N.printImage(pngDataUrls[0], { model: B1_PRO_MODEL, size, density, onProgress: opts?.onProgress })
    return
  }
  await N.printBatch(pngDataUrls, { model: B1_PRO_MODEL, size, density, onProgress: opts?.onProgress })
}

/** แปล error เป็นคำไทยสั้น ๆ (pure — test ได้) */
export function describeNiimbotError(e: unknown): string {
  const s = String((e as { message?: string })?.message || e)
  if (/cancel|choosER|user cancelled|Permission/i.test(s)) return 'ยังไม่ได้เลือกเครื่องพิมพ์ — กดปุ่มอีกครั้งแล้วเลือก B1 Pro ในกล่อง Windows'
  if (/not confirmed|PageEnd|counter stopped/i.test(s)) return 'เครื่องยืนยันงานไม่ครบ — ' + s.slice(0, 140) + ' → เช็คกระดาษ (อาจออกบางส่วนแล้ว)'
  if (/bluetooth|gatt|read|write|Permission|not allowed/i.test(s)) return 'Bluetooth เชื่อมไม่ได้ — เปิด Bluetooth ของ Windows · อยู่ใกล้เครื่อง · ห้ามค้างจากแอปอื่น แล้วลองใหม่'
  if (/not supported|https/i.test(s)) return 'เบราว์เซอร์/โปรโตคอลไม่รองรับ — ใช้ Chrome/Edge บน https เท่านั้น'
  return s.slice(0, 160)
}
