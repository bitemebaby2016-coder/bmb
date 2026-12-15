// ============================================
// Bite Me Baby — PWA manifest builder/resolver (Phase 3)
// Single source for the served /manifest.webmanifest payload. Used by the
// Cloudflare Pages Function (functions/manifest.webmanifest.ts, main domain)
// and the tenant-proxy Worker (custom domains). Dependency-free so both
// runtimes can import it; network access is injected as fetchJson.
//
// Contract:
//   * Identity fields NEVER change (name/short_name/start_url/scope/display)
//     — changing them would orphan existing installs as a different app.
//   * Icons come from the tenant's default brand generated columns (m258).
//     Any failure (DB down, migration 258 not applied yet, no key env)
//     resolves to null and callers serve the static fallback manifest
//     (public/pwa-*.png from the build) — installability must never break.
// ============================================

export interface BrandIconUrls {
  icon192?: string | null
  icon512?: string | null
  icon512Maskable?: string | null
  appleTouch180?: string | null
}

export interface PwaManifestIcon {
  src: string
  sizes: string
  type: string
  purpose: string
}

export const PWA_MANIFEST_CACHE_CONTROL = 'public, max-age=300'

export const PWA_FALLBACK_ICONS: PwaManifestIcon[] = [
  { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
  { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
  { src: '/pwa-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
]

/** Build the manifest object. Null/partial icon sets fall back per-size to static files. */
export function buildPwaManifest(icons: BrandIconUrls | null): Record<string, unknown> {
  const entries: PwaManifestIcon[] = [
    icons?.icon192
      ? { src: icons.icon192, sizes: '192x192', type: 'image/png', purpose: 'any' }
      : PWA_FALLBACK_ICONS[0],
    icons?.icon512
      ? { src: icons.icon512, sizes: '512x512', type: 'image/png', purpose: 'any' }
      : PWA_FALLBACK_ICONS[1],
    icons?.icon512Maskable
      ? { src: icons.icon512Maskable, sizes: '512x512', type: 'image/png', purpose: 'maskable' }
      : PWA_FALLBACK_ICONS[2],
  ]
  // Identity copied byte-for-byte from the build manifest (vite.config.ts /
  // dist/manifest.webmanifest) — the dynamic endpoint must not drift from
  // the static fallback it replaces.
  return {
    name: 'Bite Me Baby - สั่งอาหารจัดส่งจันทบุรี',
    short_name: 'BMB',
    description: 'ร้านอาหารไทยจัดส่งถึงบ้านในรัศมี 5 กม. จากตัวเมืองจันทบุรี',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#FFF7ED',
    theme_color: '#FF5E1E',
    lang: 'en',
    icons: entries,
  }
}

export type FetchJsonFn = (url: string, headers: Record<string, string>) => Promise<unknown>

const ICON_COLUMNS =
  'logo_url_icon_192,logo_url_icon_512,logo_url_icon_512_maskable,logo_apple_touch_180'

function firstRow(data: unknown): Record<string, unknown> | null {
  if (!Array.isArray(data) || data.length === 0) return null
  const row = data[0] as Record<string, unknown>
  return row && typeof row === 'object' ? row : null
}

function toIconUrls(row: Record<string, unknown> | null): BrandIconUrls | null {
  if (!row) return null
  const urls: BrandIconUrls = {
    icon192: (row.logo_url_icon_192 as string | null) ?? null,
    icon512: (row.logo_url_icon_512 as string | null) ?? null,
    icon512Maskable: (row.logo_url_icon_512_maskable as string | null) ?? null,
    appleTouch180: (row.logo_apple_touch_180 as string | null) ?? null,
  }
  // A set with no usable any-icon cannot improve on the static fallback.
  if (!urls.icon192 && !urls.icon512) return null
  return urls
}

/**
 * Resolve the tenant's default-brand PWA icons via PostgREST.
 * Resolution order: brands.is_default (per tenant) -> tenants.default_brand_id.
 * ANY failure returns null (caller serves the static fallback manifest).
 */
export async function resolveBrandIcons(deps: {
  fetchJson: FetchJsonFn
  supabaseUrl: string
  apiKey: string
  tenantId: string
}): Promise<BrandIconUrls | null> {
  const base = deps.supabaseUrl.replace(/\/+$/, '')
  const headers = { apikey: deps.apiKey, Authorization: `Bearer ${deps.apiKey}` }
  const enc = encodeURIComponent
  try {
    const byDefault = firstRow(
      await deps.fetchJson(
        `${base}/rest/v1/brands?select=id,${ICON_COLUMNS}&tenant_id=eq.${enc(deps.tenantId)}&is_default=eq.true&limit=1`,
        headers,
      ),
    )
    const fromDefault = toIconUrls(byDefault)
    if (fromDefault) return fromDefault

    const tenant = firstRow(
      await deps.fetchJson(
        `${base}/rest/v1/tenants?select=default_brand_id&id=eq.${enc(deps.tenantId)}&limit=1`,
        headers,
      ),
    )
    const brandId = tenant?.default_brand_id as string | null | undefined
    if (!brandId) return null
    const byId = firstRow(
      await deps.fetchJson(
        `${base}/rest/v1/brands?select=id,${ICON_COLUMNS}&id=eq.${enc(brandId)}&limit=1`,
        headers,
      ),
    )
    return toIconUrls(byId)
  } catch {
    return null
  }
}
