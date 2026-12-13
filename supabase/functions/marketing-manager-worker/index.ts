// ============================================
// BMB Edge Function: marketing-manager-worker
// AI Marketing Manager orchestration (WP2)
// - Reads real business data (products/promotions/pillars/campaigns/media)
// - Generates a weekly plan via OpenRouter
// - Fact-checks every item before creating a pending draft
// - Never publishes and never spends money
// Auth: x-automation-token (same worker layer as automation-worker)
// Set B (P0-4): every tenant-bearing read is scoped per tenant — pillars
// define the tenant universe and the plan/fact-check/RPC run inside one
// tenant at a time, so another tenant's data never enters the AI context.
// promotions has no tenant_id column (verified on production) and
// marketing_posts/content_approvals are the shared admin queue, so those
// two reads stay global by necessity (recorded, not hidden).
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

  // Tenant universe: distinct tenant_id of active pillars (pillars always
  // carry tenant_id since the multi-tenant schema; a tenant without active
  // pillars cannot receive drafts, so it is correctly out of scope).
  const pillarsRes = await admin
    .from('marketing_content_pillars')
    .select('id,key,name_th,target_pct,is_active,tenant_id,brand_id')
    .eq('is_active', true)
    .order('sort_order')
    .limit(30)
  if (pillarsRes.error) {
    console.error('marketing-manager pillars read failed:', pillarsRes.error.message)
    return json({ error: 'db_read_failed' }, 500)
  }
  const allPillars = (pillarsRes.data ?? []) as Array<{ id: string; key: string; is_active?: boolean; tenant_id?: string; brand_id?: string | null }>
  const tenantIds = [...new Set(allPillars.flatMap((p) => (p.tenant_id ? [p.tenant_id] : [])))]

  // Shared admin-queue context (no tenant column on either table — global by design).
  const [postsRes, approvalsRes] = await Promise.all([
    admin.from('marketing_posts').select('id,approval_id,status,scheduled_for').limit(120),
    admin.from('content_approvals').select('id,status,content_type,title,created_at').eq('content_type', 'post').in('status', ['pending']).limit(120),
  ])
  const sharedError = [postsRes, approvalsRes].find((r) => r.error)?.error
  if (sharedError) {
    console.error('marketing-manager read failed:', sharedError.message)
    return json({ error: 'db_read_failed' }, 500)
  }

  const created: string[] = []
  const skipped: Array<{ title: string; reasons: string[] }> = []
  const blockedAll: Array<{ reasons: string[]; title: string }> = []
  const gapsAll: unknown[] = []
  const summaries: string[] = []
  const tenantResults: Array<{ tenant_id: string; created: number; skipped: number; blocked: number }> = []
  let weekStart: string | null = null

  for (const tenantId of tenantIds) {
    const pillars = allPillars.filter((p) => p.tenant_id === tenantId)
    const [productsRes, promotionsRes, campaignsRes, mediaRes] = await Promise.all([
      admin.from('products').select('id,name,price,is_available,is_preorder,tenant_id').eq('is_available', true).eq('tenant_id', tenantId).limit(60),
      admin.from('promotions').select('id,name,code,start_date,end_date,is_active').eq('is_active', true).limit(30),
      admin.from('marketing_campaigns').select('id,name,objective,status,start_date,end_date,tenant_id,brand_id').in('status', ['draft', 'planned', 'active']).eq('tenant_id', tenantId).limit(30),
      admin.from('media_assets').select('id,url,kind,content_pillar_id,asset_type,rights_status,usage_status,is_active,tenant_id,brand_id').eq('is_active', true).eq('tenant_id', tenantId).limit(80),
    ])
    const loopError = [productsRes, promotionsRes, campaignsRes, mediaRes].find((r) => r.error)?.error
    if (loopError) {
      console.error('marketing-manager tenant read failed:', tenantId, loopError.message)
      return json({ error: 'db_read_failed' }, 500)
    }

    const products = (productsRes.data ?? []) as FactProduct[]
    const promotions = (promotionsRes.data ?? []) as FactPromotion[]
    const assets = (mediaRes.data ?? []) as FactMediaAsset[]
    const context = {
      tenant_id: tenantId,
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
          // Live proof 2026-12-12: reasoning consumed the whole token budget
          // (finish=length, empty content). Ask the provider for low reasoning
          // effort; providers that ignore the knob still get the raised cap.
          reasoning: { effort: 'low' },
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
    if (!upstream.ok || !text) {
      // Diagnostics (bounded, no prompt/key data): distinguishes provider
      // errors, length-truncated reasoning (finish=length), and empty choices.
      console.error(
        'marketing-manager ai_failed:',
        upstream.status,
        'finish=', data?.choices?.[0]?.finish_reason,
        'upstream_error=', typeof data?.error?.message === 'string' ? data.error.message.slice(0, 200) : null,
      )
      return json({
        error: 'ai_failed',
        status: upstream.status,
        finish_reason: data?.choices?.[0]?.finish_reason ?? null,
        upstream_error: typeof data?.error?.message === 'string' ? data.error.message.slice(0, 300) : null,
        choices: Array.isArray(data?.choices) ? data.choices.length : null,
        usage: data?.usage ?? null,
      }, 502)
    }

    let plan: ManagerPlan
    try {
      plan = extractJson(text)
    } catch {
      console.error(
        'marketing-manager ai_invalid_json: finish=', data?.choices?.[0]?.finish_reason,
        'content_len=', text.length,
        'head=', text.slice(0, 120),
      )
      return json({
        error: 'ai_invalid_json',
        finish_reason: data?.choices?.[0]?.finish_reason ?? null,
        content_len: text.length,
        content_head: text.slice(0, 200),
        usage: data?.usage ?? null,
      }, 502)
    }

    const checked = factCheckManagerPlan(plan, products, pillars, assets, promotions)
    const tenantCreated: string[] = []
    const skippedBefore = skipped.length
    for (const item of checked.valid) {
      const { data: postId, error } = await admin.rpc('marketing_create_system_draft_v2', {
        p_tenant_id: tenantId,
        p_pillar_key: item.pillar_key ?? '',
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
      if (typeof postId === 'string') tenantCreated.push(postId)
    }
    created.push(...tenantCreated)
    blockedAll.push(...checked.blocked.map((b) => ({ reasons: b.reasons, title: b.item?.title ?? '' })))
    if (Array.isArray(plan.gaps)) gapsAll.push(...plan.gaps)
    if (plan.summary) summaries.push(`[${tenantId}] ${plan.summary}`)
    if (!weekStart && plan.week_start) weekStart = plan.week_start
    tenantResults.push({
      tenant_id: tenantId,
      created: tenantCreated.length,
      skipped: skipped.length - skippedBefore,
      blocked: checked.blocked.length,
    })
  }

  return json({
    ok: true,
    model,
    week_start: weekStart,
    summary: summaries.join('\n'),
    created,
    skipped,
    blocked: blockedAll,
    gaps: gapsAll,
    tenants: tenantResults,
  })
})
