// ============================================
// Bite Me Baby — Cloudflare Pages Function: GET /apple-touch-icon.png
// Serves the default brand's generated 180x180 apple-touch PNG (m258) so
// iOS Add-to-Home-Screen follows admin logo changes (iOS ignores manifest
// icons). Any failure falls through to the static fallback asset.
// Env: same as functions/manifest.webmanifest.ts.
// ============================================

import { resolveBrandIcons, PWA_MANIFEST_CACHE_CONTROL } from '../src/lib/pwaManifest'

interface Env {
  SUPABASE_URL?: string
  SUPABASE_ANON_KEY?: string
  SUPABASE_SERVICE_ROLE_KEY?: string
}

interface PagesContext {
  request: Request
  env: Env
  next: () => Promise<Response>
}

const DEFAULT_TENANT_ID = 'tenant-bmb-001'
const DEFAULT_SUPABASE_URL = 'https://ivkdfognyiwjcmrhcnwz.supabase.co'

async function fetchJson(url: string, headers: Record<string, string>): Promise<unknown> {
  const res = await fetch(url, { headers })
  if (!res.ok) throw new Error(`PostgREST ${res.status} for ${url}`)
  return res.json()
}

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const apiKey = context.env.SUPABASE_SERVICE_ROLE_KEY || context.env.SUPABASE_ANON_KEY
  if (!apiKey) return context.next()
  const tenantId =
    context.request.headers.get('x-bmb-tenant-id') || DEFAULT_TENANT_ID
  const icons = await resolveBrandIcons({
    fetchJson,
    supabaseUrl: context.env.SUPABASE_URL || DEFAULT_SUPABASE_URL,
    apiKey,
    tenantId,
  })
  const url = icons?.appleTouch180
  if (!url) return context.next()
  const upstream = await fetch(url)
  if (!upstream.ok) return context.next()
  return new Response(upstream.body, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': PWA_MANIFEST_CACHE_CONTROL,
    },
  })
}
