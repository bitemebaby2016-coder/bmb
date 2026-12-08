// ============================================
// Bite Me Baby — HomeTheaterManager (รวม Theater + Popular) + flat toggle
// ============================================
import { describe, it, expect } from 'vitest'
import homeSrc from '../pages/HomePage.tsx?raw'
import adminProductsSrc from '../pages/admin/AdminProducts.tsx?raw'
import homeTheaterSrc from '../components/admin/HomeTheaterManager.tsx?raw'
import cssSrc from '../index.css?raw'

describe('HomeTheaterManager (แท็บ "เมนูยอดนิยมและเธียเตอร์" รวม Theater + Popular)', () => {
  it('AdminProducts ไม่มี TheaterMenuControl และ HomePopularManager แล้ว (ย้ายไปแท็บใหม่)', () => {
    expect(adminProductsSrc).not.toContain('<TheaterMenuControl')
    expect(adminProductsSrc).not.toContain('<HomePopularManager')
  })

  it('HomeTheaterManager มี Theater control (admin-only + canonical portfolio)', () => {
    expect(homeTheaterSrc).toContain('useAuthStore')
    expect(homeTheaterSrc).toContain('ADMIN_ROLES')
    expect(homeTheaterSrc).toContain('is_theater_carousel')
    expect(homeTheaterSrc).toContain('createPortfolioItem')
    expect(homeTheaterSrc).toContain('updatePortfolioItem')
    expect(homeTheaterSrc).toContain('data-testid="theater-menu-control"')
  })

  it('HomeTheaterManager มี Popular manager (business_settings + config)', () => {
    expect(homeTheaterSrc).toContain('HOME_POPULAR_KEY')
    expect(homeTheaterSrc).toContain('SITE_COPY_KEY')
    expect(homeTheaterSrc).toContain('setBusinessSetting')
    expect(homeTheaterSrc).toContain('data-testid="home-popular-manager"')
    expect(homeTheaterSrc).toContain('testId="popular-auto-rotate"')
    expect(homeTheaterSrc).toContain('data-testid="popular-change-image"')
    expect(homeTheaterSrc).toContain('testId="popular-item-toggle"')
  })

  it('HomePage (/shop) ไม่มี TheaterMenuControl (ย้ายไป admin แล้ว)', () => {
    expect(homeSrc).not.toContain('<TheaterMenuControl')
  })
})

describe('Toggle — rectangle (ไม่ใช่วงกลม/แคปซูล) + เตี้ยที่สุด', () => {
  it('track/knob เป็นมุมโค้งแทบเหลี่ยม ไม่ใช่ 50%/999px และสูงเตี้ย', () => {
    expect(cssSrc).toContain('.bmb-toggle-track {')
    expect(cssSrc).toMatch(/\.bmb-toggle-track\s*\{[^}]*height:\s*20px/s)
    expect(cssSrc).toMatch(/\.bmb-toggle-track\s*\{[^}]*border-radius:\s*3px/s)
    expect(cssSrc).toMatch(/\.bmb-toggle-knob\s*\{[^}]*border-radius:\s*2px/s)
    expect(cssSrc).toMatch(/\.bmb-toggle-knob\s*\{[^}]*width:\s*10px/s)
    expect(cssSrc).toMatch(/\.bmb-toggle-knob\s*\{[^}]*height:\s*10px/s)
    // Root-cause lock: track ต้อง exempt จาก global 48px touch target (index.css Phase 3.3)
    expect(cssSrc).toMatch(/\.bmb-toggle-track\s*\{[^}]*min-height:\s*0/s)
    expect(cssSrc).not.toMatch(/\.bmb-toggle-knob\s*\{[^}]*border-radius:\s*50%/s)
    expect(cssSrc).not.toMatch(/\.bmb-toggle-track\s*\{[^}]*border-radius:\s*999px/s)
  })
})