// ============================================
// Bite Me Baby — R203 โค้ดแบนเนอร์ที่สร้าง ตรวจอนุมัติได้ที่ไหน (หาให้เจอ)
//   Owner (ไลฟ์จริง): สร้างโค้ดแล้วมีข้อความบอกว่าส่งเข้าคิว แต่ตามาหาไม่เจอ
//   สาเหตุที่พิสูจน์จากโค้ด: (1) คิวใน AdminMarketing กรอง "วันนี้" เป็นค่าเริ่มต้น
//   → รายการ pending ที่สร้างเมื่อวานถูกซ่อน (2) ตอน submit ไม่ได้แนบรูปแบนเนอร์
//   → แถวในคิวไม่มีรูปให้จำ (3) ไม่ติ๊ก is_banner = ไม่เข้าคิว ใช้ได้ทันที
//   แก้: pending โชว์เสมอทุกช่วงวันที่ + ส่งรูปเข้าคิว + โชว์รูปในคิว + บอกที่ตรวจใน toast/แผง
// ============================================
import { describe, it, expect } from 'vitest'
import marketingSrc from '../pages/admin/AdminMarketing.tsx?raw'
import promotionsTabSrc from '../components/admin/PromotionsTab.tsx?raw'
import approvalHistorySrc from '../components/admin/ApprovalHistoryTab.tsx?raw'

describe('R203 — คิวอนุมัติหาเจอ: pending ไม่ถูกกรองวันที่ซ่อน', () => {
  it('shouldShowApproval ให้รายการ pending ผ่านทุกช่วงวันที่ (วันนี้/สัปดาห์/เดือน/ทั้งหมด)', () => {
    expect(marketingSrc).toContain("if (approval.status === 'pending') return true")
    // ตัวกรองวันที่เดิมยังอยู่สำหรับรายการที่ตรวจแล้ว
    expect(marketingSrc).toContain('function shouldShowApproval(approval: ContentApprovalRow): boolean')
    expect(marketingSrc).toContain("data-testid={`mk-approval-filter-${f}`}")
  })

  it('การ์ดในคิวอนุมัติแสดงรูปแบนเนอร์รอตรวจ (image_url) ให้จำได้ว่าเป็นตัวไหน', () => {
    expect(marketingSrc).toContain('data-testid={`mk-approval-img-${a.id}`}')
    expect(marketingSrc).toContain('{a.image_url && <img src={a.image_url} alt="รูปแบนเนอร์รอตรวจ"')
  })
})

describe('R203 — ส่งแบนเนอร์เข้าคิวพร้อมรูป + บอกที่ตรวจชัด', () => {
  it('PromotionsTab ส่ง banner_image+mascot เข้า submitContentForApproval ด้วย', () => {
    expect(promotionsTabSrc).toContain("submitContentForApproval('banner', row.name, row.description || '', row.banner_image || undefined, form.banner_mascot || undefined)")
    expect(promotionsTabSrc).toContain('ไปอนุมัติที่แท็บ ☑️ อนุมัติ & ตั้งเวลา')
  })

  it('แผงสร้างโค้ดในแท็บตั้งค่าบอกชัด: ติ๊กแบนเนอร์=เข้าคิวตรวจ / ไม่ติ๊ก=ใช้ทันที', () => {
    expect(marketingSrc).toContain('ถ้าติ๊ก “แสดงเป็นแบนเนอร์หน้าแรก” โค้ดจะถูกส่งเข้าคิวตรวจเนื้อหา (CNT-01)')
    expect(marketingSrc).toContain('/admin/marketing-promotions?tab=approvals')
    expect(marketingSrc).toContain('ไม่ติ๊ก')
  })

  it('ปลายทางลิงก์เดิมยังอยู่: ป้าย "รอตรวจเนื้อหา" บนรายการโค้ดลิงก์ไปคิวอนุมัติที่แสดง pending', () => {
    expect(promotionsTabSrc).toContain("to=\"/admin/marketing-promotions?tab=approvals\"")
    expect(approvalHistorySrc).toContain("useState<Tab>('pending')")
    // R205: ApprovalHistoryTab โหลดทุกสถานะครั้งเดียวแล้วนับ/กรองฝั่ง client (เดิมกรองตามแท็บแล้วนับ → 0 หลอก)
    expect(approvalHistorySrc).toContain('listContentApprovals({ limit: 500 })')
  })
})
