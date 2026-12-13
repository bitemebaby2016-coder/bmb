// ============================================
// Bite Me Baby — ศูนย์ขนส่ง (R208: ทุกอย่างเรื่องขนส่งในหน้าเดียว)
// ============================================
// Owner 2026-12-13: "ให้มีที่เดียว ไม่ต้องไปเปิดหลายที่"
// ภาคนี้รวม 2 เรื่องที่เดิมอยู่คนละแท็บ/คนละหน้า ไว้หน้าเดียว:
//   1) รัศมี + เพดานสูงสุด + ส่งฟรี (DeliveryPolicyPanel — เขียนลง delivery_policy ชุดเดียว)
//   2) ตารางโซน/ราคาตามระยะ (DeliveryZonesPanel — บันทึกทั้งตารางปุ่มเดียว)
// (รอบส่ง/คิวงาน/เส้นทางยังเป็นแท็บข้าง ๆ ใน DeliveryHub เหมือนเดิม — เป็นงานปฏิบัติ ไม่ใช่ค่าตั้ง)

import { DeliveryPolicyPanel } from '@/components/admin/DeliveryPolicyPanel'
import { DeliveryZonesPanel } from '@/components/admin/DeliveryZonesPanel'

export function DeliveryHubPage() {
  return (
    <div data-testid="delivery-hub-page">
      <h2 className="text-xl font-bold text-brand-accent mb-1">🚚 ศูนย์ขนส่ง — ตั้งค่าการจัดส่งทั้งหมดที่เดียว</h2>
      <p className="text-sm text-brand-muted mb-4">
        ระยะ 0–รัศมีไรเดอร์ร้าน = ไรเดอร์ร้านส่งให้ (ส่งฟรีเมื่อครบยอดได้) · ไกลกว่านั้นถึงเพดานสูงสุด = ร้านเรียกไรเดอร์นอกให้ตามราคาโซน ·
        เกินเพดาน = รับที่ร้านเท่านั้น — ค่าทั้งหมดบนหน้านี้คือค่าเดียวกับที่เซิร์ฟเวอร์ใช้ตอนคิดค่าส่งจริง
      </p>
      <DeliveryPolicyPanel />
      <DeliveryZonesPanel />
    </div>
  )
}
