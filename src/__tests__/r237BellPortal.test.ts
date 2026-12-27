// ============================================
// Bite Me Baby — R237: กระดิ่งกดไม่ขึ้น (แผงโดน overflow-hidden ตัด)
// Owner live 2026-12-27: "แจ้งเตือนน่ะ มันกดไม่ขึ้นโว้ยไม่ใช่กดไม่หาย"
// (คนละอาการกับ R235 ที่แก้กดอ่านแล้วตัวเลขเด้งคืน — ส่วนนั้นไม่แตะ open state)
// ต้นเหตุพิสูจน์จากโค้ด+CSS:
//   Layout wrapper = sticky + overflow-hidden (ยุบ header R210/R221)
//   ≥sm: แผง absolute -> โดน clip เหนือความสูง header ทุกธีม
//   มือถือธีมเข้ม: แผง fixed แต่ .glass-surface มี transform: translateZ(0) +
//     backdrop-filter (R220) -> header เป็น containing block -> โดน clip เช่นกัน
//   มือถือธีมสว่าง: ไม่มี transform -> หนีรอด (อาการเป็น ๆ หาย ๆ ตามเครื่อง/ธีม)
// แก้: ย้าย backdrop+panel ไป createPortal(document.body) + fixed ทุกขนาดจอ
// ไม่แตะกลไกยุบ header (Layout/R220/R221 คงเดิมทุกตัวอักษร)
// ============================================
import { describe, it, expect } from 'vitest'
import dropdownSrc from '@/components/notification/NotificationDropdown.tsx?raw'
import layoutSrc from '@/components/layout/Layout.tsx?raw'

describe('R237 · กระดิ่งกดแล้วแผงต้องขึ้นจริงทุกจอ/ทุกธีม', () => {
  it('แผง+backdrop ย้ายไป document.body ผ่าน createPortal แล้ว', () => {
    expect(dropdownSrc).toContain("import { createPortal } from 'react-dom'")
    expect(dropdownSrc).toContain('document.body')
    expect(dropdownSrc).toContain('createPortal(')
  })

  it('ไม่มี absolute positioning เหลือใต้ overflow-hidden อีก (ตัวตัดทิ้งเดิม)', () => {
    expect(dropdownSrc).not.toContain('sm:absolute')
    expect(dropdownSrc).not.toContain('sm:right-0 sm:top-12')
  })

  it('แผงเป็น fixed ทุกขนาดจอ + z เหนือ header (z-50) และ backdrop', () => {
    expect(dropdownSrc).toContain('data-testid="notif-panel"')
    expect(dropdownSrc).toContain('data-testid="notif-panel-backdrop"')
    expect(dropdownSrc).toContain('z-[97]')
    expect(dropdownSrc).toContain('z-[96]')
  })

  it('ปุ่มกระดิ่งมี testid + aria-expanded ผูก open state', () => {
    expect(dropdownSrc).toContain('data-testid="notif-bell"')
    expect(dropdownSrc).toContain('aria-expanded={open}')
    expect(dropdownSrc).toContain('onClick={() => setOpen(!open)}')
  })

  it('จอแคบยังเต็มความกว้างลบขอบ (UXSWEEP P1-3 คงเดิม) · จอใหญ่ชิดขวา w-80', () => {
    expect(dropdownSrc).toContain('inset-x-3 top-[4.25rem] max-h-[70dvh]')
    expect(dropdownSrc).toContain('sm:right-3 sm:top-[4.25rem] sm:w-80 sm:max-h-96')
  })

  it('กลไกยุบ header ของ Layout ไม่ถูกแตะ (R210/R221 คงเดิม)', () => {
    expect(layoutSrc).toContain('className="sticky top-0 z-50 overflow-hidden transition-[height] duration-300"')
    expect(layoutSrc).toContain('height: headerHidden && headerH > 0 ? 0 : undefined')
  })

  it('เนื้อหาแผงเดิมอยู่ครบ: หัวเรื่อง/เสียง/อ่านทั้งหมด/รายการ/footer ไปศูนย์แจ้งเตือน', () => {
    expect(dropdownSrc).toContain('การแจ้งเตือน ({visibleUnreadCount} อันอ่าน)')
    expect(dropdownSrc).toContain('data-testid="notif-sound-toggle"')
    expect(dropdownSrc).toContain('อ่านทั้งหมดแล้ว ✓')
    expect(dropdownSrc).toContain('ดูการแจ้งเตือนทั้งหมด →')
    expect(dropdownSrc).toContain('resolveNotificationRoute')
  })
})
