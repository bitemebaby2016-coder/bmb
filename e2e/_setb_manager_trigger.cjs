'use strict'
// _setb_manager_trigger — Set B live test: fire automation-worker job
// marketing_manager ONCE through the canonical path:
// automation-worker (x-automation-token + weekly dedupe) -> invokeWorker
// -> marketing-manager-worker (tenant-scoped) -> RPC v2 -> pending drafts.
// Secrets are read from the Supabase secrets store (freshest) with fallback
// to supabase/secrets.local.env — values are never printed or saved.
// Evidence: _setb_trigger_result.json (response only, no secrets).
const fs = require('fs')
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const REF = 'ivkdfognyiwjcmrhcnwz'
const BASE = 'https://' + REF + '.supabase.co/functions/v1'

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
const localSecrets = parseEnv(path.join(ROOT, 'supabase', 'secrets.local.env'))
const dotenv = parseEnv(path.join(ROOT, '.env.local'))

async function fetchSecretsStoreToken() {
  const toks = [dotenv.SUPABASE_ACCESS_TOKEN, dotenv.bmb_PAT_SUPABASE_ACCESS_TOKEN].filter(Boolean)
  for (const tok of toks) {
    const r = await fetch('https://api.supabase.com/v1/projects/' + REF + '/secrets', {
      headers: { Authorization: 'Bearer ' + tok },
    }).catch(() => null)
    if (!r || !r.ok) continue
    const list = await r.json().catch(() => [])
    const hit = (list || []).find((s) => s.name === 'AUTOMATION_TOKEN')
    if (hit && hit.value) return hit.value
  }
  return ''
}

;(async () => {
  const out = { at: new Date().toISOString(), steps: [] }
  const storeToken = await fetchSecretsStoreToken()
  const TOKEN = storeToken || localSecrets.AUTOMATION_TOKEN || ''
  const SERVICE = localSecrets.SUPABASE_SERVICE_ROLE_KEY || process.env.E2E_SUPABASE_SECRET_KEY || ''
  console.log('TOKEN_SOURCE=' + (storeToken ? 'secrets-store(len=' + storeToken.length + ')' : (localSecrets.AUTOMATION_TOKEN ? 'local-file(len=' + localSecrets.AUTOMATION_TOKEN.length + ')' : 'MISSING')))
  console.log('SERVICE_SOURCE=' + (localSecrets.SUPABASE_SERVICE_ROLE_KEY ? 'local-file(len=' + localSecrets.SUPABASE_SERVICE_ROLE_KEY.length + ')' : (process.env.E2E_SUPABASE_SECRET_KEY ? 'env-e2e(len=' + process.env.E2E_SUPABASE_SECRET_KEY.length + ')' : 'MISSING')))
  if (!TOKEN || !SERVICE) { console.error('MISSING_CREDENTIALS'); process.exit(2) }

  // Try secrets-store token first, then local-file token (R74 precedent:
  // token was rotated before and stale copies may linger in one source).
  // A 401 happens at the auth gate before any execution is recorded, so a
  // retry with the next candidate cannot double-run.
  const tokenCandidates = [...new Set([storeToken, localSecrets.AUTOMATION_TOKEN].filter(Boolean))]
  let r = null
  for (const [idx, tok] of tokenCandidates.entries()) {
    r = await fetch(BASE + '/automation-worker', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SERVICE,
        Authorization: 'Bearer ' + SERVICE,
        'x-automation-token': tok,
      },
      body: JSON.stringify({ job: 'marketing_manager', eventId: 'manual-live-test-2026-12-12-setb' }),
      signal: AbortSignal.timeout(300000),
    }).catch((e) => { console.error('FETCH_ERROR', String(e)); process.exit(1) })
    console.log('ATTEMPT_' + (idx + 1) + ' HTTP=' + r.status)
    if (r.status !== 401) break
  }

  const text = await r.text()
  let j = null
  try { j = JSON.parse(text) } catch { /* keep raw */ }
  console.log('HTTP=' + r.status)
  console.log('BODY=' + text.slice(0, 2500))
  out.steps.push({ step: 'automation-worker:marketing_manager', http: r.status, json: j })
  fs.writeFileSync(path.join(__dirname, '_setb_trigger_result.json'), JSON.stringify(out, null, 2))

  const mm = j && j.results && j.results.marketing_manager
  const ok = r.status === 200 && mm && mm.ok === true
  console.log('TRIGGER_DONE ok=' + ok + ' created=' + (mm && Array.isArray(mm.created) ? mm.created.length : 'n/a') + ' tenants=' + (mm && Array.isArray(mm.tenants) ? JSON.stringify(mm.tenants) : 'n/a'))
  process.exit(ok ? 0 : 1)
})().catch((e) => { console.error('ERR', e); process.exit(1) })
