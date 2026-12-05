// BMB video-compose-worker core (shared by the HTTP handler and the poller).
// Pure-ish: all I/O is ffmpeg/ffprobe + Supabase. No Deno.serve here so it can be
// imported by both index.ts (HTTP) and poll.ts (standalone container loop).
import { createClient } from 'jsr:@supabase/supabase-js@2'
import {
  buildFfmpegArgs,
  buildScenesFromTimestamps,
  computeDHash,
  DHASH_FRAME_BYTES,
  framesToSceneStamps,
  parseSceneTimestamps,
  type ComposeSpec,
  type SceneEffect,
} from '../_shared/videoCompose.ts'

const SB_URL = Deno.env.get('SUPABASE_URL') || ''
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
const FFMPEG_PATH = Deno.env.get('FFMPEG_PATH') || ''
const FFPROBE_PATH = Deno.env.get('FFPROBE_PATH') || ''
const THAI_FONT_PATH = Deno.env.get('THAI_FONT_PATH') || ''
const SCENE_THRESHOLD = Deno.env.get('FFPROBE_SCENE_THRESHOLD') || '0.4'
// dHash frame-diff detection: 2 frames/sec, flag a scene change when the 64-bit
// dHash differs by more than this many bits from the previous frame.
const DHASH_INTERVAL_SEC = Number(Deno.env.get('DHASH_INTERVAL_SEC') || '0.5')
const DHASH_THRESHOLD_BITS = Number(Deno.env.get('DHASH_THRESHOLD_BITS') || '20')
// Hard cap on output length (seconds). Defaults to 15 so a generated promo never
// exceeds ~15s even when the source video or audio is longer. Set 0 to disable.
const MAX_DURATION = Number(Deno.env.get('COMPOSE_MAX_DURATION') || '15')

export type Admin = ReturnType<typeof createClient>

export function makeAdmin(): Admin {
  return createClient(SB_URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } })
}

export interface SceneRow {
  scene_index: number | null
  start_time: number | string | null
  end_time: number | string | null
  text_zone: { x?: number; y?: number; w?: number; h?: number } | null
}
export interface Ingredients {
  brand?: { brandName?: string; headline?: string; hours?: string; contact?: string }
  menuImages?: Array<{ sceneIndex: number; image_url: string; name?: string }>
  replacementAudioUrl?: string | null
  logoUrl?: string | null
  audioMode?: 'replace' | 'mix' | 'keep'
  /** Default motion effect for all scenes. */
  effect?: SceneEffect
  /** Per-scene effect override (key = sceneIndex as string). */
  sceneEffects?: Record<string, SceneEffect>
}

/** Guess a layer type from an explicit hint, else the file extension. */
function detectType(url: string, hint: string): 'video' | 'image' {
  if (hint === 'image') return 'image'
  if (hint === 'video') return 'video'
  return /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(url) ? 'image' : 'video'
}

function buildSpec(
  jobId: string,
  base: { url: string; type: 'video' | 'image' },
  backdrop: { url: string; type: 'video' | 'image' } | null,
  scenes: SceneRow[],
  ing: Ingredients,
): ComposeSpec {
  const brand = {
    brandName: ing.brand?.brandName ?? 'Bite Me Baby',
    headline: ing.brand?.headline ?? '',
    hours: ing.brand?.hours ?? '',
    contact: ing.brand?.contact ?? '',
  }
  const imageByScene = new Map<number, string>()
  for (const m of ing.menuImages ?? []) imageByScene.set(m.sceneIndex, m.image_url)

  const firstScene = scenes[0]
  const composed = scenes.map((s) => {
    const idx = Number(s.scene_index ?? 0)
    const isFirst = firstScene && Number(firstScene.scene_index ?? 0) === idx
    const textParts = isFirst ? [brand.headline, brand.hours, brand.contact].map((x) => (x ?? '').trim()).filter(Boolean) : []
    return {
      sceneIndex: idx,
      startTime: Number(s.start_time ?? 0),
      endTime: Number(s.end_time ?? 0),
      image_url: imageByScene.get(idx) ?? null,
      text: textParts.length > 0 ? textParts.join(' · ') : null,
      textZone: s.text_zone ?? { x: 0.1, y: 0.12, w: 0.8, h: 0.2 },
      effect: ing.sceneEffects?.[String(idx)] ?? ing.effect,
    }
  })

  return {
    base: { type: base.type, url: base.url, loop: base.type === 'video' },
    backdrop: backdrop ? { type: backdrop.type, url: backdrop.url, loop: backdrop.type === 'video' } : null,
    scenes: composed,
    brand,
    effect: ing.effect,
    audio: { mode: ing.audioMode ?? 'keep', url: ing.replacementAudioUrl ?? null, volume: 1 },
    logoUrl: ing.logoUrl ?? null,
    fontPath: THAI_FONT_PATH || null,
    maxDuration: MAX_DURATION > 0 ? MAX_DURATION : undefined,
    output: `/tmp/${jobId}.mp4`,
  }
}

/** Download a source video URL to a temp file; returns the local path. */
async function downloadSource(url: string, jobId: string): Promise<string> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`source-download:${res.status}`)
  const buf = new Uint8Array(await res.arrayBuffer())
  const path = `/tmp/${jobId}-src.mp4`
  await Deno.writeFile(path, buf)
  return path
}

/** Read the source duration (seconds) via ffprobe; 0 when unavailable. */
async function probeDuration(local: string): Promise<number> {
  if (!FFPROBE_PATH) return 0
  try {
    const cmd = new Deno.Command(FFPROBE_PATH, {
      args: ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', local],
      stdout: 'piped', stderr: 'piped',
    })
    const { code, stdout } = await cmd.output()
    if (code !== 0) return 0
    const n = Number(new TextDecoder().decode(stdout).trim())
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch { return 0 }
}

/**
 * Auto-detect scenes for a template with no storyboard yet. Returns the freshly
 * inserted SceneRow[] (or [] when detection is unavailable / produced nothing).
 * Detection = union of ffprobe scene-score cuts (hard cuts) and dHash frame-diffs
 * (catches crossfades/slideshows that never trip scene score), with an even-split
 * fallback (~2s per scene) so a usable storyboard is produced whenever the video
 * is readable. Failures are swallowed so the caller can fall back / fail closed.
 */
export async function autoDetectScenes(
  admin: Admin,
  templateId: string,
  sourceUrl: string,
  jobId: string,
): Promise<SceneRow[]> {
  let local = ''
  try {
    local = await downloadSource(sourceUrl, jobId)

    // 1) ffprobe scene-score cuts (hard cuts)
    const stamps: number[] = []
    if (FFPROBE_PATH) {
      const args = [
        '-v', 'error',
        '-f', 'lavfi',
        '-i', `movie=${local},select=gt(scene\\,${SCENE_THRESHOLD})`,
        '-show_entries', 'frame=pts_time',
        '-of', 'csv=p=0',
      ]
      const cmd = new Deno.Command(FFPROBE_PATH, { args, stdout: 'piped', stderr: 'piped' })
      const { code, stdout } = await cmd.output()
      if (code === 0) stamps.push(...parseSceneTimestamps(new TextDecoder().decode(stdout)))
    }

    // 2) dHash frame-diffs (crossfades / slideshows)
    if (FFMPEG_PATH && DHASH_INTERVAL_SEC > 0) {
      const fps = 1 / DHASH_INTERVAL_SEC
      const cmd = new Deno.Command(FFMPEG_PATH, {
        args: ['-v', 'error', '-i', local, '-vf', `fps=${fps},scale=9:8,format=gray`, '-f', 'rawvideo', '-'],
        stdout: 'piped', stderr: 'piped',
      })
      const { code, stdout } = await cmd.output()
      if (code === 0) {
        const buf = stdout
        const hashes: bigint[] = []
        for (let off = 0; off + DHASH_FRAME_BYTES <= buf.length; off += DHASH_FRAME_BYTES) {
          hashes.push(computeDHash(buf.slice(off, off + DHASH_FRAME_BYTES)))
        }
        stamps.push(...framesToSceneStamps(hashes, DHASH_INTERVAL_SEC, DHASH_THRESHOLD_BITS))
      }
    }

    // 3) union + sort + dedupe (0.01s resolution)
    const changes = Array.from(new Set(stamps.map((t) => Math.round(t * 100) / 100))).sort((a, b) => a - b)

    // 4) real duration; even-split fallback (~2s per scene, 2..8 scenes) when
    //    fewer than 2 usable cuts were found
    let duration = await probeDuration(local)
    if (duration <= 0) duration = changes.length > 0 ? changes[changes.length - 1] + 60 : 0
    if (duration <= 0) return []
    if (changes.length < 2) {
      const target = Math.min(8, Math.max(2, Math.round(duration / 2)))
      const step = duration / target
      for (let i = 1; i < target; i += 1) changes.push(Math.round(step * i * 100) / 100)
      changes.sort((a, b) => a - b)
    }

    const detected = buildScenesFromTimestamps(changes, duration, 1)
    if (detected.length === 0) return []

    const rows: SceneRow[] = detected.map((s) => ({
      scene_index: s.sceneIndex,
      start_time: s.startTime,
      end_time: s.endTime,
      text_zone: null,
    }))
    await admin.from('video_storyboard_scenes').delete().eq('template_id', templateId)
    await admin.from('video_storyboard_scenes').insert(
      rows.map((r) => ({ template_id: templateId, scene_index: r.scene_index, start_time: r.start_time, end_time: r.end_time })),
    )
    await admin.from('video_templates')
      .update({ storyboard: { aspect: '9:16', scenes: rows }, updated_at: new Date().toISOString() })
      .eq('id', templateId)
    return rows
  } catch {
    return []
  } finally {
    if (local) await Deno.remove(local).catch(() => {})
  }
}

export async function fetchScenes(admin: Admin, templateId: string): Promise<SceneRow[]> {
  const { data } = await admin
    .from('video_storyboard_scenes')
    .select('scene_index,start_time,end_time,text_zone')
    .eq('template_id', templateId)
    .order('scene_index', { ascending: true })
  return (data ?? []) as SceneRow[]
}

/** Claim + compose one job. Returns an HTTP-style status + body. */
export async function processJob(admin: Admin, jobId: string): Promise<{ status: number; body: unknown }> {
  const { data: job, error: jobErr } = await admin
    .from('video_compose_jobs')
    .select('id,template_id,status,input_assets,output_url,error')
    .eq('id', jobId)
    .maybeSingle()
  if (jobErr || !job) return { status: 404, body: { error: 'ERR_JOB_NOT_FOUND' } }

  if (job.status === 'completed' && job.output_url) {
    return { status: 200, body: { ok: true, job_id: job.id, output_url: job.output_url, status: 'completed' } }
  }

  if (!FFMPEG_PATH) {
    const msg = 'ERR_FFMPEG_UNCONFIGURED'
    await admin.from('video_compose_jobs').update({ status: 'failed', error: msg, updated_at: new Date().toISOString() }).eq('id', job.id)
    return { status: 503, body: { error: msg, detail: 'FFMPEG_PATH not set on host; composition requires an ffmpeg host (see plan infra).' } }
  }

  const { data: tpl } = await admin
    .from('video_templates')
    .select('id,source_video_url,background_url,background_type')
    .eq('id', job.template_id)
    .maybeSingle()

  // Role separation:
  //   base (ต้นแบบ)     = source_video_url — the main clip that plays
  //   backdrop (พื้นหลัง) = background_url   — sheet behind the base (optional)
  const sourceUrl = (tpl?.source_video_url as string | null) || ''
  const bgUrl = (tpl?.background_url as string | null) || ''
  const bgHint = (tpl?.background_type as string | null) || ''

  const baseRaw = sourceUrl || bgUrl
  if (!baseRaw) {
    const msg = 'ERR_TEMPLATE_SOURCE_REQUIRED'
    await admin.from('video_compose_jobs').update({ status: 'failed', error: msg, updated_at: new Date().toISOString() }).eq('id', job.id)
    return { status: 502, body: { error: msg } }
  }
  const baseType = detectType(baseRaw, sourceUrl ? 'video' : bgHint)
  // Backdrop only when a distinct background asset exists.
  const backdrop = bgUrl && bgUrl !== baseRaw ? { url: bgUrl, type: detectType(bgUrl, bgHint) } : null

  // Reference video for ffprobe scene detection (base video may serve as one).
  const referenceUrl = sourceUrl || (baseType === 'video' ? baseRaw : '')

  let scenes = await fetchScenes(admin, job.template_id)
  if (scenes.length === 0 && referenceUrl) {
    scenes = await autoDetectScenes(admin, job.template_id, referenceUrl, job.id)
  }
  if (scenes.length === 0) {
    const msg = 'ERR_STORYBOARD_EMPTY'
    await admin.from('video_compose_jobs').update({ status: 'failed', error: msg, updated_at: new Date().toISOString() }).eq('id', job.id)
    return { status: 422, body: { error: msg, detail: 'No storyboard scenes and ffprobe auto-detect unavailable (set FFPROBE_PATH or add scenes).' } }
  }

  const ing = (job.input_assets ?? {}) as Ingredients
  const spec = buildSpec(job.id, { url: baseRaw, type: baseType }, backdrop, scenes, ing)
  const args = buildFfmpegArgs(spec)

  await admin.from('video_compose_jobs').update({ status: 'running', updated_at: new Date().toISOString() }).eq('id', job.id)

  try {
    const cmd = new Deno.Command(FFMPEG_PATH, { args, stdout: 'piped', stderr: 'piped' })
    const { code, stderr } = await cmd.output()
    if (code !== 0) {
      const msg = `ffmpeg-exit-${code}: ${new TextDecoder().decode(stderr).slice(0, 400)}`
      await admin.from('video_compose_jobs').update({ status: 'failed', error: msg, updated_at: new Date().toISOString() }).eq('id', job.id)
      return { status: 502, body: { error: 'ERR_FFMPEG_FAILED', detail: msg } }
    }
    const bytes = await Deno.readFile(spec.output)
    const path = `videos/${job.id}.mp4`
    const up = await admin.storage.from('bmb-images').upload(path, bytes, { contentType: 'video/mp4', upsert: true, cacheControl: '3600' })
    if (up.error) throw new Error(`upload:${up.error.message}`)
    const { data: pub } = admin.storage.from('bmb-images').getPublicUrl(path)
    await admin.from('video_compose_jobs').update({ status: 'completed', output_url: pub.publicUrl, updated_at: new Date().toISOString() }).eq('id', job.id)
    await Deno.remove(spec.output).catch(() => {})
    return { status: 200, body: { ok: true, job_id: job.id, output_url: pub.publicUrl, status: 'completed' } }
  } catch (e) {
    const msg = String((e as Error)?.message || e).slice(0, 500)
    await admin.from('video_compose_jobs').update({ status: 'failed', error: msg, updated_at: new Date().toISOString() }).eq('id', job.id).catch(() => {})
    return { status: 502, body: { error: 'ERR_COMPOSE_ERROR', detail: msg } }
  }
}