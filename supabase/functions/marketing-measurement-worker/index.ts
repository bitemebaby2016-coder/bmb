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
  const admin = createClient(SB_URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } })
  const id = `event-${crypto.randomUUID()}`
  const { error } = await admin.from('marketing_events').insert({
    id,
    tenant_id: tenantId,
    brand_id: body.brand_id || null,
    campaign_id: body.campaign_id || null,
    event_name: eventName,
    event_source: String(body.event_source || 'first_party'),
    utm: body.utm || {},
    pixel_id: body.pixel_id || null,
    metadata: body.metadata || {},
    capi_status: body.pixel_id ? 'pending' : 'skipped',
  })
  if (error) return json({ error: 'db_insert_failed' }, 500)
  return json({ ok: true, id })
})