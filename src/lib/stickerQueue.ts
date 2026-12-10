// ============================================
// Bite Me Baby — R31: คิวพิมพ์สติกเกอร์อัตโนมัติ (Bluetooth) — 1 ดวง ต่อ 1 ชิ้น
// ============================================
// Owner (2026-10-30): ข้อมูลทุกช่องทาง (เว็บ/โซเชียล/ข้อความ) ไหลเข้า "ตะกร้า/orders กลาง" อยู่แล้ว
// → หลังแอดมินกด "รับออเดอร์" ให้พิมพ์ต่อคิวอัตโนมัติหลาย ๆ ใบ · เทมเพลต BMB เดิม 40×60
// แต่ 1 สติกเกอร์ = 1 ชิ้น (จำนวน 2 = 2 ใบ) แม้ออเดอร์/ลูกค้าเดียวกัน · resolve = เครื่องยืนยันครบ
// ============================================
import type { PrintOrderData } from './printService'
import { fetchCustomerChatNotes } from './printService'
import { renderStickerPngPages, planStickerLayout, describeStickerPlan, createCanvasTextMeasurer } from './stickerPng'
import { niimbotPrintStickers, describeNiimbotError, niimbotSupported } from './niimbotBt'

/** แยก 1 ดวง ต่อ 1 ออเดอร์ (consolidated) — stickerForm.ts รองรับ ORDER LIST ต่อเนื่องทุกบรรทัดตามเนื้อหา (R184: ไม่ตัด) · R186: เนื้อหายาวเกินดวง = หลายดวงต่อเนื่องใน roll เดียวกัน (renderStickerPngPages) · quantity > 1 โชว์ "xN"
 *  คืน array ความยาว 1 เพื่อ backward compatibility กับ printStickerRoll(roll[])
 */
export function stickerRollForOrder(data: PrintOrderData): PrintOrderData[] {
  return [data]
}

export interface StickerPrintOpts {
  onProgress?: (s: string) => void
  /** R33: ชดเชยฟีดแนวตั้ง (px) — ทุกใบใน roll ใช้ค่าเดียวกัน (บวก = เนื้อหาเลื่อนลง) */
  offsetY?: number
  /** R34: ความสูงหน้าดวงจริง (px) — ทุกใบใช้ค่าเดียวกัน (default 709) */
  faceH?: number
  /** R51: ความเข้มหัวฉีด 1-5 (default 3) — "เครื่องดังแต่ไม่ออก" = ลอง 4-5 */
  density?: number
}

/** R74 (Owner: "รับออเดอร์หลายใดพร้อมกันแล้วสั่งปริ้นต้องอย่าให้เอ๋อ/ค้าง"):
 *  คิวพิมพ์แบบเรียงตัวเดียว (in-memory mutex) — printStickerRoll ทุกครั้งไปเข้า chain เดียว
 *  ทำให้ BLE GATT connection ตัวเดียว (lib singleton ใน niimbotBt) ถูกใช้ทีละงาน ไม่ชนกัน
 *  งานเดิมค้าง = งานถัดไปรอ (ไม่ยิงทับ) · งานล้มเหลว = ไม่บล็อกงานถัดไป (catch แล้วปล่อย chain) */
let printChain: Promise<void> = Promise.resolve()

/** render ทุกใบเป็น PNG แล้วยิงต่อคิวด้วย printBatch (job เดียว หลายหน้า) — resolve = เครื่องยืนยันครบ */
export function printStickerRoll(roll: PrintOrderData[], opts?: StickerPrintOpts): Promise<void> {
  // เรียงงานพิมพ์ทั้งหมดผ่าน chain เดียว — กันการชนกันของ BLE ตอนรับออเดอร์หลายใดพร้อมกัน
  const run = printChain.then(() => doPrintStickerRoll(roll, opts))
  // ไม่ว่าจะสำเร็จ/ล้มเหลว ให้ปล่อย chain ให้งานถัดไปทำต่อ (ผู้เรียกได้รับ reject ตามเดิม)
  printChain = run.then(() => {}, () => {})
  return run
}

async function doPrintStickerRoll(roll: PrintOrderData[], opts?: StickerPrintOpts): Promise<void> {
  if (!niimbotSupported()) {
    throw new Error('อุปกรณ์/เบราว์เซอร์นี้ไม่รองรับ Web Bluetooth — เปิดหน้าแอดมินด้วย Chrome/Edge (https) เท่านั้น')
  }
  // R73: NOTICE ต้องมีข้อความลูกค้าจากลิงก์จริง — ดึงโน้ตแชตครั้งเดียวต่อ roll แล้วใส่ทุกใบ
  const first = roll[0]
  const notes = first && first.customerMessages == null ? await fetchCustomerChatNotes(first.order_number) : ''
  if (notes) roll = roll.map((p) => (p.customerMessages == null ? { ...p, customerMessages: notes } : p))
  const off = opts?.offsetY ?? 0
  const faceH = opts?.faceH
  const pngs: string[] = []
  for (const piece of roll) {
    // R193 diagnostic: แผน layout ของใบนี้ (สเกล/NOTICE/ดวง/QR ที่ planner เลือก) — measurer ชุดเดียวกับ render
    console.info('[sticker-plan]', piece.order_number, describeStickerPlan(planStickerLayout(piece, {
      offsetY: off,
      faceH,
      measurer: createCanvasTextMeasurer() ?? undefined,
    })))
    // R186: ทุกดวงของออเดอร์นี้ (เนื้อหายาว = หลายดวง) — ทุกดวงสูง face เท่ากัน ส่ง batch เดียวได้ตรง ๆ
    pngs.push(...await renderStickerPngPages(piece, off, faceH))
  }
  await niimbotPrintStickers(pngs, { onProgress: opts?.onProgress, offsetY: off, faceH, density: opts?.density })
}

/** แปล error คิวเป็นคำไทย (reuse ตัวเดิมจาก niimbotBt) */
export function describeStickerRollError(e: unknown): string {
  return describeNiimbotError(e)
}
