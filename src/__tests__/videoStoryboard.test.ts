import { describe, expect, it } from 'vitest'
import {
  buildScenesFromTimestamps, buildStoryboardJson, computeDHash, DHASH_FRAME_BYTES,
  emptyImageSlotWarnings, framesToSceneStamps, hammingDistance, normalizeScenes,
  normalizeTextZone, parseSceneTimestamps, readStoryboardJson, sceneAtTime, storyboardDuration,
  validateIngredients, type ComposeIngredients, type StoryboardScene,
} from '../lib/videoStoryboard'

const scenes: StoryboardScene[] = [
  { sceneIndex: 1, startTime: 5, endTime: 10, imageSlotType: 'menu' },
  { sceneIndex: 0, startTime: 0, endTime: 5, imageSlotType: 'menu', textZone: { x: 0.1, y: 0.1, w: 0.8, h: 0.2 } },
]

const ingredients: ComposeIngredients = {
  brand: { brandName: 'Bite Me Baby', headline: 'WE ARE OPEN', hours: '10:00–20:00', contact: 'ทักแชท' },
  menuImages: [{ sceneIndex: 0, image_url: 'https://x/p1.jpg', name: 'เมนู1' }],
  audioMode: 'keep',
}

describe('normalizeScenes', () => {
  it('sorts by sceneIndex and coerces numbers', () => {
    const out = normalizeScenes(scenes)
    expect(out.map((s) => s.sceneIndex)).toEqual([0, 1])
    expect(out[0].startTime).toBe(0)
  })
  it('bumps non-positive spans to a 1s window', () => {
    const out = normalizeScenes([{ sceneIndex: 0, startTime: 3, endTime: 3 }])
    expect(out[0].endTime).toBe(4)
  })
  it('handles null input', () => {
    expect(normalizeScenes(null)).toEqual([])
  })
})

describe('sceneAtTime / storyboardDuration', () => {
  it('finds the covering scene', () => {
    expect(sceneAtTime(scenes, 6)?.sceneIndex).toBe(1)
    expect(sceneAtTime(scenes, 2)?.sceneIndex).toBe(0)
    expect(sceneAtTime(scenes, 99)).toBeNull()
  })
  it('computes max endTime', () => {
    expect(storyboardDuration(scenes)).toBe(10)
  })
})

describe('emptyImageSlotWarnings', () => {
  it('flags scenes with an image slot but no bound image', () => {
    expect(emptyImageSlotWarnings(scenes, ingredients)).toEqual([1])
  })
})

describe('validateIngredients', () => {
  it('passes for valid input', () => {
    expect(validateIngredients(ingredients).ok).toBe(true)
  })
  it('fails when brand text is empty', () => {
    const r = validateIngredients({ ...ingredients, brand: { brandName: 'X', headline: '', hours: '', contact: '' } })
    expect(r.ok).toBe(false)
    expect(r.errors).toContain('ERR_BRAND_TEXT_REQUIRED')
  })
  it('requires audio url when mode is replace/mix', () => {
    const r = validateIngredients({ ...ingredients, audioMode: 'replace' })
    expect(r.ok).toBe(false)
    expect(r.errors).toContain('ERR_AUDIO_URL_REQUIRED')
  })
})

describe('storyboard JSON roundtrip', () => {
  it('build + read preserves scenes', () => {
    const json = buildStoryboardJson(scenes)
    const back = readStoryboardJson(json)
    expect(back).toHaveLength(2)
    expect(back[0].sceneIndex).toBe(0)
  })
  it('read tolerates bad input', () => {
    expect(readStoryboardJson(null)).toEqual([])
    expect(readStoryboardJson({})).toEqual([])
  })
})

describe('normalizeTextZone', () => {
  it('clamps into [0,1] and defaults missing values', () => {
    const z = normalizeTextZone({ x: -1, y: 2, w: 0.5, h: 0.5 })
    expect(z.x).toBe(0)
    expect(z.y).toBe(1)
    expect(z.w).toBe(0.5)
  })
})

describe('parseSceneTimestamps', () => {
  it('parses newline/comma separated floats and sorts them', () => {
    const raw = '0.000000\n2.500000\n1.000000\n'
    expect(parseSceneTimestamps(raw)).toEqual([0, 1, 2.5])
  })
  it('ignores N/A, blanks, and negative values', () => {
    const raw = '0.0\nN/A\n\n-1.5\n3.0,\n'
    expect(parseSceneTimestamps(raw)).toEqual([0, 3])
  })
  it('de-duplicates near-identical timestamps', () => {
    expect(parseSceneTimestamps('1.0\n1.0000001\n2.0')).toEqual([1, 2])
  })
  it('returns [] for empty input', () => {
    expect(parseSceneTimestamps('')).toEqual([])
  })
})

describe('buildScenesFromTimestamps', () => {
  it('builds contiguous scenes from change points + duration', () => {
    const out = buildScenesFromTimestamps([0, 2.5, 5], 10)
    expect(out).toHaveLength(3)
    expect(out[0]).toMatchObject({ sceneIndex: 0, startTime: 0, endTime: 2.5 })
    expect(out[2]).toMatchObject({ sceneIndex: 2, startTime: 5, endTime: 10 })
  })
  it('drops spans shorter than minScene', () => {
    const out = buildScenesFromTimestamps([0, 0.2, 5], 10, 1)
    expect(out.map((s) => [s.startTime, s.endTime])).toEqual([[0, 5], [5, 10]])
  })
  it('always returns at least one scene when duration is positive', () => {
    const out = buildScenesFromTimestamps([0, 0.1, 0.2], 10, 5)
    expect(out.length).toBeGreaterThanOrEqual(1)
    expect(out[out.length - 1].endTime).toBe(10)
  })
  it('returns [] when there is no usable duration', () => {
    expect(buildScenesFromTimestamps([], 0)).toEqual([])
    expect(buildScenesFromTimestamps([0], -3)).toEqual([])
  })
  it('ignores change points outside (0, duration)', () => {
    const out = buildScenesFromTimestamps([0, 3, 99], 10)
    expect(out.map((s) => [s.startTime, s.endTime])).toEqual([[0, 3], [3, 10]])
  })
})

describe('computeDHash', () => {
  it('produces a 64-bit hash from a 9x8 grayscale frame', () => {
    const frame = new Uint8Array(DHASH_FRAME_BYTES).fill(128)
    const h = computeDHash(frame)
    expect(typeof h).toBe('bigint')
    expect(h).toBe(0n) // flat frame: no pixel is greater than its left neighbour
  })
  it('sets bits where a pixel is brighter than its left neighbour', () => {
    const frame = new Uint8Array(DHASH_FRAME_BYTES).fill(0)
    frame[1] = 255 // row 0, x=1 brighter than x=0
    const h = computeDHash(frame)
    // The first comparison (y=0,x=1) is shifted left 63 times → lands on bit 63.
    expect(h).toBe(1n << 63n)
  })
  it('is order-sensitive (different gradients hash differently)', () => {
    const a = new Uint8Array(DHASH_FRAME_BYTES)
    const b = new Uint8Array(DHASH_FRAME_BYTES)
    for (let i = 0; i < DHASH_FRAME_BYTES; i += 1) { a[i] = i * 4; b[i] = 255 - i * 4 }
    expect(computeDHash(a)).not.toBe(computeDHash(b))
  })
})

describe('hammingDistance', () => {
  it('is 0 for identical hashes', () => {
    expect(hammingDistance(123n, 123n)).toBe(0)
  })
  it('counts differing bits', () => {
    expect(hammingDistance(0n, 0b1011n)).toBe(3)
    expect(hammingDistance(0b1111n, 0b0000n)).toBe(4)
  })
  it('handles the full 64-bit range', () => {
    const hi = 1n << 63n
    expect(hammingDistance(0n, hi)).toBe(1)
    expect(hammingDistance(hi, hi)).toBe(0)
  })
})

describe('framesToSceneStamps', () => {
  it('flags frames whose hash differs by more than thresholdBits', () => {
    const flat = new Uint8Array(DHASH_FRAME_BYTES).fill(100)
    const hashes = [computeDHash(flat), computeDHash(flat)]
    expect(framesToSceneStamps(hashes, 0.5, 20)).toEqual([])
  })
  it('records a change at i * intervalSec', () => {
    const a = new Uint8Array(DHASH_FRAME_BYTES)
    const b = new Uint8Array(DHASH_FRAME_BYTES)
    for (let i = 0; i < DHASH_FRAME_BYTES; i += 1) { a[i] = i * 4; b[i] = 255 - i * 4 }
    const hashes = [computeDHash(a), computeDHash(b), computeDHash(b)]
    const stamps = framesToSceneStamps(hashes, 0.5, 5)
    expect(stamps).toEqual([0.5])
  })
  it('returns [] for fewer than 2 hashes or bad interval', () => {
    expect(framesToSceneStamps([1n], 0.5)).toEqual([])
    expect(framesToSceneStamps([1n, 2n], 0)).toEqual([])
  })
})