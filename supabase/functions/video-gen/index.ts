// BMB Edge Function: video-gen (WP4)
// Admin-only. OpenRouter dedicated Video Generation API (/api/v1/videos) —
// async submit → poll → download → store permanently in bmb-images.
// Model chain: bytedance/seedance-2.5-flash -> minimax/hailuo-3.
// Updates marketing_video_jobs; never publishes.
// P0-4 (follow-up closure 2026-12-13): job lookup is scoped to the caller's
// tenant (profiles.tenant_id from the verified admin JWT) — fail-closed.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const SB_URL = Deno.env.get('SUPABASE_URL') || ''
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
const KEY = Deno.env.get('BMB_openrouter_api_key') || Deno.env.get('BMB_OPENROUTER_API_KEY') || Deno.env.get('OPENROUTER_API_KEY') || ''
const ORIGIN = (Deno.env.get('OPENROUTER_API_ORIGIN') || 'https://openrouter.ai').replace(/\/$/, '')
const MODELS = (Deno.env.get('VIDEO_GEN_MODELS') || 'bytedance/seedance-2.5-flash,minimax/hailuo-3').split(',').map((s) => s.trim()).filter(Boolean)
const POLL_INTERVAL_MS = 10_000
const POLL_MAX = 18 // ~180s bounded poll; if still running we persist provider_job_id and return 200 running

// Per-model preferred output params (from GET /api/v1/videos/models). Fallback = omit.
const MODEL_PARAMS: Record<string, { resolution?: string; duration?: number }> = {
  'bytedance/seedance-2.5-flash': { resolution: '720p', duration: 5 },
  'minimax/hailuo-3': { resolution: '2K', duration: 5 },
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

// Caller identity from the platform-verified JWT (verify_jwt=true in
// config.toml — the gateway validated the signature before this handler
// runs, so `sub` is trustworthy). Returns role + tenant context; null = deny.
async function callerContext(jwt: string): Promise<{ role: string; tenantId: string | null } | null> {
  try {
    const payload = jwt.split('.')[1] || ''
    const b64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const claims = JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))) as { sub?: string }
    if (!claims.sub) return null
    const res = await fetch(`${SB_URL}/rest/v1/profiles?select=role,tenant_id&id=eq.${encodeURIComponent(claims.sub)}`, {
      headers: { apikey: SERVICE, Authorization: `Bearer ${jwt}` },
    })
    if (!res.ok) return null
    const rows = await res.json() as Array<{ role?: string; tenant_id?: string | null }>
    const row = rows[0]
    if (!row || (row.role !== 'admin' && row.role !== 'owner')) return null
    return { role: row.role, tenantId: row.tenant_id || null }
  } catch { return null }
}

interface VideoStatus {
  id?: string
  status: 'pending' | 'in_progress' | 'completed' | 'failed' | 'cancelled' | 'expired'
  urls?: string[] | null
  unsigned_urls?: string[] | null
  error?: string
  usage?: { cost?: number | null }
}

function buildReferences(refUrls: string[], bgUrl: string): Array<Record<string, unknown>> {
  const refs: Array<Record<string, unknown>> = []
  for (const url of refUrls) {
    if (url) refs.push({ type: 'image_url', image_url: { url } })
  }
  if (bgUrl) refs.push({ type: 'video_url', video_url: { url: bgUrl } })
  return refs
}

async function submit(admin: ReturnType<typeof createClient>, jobId: string, prompt: string, refUrls: string[], bgUrl: string, model: string): Promise<{ id: string; pollingUrl: string }> {
  const refs = buildReferences(refUrls, bgUrl)
  const preferred = MODEL_PARAMS[model] || {}
  const base: Record<string, unknown> = { model, prompt, aspect_ratio: '9:16', generate_audio: true, ...preferred }
  if (refs.length > 0) base.input_references = refs

  // First try with full params; on 400 retry minimal (drops unsupported params/refs).
  for (const payload of [base, { model, prompt }]) {
    const res = await fetch(`${ORIGIN}/api/v1/videos`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (res.ok) {
      const data = await res.json().catch(() => ({})) as { id?: string; polling_url?: string }
      if (data.id) {
        const pollingUrl = data.polling_url || `${ORIGIN}/api/v1/videos/${data.id}`
        await admin.from('marketing_video_jobs').update({ provider_job_id: data.id, model, status: 'running', updated_at: new Date().toISOString() }).eq('id', jobId)
        return { id: data.id, pollingUrl }
      }
    }
    // 4xx/5xx on first payload → try minimal payload (second loop item). If minimal also fails, fall through.
    if (payload === base) continue
    const txt = await res.text().catch(() => '')
    throw new Error(`${model}:${res.status}:${txt.slice(0, 160)}`)
  }
  throw new Error(`${model}:submit-failed`)
}

async function poll(pollingUrl: string): Promise<VideoStatus> {
  const res = await fetch(pollingUrl, { headers: { Authorization: `Bearer ${KEY}` } })
  if (!res.ok) throw new Error(`poll:${res.status}`)
  return await res.json() as VideoStatus
}

async function downloadAndStore(admin: ReturnType<typeof createClient>, jobId: string, st: VideoStatus): Promise<string> {
  const signed = st.urls?.[0]
  const unsigned = st.unsigned_urls?.[0]
  let bytes: ArrayBuffer | null = null
  if (signed) {
    const r = await fetch(signed, { redirect: 'follow' })
    if (r.ok) bytes = await r.arrayBuffer()
  }
  if (!bytes && unsigned) {
    const r = await fetch(unsigned, { headers: { Authorization: `Bearer ${KEY}` }, redirect: 'error' })
    if (r.ok) bytes = await r.arrayBuffer()
  }
  if (!bytes || bytes.byteLength === 0) throw new Error('download-empty')

  const path = `videos/${jobId}.mp4`
  const up = await admin.storage.from('bmb-images').upload(path, bytes, { contentType: 'video/mp4', upsert: true, cacheControl: '3600' })
  if (up.error) throw new Error(`upload:${up.error.message}`)
  const { data: pub } = admin.storage.from('bmb-images').getPublicUrl(path)
  return pub.publicUrl
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  const caller = jwt ? await callerContext(jwt) : null
  if (!caller) return json({ error: 'ERR_FORBIDDEN' }, 403)
  if (!KEY) return json({ error: 'ERR_VIDEO_UNCONFIGURED' }, 503)

  const body = await req.json().catch(() => ({})) as { job_id?: string }
  if (!body.job_id) return json({ error: 'ERR_JOB_REQUIRED' }, 400)
  const admin = createClient(SB_URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } })

  // P0-4: job lookup scoped to the caller's tenant. Fail closed when the
  // admin profile carries no tenant context; another tenant's job reads as
  // not-found (404 below) so existence never leaks across tenants.
  if (!caller.tenantId) return json({ error: 'ERR_TENANT_CONTEXT_MISSING' }, 403)

  // WP4 (additive): new columns may be absent on legacy rows.
  const { data: job, error: jobErr } = await admin
    .from('marketing_video_jobs')
    .select('id,tenant_id,prompt,model,status,output_url,provider_job_id,mode,reference_image_urls,background_video_url,overlay')
    .eq('id', body.job_id)
    .eq('tenant_id', caller.tenantId)
    .maybeSingle()
  if (jobErr || !job) return json({ error: 'ERR_JOB_NOT_FOUND' }, 404)

  // Already done → return cached.
  if (job.status === 'completed' && job.output_url) {
    return json({ ok: true, job_id: job.id, model: job.model, output_url: job.output_url, status: 'completed' })
  }

  const refUrls = Array.isArray(job.reference_image_urls) ? job.reference_image_urls.filter(Boolean) as string[] : []
  const bgUrl = (job.background_video_url as string | null) || ''

  try {
    let pollingUrl = ''
    if (job.provider_job_id) {
      pollingUrl = `${ORIGIN}/api/v1/videos/${job.provider_job_id}`
      await admin.from('marketing_video_jobs').update({ status: 'running', updated_at: new Date().toISOString() }).eq('id', job.id)
    } else {
      const attempts: string[] = []
      let submitted = false
      for (const model of MODELS) {
        try {
          const r = await submit(admin, job.id, job.prompt, refUrls, bgUrl, model)
          pollingUrl = r.pollingUrl
          submitted = true
          break
        } catch (e) {
          attempts.push(String((e as Error)?.message || e))
        }
      }
      if (!submitted) {
        await admin.from('marketing_video_jobs').update({ status: 'failed', error: attempts.join(' · ').slice(0, 500), updated_at: new Date().toISOString() }).eq('id', job.id)
        return json({ error: 'ERR_VIDEO_SUBMIT_FAILED', attempts }, 502)
      }
    }

    // Bounded poll.
    let last: VideoStatus | null = null
    for (let i = 0; i < POLL_MAX; i++) {
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS))
      last = await poll(pollingUrl)
      if (last.status === 'completed') {
        const outUrl = await downloadAndStore(admin, job.id, last)
        await admin.from('marketing_video_jobs').update({ status: 'completed', output_url: outUrl, updated_at: new Date().toISOString() }).eq('id', job.id)
        return json({ ok: true, job_id: job.id, model: job.model, output_url: outUrl, status: 'completed' })
      }
      if (['failed', 'cancelled', 'expired'].includes(last.status)) {
        await admin.from('marketing_video_jobs').update({ status: 'failed', error: (last.error || last.status).slice(0, 500), updated_at: new Date().toISOString() }).eq('id', job.id)
        return json({ error: 'ERR_VIDEO_FAILED', detail: last.error || last.status }, 502)
      }
    }
    // Still running after budget → persist provider id, return 200 (client re-invokes to poll).
    return json({ ok: true, job_id: job.id, status: 'running', provider_job_id: job.provider_job_id })
  } catch (e) {
    const msg = String((e as Error)?.message || e).slice(0, 500)
    await admin.from('marketing_video_jobs').update({ status: 'failed', error: msg, updated_at: new Date().toISOString() }).eq('id', job.id).catch(() => {})
    return json({ error: 'ERR_VIDEO_ERROR', detail: msg }, 502)
  }
})