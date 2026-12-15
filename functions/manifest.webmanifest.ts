// ============================================
// Bite Me Baby — Cloudflare Pages Function: GET /manifest.webmanifest
// Serves the tenant's default-brand PWA manifest (generated icons, m258).
// Any failure (no key env / DB down / migration 258 not applied / no icon
// set) falls through to the static build asset via context.next() — the
// site never loses PWA installability because of this route.
// Env (Pages dashboard): SUPABASE_URL (optional, default is the public
// project URL), SUPABASE_ANON_KEY or SUPABASE_SERVICE_ROLE_KEY.
// Tenant: tenant-proxy Worker sets X-BMB-Tenant-Id for custom domains;
// main domain = tenant-bmb-001 (mirrors src/lib/hostnameTenant.ts).
// ============================================

import {
  buildPwaManifest,
  resolveBrandIcons,
  PWA_MANIFEST_CACHE_CONTROL,
} from '../src/lib/pwaManifest'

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
  if (!icons) return context.next()
  return new Response(JSON.stringify(buildPwaManifest(icons)), {
    headers: {
      'Content-Type': 'application/manifest+json',
      'Cache-Control': PWA_MANIFEST_CACHE_CONTROL,
    },
  })
}
