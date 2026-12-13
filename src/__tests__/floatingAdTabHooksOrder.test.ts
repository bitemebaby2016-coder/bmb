// ============================================
// BMB — FloatingAdTab regression: React #310 (hooks order)
// ============================================
// บั๊กเดิม (R205 เฟส F, 2026-12-12): `approvedApprovalIds = useMemo(...)`
// อยู่ใน FloatingAdTab หลัง `if (isLoading) return …`
// → render รอบกำลังโหลดไม่เรียก hook ตัวนี้ แต่พอโหลดเสร็จ (isLoading=false)
//   เรียกเพิ่ม 1 ตัว = "Rendered more hooks than during the previous render"
//   → React #310 → ErrorBoundary โชว์หน้าจอผิดพลาดทั้งแท็บโฆษณาลอย
// เทสต์เดิม (r205FloatingTab.test.ts) เช็กแค่ข้อความในไฟล์ ไม่ได้ mount จริง
// เทสต์นี้ mount คอมโพเนนต์จริงผ่านช่วง loading → loaded เพื่อกันซ้ำ
// NOTE: ไฟล์ต้องเป็น `.ts` (vitest include ไม่รับ .tsx) — ใช้ React.createElement
// ============================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import * as React from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'

// React 19: ต้องเปิด flag นี้ก่อนใช้ act() ใน test environment (pattern เดียวกับเทสต์อื่น)
;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true

vi.mock('@/lib/supabase', () => ({ supabase: {}, supabaseAdmin: null }))
vi.mock('@/components/ui/ToastContainer', () => ({ showToast: vi.fn() }))
vi.mock('@/lib/bmbAdminApi_settings', () => ({
  getFloatingAdConfig: vi.fn(async () => ({
    enabled: true,
    maxCount: 3,
    sources: {
      promotions: { enabled: true, maxItems: 3 },
      posts: { enabled: true, maxItems: 3 },
      products: { enabled: true, maxItems: 3 },
      ai: { enabled: true, maxItems: 3 },
    },
    items: [],
  })),
  setFloatingAdConfig: vi.fn(async () => true),
}))
vi.mock('@/lib/bmbAdminApi_promotions', () => ({ getPromotionsAdmin: vi.fn(async () => []) }))
vi.mock('@/lib/adminMarketing', () => ({ listMarketingPosts: vi.fn(async () => []) }))
vi.mock('@/lib/bmbAdminApi_products', () => ({ getProducts: vi.fn(async () => []) }))
vi.mock('@/lib/bmbAdminApi_media', () => ({ listAiAlbumFiles: vi.fn(async () => []) }))
vi.mock('@/lib/contentApproval', () => ({ listContentApprovals: vi.fn(async () => []) }))
vi.mock('@/lib/promotionClient', () => ({ bangkokDateKey: () => '2026-12-13' }))
// การ์ด preview เป็น pure presentation — stub ให้เทสต์ hermetic (ไม่ต้องลาก store/router จริง)
vi.mock('@/components/home/FloatingAdBanners', () => ({ FloatingAdCard: () => null }))

import { FloatingAdTab } from '@/components/admin/FloatingAdTab'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

describe('FloatingAdTab — โหลดเสร็จต้องไม่ throw React #310 (hooks order)', () => {
  it('ผ่านช่วงกำลังโหลด → โหลดเสร็จ แล้วแสดงสรุปสดได้', async () => {
    // Render รอบ 1: isLoading=true → ต้องเห็นข้อความกำลังโหลด (early return เดิม)
    act(() => {
      root.render(React.createElement(FloatingAdTab, { load: async () => {} }))
    })
    expect(container.textContent).toContain('กำลังโหลดข้อมูลโฆษณาลอย')

    // โหลดเสร็จ: effect จบ → setIsLoading(false) → render รอบ 2
    // (จุดที่เดิมพัง: รอบนี้เรียก useMemo เพิ่มหลัง early return → #310)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })

    expect(container.textContent).not.toContain('กำลังโหลดข้อมูลโฆษณาลอย')
    expect(container.querySelector('[data-testid="floating-live-summary"]')).toBeTruthy()
    expect(container.querySelector('[data-testid="floating-live-count"]')?.textContent).toContain('แสดงจริงตอนนี้ 0 ใบ')
  })
})
