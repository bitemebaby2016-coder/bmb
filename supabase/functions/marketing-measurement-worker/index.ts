// BMB Edge Function: marketing-measurement-worker (WP3)
// action=collect: public first-party event collector (verify_jwt=false, validated input)
// action=flush: internal CAPI flush (x-automation-token); no token = skipped
import { createClient } from 'jsr:@supabase/supabase-js@2'

const SB_URL = Deno.env.get('SUPABASE_URL') || ''
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
const CAPI_TOKEN = Deno.env.get('META_CAPI_TOKEN') || ''
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-automation-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)
  const body = await req.json().catch(() => ({})) as Record<string, unknown>
  const action = String(body.action || 'collect')

  if (action === 'flush') {
    const token = Deno.env.get('AUTOMATION_TOKEN') || ''
    if (!token || req.headers.get('x-automation-token') !== token) return json({ error: 'unauthorized' }, 401)
    if (!SB_URL || !SERVICE) return json({ error: 'supabase_not_configured' }, 503)
    const admin = createClient(SB_URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: rows, error } = await admin.from('marketing_events').select('id,event_name,pixel_id,metadata,created_at').eq('capi_status', 'pending').limit(20)
    if (error) return json({ error: 'db_read_failed' }, 500)
    const results: Array<Record<string, unknown>> = []
    for (const row of rows ?? []) {
      if (!CAPI_TOKEN || !row.pixel_id) {
        await admin.from('marketing_events').update({ capi_status: 'skipped', capi_error: 'not_configured' }).eq('id', row.id)
        results.push({ id: row.id, status: 'skipped' })
        continue
      }
      try {
        const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(row.pixel_id)}/events`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: [{ event_name: row.event_name, event_time: Math.floor(new Date(row.created_at).getTime() / 1000), action_source: 'website', custom_data: row.metadata || {} }] , access_token: CAPI_TOKEN }),
        })
        if (!res.ok) throw new Error(`graph_${res.status}`)
        await admin.from('marketing_events').update({ capi_status: 'sent', capi_error: null }).eq('id', row.id)
        results.push({ id: row.id, status: 'sent' })
      } catch (e) {
        await admin.from('marketing_events').update({ capi_status: 'failed', capi_error: String(e).slice(0, 200) }).eq('id', row.id)
        results.push({ id: row.id, status: 'failed' })
      }
    }
    return json({ ok: true, processed: results.length, results })
  }

  if (!SB_URL || !SERVICE) return json({ error: 'supabase_not_configured' }, 503)
  const tenantId = String(body.tenant_id || '').trim()
  const eventName = String(body.event_name || '').trim()
  if (!tenantId || !eventName) return json({ error: 'ERR_EVENT_REQUIRED' }, 400)

  // P0-4 (follow-up closure 2026-12-13): this collector is anonymous
  // (verify_jwt=false), so body tenant is NOT trusted blindly — every field
  // is validated against canonical data before insert:
  //   - tenant must exist and be active
  //   - brand / campaign (when sent) must belong to that tenant
  //   - event_name allowlisted to what the storefront actually emits
  //   - utm/metadata size-capped; event_source allowlisted
  //   - body pixel_id DROPPED (no per-tenant pixel config exists to validate
  //     it against; honoring it let anyone aim CAPI sends at any pixel)
  // Residual (documented): guessing a real tenant id with a valid
  // landing_view is indistinguishable from a real visit on an anonymous
  // endpoint — impact bounded to that tenant's landing metrics.
  const ALLOWED_EVENTS = new Set(['landing_view'])
  if (!ALLOWED_EVENTS.has(eventName)) return json({ error: 'ERR_EVENT_NOT_ALLOWED' }, 400)
  const utm = (body.utm && typeof body.utm === 'object') ? body.utm : {}
  const metadata = (body.metadata && typeof body.metadata === 'object') ? body.metadata : {}
  if (JSON.stringify(utm).length > 8192 || JSON.stringify(metadata).length > 8192) {
    return json({ error: 'ERR_EVENT_TOO_LARGE' }, 400)
  }
  const eventSourceRaw = String(body.event_source || '')
  const eventSource = (eventSourceRaw === 'first_party' || eventSourceRaw === 'utm') ? eventSourceRaw : 'first_party'
  const brandId = body.brand_id ? String(body.brand_id) : null
  const campaignId = body.campaign_id ? String(body.campaign_id) : null

  const admin = createClient(SB_URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: tenant } = await admin.from('tenants').select('id,status').eq('id', tenantId).maybeSingle()
  if (!tenant || tenant.status !== 'active') return json({ error: 'ERR_TENANT_NOT_FOUND' }, 400)
  if (brandId) {
    const { data: brand } = await admin.from('brands').select('id,tenant_id').eq('id', brandId).maybeSingle()
    if (!brand || brand.tenant_id !== tenantId) return json({ error: 'ERR_BRAND_TENANT_MISMATCH' }, 400)
  }
  if (campaignId) {
    const { data: camp } = await admin.from('marketing_campaigns').select('id,tenant_id').eq('id', campaignId).maybeSingle()
    if (!camp || camp.tenant_id !== tenantId) return json({ error: 'ERR_CAMPAIGN_TENANT_MISMATCH' }, 400)
  }

  const id = `event-${crypto.randomUUID()}`
  const { error } = await admin.from('marketing_events').insert({
    id,
    tenant_id: tenantId,
    brand_id: brandId,
    campaign_id: campaignId,
    event_name: eventName,
    event_source: eventSource,
    utm,
    pixel_id: null,
    metadata,
    capi_status: 'skipped',
  })
  if (error) return json({ error: 'db_insert_failed' }, 500)
  return json({ ok: true, id })
})