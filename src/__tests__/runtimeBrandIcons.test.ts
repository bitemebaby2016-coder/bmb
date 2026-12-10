// ============================================
// buildRuntimeManifest (pure) — runtime brand icons
// ============================================
import { describe, it, expect } from 'vitest'
import { buildRuntimeManifest } from '@/lib/runtimeBrandIcons'

describe('buildRuntimeManifest — PWA manifest follows admin logo', () => {
  it('uses the provided logo URL for every icon', () => {
    const m = buildRuntimeManifest('https://cdn.example.com/logo-real.png')
    expect(m.icons).toHaveLength(3)
    for (const icon of m.icons) expect(icon.src).toBe('https://cdn.example.com/logo-real.png')
    expect(m.icons.map((i) => i.purpose)).toEqual(['any', 'any', 'maskable'])
  })

  it('falls back to the real bundled logo when blank (never the orange B placeholder)', () => {
    const m = buildRuntimeManifest('   ')
    // R185: src ใน blob manifest ต้องเป็น absolute URL (เทียบกับ blob: ไม่ได้)
    for (const icon of m.icons) expect(icon.src.endsWith('/Head%20Logo.webp') || icon.src.endsWith('/Head Logo.webp')).toBe(true)
    expect(new URL(m.icons[0].src).protocol).toMatch(/^https?:$/)
    // R185: type ต้องตรงไฟล์จริง (webp ไม่ใช่ png ที่ hardcode เดิม)
    for (const icon of m.icons) expect(icon.type).toBe('image/webp')
  })

  it('R185: png logo keeps image/png type, unknown extension omits type', () => {
    const png = buildRuntimeManifest('https://cdn.example.com/logo.png')
    for (const icon of png.icons) expect(icon.type).toBe('image/png')
    const unk = buildRuntimeManifest('https://cdn.example.com/logo')
    for (const icon of unk.icons) expect('type' in icon).toBe(false)
  })

  it('keeps the canonical app identity (name/short_name/theme)', () => {
    const m = buildRuntimeManifest('')
    expect(m.short_name).toBe('BMB')
    expect(m.theme_color).toBe('#FF5E1E')
    expect(m.display).toBe('standalone')
  })
})