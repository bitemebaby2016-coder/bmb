// ============================================
// Bite Me Baby — Promotion context filter (pure)
// ============================================
// R213 (แผน .kilo/plans/1797482232327 — Task 5): AI พูดถึงได้เฉพาะโปรที่ "ใช้ได้จริง
// ณ วันนี้ (Asia/Bangkok)":
//   - is_active = true
//   - อยู่ในช่วงวันที่ (start_date ≤ วันนี้ ≤ end_date · ค่า NULL = ไม่จำกัดด้านนั้น)
//   - โปรแบนเนอร์ (is_banner) ต้องผ่านคิวอนุมัติแล้ว (content_approvals.status='approved')
//     — R203: โปรที่รออนุมัติ/ยังไม่ส่งตรวจ ห้ามหลุดเข้า context เด็ดขาด
// ZERO-FAKE fail-closed: อ่านสถานะอนุมัติไม่ได้ (approvalStatusById = null) →
// โปรแบนเนอร์ถูกตัดออกทั้งหมด (ไม่มีทางเสี่ยงบอกโปรที่ยังไม่อนุมัติ)
//
// บทบาทการใช้งาน: ตัวกรองนี้คุมเฉพาะ "ข้อมูลที่ AI บอกลูกค้า" — authority การใช้โปรจริง
// ยังอยู่ที่ evaluateCoupon/fetchCouponEvaluation + server (migration 114/186) เสมอ
// (AI ห้าม "ประใช้" โปรแทนลูกค้า — guardrail AI-02 ไม่แตะ)
//
// mirror สถานะจอ: กติกาเดียวกับ src/lib/promoStatus.ts (windowOf) และ
// src/lib/homeProviders.ts getHomePromotionsFromRows (เปิดใช้ + ช่วงวันที่ BKK)
// ============================================

export interface PromoContextRow {
  name: string
  description?: string | null
  discount_type?: string | null
  discount_value?: number | null
  min_order_amount?: number | null
  start_date?: string | null
  end_date?: string | null
  is_active?: boolean | null
  is_banner?: boolean | null
  approval_id?: string | null
}

/**
 * คัดโปรที่ AI พูดถึงได้จากแถวดิบ
 * @param rows แถวโปรจาก DB (ดิบ — ตัวกรองจัดการเอง)
 * @param approvalStatusById แผนที่ approval_id → status ของ content_approvals
 *        (null = อ่านไม่ได้ → โปรแบนเนอร์ถูกตัดทั้งหมด fail-closed)
 * @param todayKey วันนี้แบบ Asia/Bangkok (YYYY-MM-DD) — caller ส่งมาเพื่อให้ pure
 */
export function filterPromotionsForContext(
  rows: PromoContextRow[] | null | undefined,
  approvalStatusById: ReadonlyMap<string, string> | null,
  todayKey: string,
): PromoContextRow[] {
  return (rows || []).filter((p) => {
    if (p.is_active === false) return false
    const start = String(p.start_date || '').slice(0, 10)
    if (start && start > todayKey) return false // ยังไม่เริ่ม — ห้ามบอกลูกค้าว่าใช้ได้
    const end = String(p.end_date || '').slice(0, 10)
    if (end && end < todayKey) return false // หมดอายุแล้ว — ห้ามบอกลูกค้าว่าใช้ได้
    if (p.is_banner) {
      // โปรแบนเนอร์ต้องผ่านการอนุมัติจริง (CNT-01/R203) — pending/ยังไม่ส่ง/อ่านไม่ได้ = ตัด
      if (!approvalStatusById) return false
      if (!p.approval_id) return false
      if (approvalStatusById.get(p.approval_id) !== 'approved') return false
    }
    return true
  })
}
