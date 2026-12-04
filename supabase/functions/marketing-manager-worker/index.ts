// ============================================
// BMB Edge Function: marketing-manager-worker
// AI Marketing Manager orchestration (WP2)
// - Reads real business data (products/promotions/pillars/campaigns/media)
// - Generates a weekly plan via OpenRouter
// - Fact-checks every item before creating a pending draft
// - Never publishes and never spends money
// Auth: x-automation-token (same worker layer as automation-worker)
// ============================================

import { createClient } from 'jsr:@supabase/supabase-js@2'
import { resolveTaskPolicy } from '../_shared/aiPolicy.ts'
import { buildMarketingManagerUserPrompt, MARKETING_MANAGER_PROMPT } from '../_shared/marketingManagerPrompt.ts'
import { fetchWithTimeout, TimeoutError } from '../_shared/aiTimeout.ts'
import { factCheckManagerPlan, type FactMediaAsset, type FactProduct, type FactPromotion, type ManagerPlan } from '../_shared/marketingFactCheck.ts'

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-automation-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

function openRouterKey(): string {
  return Deno.env.get('BMB_openrouter_api_key') || Deno.env.get('BMB_OPENROUTER_API_KEY') || Deno.env.get('OPENROUTER_API_KEY') || ''
}

function extractJson(text: string): ManagerPlan {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  return JSON.parse(cleaned) as ManagerPlan
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)

  const token = Deno.env.get('AUTOMATION_TOKEN') || ''
  if (!token || req.headers.get('x-automation-token') !== token) return json({ error: 'unauthorized' }, 401)

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || ''
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  if (!supabaseUrl || !serviceKey) return json({ error: 'supabase_not_configured' }, 503)
  const apiKey = openRouterKey()
  if (!apiKey) return json({ error: 'openrouter_not_configured' }, 503)

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const policy = resolveTaskPolicy('marketing_manager_plan', 'worker')
  if (!policy.ok) return json({ error: policy.reason }, 400)
  const model = policy.policy.primary

  const [productsRes, promotionsRes, pillarsRes, campaignsRes, mediaRes, postsRes, approvalsRes] = await Promise.all([
    admin.from('products').select('id,name,price,is_available,is_preorder,tenant_id').eq('is_available', true).limit(60),
    admin.from('promotions').select('id,name,code,start_date,end_date,is_active').eq('is_active', true).limit(30),
    admin.from('marketing_content_pillars').select('id,key,name_th,target_pct,is_active,tenant_id,brand_id').eq('is_active', true).order('sort_order').limit(30),
    admin.from('marketing_campaigns').select('id,name,objective,status,start_date,end_date,tenant_id,brand_id').in('status', ['draft', 'planned', 'active']).limit(30),
    admin.from('media_assets').select('id,url,kind,content_pillar_id,asset_type,rights_status,usage_status,is_active,tenant_id,brand_id').eq('is_active', true).limit(80),
    admin.from('marketing_posts').select('id,approval_id,status,scheduled_for').limit(120),
    admin.from('content_approvals').select('id,status,content_type,title,created_at').eq('content_type', 'post').in('status', ['pending']).limit(120),
  ])

  const firstError = [productsRes, promotionsRes, pillarsRes, campaignsRes, mediaRes, postsRes, approvalsRes].find((r) => r.error)?.error
  if (firstError) {
    console.error('marketing-manager read failed:', firstError.message)
    return json({ error: 'db_read_failed' }, 500)
  }

  const products = (productsRes.data ?? []) as FactProduct[]
  const promotions = (promotionsRes.data ?? []) as FactPromotion[]
  const pillars = (pillarsRes.data ?? []) as Array<{ id: string; key: string; is_active?: boolean; tenant_id?: string; brand_id?: string | null }>
  const assets = (mediaRes.data ?? []) as FactMediaAsset[]
  const pillarTenants = new Map<string, string[]>()
  for (const pillar of pillars) {
    if (!pillar.tenant_id) continue
    const tenants = pillarTenants.get(pillar.key) ?? []
    if (!tenants.includes(pillar.tenant_id)) tenants.push(pillar.tenant_id)
    pillarTenants.set(pillar.key, tenants)
  }
  const context = {
    products,
    promotions,
    pillars,
    campaigns: campaignsRes.data ?? [],
    media: assets,
    existing_posts: postsRes.data ?? [],
    pending_approvals: approvalsRes.data ?? [],
    generated_at: new Date().toISOString(),
  }

  let upstream: Response
  try {
    upstream = await fetchWithTimeout(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://biteme-baby.com',
        'X-Title': 'Bite Me Baby App',
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: MARKETING_MANAGER_PROMPT },
          { role: 'user', content: buildMarketingManagerUserPrompt(context) },
        ],
        max_tokens: policy.policy.maxTokens,
        temperature: 0.4,
        response_format: { type: 'json_object' },
      }),
    }, policy.policy.timeoutMs)
  } catch (e) {
    if (e instanceof TimeoutError) return json({ error: 'ai_timeout' }, 504)
    console.error('marketing-manager upstream exception:', String(e).slice(0, 200))
    return json({ error: 'ai_failed' }, 502)
  }

  const data = await upstream.json().catch(() => ({}))
  const text: string | undefined = data?.choices?.[0]?.message?.content
  if (!upstream.ok || !text) return json({ error: 'ai_failed', status: upstream.status }, 502)

  let plan: ManagerPlan
  try {
    plan = extractJson(text)
  } catch {
    return json({ error: 'ai_invalid_json' }, 502)
  }

  const checked = factCheckManagerPlan(plan, products, pillars, assets, promotions)
  const created: string[] = []
  const skipped: Array<{ title: string; reasons: string[] }> = []
  for (const item of checked.valid) {
    const pillarKey = item.pillar_key ?? ''
    const tenantIds = pillarTenants.get(pillarKey) ?? []
    if (tenantIds.length !== 1) {
      skipped.push({ title: item.title ?? '', reasons: ['tenant_context_ambiguous'] })
      continue
    }
    const { data: postId, error } = await admin.rpc('marketing_create_system_draft_v2', {
      p_tenant_id: tenantIds[0],
      p_pillar_key: pillarKey,
      p_title: item.title ?? '',
      p_body: item.body ?? '',
      p_image_url: item.image_url ?? '',
      p_asset_id: item.asset_id ?? null,
      p_campaign_id: item.campaign_id ?? null,
      p_menu_item_id: item.menu_item_id ?? null,
      p_hashtags: Array.isArray(item.hashtags) ? item.hashtags : [],
      p_platform: item.platform ?? 'facebook',
      p_scheduled_at: item.scheduled_at ?? null,
    })
    if (error) {
      console.error('marketing_create_system_draft_v2 failed:', error.message)
      skipped.push({ title: item.title ?? '', reasons: [error.message.slice(0, 200)] })
      continue
    }
    if (typeof postId === 'string') created.push(postId)
  }

  return json({
    ok: true,
    model,
    week_start: plan.week_start ?? null,
    summary: plan.summary ?? '',
    created,
    skipped,
    blocked: checked.blocked.map((b) => ({ reasons: b.reasons, title: b.item?.title ?? '' })),
    gaps: Array.isArray(plan.gaps) ? plan.gaps : [],
  })
})