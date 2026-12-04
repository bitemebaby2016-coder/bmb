import { describe, expect, it } from 'vitest'
import {
  buildOverlaySpec, buildVideoPrompt, defaultVideoPromoBrand, describeOverlay,
  MAX_OVERLAY_MENUS, type VideoPromoMenuRef,
} from '../lib/videoPromo'

const brand = {
  brandName: 'Bite Me Baby',
  headline: 'WE ARE OPEN',
  hours: '10:00–20:00',
  contact: 'ทักแชท / biteme-baby.com/shop',
}

const menus: VideoPromoMenuRef[] = [
  { id: 'p1', name: 'แกงคั่วชะอมไข่เป็ด', image_url: 'https://x/p1.jpg', price: 120 },
  { id: 'p2', name: 'ปลา nilนึ่งสมุนไพร', image_url: 'https://x/p2.jpg', price: 250 },
]

describe('videoPromo buildVideoPrompt', () => {
  it('composes prompt from brand + menus and preserves the manual prompt last', () => {
    const out = buildVideoPrompt({ brand, menuNames: menus.map((m) => m.name), extraPrompt: 'โปรดยาว 10 วินาที' })
    expect(out).toContain('Bite Me Baby')
    expect(out).toContain('WE ARE OPEN')
    expect(out).toContain('10:00–20:00')
    expect(out).toContain('แกงคั่วชะอมไข่เป็ด')
    expect(out).toContain('ปลา nilนึ่งสมุนไพร')
    // manual prompt preserved verbatim at the end
    expect(out.trim().endsWith('โปรดยาว 10 วินาที')).toBe(true)
  })

  it('falls back to default brand name when blank', () => {
    const out = buildVideoPrompt({ brand: { brandName: '  ', headline: '', hours: '', contact: '' }, menuNames: [] })
    expect(out).toContain('Bite Me Baby')
  })
})

describe('videoPromo buildOverlaySpec', () => {
  it('builds a 9:16 spec with brand + menu frames', () => {
    const spec = buildOverlaySpec({ brand, menus })
    expect(spec).not.toBeNull()
    expect(spec!.aspect).toBe('9:16')
    expect(spec!.brand.headline).toBe('WE ARE OPEN')
    expect(spec!.menuFrames).toHaveLength(2)
    expect(spec!.menuFrames[0]).toMatchObject({ name: 'แกงคั่วชะอมไข่เป็ด', image_url: 'https://x/p1.jpg', price: 120 })
  })

  it('caps menu frames at MAX_OVERLAY_MENUS', () => {
    const many: VideoPromoMenuRef[] = Array.from({ length: MAX_OVERLAY_MENUS + 2 }, (_, i) => ({ id: `p${i}`, name: `เมนู${i}`, image_url: `https://x/${i}.jpg` }))
    const spec = buildOverlaySpec({ brand, menus: many })
    expect(spec!.menuFrames).toHaveLength(MAX_OVERLAY_MENUS)
  })

  it('returns null when there is no brand text and no menu', () => {
    const spec = buildOverlaySpec({ brand: { brandName: '', headline: '', hours: '', contact: '' }, menus: [] })
    expect(spec).toBeNull()
  })

  it('describeOverlay summarizes aspect, text and menu count', () => {
    const spec = buildOverlaySpec({ brand, menus })!
    const text = describeOverlay(spec)
    expect(text).toContain('9:16')
    expect(text).toContain('WE ARE OPEN')
    expect(text).toContain('2 เมนู')
  })
})

describe('videoPromo defaults', () => {
  it('default brand name is Bite Me Baby', () => {
    expect(defaultVideoPromoBrand().brandName).toBe('Bite Me Baby')
  })
})