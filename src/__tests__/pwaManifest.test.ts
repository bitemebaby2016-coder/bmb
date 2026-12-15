// ============================================
// pwaManifest (Phase 3) — dynamic manifest identity parity + resolver order.
// Identity must match the static build manifest byte-for-byte so the
// Pages Function / tenant-proxy Worker never drift from the fallback.
// ============================================
import { describe, it, expect, vi } from 'vitest'
import { buildPwaManifest, resolveBrandIcons, PWA_FALLBACK_ICONS } from '@/lib/pwaManifest'

describe('buildPwaManifest identity parity', () => {
  it('matches the build manifest identity exactly (vite.config/dist)', () => {
    const m = buildPwaManifest(null)
    expect(m.name).toBe('Bite Me Baby - สั่งอาหารจัดส่งจันทบุรี')
    expect(m.short_name).toBe('BMB')
    expect(m.description).toBe('ร้านอาหารไทยจัดส่งถึงบ้านในรัศมี 5 กม. จากตัวเมืองจันทบุรี')
    expect(m.start_url).toBe('/')
    expect(m.scope).toBe('/')
    expect(m.display).toBe('standalone')
    expect(m.orientation).toBe('portrait')
    expect(m.background_color).toBe('#FFF7ED')
    expect(m.theme_color).toBe('#FF5E1E')
    expect(m.lang).toBe('en')
  })

  it('null icons → static fallback files (new artwork, maskable separate)', () => {
    const m = buildPwaManifest(null)
    expect(m.icons).toEqual(PWA_FALLBACK_ICONS)
    expect((m.icons as Array<{ src: string }>)[2].src).toBe('/pwa-512-maskable.png')
  })

  it('generated icon set → exact sizes, separate any/maskable purposes', () => {
    const m = buildPwaManifest({
      icon192: 'https://cdn/192.png',
      icon512: 'https://cdn/512.png',
      icon512Maskable: 'https://cdn/512m.png',
      appleTouch180: 'https://cdn/180.png',
    })
    expect(m.icons).toEqual([
      { src: 'https://cdn/192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'https://cdn/512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'https://cdn/512m.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ])
  })

  it('partial set falls back per-field, never emits an empty src', () => {
    const m = buildPwaManifest({ icon512: 'https://cdn/512.png' })
    const icons = m.icons as Array<{ src: string }>
    expect(icons[0].src).toBe('/pwa-192x192.png')
    expect(icons[1].src).toBe('https://cdn/512.png')
    expect(icons[2].src).toBe('/pwa-512-maskable.png')
    for (const i of icons) expect(i.src.length).toBeGreaterThan(0)
  })
})

describe('resolveBrandIcons', () => {
  const deps = (fetchJson: ReturnType<typeof vi.fn>) => ({
    fetchJson: fetchJson as never,
    supabaseUrl: 'https://example.supabase.co',
    apiKey: 'test-key',
    tenantId: 'tenant-bmb-001',
  })

  it('reads brands.is_default first', async () => {
    const fetchJson = vi.fn(async (url: string) =>
      url.includes('/brands?') ? [{ logo_url_icon_192: 'a', logo_url_icon_512: 'b', logo_url_icon_512_maskable: 'c', logo_apple_touch_180: 'd' }] : [],
    )
    const out = await resolveBrandIcons(deps(fetchJson))
    expect(out).toEqual({ icon192: 'a', icon512: 'b', icon512Maskable: 'c', appleTouch180: 'd' })
    expect(fetchJson.mock.calls[0][0]).toContain('is_default=eq.true')
    expect(fetchJson.mock.calls[0][0]).toContain('tenant_id=eq.tenant-bmb-001')
    expect(fetchJson).toHaveBeenCalledTimes(1)
  })

  it('falls back to tenants.default_brand_id pointer', async () => {
    const fetchJson = vi.fn(async (url: string) => {
      if (url.includes('/brands?') && url.includes('is_default')) return []
      if (url.includes('/tenants?')) return [{ default_brand_id: 'brand-x' }]
      if (url.includes('/brands?')) return [{ logo_url_icon_192: 'a' }]
      return []
    })
    const out = await resolveBrandIcons(deps(fetchJson))
    expect(out?.icon192).toBe('a')
    expect(fetchJson.mock.calls.some((c) => String(c[0]).includes('id=eq.brand-x'))).toBe(true)
  })

  it('any fetch failure → null (caller serves static fallback)', async () => {
    const fetchJson = vi.fn(async () => {
      throw new Error('503')
    })
    expect(await resolveBrandIcons(deps(fetchJson))).toBeNull()
  })

  it('no default + no pointer → null; apple-only set → null', async () => {
    const empty = vi.fn(async () => [])
    expect(await resolveBrandIcons(deps(empty))).toBeNull()
    const appleOnly = vi.fn(async (url: string) =>
      url.includes('is_default') ? [{ logo_apple_touch_180: 'd' }] : [],
    )
    expect(await resolveBrandIcons(deps(appleOnly))).toBeNull()
  })
})
