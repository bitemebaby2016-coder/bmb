// ============================================
// Bite Me Baby — WP4 ffmpeg composition command builder (shared, pure)
// Pure, I/O-free. Given a ComposeSpec it returns the ffmpeg argument list.
// No child_process / fs / network / Deno access so it is fully unit-testable
// and safe to import from both the client (src) and the compose worker (EF).
// The worker executes the returned args with the host ffmpeg binary.
// ============================================

/** Output aspect ratio (locked to 9:16 for promo). */
export type ComposeAspect = '9:16'

/** How the template audio is handled during composition. */
export type ComposeAudioMode = 'replace' | 'mix' | 'keep'

/** Motion/transition effect applied to a scene's menu overlay. */
export type SceneEffect = 'none' | 'fade' | 'zoom' | 'rotate' | 'slide'

/** All supported scene effects (order used for UI pickers). */
export const SCENE_EFFECTS: SceneEffect[] = ['none', 'fade', 'zoom', 'rotate', 'slide']

/** Default effect when a scene does not specify one. */
export const DEFAULT_SCENE_EFFECT: SceneEffect = 'fade'

export const COMPOSE_WIDTH = 1080
export const COMPOSE_HEIGHT = 1920

/** One visual layer (base main clip or backdrop sheet). */
export interface ComposeLayer {
  type: 'video' | 'image'
  url: string
  /** Loop a video/image layer to cover the full duration. */
  loop?: boolean
}

/** Normalized (0..1) rectangle for a text zone inside the 9:16 frame. */
export interface ComposeTextZone {
  x: number
  y: number
  w: number
  h: number
}

/** One scene's overlay/text input for composition. */
export interface ComposeSceneInput {
  sceneIndex: number
  startTime: number
  endTime: number
  /** Menu image URL bound to this scene (optional). */
  image_url?: string | null
  /** Brand text to draw for this scene (optional). */
  text?: string | null
  /** Normalized text zone (0..1). */
  textZone?: ComposeTextZone | null
  /** Motion effect for this scene's overlay (defaults to spec.effect). */
  effect?: SceneEffect
}

/** Audio handling for composition. */
export interface ComposeAudioInput {
  mode: ComposeAudioMode
  url?: string | null
  /** 0..1 gain for replacement/mixed audio. */
  volume?: number
  /** Fade in/out seconds. */
  fade?: number
  /** Start offset (seconds) into replacement audio. */
  start?: number
}

/** Brand text used for composition. */
export interface ComposeBrand {
  brandName: string
  headline: string
  hours: string
  contact: string
}

/** Full composition specification. */
export interface ComposeSpec {
  /** Main clip that plays (ต้นแบบ = source_video_url). */
  base: ComposeLayer
  /** Optional sheet behind the base (พื้นหลัง = background_url). */
  backdrop?: ComposeLayer | null
  width?: number
  height?: number
  scenes: ComposeSceneInput[]
  brand: ComposeBrand
  audio?: ComposeAudioInput | null
  logoUrl?: string | null
  /** Path to a Thai-capable TTF (Sarabun/Prompt/Kanit). If null, text is skipped. */
  fontPath?: string | null
  /** Default motion effect for scenes without an explicit effect. */
  effect?: SceneEffect
  /** Hard cap on output length (seconds) via `-t`. When set, ffmpeg stops at
   * this duration regardless of source/audio length (default: unset = no cap). */
  maxDuration?: number
  output: string
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  if (value < 0) return 0
  if (value > 1) return 1
  return value
}

/** Clamp a normalized text zone into [0,1]. */
export function normalizeComposeZone(zone: ComposeTextZone | null | undefined): ComposeTextZone {
  const z = zone ?? { x: 0.1, y: 0.1, w: 0.8, h: 0.2 }
  return { x: clamp01(z.x), y: clamp01(z.y), w: clamp01(z.w), h: clamp01(z.h) }
}

/** Escape a literal string for use inside a drawtext `text=` value. */
export function escapeDrawText(text: string): string {
  return (text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%')
}

/** Filter that scales+crops a background to fill the target frame. */
export function buildScaleCropFilter(width: number, height: number): string {
  return `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1`
}

/** Build the enable expression for a scene time window. */
export function buildEnable(start: number, end: number): string {
  return `between(t,${start},${end})`
}

/** Build a drawtext filter for one brand text line. */
export function buildDrawText(
  text: string,
  fontPath: string,
  fontSize: number,
  zone: ComposeTextZone,
  width: number,
  height: number,
  start: number,
  end: number,
  effect: SceneEffect = 'none',
): string {
  const z = normalizeComposeZone(zone)
  const x = Math.round(z.x * width)
  const y = Math.round(z.y * height)
  let alpha = ''
  if (effect === 'fade') {
    const d = 0.3
    const outStart = Math.max(start, end - d)
    alpha = `:alpha='if(lt(t,${start}+${d}),(t-${start})/${d},if(gt(t,${outStart}),(${end}-t)/${d},1))'`
  }
  return (
    `drawtext=fontfile='${fontPath}':text='${escapeDrawText(text)}':` +
    `fontcolor=white:fontsize=${fontSize}:x=${x}:y=${y}${alpha}:` +
    `enable='${buildEnable(start, end)}'`
  )
}

/** Alpha fade in/out filter for an overlay image (needs rgba). */
export function buildFadeFilter(start: number, end: number, fadeSec = 0.4): string {
  const d = Number.isFinite(fadeSec) && fadeSec > 0 ? fadeSec : 0.4
  const outStart = Math.max(start, end - d)
  return `fade=t=in:st=${start}:d=${d}:alpha=1,fade=t=out:st=${outStart}:d=${d}:alpha=1`
}

/** Slow zoom (Ken Burns) filter for a still menu image. */
export function buildZoompanFilter(width: number, height: number, durationSec: number, fps = 30): string {
  const frames = Math.max(1, Math.round((Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 1) * fps))
  return `zoompan=z='min(zoom+0.0015,1.5)':d=${frames}:s=${width}x${height}:fps=${fps}`
}

/** Gentle oscillating rotation filter (needs rgba). */
export function buildRotateFilter(): string {
  return `rotate=a='0.05*sin(2*PI*t/4)':fillcolor=none`
}

/** Overlay x expression that slides the image in from the left over 0.5s. */
export function buildSlideX(start: number): string {
  return `if(lt(t,${start}+0.5),-w+(w+(W-w)/2)*(t-${start})/0.5,(W-w)/2)`
}

function audioGain(volume: number | undefined): number {
  const v = typeof volume === 'number' && Number.isFinite(volume) ? volume : 1
  return v < 0 ? 0 : v > 4 ? 4 : v
}

/**
 * Build the full ffmpeg argument list (without the binary name).
 * Deterministic for a given spec.
 */
export function buildFfmpegArgs(spec: ComposeSpec): string[] {
  const width = spec.width ?? COMPOSE_WIDTH
  const height = spec.height ?? COMPOSE_HEIGHT
  const args: string[] = []

  // --- Inputs ---
  // Track the input index with a dedicated counter (NOT args.length, which
  // counts array elements — each `-i` adds two elements, so args.length is not
  // the ffmpeg input index).
  let inputIdx = 0

  // Backdrop (พื้นหลัง / แผ่นรอง) — drawn behind the base.
  let backdropInput = -1
  if (spec.backdrop && spec.backdrop.url) {
    backdropInput = inputIdx
    if (spec.backdrop.type === 'video' && spec.backdrop.loop) args.push('-stream_loop', '-1')
    args.push('-i', spec.backdrop.url)
    inputIdx += 1
  }

  // Base (ต้นแบบ / main clip) — the clip that plays.
  const baseInput = inputIdx
  if (spec.base.type === 'video' && spec.base.loop) args.push('-stream_loop', '-1')
  args.push('-i', spec.base.url)
  inputIdx += 1

  // Menu images are looped so effects (zoom/fade/rotate) animate over time,
  // then shifted to the scene start with setpts.
  const imageInputs: number[] = []
  for (const scene of spec.scenes) {
    if (scene.image_url) {
      imageInputs.push(inputIdx)
      args.push('-loop', '1', '-i', scene.image_url)
      inputIdx += 1
    }
  }

  let logoInput = -1
  if (spec.logoUrl) {
    logoInput = inputIdx
    args.push('-i', spec.logoUrl)
    inputIdx += 1
  }

  const audio = spec.audio ?? null
  let audioInput = -1
  if (audio && audio.mode !== 'keep' && audio.url) {
    audioInput = inputIdx
    args.push('-i', audio.url)
    inputIdx += 1
  }

  // --- filter_complex ---
  const filters: string[] = []
  filters.push(`[${baseInput}:v]${buildScaleCropFilter(width, height)}[basev]`)

  let last = 'basev'
  if (backdropInput >= 0) {
    filters.push(`[${backdropInput}:v]${buildScaleCropFilter(width, height)}[bg]`)
    filters.push(`[bg][basev]overlay=0:0[v0]`)
    last = 'v0'
  }

  const defaultEffect: SceneEffect = spec.effect ?? DEFAULT_SCENE_EFFECT
  let imgIdx = 0
  for (const scene of spec.scenes) {
    if (!scene.image_url) continue
    const inputIndex = imageInputs[imgIdx]
    const tag = `img${imgIdx}`
    const out = `v${imgIdx}`
    const effect: SceneEffect = scene.effect ?? defaultEffect
    const dur = Math.max(0.1, scene.endTime - scene.startTime)
    const targetW = Math.round(width * 0.8)
    const targetH = Math.round((targetW * height) / width)

    let chain = `[${inputIndex}:v]scale=${targetW}:-1`
    if (effect === 'zoom') {
      chain += `,${buildZoompanFilter(targetW, targetH, dur, 30)}`
    } else if (effect === 'rotate') {
      chain += `,format=rgba,${buildRotateFilter()}`
    } else if (effect === 'fade') {
      chain += `,format=rgba,${buildFadeFilter(0, dur)}`
    }
    chain += `,setpts=PTS+${scene.startTime}/TB[${tag}]`
    filters.push(chain)

    const xExpr = effect === 'slide' ? buildSlideX(scene.startTime) : '(W-w)/2'
    filters.push(
      `[${last}][${tag}]overlay=x='${xExpr}':y=H*0.30:enable='${buildEnable(scene.startTime, scene.endTime)}'[${out}]`,
    )
    last = out
    imgIdx += 1
  }

  if (logoInput >= 0) {
    const logoW = Math.round(width * 0.3)
    filters.push(`[${logoInput}:v]scale=${logoW}:-1[logo]`)
    filters.push(`[${last}][logo]overlay=x=(W-w)/2:y=H*0.05[${last}logo]`)
    last = `${last}logo`
  }

  // Text overlays (Thai) — only when a font is available.
  if (spec.fontPath) {
    let tIdx = 0
    for (const scene of spec.scenes) {
      if (!scene.text) continue
      const tag = `t${tIdx}`
      const effect: SceneEffect = scene.effect ?? defaultEffect
      filters.push(
        `[${last}]${buildDrawText(scene.text, spec.fontPath, Math.round(height * 0.045), scene.textZone ?? { x: 0.1, y: 0.1, w: 0.8, h: 0.2 }, width, height, scene.startTime, scene.endTime, effect)}[${tag}]`,
      )
      last = tag
      tIdx += 1
    }
  }

  filters.push(`[${last}]format=yuv420p[vout]`)

  // --- Audio graph ---
  let aout = ''
  if (audio && audio.mode === 'replace' && audioInput >= 0) {
    const gain = audioGain(audio.volume)
    const start = audio.start && audio.start > 0 ? audio.start : 0
    const fade = audio.fade && audio.fade > 0 ? audio.fade : 0
    let chain = `[${audioInput}:a]atrim=start=${start},asetpts=PTS-STARTPTS,volume=${gain}`
    if (fade > 0) chain += `,afade=t=in:st=0:d=${fade},afade=t=out:st=0:d=${fade}`
    chain += '[aout]'
    filters.push(chain)
    aout = 'aout'
  } else if (audio && audio.mode === 'mix' && audioInput >= 0) {
    const gain = audioGain(audio.volume)
    const start = audio.start && audio.start > 0 ? audio.start : 0
    filters.push(`[${audioInput}:a]atrim=start=${start},asetpts=PTS-STARTPTS,volume=${gain}[a2]`)
    filters.push(`[${baseInput}:a][a2]amix=inputs=2:duration=first:dropout_transition=0[aout]`)
    aout = 'aout'
  } else {
    aout = `${baseInput}:a`
  }

  args.push('-filter_complex', filters.join(';'))
  args.push('-map', '[vout]')
  args.push('-map', aout)
  args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '20')
  args.push('-c:a', 'aac', '-b:a', '192k')
  // Optional hard cap: stop at maxDuration seconds no matter how long the
  // source/audio is. `-shortest` alone cuts to the shortest stream, which is
  // unreliable (looped background + keep audio are infinite; replace/mix cut
  // to the audio length). This makes the length deterministic.
  if (spec.maxDuration && spec.maxDuration > 0) {
    args.push('-t', String(spec.maxDuration))
  }
  args.push('-shortest', '-y', spec.output)
  return args
}

/** Convenience: full command string (binary + args) for logging. */
export function buildFfmpegCommand(spec: ComposeSpec, ffmpegPath = 'ffmpeg'): string {
  return [ffmpegPath, ...buildFfmpegArgs(spec)].join(' ')
}

// ============================================
// ffprobe scene auto-detection (pure)
// The worker runs `ffprobe` on the host to detect scene changes, then turns the
// raw timestamps into a storyboard. Kept pure + I/O-free so it is unit-testable
// and shared by the client (src) and the worker (EF).
// ============================================

/** A detected scene span (subset of a storyboard scene). */
export interface DetectedScene {
  sceneIndex: number
  startTime: number
  endTime: number
}

/**
 * Parse the raw stdout of an ffprobe scene-detection pass into a sorted,
 * de-duplicated list of scene-change timestamps (seconds).
 *
 * Accepts the default `csv` / `compact` / `flat` writer output, one value per
 * line (e.g. `0.000000`, `2.500000`, `N/A`), tolerant of blank lines, extra
 * whitespace, trailing commas, and `N/A` sentinels. Pure.
 */
export function parseSceneTimestamps(raw: string): number[] {
  if (!raw || typeof raw !== 'string') return []
  const out: number[] = []
  for (const line of raw.split(/\r?\n/)) {
    for (const token of line.trim().split(/[\s,]+/)) {
      const t = token.trim()
      if (!t || t === 'N/A') continue
      const n = Number(t)
      if (Number.isFinite(n) && n >= 0) out.push(n)
    }
  }
  out.sort((a, b) => a - b)
  const deduped: number[] = []
  for (const t of out) {
    if (deduped.length === 0 || Math.abs(t - deduped[deduped.length - 1]) > 1e-6) deduped.push(t)
  }
  return deduped
}

/**
 * Turn a list of scene-change timestamps into contiguous scene spans.
 * Boundaries are `[0, ...timestamps, duration]`; each consecutive pair becomes
 * one scene. Spans shorter than `minScene` seconds are merged into a neighbour
 * so the result stays contiguous from 0..end with no sub-minScene gaps (and at
 * least one scene is always returned when duration > 0). Pure.
 */
export function buildScenesFromTimestamps(
  timestamps: number[],
  duration: number,
  minScene = 1,
): DetectedScene[] {
  const total = Number.isFinite(duration) ? duration : 0
  const changes = (Array.isArray(timestamps) ? timestamps : [])
    .map((t) => (Number.isFinite(t) ? t : 0))
    .filter((t) => t > 0 && total > 0 && t < total)
  const end = total > 0 ? total : changes.reduce((m, t) => Math.max(m, t), 0)
  if (end <= 0) return []

  const bounds = Array.from(new Set([0, ...changes, end])).sort((a, b) => a - b)
  const spans: DetectedScene[] = []
  for (let i = 0; i < bounds.length - 1; i += 1) {
    spans.push({ sceneIndex: i, startTime: bounds[i], endTime: bounds[i + 1] })
  }
  const min = Number.isFinite(minScene) && minScene > 0 ? minScene : 0
  const merged: DetectedScene[] = []
  for (const s of spans) {
    if (merged.length === 0) {
      merged.push({ ...s })
      continue
    }
    const prev = merged[merged.length - 1]
    if (prev.endTime - prev.startTime < min || s.endTime - s.startTime < min) {
      prev.endTime = s.endTime
    } else {
      merged.push({ ...s })
    }
  }
  const usable = merged.length > 0 ? merged : spans.slice(0, 1)
  return usable.map((s, i) => ({ sceneIndex: i, startTime: s.startTime, endTime: s.endTime }))
}

// ============================================
// Perceptual-hash scene detection (pure)
// Crossfades / slideshows never trip ffprobe's scene score, so the worker also
// extracts low-res grayscale frames and compares dHashes to find "big picture
// change" points. Pure + I/O-free so it is unit-testable and shared.
// ============================================

/** dHash frame size: 9x8 grayscale bytes → 8x8 = 64-bit hash. */
export const DHASH_WIDTH = 9
export const DHASH_HEIGHT = 8
/** Bytes per raw frame produced by `ffmpeg -vf scale=9:8,format=gray`. */
export const DHASH_FRAME_BYTES = DHASH_WIDTH * DHASH_HEIGHT

/**
 * Compute the 64-bit dHash of one 9x8 grayscale frame (row-major bytes).
 * Each bit compares a pixel to its left neighbour. Returns a bigint so the
 * full 64 bits survive (bit 63 set is fine). Pure.
 */
export function computeDHash(frame: Uint8Array): bigint {
  let hash = 0n
  for (let y = 0; y < DHASH_HEIGHT; y += 1) {
    for (let x = 1; x < DHASH_WIDTH; x += 1) {
      const left = frame[y * DHASH_WIDTH + (x - 1)] ?? 0
      const cur = frame[y * DHASH_WIDTH + x] ?? 0
      hash = (hash << 1n) | (cur > left ? 1n : 0n)
    }
  }
  return hash
}

/** Hamming distance between two 64-bit hashes (0..64). Pure. */
export function hammingDistance(a: bigint, b: bigint): number {
  let x = a ^ b
  let n = 0
  while (x !== 0n) { n += Number(x & 1n); x >>= 1n }
  return n
}

/**
 * Turn a sequence of per-frame dHashes (fixed `intervalSec` apart) into
 * scene-change timestamps: a change is recorded at frame i when the hash
 * differs from the previous frame by more than `thresholdBits` bits. Pure.
 */
export function framesToSceneStamps(
  hashes: bigint[],
  intervalSec: number,
  thresholdBits = 20,
): number[] {
  const step = Number.isFinite(intervalSec) && intervalSec > 0 ? intervalSec : 0
  const limit = Number.isFinite(thresholdBits) ? thresholdBits : 20
  const out: number[] = []
  for (let i = 1; i < hashes.length; i += 1) {
    if (hammingDistance(hashes[i - 1], hashes[i]) > limit) out.push(i * step)
  }
  return out
}