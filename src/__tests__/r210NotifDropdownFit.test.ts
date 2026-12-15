// ============================================
// Bite Me Baby — UXSWEEP P1-3 (R210) แผงแจ้งเตือนต้องอยู่ในจอมือถือเสมอ
//   เดิม: absolute right-0 w-80 (320px) ยึดปุ่มกระดิ่ง — บนมือถือ 360px กระดิ่งอยู่ห่าง
//   ขอบขวาราว 130px (กลุ่มไอคอนใน Header) แผงจึงยื่นพ้นขอบซ้ายจอและถูกตัดโดย
//   body{overflow-x:clip} อ่านเนื้อความไม่ได้
//   แก้: จอแคบ = fixed inset-x-3 ใต้ header สูงสุด 70dvh · จอ ≥sm = dropdown ชิดขวาเดิม
//   + ปุ่มกระดิ่ง/เสียง/อ่านทั้งหมดแตะได้ไม่ต่ำกว่า 44px
// ============================================
import { describe, it, expect } from 'vitest'
import notifSrc from '../components/notification/NotificationDropdown.tsx?raw'

describe('R210 P1-3 — แผงแจ้งเตือนอยู่ในจอทุกขนาด + ปุ่มแตะได้ 44px', () => {
  it('แผงเป็น fixed เต็มจอลบขอบบนมือถือ และกลับเป็น absolute ชิดขวาบนจอ ≥sm', () => {
    expect(notifSrc).toContain('fixed inset-x-3 top-[4.25rem] max-h-[70dvh]')
    expect(notifSrc).toContain('sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-80 sm:max-h-96')
    expect(notifSrc).not.toContain('className="absolute right-0 top-12 w-80 max-h-96')
  })

  it('ปุ่มกระดิ่ง 44x44 และปุ่มในหัวแผงไม่ต่ำกว่า 44px', () => {
    expect(notifSrc).toContain('relative w-11 h-11 rounded-full')
    expect(notifSrc).toContain('min-h-[44px] rounded-full border')
    expect(notifSrc).toContain('min-h-[44px] px-2 inline-flex items-center')
  })
})
