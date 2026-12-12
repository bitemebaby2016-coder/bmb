// ============================================
// Bite Me Baby — R205 (เฟส 0) promoStatus: สถานะเดียวต่อโปร + ลำดับความสำคัญ
// ============================================
// เคสต้นแบบจากภาพไลฟ์จริงของ Owner (2026-12-12):
//   - "ต้อนรับลูกค้าใหม่": แบนเนอร์+อนุมัติแล้ว แต่ปิดอยู่ (พัก) ช่วงเวลายังใช้ได้
//     → ต้องเป็นกลุ่ม "รอเปิดใช้" ไม่ใช่ "รอตรวจ" และป้ายหลักต้องบอกปิดอยู่
//   - โปร 11.11 / Halloween: หมดอายุ → อยู่ท้ายสุดเสมอ ไม่ปนบน
//   - โปรแบนเนอร์ยังไม่ผ่านคิว → รอตรวจอนุมัติ มาก่อนขั้นเปิดใช้
// ============================================
import { describe, it, expect } from 'vitest'
import { derivePromoDisplayStatus } from '@/lib/promoStatus'

const TODAY = '2026-12-12'
const byId = (m: Record<string, string>) => new Map(Object.entries(m))

describe('derivePromoDisplayStatus — สถานะเดียวจาก 4 มิติ (เฟส 0)', () => {
  it('ใช้ได้จริงครบ: ไม่ใช่แบนเนอร์ เปิดอยู่ ในช่วงเวลา → กลุ่ม 0 เปิดใช้งาน', () => {
    const st = derivePromoDisplayStatus({ is_banner: false, is_active: true, start_date: '2026-12-01', end_date: '2026-12-31' }, byId({}), TODAY)
    expect(st.group).toBe(0)
    expect(st.label).toBe('🟢 เปิดใช้งาน')
    expect(st.approval).toBe('none')
  })

  it('แบนเนอร์อนุมัติแล้วแต่ปิดอยู่ → กลุ่ม 2 ปิดอยู่ (พัก) + ขั้นถัดไปคือเปิดใช้', () => {
    const st = derivePromoDisplayStatus(
      { is_banner: true, is_active: false, approval_id: 'a1', start_date: '2026-12-01', end_date: '2026-12-31' },
      byId({ a1: 'approved' }), TODAY,
    )
    expect(st.group).toBe(2)
    expect(st.label).toBe('⏸️ ปิดอยู่ (พัก)')
    expect(st.approval).toBe('approved')
    expect(st.nextAction?.label).toContain('เปิดใช้')
  })

  it('แบนเนอร์รออนุมัติอยู่ → กลุ่ม 1 รอตรวจ (มาก่อนขั้นเปิดใช้) แม้โปรจะเปิดอยู่', () => {
    const st = derivePromoDisplayStatus(
      { is_banner: true, is_active: true, approval_id: 'a1', start_date: '2026-12-01', end_date: '2026-12-31' },
      byId({ a1: 'pending' }), TODAY,
    )
    expect(st.group).toBe(1)
    expect(st.label).toBe('⏳ รอตรวจอนุมัติ')
    expect(st.nextAction?.href).toBe('/admin/marketing-promotions?tab=approvals')
  })

  it('แบนเนอร์ยังไม่เคยส่งตรวจ (ไม่มี approval_id) → ยังไม่ส่งตรวจ กลุ่ม 1', () => {
    const st = derivePromoDisplayStatus({ is_banner: true, is_active: true }, byId({}), TODAY)
    expect(st.approval).toBe('unsent')
    expect(st.group).toBe(1)
  })

  it('ปัดตก → กลุ่ม 4 ปัดตกแล้ว (ใต้สุดรองจากหมดอายุ)', () => {
    const st = derivePromoDisplayStatus(
      { is_banner: true, is_active: true, approval_id: 'a1', start_date: '2026-12-01', end_date: '2026-12-31' },
      byId({ a1: 'rejected' }), TODAY,
    )
    expect(st.group).toBe(4)
    expect(st.label).toBe('❌ ปัดตกแล้ว')
    expect(st.tone).toBe('danger')
  })

  it('หมดอายุ → กลุ่ม 5 ท้ายสุดเสมอ แม้จะอนุมัติแล้ว/เปิดอยู่', () => {
    const st = derivePromoDisplayStatus(
      { is_banner: true, is_active: true, approval_id: 'a1', start_date: '2026-11-11', end_date: '2026-11-12' },
      byId({ a1: 'approved' }), TODAY,
    )
    expect(st.group).toBe(5)
    expect(st.label).toBe('⌛ หมดอายุแล้ว')
    expect(st.window).toBe('expired')
  })

  it('ยังไม่ถึงวันเริ่ม → ยังไม่เริ่ม กลุ่ม 3', () => {
    const st = derivePromoDisplayStatus({ is_banner: false, is_active: true, start_date: '2027-01-01', end_date: null }, byId({}), TODAY)
    expect(st.group).toBe(3)
    expect(st.window).toBe('upcoming')
  })

  it('ลำดับกลุ่มเรียงตามความสำคัญ: ใช้ได้จริง < รอตรวจ < รอเปิดใช้ < ยังไม่เริ่ม < ปัดตก < หมดอายุ', () => {
    const groups = [
      derivePromoDisplayStatus({ is_active: true }, byId({}), TODAY).group,
      derivePromoDisplayStatus({ is_banner: true, is_active: true, approval_id: 'a' }, byId({ a: 'pending' }), TODAY).group,
      derivePromoDisplayStatus({ is_banner: true, is_active: false, approval_id: 'a' }, byId({ a: 'approved' }), TODAY).group,
      derivePromoDisplayStatus({ is_active: true, start_date: '2027-01-01' }, byId({}), TODAY).group,
      derivePromoDisplayStatus({ is_banner: true, is_active: true, approval_id: 'a' }, byId({ a: 'rejected' }), TODAY).group,
      derivePromoDisplayStatus({ is_active: true, end_date: '2026-01-01' }, byId({}), TODAY).group,
    ]
    expect(groups).toEqual([0, 1, 2, 3, 4, 5])
  })
})
