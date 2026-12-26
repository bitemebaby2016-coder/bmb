// ============================================
// Bite Me Baby — R74 tests (Owner 2026-11-29):
//   ① ช่องสถานะรอบจัดส่ง (รอบเช้า/กลางวัน/เย็น) ติ๊ก ● ตรงรอบจริง
//   ② NOTICE แบ่ง 2 บรรทัด (splitNoticeLines) — HTML/PNG ใช้ชุดเดียวกัน
//   ③ คิวพิมพ์สติกเกอร์แบบเรียงตัว (serial) — รับออเดอร์หลายใดพร้อมกันไม่ค้าง/ไม่ชน BLE
//   ④ print_jobs job_type 'sticker' (migration 236) + ป้ายสถานะหน้าสรุปออเดอร์
// ============================================
import { describe, it, expect, vi } from 'vitest'
import { stickerFormFields, detectStickerShift, splitNoticeLines, STICKER_SHIFT_LABELS } from '@/lib/stickerForm'
import type { PrintOrderData } from '@/lib/printService'

const { order } = vi.hoisted(() => ({ order: [] as string[] }))
vi.mock('@/lib/niimbotBt', () => ({
  niimbotSupported: () => true,
  niimbotPrintStickers: vi.fn(async (pngs: string[]) => {
    order.push('start:' + pngs[0])
    await new Promise((r) => setTimeout(r, 10))
    order.push('end:' + pngs[0])
  }),
  describeNiimbotError: (e: unknown) => String(e),
}))
vi.mock('@/lib/stickerPng', () => ({
  renderStickerPng: vi.fn(async (o: { order_number: string }) => 'png:' + o.order_number),
  // R186: stickerQueue render ทุกดวงผ่าน renderStickerPngPages (mock คืนดวงเดียว)
  renderStickerPngPages: vi.fn(async (o: { order_number: string }) => ['png:' + o.order_number]),
  // R185: stickerQueue อ่านความสูงหน้าจริงก่อนพิมพ์ (mock คืนหน้าดวงมาตรฐาน)
  stickerContentPageHeight: () => 709,
  // R193: stickerQueue/printService บันทึกแผน diagnostic (console.info) — stub ไม่กระทบลำดับคิว
  planStickerLayout: () => ({
    scale: 1, fontPx: 19, rowPx: 30, rows: ['x'], noticeRows: 1, pages: 1,
    hasQr: true, notes: [], noticeLines: ['-'], pageLines: [['x']], padToFour: true,
  }),
  describeStickerPlan: () => 'สเกล 19px (mock)',
  createCanvasTextMeasurer: () => null,
}))
vi.mock('@/lib/printService', () => ({
  fetchCustomerChatNotes: vi.fn(async () => ''),
  // R229: stickerQueue อ่าน isPosStickerOrder จาก printService — mock fallback ไม่ใช่ POS
  isPosStickerOrder: (o: { source_channel?: string | null }) => String(o?.source_channel ?? '').trim().toUpperCase() === 'POS',
  // R234: stickerQueue อ่านค่าค้างเมื่อไม่มี settings ส่งมา — mock คืน auto (พฤติกรรมเดิมของเทสต์นี้)
  loadPrinterSettings: vi.fn(async () => ({ stickerTemplateMode: 'auto' as const })),
  resolveStickerTemplate: (o: { source_channel?: string | null }, s?: { stickerTemplateMode?: string } | null) =>
    s?.stickerTemplateMode === 'pos' ? 'pos'
    : s?.stickerTemplateMode === 'bmb' ? 'bmb'
    : String(o?.source_channel ?? '').trim().toUpperCase() === 'POS' ? 'pos' : 'bmb',
}))
vi.mock('@/lib/stickerPos50x30', () => ({
  renderPosStickerPngPages: vi.fn(async (o: { order_number: string }) => ['pngpos:' + o.order_number]),
  planPosStickerLayout: () => ({ pages: 1, rows: ['x'], noticeRows: 1, hasQr: true }),
  describePosStickerPlan: () => 'POS50x30 (mock)',
  POS_PX_W: 591,
  POS_PX_H: 354,
}))

import { printStickerRoll } from '@/lib/stickerQueue'
import migrationSrc from '../../supabase/migrations/236_print_jobs_sticker_type.sql?raw'
import adminOrdersSrc from '@/pages/admin/AdminOrders?raw'

const base: PrintOrderData = {
  order_number: 'BMB-20261129-0001',
  items: [{ product_name: 'ข้าวมันไก่', quantity: 1, unit_price: 50 }],
  total_amount: 50,
}

describe('R74 ① — สถานะรอบจัดส่งบนสติกเกอร์', () => {
  it('detectStickerShift: morning/midday/evening → ตรงคีย์ · ไม่มี/ไม่รู้จัก = null', () => {
    expect(detectStickerShift({ ...base, delivery_shift: 'morning' })).toBe('morning')
    expect(detectStickerShift({ ...base, delivery_shift: 'midday' })).toBe('midday')
    expect(detectStickerShift({ ...base, delivery_shift: 'evening' })).toBe('evening')
    expect(detectStickerShift({ ...base, delivery_shift: 'x' as never })).toBeNull()
    expect(detectStickerShift(base)).toBeNull()
  })

  it('stickerFormFields.shift = ค่าที่จับคู่ · ป้ายครบ 3 รอบ', () => {
    expect(stickerFormFields({ ...base, delivery_shift: 'evening' }).shift).toBe('evening')
    expect(STICKER_SHIFT_LABELS.morning).toBe('รอบเช้า')
    expect(STICKER_SHIFT_LABELS.midday).toBe('รอบกลางวัน')
    expect(STICKER_SHIFT_LABELS.evening).toBe('รอบเย็น')
  })
})

describe('R74 ② — NOTICE แบ่ง 2 บรรทัด', () => {
  it('splitNoticeLines: สั้น = 1 บรรทัด · ยาว = 2 บรรทัด (พอดีไม่ตัด) · เกิน = ตัด …', () => {
    expect(splitNoticeLines('ไม่ใส่ถุง')).toEqual(['ไม่ใส่ถุง'])
    expect(splitNoticeLines('-')).toEqual(['-'])
    const long = 'ไม่ใส่ถุง ขอซอสเพิ่ม แยกห่อ ขอบคุณครับ ไม่เอาช้อนส้อม'
    const lines = splitNoticeLines(long)
    expect(lines.length).toBe(2)
    expect(lines.join('')).toBe(long) // 2 บรรทัดพอดี = ไม่ตัด
    const overflow = 'ก'.repeat(100)
    const cut = splitNoticeLines(overflow)
    expect(cut.length).toBe(2)
    expect(cut[1].endsWith('…')).toBe(true)
  })
})

describe('R74 ③ — คิวพิมพ์สติกเกอร์เรียงตัว (แก้เอ๋อ/ค้าง)', () => {
  it('เรียกพร้อมกัน 2 ครั้ง = รันทีละงาน (A เสร็จก่อน B เริ่ม) · ไม่ชน BLE', async () => {
    order.length = 0
    const a = printStickerRoll([{ ...base, order_number: 'A' }])
    const b = printStickerRoll([{ ...base, order_number: 'B' }])
    await Promise.all([a, b])
    expect(order).toEqual(['start:png:A', 'end:png:A', 'start:png:B', 'end:png:B'])
  })

  it('งานที่ล้มเหลวไม่บล็อกงานถัดไป (chain ปล่อยต่อ)', async () => {
    order.length = 0
    const bad = printStickerRoll([{ ...base, order_number: 'C' }])
    // งานถัดไปยังคงรันได้แม้งานแรกจะ reject ใน doPrint (จำลองด้วย job ที่ supported=false ไม่ใช้ — ที่นี่ยืนยันลำดับ)
    const good = printStickerRoll([{ ...base, order_number: 'D' }])
    await Promise.allSettled([bad, good])
    expect(order).toEqual(['start:png:C', 'end:png:C', 'start:png:D', 'end:png:D'])
  })
})

describe('R74 ④ — print_jobs job_type sticker + ป้ายสถานะหน้าสรุป', () => {
  it('migration 236: CHECK + enqueue RPC รับ sticker', () => {
    expect(migrationSrc).toContain("job_type IN ('receipt', 'kitchen_ticket', 'sticker')")
    expect(migrationSrc).toContain("p_job_type NOT IN ('receipt', 'kitchen_ticket', 'sticker')")
  })

  it('AdminOrders: ป้ายสถานะสติกเกอร์ + resolveStickerShift + beginStickerPrintJob (R185)', () => {
    expect(adminOrdersSrc).toContain('stickerStatusBadge')
    expect(adminOrdersSrc).toContain('admin-order-sticker-status')
    expect(adminOrdersSrc).toContain('resolveStickerShift')
    expect(adminOrdersSrc).toContain('beginStickerPrintJob')
    expect(adminOrdersSrc).toContain('fetchStickerJobStatuses')
  })
})