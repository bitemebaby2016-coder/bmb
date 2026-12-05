// ============================================
// Bite Me Baby — WP4 Template Video Storyboard pure helpers
// Pure, I/O-free helpers shared by the Admin Marketing template panel,
// the video-template API, the compose worker, and tests.
// No Supabase / DOM / ffmpeg access here.
// ============================================
import type { VideoPromoBrand } from './videoPromo'

/** Output aspect ratio (locked to 9:16 for promo). */
export type VideoAspect = '9:16'

/** How the template audio is handled during composition. */
export type AudioMode = 'replace' | 'mix' | 'keep'

/** Motion/transition effect applied to a scene's menu overlay. */
export type SceneEffect = 'none' | 'fade' | 'zoom' | 'rotate' | 'slide'

/** All supported scene effects (order used for UI pickers). */
export const SCENE_EFFECTS: SceneEffect[] = ['none', 'fade', 'zoom', 'rotate', 'slide']

/** Default effect when a scene does not specify one. */
export const DEFAULT_SCENE_EFFECT: SceneEffect = 'fade'

/** Template / compose job lifecycle states. */
export type TemplateStatus = 'draft' | 'published'
export type ComposeStatus = 'pending' | 'running' | 'completed' | 'failed'

/** Normalized (0..1) rectangle for a text zone inside the 9:16 frame. */
export interface TextZone {
  x: number
  y: number
  w: number
  h: number
}

/** Per-scene audio override. */
export interface AudioConfig {
  mode: AudioMode
  /** Replacement audio URL (mode = replace | mix). */
  url?: string | null
  /** 0..1 gain applied to replacement/mixed audio. */
  volume?: number
  /** Fade in/out seconds. */
  fade?: number
  /** Start offset (seconds) into the replacement audio. */
  start?: number
}

/** One scene in a template storyboard (manual authoring with ffprobe assist). */
export interface StoryboardScene {
  id?: string
  sceneIndex: number
  startTime: number
  endTime: number
  textZone?: TextZone | null
  imageSlotType?: string | null
  audioConfig?: AudioConfig | null
}

/** A video template (uploaded reference video + extracted storyboard). */
export interface VideoTemplate {
  id: string
  tenant_id?: string
  brand_id?: string | null
  name: string
  source_video_url?: string | null
  /** Separate background asset (image OR video). NULL = fall back to source_video_url. */
  background_url?: string | null
  /** Background media type. */
  background_type?: 'video' | 'image'
  duration?: number | null
  aspect: VideoAspect
  storyboard?: Record<string, unknown> | null
  status: TemplateStatus
  created_at?: string
  updated_at?: string
}

/** A menu image bound to a specific scene slot. */
export interface MenuImageSlot {
  sceneIndex: number
  image_url: string
  name?: string
}

/** Everything the admin supplies to compose a promo from a template. */
export interface ComposeIngredients {
  brand: VideoPromoBrand
  menuImages: MenuImageSlot[]
  replacementAudioUrl?: string | null
  logoUrl?: string | null
  audioMode?: AudioMode
  /** Default motion effect for all scenes. */
  effect?: SceneEffect
  /** Per-scene effect override (key = sceneIndex as string). */
  sceneEffects?: Record<string, SceneEffect>
}

/**
 * Persisted ingredient picks saved on a template's storyboard JSON
 * (sibling key `compose_draft`) so a template is reusable without re-picking.
 */
export interface VideoComposeDraft {
  brand?: VideoPromoBrand
  /** sceneIndex (string key in JSON) -> product id */
  slotProduct?: Record<string, string>
  audioMode?: AudioMode
  replacementAudioUrl?: string | null
  replacementAudioName?: string | null
  logoUrl?: string | null
  logoName?: string | null
  /** Default motion effect for all scenes. */
  effect?: SceneEffect
  /** Per-scene effect override (key = sceneIndex as string). */
  sceneEffects?: Record<string, SceneEffect>
}

export const DEFAULT_ASPECT: VideoAspect = '9:16'
export const COMPOSE_WIDTH = 1080
export const COMPOSE_HEIGHT = 1920

function num(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : fallback
}

function clamp01(value: number): number {
  if (value < 0) return 0
  if (value > 1) return 1
  return value
}

/**
 * Normalize a scene list: sort by sceneIndex, coerce numbers, and guarantee
 * end > start (a zero/negative span is bumped to a 1s window). Pure.
 */
export function normalizeScenes(scenes: StoryboardScene[] | null | undefined): StoryboardScene[] {
  const list = Array.isArray(scenes) ? scenes : []
  return list
    .map((s, i) => {
      const sceneIndex = Number.isFinite(s.sceneIndex) ? Math.trunc(s.sceneIndex) : i
      let startTime = Math.max(0, num(s.startTime, 0))
      let endTime = Math.max(0, num(s.endTime, 0))
      if (endTime <= startTime) endTime = startTime + 1
      return {
        id: s.id,
        sceneIndex,
        startTime,
        endTime,
        textZone: s.textZone ?? null,
        imageSlotType: s.imageSlotType ?? null,
        audioConfig: s.audioConfig ?? null,
      }
    })
    .sort((a, b) => a.sceneIndex - b.sceneIndex)
}

/** Return the scene covering time t (seconds), or null. */
export function sceneAtTime(scenes: StoryboardScene[] | null | undefined, t: number): StoryboardScene | null {
  const list = normalizeScenes(scenes)
  return list.find((s) => t >= s.startTime && t < s.endTime) ?? null
}

/** Total covered duration of a storyboard (max endTime). */
export function storyboardDuration(scenes: StoryboardScene[] | null | undefined): number {
  return normalizeScenes(scenes).reduce((max, s) => Math.max(max, s.endTime), 0)
}

/**
 * Scene indices that expect a menu image (imageSlotType set) but have no image
 * bound in the ingredients. Used to warn in the preview (empty slot = default).
 */
export function emptyImageSlotWarnings(
  scenes: StoryboardScene[] | null | undefined,
  ingredients: ComposeIngredients,
): number[] {
  const list = normalizeScenes(scenes)
  const filled = new Set((ingredients.menuImages ?? []).map((m) => m.sceneIndex))
  return list
    .filter((s) => s.imageSlotType && !filled.has(s.sceneIndex))
    .map((s) => s.sceneIndex)
}

/** Validation result for a compose request. */
export interface IngredientsValidation {
  ok: boolean
  errors: string[]
}

/** Validate ingredients before enqueuing a compose job. Pure. */
export function validateIngredients(ingredients: ComposeIngredients): IngredientsValidation {
  const errors: string[] = []
  const brand = ingredients.brand
  if (!brand || (!brand.headline?.trim() && !brand.hours?.trim() && !brand.contact?.trim())) {
    errors.push('ERR_BRAND_TEXT_REQUIRED')
  }
  const mode = ingredients.audioMode ?? 'keep'
  if (mode !== 'keep' && !ingredients.replacementAudioUrl) {
    errors.push('ERR_AUDIO_URL_REQUIRED')
  }
  for (const m of ingredients.menuImages ?? []) {
    if (!m.image_url?.trim()) errors.push(`ERR_MENU_IMAGE_URL_SCENE_${m.sceneIndex}`)
  }
  return { ok: errors.length === 0, errors }
}

/** Build a default storyboard JSON object persisted on a template. */
export function buildStoryboardJson(scenes: StoryboardScene[]): Record<string, unknown> {
  return { aspect: DEFAULT_ASPECT, scenes: normalizeScenes(scenes) }
}

/** Read scenes back out of a template.storyboard JSON object. */
export function readStoryboardJson(storyboard: Record<string, unknown> | null | undefined): StoryboardScene[] {
  if (!storyboard || typeof storyboard !== 'object') return []
  const raw = (storyboard as { scenes?: unknown }).scenes
  if (!Array.isArray(raw)) return []
  return normalizeScenes(raw as StoryboardScene[])
}

/** Read the persisted compose draft out of a template.storyboard JSON object. */
export function parseComposeDraft(storyboard: Record<string, unknown> | null | undefined): VideoComposeDraft | null {
  if (!storyboard || typeof storyboard !== 'object') return null
  const raw = (storyboard as { compose_draft?: unknown }).compose_draft
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  return raw as VideoComposeDraft
}

/** Clamp a normalized text zone into [0,1] with w/h >= 0. */
export function normalizeTextZone(zone: TextZone | null | undefined): TextZone {
  const z = zone ?? { x: 0.1, y: 0.1, w: 0.8, h: 0.2 }
  const x = clamp01(num(z.x, 0.1))
  const y = clamp01(num(z.y, 0.1))
  const w = clamp01(num(z.w, 0.8))
  const h = clamp01(num(z.h, 0.2))
  return { x, y, w, h }
}

/**
 * Parse the raw stdout of an ffprobe scene-detection pass into a sorted,
 * de-duplicated list of scene-change timestamps (seconds), plus the dHash
 * perceptual helpers used to catch crossfades/slideshows.
 * Canonical implementation lives in supabase/functions/_shared/videoCompose.ts.
 */
export {
  parseSceneTimestamps, buildScenesFromTimestamps,
  computeDHash, hammingDistance, framesToSceneStamps, DHASH_FRAME_BYTES,
} from './ffmpegCompose'