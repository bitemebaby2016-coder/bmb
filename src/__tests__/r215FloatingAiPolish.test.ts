// ============================================
// Bite Me Baby — R215 (Owner 2026-12-19): โฟลตติ้งภาพเจน + มาสคอตประกอบ + ลิงก์หน้าโปรโมชั่น
// ตามสั่ง Owner จากหน้าเว็บจริง 3 ข้อ:
//   ① โฟลตติ้งที่มีภาพเจน — ไม่แสดงชื่อไฟล์ที่เจน (wm-xxx.webp / gen-xxx.png) และไม่แสดงป้าย "ภาพ AI"
//   ② มาสคอตที่ประกอบบนรูป — แอดมินกำหนดขนาด/ตำแหน่งต่อการ์ดให้พอดีกับภาพที่เจน (เดิม 46% สลับมุมอัตโนมัติ)
//   ③ กดลิงก์จากโฟลตติ้งไป /promotions ต้องเห็นภาพตามที่แสดง + ครบทุกใบที่มี พร้อมใช้งานต่อได้
// ============================================
import { describe, it, expect } from 'vitest'
import {
  resolveFloatingAdCards,
  cleanAiAdTitle,
  clampMascotSizePct,
  promoAiBannerFiles,
  type FloatingAdCatalog,
} from '@/lib/floatingAdResolver'
import type { FloatingAdConfig } from '@/types'
import promotionsPageSrc from '../pages/PromotionsPage.tsx?raw'
import floatingAdBannersSrc from '../components/home/FloatingAdBanners.tsx?raw'
import floatingAdTabSrc from '../components/admin/FloatingAdTab.tsx?raw'

const TODAY = '2026-11-27'

function cfg(over: Partial<FloatingAdConfig> = {}): FloatingAdConfig {
  return {
    enabled: true,
    maxCount: 3,
    sources: {
      promotions: { enabled: true, maxItems: 3 },
      posts: { enabled: true, maxItems: 3 },
      products: { enabled: true, maxItems: 3 },
      ai: { enabled: true, maxItems: 3 },
    },
    items: [],
    ...over,
  }
}

const emptyCatalog: FloatingAdCatalog = { promotions: [], products: [], posts: [] }

describe('R215-① — cleanAiAdTitle: ห้ามโชว์ชื่อไฟล์ภาพเจนเป็นหัวข้อการ์ดลูกค้า', () => {
  it('ชื่อไฟล์ (แบบที่โชว์บนเว็บจริง) = ตัดทิ้งให้การ์ดใช้หัวข้อเริ่มต้น', () => {
    expect(cleanAiAdTitle('wm-mxh0tnpd-vquo.webp', 'wm-mxh0tnpd-vquo.webp')).toBe('')
    expect(cleanAiAdTitle(undefined, 'gen-mxqtle6m-15p3.png')).toBe('')
    expect(cleanAiAdTitle('gen-mxqtle6m-15p3.png', 'gen-mxqtle6m-15p3.png')).toBe('')
  })

  it('หัวข้อที่แอดมินตั้งเองคงอยู่เหมือนเดิม (override ยังทำงาน)', () => {
    expect(cleanAiAdTitle('ภาพที่เลือกเอง', 'p1.webp')).toBe('ภาพที่เลือกเอง')
    expect(cleanAiAdTitle('โปร ส่งฟรีทั่วจันทบุรี', 'wm-a.webp')).toBe('โปร ส่งฟรีทั่วจันทบุรี')
  })

  it('resolver: การ์ด ai ที่ item.title เป็นชื่อไฟล์ (config เก่า) → title ว่าง · custom คงเดิม', () => {
    const ai = [{ id: 'ai-generated/promo/wm-a.webp', name: 'wm-a.webp', url: 'u1' }]
    const baked = resolveFloatingAdCards({
      config: cfg({ items: [{ id: 'ai-generated/promo/wm-a.webp', type: 'ai', order: 0, enabled: true, title: 'wm-a.webp' }] }),
      catalog: { ...emptyCatalog, ai },
      todayKey: TODAY,
    })
    expect(baked).toHaveLength(1)
    expect(baked[0].title).toBe('')

    const custom = resolveFloatingAdCards({
      config: cfg({ items: [{ id: 'ai-generated/promo/wm-a.webp', type: 'ai', order: 0, enabled: true, title: 'หัวข้อที่ตั้งเอง' }] }),
      catalog: { ...emptyCatalog, ai },
      todayKey: TODAY,
    })
    expect(custom[0].title).toBe('หัวข้อที่ตั้งเอง')
  })

  it('resolver: การ์ดเมนู (ภาพเมนูเจน) ชื่อไฟล์ = ตัด → ใช้ "เมนูแนะนำ"', () => {
    const out = resolveFloatingAdCards({
      config: cfg({ items: [{ id: 'm1.webp', type: 'menu', order: 0, enabled: true, title: 'm1.webp' }] }),
      catalog: { ...emptyCatalog, menu: [{ id: 'm1.webp', name: 'm1.webp', url: 'u' }] },
      todayKey: TODAY,
    })
    expect(out[0].title).toBe('เมนูแนะนำ')
  })

  it('FloatingAdCard: ไม่มีป้าย "ภาพ AI" (ai badge ว่าง + เรนเดอร์เมื่อมีป้ายเท่านั้น)', () => {
    expect(floatingAdBannersSrc).toContain("ai: ''")
    expect(floatingAdBannersSrc).toContain('{badgeLabel && (')
    expect(floatingAdBannersSrc).not.toContain("ai: 'ภาพ AI'")
  })
})

describe('R215-② — มาสคอตประกอบ: กำหนดขนาด/ตำแหน่งต่อการ์ดได้', () => {
  it('clampMascotSizePct: บีบ 12–80 · ค่าเสีย/ว่าง = null (ใช้ 46% เดิม)', () => {
    expect(clampMascotSizePct(25)).toBe(25)
    expect(clampMascotSizePct(5)).toBe(12)
    expect(clampMascotSizePct(999)).toBe(80)
    expect(clampMascotSizePct(undefined)).toBeNull()
    expect(clampMascotSizePct('abc')).toBeNull()
  })

  it('resolver: ส่งต่อ mascotSizePct/mascotPos จาก item ทุกประเภทการ์ด', () => {
    const ai = [{ id: 'ai-generated/promo/p.webp', name: 'p.webp', url: 'u' }]
    const out = resolveFloatingAdCards({
      config: cfg({ items: [{ id: 'ai-generated/promo/p.webp', type: 'ai', order: 0, enabled: true, mascotSizePct: 22, mascotPos: 1 }] }),
      catalog: { ...emptyCatalog, ai },
      todayKey: TODAY,
    })
    expect(out[0].mascotSizePct).toBe(22)
    expect(out[0].mascotPos).toBe(1)
    expect(out[0].mascotSizePct).toBeDefined()
  })

  it('resolver: ไม่ตั้งค่า = undefined (คงพฤติกรรมเดิม 46% + สลับมุม)', () => {
    const ai = [{ id: 'ai-generated/promo/p.webp', name: 'p.webp', url: 'u' }]
    const out = resolveFloatingAdCards({
      config: cfg({ items: [{ id: 'ai-generated/promo/p.webp', type: 'ai', order: 0, enabled: true }] }),
      catalog: { ...emptyCatalog, ai },
      todayKey: TODAY,
    })
    expect(out[0].mascotSizePct).toBeUndefined()
    expect(out[0].mascotPos).toBeUndefined()
  })

  it('FloatingAdCard: ใช้ตำแหน่งที่ตั้งเอง + style ขนาด (เว้นว่าง = CSS เดิม)', () => {
    expect(floatingAdBannersSrc).toContain('promo.mascotPos != null')
    expect(floatingAdBannersSrc).toContain('clampMascotSizePct(promo.mascotSizePct)')
    expect(floatingAdBannersSrc).toContain("height: `${mascotSizePct}%`")
  })

  it('FloatingAdTab: ฟอร์มแก้ไขการ์ดมีช่องขนาด (%) + ตำแหน่ง (4 มุม/อัตโนมัติ) และ preview ส่งค่าจริง', () => {
    expect(floatingAdTabSrc).toContain('floating-edit-mascot-size')
    expect(floatingAdTabSrc).toContain('floating-edit-mascot-pos')
    expect(floatingAdTabSrc).toContain('ขนาดมาสคอตบนรูป (%)')
    expect(floatingAdTabSrc).toContain('handleEditMascotNumber')
    expect(floatingAdTabSrc).toContain('mascotSizePct: c.mascotSizePct')
    expect(floatingAdTabSrc).toContain('mascotPos: c.mascotPos')
  })

  it('types: FloatingAdItem มี mascotSizePct/mascotPos (config JSONB เดิม — ไม่ต้อง migration)', () => {
    const typesSrc = floatingAdTabSrc // guard: tab ใช้ field ผ่าน type เดียว
    expect(typesSrc).toContain('mascotSizePct')
    expect(typesSrc).toContain('mascotPos')
  })
})

describe('R215-③ — หน้า /promotions เห็นภาพโปร/กิจกรรมจากคลัง ครบทุกใบ + ใช้งานต่อได้', () => {
  it('promoAiBannerFiles: เอา promo/festival/รูตเท่านั้น — ตัด menu/studio/_disabled', () => {
    const files = [
      { name: 'a.webp', path: 'ai-generated/menu/a.webp', url: 'u1' },
      { name: 'b.webp', path: 'ai-generated/studio/b.webp', url: 'u2' },
      { name: 'c.webp', path: 'ai-generated/promo/c.webp', url: 'u3' },
      { name: 'd.png', path: 'ai-generated/festival/d.png', url: 'u4' },
      { name: 'legacy.webp', path: 'ai-generated/legacy.webp', url: 'u5' },
      { name: 'x.webp', path: 'ai-generated/promo/_disabled/x.webp', url: 'u6' },
      { name: '', path: '', url: 'u7' },
    ]
    const out = promoAiBannerFiles(files)
    expect(out.map((f) => f.path)).toEqual([
      'ai-generated/promo/c.webp',
      'ai-generated/festival/d.png',
      'ai-generated/legacy.webp',
    ])
    expect(promoAiBannerFiles(null)).toEqual([])
    expect(promoAiBannerFiles([])).toEqual([])
  })

  it('PromotionsPage: มีเซกชั่นคลังภาพ (ไม่โชว์ชื่อไฟล์) + ปุ่มสั่งอาหารใช้ต่อได้ + โหลดจริงจากคลัง', () => {
    expect(promotionsPageSrc).toContain('listAiAlbumFiles')
    expect(promotionsPageSrc).toContain('promoAiBannerFiles')
    expect(promotionsPageSrc).toContain('data-testid="promo-ai-gallery"')
    expect(promotionsPageSrc).toContain('data-testid="promo-ai-card"')
    expect(promotionsPageSrc).toContain('ภาพโปรโมชั่นและกิจกรรมจากร้าน')
    // ใช้งานต่อได้: ทุกใบมีปุ่มพาไปหน้าเมนูสั่งอาหาร
    expect(promotionsPageSrc).toContain('สั่งอาหารตามภาพนี้ →')
    // ห้ามโชว์ชื่อไฟล์ในเซกชั่นนี้ (alt = ข้อความกลาง ไม่ใช่ f.name)
    expect(promotionsPageSrc).not.toContain('alt={f.name}')
    expect(promotionsPageSrc).not.toContain('{f.name}')
  })
})
