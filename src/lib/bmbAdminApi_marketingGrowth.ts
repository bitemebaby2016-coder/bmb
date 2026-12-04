import { supabase } from './supabase'
import { getCallerTenantId } from './bmbAdminApi_media'
import { resolveActiveBrandId } from './tenantScopedReads'
import { videoModelCandidates, type UtmData } from './marketingGrowth'
import type { OverlaySpec, VideoPromoMode } from './videoPromo'

export interface UtmLinkRow {
  id: string
  tenant_id: string
  brand_id: string | null
  campaign_id: string | null
  utm_source: string
  utm_medium: string
  utm_campaign: string
  utm_content: string | null
  utm_term: string | null
  pixel_id: string | null
  capi_enabled: boolean
  created_at?: string
}

export interface MarketingEventRow {
  id: string
  tenant_id: string
  brand_id: string | null
  campaign_id: string | null
  event_name: string
  event_source: string
  utm: Partial<UtmData>
  pixel_id: string | null
  capi_status: 'pending' | 'sent' | 'skipped' | 'failed'
  capi_error: string | null
  metadata: Record<string, unknown>
  created_at?: string
}

export interface VideoJobRow {
  id: string
  tenant_id: string
  brand_id: string | null
  campaign_id: string | null
  prompt: string
  model: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  provider_job_id: string | null
  output_url: string | null
  error: string | null
  // WP4 (additive — nullable for legacy rows):
  mode?: VideoPromoMode | null
  reference_image_urls?: string[] | null
  background_video_url?: string | null
  overlay?: OverlaySpec | null
  created_at?: string
  updated_at?: string
}

export interface AdDraftRow {
  id: string
  tenant_id: string
  brand_id: string | null
  campaign_id: string
  account_id: string | null
  requested_budget: number
  status: 'pending_owner_approval' | 'approved' | 'rejected' | 'cancelled'
  owner_approval_id: string | null
  payload: Record<string, unknown>
  created_at?: string
  updated_at?: string
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

async function scope(): Promise<{ tenantId: string; brandId: string | null }> {
  const tenantId = await getCallerTenantId()
  if (!tenantId) throw new Error('ERR_TENANT_REQUIRED')
  return { tenantId, brandId: resolveActiveBrandId() }
}

export async function listUtmLinks(): Promise<UtmLinkRow[]> {
  const { data, error } = await supabase.from('marketing_utm_links').select('*').order('created_at', { ascending: false }).limit(100)
  if (error) throw new Error(error.message)
  return (data ?? []) as UtmLinkRow[]
}

export async function createUtmLink(input: {
  utm_source: string
  utm_medium: string
  utm_campaign: string
  utm_content?: string
  utm_term?: string
  campaign_id?: string | null
  pixel_id?: string | null
  capi_enabled?: boolean
}): Promise<UtmLinkRow> {
  const { tenantId, brandId } = await scope()
  if (!input.utm_source.trim() || !input.utm_medium.trim() || !input.utm_campaign.trim()) throw new Error('ERR_UTM_REQUIRED')
  const id = newId('utm')
  const row = {
    id,
    tenant_id: tenantId,
    brand_id: brandId,
    campaign_id: input.campaign_id ?? null,
    utm_source: input.utm_source.trim(),
    utm_medium: input.utm_medium.trim(),
    utm_campaign: input.utm_campaign.trim(),
    utm_content: input.utm_content?.trim() || null,
    utm_term: input.utm_term?.trim() || null,
    pixel_id: input.pixel_id?.trim() || null,
    capi_enabled: input.capi_enabled ?? false,
  }
  const { error } = await supabase.from('marketing_utm_links').insert(row)
  if (error) throw new Error(error.message)
  const { data, error: readErr } = await supabase.from('marketing_utm_links').select('*').eq('id', id).single()
  if (readErr) throw new Error(readErr.message)
  return data as UtmLinkRow
}

export async function listMarketingEvents(limit = 100): Promise<MarketingEventRow[]> {
  const { data, error } = await supabase.from('marketing_events').select('*').order('created_at', { ascending: false }).limit(limit)
  if (error) throw new Error(error.message)
  return (data ?? []) as MarketingEventRow[]
}

export async function listVideoJobs(): Promise<VideoJobRow[]> {
  const { data, error } = await supabase.from('marketing_video_jobs').select('*').order('created_at', { ascending: false }).limit(50)
  if (error) throw new Error(error.message)
  return (data ?? []) as VideoJobRow[]
}

export async function createVideoJob(input: {
  prompt: string
  campaign_id?: string | null
  // WP4 (optional — omitted = legacy prompt-only behavior):
  mode?: VideoPromoMode
  reference_image_urls?: string[]
  background_video_url?: string | null
  overlay?: OverlaySpec | null
}): Promise<VideoJobRow> {
  const { tenantId, brandId } = await scope()
  if (!input.prompt.trim()) throw new Error('ERR_PROMPT_REQUIRED')
  const id = newId('video')
  const model = videoModelCandidates()[0]
  const mode: VideoPromoMode = input.mode ?? 'model'
  const row: Record<string, unknown> = {
    id,
    tenant_id: tenantId,
    brand_id: brandId,
    campaign_id: input.campaign_id ?? null,
    prompt: input.prompt.trim(),
    model,
    status: 'pending',
    mode,
  }
  if (input.reference_image_urls && input.reference_image_urls.length > 0) {
    row.reference_image_urls = input.reference_image_urls
  }
  if (input.background_video_url) row.background_video_url = input.background_video_url
  if (input.overlay) row.overlay = input.overlay

  const { error } = await supabase.from('marketing_video_jobs').insert(row)
  if (error) throw new Error(error.message)

  // Mode "overlay" = local 9:16 composition with safe fallback (no model call).
  // The composed overlay spec + prompt are persisted; the client renders the preview.
  if (mode === 'overlay') {
    const { data, error: readErr } = await supabase.from('marketing_video_jobs').select('*').eq('id', id).single()
    if (readErr) throw new Error(readErr.message)
    return data as VideoJobRow
  }

  const { error: invokeErr } = await supabase.functions.invoke('video-gen', { body: { job_id: id } })
  if (invokeErr) {
    // Surface the function's real error body (e.g. 402 insufficient credits)
    // instead of the generic "non-2xx" message.
    let detail = invokeErr.message
    try {
      const ctx = (invokeErr as { context?: Response }).context
      if (ctx) {
        const b = await ctx.clone().json().catch(() => null) as { error?: string; detail?: string; attempts?: string[] } | null
        if (b) {
          detail = [b.error, b.detail, Array.isArray(b.attempts) ? b.attempts.join(' · ') : ''].filter(Boolean).join(' — ').slice(0, 300) || detail
        }
      }
    } catch { /* keep generic message */ }
    await supabase.from('marketing_video_jobs').update({ status: 'failed', error: detail, updated_at: new Date().toISOString() }).eq('id', id)
    throw new Error(detail)
  }
  const { data, error: readErr } = await supabase.from('marketing_video_jobs').select('*').eq('id', id).single()
  if (readErr) throw new Error(readErr.message)
  return data as VideoJobRow
}

export async function listAdDrafts(): Promise<AdDraftRow[]> {
  const { data, error } = await supabase.from('marketing_ad_drafts').select('*').order('created_at', { ascending: false }).limit(100)
  if (error) throw new Error(error.message)
  return (data ?? []) as AdDraftRow[]
}

export async function createAdDraft(input: {
  campaign_id: string
  account_id?: string | null
  requested_budget: number
  payload?: Record<string, unknown>
}): Promise<string> {
  const { data, error } = await supabase.functions.invoke('meta-ads-worker', {
    body: {
      campaign_id: input.campaign_id,
      account_id: input.account_id ?? null,
      requested_budget: input.requested_budget,
      payload: input.payload ?? {},
    },
  })
  if (error) throw new Error(error.message)
  if (!data?.ok) throw new Error(data?.error || 'ERR_AD_DRAFT_FAILED')
  return String(data.id)
}