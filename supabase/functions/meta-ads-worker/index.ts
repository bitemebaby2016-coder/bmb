// BMB Edge Function: meta-ads-worker (WP5)
// Internal draft-only worker. Never calls Meta and never spends.
import { createClient } from 'jsr:@supabase/supabase-js@2'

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
  const token = Deno.env.get('AUTOMATION_TOKEN') || ''
  if (!token || req.headers.get('x-automation-token') !== token) return json({ error: 'unauthorized' }, 401)
  const url = Deno.env.get('SUPABASE_URL') || ''
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  if (!url || !service) return json({ error: 'supabase_not_configured' }, 503)
  const body = await req.json().catch(() => ({})) as Record<string, unknown>
  const campaignId = String(body.campaign_id || '').trim()
  const budget = Number(body.requested_budget)
  if (!campaignId || !Number.isFinite(budget)) return json({ error: 'ERR_AD_DRAFT_INPUT' }, 400)
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await admin.rpc('marketing_create_ad_draft', {
    p_campaign_id: campaignId,
    p_account_id: body.account_id || null,
    p_requested_budget: budget,
    p_payload: body.payload || {},
  })
  if (error) return json({ error: error.message }, 400)
  return json({ ok: true, id: data, external_publish: false })
})