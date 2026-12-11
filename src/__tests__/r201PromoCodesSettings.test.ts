// ============================================
// Bite Me Baby — R201 สร้างโค้ดโปรในแท็บตั้งค่า + ยุบตารางเผยแพร่เป็น dropdown
//   Owner: หาที่ตั้งค่าโค้ดใหม่ไม่เจอ (จุดสร้างโค้ดย้ายไป /admin/marketing-promotions?tab=promotions
//   และ /admin/promotions ถูก redirect + ไม่มีในเมนูหลัก) → เอากลับมาไว้ในแท็บ 📈 รายงาน & ตั้งค่า
//   ใต้แผงงบ/Kill Switch โดยใช้ PromotionsTab ตัวเดิมแบบ embedded (CRUD ชุดเดียว ไม่สร้างฟอร์มซ้ำ)
//   และตารางเผยแพร่ (โพสต์/สถานะ/เผยแพร่เมื่อ/Provider ID/ครั้งที่ยิง/ข้อผิดพลาด) ยุบเป็น dropdown รายแถว
// ============================================
import { describe, it, expect } from 'vitest'
import marketingSrc from '../pages/admin/AdminMarketing.tsx?raw'
import promotionsTabSrc from '../components/admin/PromotionsTab.tsx?raw'
import marketingPromotionsSrc from '../pages/admin/AdminMarketingPromotions.tsx?raw'

describe('R201 — จุดสร้างโค้ดโปรกลับมาอยู่ในแท็บ 📈 รายงาน & ตั้งค่า (/admin/marketing)', () => {
  it('AdminMarketing import + render PromotionsTab แบบ embedded ใต้แผงงบ/Kill Switch ใน report_settings', () => {
    expect(marketingSrc).toContain("import { PromotionsTab } from '@/components/admin/PromotionsTab'")
    expect(marketingSrc).toContain('<PromotionsTab embedded promotions={promotions} setPromotions={setPromotions} />')
    expect(marketingSrc).toContain('data-testid="mk-promo-codes-panel"')
    expect(marketingSrc).toContain('🎁 สร้างโค้ดโปรโมชั่น')
    const budgetAt = marketingSrc.indexOf('<PromotionBudgetPanel />')
    const codesAt = marketingSrc.indexOf('<PromotionCodesPanel />')
    expect(budgetAt).toBeGreaterThan(-1)
    expect(codesAt).toBeGreaterThan(budgetAt)
    // โหลดข้อมูลโค้ดชุดเดิม (getPromotionsAdmin + attachPromotionScope) ไม่ใช่ฟอร์มใหม่แยกต่างหาก
    expect(marketingSrc).toContain('attachPromotionScope(await getPromotionsAdmin())')
  })

  it('PromotionsTab รองรับ embedded: ซ่อนหัวหน้าเต็มหน้าเฉพาะโหมดฝัง และกริดฟอร์มยืดหยุ่น', () => {
    expect(promotionsTabSrc).toContain('embedded?: boolean')
    expect(promotionsTabSrc).toContain('{!embedded && (')
    expect(promotionsTabSrc).toContain("embedded ? 'space-y-3' : 'max-w-7xl mx-auto px-4 py-6'")
    expect(promotionsTabSrc).toContain("embedded ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'grid grid-cols-2 gap-3'")
    // ฟอร์มสร้างโค้ด + CRUD เดิมยังอยู่ครบในโหมดฝัง (กรอกรหัสโค้ด/บันทึก/แก้ไข/พักใช้/ลบ)
    expect(promotionsTabSrc).toContain('placeholder="รหัสโค้ด (เช่น BMB10)"')
    expect(promotionsTabSrc).toContain('+ สร้างโปรโมชั่นใหม่')
    expect(promotionsTabSrc).toContain('validatePromotionForm')
    expect(promotionsTabSrc).toContain('upsertPromotion(row)')
  })

  it('หน้าเดิม /admin/marketing-promotions?tab=promotions ใช้ PromotionsTab แบบไม่ฝังเหมือนเดิม (ไม่พัง)', () => {
    expect(marketingPromotionsSrc).toContain('<PromotionsTabComponent')
    expect(marketingPromotionsSrc).not.toContain('embedded')
  })

  it('แผงงบ/Kill Switch เดิมคงเดิม (testid หลักไม่หาย)', () => {
    expect(marketingSrc).toContain('data-testid="gr-budget-panel"')
    expect(marketingSrc).toContain('data-testid="gr-kill-switch"')
    expect(marketingSrc).toContain('data-testid="gr-budget-percent"')
  })
})

describe('R201 — ตารางเผยแพร่ยุบเป็น dropdown รายแถว', () => {
  it('ไม่มีตารางคอลัมน์กว้างแบบเดิมอีก แต่รายละเอียดทางเทคนิคยังอยู่ใน dropdown ครบ 4 ช่อง', () => {
    expect(marketingSrc).not.toContain('<th className="p-2">Provider ID</th>')
    expect(marketingSrc).not.toContain('<th className="p-2">เผยแพร่เมื่อ</th>')
    expect(marketingSrc).toContain('data-testid="mk-publish-log"')
    expect(marketingSrc).toContain('<details key={p.id} className="p-2" data-testid={`mk-publish-row-${p.id}`}>')
    expect(marketingSrc).toContain('<summary')
    for (const label of ['เผยแพร่เมื่อ:', 'Provider ID:', 'ครั้งที่ยิง:', 'ข้อผิดพลาด:']) {
      expect(marketingSrc).toContain(label)
    }
    // แถวสรุปยังเห็นหัวข้อ + สถานะเสมอ (ไม่ต้องเปิด dropdown ก็รู้เรื่อง)
    expect(marketingSrc).toContain('<span className="font-medium">{p.title}</span>')
    expect(marketingSrc).toContain('STATUS_CLS[p.status]')
    expect(marketingSrc).toContain('รายละเอียดการเผยแพร่')
  })
})
