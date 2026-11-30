// ============================================
// BMB — CategoryBannerNav (F-A3) render test
// ประเภท: jsdom render (createElement — vitest include ไม่รับ .tsx ตาม R128)
// ยืนยัน: แบนเนอร์หมวดหมู่เท่าจำนวน category, ใช้ภาพเมนูจริงเมื่อมี,
//         และไม่พังเมื่อไม่มีภาพ (fallback gradient)
// ============================================

import { describe, it, expect, beforeAll, afterAll } from 'vitest'

const g = globalThis as Record<string, any>

beforeAll(() => {
  g.IS_REACT_ACT_ENVIRONMENT = true
  if (typeof window !== 'undefined' && !window.matchMedia) {
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia
  }
})

afterAll(() => {
  document.body.innerHTML = ''
})

describe('CategoryBannerNav (F-A3)', () => {
  it('แสดงแบนเนอร์เท่าจำนวนหมวด + ใช้ภาพเมนูเมื่อมี', async () => {
    const React = await import('react')
    const { createRoot } = await import('react-dom/client')
    const { CategoryBannerNav } = await import('@/components/home/CategoryBannerNav')
    const act = React.act

    const categories = [
      { id: 'c1', name: 'ก๋วยเตี๋ยว', icon: '🍜', slug: 'noodle' },
      { id: 'c2', name: 'ของหวาน', icon: '🍧', slug: 'dessert' },
    ] as any
    const products = [
      { id: 'p1', category_id: 'c1', is_available: true, archived: false, image_url: 'https://x/noodle.jpg' },
      { id: 'p2', category_id: 'c2', is_available: true, archived: false, image_url: '' },
    ] as any

    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    await act(async () => {
      root.render(
        React.createElement(CategoryBannerNav, {
          categories,
          products,
          onSelect: () => {},
        }),
      )
    })

    const banners = host.querySelectorAll('[data-testid^="home-banner-cat-"]')
    expect(banners.length).toBe(2)
    const imgs = host.querySelectorAll('img')
    expect(imgs.length).toBe(1)
    expect(imgs[0].getAttribute('src')).toBe('https://x/noodle.jpg')

    await act(async () => root.unmount())
    host.remove()
  })

  it('ไม่มี category → ไม่ render อะไร (null)', async () => {
    const React = await import('react')
    const { createRoot } = await import('react-dom/client')
    const { CategoryBannerNav } = await import('@/components/home/CategoryBannerNav')
    const act = React.act

    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    await act(async () => {
      root.render(React.createElement(CategoryBannerNav, { categories: [], products: [], onSelect: () => {} }))
    })
    expect(host.querySelectorAll('[data-testid^="home-banner-cat-"]').length).toBe(0)
    await act(async () => root.unmount())
    host.remove()
  })
})