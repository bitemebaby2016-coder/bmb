import { supabase } from './supabase'
import { getCallerTenantId } from './bmbAdminApi_media'
import { resolveActiveBrandId } from './tenantScopedReads'

export interface ContentPillarRow {
  id: string
  tenant_id: string
  brand_id: string | null
  key: string
  name_th: string
  target_pct: number
  is_active: boolean
  sort_order: number
  created_at?: string
  updated_at?: string
}

export interface CampaignRow {
  id: string
  tenant_id: string
  brand_id: string | null
  name: string
  objective: string
  status: 'draft' | 'planned' | 'active' | 'paused' | 'completed' | 'cancelled'
  start_date: string | null
  end_date: string | null
  budget_cap: number | null
  owner_approval_id: string | null
  created_at?: string
  updated_at?: string
}

export interface CampaignPillarRow {
  campaign_id: string
  pillar_id: string
  target_pct: number
}

export interface MediaAiMetadataRow {
  id: string
  content_pillar_id?: string | null
  asset_type?: string | null
  rights_status?: string | null
  usage_status?: string | null
  related_product_ids?: string[]
  tags?: string[]
}

export interface ContentPillarInput {
  key: string
  name_th: string
  target_pct: number
  is_active?: boolean
  sort_order?: number
  brand_id?: string | null
}

export interface CampaignInput {
  name: string
  objective?: string
  status?: CampaignRow['status']
  start_date?: string | null
  end_date?: string | null
  budget_cap?: number | null
  owner_approval_id?: string | null
  brand_id?: string | null
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

async function scope(): Promise<{ tenantId: string; brandId: string | null }> {
  const tenantId = await getCallerTenantId()
  if (!tenantId) throw new Error('ERR_TENANT_REQUIRED')
  return { tenantId, brandId: resolveActiveBrandId() }
}

async function assertPillarTotal(
  tenantId: string,
  brandId: string | null,
  excludeId?: string,
): Promise<void> {
  let query = supabase
    .from('marketing_content_pillars')
    .select('target_pct')
    .eq('tenant_id', tenantId)
    .eq('is_active', true)
  query = brandId ? query.eq('brand_id', brandId) : query.is('brand_id', null)
  if (excludeId) query = query.neq('id', excludeId)
  const { data, error } = await query
  if (error) throw new Error(error.message)
  const total = (data ?? []).reduce((sum, row) => sum + Number((row as { target_pct?: number }).target_pct ?? 0), 0)
  if (Math.abs(total - 100) > 0.01) {
    throw new Error(`ERR_PILLAR_TOTAL_MUST_BE_100 (ปัจจุบัน ${total.toFixed(2)}%)`)
  }
}

export async function listContentPillars(includeInactive = false): Promise<ContentPillarRow[]> {
  const { tenantId } = await scope()
  let query = supabase
    .from('marketing_content_pillars')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })
  if (!includeInactive) query = query.eq('is_active', true)
  const { data, error } = await query
  if (error) throw new Error(error.message)
  return (data ?? []) as ContentPillarRow[]
}

export async function createContentPillar(input: ContentPillarInput): Promise<ContentPillarRow> {
  const { tenantId, brandId } = await scope()
  const effectiveBrandId = input.brand_id === undefined ? brandId : input.brand_id
  const id = newId('pillar')
  const row = {
    id,
    tenant_id: tenantId,
    brand_id: effectiveBrandId,
    key: input.key.trim(),
    name_th: input.name_th.trim(),
    target_pct: Number(input.target_pct),
    is_active: input.is_active ?? true,
    sort_order: Number(input.sort_order ?? 99),
  }
  if (!row.key || !row.name_th) throw new Error('ERR_MISSING_PILLAR_FIELD')
  if (row.target_pct < 0 || row.target_pct > 100) throw new Error('ERR_INVALID_PILLAR_PCT')
  const { error: insErr } = await supabase.from('marketing_content_pillars').insert(row)
  if (insErr) throw new Error(insErr.message)
  if (row.is_active) await assertPillarTotal(tenantId, effectiveBrandId, id)
  const { data, error } = await supabase.from('marketing_content_pillars').select('*').eq('id', id).single()
  if (error) throw new Error(error.message)
  return data as ContentPillarRow
}

export async function updateContentPillar(
  id: string,
  patch: Partial<ContentPillarInput>,
): Promise<ContentPillarRow> {
  const { tenantId } = await scope()
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (patch.key !== undefined) updates.key = patch.key.trim()
  if (patch.name_th !== undefined) updates.name_th = patch.name_th.trim()
  if (patch.target_pct !== undefined) updates.target_pct = Number(patch.target_pct)
  if (patch.is_active !== undefined) updates.is_active = patch.is_active
  if (patch.sort_order !== undefined) updates.sort_order = Number(patch.sort_order)
  if (patch.brand_id !== undefined) updates.brand_id = patch.brand_id
  const { error } = await supabase.from('marketing_content_pillars').update(updates).eq('id', id).eq('tenant_id', tenantId)
  if (error) throw new Error(error.message)
  const { data: current, error: readErr } = await supabase
    .from('marketing_content_pillars')
    .select('brand_id,is_active')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .single()
  if (readErr) throw new Error(readErr.message)
  const row = current as { brand_id: string | null; is_active: boolean }
  if (row.is_active) await assertPillarTotal(tenantId, row.brand_id, id)
  const { data, error: finalErr } = await supabase.from('marketing_content_pillars').select('*').eq('id', id).single()
  if (finalErr) throw new Error(finalErr.message)
  return data as ContentPillarRow
}

export async function setContentPillarActive(id: string, isActive: boolean): Promise<ContentPillarRow> {
  return updateContentPillar(id, { is_active: isActive })
}

export async function listCampaigns(): Promise<CampaignRow[]> {
  const { data, error } = await supabase
    .from('marketing_campaigns')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as CampaignRow[]
}

export async function createCampaign(input: CampaignInput): Promise<CampaignRow> {
  const { tenantId, brandId } = await scope()
  const id = newId('campaign')
  const row = {
    id,
    tenant_id: tenantId,
    brand_id: input.brand_id === undefined ? brandId : input.brand_id,
    name: input.name.trim(),
    objective: input.objective ?? 'awareness',
    status: input.status ?? 'draft',
    start_date: input.start_date ?? null,
    end_date: input.end_date ?? null,
    budget_cap: input.budget_cap ?? null,
    owner_approval_id: input.owner_approval_id ?? null,
  }
  if (!row.name) throw new Error('ERR_MISSING_CAMPAIGN_NAME')
  const { error } = await supabase.from('marketing_campaigns').insert(row)
  if (error) throw new Error(error.message)
  const { data, error: readErr } = await supabase.from('marketing_campaigns').select('*').eq('id', id).single()
  if (readErr) throw new Error(readErr.message)
  return data as CampaignRow
}

export async function updateCampaign(
  id: string,
  patch: Partial<CampaignInput>,
): Promise<CampaignRow> {
  const { tenantId } = await scope()
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (patch.name !== undefined) updates.name = patch.name.trim()
  if (patch.objective !== undefined) updates.objective = patch.objective
  if (patch.status !== undefined) updates.status = patch.status
  if (patch.start_date !== undefined) updates.start_date = patch.start_date
  if (patch.end_date !== undefined) updates.end_date = patch.end_date
  if (patch.budget_cap !== undefined) updates.budget_cap = patch.budget_cap
  if (patch.owner_approval_id !== undefined) updates.owner_approval_id = patch.owner_approval_id
  if (patch.brand_id !== undefined) updates.brand_id = patch.brand_id
  const { error } = await supabase.from('marketing_campaigns').update(updates).eq('id', id).eq('tenant_id', tenantId)
  if (error) throw new Error(error.message)
  const { data, error: readErr } = await supabase.from('marketing_campaigns').select('*').eq('id', id).single()
  if (readErr) throw new Error(readErr.message)
  return data as CampaignRow
}

export async function listCampaignPillars(campaignId: string): Promise<CampaignPillarRow[]> {
  const { data, error } = await supabase
    .from('marketing_campaign_pillars')
    .select('*')
    .eq('campaign_id', campaignId)
  if (error) throw new Error(error.message)
  return (data ?? []) as CampaignPillarRow[]
}

export async function setCampaignPillars(
  campaignId: string,
  pillars: Array<{ pillar_id: string; target_pct: number }>,
): Promise<void> {
  const { tenantId } = await scope()
  const { data: campaign, error: campErr } = await supabase
    .from('marketing_campaigns')
    .select('id')
    .eq('id', campaignId)
    .eq('tenant_id', tenantId)
    .maybeSingle()
  if (campErr) throw new Error(campErr.message)
  if (!campaign) throw new Error('ERR_CAMPAIGN_NOT_FOUND')
  const { error: delErr } = await supabase.from('marketing_campaign_pillars').delete().eq('campaign_id', campaignId)
  if (delErr) throw new Error(delErr.message)
  if (pillars.length === 0) return
  const rows = pillars.map((p) => ({
    campaign_id: campaignId,
    pillar_id: p.pillar_id,
    target_pct: Number(p.target_pct),
  }))
  const { error: insErr } = await supabase.from('marketing_campaign_pillars').insert(rows)
  if (insErr) throw new Error(insErr.message)
}

export async function updateMediaAiMetadata(
  id: string,
  patch: Partial<MediaAiMetadataRow>,
): Promise<MediaAiMetadataRow> {
  const { tenantId } = await scope()
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (patch.content_pillar_id !== undefined) updates.content_pillar_id = patch.content_pillar_id
  if (patch.asset_type !== undefined) updates.asset_type = patch.asset_type
  if (patch.rights_status !== undefined) updates.rights_status = patch.rights_status
  if (patch.usage_status !== undefined) updates.usage_status = patch.usage_status
  if (patch.related_product_ids !== undefined) updates.related_product_ids = patch.related_product_ids
  if (patch.tags !== undefined) updates.tags = patch.tags
  const { error } = await supabase.from('media_assets').update(updates).eq('id', id).eq('tenant_id', tenantId)
  if (error) throw new Error(error.message)
  const { data, error: readErr } = await supabase
    .from('media_assets')
    .select('id,content_pillar_id,asset_type,rights_status,usage_status,related_product_ids,tags')
    .eq('id', id)
    .single()
  if (readErr) throw new Error(readErr.message)
  return data as MediaAiMetadataRow
}