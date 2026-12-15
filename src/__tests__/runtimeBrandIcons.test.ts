// ============================================
// applyRuntimeBrandIcons (m258) — favicon follows admin logo at runtime;
// manifest + apple-touch are server-owned (Pages Function / Worker) and
// must NOT be swapped to a blob manifest (size-lie + installability race).
// ============================================
import { describe, it, expect, beforeEach } from 'vitest'
import { applyRuntimeBrandIcons } from '@/lib/runtimeBrandIcons'

describe('applyRuntimeBrandIcons — favicon only (server-owned manifest)', () => {
  beforeEach(() => {
    document.head.innerHTML = [
      '<link rel="icon" href="/favicon.svg">',
      '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
      '<link rel="manifest" href="/manifest.webmanifest">',
    ].join('')
  })

  it('sets favicon href to the admin logo', () => {
    applyRuntimeBrandIcons('https://cdn.example.com/logo-real.png')
    expect(document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.href).toContain('logo-real.png')
  })

  it('falls back to the bundled head logo when blank', () => {
    applyRuntimeBrandIcons('   ')
    expect(document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.href).toContain('Head%20Logo.webp')
  })

  it('leaves manifest + apple-touch links untouched (no blob swap)', () => {
    applyRuntimeBrandIcons('https://cdn.example.com/logo-real.png')
    expect(document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.href).toContain('/manifest.webmanifest')
    expect(document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.href).not.toContain('blob:')
    expect(document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')?.href).toContain('/apple-touch-icon.png')
  })

  it('creates the favicon link when missing', () => {
    document.head.innerHTML = '<link rel="manifest" href="/manifest.webmanifest">'
    applyRuntimeBrandIcons('https://cdn.example.com/logo-real.png')
    expect(document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.href).toContain('logo-real.png')
    expect(document.querySelectorAll('link[rel="manifest"]')).toHaveLength(1)
  })
})
