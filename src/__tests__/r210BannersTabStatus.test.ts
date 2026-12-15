// ============================================
// Bite Me Baby — UXSWEEP P0-2 (R210) BannersTab ป้ายสถานะต้อง derive จาก promoStatus จริง
//   เดิม: ป้าย "🛡️ รอตรวจเนื้อหา" โชว์ทุกโปรแบนเนอร์แบบ unconditional (บั๊กคลาส R203/R205
//   ที่แก้ใน PromotionsTab แล้วแต่ BannersTab เป็น component แยกจึงหลุด)
//   แก้: โหลด approvals เอง (listContentApprovals limit 500 แบบ PromotionsTab เป๊ะ)
//   + derivePromoDisplayStatus ตัวเดียวกับทุกหน้า + ป้ายอนุมัติเฉพาะเมื่อสถานะตรงจริง
// ============================================
import { describe, it, expect } from 'vitest'
import bannersTabSrc from '../components/admin/BannersTab.tsx?raw'

describe('R210 P0-2 — BannersTab สถานะโปรderiveจาก promoStatus (ไม่มีป้ายรอตรวจตลอดกาล)', () => {
  it('โหลด approval map จากคิว CNT-01 แบบเดียวกับ PromotionsTab', () => {
    expect(bannersTabSrc).toContain("listContentApprovals({ limit: 500 })")
    expect(bannersTabSrc).toContain('setApprovalById(new Map(rows.map((r) => [r.id, r.status])))')
  })

  it('derive สถานะด้วย derivePromoDisplayStatus + bangkokDateKey เหมือน PromotionsTab', () => {
    expect(bannersTabSrc).toContain('derivePromoDisplayStatus(p, approvalById, todayKey)')
    expect(bannersTabSrc).toContain('const todayKey = bangkokDateKey()')
    expect(bannersTabSrc).toContain('data-testid="banner-status-chip"')
  })

  it('ป้าย "รอตรวจเนื้อหา" แสดงเฉพาะเมื่อ approval === pending เท่านั้น', () => {
    // ป้ายต้องอยู่ใต้เงื่อนไข pending — ห้ามมี span unconditional แบบเดิมอีก
    expect(bannersTabSrc).toContain("st.approval === 'pending'")
    expect(bannersTabSrc).toContain("st.approval === 'approved'")
    expect(bannersTabSrc).toContain("st.approval === 'unsent'")
    const unconditional = bannersTabSrc.includes('<span className="badge badge-info text-xs">🛡️ รอตรวจเนื้อหา</span>')
    expect(unconditional).toBe(false)
  })

  it('เรียงตามกลุ่มสถานะ (ใช้ได้จริงก่อน) แบบ PromotionsTab', () => {
    expect(bannersTabSrc).toContain('statusOf(a).group')
    expect(bannersTabSrc).toContain('data-testid="banner-next-action"')
  })
})
