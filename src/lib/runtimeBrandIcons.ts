// ============================================
// Bite Me Baby — Runtime brand icons (favicon only, since m258)
// ============================================
// The PWA manifest and apple-touch-icon are NO LONGER swapped at runtime:
//   * /manifest.webmanifest is served by the Pages Function / tenant-proxy
//     Worker from the default brand's generated 192/512/maskable PNG set
//     (src/lib/pwaManifest.ts), falling back to the static build manifest.
//   * /apple-touch-icon.png is served by the same endpoints from the
//     generated 180 PNG.
// The old blob-manifest swap lied about icon sizes (one image declared as
// 192+512+maskable — the prod logo is 160x160) and raced Chrome's
// installability pipeline, which is why installed icons stayed orange.
// What remains runtime: the browser-tab favicon follows the admin logo
// immediately in-session. Everything else is server-owned.
// ============================================

/** ตั้ง favicon ตามโลโก้แอดมิน (ปลอดภัยเมื่อไม่มี document เช่น test/SSR) */
export function applyRuntimeBrandIcons(logoUrl: string): void {
  if (typeof document === 'undefined') return
  const icon = logoUrl && logoUrl.trim() !== '' ? logoUrl.trim() : '/Head Logo.webp'

  const iconEl = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (!iconEl) {
    const created = document.createElement('link')
    created.rel = 'icon'
    created.href = icon
    document.head.appendChild(created)
    return
  }
  iconEl.href = icon
  // Deliberately untouched: link[rel="manifest"] (server endpoint, m258) and
  // link[rel="apple-touch-icon"] (server route serving the generated 180 PNG).
}
