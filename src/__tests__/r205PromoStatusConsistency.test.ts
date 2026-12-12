// ============================================
// Bite Me Baby — R205 (เฟส 1) สถานะในรายการโปรตรงกันทุกหน้า + ตัวเลขนับคิวตรง
//   ต้นตอที่พิสูจน์จากโค้ด (ภาพไลฟ์ Owner 2026-12-12):
//   1) PromotionsTab ป้าย "รอตรวจเนื้อหา" โชว์ทุกโปรแบนเนอร์โดยไม่เช็กอนุมัติจริง → โชว์ตาม approvalById จริง
//   2) ไม่มีการโหลดสถานะอนุมัติในตัวคอมโพเนนต์เลย (ทั้งหน้าเต็มและฝัง) → โหลด listContentApprovals เอง
//   3) ApprovalHistoryTab นับจากรายการที่กรองตามแท็บอยู่ → ตัวเลขอื่นเป็น 0 หลอก → โหลดทุกสถานะครั้งเดียว
//   4) รายการเรียงตามวันที่สร้างล้วน → เรียงตามกลุ่มความสำคัญจาก promoStatus (เฟส 0)
//   5) เปิดใช้โปรนอกช่วงเวลาได้เงียบ ๆ + รหัสโค้ดรูปประโยคไม่มีเตือน → confirm ทั้งสองจุด
// ============================================
import { describe, it, expect } from 'vitest'
import promotionsTabSrc from '../components/admin/PromotionsTab.tsx?raw'
import approvalHistorySrc from '../components/admin/ApprovalHistoryTab.tsx?raw'

describe('R205 เฟส 1 — ป้ายอนุมัติในรายการโปรตามสถานะจริง', () => {
  it('PromotionsTab โหลด approvals เองและผูกป้ายตาม approval state (ไม่ unconditional)', () => {
    expect(promotionsTabSrc).toContain('listContentApprovals({ limit: 500 })')
    expect(promotionsTabSrc).toContain("st.approval === 'pending'")
    expect(promotionsTabSrc).toContain("st.approval === 'approved'")
    expect(promotionsTabSrc).toContain("st.approval === 'rejected'")
    expect(promotionsTabSrc).toContain("st.approval === 'unsent'")
    expect(promotionsTabSrc).toContain('✅ อนุมัติแล้ว')
    expect(promotionsTabSrc).not.toContain("{p.is_banner && (\n                  <Link to=\"/admin/marketing-promotions?tab=approvals\" className=\"badge badge-info text-xs\" title=")
  })

  it('ป้ายหลักเดียวจาก derivePromoDisplayStatus + ขั้นถัดไป + หัวกลุ่มความสำคัญ', () => {
    expect(promotionsTabSrc).toContain('derivePromoDisplayStatus(p, approvalById, todayKey)')
    expect(promotionsTabSrc).toContain('data-testid="promo-status-chip"')
    expect(promotionsTabSrc).toContain('data-testid="promo-next-action"')
    expect(promotionsTabSrc).toContain('PROMO_GROUP_LABELS[st.group]')
    expect(promotionsTabSrc).toContain('sortedPromotions')
  })

  it('เตือนก่อนบันทึกเมื่อรหัสโค้ดมีวรรค/สัญลักษณ์พิเศษ และเตือนเปิดใช้โปรนอกช่วงเวลา', () => {
    expect(promotionsTabSrc).toContain('รหัสโค้ด "${v.code}" มีวรรคหรือสัญลักษณ์พิเศษ')
    expect(promotionsTabSrc).toContain('เปิดใช้ตอนนี้ลูกค้าจะใช้โค้ดไม่ได้ในช่วงนอกเวลา')
  })
})

describe('R205 เฟส 1 — ตัวเลขนับในคิวอนุมัติตรงกับข้อมูลจริง', () => {
  it('ApprovalHistoryTab โหลดทุกสถานะครั้งเดียว (limit 500) และนับจากชุดเดียวกัน', () => {
    expect(approvalHistorySrc).toContain('listContentApprovals({ limit: 500 })')
    expect(approvalHistorySrc).not.toContain('listContentApprovals({ status, limit: 100 })')
    expect(approvalHistorySrc).toContain('// R205 (เฟส 1)')
  })

  it('ข้อความว่างของแท็บ pending บอกทางไปดูรายการที่ตรวจแล้ว', () => {
    expect(approvalHistorySrc).toContain('ไม่มีรายการรออนุมัติ — รายการที่ตรวจแล้วดูได้ที่แท็บ ✅ อนุมัติแล้ว / ❌ ปัดตก ด้านบน')
  })
})
