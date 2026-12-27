// ============================================
// Bite Me Baby — R231 tests (Owner live feedback 2026-12-26)
// อาการสด: POS เชื่อมเครื่องพิมพ์แล้วแต่พิมพ์สติกเกอร์ไม่ได้ · ไม่มีออเดอร์ POS ในศูนย์ออเดอร์รวม
// ไม่มีงานพิมพ์ค้าง/สำเร็จ · กดขายส่งที่บ้านครั้งที่ 2 สร้างออเดอร์ไม่ได้
// ต้นเหตุที่พิสูจน์จากโค้ด: POS พิมพ์จาก payload จำลอง + ไม่ได้ยืนยันออเดอร์ (pending) → คิวครัวไม่เกิด
// + สติกเกอร์ mark ตรงข้าม state machine · printService ส่งขนาดหน้า มม. แทน px ·
// ส่งที่บ้านบังคับพิกัด/ค่าส่งตั้งแต่ UI ถึง RPC (ERR_MISSING_DELIVERY_COORDS) ·
// fingerprint กันซ้ำไม่ครอบฟิลด์ที่ส่งจริง → ชน conflict ฝั่ง server (124 R1)
// ============================================
import { describe, it, expect } from 'vitest'
import adminPosSrc from '@/pages/admin/AdminPos.tsx?raw'
import printSrc from '@/lib/printService.ts?raw'
import mig263Src from '../../supabase/migrations/263_pos_home_no_coords_r231.sql?raw'

describe('R231 · POS เดินวงจรเดียวกับศูนย์ออเดอร์ (ยืนยันก่อนพิมพ์ + แถวจริง)', () => {
  it('หลังสร้างสำเร็จ: โหลด getOrder จริง → updateOrderStatus confirmed → buildPrintOrderData จากแถวจริง', () => {
    expect(adminPosSrc).toContain('const full = await getOrder(result.order_number)')
    expect(adminPosSrc).toContain("updateOrderStatus(result.order_number, 'confirmed')")
    // R236: พิมพ์จาก printRow = แถวจริงหลัง refetch ค่าตกลงแล้ว (เดิม confirmedRow ตรง ๆ
    // ทำให้สติกเกอร์โชว์ค่าส่ง 0) — สาระเดิมคงเดิม: ต้องอ่านแถวจริงจากศูนย์ออเดอร์ก่อนพิมพ์
    expect(adminPosSrc).toContain('buildPrintOrderData({ ...printRow, delivery_shift: shift })')
    // R238 supersedes: ใบครัว defer ไปสติกเกอร์ Bluetooth (กันออก 2 ดวง) — ไม่ใช่ runAutoPrint ตรง ๆ อีก
    expect(adminPosSrc).toContain("runAutoPrint(printData, 'kitchen_ticket', settings, { deferKitchenToSticker: stickerWillPrint })")
  })

  it('สติกเกอร์ POS ใช้ begin/finish (รู้สถานะ) — ไม่ mark ตรง requested→sent แบบเดิมอีก', () => {
    expect(adminPosSrc).toContain('beginStickerPrintJob(result.order_number)')
    expect(adminPosSrc).toContain('finishStickerPrintJob(begun.jobId, true)')
    expect(adminPosSrc).toContain('finishStickerPrintJob(begun.jobId, false, describeStickerRollError(e))')
    expect(adminPosSrc).not.toContain("markPrintJob(stickerJobId, 'sent')")
    expect(adminPosSrc).not.toContain('runAutoPrintPair(printData')
    // พิมพ์เองก็อ่านแถวจริงก่อนเสมอ
    expect(adminPosSrc).toContain('const full = await getOrder(orderNumber)')
  })

  it('บั๊กขนาดหน้า POS: pageSizePx เป็น px จริง 591×354 ไม่ใช่ค่า มม. 50×30', () => {
    expect(printSrc).toContain('pageSizePx: { w: POS_PX_W, h: POS_PX_H }')
    expect(printSrc).not.toContain('pageSizePx: { w: POS_STICKER_W_MM')
  })

  it('fingerprint กันซ้ำครอบฟิลด์ส่งจริง + ใช้ helper เดียวกับ Checkout', () => {
    expect(adminPosSrc).toContain('orderInputFingerprint({')
    expect(adminPosSrc).toContain('dropoff_latitude: input.dropoff_latitude')
    expect(adminPosSrc).toContain('delivery_address: input.delivery_address')
    expect(adminPosSrc).toContain("source_channel: 'POS'")
  })
})

describe('R231 · ส่งที่บ้านไม่รอพิกัดตอนยืนยัน (UI + RPC 263 แคบเฉพาะ POS)', () => {
  it('UI: ไม่บล็อกปุ่มขายเมื่อยังไม่มีพิกัด/ค่าส่ง — บล็อกเฉพาะปักแล้วเกินเพดาน', () => {
    expect(adminPosSrc).not.toContain("homeFeeState !== 'ok'")
    expect(adminPosSrc).not.toContain('กรุณาปักพิกัดปลายทางบนแผนที่')
    expect(adminPosSrc).toContain('ตกลงหน้าร้าน (ไม่ปักพิกัด)')
    // R232: แถบค่าส่ง idle โชว์เลขที่ตกลงด้วย (ต่อยอด R231 — ข้อความหลักคงเดิม)
    // (ข้อความเต็มอยู่ใน template literal: `— ตกลงหน้าร้าน (ไม่ปักพิกัด)${...} —`)
  })

  it('migration 263: engine ตัวจริง (186 ผ่าน _i 124) + กิ่ง POS ไม่มีพิกัดเท่านั้น', () => {
    expect(mig263Src).toContain('CREATE OR REPLACE FUNCTION public.create_order_with_items(')
    expect(mig263Src).toContain("v_channel = 'POS' AND (p_dropoff_latitude IS NULL OR p_dropoff_longitude IS NULL)")
    expect(mig263Src).toContain('v_delivery_fee := 0;')
    expect(mig263Src).toContain("v_channel IS DISTINCT FROM 'POS'")
    expect(mig263Src).toContain("'third_party_rider'")
    expect(mig263Src).toContain('ERR_BEYOND_SERVICE_AREA')
    expect(mig263Src).toContain('v_max_km')
    // เว็บ/ลูกค้าไม่มีพิกัดยังโดน ERR เหมือนเดิม (เงื่อนไข DISTINCT FROM 'POS')
    expect(mig263Src).toContain("RAISE EXCEPTION 'ERR_MISSING_DELIVERY_COORDS'")
  })
})
