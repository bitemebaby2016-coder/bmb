// ============================================
// Bite Me Baby — UXSWEEP P1-4 (+P2-1 CSS) (R210) เป้าสัมผัสไม่ต่ำกว่า 44px บนเส้นทางหลัก
//   หมายเหตุการพิสูจน์: กฎพื้น index.css `button,[role=button]{min-height:48px}` ครอบ
//   เฉพาะ <button> (และยังปลด min-width ใน flex row) — ช่องโหว่จริงคือ <a>/<select>/ปุ่มไอคอน
//   แถว flex จึงแก้เฉพาะจุดที่พิสูจน์แล้วว่า <44px: ลิงก์ Header/AdminNav, select สาขา,
//   ปุ่มไอคอน w-8/w-9/h-9/h-10 และปุ่มใน Order Builder (.ob-qty-btn/.ob-close)
//   + .ob-sheet ใช้ dvh จริงบนมือถือ (vh fallback คงไว้)
// ============================================
import { describe, it, expect } from 'vitest'
import headerSrc from '../components/layout/Header.tsx?raw'
import adminNavSrc from '../components/admin/AdminNav.tsx?raw'
import branchSwitcherSrc from '../components/admin/BranchSwitcher.tsx?raw'
import ambientSrc from '../components/audio/AmbientMusicToggle.tsx?raw'
import footerSrc from '../components/layout/Footer.tsx?raw'
import talkToBiteSrc from '../components/ai/TalkToBite.tsx?raw'
import indexCssSrc from '../index.css?raw'

describe('R210 P1-4 — touch target ≥44px บนเส้นทางหลัก', () => {
  it('Header: ปุ่มธีม/แฮมเบอร์เกอร์/ปิด drawer เป็น 44x44, ลิงก์ตะกร้า/Admin/เข้าสู่ระบบ สูง 44px', () => {
    expect(headerSrc).toContain('w-11 h-11 flex items-center justify-center shrink-0 rounded-lg border')
    expect(headerSrc).toContain('p-2 w-11 h-11 flex items-center justify-center rounded-lg')
    expect(headerSrc).toContain('relative p-2 min-w-[44px] min-h-[44px] flex items-center justify-center')
    expect(headerSrc).toContain('inline-flex items-center min-h-[44px] px-1')
  })

  it('AdminNav: รายการเมนูสูง 44px, ปุ่มยุบ/ปิด drawer เป็น 44x44', () => {
    expect(adminNavSrc).toContain('px-3 py-2 min-h-[44px] rounded-xl')
    expect(adminNavSrc).toContain('w-11 h-11 flex items-center justify-center shrink-0 rounded-lg')
  })

  it('BranchSwitcher select สูง 44px (select ไม่อยู่ใต้กฎพื้นปุ่ม)', () => {
    expect(branchSwitcherSrc).toContain('py-1 min-h-[44px] text-xs')
  })

  it('AmbientMusicToggle / Footer socials / ปุ่มธีมใน TalkToBite เป็น 44x44', () => {
    expect(ambientSrc).toContain('w-11 h-11 rounded-full')
    expect(footerSrc).toContain('w-11 h-11 rounded-full bg-brand-bg')
    expect(talkToBiteSrc).toContain('w-11 h-11 rounded-full border')
    expect(talkToBiteSrc).not.toContain('w-9 h-9 rounded-full border')
    expect(talkToBiteSrc).not.toContain('w-8 h-8 rounded-full border')
  })

  it('Order Builder: ปุ่มเพิ่ม/ลดจำนวนและปุ่มปิดเป็น 44px, ชีตใช้ dvh จริง (มี vh fallback)', () => {
    expect(indexCssSrc).toMatch(/\.ob-qty-btn\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px;/)
    expect(indexCssSrc).toMatch(/\.ob-close\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px;/)
    expect(indexCssSrc).toMatch(/\.ob-sheet\s*\{[^}]*max-height:\s*88vh;[^}]*max-height:\s*88dvh;/)
    expect(indexCssSrc).toContain('max-height: 86vh; max-height: 86dvh;')
  })
})
