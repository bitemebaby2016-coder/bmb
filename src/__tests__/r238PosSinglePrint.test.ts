// ============================================
// Bite Me Baby — R238: POS ออกสติกเกอร์ 2 ดวง/ออเดอร์ (Owner live 2026-12-27)
// อาการ: เชื่อมเครื่องพิมพ์แล้วพิมพ์อัตโนมัติเอง ออกมา 2 ดวงของออเดอร์เดียวกัน
//   (BMB-20261227-300 เวลา 15:10 + 15:11 · เนื้อหาเดียวกันเป๊ะ)
// ต้นเหตุ: ใบครัวกับสติกเกอร์คือกระดาษใบเดียวกัน (R27) แต่หลังขาย POS ยิง
//   1) runAutoPrint(kitchen_ticket) -> printViaTransport พิมพ์สติกเกอร์ออกจริง
//      แล้ว mark แค่ 'sent' (ไม่ printed)
//   2) รอบสติกเกอร์ Bluetooth (printStickerRoll) พิมพ์ใบเดียวกันอีกครั้ง
//   สองระบบคนละ job_type คนละแถว ข้ามกันไม่ได้ -> ซ้ำ 2 ดวงเสมอเมื่อเปิดทั้งคู่
// แก้ตาม Owner เลือก: เหลือทางพิมพ์กระดาษเดียวหลังขาย POS = รอบสติกเกอร์
//   Bluetooth (autoPrintStickers คุม) · ใบครัวยังเปิดงาน/ยืนยันสถานะตามเดิม
//   (defer: mark 'sent' รอไว้ ไม่ยิงกระดาษ) แล้วปิด 'printed' หลังสติกเกอร์
//   สำเร็จจริงผ่าน settleDeferredKitchenJobs · สติกเกอร์ปิด/ไม่มี Bluetooth =
//   ใบครัวพิมพ์เองตามเดิมทุกตัวอักษร · ศูนย์ออเดอร์ไม่เปลี่ยน (ยังไม่ส่ง defer)
// ============================================
import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockState = vi.hoisted(() => ({
  printJobs: [] as Array<{ id: string; job_type: string; status: string }>,
  marked: [] as Array<{ id: string; status: string; error?: string }>,
  niimbotCalls: 0,
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: vi.fn(async (name: string, params?: { p_job_id?: string; p_status?: string; p_error?: string }) => {
      if (name === 'mark_print_job' && params?.p_job_id) {
        mockState.marked.push({ id: params.p_job_id, status: String(params.p_status ?? ''), error: params.p_error })
      }
      return { data: null, error: null }
    }),
    from: vi.fn(() => ({
      select: () => ({
        eq: () => ({
          order: async () => ({ data: mockState.printJobs, error: null }),
        }),
      }),
    })),
  },
}))
vi.mock('@/lib/niimbotBt', () => ({
  niimbotSupported: () => true,
  niimbotPrintStickers: vi.fn(async () => { mockState.niimbotCalls += 1 }),
  describeNiimbotError: (e: unknown) => String(e),
}))
vi.mock('@/lib/stickerPng', async (importOriginal) => {
  const actual = await importOriginal() as Record<string, unknown>
  return {
    ...actual,
    renderStickerPngPages: vi.fn(async () => ['png-bmb']),
    planStickerLayout: vi.fn(() => ({ pages: 1 })),
    describeStickerPlan: vi.fn(() => 'plan'),
    createCanvasTextMeasurer: vi.fn(() => undefined),
  }
})
vi.mock('@/lib/stickerPos50x30', async (importOriginal) => {
  const actual = await importOriginal() as Record<string, unknown>
  return {
    ...actual,
    renderPosStickerPngPages: vi.fn(async () => ['png-pos']),
    buildPosStickerHtml: vi.fn(async () => '<html><body>pos</body></html>'),
    planPosStickerLayout: vi.fn(() => ({ pages: 1 })),
    describePosStickerPlan: vi.fn(() => 'POS50x30 (mock)'),
  }
})

import {
  runAutoPrint,
  settleDeferredKitchenJobs,
  DEFAULT_PRINTER_SETTINGS,
  type PrintOrderData,
} from '@/lib/printService'
import adminPosSrc from '@/pages/admin/AdminPos.tsx?raw'
import adminOrdersSrc from '@/pages/admin/AdminOrders.tsx?raw'

const order: PrintOrderData = {
  order_number: 'BMB-20261227-300',
  items: [{ product_name: 'เมนูทดสอบ', quantity: 1, unit_price: 100 }],
  total_amount: 100,
  source_channel: 'POS',
}

beforeEach(() => {
  mockState.printJobs = [{ id: 'pj-BMB-20261227-300-kitchen_ticket', job_type: 'kitchen_ticket', status: 'requested' }]
  mockState.marked = []
  mockState.niimbotCalls = 0
  vi.spyOn(console, 'info').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('R238 · runAutoPrint defer — ใบครัวไม่ยิงกระดาษซ้ำเมื่อสติกเกอร์จะพิมพ์ต่อ', () => {
  it('defer=true: ไม่แตะเครื่องพิมพ์เลย · mark เฉพาะ sent (รอวงจรปิด printed)', async () => {
    const results = await runAutoPrint(order, 'kitchen_ticket', { ...DEFAULT_PRINTER_SETTINGS }, { deferKitchenToSticker: true })
    expect(mockState.niimbotCalls).toBe(0)
    expect(results).toEqual([{ jobId: 'pj-BMB-20261227-300-kitchen_ticket', status: 'sent' }])
    expect(mockState.marked).toEqual([{ id: 'pj-BMB-20261227-300-kitchen_ticket', status: 'sent', error: undefined }])
  })

  it('ไม่มี defer (ศูนย์ออเดอร์/สติกเกอร์ปิดอยู่): พฤติกรรมเดิมเป๊ะ — พิมพ์ออกจริงแล้ว sent', async () => {
    const results = await runAutoPrint(order, 'kitchen_ticket', { ...DEFAULT_PRINTER_SETTINGS })
    expect(mockState.niimbotCalls).toBeGreaterThan(0)
    expect(results[0]?.status).toBe('sent')
  })

  it('งานครัว failed + defer: ย้อน requested ก่อนแล้ว sent (retry gate ของ state machine)', async () => {
    mockState.printJobs = [{ id: 'pj-x-kitchen_ticket', job_type: 'kitchen_ticket', status: 'failed' }]
    const results = await runAutoPrint({ ...order, order_number: 'pj-x' }, 'kitchen_ticket', { ...DEFAULT_PRINTER_SETTINGS }, { deferKitchenToSticker: true })
    expect(results).toEqual([{ jobId: 'pj-x-kitchen_ticket', status: 'sent' }])
    expect(mockState.marked.map((m) => m.status)).toEqual(['requested', 'sent'])
    expect(mockState.niimbotCalls).toBe(0)
  })
})


describe('R238 · settleDeferredKitchenJobs — ปิดวงจรหลังสติกเกอร์จบ', () => {
  it('สำเร็จ: sent→printed ทุกแถวที่เลื่อนไว้ (คืนจำนวนที่ปิดได้)', async () => {
    const n = await settleDeferredKitchenJobs(['pj-a-kitchen_ticket', 'pj-b-kitchen_ticket'], true)
    expect(n).toBe(2)
    expect(mockState.marked.map((m) => m.status)).toEqual(['printed', 'printed'])
  })

  it('สติกเกอร์ล้ม: sent→failed พร้อมเหตุ (งานกลับไปพิมพ์ซ้ำได้ ไม่ค้าง printed ปลอม)', async () => {
    const n = await settleDeferredKitchenJobs(['pj-a-kitchen_ticket'], false, 'BLE หลุด')
    expect(n).toBe(1)
    expect(mockState.marked).toEqual([{ id: 'pj-a-kitchen_ticket', status: 'failed', error: 'BLE หลุด' }])
  })

  it('ว่าง/มีค่าว่างปน: ข้ามเงียบไม่ mark มั่ว', async () => {
    expect(await settleDeferredKitchenJobs([], true)).toBe(0)
    expect(await settleDeferredKitchenJobs([''], true)).toBe(0)
    expect(mockState.marked).toEqual([])
  })
})

describe('R238 · POS หลังขาย — ทางพิมพ์กระดาษเดียว (source contracts)', () => {
  it('POS ส่ง defer เฉพาะเมื่อสติกเกอร์จะพิมพ์จริง (autoPrintStickers + รองรับ Bluetooth)', () => {
    expect(adminPosSrc).toContain('const stickerWillPrint = settings.autoPrintStickers === true && niimbotSupported()')
    expect(adminPosSrc).toContain("{ deferKitchenToSticker: stickerWillPrint }")
    expect(adminPosSrc).toContain('settleDeferredKitchenJobs(deferredKitchenJobIds, true)')
    expect(adminPosSrc).toContain('settleDeferredKitchenJobs(deferredKitchenJobIds, false, describeStickerRollError(e))')
  })

  it('สติกเกอร์ปิดอยู่ = ใบครัวพิมพ์เองเหมือนเดิม (ไม่ defer)', () => {
    expect(adminPosSrc).toContain("settings.autoPrintStickers === true")
    expect(adminPosSrc).toContain('สวิตช์ Auto-Print สติกเกอร์ปิดอยู่')
  })

describe('R238 · ศูนย์ออเดอร์ (ขยายตาม Owner) — วงจรเดียวไม่แข่งกัน', () => {
  it('acceptOrderCore: settings โหลดครั้งเดียว → ใบครัว defer → สติกเกอร์ settle ต่อเนื่อง', () => {
    expect(adminOrdersSrc).toContain('const stickerWillPrint = settings?.autoPrintStickers === true && niimbotSupported()')
    expect(adminOrdersSrc).toContain('await autoPrintKitchenTicket(orderNumber, settings, stickerWillPrint)')
    expect(adminOrdersSrc).toContain('await autoPrintStickerRoll(orderNumber, settings, deferredKitchenJobIds, stickerWillPrint)')
  })

  it('พิมพ์เองไม่เปลี่ยน: ปุ่มพิมพ์เอง/พิมพ์ซ้ำยังไม่มี defer (เจตนากดเองชัดแล้ว)', () => {
    expect(adminOrdersSrc).toContain('async function printOrderManually')
    expect(adminOrdersSrc).toContain('async function printStickerManually')
    // runAutoPrint ในศูนย์ออเดอร์ต้องมี opts defer เฉพาะ path ออโต้เท่านั้น
    expect(adminOrdersSrc).toContain("{ deferKitchenToSticker }")
  })
})

})
