// BMB Edge Function: video-compose-worker (WP4 template-based promo)
// Admin-only HTTP entry. Claims a pending video_compose_jobs row and composes it
// via the shared core in ./compose.ts (also used by the standalone poll.ts).
//
// INFRA: ffmpeg + ffprobe + Thai fonts must be installed on the host
// (FFMPEG_PATH, FFPROBE_PATH, THAI_FONT_PATH). Edge functions do NOT ship ffmpeg —
// when FFMPEG_PATH is unset the worker fails closed with ERR_FFMPEG_UNCONFIGURED.
// The canonical, unit-tested command builder + ffprobe helpers live in
// ../_shared/videoCompose.ts.
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { makeAdmin, processJob } from './compose.ts'

const SB_URL = Deno.env.get('SUPABASE_URL') || ''
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

async function isAdmin(jwt: string): Promise<boolean> {
  try {
    const payload = jwt.split('.')[1] || ''
    const b64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const claims = JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))) as { sub?: string }
    if (!claims.sub) return false
    const res = await fetch(`${SB_URL}/rest/v1/profiles?select=role&id=eq.${encodeURIComponent(claims.sub)}`, {
      headers: { apikey: SERVICE, Authorization: `Bearer ${jwt}` },
    })
    if (!res.ok) return false
    const rows = await res.json() as Array<{ role?: string }>
    return rows[0]?.role === 'admin' || rows[0]?.role === 'owner'
  } catch { return false }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!jwt || !(await isAdmin(jwt))) return json({ error: 'ERR_FORBIDDEN' }, 403)

  const body = await req.json().catch(() => ({})) as { job_id?: string }
  if (!body.job_id) return json({ error: 'ERR_JOB_REQUIRED' }, 400)
  const admin = createClient(SB_URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } })
  const { status, body: out } = await processJob(admin, body.job_id)
  return json(out, status)
})