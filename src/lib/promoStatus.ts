// ============================================
// Bite Me Baby — R205 (เฟส 0): สถานะโปรเดียว (single display status) ต่อโปรโมชั่น
// ============================================
// ต้นตอที่สถานะตีกัน (Owner 2026-12-12): แต่ละหน้าบอกสถานะคนละคำจากคนละมิติ
//   - ป้าย "รอตรวจเนื้อหา" เดิมโชว์ทุกโปรแบนเนอร์ตลอดกาลโดยไม่ดูอนุมัติจริง
//   - ป้าย เปิดใช้งาน/พักชั่วคราว (is_active) แยกจากอนุมัติและช่วงวันที่
//   - โปรหมดอายุไม่มีป้ายของตัวเอง ปนกับโปรใช้ได้ ลำดับเรียงตามวันที่สร้างอย่างเดียว
// แก้ที่ต้นทาง: ฟังก์ชัน pure เดียวแปลง (อนุมัติ, เปิด/ปิด, ช่วงวันที่, แบนเนอร์)
//   → สถานะหลัก + กลุ่มลำดับความสำคัญ + "ขั้นถัดไป" ให้ทุกหน้าอ่านเหมือนกัน
// ============================================

export interface PromoStatusInput {
  is_banner?: boolean | null
  is_active?: boolean | null
  approval_id?: string | null
  start_date?: string | null
  end_date?: string | null
}

export type PromoApprovalState = 'none' | 'unsent' | 'pending' | 'approved' | 'rejected' | 'unknown'
export type PromoWindowState = 'in' | 'upcoming' | 'expired'
export type PromoStatusTone = 'success' | 'warning' | 'danger' | 'info' | 'muted'

export interface PromoNextAction {
  label: string
  href?: string
}

export interface PromoDisplayStatus {
  approval: PromoApprovalState
  window: PromoWindowState
  /** กลุ่มลำดับความสำคัญสำหรับเรียงรายการ (น้อย = สำคัญ/ทำก่อน) */
  group: number
  /** ป้ายสถานะหลักป้ายเดียว */
  label: string
  tone: PromoStatusTone
  nextAction: PromoNextAction | null
}

export const PROMO_GROUP_LABELS: Record<number, string> = {
  0: '🟢 กำลังใช้ได้จริง',
  1: '⏳ รอตรวจอนุมัติ',
  2: '✅ อนุมัติแล้ว — รอเปิดใช้',
  3: '🗓️ ยังไม่เริ่ม',
  4: '❌ ปัดตกแล้ว',
  5: '⌛ หมดอายุแล้ว',
}

const APPROVAL_QUEUE_HREF = '/admin/marketing-promotions?tab=approvals'

function windowOf(p: PromoStatusInput, todayKey: string): PromoWindowState {
  const start = String(p.start_date || '').slice(0, 10)
  const end = String(p.end_date || '').slice(0, 10)
  if (end && todayKey > end) return 'expired'
  if (start && todayKey < start) return 'upcoming'
  return 'in'
}

function approvalOf(p: PromoStatusInput, approvalStatusById: ReadonlyMap<string, string>): PromoApprovalState {
  if (!p.is_banner) return 'none'
  if (!p.approval_id) return 'unsent'
  const s = approvalStatusById.get(p.approval_id)
  if (s === 'approved' || s === 'pending' || s === 'rejected') return s
  return 'unknown'
}

/**
 * สถานะแสดงผลเดียวของโปร — ลำดับตัดสิน (สำคัญก่อน):
 * ปัดตก > หมดอายุ/ยังไม่เริ่ม > รออนุมัติ/ยังไม่ส่ง > อนุมัติแล้วแต่ปิดอยู่ > กำลังใช้ได้
 * (ปัดตก/หมดอายุอยู่ใต้สุดของกลุ่มเพราะแก้ด้วยการส่งใหม่/แก้วันที่ ไม่ใช่ขั้นถัดไปทันที)
 */
export function derivePromoDisplayStatus(
  p: PromoStatusInput,
  approvalStatusById: ReadonlyMap<string, string>,
  todayKey: string,
): PromoDisplayStatus {
  const approval = approvalOf(p, approvalStatusById)
  const win = windowOf(p, todayKey)
  const active = p.is_active !== false

  if (approval === 'rejected') {
    return { approval, window: win, group: 4, label: '❌ ปัดตกแล้ว', tone: 'danger', nextAction: { label: 'ส่งตรวจใหม่ที่คิวอนุมัติ', href: APPROVAL_QUEUE_HREF } }
  }
  if (win === 'expired') {
    return { approval, window: win, group: 5, label: '⌛ หมดอายุแล้ว', tone: 'muted', nextAction: { label: 'แก้วันที่หรือสร้างโปรใหม่' } }
  }
  if (approval === 'pending' || approval === 'unsent' || approval === 'unknown') {
    return {
      approval, window: win, group: 1,
      label: approval === 'pending' ? '⏳ รอตรวจอนุมัติ' : approval === 'unsent' ? '📝 ยังไม่ส่งตรวจ' : '❔ สถานะตรวจไม่ทราบ',
      tone: 'warning',
      nextAction: { label: 'ไปตรวจอนุมัติ', href: APPROVAL_QUEUE_HREF },
    }
  }
  if (win === 'upcoming') {
    return { approval, window: win, group: 3, label: '🗓️ ยังไม่เริ่ม', tone: 'info', nextAction: { label: 'รอถึงวันเริ่ม หรือแก้วันที่เริ่ม' } }
  }
  if (!active) {
    return { approval, window: win, group: 2, label: '⏸️ ปิดอยู่ (พัก)', tone: 'warning', nextAction: { label: 'เปิดใช้โปรนี้' } }
  }
  return {
    approval, window: win, group: 0, label: '🟢 เปิดใช้งาน', tone: 'success',
    nextAction: p.is_banner ? { label: 'เพิ่มการ์ดใน Floating Ad ให้แสดงหน้าแรก' } : null,
  }
}
