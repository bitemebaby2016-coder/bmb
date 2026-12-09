// ============================================
// Bite Me Baby — R185 tests (Owner 2026-12-09):
// "ช่วยทำสัญลักษณ์ให้ด้วยว่าออเดอร์ไหนปริ้นสติ้กเกอร์ไปแล้วได้ไหม
//  บางครั้งมันไม่ได้ปริ้นอัตโนมัติ กลัวหลงออเดอร์"
// - ป้ายต่อออเดอร์ชัดทุกสถานะ (printed ✅ / sent·ack ⏳รอยืนยัน / failed ❌ / requested ⏳ / ไม่มีงาน 🏷)
// - isStickerOutstanding: ค้างพิมพ์ = ไม่ใช่ printed และออเดอร์ยังไม่จบ (pending/cancelled/failed ไม่นับ)
// - stickerJobBeginMarks: ลำดับ mark ตาม state machine m128 (failed→requested→sent · ack ข้าม · printed ไม่แตะ)
// - AdminOrders: ตัวกรอง+ตัวนับ+แถบเตือนค้างพิมพ์ + ปุ่มพิมพ์สติกเกอร์เองต่อการ์ด
// ============================================
import { describe, it, expect } from 'vitest'
import { stickerStatusBadge, isStickerOutstanding, stickerJobBeginMarks } from '@/lib/printService'
import adminOrdersSrc from '@/pages/admin/AdminOrders.tsx?raw'

describe('R185 — stickerStatusBadge: สัญลักษณ์ทุกสถานะชัด ไม่พึ่งสีอย่างเดียว', () => {
  it('printed = ✅ เขียว + ไม่ค้าง', () => {
    const b = stickerStatusBadge('printed')
    expect(b.label).toContain('✅')
    expect(b.label).toContain('พิมพ์สติกเกอร์แล้ว')
    expect(b.cls).toBe('badge-success')
    expect(b.outstanding).toBe(false)
  })

  it('sent/acknowledged = รอยืนยัน (ยังถือว่าค้างจนกว่า printed)', () => {
    expect(stickerStatusBadge('sent').outstanding).toBe(true)
    expect(stickerStatusBadge('sent').label).toContain('รอยืนยัน')
    expect(stickerStatusBadge('acknowledged').outstanding).toBe(true)
    expect(stickerStatusBadge('acknowledged').label).toContain('เครื่องรับสติกเกอร์แล้ว')
  })

  it('failed = ❌ แดง · requested = ⏳ เหลือง · ไม่มีงาน = 🏷 เหลือง (ไม่ใช่สีจืดมองข้าม)', () => {
    expect(stickerStatusBadge('failed')).toMatchObject({ cls: 'badge-danger', outstanding: true })
    expect(stickerStatusBadge('failed').label).toContain('ไม่สำเร็จ')
    expect(stickerStatusBadge('requested')).toMatchObject({ cls: 'badge-warning', outstanding: true })
    const none = stickerStatusBadge(undefined)
    expect(none.label).toContain('🏷 ยังไม่พิมพ์สติกเกอร์')
    expect(none.cls).toBe('badge-warning')
    expect(none.outstanding).toBe(true)
  })
})

describe('R185 — isStickerOutstanding: ออเดอร์ไหนถือว่าค้างพิมพ์ (กันหลง)', () => {
  it('pending (ยังไม่รับ — สติกเกอร์พิมพ์ตอนรับ) / cancelled / failed = ไม่นับว่าค้าง แม้ไม่มีงานพิมพ์', () => {
    expect(isStickerOutstanding('pending', undefined)).toBe(false)
    expect(isStickerOutstanding('pending', 'failed')).toBe(false)
    expect(isStickerOutstanding('cancelled', undefined)).toBe(false)
    expect(isStickerOutstanding('failed', undefined)).toBe(false)
  })

  it('รับแล้วทุกสถานะที่ยังไม่ printed = ค้าง (รวม delivered ที่หลงพิมพ์)', () => {
    for (const s of ['confirmed', 'preparing', 'ready_for_dispatch', 'dispatched', 'in_transit', 'arrived', 'delivered']) {
      expect(isStickerOutstanding(s, undefined), s).toBe(true)
      expect(isStickerOutstanding(s, 'failed'), s).toBe(true)
      expect(isStickerOutstanding(s, 'printed'), s).toBe(false)
    }
  })
})

describe('R185 — stickerJobBeginMarks: เคารพ state machine m128', () => {
  it('failed ต้องย้อน requested ก่อน (retry gate) แล้วค่อย sent', () => {
    expect(stickerJobBeginMarks('failed')).toEqual(['requested', 'sent'])
  })

  it('acknowledged/printed = ไม่แตะสถานะ (ห้ามถอยหลัง/ปลายทาง)', () => {
    expect(stickerJobBeginMarks('acknowledged')).toEqual([])
    expect(stickerJobBeginMarks('printed')).toEqual([])
  })

  it('requested/sent/ยังไม่มีงาน = [sent] (sent ซ้ำเป็น no-op ใน RPC)', () => {
    expect(stickerJobBeginMarks('requested')).toEqual(['sent'])
    expect(stickerJobBeginMarks('sent')).toEqual(['sent'])
    expect(stickerJobBeginMarks(undefined)).toEqual(['sent'])
  })
})

describe('R185 — AdminOrders: ตัวกรอง/ตัวนับ/แถบเตือน/ปุ่มพิมพ์เอง (source contract)', () => {
  it('มีปุ่มกรองค้างพิมพ์ + ตัวนับ + แถบเตือน (testid ครบ)', () => {
    expect(adminOrdersSrc).toContain('data-testid="sticker-pending-filter"')
    expect(adminOrdersSrc).toContain('data-testid="sticker-pending-count"')
    expect(adminOrdersSrc).toContain('data-testid="sticker-pending-banner"')
    expect(adminOrdersSrc).toContain('isStickerOutstanding')
    expect(adminOrdersSrc).toContain('stickerOnlyPending')
  })

  it('มีปุ่มพิมพ์สติกเกอร์เองต่อการ์ด + handler ที่ข้ามสวิตช์auto (กดเอง=เจตนาชัด)', () => {
    expect(adminOrdersSrc).toContain('print-sticker-')
    expect(adminOrdersSrc).toContain('printStickerManually')
    expect(adminOrdersSrc).toContain('beginStickerPrintJob')
    expect(adminOrdersSrc).toContain('finishStickerPrintJob')
  })

  it('ป้ายรีเฟรชทันทีหลังพิมพ์ (ไม่ต้องรอโหลดหน้าใหม่)', () => {
    expect(adminOrdersSrc).toContain('refreshStickerStatus')
  })
})
