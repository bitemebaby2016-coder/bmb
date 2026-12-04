// BMB Edge Function: video-gen (WP4)
// Admin-only. Calls OpenRouter model chain bytedance/seedance-2.5-flash -> minimax/hailuo-3.
// Updates marketing_video_jobs; never publishes.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const SB_URL = Deno.env.get('SUPABASE_URL') || ''
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
const KEY = Deno.env.get('BMB_openrouter_api_key') || Deno.env.get('BMB_OPENROUTER_API_KEY') || Deno.env.get('OPENROUTER_API_KEY') || ''
const MODELS = (Deno.env.get('VIDEO_GEN_MODELS') || 'bytedance/seedance-2.5-flash,minimax/hailuo-3').split(',').map((s) => s.trim()).filter(Boolean)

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

function pickVideo(json: unknown): string {
  const text = JSON.stringify(json)
  const m = /https?:\/\/[^\s"'<>]+?\.(?:mp4|webm|mov)(?:\?[^\s"'<>]*)?/i.exec(text)
  return m?.[0] || ''
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!jwt || !(await isAdmin(jwt))) return json({ error: 'ERR_FORBIDDEN' }, 403)
  if (!KEY) return json({ error: 'ERR_VIDEO_UNCONFIGURED' }, 503)

  const body = await req.json().catch(() => ({})) as { job_id?: string }
  if (!body.job_id) return json({ error: 'ERR_JOB_REQUIRED' }, 400)
  const admin = createClient(SB_URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } })
  // WP4 (additive): reference_image_urls / background_video_url / overlay / mode may be
  // absent on legacy rows — select with a safe fallback so old jobs keep working.
  const { data: job, error: jobErr } = await admin
    .from('marketing_video_jobs')
    .select('id,prompt,model,mode,reference_image_urls,background_video_url,overlay')
    .eq('id', body.job_id)
    .maybeSingle()
  if (jobErr || !job) return json({ error: 'ERR_JOB_NOT_FOUND' }, 404)
  await admin.from('marketing_video_jobs').update({ status: 'running', updated_at: new Date().toISOString() }).eq('id', job.id)

  // Compose the user content with WP4 reference context when present (backward compatible).
  const refUrls = Array.isArray(job.reference_image_urls) ? job.reference_image_urls.filter(Boolean) as string[] : []
  const bgUrl = (job.background_video_url as string | null) || ''
  const contextLines: string[] = []
  if (refUrls.length > 0) contextLines.push(`รูปเมนูอ้างอิง (ใช้เป็น reference/overlay): ${refUrls.join(', ')}`)
  if (bgUrl) contextLines.push(`วิดีโอพื้นหลัง/ตัวอย่างอ้างอิง: ${bgUrl}`)
  if (job.overlay) contextLines.push(`overlay spec: ${JSON.stringify(job.overlay)}`)
  const userContent = contextLines.length > 0
    ? `สร้างวิดีโอสั้น: ${job.prompt}\n${contextLines.join('\n')}`
    : `สร้างวิดีโอสั้น: ${job.prompt}`

  const attempts: string[] = []
  for (const model of MODELS) {
    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          modalities: ['video', 'text'],
          messages: [{ role: 'user', content: userContent }],
        }),
      })
      const data = await res.json().catch(() => ({}))
      const url = res.ok ? pickVideo(data) : ''
      if (url) {
        await admin.from('marketing_video_jobs').update({ status: 'completed', output_url: url, model, updated_at: new Date().toISOString() }).eq('id', job.id)
        return json({ ok: true, job_id: job.id, model, output_url: url })
      }
      attempts.push(`${model}:${res.status}`)
    } catch (e) {
      attempts.push(`${model}:exception`)
    }
  }
  await admin.from('marketing_video_jobs').update({ status: 'failed', error: attempts.join(' · '), updated_at: new Date().toISOString() }).eq('id', job.id)
  return json({ error: 'ERR_VIDEO_FAILED', attempts }, 502)
})