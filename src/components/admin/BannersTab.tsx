// ============================================
// Bite Me Baby — Banners Tab (Promotion banner list only)
// Floating Ad = แท็บ 🪧 โฆษณาลอย (AdminMarketing) · Approval queue = ApprovalHistoryTab
// (R246: ContentTab ถูกยุบ — ตัวเลือกภาพ/มาสคอตอยู่ใน PromotionsTab แล้ว)
// UXSWEEP P0-2 (2026-12-15): ป้ายสถานะเดิมโชว์ "🛡️ รอตรวจเนื้อหา" ทุกโปรแบนเนอร์ตลอดกาล
//   โดยไม่ดูอนุมัติจริง — บั๊กคลาสเดียวกับที่ R205 แก้ใน PromotionsTab แต่ BannersTab
//   เป็น component แยกจึงหลุดมา · แก้ให้ derive จาก promoStatus ตัวเดียวกัน (โหลด
//   approvals เองแบบ PromotionsTab.reloadApprovals เป๊ะ) + เรียงตามกลุ่มสถานะ
// ============================================
import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import type { PromotionRow } from '@/lib/bmbAdminApi_promotions'
import { listContentApprovals } from '@/lib/contentApproval'
import { derivePromoDisplayStatus, type PromoDisplayStatus } from '@/lib/promoStatus'
import { bangkokDateKey } from '@/lib/promotionClient'

export interface BannersTabProps {
  promotions: PromotionRow[]
}

export function BannersTab({ promotions }: BannersTabProps) {
  // สถานะอนุมัติจริงจากคิว CNT-01 (approval_id → status) — derive จะเป็น unknown จนกว่าจะโหลดเสร็จ
  const [approvalById, setApprovalById] = useState<Map<string, string>>(new Map())

  useEffect(() => {
    void (async () => {
      try {
        const rows = await listContentApprovals({ limit: 500 })
        setApprovalById(new Map(rows.map((r) => [r.id, r.status])))
      } catch { /* โหลดสถานะตรวจไม่ได้ = ป้ายอนุมัติจะไม่ขึ้น (derive จะเป็น unknown) ไม่บล็อกการใช้งานโปร */ }
    })()
  }, [])

  const todayKey = bangkokDateKey()
  const statusOf = (p: PromotionRow): PromoDisplayStatus => derivePromoDisplayStatus(p, approvalById, todayKey)

  const bannerPromos = promotions
    .filter((p) => p.is_banner)
    .sort((a, b) => {
      const ga = statusOf(a).group
      const gb = statusOf(b).group
      if (ga !== gb) return ga - gb
      return String(b.created_at || '').localeCompare(String(a.created_at || ''))
    })

  return (
    <div className="space-y-6">
      {/* Promotion Banners List */}
      <div className="card">
        <h3 className="font-bold text-brand-accent mb-4">🏠 แบนเนอร์โปรโมชั่น (จากแท็บโปรโมชั่น)</h3>
        <p className="text-sm text-brand-muted mb-4">โปรโมชั่นที่ตั้ง is_banner=true จะแสดงที่นี่ — ต้องผ่านคิวอนุมัติ (CNT-01) ก่อนจะขึ้นหน้าแรก · จัดการรูป/มาสคอต/ตั้ง Floating Ad ที่แท็บ "📝 สร้างเนื้อหา"</p>
        <div className="space-y-3">
          {bannerPromos.map((p) => {
            const st = statusOf(p)
            return (
              <div key={p.id} className="card flex flex-wrap items-center gap-4" data-testid="banner-row">
                <div className="w-24 h-24 rounded-lg border border-brand-border overflow-hidden flex-shrink-0">
                  {p.banner_image ? <img src={p.banner_image} alt={p.name} className="w-full h-full object-cover" /> : <span className="text-3xl">🎁</span>}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold truncate">{p.name}{p.code && <span className="ml-2 badge badge-primary">{p.code}</span>}</p>
                  <p className="text-sm text-brand-muted">{p.discount_type === 'percentage' ? `ลด ${p.discount_value}%` : `ลด ฿${p.discount_value}`} • ขั้นต่ำ ฿{p.min_order_amount}</p>
                  <p className="text-xs text-brand-muted">เริ่ม: {p.start_date || 'ทันที'} → ถึง: {p.end_date || 'ไม่กำหนด'}</p>
                  {st.nextAction && (
                    <div className="text-xs text-brand-muted mt-1" data-testid="banner-next-action">
                      ขั้นถัดไป: {st.nextAction.href ? <Link to={st.nextAction.href} className="text-brand-primary underline">{st.nextAction.label}</Link> : st.nextAction.label}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <span className={`badge ${st.tone === 'success' ? 'badge-success' : st.tone === 'danger' ? 'badge-danger' : st.tone === 'warning' ? 'badge-warning' : st.tone === 'muted' ? '' : 'badge-info'}`} data-testid="banner-status-chip">{st.label}</span>
                  {p.is_banner && st.approval === 'pending' && (
                    <Link to="/admin/marketing-promotions?tab=approvals" className="badge badge-info text-xs" data-testid="banner-approval-badge" title="แบนเนอร์จะส่งเข้าคิวตรวจเนื้อหาก่อนแสดงผล">🛡️ รอตรวจเนื้อหา</Link>
                  )}
                  {p.is_banner && st.approval === 'approved' && (
                    <span className="badge badge-success text-xs" data-testid="banner-approval-badge">✅ อนุมัติแล้ว</span>
                  )}
                  {p.is_banner && st.approval === 'rejected' && (
                    <Link to="/admin/marketing-promotions?tab=approvals" className="badge badge-danger text-xs" data-testid="banner-approval-badge">❌ ปัดตกแล้ว</Link>
                  )}
                  {p.is_banner && st.approval === 'unsent' && (
                    <span className="badge badge-warning text-xs" data-testid="banner-approval-badge">📝 ยังไม่ส่งตรวจ</span>
                  )}
                </div>
              </div>
            )
          })}
          {bannerPromos.length === 0 && <p className="text-center py-8 text-brand-muted">ยังไม่มีโปรโมชั่นแบนเนอร์ — สร้างในแท็บ "โปรโมชั่น/ส่วนลด" และติ๊ก "แสดงเป็นแบนเนอร์หน้าแรก" (รูป/มาสคอตจัดการที่แท็บ "📝 สร้างเนื้อหา")</p>}
        </div>
      </div>
    </div>
  )
}
