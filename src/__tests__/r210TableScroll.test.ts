// ============================================
// Bite Me Baby — UXSWEEP P2-2 (R210) ตารางใน modal/การ์ดแอดมินเลื่อนแนวนอนได้บนจอแคบ
//   เดิม: ตารางรายละเอียดใบสั่งซื้อ (PurchaseOrderPage) และใบรับของ
//   (GoodsReceivingPage) อยู่ใน modal ตรง ๆ ไม่มีตัวเลื่อนแนวนอน — คอลัมน์ล้น/ดัน modal
//   ส่วน AdminAssetAudit การ์ดเป็น overflow-hidden ตัดตารางขาดเงียบ ๆ บนจอแคบ
//   แก้: ห่อทุกตารางด้วย overflow-x-auto (ตารางหลักของสองหน้าเดิมมีอยู่แล้ว ไม่แตะ)
// ============================================
import { describe, it, expect } from 'vitest'
import poSrc from '../pages/admin/PurchaseOrderPage.tsx?raw'
import grSrc from '../pages/admin/GoodsReceivingPage.tsx?raw'
import auditSrc from '../pages/admin/AdminAssetAudit.tsx?raw'

describe('R210 P2-2 — ตารางแอดมิน 3 จุดมี overflow-x-auto', () => {
  it('PurchaseOrderPage: ตารางใน modal รายละเอียดมีตัวเลื่อนแนวนอน', () => {
    const at = poSrc.indexOf('detail.header.total_amount')
    expect(at).toBeGreaterThan(-1)
    const seg = poSrc.slice(at, at + 600)
    expect(seg).toContain('<div className="overflow-x-auto">')
    expect(seg).toContain('<table className="w-full text-left text-sm">')
  })

  it('GoodsReceivingPage: ตารางใน modal รายละเอียดมีตัวเลื่อนแนวนอน', () => {
    const at = grSrc.indexOf('ราคาจริง</th>')
    const seg = grSrc.slice(at - 300, at + 100)
    expect(seg).toContain('<div className="overflow-x-auto">')
    expect(seg).toContain('<table className="w-full text-left text-sm">')
  })

  it('AdminAssetAudit: ตารางสินค้าขาดรูปเลื่อนแนวนอนได้แทนถูก overflow-hidden ตัดขาด', () => {
    expect(auditSrc).toContain('<div className="overflow-x-auto">')
    expect(auditSrc).toContain('<table className="w-full text-sm">')
  })
})
