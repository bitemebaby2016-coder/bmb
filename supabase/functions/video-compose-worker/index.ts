// BMB Edge Function: video-compose-worker (WP4 template-based promo)
// Admin-only HTTP entry. QUEUE-ONLY: verifies the job exists and returns
// immediately so the admin UI is not blocked for the whole ffmpeg render.
// The actual compose is executed by the local worker container (poll.ts)
// which polls video_compose_jobs for pending rows every few seconds.
//
// INFRA: the ffmpeg host runs the `bmb-video` container (Dockerfile in
// video-compose-worker/). Edge functions do NOT ship ffmpeg — never render
// here. The canonical, unit-tested command builder + ffprobe helpers live in
// ../_shared/videoCompose.ts.
import { createClient } from 'jsr:@supabase/supabase-js@2'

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

  // Queue-only handoff: confirm the job exists, then return at once.
  // The local container poller (poll.ts) claims pending jobs and renders.
  const admin = createClient(SB_URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: job, error: readErr } = await admin
    .from('video_compose_jobs')
    .select('id,status')
    .eq('id', body.job_id)
    .maybeSingle()
  if (readErr) return json({ error: readErr.message }, 500)
  if (!job) return json({ error: 'ERR_JOB_NOT_FOUND' }, 404)

  return json({ job_id: job.id, status: 'queued', detail: 'handed off to local worker poller' })
})