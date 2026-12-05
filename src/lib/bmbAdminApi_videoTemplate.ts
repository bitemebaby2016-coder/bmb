import { supabase } from './supabase'
import { getCallerTenantId } from './bmbAdminApi_media'
import { resolveActiveBrandId } from './tenantScopedReads'
import {
  buildStoryboardJson, normalizeScenes,
  type ComposeIngredients, type ComposeStatus, type StoryboardScene,
  type TemplateStatus, type VideoComposeDraft, type VideoTemplate,
} from './videoStoryboard'

export interface ComposeJobRow {
  id: string
  tenant_id: string
  brand_id: string | null
  template_id: string
  status: ComposeStatus
  input_assets: Record<string, unknown>
  output_url: string | null
  error: string | null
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

export async function listVideoTemplates(): Promise<VideoTemplate[]> {
  const { data, error } = await supabase
    .from('video_templates')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) throw new Error(error.message)
  return (data ?? []) as VideoTemplate[]
}

export async function createVideoTemplate(input: {
  name: string
  source_video_url?: string | null
  background_url?: string | null
  background_type?: 'video' | 'image'
  duration?: number | null
  scenes?: StoryboardScene[]
  status?: TemplateStatus
}): Promise<VideoTemplate> {
  const { tenantId, brandId } = await scope()
  if (!input.name.trim()) throw new Error('ERR_TEMPLATE_NAME_REQUIRED')
  const id = newId('tmpl')
  const scenes = normalizeScenes(input.scenes)
  const row: Record<string, unknown> = {
    id,
    tenant_id: tenantId,
    brand_id: brandId,
    name: input.name.trim(),
    source_video_url: input.source_video_url ?? null,
    background_url: input.background_url ?? null,
    background_type: input.background_type ?? 'video',
    duration: input.duration ?? null,
    aspect: '9:16',
    storyboard: buildStoryboardJson(scenes),
    status: input.status ?? 'draft',
  }
  const { error } = await supabase.from('video_templates').insert(row)
  if (error) throw new Error(error.message)
  const { data, error: readErr } = await supabase.from('video_templates').select('*').eq('id', id).single()
  if (readErr) throw new Error(readErr.message)
  return data as VideoTemplate
}

export async function updateVideoTemplate(
  id: string,
  patch: {
    name?: string
    source_video_url?: string | null
    background_url?: string | null
    background_type?: 'video' | 'image'
    duration?: number | null
    scenes?: StoryboardScene[]
    composeDraft?: VideoComposeDraft | null
    status?: TemplateStatus
  },
): Promise<VideoTemplate> {
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (patch.name !== undefined) update.name = patch.name.trim()
  if (patch.source_video_url !== undefined) update.source_video_url = patch.source_video_url
  if (patch.background_url !== undefined) update.background_url = patch.background_url
  if (patch.background_type !== undefined) update.background_type = patch.background_type
  if (patch.duration !== undefined) update.duration = patch.duration
  if (patch.status !== undefined) update.status = patch.status
  if (patch.scenes !== undefined || patch.composeDraft !== undefined) {
    // Merge into the existing storyboard JSON so sibling keys (scenes / compose_draft) survive.
    const { data: existingRow } = await supabase.from('video_templates').select('storyboard').eq('id', id).maybeSingle()
    const prev = (existingRow?.storyboard ?? {}) as Record<string, unknown>
    const next: Record<string, unknown> = { ...prev }
    if (patch.scenes !== undefined) Object.assign(next, buildStoryboardJson(normalizeScenes(patch.scenes)))
    if (patch.composeDraft !== undefined) {
      if (patch.composeDraft === null) delete next.compose_draft
      else next.compose_draft = patch.composeDraft
    }
    update.storyboard = next
  }

  const { error } = await supabase.from('video_templates').update(update).eq('id', id)
  if (error) throw new Error(error.message)

  // Keep relational scenes in sync with the storyboard JSON.
  if (patch.scenes !== undefined) {
    const scenes = normalizeScenes(patch.scenes)
    const { error: delErr } = await supabase.from('video_storyboard_scenes').delete().eq('template_id', id)
    if (delErr) throw new Error(delErr.message)
    if (scenes.length > 0) {
      const rows = scenes.map((s) => ({
        id: s.id ?? newId('scene'),
        template_id: id,
        scene_index: s.sceneIndex,
        start_time: s.startTime,
        end_time: s.endTime,
        text_zone: s.textZone ?? {},
        image_slot_type: s.imageSlotType ?? null,
        audio_config: s.audioConfig ?? {},
      }))
      const { error: insErr } = await supabase.from('video_storyboard_scenes').insert(rows)
      if (insErr) throw new Error(insErr.message)
    }
  }

  const { data, error: readErr } = await supabase.from('video_templates').select('*').eq('id', id).single()
  if (readErr) throw new Error(readErr.message)
  return data as VideoTemplate
}

export async function deleteVideoTemplate(id: string): Promise<void> {
  const { error } = await supabase.from('video_templates').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export async function listScenes(templateId: string): Promise<StoryboardScene[]> {
  const { data, error } = await supabase
    .from('video_storyboard_scenes')
    .select('*')
    .eq('template_id', templateId)
    .order('scene_index', { ascending: true })
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as Array<Record<string, unknown>>
  return rows.map((r) => ({
    id: String(r.id),
    sceneIndex: Number(r.scene_index ?? 0),
    startTime: Number(r.start_time ?? 0),
    endTime: Number(r.end_time ?? 0),
    textZone: (r.text_zone as StoryboardScene['textZone']) ?? null,
    imageSlotType: (r.image_slot_type as string | null) ?? null,
    audioConfig: (r.audio_config as StoryboardScene['audioConfig']) ?? null,
  }))
}

export async function createComposeJob(input: {
  template_id: string
  ingredients: ComposeIngredients
}): Promise<ComposeJobRow> {
  const { tenantId, brandId } = await scope()
  if (!input.template_id) throw new Error('ERR_TEMPLATE_REQUIRED')
  const id = newId('compose')
  const row: Record<string, unknown> = {
    id,
    tenant_id: tenantId,
    brand_id: brandId,
    template_id: input.template_id,
    status: 'pending',
    input_assets: input.ingredients as unknown as Record<string, unknown>,
  }
  const { error } = await supabase.from('video_compose_jobs').insert(row)
  if (error) throw new Error(error.message)

  // Hand off to the compose worker. If no worker/infra is available the job
  // stays 'pending' (queued) with a note — the client falls back to preview.
  const { error: invokeErr } = await supabase.functions.invoke('video-compose-worker', { body: { job_id: id } })
  if (invokeErr) {
    // Keep the job queued (the local poller will still pick it up) but record
    // the real reason instead of a generic message.
    let detail = 'ERR_WORKER_UNAVAILABLE'
    try {
      const ctx = (invokeErr as { context?: Response }).context
      if (ctx) {
        const b = await ctx.clone().json().catch(() => null) as { error?: string } | null
        if (b?.error) detail = b.error
      }
    } catch { /* keep fallback */ }
    await supabase
      .from('video_compose_jobs')
      .update({ error: detail, updated_at: new Date().toISOString() })
      .eq('id', id)
  }

  const { data, error: readErr } = await supabase.from('video_compose_jobs').select('*').eq('id', id).single()
  if (readErr) throw new Error(readErr.message)
  return data as ComposeJobRow
}

export async function listComposeJobs(templateId?: string): Promise<ComposeJobRow[]> {
  let query = supabase.from('video_compose_jobs').select('*').order('created_at', { ascending: false }).limit(50)
  if (templateId) query = query.eq('template_id', templateId)
  const { data, error } = await query
  if (error) throw new Error(error.message)
  return (data ?? []) as ComposeJobRow[]
}