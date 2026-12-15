// ============================================
// brandIconGen (Phase 2) — pure crop/fit math + source validation.
// Canvas rasterization itself needs a real browser (jsdom cannot), so the
// pixel path is covered by live verification; geometry is pinned here.
// ============================================
import { describe, it, expect } from 'vitest'
import {
  BRAND_ICON_SPECS,
  squareCropRect,
  containFitRect,
  assertUsableBrandLogoSource,
  BRAND_ICON_MIN_SIDE,
} from '@/lib/brandIconGen'

describe('brandIconGen geometry', () => {
  it('squareCropRect centers the min side', () => {
    expect(squareCropRect(500, 500)).toEqual({ sx: 0, sy: 0, side: 500 })
    expect(squareCropRect(800, 400)).toEqual({ sx: 200, sy: 0, side: 400 })
    expect(squareCropRect(400, 900)).toEqual({ sx: 0, sy: 250, side: 400 })
  })

  it('containFitRect fits inside the 80% maskable safe zone, centered', () => {
    const r = containFitRect(500, 500, 512, 0.8)
    expect(r.dw).toBe(Math.round(512 * 0.8))
    expect(r.dh).toBe(r.dw)
    expect(r.dx).toBe(Math.round((512 - r.dw) / 2))
    expect(r.dy).toBe(r.dx)
    const wide = containFitRect(1000, 500, 512, 0.8)
    expect(wide.dw).toBe(Math.round(512 * 0.8))
    expect(wide.dh).toBeLessThan(wide.dw)
    expect(wide.dy).toBeGreaterThan(wide.dx)
  })

  it('specs declare the exact icon files the manifest will serve', () => {
    expect(BRAND_ICON_SPECS.map((s) => [s.column, s.size, s.purpose])).toEqual([
      ['logo_url_icon_192', 192, 'any'],
      ['logo_url_icon_512', 512, 'any'],
      ['logo_url_icon_512_maskable', 512, 'maskable'],
      ['logo_apple_touch_180', 180, 'any'],
    ])
  })
})

describe('assertUsableBrandLogoSource', () => {
  it('accepts the bundled 500x500 artwork and modern photos', () => {
    expect(() =>
      assertUsableBrandLogoSource({ width: 500, height: 500, type: 'image/png', name: 'Head Logo.png' }),
    ).not.toThrow()
    expect(() =>
      assertUsableBrandLogoSource({ width: 2000, height: 1200, type: 'image/webp', name: 'logo.webp' }),
    ).not.toThrow()
  })

  it('rejects SVG with the Thai guidance', () => {
    expect(() =>
      assertUsableBrandLogoSource({ width: 512, height: 512, type: 'image/svg+xml', name: 'logo.svg' }),
    ).toThrow(/SVG/)
  })

  it('rejects the current prod 160x160 logo (cannot honestly declare 192/512)', () => {
    expect(() =>
      assertUsableBrandLogoSource({ width: 160, height: 160, type: 'image/webp', name: 'logo.webp' }),
    ).toThrow(new RegExp(`${BRAND_ICON_MIN_SIDE}`))
  })

  it('rejects unreadable sizes', () => {
    expect(() => assertUsableBrandLogoSource({ width: 0, height: 0 })).toThrow()
  })
})
