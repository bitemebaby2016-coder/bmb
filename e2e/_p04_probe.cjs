'use strict'
// P0-4 follow-up live probes (no generation spend):
//  A measurement: fake tenant / cross-tenant brand / disallowed event / pixel-drop
//  B video-gen: test-admin login -> own-tenant completed job (cached) or cross-tenant 404
//  C ai-proxy content_automation (FB paid slug) minimal completion
// Secrets read from supabase/secrets.local.env + .env.local; never printed.
const fs = require('fs')
const path = require('path')
const ROOT = 'D:\\A PROJECT\\Bite Me Baby'
const REF = 'ivkdfognyiwjcmrhcnwz'
const BASE = 'https://' + REF + '.supabase.co'
function parseEnv(file) {
  const out = {}
  try {
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
      if (m && m[2]) out[m[1]] = m[2].trim()
    }
  } catch { /* missing */ }
  return out
}
const sec = parseEnv(path.join(ROOT, 'supabase', 'secrets.local.env'))
const dot = parseEnv(path.join(ROOT, '.env.local'))
const ANON = dot.VITE_SUPABASE_ANON_KEY || ''
const SERVICE = sec.SUPABASE_SERVICE_ROLE_KEY || ''
const BRAND_BMB = 'brand-bmb-main'
const BRAND_CRY = 'brand-1796056246889-1p7z02'

async function postJson(url, headers, body, timeoutMs = 120000) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  })
  const t = await r.text()
  let j = null
  try { j = JSON.parse(t) } catch { /* raw */ }
  return { status: r.status, json: j, raw: t.slice(0, 300) }
}

;(async () => {
  console.log('=== A measurement collector ===')
  const collect = (body) => postJson(BASE + '/functions/v1/marketing-measurement-worker', { apikey: ANON }, { action: 'collect', ...body })
  let r = await collect({ tenant_id: 'tenant-does-not-exist-xyz', event_name: 'landing_view' })
  console.log('A1 fake tenant ->', r.status, JSON.stringify(r.json))
  r = await collect({ tenant_id: 'tenant-bmb-001', brand_id: BRAND_CRY, event_name: 'landing_view' })
  console.log('A2 cross-tenant brand ->', r.status, JSON.stringify(r.json))
  r = await collect({ tenant_id: 'tenant-bmb-001', event_name: 'purchase_spoof' })
  console.log('A3 disallowed event ->', r.status, JSON.stringify(r.json))
  r = await collect({ tenant_id: 'tenant-bmb-001', event_name: 'landing_view', pixel_id: 'SPOOF_PIXEL_123', metadata: { path: '/p0-4-probe' } })
  console.log('A4 valid+pixel spoof ->', r.status, JSON.stringify(r.json))
  if (r.json && r.json.id) {
    const del = await fetch(BASE + '/rest/v1/marketing_events?id=eq.' + encodeURIComponent(r.json.id), {
      method: 'DELETE',
      headers: { apikey: SERVICE, Authorization: 'Bearer ' + SERVICE, Prefer: 'return=minimal' },
    })
    console.log('A4 cleanup delete ->', del.status)
  }

  console.log('=== B video-gen ===')
  const login = await postJson(BASE + '/auth/v1/token?grant_type=password', { apikey: ANON }, {
    email: sec.BMB_TEST_ADMIN_EMAIL, password: sec.BMB_TEST_ADMIN_PASSWORD,
  })
  const jwt = login.json && login.json.access_token
  console.log('B0 test-admin login HTTP=' + login.status + ' jwt=' + (jwt ? 'yes(len=' + jwt.length + ')' : 'NO'))
  if (!jwt) { console.log('B SKIPPED (no jwt)'); }
  else {
    const profRes = await fetch(BASE + '/rest/v1/profiles?select=role,tenant_id&email=eq.' + encodeURIComponent(sec.BMB_TEST_ADMIN_EMAIL), {
      headers: { apikey: SERVICE, Authorization: 'Bearer ' + SERVICE },
    })
    const prof = profRes.ok ? (await profRes.json())[0] : null
    console.log('B1 caller role=' + (prof && prof.role) + ' tenant=' + (prof && prof.tenant_id))
    const jobsRes = await fetch(BASE + '/rest/v1/marketing_video_jobs?select=id,tenant_id,status&status=eq.completed&limit=5', {
      headers: { apikey: SERVICE, Authorization: 'Bearer ' + SERVICE },
    })
    const jobs = jobsRes.ok ? await jobsRes.json() : []
    console.log('B2 completed jobs=' + JSON.stringify(jobs.map((x) => x.tenant_id)))
    const crossed = jobs.find((x) => prof && x.tenant_id !== prof.tenant_id)
    const owned = jobs.find((x) => prof && x.tenant_id === prof.tenant_id)
    const target = crossed || owned
    if (target) {
      const vr = await postJson(BASE + '/functions/v1/video-gen', { apikey: ANON, Authorization: 'Bearer ' + jwt }, { job_id: target.id })
      console.log('B3 video-gen job tenant=' + target.tenant_id + ' caller tenant=' + prof.tenant_id + ' ->', vr.status, JSON.stringify(vr.json).slice(0, 220))
    } else {
      console.log('B3 no completed job to test')
    }
    const vr2 = await postJson(BASE + '/functions/v1/video-gen', { apikey: ANON, Authorization: 'Bearer ' + jwt }, { job_id: '00000000-0000-0000-0000-000000000000' })
    console.log('B4 bogus job ->', vr2.status, JSON.stringify(vr2.json).slice(0, 160))
  }

  console.log('=== C ai-proxy FB model ===')
  if (jwt) {
    const c = await postJson(BASE + '/functions/v1/ai-proxy', { apikey: ANON, Authorization: 'Bearer ' + jwt }, {
      task: 'content_automation',
      messages: [{ role: 'user', content: 'ตอบคำว่า pong คำเดียว' }],
      maxTokens: 50,
    }, 120000)
    const content = c.json && c.json.choices && c.json.choices[0] && c.json.choices[0].message && c.json.choices[0].message.content
    console.log('C1 content_automation ->', c.status, 'content_len=' + (typeof content === 'string' ? content.length : 'n/a'), 'head=' + (typeof content === 'string' ? content.slice(0, 80).replace(/\s+/g, ' ') : JSON.stringify(c.json).slice(0, 220)))
  } else {
    console.log('C SKIPPED (no jwt)')
  }
  console.log('PROBE_DONE')
})().catch((e) => { console.error('ERR', String(e)); process.exit(1) })
